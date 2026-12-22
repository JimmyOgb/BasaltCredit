// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {PriceOracleRouter} from "./PriceOracleRouter.sol";

/// @title CreditVault (BasaltCredit)
/// @notice Confidential Private Credit & Anti-Liquidation-Hunting Yield Vault on BNB Smart Chain Testnet (Chain ID 97).
///         - Dual real ERC-7984 custody: cUSDCMock (LP liquidity / debt) + cWBNBMock (borrower collateral).
///         - Split-role oblivious underwriting: Curator sets encrypted borrower credit ceilings & LTV thresholds
///           without granting ACL read access to borrowers or keepers.
///         - Branchless anti-liquidation-hunting engine: healthy liquidation probes silently transfer 0 with no revert.
///         - 1-bit Selective-Disclosure Solvency & Position Passports (FHE.ge -> isolated ebool ACL).
contract CreditVault is ZamaBscConfig, ReentrancyGuard {
    // -------------------------------------------------------------------------
    // Constants (Overflow-Proof uint64 Bounds)
    // -------------------------------------------------------------------------
    uint64 public constant MAX_COLLATERAL = 10_000 * 1e6; // 10,000 WBNB (6 dec)
    uint64 public constant MAX_DEBT = 1_000_000 * 1e6; // 1,000,000 USDC (6 dec)
    uint64 public constant MAX_LTV_BPS = 9_000; // 90.00% max borrow LTV
    uint64 public constant MAX_LIQ_THRESHOLD_BPS = 9_500; // 95.00% max liquidation LTV
    uint64 public constant MAX_APR_BPS = 5_000; // 50.00% max annual APR
    uint64 public constant LIQ_BONUS_BPS = 10_500; // 5.00% liquidation bonus
    uint64 public constant BPS_DENOM = 10_000;
    uint64 public constant MAX_HEALTH_THRESHOLD_BPS = 100_000; // 10.00x max passport check
    uint256 public constant SECONDS_PER_YEAR = 365 days;

    uint8 public constant PASSPORT_SOLVENCY = 1;
    uint8 public constant PASSPORT_MIN_LP = 2;

    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------
    struct RiskProfile {
        bool configured;
        euint64 maxCreditLine; // micro-USDC ceiling (curator-only ACL)
        euint64 maxLtvBps; // borrow LTV in bps (curator-only ACL)
        euint64 liqThresholdBps; // liquidation threshold in bps (curator-only ACL)
    }

    struct Position {
        euint64 collateral; // micro-WBNB held in cWBNBMock
        euint64 debt; // micro-USDC owed in cUSDCMock
        uint256 lastAccrued;
    }

    struct Passport {
        address subject;
        address verifier;
        uint8 kind;
        uint64 threshold;
        uint256 issuedAt;
        ebool passed;
    }

    struct BreachCheck {
        address borrower;
        uint64 priceCents;
        uint256 requestedAt;
        ebool isUnderwaterHandle;
        bool verified;
        bool isUnderwaterClear;
    }

    // -------------------------------------------------------------------------
    // State
    // -------------------------------------------------------------------------
    IERC7984 public immutable cUSDC;
    IERC7984 public immutable cWBNB;
    PriceOracleRouter public immutable oracle;

    address public curator;
    uint64 public borrowAprBps;
    uint64 public lpYieldAprBps;

    // Handle-isolated zero initialized via FHE.sub(x, x) on first encrypted state write
    euint64 private _vaultZero;

    // Encrypted vault-level ledgers (curator-only ACL)
    euint64 private _poolLiquidity;
    euint64 private _totalLpDeposits;
    euint64 private _totalCollateral;
    euint64 private _totalDebt;

    // Per-LP encrypted deposits (LP + curator ACL)
    mapping(address => euint64) private _lpBalances;
    mapping(address => uint256) public lpLastAccrued;

    // Default baseline risk profile (curator-only ACL) for seamless 1-wallet sandbox onboarding,
    // plus per-borrower institutional overrides (curator-only ACL) & positions (borrower + curator ACL).
    RiskProfile private _defaultRiskProfile;
    mapping(address => RiskProfile) private _riskProfiles;
    mapping(address => Position) private _positions;

    // Encrypted outcome receipts
    uint256 public borrowNonce;
    uint256 public withdrawCollateralNonce;
    uint256 public liquidationNonce;
    uint256 public passportNonce;

    mapping(uint256 => ebool) private _borrowApproved;
    mapping(uint256 => ebool) private _withdrawCollateralApproved;
    mapping(uint256 => ebool) private _liquidationTriggered;
    mapping(uint256 => Passport) private _passports;
    mapping(bytes32 => BreachCheck) private _breachChecks;

    // -------------------------------------------------------------------------
    // Events (Public metadata only — ZERO plaintext encrypted amounts)
    // -------------------------------------------------------------------------
    event CuratorUpdated(address indexed previousCurator, address indexed newCurator);
    event RatesUpdated(uint64 borrowAprBps, uint64 lpYieldAprBps);
    event DefaultRiskProfileConfigured(address indexed curator);
    event RiskProfileConfigured(address indexed borrower, address indexed curator);
    event BackofficeTokenViewDelegated(address indexed token, address indexed delegate, uint64 expirationDate);
    event BackofficeTokenViewRevoked(address indexed token, address indexed delegate);
    event LiquidityDeposited(address indexed lp, uint256 timestamp);
    event LiquidityWithdrawn(address indexed lp, uint256 timestamp);
    event CollateralSupplied(address indexed borrower, uint256 timestamp);
    event CollateralWithdrawalRequested(uint256 indexed nonce, address indexed borrower, uint64 priceCents);
    event BorrowExecuted(uint256 indexed nonce, address indexed borrower, uint64 priceCents);
    event DebtRepaid(address indexed borrower, uint256 timestamp);
    event LiquidationAttempted(
        uint256 indexed nonce,
        address indexed keeper,
        address indexed borrower,
        uint64 priceCents,
        bool oracleShocked
    );
    event PassportIssued(
        uint256 indexed passportId,
        address indexed subject,
        address indexed verifier,
        uint8 kind,
        uint64 threshold
    );
    event BreachCheckRequested(bytes32 indexed checkId, address indexed borrower, bytes32 handle, uint64 priceCents);
    event BreachCheckVerified(bytes32 indexed checkId, address indexed borrower, bool isUnderwater);

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------
    error OnlyCurator();
    error InvalidAddress();
    error InvalidRates();
    error BorrowerNotConfigured();
    error UnauthorizedBreachCheck();
    error UnsupportedToken();
    error SelfTransferNotAllowed();
    error InvalidThreshold();
    error BreachCheckNotFound();
    error BreachCheckAlreadyVerified();

    modifier onlyCurator() {
        if (msg.sender != curator) revert OnlyCurator();
        _;
    }

    modifier notVault(address account) {
        if (account == address(0) || account == address(this)) revert SelfTransferNotAllowed();
        _;
    }

    constructor(
        address cUSDC_,
        address cWBNB_,
        address oracle_,
        address curator_,
        uint64 borrowAprBps_,
        uint64 lpYieldAprBps_
    ) {
        if (cUSDC_ == address(0) || cWBNB_ == address(0) || oracle_ == address(0) || curator_ == address(0)) {
            revert InvalidAddress();
        }
        if (borrowAprBps_ > MAX_APR_BPS || lpYieldAprBps_ > borrowAprBps_) {
            revert InvalidRates();
        }

        cUSDC = IERC7984(cUSDC_);
        cWBNB = IERC7984(cWBNB_);
        oracle = PriceOracleRouter(oracle_);
        curator = curator_;
        borrowAprBps = borrowAprBps_;
        lpYieldAprBps = lpYieldAprBps_;
    }

    // -------------------------------------------------------------------------
    // Curator Administration & Split-Role Oblivious Underwriting
    // -------------------------------------------------------------------------

    /// @notice Configures the encrypted default baseline risk profile applied automatically to unprofiled
    ///         wallets (enabling seamless 1-wallet judge/user sandbox testing while keeping ceiling/LTV handles
    ///         strictly ACL-restricted to `curator`).
    function setDefaultRiskProfile(
        externalEuint64 encMaxCreditLine,
        externalEuint64 encMaxLtvBps,
        externalEuint64 encLiqThresholdBps,
        bytes calldata inputProof
    ) external onlyCurator {
        _writeRiskProfile(_defaultRiskProfile, encMaxCreditLine, encMaxLtvBps, encLiqThresholdBps, inputProof);
        emit DefaultRiskProfileConfigured(curator);
    }

    /// @notice Configures bespoke encrypted borrower risk parameters. Only the curator receives ACL read access;
    ///         borrowers and keepers remain oblivious to the exact credit ceiling and LTV thresholds.
    function setBorrowerRiskProfile(
        address borrower,
        externalEuint64 encMaxCreditLine,
        externalEuint64 encMaxLtvBps,
        externalEuint64 encLiqThresholdBps,
        bytes calldata inputProof
    ) external onlyCurator notVault(borrower) {
        _writeRiskProfile(_riskProfiles[borrower], encMaxCreditLine, encMaxLtvBps, encLiqThresholdBps, inputProof);
        emit RiskProfileConfigured(borrower, curator);
    }

    /// @notice Delegates CreditVault's own user-decryption rights on cUSDC or cWBNB (external ERC-7984 token
    ///         contracts) to a zero-fund Goldsky back-office delegate key. Cannot self-delegate CreditVault.
    function delegateTokenViewToBackoffice(address token, address delegate, uint64 expirationDate)
        external
        onlyCurator
        notVault(delegate)
    {
        if (token != address(cUSDC) && token != address(cWBNB)) revert UnsupportedToken();
        FHE.delegateUserDecryption(delegate, token, expirationDate);
        emit BackofficeTokenViewDelegated(token, delegate, expirationDate);
    }

    /// @notice Revokes CreditVault's back-office decryption delegation for cUSDC or cWBNB.
    function revokeBackofficeTokenView(address token, address delegate) external onlyCurator notVault(delegate) {
        if (token != address(cUSDC) && token != address(cWBNB)) revert UnsupportedToken();
        FHE.revokeUserDecryptionDelegation(delegate, token);
        emit BackofficeTokenViewRevoked(token, delegate);
    }

    function _writeRiskProfile(
        RiskProfile storage profile,
        externalEuint64 encMaxCreditLine,
        externalEuint64 encMaxLtvBps,
        externalEuint64 encLiqThresholdBps,
        bytes calldata inputProof
    ) internal {
        profile.configured = true;

        {
            euint64 rawLine = FHE.fromExternal(encMaxCreditLine, inputProof);
            _ensureVaultZero(rawLine);
            euint64 maxCreditLine = FHE.min(rawLine, MAX_DEBT);
            profile.maxCreditLine = maxCreditLine;
            FHE.allowThis(maxCreditLine);
            FHE.allow(maxCreditLine, curator);
        }

        euint64 maxLtvBps;
        {
            euint64 rawLtv = FHE.fromExternal(encMaxLtvBps, inputProof);
            maxLtvBps = FHE.min(rawLtv, MAX_LTV_BPS);
            profile.maxLtvBps = maxLtvBps;
            FHE.allowThis(maxLtvBps);
            FHE.allow(maxLtvBps, curator);
        }

        {
            euint64 rawLiq = FHE.fromExternal(encLiqThresholdBps, inputProof);
            euint64 clampedLiq = FHE.min(rawLiq, MAX_LIQ_THRESHOLD_BPS);
            euint64 liqThresholdBps = FHE.max(clampedLiq, maxLtvBps);
            profile.liqThresholdBps = liqThresholdBps;
            FHE.allowThis(liqThresholdBps);
            FHE.allow(liqThresholdBps, curator);
        }
    }

    function setRates(uint64 newBorrowAprBps, uint64 newLpYieldAprBps) external onlyCurator {
        if (newBorrowAprBps > MAX_APR_BPS || newLpYieldAprBps > newBorrowAprBps) revert InvalidRates();
        borrowAprBps = newBorrowAprBps;
        lpYieldAprBps = newLpYieldAprBps;
        emit RatesUpdated(newBorrowAprBps, newLpYieldAprBps);
    }

    function transferCurator(address newCurator) external onlyCurator notVault(newCurator) {
        address prev = curator;
        curator = newCurator;
        if (FHE.isInitialized(_poolLiquidity)) FHE.allow(_poolLiquidity, newCurator);
        if (FHE.isInitialized(_totalLpDeposits)) FHE.allow(_totalLpDeposits, newCurator);
        if (FHE.isInitialized(_totalCollateral)) FHE.allow(_totalCollateral, newCurator);
        if (FHE.isInitialized(_totalDebt)) FHE.allow(_totalDebt, newCurator);
        emit CuratorUpdated(prev, newCurator);
    }

    // -------------------------------------------------------------------------
    // Institutional LP Yield Pool (Real cUSDCMock ERC-7984 Custody)
    // -------------------------------------------------------------------------

    /// @notice Deposits real cUSDCMock into the confidential credit pool. Credits strictly the actual
    ///         transferred handle returned by cUSDCMock.confidentialTransferFrom.
    function depositLP(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        FHE.allowTransient(reqAmount, address(cUSDC));
        euint64 actualIn = cUSDC.confidentialTransferFrom(msg.sender, address(this), reqAmount);

        euint64 currentBal = _accrueLpYield(msg.sender);
        euint64 newLpBal = _safeAdd(currentBal, actualIn);
        _lpBalances[msg.sender] = newLpBal;
        FHE.allowThis(newLpBal);
        FHE.allow(newLpBal, msg.sender);
        FHE.allow(newLpBal, curator);

        euint64 newPool = _safeAdd(_poolLiquidity, actualIn);
        _poolLiquidity = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 newTotalLp = _safeAdd(_totalLpDeposits, actualIn);
        _totalLpDeposits = newTotalLp;
        FHE.allowThis(newTotalLp);
        FHE.allow(newTotalLp, curator);

        FHE.cleanTransientStorage();
        emit LiquidityDeposited(msg.sender, block.timestamp);
    }

    /// @notice Withdraws principal + accrued encrypted yield in real cUSDCMock.
    ///         Branchless: overdraft or insufficient pool liquidity silently transfers 0.
    function withdrawLP(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        euint64 lpBal = _accrueLpYield(msg.sender);
        euint64 poolLiq = _getOrZero(_poolLiquidity);

        ebool hasBal = FHE.le(reqAmount, lpBal);
        ebool hasLiq = FHE.le(reqAmount, poolLiq);
        ebool canWithdraw = FHE.and(hasBal, hasLiq);
        euint64 payoutWanted = FHE.select(canWithdraw, reqAmount, _vaultZero);

        FHE.allowTransient(payoutWanted, address(cUSDC));
        euint64 actualOut = cUSDC.confidentialTransfer(msg.sender, payoutWanted);

        euint64 newLpBal = FHE.sub(lpBal, actualOut);
        _lpBalances[msg.sender] = newLpBal;
        FHE.allowThis(newLpBal);
        FHE.allow(newLpBal, msg.sender);
        FHE.allow(newLpBal, curator);

        euint64 newPool = FHE.sub(poolLiq, actualOut);
        _poolLiquidity = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 totalLp = _getOrZero(_totalLpDeposits);
        euint64 newTotalLp = FHE.sub(totalLp, FHE.min(totalLp, actualOut));
        _totalLpDeposits = newTotalLp;
        FHE.allowThis(newTotalLp);
        FHE.allow(newTotalLp, curator);

        FHE.cleanTransientStorage();
        emit LiquidityWithdrawn(msg.sender, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Borrower Collateral & Oblivious Credit Line (Real cWBNBMock + cUSDCMock)
    // -------------------------------------------------------------------------

    /// @notice Supplies real cWBNBMock collateral into the vault. Credits strictly the actual handle moved.
    function supplyCollateral(externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
        notVault(msg.sender)
    {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.min(FHE.fromExternal(encAmount, inputProof), MAX_COLLATERAL);
        _ensureVaultZero(reqAmount);

        FHE.allowTransient(reqAmount, address(cWBNB));
        euint64 actualIn = cWBNB.confidentialTransferFrom(msg.sender, address(this), reqAmount);

        Position storage pos = _positions[msg.sender];
        euint64 newCollat = FHE.min(_safeAdd(pos.collateral, actualIn), MAX_COLLATERAL);
        pos.collateral = newCollat;
        FHE.allowThis(newCollat);
        FHE.allow(newCollat, msg.sender);
        FHE.allow(newCollat, curator);

        euint64 newTotalCollat = _safeAdd(_totalCollateral, actualIn);
        _totalCollateral = newTotalCollat;
        FHE.allowThis(newTotalCollat);
        FHE.allow(newTotalCollat, curator);

        FHE.cleanTransientStorage();
        emit CollateralSupplied(msg.sender, block.timestamp);
    }

    /// @notice Withdraws cWBNBMock collateral if post-withdrawal position stays within encrypted maxLtvBps.
    ///         Branchless: over-withdrawal silently transfers 0.
    function withdrawCollateral(externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
        notVault(msg.sender)
        returns (uint256 nonce)
    {
        RiskProfile storage profile = _resolveRiskProfile(msg.sender);

        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        Position storage pos = _positions[msg.sender];
        euint64 collat = _getOrZero(pos.collateral);
        ebool canWithdraw;
        uint64 priceCents;
        {
            euint64 debtWithInt = _accrueBorrowerDebt(msg.sender);
            ebool hasCollat = FHE.le(reqAmount, collat);
            euint64 remainingCollat = FHE.select(hasCollat, FHE.sub(collat, reqAmount), collat);
            (priceCents, , ) = oracle.getPriceCents();
            euint64 remainingUsd6 = _collateralUsd6(remainingCollat, priceCents);
            ebool ltvOk = FHE.le(FHE.mul(debtWithInt, BPS_DENOM), FHE.mul(remainingUsd6, profile.maxLtvBps));
            canWithdraw = FHE.and(hasCollat, ltvOk);
            FHE.allowThis(canWithdraw);
            FHE.allow(canWithdraw, msg.sender);
            FHE.allow(canWithdraw, curator);
        }

        euint64 payoutWanted = FHE.select(canWithdraw, reqAmount, _vaultZero);
        FHE.allowTransient(payoutWanted, address(cWBNB));
        euint64 actualOut = cWBNB.confidentialTransfer(msg.sender, payoutWanted);

        {
            euint64 updatedCollat = FHE.sub(collat, actualOut);
            pos.collateral = updatedCollat;
            FHE.allowThis(updatedCollat);
            FHE.allow(updatedCollat, msg.sender);
            FHE.allow(updatedCollat, curator);

            euint64 totalCollat = _getOrZero(_totalCollateral);
            euint64 newTotalCollat = FHE.sub(totalCollat, FHE.min(totalCollat, actualOut));
            _totalCollateral = newTotalCollat;
            FHE.allowThis(newTotalCollat);
            FHE.allow(newTotalCollat, curator);
        }

        nonce = ++withdrawCollateralNonce;
        _withdrawCollateralApproved[nonce] = canWithdraw;

        FHE.cleanTransientStorage();
        emit CollateralWithdrawalRequested(nonce, msg.sender, priceCents);
    }

    /// @notice Draws real cUSDCMock against encrypted collateral and oblivious curator credit ceiling.
    ///         Branchless: over-LTV, over-credit-line, or illiquid draws silently transfer 0.
    function borrow(externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
        notVault(msg.sender)
        returns (uint256 nonce)
    {
        RiskProfile storage profile = _resolveRiskProfile(msg.sender);

        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.min(FHE.fromExternal(encAmount, inputProof), MAX_DEBT);
        _ensureVaultZero(reqAmount);

        Position storage pos = _positions[msg.sender];
        euint64 debtWithInt = _accrueBorrowerDebt(msg.sender);
        euint64 poolLiq = _getOrZero(_poolLiquidity);

        uint64 priceCents;
        ebool canBorrow;
        {
            (priceCents, , ) = oracle.getPriceCents();
            euint64 collatUsd6 = _collateralUsd6(_getOrZero(pos.collateral), priceCents);
            euint64 candidateDebt = FHE.add(debtWithInt, reqAmount);

            ebool okCollat = FHE.le(FHE.mul(candidateDebt, BPS_DENOM), FHE.mul(collatUsd6, profile.maxLtvBps));
            ebool okCreditLine = FHE.le(candidateDebt, profile.maxCreditLine);
            ebool okLiquidity = FHE.le(reqAmount, poolLiq);
            canBorrow = FHE.and(FHE.and(okCollat, okCreditLine), okLiquidity);
            FHE.allowThis(canBorrow);
            FHE.allow(canBorrow, msg.sender);
            FHE.allow(canBorrow, curator);
        }

        euint64 payoutWanted = FHE.select(canBorrow, reqAmount, _vaultZero);
        FHE.allowTransient(payoutWanted, address(cUSDC));
        euint64 actualBorrowed = cUSDC.confidentialTransfer(msg.sender, payoutWanted);

        {
            euint64 newDebt = FHE.add(debtWithInt, actualBorrowed);
            pos.debt = newDebt;
            FHE.allowThis(newDebt);
            FHE.allow(newDebt, msg.sender);
            FHE.allow(newDebt, curator);

            euint64 newPool = FHE.sub(poolLiq, actualBorrowed);
            _poolLiquidity = newPool;
            FHE.allowThis(newPool);
            FHE.allow(newPool, curator);

            euint64 newTotalDebt = _safeAdd(_totalDebt, actualBorrowed);
            _totalDebt = newTotalDebt;
            FHE.allowThis(newTotalDebt);
            FHE.allow(newTotalDebt, curator);
        }

        nonce = ++borrowNonce;
        _borrowApproved[nonce] = canBorrow;

        FHE.cleanTransientStorage();
        emit BorrowExecuted(nonce, msg.sender, priceCents);
    }

    /// @notice Repays encrypted debt in real cUSDCMock, capped at current debt + accrued interest.
    function repay(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        Position storage pos = _positions[msg.sender];
        euint64 debtWithInt = _accrueBorrowerDebt(msg.sender);
        euint64 repayWanted = FHE.min(reqAmount, debtWithInt);

        FHE.allowTransient(repayWanted, address(cUSDC));
        euint64 actualRepaid = cUSDC.confidentialTransferFrom(msg.sender, address(this), repayWanted);

        euint64 newDebt = FHE.sub(debtWithInt, actualRepaid);
        pos.debt = newDebt;
        FHE.allowThis(newDebt);
        FHE.allow(newDebt, msg.sender);
        FHE.allow(newDebt, curator);

        euint64 newPool = _safeAdd(_poolLiquidity, actualRepaid);
        _poolLiquidity = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 totalD = _getOrZero(_totalDebt);
        euint64 newTotalDebt = FHE.sub(totalD, FHE.min(totalD, actualRepaid));
        _totalDebt = newTotalDebt;
        FHE.allowThis(newTotalDebt);
        FHE.allow(newTotalDebt, curator);

        FHE.cleanTransientStorage();
        emit DebtRepaid(msg.sender, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Anti-Liquidation-Hunting Engine (Branchless Silent-Zero on Healthy Positions)
    // -------------------------------------------------------------------------

    /// @notice Attempts liquidation of `borrower` up to `encRepayCap` cUSDCMock.
    ///         - If healthy (`debt * 10_000 <= collatUsd6 * liqThresholdBps`): silently repays 0 and seizes 0.
    ///           No revert leak, no exposed liquidation price, no exposed collateral/debt size.
    ///         - If underwater: atomically pulls `actualRepaid` cUSDCMock from keeper and transfers
    ///           `actualSeized` cWBNBMock (including 5% liquidation bonus, clamped to borrower collateral).
    function liquidate(address borrower, externalEuint64 encRepayCap, bytes calldata inputProof)
        external
        nonReentrant
        notVault(msg.sender)
        notVault(borrower)
        returns (uint256 nonce)
    {
        _resolveRiskProfile(borrower);

        FHE.cleanTransientStorage();

        euint64 repayCap = FHE.fromExternal(encRepayCap, inputProof);
        _ensureVaultZero(repayCap);

        (uint64 priceCents, bool isShocked, ebool isUnderwater) = _executeLiquidationCore(borrower, repayCap);

        nonce = ++liquidationNonce;
        _liquidationTriggered[nonce] = isUnderwater;

        FHE.cleanTransientStorage();
        emit LiquidationAttempted(nonce, msg.sender, borrower, priceCents, isShocked);
    }

    function _executeLiquidationCore(address borrower, euint64 repayCap)
        internal
        returns (uint64 priceCents, bool isShocked, ebool isUnderwater)
    {
        euint64 debtWithInt = _accrueBorrowerDebt(borrower);
        (priceCents, isShocked, ) = oracle.getPriceCents();

        euint64 actualRepaid;
        {
            euint64 collat = _getOrZero(_positions[borrower].collateral);
            euint64 collatUsd6 = _collateralUsd6(collat, priceCents);
            isUnderwater = FHE.gt(
                FHE.mul(debtWithInt, BPS_DENOM),
                FHE.mul(collatUsd6, _resolveRiskProfile(borrower).liqThresholdBps)
            );
            FHE.allowThis(isUnderwater);
            FHE.allow(isUnderwater, curator);
            FHE.allow(isUnderwater, borrower);

            euint64 effectiveRepay = FHE.select(isUnderwater, FHE.min(repayCap, debtWithInt), _vaultZero);
            FHE.allowTransient(effectiveRepay, address(cUSDC));
            actualRepaid = cUSDC.confidentialTransferFrom(msg.sender, address(this), effectiveRepay);
        }

        euint64 actualSeized;
        {
            euint64 collat = _getOrZero(_positions[borrower].collateral);
            uint64 seizeDenom = priceCents * 100;
            euint64 seizeNum = FHE.mul(actualRepaid, LIQ_BONUS_BPS);
            euint64 seizeRaw = FHE.div(seizeNum, uint64(seizeDenom));
            euint64 seizeWanted = FHE.min(seizeRaw, collat);

            FHE.allowTransient(seizeWanted, address(cWBNB));
            actualSeized = cWBNB.confidentialTransfer(msg.sender, seizeWanted);
        }

        _recordLiquidationAccounting(borrower, debtWithInt, actualRepaid, actualSeized);
    }

    // -------------------------------------------------------------------------
    // 1-Bit Selective-Disclosure Solvency & LP Position Passports
    // -------------------------------------------------------------------------

    /// @notice Mints an isolated 1-bit ebool attestation proving borrower's health factor >= `minHealthBps`
    ///         (where 10_000 = 1.00x liquidation threshold, 15_000 = 1.50x).
    ///         Grants PERMANENT read access ONLY to this 1-bit ebool handle to `verifier` (never collateral or debt).
    function proveSolvencyThreshold(uint64 minHealthBps, address verifier)
        external
        notVault(verifier)
        returns (uint256 passportId)
    {
        if (minHealthBps == 0 || minHealthBps > MAX_HEALTH_THRESHOLD_BPS) revert InvalidThreshold();
        RiskProfile storage profile = _resolveRiskProfile(msg.sender);

        Position storage pos = _positions[msg.sender];
        euint64 collat = _getOrZero(pos.collateral);
        euint64 debtWithInt = _accrueBorrowerDebt(msg.sender);

        (uint64 priceCents, , ) = oracle.getPriceCents();
        euint64 collatUsd6 = _collateralUsd6(collat, priceCents);

        // Solvency condition: collatUsd6 * liqThresholdBps >= debtWithInt * minHealthBps
        ebool passed = FHE.ge(FHE.mul(collatUsd6, profile.liqThresholdBps), FHE.mul(debtWithInt, minHealthBps));

        passportId = ++passportNonce;
        _passports[passportId] = Passport({
            subject: msg.sender,
            verifier: verifier,
            kind: PASSPORT_SOLVENCY,
            threshold: minHealthBps,
            issuedAt: block.timestamp,
            passed: passed
        });

        FHE.allowThis(passed);
        FHE.allow(passed, msg.sender);
        FHE.allow(passed, verifier);

        emit PassportIssued(passportId, msg.sender, verifier, PASSPORT_SOLVENCY, minHealthBps);
    }

    /// @notice Mints an isolated 1-bit ebool attestation proving LP's confidential deposit >= `minAmount` micro-USDC.
    ///         Grants PERMANENT read access ONLY to this 1-bit ebool handle to `verifier` (never exact balance).
    function proveMinPosition(uint64 minAmount, address verifier)
        external
        notVault(verifier)
        returns (uint256 passportId)
    {
        if (minAmount == 0 || minAmount > MAX_DEBT) revert InvalidThreshold();

        ebool passed;
        if (!FHE.isInitialized(_lpBalances[msg.sender])) {
            passed = FHE.asEbool(false);
        } else {
            euint64 lpBal = _accrueLpYield(msg.sender);
            passed = FHE.ge(lpBal, minAmount);
        }
        FHE.allowThis(passed);
        FHE.allow(passed, msg.sender);
        FHE.allow(passed, verifier);

        passportId = ++passportNonce;
        _passports[passportId] = Passport({
            subject: msg.sender,
            verifier: verifier,
            kind: PASSPORT_MIN_LP,
            threshold: minAmount,
            issuedAt: block.timestamp,
            passed: passed
        });

        emit PassportIssued(passportId, msg.sender, verifier, PASSPORT_MIN_LP, minAmount);
    }

    // -------------------------------------------------------------------------
    // 1-Bit Public KMS Breach Proof (Threshold Decryption + FHE.checkSignatures)
    // -------------------------------------------------------------------------

    /// @notice Marks ONLY a 1-bit `isUnderwater` boolean publicly decryptable so the curator or borrower can
    ///         verify on-chain breach status via KMS proof without revealing collateral, debt, or LTV.
    ///         Strictly gated to `curator` or `borrower` to prevent free off-chain binary probing by hunters.
    function requestBreachCheck(address borrower) external notVault(borrower) returns (bytes32 checkId) {
        if (msg.sender != curator && msg.sender != borrower) revert UnauthorizedBreachCheck();
        RiskProfile storage profile = _resolveRiskProfile(borrower);

        Position storage pos = _positions[borrower];
        euint64 collat = _getOrZero(pos.collateral);
        euint64 debtWithInt = _accrueBorrowerDebt(borrower);

        (uint64 priceCents, , ) = oracle.getPriceCents();
        euint64 collatUsd6 = _collateralUsd6(collat, priceCents);

        ebool isUnderwater = FHE.gt(FHE.mul(debtWithInt, BPS_DENOM), FHE.mul(collatUsd6, profile.liqThresholdBps));
        FHE.allowThis(isUnderwater);
        FHE.makePubliclyDecryptable(isUnderwater);

        checkId = keccak256(abi.encode(borrower, block.number, block.timestamp, ebool.unwrap(isUnderwater)));
        _breachChecks[checkId] = BreachCheck({
            borrower: borrower,
            priceCents: priceCents,
            requestedAt: block.timestamp,
            isUnderwaterHandle: isUnderwater,
            verified: false,
            isUnderwaterClear: false
        });

        emit BreachCheckRequested(checkId, borrower, ebool.unwrap(isUnderwater), priceCents);
    }

    /// @notice Verifies KMS threshold signatures for a requested 1-bit breach check (replay-protected).
    function verifyBreachCheck(bytes32 checkId, bool clearIsUnderwater, bytes calldata decryptionProof) external {
        BreachCheck storage check = _breachChecks[checkId];
        if (check.borrower == address(0)) revert BreachCheckNotFound();
        if (check.verified) revert BreachCheckAlreadyVerified();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(check.isUnderwaterHandle);
        bytes memory cleartexts = abi.encode(clearIsUnderwater);

        FHE.checkSignatures(handles, cleartexts, decryptionProof);

        check.verified = true;
        check.isUnderwaterClear = clearIsUnderwater;
        emit BreachCheckVerified(checkId, check.borrower, clearIsUnderwater);
    }

    // -------------------------------------------------------------------------
    // Encrypted Handle Views (ACL-enforced off-chain by Zama KMS)
    // -------------------------------------------------------------------------

    function getPoolLiquidity() external view returns (euint64) {
        return _poolLiquidity;
    }

    function getTotalLpDeposits() external view returns (euint64) {
        return _totalLpDeposits;
    }

    function getTotalCollateral() external view returns (euint64) {
        return _totalCollateral;
    }

    function getTotalDebt() external view returns (euint64) {
        return _totalDebt;
    }

    function getLpBalance(address lp) external view returns (euint64) {
        return _lpBalances[lp];
    }

    function getPosition(address borrower)
        external
        view
        returns (euint64 collateral, euint64 debt, uint256 lastAccrued)
    {
        Position storage pos = _positions[borrower];
        return (pos.collateral, pos.debt, pos.lastAccrued);
    }

    function getDefaultRiskProfile()
        external
        view
        returns (bool configured, euint64 maxCreditLine, euint64 maxLtvBps, euint64 liqThresholdBps)
    {
        return (
            _defaultRiskProfile.configured,
            _defaultRiskProfile.maxCreditLine,
            _defaultRiskProfile.maxLtvBps,
            _defaultRiskProfile.liqThresholdBps
        );
    }

    function getRiskProfile(address borrower)
        external
        view
        returns (bool configured, euint64 maxCreditLine, euint64 maxLtvBps, euint64 liqThresholdBps)
    {
        RiskProfile storage profile = _riskProfiles[borrower];
        return (profile.configured, profile.maxCreditLine, profile.maxLtvBps, profile.liqThresholdBps);
    }

    function getBorrowApproved(uint256 nonce) external view returns (ebool) {
        return _borrowApproved[nonce];
    }

    function getWithdrawCollateralApproved(uint256 nonce) external view returns (ebool) {
        return _withdrawCollateralApproved[nonce];
    }

    function getLiquidationTriggered(uint256 nonce) external view returns (ebool) {
        return _liquidationTriggered[nonce];
    }

    function getPassport(uint256 passportId)
        external
        view
        returns (
            address subject,
            address verifier,
            uint8 kind,
            uint64 threshold,
            uint256 issuedAt,
            ebool passed
        )
    {
        Passport storage p = _passports[passportId];
        return (p.subject, p.verifier, p.kind, p.threshold, p.issuedAt, p.passed);
    }

    function getBreachCheck(bytes32 checkId)
        external
        view
        returns (
            address borrower,
            uint64 priceCents,
            uint256 requestedAt,
            ebool isUnderwaterHandle,
            bool verified,
            bool isUnderwaterClear
        )
    {
        BreachCheck storage c = _breachChecks[checkId];
        return (c.borrower, c.priceCents, c.requestedAt, c.isUnderwaterHandle, c.verified, c.isUnderwaterClear);
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _recordLiquidationAccounting(
        address borrower,
        euint64 debtWithInt,
        euint64 actualRepaid,
        euint64 actualSeized
    ) internal {
        Position storage pos = _positions[borrower];
        euint64 collat = _getOrZero(pos.collateral);

        euint64 newDebt = FHE.sub(debtWithInt, actualRepaid);
        pos.debt = newDebt;
        FHE.allowThis(newDebt);
        FHE.allow(newDebt, borrower);
        FHE.allow(newDebt, curator);

        euint64 newCollat = FHE.sub(collat, actualSeized);
        pos.collateral = newCollat;
        FHE.allowThis(newCollat);
        FHE.allow(newCollat, borrower);
        FHE.allow(newCollat, curator);

        euint64 newPool = _safeAdd(_poolLiquidity, actualRepaid);
        _poolLiquidity = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 totalD = _getOrZero(_totalDebt);
        euint64 newTotalDebt = FHE.sub(totalD, FHE.min(totalD, actualRepaid));
        _totalDebt = newTotalDebt;
        FHE.allowThis(newTotalDebt);
        FHE.allow(newTotalDebt, curator);

        euint64 totalC = _getOrZero(_totalCollateral);
        euint64 newTotalCollat = FHE.sub(totalC, FHE.min(totalC, actualSeized));
        _totalCollateral = newTotalCollat;
        FHE.allowThis(newTotalCollat);
        FHE.allow(newTotalCollat, curator);
    }

    function _resolveRiskProfile(address borrower) internal view returns (RiskProfile storage) {
        RiskProfile storage bespoke = _riskProfiles[borrower];
        if (bespoke.configured) return bespoke;
        if (_defaultRiskProfile.configured) return _defaultRiskProfile;
        revert BorrowerNotConfigured();
    }

    function _ensureVaultZero(euint64 seed) internal {
        if (!FHE.isInitialized(_vaultZero)) {
            _vaultZero = FHE.sub(seed, seed);
            FHE.allowThis(_vaultZero);
        }
    }

    function _getOrZero(euint64 handle) internal view returns (euint64) {
        return FHE.isInitialized(handle) ? handle : _vaultZero;
    }

    function _safeAdd(euint64 current, euint64 delta) internal returns (euint64) {
        return FHE.isInitialized(current) ? FHE.add(current, delta) : delta;
    }

    function _collateralUsd6(euint64 collateral, uint64 priceCents) internal returns (euint64) {
        // collateral <= 1e10, priceCents <= 1e6 -> product <= 1e16 < uint64.max; result <= 1e14
        euint64 scaled = FHE.mul(collateral, priceCents);
        return FHE.div(scaled, 100);
    }

    function _accrueBorrowerDebt(address borrower) internal returns (euint64 updatedDebt) {
        Position storage pos = _positions[borrower];
        uint256 last = pos.lastAccrued;
        pos.lastAccrued = block.timestamp;

        if (!FHE.isInitialized(pos.debt)) {
            return _vaultZero;
        }

        updatedDebt = pos.debt;
        if (last == 0 || block.timestamp <= last || borrowAprBps == 0) {
            return updatedDebt;
        }

        uint256 elapsed = block.timestamp - last;
        uint256 rawBps = (elapsed * uint256(borrowAprBps)) / SECONDS_PER_YEAR;
        if (rawBps == 0) {
            return updatedDebt;
        }

        uint64 elapsedBps = rawBps > BPS_DENOM ? BPS_DENOM : uint64(rawBps);
        euint64 interestNum = FHE.mul(updatedDebt, elapsedBps);
        euint64 interest = FHE.div(interestNum, 10_000);
        updatedDebt = FHE.min(FHE.add(updatedDebt, interest), MAX_DEBT);
        pos.debt = updatedDebt;
        FHE.allowThis(updatedDebt);
        FHE.allow(updatedDebt, borrower);
        FHE.allow(updatedDebt, curator);
    }

    function _accrueLpYield(address lp) internal returns (euint64 updatedBal) {
        uint256 last = lpLastAccrued[lp];
        lpLastAccrued[lp] = block.timestamp;

        euint64 bal = _lpBalances[lp];
        if (!FHE.isInitialized(bal)) {
            return _vaultZero;
        }

        updatedBal = bal;
        if (last == 0 || block.timestamp <= last || lpYieldAprBps == 0) {
            return updatedBal;
        }

        uint256 elapsed = block.timestamp - last;
        uint256 rawBps = (elapsed * uint256(lpYieldAprBps)) / SECONDS_PER_YEAR;
        if (rawBps == 0) {
            return updatedBal;
        }

        uint64 elapsedBps = rawBps > BPS_DENOM ? BPS_DENOM : uint64(rawBps);
        euint64 yieldNum = FHE.mul(updatedBal, elapsedBps);
        euint64 yieldAmt = FHE.div(yieldNum, 10_000);
        updatedBal = FHE.min(FHE.add(updatedBal, yieldAmt), MAX_DEBT);
        _lpBalances[lp] = updatedBal;
        FHE.allowThis(updatedBal);
        FHE.allow(updatedBal, lp);
        FHE.allow(updatedBal, curator);
    }
}
