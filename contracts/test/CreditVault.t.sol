// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {IACL} from "@fhevm/solidity/lib/Impl.sol";
import {ZamaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {EncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {console2} from "forge-std/console2.sol";

import {WBNBMock} from "../src/WBNBMock.sol";
import {cWBNBMock} from "../src/cWBNBMock.sol";
import {PriceOracleRouter} from "../src/PriceOracleRouter.sol";
import {CreditVault} from "../src/CreditVault.sol";
import {MockAggregatorV3} from "./mocks/MockAggregatorV3.sol";
import {LocalUSDCMock, LocalCUSDCWrapper} from "./mocks/LocalCUSDCMock.sol";

contract CreditVaultTest is TestFhevm {
    LocalUSDCMock internal usdc;
    LocalCUSDCWrapper internal cUSDC;
    WBNBMock internal wbnb;
    cWBNBMock internal cWBNB;
    MockAggregatorV3 internal feed;
    PriceOracleRouter internal oracle;
    CreditVault internal vault;

    address internal curator;
    uint256 internal curatorKey;
    address internal lp;
    uint256 internal lpKey;
    address internal borrower;
    uint256 internal borrowerKey;
    address internal keeper;
    uint256 internal keeperKey;
    address internal verifier;
    uint256 internal verifierKey;
    address internal stranger;
    uint256 internal strangerKey;

    uint64 internal constant INITIAL_BNB_PRICE_8DEC = 440_00000000; // $440.00 (matches live Chain 97 feed)
    uint64 internal constant BORROW_APR_BPS = 800; // 8.00% APR
    uint64 internal constant LP_YIELD_APR_BPS = 500; // 5.00% APR

    function setUp() public override {
        super.setUp();
        vm.warp(1_798_000_000);

        (curator, curatorKey) = makeAddrAndKey("curator");
        (lp, lpKey) = makeAddrAndKey("lp");
        (borrower, borrowerKey) = makeAddrAndKey("borrower");
        (keeper, keeperKey) = makeAddrAndKey("keeper");
        (verifier, verifierKey) = makeAddrAndKey("verifier");
        (stranger, strangerKey) = makeAddrAndKey("stranger");

        usdc = new LocalUSDCMock();
        cUSDC = new LocalCUSDCWrapper(IERC20(address(usdc)));
        wbnb = new WBNBMock();
        cWBNB = new cWBNBMock(IERC20(address(wbnb)));
        feed = new MockAggregatorV3(8, "BNB / USD", int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        oracle = new PriceOracleRouter(address(feed), curator, 1 days);
        vault = new CreditVault(
            address(cUSDC),
            address(cWBNB),
            address(oracle),
            curator,
            BORROW_APR_BPS,
            LP_YIELD_APR_BPS
        );
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    function _mintAndWrapUSDC(address user, uint64 amount) internal {
        vm.startPrank(user);
        usdc.mint(user, amount);
        usdc.approve(address(cUSDC), amount);
        cUSDC.wrap(user, amount);
        cUSDC.setOperator(address(vault), uint48(block.timestamp + 365 days));
        vm.stopPrank();
    }

    function _mintAndWrapWBNB(address user, uint64 amount) internal {
        vm.startPrank(user);
        wbnb.mint(user, amount);
        wbnb.approve(address(cWBNB), amount);
        cWBNB.wrap(user, amount);
        cWBNB.setOperator(address(vault), uint48(block.timestamp + 365 days));
        vm.stopPrank();
    }

    /// @notice External wrappers so vm.expectRevert targets the full decrypt call (not enterUnmetered()).
    function externalDecryptUint64(euint64 handle, address contractAddr, uint256 userKey) external returns (uint64) {
        return decrypt(handle, contractAddr, userKey);
    }

    function externalDecryptBool(ebool handle, address contractAddr, uint256 userKey) external returns (bool) {
        return decrypt(handle, contractAddr, userKey);
    }

    function _configureBorrower(address b, uint64 maxLine, uint64 maxLtvBps, uint64 liqBps) internal {
        EncryptedInput memory enc =
            encryptValues(tvUint64(maxLine), tvUint64(maxLtvBps), tvUint64(liqBps), address(vault), curator);
        vm.prank(curator);
        vault.setBorrowerRiskProfile(
            b,
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.inputProof()
        );
    }

    function _depositLP(address user, uint64 amount) internal {
        (externalEuint64 encAmt, bytes memory proof) = encryptUint64(amount, address(vault), user);
        vm.prank(user);
        vault.depositLP(encAmt, proof);
    }

    function _supplyCollateral(address user, uint64 amount) internal {
        (externalEuint64 encAmt, bytes memory proof) = encryptUint64(amount, address(vault), user);
        vm.prank(user);
        vault.supplyCollateral(encAmt, proof);
    }

    function _borrow(address user, uint64 amount) internal returns (uint256 nonce) {
        (externalEuint64 encAmt, bytes memory proof) = encryptUint64(amount, address(vault), user);
        vm.prank(user);
        nonce = vault.borrow(encAmt, proof);
    }

    function _repay(address user, uint64 amount) internal {
        (externalEuint64 encAmt, bytes memory proof) = encryptUint64(amount, address(vault), user);
        vm.prank(user);
        vault.repay(encAmt, proof);
    }

    function _liquidate(address k, address b, uint64 repayCap) internal returns (uint256 nonce) {
        (externalEuint64 encCap, bytes memory proof) = encryptUint64(repayCap, address(vault), k);
        vm.prank(k);
        nonce = vault.liquidate(b, encCap, proof);
    }

    function _assertHcuUnderCaps(string memory label, FhevmHCUMeter memory hcu) internal pure {
        console2.log(string.concat("[HCU] ", label, " tx:"), hcu.transaction);
        console2.log(string.concat("[HCU] ", label, " depth:"), hcu.maxHandle);
        assertGt(hcu.transaction, 0, "expected metered FHE ops");
        assertLt(hcu.transaction, 20_000_000, "tx HCU exceeded 20M Chain 97 cap");
        assertLt(hcu.maxHandle, 5_000_000, "depth HCU exceeded 5M Chain 97 cap");
    }

    // -------------------------------------------------------------------------
    // 1. Happy Path Lifecycle + Interest Accrual + LP Yield Withdrawal
    // -------------------------------------------------------------------------

    function test_fullCreditLifecycleWithInterestAndYield() public {
        // LP funds 100,000 cUSDC
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);

        // Curator sets borrower: $50,000 credit line, 70% max LTV, 80% liq threshold
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        // Borrower supplies 100 WBNB ($44,000 at $440/BNB) -> max LTV borrow = $30,800
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);

        // Borrower draws $25,000 cUSDC (healthy: 56.8% LTV < 70%)
        uint256 bNonce = _borrow(borrower, 25_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(bNonce), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 25_000e6);

        (euint64 colH, euint64 debtH, ) = vault.getPosition(borrower);
        assertEq(decrypt(colH, address(vault), borrowerKey), 100e6);
        assertEq(decrypt(debtH, address(vault), borrowerKey), 25_000e6);

        // Warp 182.5 days (~half year -> 4.00% borrower interest = $1,000; 2.50% LP yield = $2,500)
        vm.warp(block.timestamp + 182.5 days);

        // Borrower mints extra USDC to cover interest and repays full $26,000
        _mintAndWrapUSDC(borrower, 2_000e6);
        _repay(borrower, 26_000e6);

        (, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 101_000e6);

        // LP withdraws $101,000 (principal + $1,000 backed interest)
        (externalEuint64 encWithdraw, bytes memory wProof) = encryptUint64(101_000e6, address(vault), lp);
        vm.prank(lp);
        vault.withdrawLP(encWithdraw, wProof);

        assertEq(decrypt(cUSDC.confidentialBalanceOf(lp), address(cUSDC), lpKey), 101_000e6);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 0);
    }

    // -------------------------------------------------------------------------
    // 2. Oblivious Underwriting: Over-LTV & Over-Credit-Line Silent Zero + ACL Isolation
    // -------------------------------------------------------------------------

    function test_overBorrowSilentlyZeroAndCuratorCeilingHiddenFromBorrower() public {
        _mintAndWrapUSDC(lp, 200_000e6);
        _depositLP(lp, 200_000e6);

        // Curator sets tight hidden ceiling: $10,000 line, 70% LTV, 80% liq
        _configureBorrower(borrower, 10_000e6, 7_000, 8_000);

        // ACL Isolation: borrower CANNOT decrypt their own maxCreditLine, maxLtvBps, or liqThresholdBps
        (, euint64 lineH, euint64 ltvH, euint64 liqH) = vault.getRiskProfile(borrower);
        assertEq(decrypt(lineH, address(vault), curatorKey), 10_000e6);
        assertEq(decrypt(ltvH, address(vault), curatorKey), 7_000);
        assertEq(decrypt(liqH, address(vault), curatorKey), 8_000);

        vm.expectRevert();
        this.externalDecryptUint64(lineH, address(vault), borrowerKey);

        vm.expectRevert();
        this.externalDecryptUint64(ltvH, address(vault), borrowerKey);

        vm.expectRevert();
        this.externalDecryptUint64(liqH, address(vault), borrowerKey);

        // Borrower supplies 100 WBNB ($44,000 -> 70% LTV would allow $30,800, but hidden ceiling is $10,000!)
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);

        // Attempt $15,000 borrow -> exceeds hidden $10,000 ceiling -> MUST NOT REVERT, silently transfers 0!
        uint256 n1 = _borrow(borrower, 15_000e6);
        assertFalse(decrypt(vault.getBorrowApproved(n1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 0);
        (, euint64 debt1, ) = vault.getPosition(borrower);
        assertEq(decrypt(debt1, address(vault), borrowerKey), 0);

        // Attempt $9,000 borrow -> within both LTV and hidden ceiling -> succeeds!
        uint256 n2 = _borrow(borrower, 9_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(n2), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 9_000e6);
    }

    function test_overLtvBorrowSilentlyZero() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 100_000e6, 6_000, 8_000); // 60% LTV

        // 10 WBNB = $4,400 -> 60% LTV max = $2,640
        _mintAndWrapWBNB(borrower, 10e6);
        _supplyCollateral(borrower, 10e6);

        // Try borrowing $2,641 -> silent zero
        uint256 n1 = _borrow(borrower, 2_641e6);
        assertFalse(decrypt(vault.getBorrowApproved(n1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 0);

        // Borrow $2,640 -> succeeds
        uint256 n2 = _borrow(borrower, 2_640e6);
        assertTrue(decrypt(vault.getBorrowApproved(n2), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 2_640e6);
    }

    // -------------------------------------------------------------------------
    // 3. Anti-Liquidation-Hunting: Healthy Probe Silently Zeroes, Post-Shock Liquidates
    // -------------------------------------------------------------------------

    function test_healthyLiquidationHuntSilentlyZeroesThenShockTriggersRealLiquidation() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000); // 80% liq threshold

        // 100 WBNB @ $440 = $44,000; borrow $28,000 (63.6% LTV -> healthy; liq cliff is $350/BNB)
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        // Keeper / liquidation hunter prepares 50,000 cUSDC and probes healthy borrower
        _mintAndWrapUSDC(keeper, 50_000e6);
        uint256 liqNonce1 = _liquidate(keeper, borrower, 28_000e6);

        // Healthy hunt MUST NOT revert, moves 0 cUSDC from keeper, seizes 0 cWBNB!
        assertFalse(decrypt(vault.getLiquidationTriggered(liqNonce1), address(vault), curatorKey));
        assertFalse(decrypt(vault.getLiquidationTriggered(liqNonce1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey), 50_000e6);
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 0);

        // Keeper CANNOT decrypt liquidationTriggered, borrower collateral, or borrower debt!
        ebool trigH = vault.getLiquidationTriggered(liqNonce1);
        vm.expectRevert();
        this.externalDecryptBool(trigH, address(vault), keeperKey);

        (euint64 colH, euint64 debtH, ) = vault.getPosition(borrower);
        vm.expectRevert();
        this.externalDecryptUint64(colH, address(vault), keeperKey);
        vm.expectRevert();
        this.externalDecryptUint64(debtH, address(vault), keeperKey);

        // Now Curator activates Stress-Test Price Shock: BNB crashes to $300.00 (30_000 cents)
        // Collateral value = $30,000; 80% liq limit = $24,000 < $28,000 debt -> UNDERWATER!
        vm.prank(curator);
        oracle.setPriceShock(30_000);

        uint256 liqNonce2 = _liquidate(keeper, borrower, 28_000e6);
        assertTrue(decrypt(vault.getLiquidationTriggered(liqNonce2), address(vault), curatorKey));

        // Expected seizure = ($28,000 * 1.05) / $300 = $29,400 / $300 = 98.000000 WBNB
        assertEq(decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey), 22_000e6);
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 98e6);

        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 2e6);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 100_000e6);

        // Clear shock restores live Chainlink ($440.00)
        vm.prank(curator);
        oracle.clearPriceShock();
        (uint64 restoredPrice, bool isShocked, ) = oracle.getPriceCents();
        assertEq(restoredPrice, 44_000);
        assertFalse(isShocked);
    }

    // -------------------------------------------------------------------------
    // 4. Collateral Withdrawal Guard (Branchless Silent Zero on LTV Breach)
    // -------------------------------------------------------------------------

    function test_withdrawCollateralRespectsLtvSilently() public {
        _mintAndWrapUSDC(lp, 50_000e6);
        _depositLP(lp, 50_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        // 100 WBNB ($44,000), borrow $22,000 (50% LTV). Min collateral for 70% LTV = 71.43 WBNB.
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 22_000e6);

        // Try withdrawing 40 WBNB (remaining 60 WBNB = $26,400 -> 70% = $18,480 < $22,000) -> silent 0!
        (externalEuint64 encW1, bytes memory p1) = encryptUint64(40e6, address(vault), borrower);
        vm.prank(borrower);
        uint256 wNonce1 = vault.withdrawCollateral(encW1, p1);
        assertFalse(decrypt(vault.getWithdrawCollateralApproved(wNonce1), address(vault), borrowerKey));
        assertEq(decrypt(cWBNB.confidentialBalanceOf(borrower), address(cWBNB), borrowerKey), 0);

        // Withdraw 20 WBNB (remaining 80 WBNB = $35,200 -> 70% = $24,640 >= $22,000) -> succeeds!
        (externalEuint64 encW2, bytes memory p2) = encryptUint64(20e6, address(vault), borrower);
        vm.prank(borrower);
        uint256 wNonce2 = vault.withdrawCollateral(encW2, p2);
        assertTrue(decrypt(vault.getWithdrawCollateralApproved(wNonce2), address(vault), borrowerKey));
        assertEq(decrypt(cWBNB.confidentialBalanceOf(borrower), address(cWBNB), borrowerKey), 20e6);
    }

    // -------------------------------------------------------------------------
    // 5. 1-Bit Selective-Disclosure Passports + Strict Verifier Isolation
    // -------------------------------------------------------------------------

    function test_solvencyAndPositionPassportsWithStrictIsolation() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        // 100 WBNB @ $440 = $44,000; 80% liq = $35,200; debt = $20,000 -> Health Factor = 1.76x (17_600 bps)
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 20_000e6);

        // Prove health >= 1.50x (15_000 bps) -> PASS
        vm.prank(borrower);
        uint256 pId1 = vault.proveSolvencyThreshold(15_000, verifier);
        (, , , , , ebool pass1) = vault.getPassport(pId1);
        assertTrue(decrypt(pass1, address(vault), verifierKey));

        // Prove health >= 2.00x (20_000 bps) -> FAIL
        vm.prank(borrower);
        uint256 pId2 = vault.proveSolvencyThreshold(20_000, verifier);
        (, , , , , ebool pass2) = vault.getPassport(pId2);
        assertFalse(decrypt(pass2, address(vault), verifierKey));

        // STRICT ISOLATION: verifier CANNOT decrypt borrower collateral/debt; stranger CANNOT decrypt passport!
        (euint64 colH, euint64 debtH, ) = vault.getPosition(borrower);
        vm.expectRevert();
        this.externalDecryptUint64(colH, address(vault), verifierKey);
        vm.expectRevert();
        this.externalDecryptUint64(debtH, address(vault), verifierKey);
        vm.expectRevert();
        this.externalDecryptBool(pass1, address(vault), strangerKey);

        // LP 1-bit Position Passport: LP has $100,000 -> >= $50,000 PASS, >= $150,000 FAIL
        vm.prank(lp);
        uint256 lpPass1 = vault.proveMinPosition(50_000e6, verifier);
        (, , , , , ebool lpRes1) = vault.getPassport(lpPass1);
        assertTrue(decrypt(lpRes1, address(vault), verifierKey));

        vm.prank(lp);
        uint256 lpPass2 = vault.proveMinPosition(150_000e6, verifier);
        (, , , , , ebool lpRes2) = vault.getPassport(lpPass2);
        assertFalse(decrypt(lpRes2, address(vault), verifierKey));

        // Verifier CANNOT decrypt LP's actual deposit balance!
        euint64 lpBalH = vault.getLpBalance(lp);
        vm.expectRevert();
        this.externalDecryptUint64(lpBalH, address(vault), verifierKey);
    }

    // -------------------------------------------------------------------------
    // 6. 1-Bit Public KMS Breach Proof + Replay Protection
    // -------------------------------------------------------------------------

    function test_kmsBreachCheckAndReplayProtection() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        // Shock BNB to $300 -> underwater
        vm.prank(curator);
        oracle.setPriceShock(30_000);

        // Unauthorized keeper / stranger CANNOT probe requestBreachCheck
        vm.prank(keeper);
        vm.expectRevert(CreditVault.UnauthorizedBreachCheck.selector);
        vault.requestBreachCheck(borrower);

        vm.prank(stranger);
        vm.expectRevert(CreditVault.UnauthorizedBreachCheck.selector);
        vault.requestBreachCheck(borrower);

        // Curator (or borrower) CAN request 1-bit KMS breach proof
        vm.prank(curator);
        bytes32 checkId = vault.requestBreachCheck(borrower);

        (, , , ebool handle, bool verifiedBefore, ) = vault.getBreachCheck(checkId);
        assertFalse(verifiedBefore);

        (bool clearBreached, bytes memory proof) = decryptPublicWithSignatures(handle);
        assertTrue(clearBreached);

        vault.verifyBreachCheck(checkId, clearBreached, proof);

        (, , , , bool verifiedAfter, bool clearAfter) = vault.getBreachCheck(checkId);
        assertTrue(verifiedAfter);
        assertTrue(clearAfter);

        // Replay must revert
        vm.expectRevert(CreditVault.BreachCheckAlreadyVerified.selector);
        vault.verifyBreachCheck(checkId, clearBreached, proof);
    }

    // -------------------------------------------------------------------------
    // 7. Actual-Moved Custody Drift Resistance (Zero-Balance Caller Cannot Inflate Books)
    // -------------------------------------------------------------------------

    function test_zeroBalanceDepositAndSupplyCannotInflateVaultBooks() public {
        // Stranger sets operator but holds 0 cUSDC and 0 cWBNB
        vm.startPrank(stranger);
        cUSDC.setOperator(address(vault), uint48(block.timestamp + 1 days));
        cWBNB.setOperator(address(vault), uint48(block.timestamp + 1 days));
        vm.stopPrank();

        _depositLP(stranger, 50_000e6);
        assertEq(decrypt(vault.getLpBalance(stranger), address(vault), strangerKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 0);

        _supplyCollateral(stranger, 100e6);
        (euint64 colH, , ) = vault.getPosition(stranger);
        assertEq(decrypt(colH, address(vault), strangerKey), 0);
        assertEq(decrypt(vault.getTotalCollateral(), address(vault), curatorKey), 0);
    }

    // -------------------------------------------------------------------------
    // 8. Access Control & Oracle Stale Price Negative Tests
    // -------------------------------------------------------------------------

    function test_accessControlAndOracleStalenessGuards() public {
        // Non-curator cannot configure risk profile or price shock
        EncryptedInput memory enc =
            encryptValues(tvUint64(10_000e6), tvUint64(7_000), tvUint64(8_000), address(vault), stranger);
        externalEuint64 e0 = enc.externalEuint64At(0);
        externalEuint64 e1 = enc.externalEuint64At(1);
        externalEuint64 e2 = enc.externalEuint64At(2);
        bytes memory proof = enc.inputProof();
        vm.prank(stranger);
        vm.expectRevert(CreditVault.OnlyCurator.selector);
        vault.setBorrowerRiskProfile(borrower, e0, e1, e2, proof);

        vm.prank(stranger);
        vm.expectRevert(PriceOracleRouter.OnlyCurator.selector);
        oracle.setPriceShock(20_000);

        // Stale Chainlink round reverts fail-closed
        vm.warp(block.timestamp + 2 days);
        vm.expectRevert();
        oracle.getPriceCents();

        // WBNBMock mint cap enforced
        uint256 overMax = wbnb.MAX_MINT_PER_CALL() + 1;
        vm.expectRevert();
        wbnb.mint(borrower, overMax);
    }

    // -------------------------------------------------------------------------
    // 9. Comprehensive Native HCU & Sequential Depth Metering Matrix
    // -------------------------------------------------------------------------

    function test_hcuAndDepthBudgetAcrossAllCoreOperations() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _mintAndWrapWBNB(borrower, 100e6);
        _mintAndWrapUSDC(borrower, 5_000e6);
        _mintAndWrapUSDC(keeper, 50_000e6);

        // 1. setBorrowerRiskProfile
        resetHCU();
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _assertHcuUnderCaps("setBorrowerRiskProfile", lastHCU());

        // 2. depositLP
        resetHCU();
        _depositLP(lp, 100_000e6);
        _assertHcuUnderCaps("depositLP", lastHCU());

        // 3. supplyCollateral
        resetHCU();
        _supplyCollateral(borrower, 100e6);
        _assertHcuUnderCaps("supplyCollateral", lastHCU());

        // 4. borrow (fresh)
        resetHCU();
        _borrow(borrower, 25_000e6);
        _assertHcuUnderCaps("borrow(fresh)", lastHCU());

        // 5. proveSolvencyThreshold
        resetHCU();
        vm.prank(borrower);
        vault.proveSolvencyThreshold(15_000, verifier);
        _assertHcuUnderCaps("proveSolvencyThreshold", lastHCU());

        // 6. proveMinPosition
        resetHCU();
        vm.prank(lp);
        vault.proveMinPosition(50_000e6, verifier);
        _assertHcuUnderCaps("proveMinPosition", lastHCU());

        // Warp 90 days so interest accrual path is exercised on borrow, repay, withdrawCollateral, and liquidate!
        vm.warp(block.timestamp + 90 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));

        // 7. borrow (with interest accrual)
        resetHCU();
        _borrow(borrower, 2_000e6);
        _assertHcuUnderCaps("borrow(with_interest)", lastHCU());

        // 8. withdrawCollateral (with interest)
        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        (externalEuint64 encWc, bytes memory wcProof) = encryptUint64(5e6, address(vault), borrower);
        resetHCU();
        vm.prank(borrower);
        vault.withdrawCollateral(encWc, wcProof);
        _assertHcuUnderCaps("withdrawCollateral(with_interest)", lastHCU());

        // 9. repay (with interest)
        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        resetHCU();
        _repay(borrower, 1_000e6);
        _assertHcuUnderCaps("repay(with_interest)", lastHCU());

        // 10. liquidate (healthy probe with interest)
        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        resetHCU();
        _liquidate(keeper, borrower, 30_000e6);
        _assertHcuUnderCaps("liquidate(healthy_with_interest)", lastHCU());

        // 11. liquidate (post-shock real liquidation with interest!)
        vm.warp(block.timestamp + 30 days);
        vm.prank(curator);
        oracle.setPriceShock(28_000);
        resetHCU();
        _liquidate(keeper, borrower, 30_000e6);
        _assertHcuUnderCaps("liquidate(shocked_with_interest)", lastHCU());

        // 12. withdrawLP (with yield accrual)
        (externalEuint64 encWl, bytes memory wlProof) = encryptUint64(10_000e6, address(vault), lp);
        resetHCU();
        vm.prank(lp);
        vault.withdrawLP(encWl, wlProof);
        _assertHcuUnderCaps("withdrawLP(with_yield)", lastHCU());
    }

    // -------------------------------------------------------------------------
    // 10. Audit Tests: Unfunded Keeper, Severe Bad Debt, 1-Wallet Sandbox, Goldsky Delegation
    // -------------------------------------------------------------------------

    function test_unfundedKeeperSeizesZeroCollateral() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        // Shock BNB to $300 -> borrower is genuinely underwater
        vm.prank(curator);
        oracle.setPriceShock(30_000);

        // Unfunded keeper sets operator with 0 cUSDC balance and attempts liquidation
        vm.prank(keeper);
        cUSDC.setOperator(address(vault), uint48(block.timestamp + 365 days));
        _liquidate(keeper, borrower, 28_000e6);

        // Because actualRepaid == 0, seized collateral MUST be 0 and borrower state unchanged!
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 0);
        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 100e6);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 28_000e6);
    }

    function test_severeBadDebtShockClampsSeizureWithoutUnderflow() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        // Extreme -91% crash to $40.00/BNB: collateral worth $4,000 vs $28,000 debt (severe bad debt)
        vm.prank(curator);
        oracle.setPriceShock(4_000);

        _mintAndWrapUSDC(keeper, 50_000e6);
        _liquidate(keeper, borrower, 28_000e6);

        // Seizure MUST clamp to borrower's 100 WBNB without FHE.sub wrap-around
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 100e6);
        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(vault.getTotalCollateral(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getTotalDebt(), address(vault), curatorKey), 0);
    }

    function test_defaultRiskProfileEnablesOneWalletJudgeSandboxWithCuratorOnlyAcl() public {
        // Curator sets encrypted default baseline: $20,000 max line, 65% LTV, 80% liq
        EncryptedInput memory enc =
            encryptValues(tvUint64(20_000e6), tvUint64(6_500), tvUint64(8_000), address(vault), curator);
        vm.prank(curator);
        vault.setDefaultRiskProfile(
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.inputProof()
        );

        // Fresh unprofiled judge wallet runs full LP -> Collateral -> Borrow -> Over-line -> Repay -> Passport
        (address judge, uint256 judgeKey) = makeAddrAndKey("judge");
        _mintAndWrapUSDC(judge, 50_000e6);
        _mintAndWrapWBNB(judge, 100e6);

        _depositLP(judge, 50_000e6);
        _supplyCollateral(judge, 100e6);

        // Judge CANNOT decrypt default risk ceiling/LTV handles
        (, euint64 defLine, euint64 defLtv, euint64 defLiq) = vault.getDefaultRiskProfile();
        assertEq(decrypt(defLine, address(vault), curatorKey), 20_000e6);
        vm.expectRevert();
        this.externalDecryptUint64(defLine, address(vault), judgeKey);
        vm.expectRevert();
        this.externalDecryptUint64(defLtv, address(vault), judgeKey);
        vm.expectRevert();
        this.externalDecryptUint64(defLiq, address(vault), judgeKey);

        // Over hidden $20,000 default line ($25,000 requested) -> silent 0
        uint256 nOver = _borrow(judge, 25_000e6);
        assertFalse(decrypt(vault.getBorrowApproved(nOver), address(vault), judgeKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(judge), address(cUSDC), judgeKey), 0);

        // Within default line & LTV ($15,000 requested) -> succeeds!
        uint256 nOk = _borrow(judge, 15_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(nOk), address(vault), judgeKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(judge), address(cUSDC), judgeKey), 15_000e6);

        // 1-bit Solvency Passport works seamlessly under default profile
        vm.prank(judge);
        uint256 pId = vault.proveSolvencyThreshold(15_000, verifier);
        (, , , , , ebool passH) = vault.getPassport(pId);
        assertTrue(decrypt(passH, address(vault), verifierKey));

        // Repay works cleanly
        _repay(judge, 15_000e6);
        (, euint64 debtEnd, ) = vault.getPosition(judge);
        assertEq(decrypt(debtEnd, address(vault), judgeKey), 0);
    }

    function test_backofficeTokenViewDelegationAndRevocation() public {
        address delegate = makeAddr("goldskyDelegate");
        uint64 expiry = uint64(block.timestamp + 7 days);

        // Cannot self-delegate CreditVault or arbitrary token
        vm.prank(curator);
        vm.expectRevert(CreditVault.UnsupportedToken.selector);
        vault.delegateTokenViewToBackoffice(address(vault), delegate, expiry);

        // Non-curator cannot delegate
        vm.prank(stranger);
        vm.expectRevert(CreditVault.OnlyCurator.selector);
        vault.delegateTokenViewToBackoffice(address(cUSDC), delegate, expiry);

        // Curator delegates CreditVault's own cUSDC & cWBNB transfer view to Goldsky zero-fund delegate
        vm.startPrank(curator);
        vault.delegateTokenViewToBackoffice(address(cUSDC), delegate, expiry);
        vault.delegateTokenViewToBackoffice(address(cWBNB), delegate, expiry);
        vm.stopPrank();

        IACL aclContract = IACL(ZamaConfig.getBscCoprocessorConfig().ACLAddress);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cUSDC)), expiry);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cWBNB)), expiry);

        // Revoke in next block (ACL prevents delegate+revoke in same block)
        vm.roll(block.number + 1);
        vm.prank(curator);
        vault.revokeBackofficeTokenView(address(cUSDC), delegate);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cUSDC)), 0);
    }
}
