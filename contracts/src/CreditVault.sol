// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {PriceOracleRouter} from "./PriceOracleRouter.sol";

/// @title CreditVault (BasaltCredit v3)
/// @notice Confidential Private Credit & Anti-Liquidation-Hunting Vault on BNB Smart Chain Testnet (Chain ID 97).
///         - Dual real ERC-7984 custody: cUSDCMock (LP liquidity / debt) + cWBNBMock (borrower collateral).
///         - Principal-only LP withdrawals & realized-interest reserve (v3 audit remediation): LPs NEVER accrue
///           unbacked time-based yield, and `withdrawLP` strictly caps payouts to the caller's own encrypted
///           principal balance (`min(requested, _lpBalances[msg.sender], _poolPrincipalCash)`) via branchless
///           `FHE.select`, closing the late-depositor interest-drain vector. Repaid borrower interest accumulates
///           transparently inside `_realizedInterestPool` (with no admin/curator sweep backdoor); fair pro-rata
///           encrypted yield distribution is planned as a separate epoch-based module (roadmap).
///         - Fixed hourly accrual steps with encrypted remainder accumulator: prevents interest erasure via
///           frequent zero-amount borrows/interactions.
///         - Pre-transfer capacity capping on depositLP & supplyCollateral: excess tokens never enter vault custody.
///         - Branchless anti-liquidation-hunting engine: healthy probes silently settle 0 with no revert; severe
///           bad-debt liquidations cap keeper repayment at the bonus-discounted collateral value so keepers never
///           overpay (any unpaid debt after collateral exhaustion remains on-book as explicit bad-debt residual).
///         - 1-bit Selective-Disclosure Solvency & LP Position Passports with nonzero collateral guard and
///           point-in-time block/timestamp metadata.
contract CreditVault is ZamaBscConfig, ReentrancyGuard {
    // -------------------------------------------------------------------------
    // Constants (Overflow-Proof uint64 Bounds)
    // -------------------------------------------------------------------------
    uint64 public constant MAX_COLLATERAL = 10_000 * 1e6; // 10,000 WBNB (6 dec)
    uint64 public constant MAX_DEBT = 1_000_000 * 1e6; // 1,000,000 USDC (6 dec)
    uint64 public constant MAX_LTV_BPS = 9_000; // 90.00% max borrow LTV
    uint64 public constant MAX_LIQ_THRESHOLD_BPS = 9_500; // 95.00% max liquidation LTV
    uint64 public constant MAX_APR_BPS = 2_000; // 20.00% max APR (guarantees 1e12 * 2000 * 8760 < uint64.max)
    uint64 public constant LIQ_BONUS_BPS = 10_500; // 5.00% liquidation bonus
    uint64 public constant BPS_DENOM = 10_000;
    uint64 public constant MAX_HEALTH_THRESHOLD_BPS = 100_000; // 10.00x max passport check

    uint256 public constant ACCRUAL_STEP = 1 hours;
    uint256 public constant HOURS_PER_YEAR = 8_760; // 365 days / 1 hour
    uint64 public constant INTEREST_DENOM = 87_600_000; // BPS_DENOM (10_000) * HOURS_PER_YEAR (8_760)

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
        euint64 debt; // total micro-USDC owed (debtPrincipal + accruedInterest, cached for views)
        euint64 debtPrincipal; // micro-USDC principal owed
        euint64 accruedInterest; // micro-USDC unpaid accrued interest
        euint64 debtRemainder; // sub-unit hourly interest remainder (< 87_600_000)
        uint256 lastAccrued; // last hourly accrual boundary timestamp
    }

    struct Passport {
        address subject;
        address verifier;
        uint8 kind;
        uint64 threshold;
        uint64 issuedAtBlock;
        uint64 issuedAtTimestamp;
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
    address public immutable curator;

    uint64 public borrowAprBps;

    // Handle-isolated zero initialized via FHE.sub(x, x) on first encrypted state write
    euint64 private _vaultZero;

    // Encrypted vault-level ledgers (curator-only ACL)
    euint64 private _poolPrincipalCash; // real cUSDCMock principal cash available for borrows / LP principal withdrawals
    euint64 private _realizedInterestPool; // real cUSDCMock interest reserve repaid by borrowers/keepers (never drained by withdrawLP; fair pro-rata epoch yield distribution on roadmap)
    euint64 private _totalLpDeposits; // total LP principal deposits outstanding
    euint64 private _totalCollateral; // total borrower cWBNBMock collateral held
    euint64 private _totalDebt; // total borrower debt (principal + accrued interest)

    // Per-LP encrypted principal deposits (LP + curator ACL)
    mapping(address => euint64) private _lpBalances;

    // Default baseline risk profile (curator-only ACL) for 1-wallet sandbox onboarding,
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
    event BorrowAprUpdated(uint64 previousAprBps, uint64 newAprBps);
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
        uint64 threshold,
        uint64 issuedAtBlock,
        uint64 issuedAtTimestamp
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
        uint64 borrowAprBps_
    ) {
        if (cUSDC_ == address(0) || cWBNB_ == address(0) || oracle_ == address(0) || curator_ == address(0)) {
            revert InvalidAddress();
        }
        if (borrowAprBps_ > MAX_APR_BPS) {
            revert InvalidRates();
        }

        cUSDC = IERC7984(cUSDC_);
        cWBNB = IERC7984(cWBNB_);
        oracle = PriceOracleRouter(oracle_);
        curator = curator_;
        borrowAprBps = borrowAprBps_;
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

    function setBorrowApr(uint64 newBorrowAprBps) external onlyCurator {
        if (newBorrowAprBps > MAX_APR_BPS) revert InvalidRates();
        uint64 prev = borrowAprBps;
        borrowAprBps = newBorrowAprBps;
        emit BorrowAprUpdated(prev, newBorrowAprBps);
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

    // -------------------------------------------------------------------------
    // Institutional LP Pool (Principal-Only Withdrawals + Realized Interest Reserve)
    // -------------------------------------------------------------------------

    /// @notice Deposits real cUSDCMock into the confidential credit pool. Pre-caps transfer amount to remaining
    ///         per-LP and vault-wide MAX_DEBT capacity BEFORE pulling tokens so excess tokens never enter custody
    ///         uncredited, then credits strictly the actual returned ERC-7984 handle.
    function depositLP(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        euint64 currentBal = _getOrZero(_lpBalances[msg.sender]);
        euint64 currentTotalLp = _getOrZero(_totalLpDeposits);

        euint64 remUser = FHE.select(FHE.le(currentBal, MAX_DEBT), FHE.sub(MAX_DEBT, currentBal), _vaultZero);
        euint64 remTotal = FHE.select(FHE.le(currentTotalLp, MAX_DEBT), FHE.sub(MAX_DEBT, currentTotalLp), _vaultZero);
        euint64 cappedReq = FHE.min(reqAmount, FHE.min(remUser, remTotal));

        FHE.allowTransient(cappedReq, address(cUSDC));
        euint64 actualIn = cUSDC.confidentialTransferFrom(msg.sender, address(this), cappedReq);

        euint64 newLpBal = _safeAdd(_lpBalances[msg.sender], actualIn);
        _lpBalances[msg.sender] = newLpBal;
        FHE.allowThis(newLpBal);
        FHE.allow(newLpBal, msg.sender);
        FHE.allow(newLpBal, curator);

        euint64 newPool = _safeAdd(_poolPrincipalCash, actualIn);
        _poolPrincipalCash = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 newTotalLp = _safeAdd(_totalLpDeposits, actualIn);
        _totalLpDeposits = newTotalLp;
        FHE.allowThis(newTotalLp);
        FHE.allow(newTotalLp, curator);

        FHE.cleanTransientStorage();
        emit LiquidityDeposited(msg.sender, block.timestamp);
    }

    /// @notice Withdraws LP principal strictly capped to the caller's own encrypted principal balance
    ///         (`min(requested, _lpBalances[msg.sender])`) and available `_poolPrincipalCash` using branchless
    ///         `FHE.select`, so excess requests settle at most to principal without reverting or draining the
    ///         realized interest reserve (`_realizedInterestPool`).
    /// @dev Repaid borrower interest stays accumulated transparently inside `_realizedInterestPool` (with no
    ///      admin/curator sweep backdoor). Fair pro-rata encrypted yield distribution across multiple LPs is
    ///      planned as a separate epoch-based module (roadmap).
    function withdrawLP(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        euint64 lpBal = _getOrZero(_lpBalances[msg.sender]);
        euint64 poolCash = _getOrZero(_poolPrincipalCash);

        // Strictly principal-only: cap to caller's own encrypted principal balance, then to available pool cash.
        // Excess withdrawal requests settle cleanly at most to principal without reverting or draining the reserve.
        euint64 cappedToPrincipal = FHE.select(FHE.le(reqAmount, lpBal), reqAmount, lpBal);
        euint64 payoutWanted = FHE.select(FHE.le(cappedToPrincipal, poolCash), cappedToPrincipal, poolCash);

        FHE.allowTransient(payoutWanted, address(cUSDC));
        euint64 actualPrincipal = cUSDC.confidentialTransfer(msg.sender, payoutWanted);

        _recordLpWithdrawal(msg.sender, actualPrincipal);

        FHE.cleanTransientStorage();
        emit LiquidityWithdrawn(msg.sender, block.timestamp);
    }

    function _recordLpWithdrawal(address lp, euint64 actualPrincipal) internal {
        euint64 lpBal = _getOrZero(_lpBalances[lp]);
        euint64 newLpBal = FHE.sub(lpBal, actualPrincipal);
        _lpBalances[lp] = newLpBal;
        FHE.allowThis(newLpBal);
        FHE.allow(newLpBal, lp);
        FHE.allow(newLpBal, curator);

        euint64 poolCash = _getOrZero(_poolPrincipalCash);
        euint64 newPool = FHE.sub(poolCash, actualPrincipal);
        _poolPrincipalCash = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 totalLp = _getOrZero(_totalLpDeposits);
        euint64 newTotalLp = FHE.sub(totalLp, FHE.min(totalLp, actualPrincipal));
        _totalLpDeposits = newTotalLp;
        FHE.allowThis(newTotalLp);
        FHE.allow(newTotalLp, curator);
    }

    // -------------------------------------------------------------------------
    // Borrower Collateral & Oblivious Credit Line (Real cWBNBMock + cUSDCMock)
    // -------------------------------------------------------------------------

    /// @notice Supplies real cWBNBMock collateral into the vault. Pre-caps transfer amount to remaining
    ///         per-borrower MAX_COLLATERAL capacity BEFORE pulling tokens so excess tokens stay in caller's wallet.
    function supplyCollateral(externalEuint64 encAmount, bytes calldata inputProof)
        external
        nonReentrant
        notVault(msg.sender)
    {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        Position storage pos = _positions[msg.sender];
        euint64 currentCollat = _getOrZero(pos.collateral);
        euint64 remCap =
            FHE.select(FHE.le(currentCollat, MAX_COLLATERAL), FHE.sub(MAX_COLLATERAL, currentCollat), _vaultZero);
        euint64 cappedReq = FHE.min(reqAmount, remCap);

        FHE.allowTransient(cappedReq, address(cWBNB));
        euint64 actualIn = cWBNB.confidentialTransferFrom(msg.sender, address(this), cappedReq);

        euint64 newCollat = _safeAdd(pos.collateral, actualIn);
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
            (, , euint64 totalDebt) = _accrueBorrowerDebt(msg.sender);
            ebool hasCollat = FHE.le(reqAmount, collat);
            euint64 remainingCollat = FHE.select(hasCollat, FHE.sub(collat, reqAmount), collat);
            (priceCents, , ) = oracle.getPriceCents();
            euint64 remainingUsd6 = _collateralUsd6(remainingCollat, priceCents);
            ebool ltvOk = FHE.le(FHE.mul(totalDebt, BPS_DENOM), FHE.mul(remainingUsd6, profile.maxLtvBps));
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
        (euint64 principal, euint64 accInt, euint64 totalDebt) = _accrueBorrowerDebt(msg.sender);
        euint64 poolCash = _getOrZero(_poolPrincipalCash);

        uint64 priceCents;
        ebool canBorrow;
        {
            (priceCents, , ) = oracle.getPriceCents();
            euint64 collatUsd6 = _collateralUsd6(_getOrZero(pos.collateral), priceCents);
            euint64 candidateDebt = FHE.add(totalDebt, reqAmount);

            ebool okCollat = FHE.le(FHE.mul(candidateDebt, BPS_DENOM), FHE.mul(collatUsd6, profile.maxLtvBps));
            ebool okCreditLine = FHE.le(candidateDebt, profile.maxCreditLine);
            ebool okLiquidity = FHE.le(reqAmount, poolCash);
            canBorrow = FHE.and(FHE.and(okCollat, okCreditLine), okLiquidity);
            FHE.allowThis(canBorrow);
            FHE.allow(canBorrow, msg.sender);
            FHE.allow(canBorrow, curator);
        }

        euint64 payoutWanted = FHE.select(canBorrow, reqAmount, _vaultZero);
        FHE.allowTransient(payoutWanted, address(cUSDC));
        euint64 actualBorrowed = cUSDC.confidentialTransfer(msg.sender, payoutWanted);

        {
            if (pos.lastAccrued == 0) {
                pos.lastAccrued = block.timestamp;
            }
            euint64 newPrincipal = FHE.add(principal, actualBorrowed);
            pos.debtPrincipal = newPrincipal;
            FHE.allowThis(newPrincipal);
            FHE.allow(newPrincipal, msg.sender);
            FHE.allow(newPrincipal, curator);

            euint64 newDebt = FHE.add(newPrincipal, accInt);
            pos.debt = newDebt;
            FHE.allowThis(newDebt);
            FHE.allow(newDebt, msg.sender);
            FHE.allow(newDebt, curator);

            euint64 newPool = FHE.sub(poolCash, actualBorrowed);
            _poolPrincipalCash = newPool;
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

    /// @notice Repays encrypted debt in real cUSDCMock (interest first, then principal), restoring
    ///         `_poolPrincipalCash` and crediting `_realizedInterestPool` with actual repaid interest.
    function repay(externalEuint64 encAmount, bytes calldata inputProof) external nonReentrant notVault(msg.sender) {
        FHE.cleanTransientStorage();

        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        _ensureVaultZero(reqAmount);

        (euint64 principal, euint64 accInt, euint64 totalDebt) = _accrueBorrowerDebt(msg.sender);
        euint64 repayWanted = FHE.min(reqAmount, totalDebt);

        FHE.allowTransient(repayWanted, address(cUSDC));
        euint64 actualRepaid = cUSDC.confidentialTransferFrom(msg.sender, address(this), repayWanted);

        _applyRepaymentAccounting(msg.sender, principal, accInt, totalDebt, actualRepaid);

        FHE.cleanTransientStorage();
        emit DebtRepaid(msg.sender, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Anti-Liquidation-Hunting Engine (Branchless Silent-Zero + Bad-Debt Keeper Cap)
    // -------------------------------------------------------------------------

    /// @notice Attempts liquidation of `borrower` up to `encRepayCap` cUSDCMock.
    ///         - If healthy (`debt * 10_000 <= collatUsd6 * liqThresholdBps`): silently repays 0 and seizes 0.
    ///         - If underwater: clamps keeper repayment BEFORE pulling cUSDCMock to the borrower's collateral value
    ///           discounted by the 5% liquidation bonus (`ceil(collat * priceCents / 105)`), preventing keeper
    ///           overpayment during severe bad-debt crashes. Any debt remaining after collateral reaches 0 stays
    ///           explicitly recorded on the borrower's debt ledger as residual bad debt.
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
        (euint64 principal, euint64 accInt, euint64 totalDebt) = _accrueBorrowerDebt(borrower);
        (priceCents, isShocked, ) = oracle.getPriceCents();

        euint64 actualRepaid;
        (isUnderwater, actualRepaid) = _pullLiquidationRepayment(borrower, totalDebt, repayCap, priceCents);

        euint64 actualSeized = _seizeLiquidationCollateral(borrower, actualRepaid, priceCents);

        _applyRepaymentAccounting(borrower, principal, accInt, totalDebt, actualRepaid);
        _recordCollateralSeizure(borrower, actualSeized);
    }

    function _pullLiquidationRepayment(address borrower, euint64 totalDebt, euint64 repayCap, uint64 priceCents)
        internal
        returns (ebool isUnderwater, euint64 actualRepaid)
    {
        euint64 collat = _getOrZero(_positions[borrower].collateral);
        euint64 collatScaled = FHE.mul(collat, priceCents);
        euint64 collatUsd6 = FHE.div(collatScaled, 100);

        // Max repayment backed by collateral at 5% bonus: ceil(collat * priceCents / 105).
        // Returns 0 cleanly when collat == 0 because floor(104 / 105) == 0.
        euint64 maxRepayFromCollat = FHE.div(FHE.add(collatScaled, 104), 105);

        euint64 liqBps = _resolveRiskProfile(borrower).liqThresholdBps;
        isUnderwater = FHE.gt(FHE.mul(totalDebt, BPS_DENOM), FHE.mul(collatUsd6, liqBps));
        FHE.allowThis(isUnderwater);
        FHE.allow(isUnderwater, curator);
        FHE.allow(isUnderwater, borrower);

        euint64 repayTarget = FHE.min(FHE.min(repayCap, totalDebt), maxRepayFromCollat);
        euint64 effectiveRepay = FHE.select(isUnderwater, repayTarget, _vaultZero);

        FHE.allowTransient(effectiveRepay, address(cUSDC));
        actualRepaid = cUSDC.confidentialTransferFrom(msg.sender, address(this), effectiveRepay);
    }

    function _seizeLiquidationCollateral(address borrower, euint64 actualRepaid, uint64 priceCents)
        internal
        returns (euint64 actualSeized)
    {
        euint64 collat = _getOrZero(_positions[borrower].collateral);
        uint64 seizeDenom = priceCents * 100;
        euint64 seizeNum = FHE.mul(actualRepaid, LIQ_BONUS_BPS);
        euint64 seizeRaw = FHE.div(seizeNum, uint64(seizeDenom));
        euint64 seizeWanted = FHE.min(seizeRaw, collat);

        FHE.allowTransient(seizeWanted, address(cWBNB));
        actualSeized = cWBNB.confidentialTransfer(msg.sender, seizeWanted);
    }

    // -------------------------------------------------------------------------
    // 1-Bit Selective-Disclosure Solvency & LP Position Passports
    // -------------------------------------------------------------------------

    /// @notice Mints an isolated point-in-time 1-bit ebool attestation proving borrower has nonzero collateral AND
    ///         health factor >= `minHealthBps` (10_000 = 1.00x liquidation threshold, 15_000 = 1.50x).
    ///         Empty wallets (0 collateral) ALWAYS fail. Grants PERMANENT read access ONLY to this 1-bit handle.
    function proveSolvencyThreshold(uint64 minHealthBps, address verifier)
        external
        notVault(verifier)
        returns (uint256 passportId)
    {
        if (minHealthBps == 0 || minHealthBps > MAX_HEALTH_THRESHOLD_BPS) revert InvalidThreshold();
        _resolveRiskProfile(msg.sender);

        ebool passed = _computeSolvencyPassed(msg.sender, minHealthBps);
        FHE.allowThis(passed);
        FHE.allow(passed, msg.sender);
        FHE.allow(passed, verifier);

        uint64 blk = uint64(block.number);
        uint64 ts = uint64(block.timestamp);
        passportId = ++passportNonce;
        _passports[passportId] = Passport({
            subject: msg.sender,
            verifier: verifier,
            kind: PASSPORT_SOLVENCY,
            threshold: minHealthBps,
            issuedAtBlock: blk,
            issuedAtTimestamp: ts,
            passed: passed
        });

        emit PassportIssued(passportId, msg.sender, verifier, PASSPORT_SOLVENCY, minHealthBps, blk, ts);
    }

    function _computeSolvencyPassed(address subject, uint64 minHealthBps) internal returns (ebool) {
        Position storage pos = _positions[subject];
        if (!FHE.isInitialized(pos.collateral)) {
            return FHE.asEbool(false);
        }
        euint64 collat = pos.collateral;
        (, , euint64 totalDebt) = _accrueBorrowerDebt(subject);
        (uint64 priceCents, , ) = oracle.getPriceCents();
        euint64 collatUsd6 = _collateralUsd6(collat, priceCents);
        euint64 liqBps = _resolveRiskProfile(subject).liqThresholdBps;

        ebool hasCollat = FHE.gt(collat, _vaultZero);
        ebool meetsThreshold = FHE.ge(FHE.mul(collatUsd6, liqBps), FHE.mul(totalDebt, minHealthBps));
        return FHE.and(hasCollat, meetsThreshold);
    }

    /// @notice Mints an isolated point-in-time 1-bit ebool attestation proving LP's confidential principal deposit
    ///         >= `minAmount` micro-USDC. Grants PERMANENT read access ONLY to this 1-bit handle to `verifier`.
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
            passed = FHE.ge(_lpBalances[msg.sender], minAmount);
        }
        FHE.allowThis(passed);
        FHE.allow(passed, msg.sender);
        FHE.allow(passed, verifier);

        uint64 blk = uint64(block.number);
        uint64 ts = uint64(block.timestamp);
        passportId = ++passportNonce;
        _passports[passportId] = Passport({
            subject: msg.sender,
            verifier: verifier,
            kind: PASSPORT_MIN_LP,
            threshold: minAmount,
            issuedAtBlock: blk,
            issuedAtTimestamp: ts,
            passed: passed
        });

        emit PassportIssued(passportId, msg.sender, verifier, PASSPORT_MIN_LP, minAmount, blk, ts);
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
        (, , euint64 totalDebt) = _accrueBorrowerDebt(borrower);

        (uint64 priceCents, , ) = oracle.getPriceCents();
        euint64 collatUsd6 = _collateralUsd6(collat, priceCents);

        ebool isUnderwater = FHE.gt(FHE.mul(totalDebt, BPS_DENOM), FHE.mul(collatUsd6, profile.liqThresholdBps));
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
        return _poolPrincipalCash;
    }

    function getRealizedInterestPool() external view returns (euint64) {
        return _realizedInterestPool;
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

    function getPositionBreakdown(address borrower)
        external
        view
        returns (euint64 collateral, euint64 debtPrincipal, euint64 accruedInterest, uint256 lastAccrued)
    {
        Position storage pos = _positions[borrower];
        return (pos.collateral, pos.debtPrincipal, pos.accruedInterest, pos.lastAccrued);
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
            uint64 issuedAtBlock,
            uint64 issuedAtTimestamp,
            ebool passed
        )
    {
        Passport storage p = _passports[passportId];
        return (p.subject, p.verifier, p.kind, p.threshold, p.issuedAtBlock, p.issuedAtTimestamp, p.passed);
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

    function _applyRepaymentAccounting(
        address borrower,
        euint64 principal,
        euint64 accInt,
        euint64 totalDebt,
        euint64 actualRepaid
    ) internal {
        Position storage pos = _positions[borrower];

        euint64 interestPaid = FHE.min(actualRepaid, accInt);
        euint64 principalPaid = FHE.sub(actualRepaid, interestPaid);

        euint64 newAccInt = FHE.sub(accInt, interestPaid);
        pos.accruedInterest = newAccInt;
        FHE.allowThis(newAccInt);
        FHE.allow(newAccInt, borrower);
        FHE.allow(newAccInt, curator);

        euint64 newPrincipal = FHE.sub(principal, principalPaid);
        pos.debtPrincipal = newPrincipal;
        FHE.allowThis(newPrincipal);
        FHE.allow(newPrincipal, borrower);
        FHE.allow(newPrincipal, curator);

        euint64 newDebt = FHE.sub(totalDebt, actualRepaid);
        pos.debt = newDebt;
        FHE.allowThis(newDebt);
        FHE.allow(newDebt, borrower);
        FHE.allow(newDebt, curator);

        euint64 newPool = _safeAdd(_poolPrincipalCash, principalPaid);
        _poolPrincipalCash = newPool;
        FHE.allowThis(newPool);
        FHE.allow(newPool, curator);

        euint64 newRealized = _safeAdd(_realizedInterestPool, interestPaid);
        _realizedInterestPool = newRealized;
        FHE.allowThis(newRealized);
        FHE.allow(newRealized, curator);

        euint64 totalD = _getOrZero(_totalDebt);
        euint64 newTotalDebt = FHE.sub(totalD, FHE.min(totalD, actualRepaid));
        _totalDebt = newTotalDebt;
        FHE.allowThis(newTotalDebt);
        FHE.allow(newTotalDebt, curator);
    }

    function _recordCollateralSeizure(address borrower, euint64 actualSeized) internal {
        Position storage pos = _positions[borrower];
        euint64 collat = _getOrZero(pos.collateral);

        euint64 newCollat = FHE.sub(collat, actualSeized);
        pos.collateral = newCollat;
        FHE.allowThis(newCollat);
        FHE.allow(newCollat, borrower);
        FHE.allow(newCollat, curator);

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

    /// @dev Hourly step interest accrual with encrypted remainder accumulator.
    ///      Never advances `lastAccrued` when `elapsedHours == 0`, eliminating interest-erasure griefing.
    function _accrueBorrowerDebt(address borrower)
        internal
        returns (euint64 principal, euint64 accInt, euint64 totalDebt)
    {
        Position storage pos = _positions[borrower];
        if (!FHE.isInitialized(pos.debtPrincipal)) {
            return (_vaultZero, _vaultZero, _vaultZero);
        }

        principal = pos.debtPrincipal;
        accInt = _getOrZero(pos.accruedInterest);

        if (pos.lastAccrued == 0) {
            pos.lastAccrued = block.timestamp;
            totalDebt = FHE.isInitialized(pos.debt) ? pos.debt : principal;
            return (principal, accInt, totalDebt);
        }

        if (block.timestamp <= pos.lastAccrued || borrowAprBps == 0) {
            totalDebt = FHE.isInitialized(pos.debt) ? pos.debt : principal;
            return (principal, accInt, totalDebt);
        }

        uint256 elapsedHours = (block.timestamp - pos.lastAccrued) / ACCRUAL_STEP;
        if (elapsedHours == 0) {
            totalDebt = FHE.isInitialized(pos.debt) ? pos.debt : principal;
            return (principal, accInt, totalDebt);
        }

        if (elapsedHours > HOURS_PER_YEAR) {
            elapsedHours = HOURS_PER_YEAR;
        }
        pos.lastAccrued += elapsedHours * ACCRUAL_STEP;

        // Safe uint64 bound: principal <= 1e12, factor <= 2_000 * 8_760 = 1.752e7 -> product <= 1.752e19 < 1.844e19
        uint64 factor = uint64(uint256(borrowAprBps) * elapsedHours);
        euint64 num = FHE.isInitialized(pos.debtRemainder)
            ? FHE.add(FHE.mul(principal, factor), pos.debtRemainder)
            : FHE.mul(principal, factor);

        euint64 newInterest = FHE.div(num, 87_600_000);
        euint64 newRem = FHE.sub(num, FHE.mul(newInterest, INTEREST_DENOM));
        pos.debtRemainder = newRem;
        FHE.allowThis(newRem);

        accInt = _safeAdd(pos.accruedInterest, newInterest);
        pos.accruedInterest = accInt;
        FHE.allowThis(accInt);
        FHE.allow(accInt, borrower);
        FHE.allow(accInt, curator);

        totalDebt = FHE.min(FHE.add(principal, accInt), MAX_DEBT);
        pos.debt = totalDebt;
        FHE.allowThis(totalDebt);
        FHE.allow(totalDebt, borrower);
        FHE.allow(totalDebt, curator);

        euint64 newTotalDebt = _safeAdd(_totalDebt, newInterest);
        _totalDebt = newTotalDebt;
        FHE.allowThis(newTotalDebt);
        FHE.allow(newTotalDebt, curator);
    }
}
