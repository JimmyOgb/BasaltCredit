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
            BORROW_APR_BPS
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

    function _withdrawLP(address user, uint64 amount) internal {
        (externalEuint64 encAmt, bytes memory proof) = encryptUint64(amount, address(vault), user);
        vm.prank(user);
        vault.withdrawLP(encAmt, proof);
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
    // 1. Happy Path Lifecycle + Realized-Interest-Backed LP Yield Withdrawal
    // -------------------------------------------------------------------------

    function test_fullCreditLifecycleWithInterestAndYield() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);

        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);

        uint256 bNonce = _borrow(borrower, 25_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(bNonce), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 25_000e6);

        // Warp exactly 182.5 days (4,380 hours = half year -> exact 4.00% = $1,000.000000 interest)
        vm.warp(block.timestamp + 4_380 hours);

        _mintAndWrapUSDC(borrower, 2_000e6);
        _repay(borrower, 26_000e6);

        (, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 100_000e6);
        assertEq(decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey), 1_000e6);

        // LP requests $101,000 -> strictly capped to $100,000 principal (realized interest stays intact in reserve)
        _withdrawLP(lp, 101_000e6);

        assertEq(decrypt(cUSDC.confidentialBalanceOf(lp), address(cUSDC), lpKey), 100_000e6);
        assertEq(decrypt(vault.getLpBalance(lp), address(vault), lpKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey), 1_000e6);
    }

    // -------------------------------------------------------------------------
    // 2. Oblivious Underwriting: Over-LTV & Over-Credit-Line Silent Zero + ACL Isolation
    // -------------------------------------------------------------------------

    function test_overBorrowSilentlyZeroAndCuratorCeilingHiddenFromBorrower() public {
        _mintAndWrapUSDC(lp, 200_000e6);
        _depositLP(lp, 200_000e6);
        _configureBorrower(borrower, 10_000e6, 7_000, 8_000);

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

        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);

        uint256 n1 = _borrow(borrower, 15_000e6);
        assertFalse(decrypt(vault.getBorrowApproved(n1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 0);

        uint256 n2 = _borrow(borrower, 9_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(n2), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 9_000e6);
    }

    function test_overLtvBorrowSilentlyZero() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 100_000e6, 6_000, 8_000);

        _mintAndWrapWBNB(borrower, 10e6);
        _supplyCollateral(borrower, 10e6);

        uint256 n1 = _borrow(borrower, 2_641e6);
        assertFalse(decrypt(vault.getBorrowApproved(n1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 0);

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
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        _mintAndWrapUSDC(keeper, 50_000e6);
        uint256 liqNonce1 = _liquidate(keeper, borrower, 28_000e6);

        assertFalse(decrypt(vault.getLiquidationTriggered(liqNonce1), address(vault), curatorKey));
        assertFalse(decrypt(vault.getLiquidationTriggered(liqNonce1), address(vault), borrowerKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey), 50_000e6);
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 0);

        ebool trigH = vault.getLiquidationTriggered(liqNonce1);
        vm.expectRevert();
        this.externalDecryptBool(trigH, address(vault), keeperKey);

        (euint64 colH, euint64 debtH, ) = vault.getPosition(borrower);
        vm.expectRevert();
        this.externalDecryptUint64(colH, address(vault), keeperKey);
        vm.expectRevert();
        this.externalDecryptUint64(debtH, address(vault), keeperKey);

        vm.prank(curator);
        oracle.setPriceShock(30_000);

        uint256 liqNonce2 = _liquidate(keeper, borrower, 28_000e6);
        assertTrue(decrypt(vault.getLiquidationTriggered(liqNonce2), address(vault), curatorKey));

        // Expected seizure = ($28,000 * 1.05) / $300 = 98.000000 WBNB
        assertEq(decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey), 22_000e6);
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 98e6);

        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 2e6);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 100_000e6);

        vm.prank(curator);
        oracle.clearPriceShock();
        (uint64 restoredPrice, bool isShocked, ) = oracle.getPriceCents();
        assertEq(restoredPrice, 44_000);
        assertFalse(isShocked);
    }

    // -------------------------------------------------------------------------
    // 4. Collateral Withdrawal Guard
    // -------------------------------------------------------------------------

    function test_withdrawCollateralRespectsLtvSilently() public {
        _mintAndWrapUSDC(lp, 50_000e6);
        _depositLP(lp, 50_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 22_000e6);

        (externalEuint64 encW1, bytes memory p1) = encryptUint64(40e6, address(vault), borrower);
        vm.prank(borrower);
        uint256 wNonce1 = vault.withdrawCollateral(encW1, p1);
        assertFalse(decrypt(vault.getWithdrawCollateralApproved(wNonce1), address(vault), borrowerKey));
        assertEq(decrypt(cWBNB.confidentialBalanceOf(borrower), address(cWBNB), borrowerKey), 0);

        (externalEuint64 encW2, bytes memory p2) = encryptUint64(20e6, address(vault), borrower);
        vm.prank(borrower);
        uint256 wNonce2 = vault.withdrawCollateral(encW2, p2);
        assertTrue(decrypt(vault.getWithdrawCollateralApproved(wNonce2), address(vault), borrowerKey));
        assertEq(decrypt(cWBNB.confidentialBalanceOf(borrower), address(cWBNB), borrowerKey), 20e6);
    }

    // -------------------------------------------------------------------------
    // 5. 1-Bit Selective-Disclosure Passports + Point-in-Time Metadata + Isolation
    // -------------------------------------------------------------------------

    function test_solvencyAndPositionPassportsWithStrictIsolation() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);

        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 20_000e6);

        vm.prank(borrower);
        uint256 pId1 = vault.proveSolvencyThreshold(15_000, verifier);
        (, , , , uint64 blk1, uint64 ts1, ebool pass1) = vault.getPassport(pId1);
        assertEq(blk1, uint64(block.number));
        assertEq(ts1, uint64(block.timestamp));
        assertTrue(decrypt(pass1, address(vault), verifierKey));

        vm.prank(borrower);
        uint256 pId2 = vault.proveSolvencyThreshold(20_000, verifier);
        (, , , , , , ebool pass2) = vault.getPassport(pId2);
        assertFalse(decrypt(pass2, address(vault), verifierKey));

        (euint64 colH, euint64 debtH, ) = vault.getPosition(borrower);
        vm.expectRevert();
        this.externalDecryptUint64(colH, address(vault), verifierKey);
        vm.expectRevert();
        this.externalDecryptUint64(debtH, address(vault), verifierKey);
        vm.expectRevert();
        this.externalDecryptBool(pass1, address(vault), strangerKey);

        vm.prank(lp);
        uint256 lpPass1 = vault.proveMinPosition(50_000e6, verifier);
        (, , , , uint64 lpBlk, uint64 lpTs, ebool lpRes1) = vault.getPassport(lpPass1);
        assertEq(lpBlk, uint64(block.number));
        assertEq(lpTs, uint64(block.timestamp));
        assertTrue(decrypt(lpRes1, address(vault), verifierKey));

        vm.prank(lp);
        uint256 lpPass2 = vault.proveMinPosition(150_000e6, verifier);
        (, , , , , , ebool lpRes2) = vault.getPassport(lpPass2);
        assertFalse(decrypt(lpRes2, address(vault), verifierKey));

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

        vm.prank(curator);
        oracle.setPriceShock(30_000);

        vm.prank(keeper);
        vm.expectRevert(CreditVault.UnauthorizedBreachCheck.selector);
        vault.requestBreachCheck(borrower);

        vm.prank(stranger);
        vm.expectRevert(CreditVault.UnauthorizedBreachCheck.selector);
        vault.requestBreachCheck(borrower);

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

        vm.expectRevert(CreditVault.BreachCheckAlreadyVerified.selector);
        vault.verifyBreachCheck(checkId, clearBreached, proof);
    }

    // -------------------------------------------------------------------------
    // 7. Actual-Moved Custody Drift Resistance
    // -------------------------------------------------------------------------

    function test_zeroBalanceDepositAndSupplyCannotInflateVaultBooks() public {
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
    // 8. Access Control, Oracle Guards & Immutable Curator
    // -------------------------------------------------------------------------

    function test_accessControlAndOracleStalenessGuards() public {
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

        vm.warp(block.timestamp + 2 days);
        vm.expectRevert();
        oracle.getPriceCents();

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

        resetHCU();
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _assertHcuUnderCaps("setBorrowerRiskProfile", lastHCU());

        resetHCU();
        _depositLP(lp, 100_000e6);
        _assertHcuUnderCaps("depositLP", lastHCU());

        resetHCU();
        _supplyCollateral(borrower, 100e6);
        _assertHcuUnderCaps("supplyCollateral", lastHCU());

        resetHCU();
        _borrow(borrower, 25_000e6);
        _assertHcuUnderCaps("borrow(fresh)", lastHCU());

        resetHCU();
        vm.prank(borrower);
        vault.proveSolvencyThreshold(15_000, verifier);
        _assertHcuUnderCaps("proveSolvencyThreshold", lastHCU());

        resetHCU();
        vm.prank(lp);
        vault.proveMinPosition(50_000e6, verifier);
        _assertHcuUnderCaps("proveMinPosition", lastHCU());

        // Warp 90 days so hourly interest accrual + remainder path is exercised
        vm.warp(block.timestamp + 90 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));

        resetHCU();
        _borrow(borrower, 2_000e6);
        _assertHcuUnderCaps("borrow(with_interest)", lastHCU());

        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        (externalEuint64 encWc, bytes memory wcProof) = encryptUint64(5e6, address(vault), borrower);
        resetHCU();
        vm.prank(borrower);
        vault.withdrawCollateral(encWc, wcProof);
        _assertHcuUnderCaps("withdrawCollateral(with_interest)", lastHCU());

        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        resetHCU();
        _repay(borrower, 1_000e6);
        _assertHcuUnderCaps("repay(with_interest)", lastHCU());

        vm.warp(block.timestamp + 30 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        resetHCU();
        _liquidate(keeper, borrower, 30_000e6);
        _assertHcuUnderCaps("liquidate(healthy_with_interest)", lastHCU());

        vm.warp(block.timestamp + 30 days);
        vm.prank(curator);
        oracle.setPriceShock(28_000);
        resetHCU();
        _liquidate(keeper, borrower, 30_000e6);
        _assertHcuUnderCaps("liquidate(shocked_with_interest)", lastHCU());

        resetHCU();
        _withdrawLP(lp, 10_000e6);
        _assertHcuUnderCaps("withdrawLP(principal_only)", lastHCU());
    }

    // -------------------------------------------------------------------------
    // 10. Unfunded Keeper, 1-Wallet Sandbox, Goldsky Delegation
    // -------------------------------------------------------------------------

    function test_unfundedKeeperSeizesZeroCollateral() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        vm.prank(curator);
        oracle.setPriceShock(30_000);

        vm.prank(keeper);
        cUSDC.setOperator(address(vault), uint48(block.timestamp + 365 days));
        _liquidate(keeper, borrower, 28_000e6);

        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 0);
        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 100e6);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 28_000e6);
    }

    function test_defaultRiskProfileEnablesOneWalletJudgeSandboxWithCuratorOnlyAcl() public {
        EncryptedInput memory enc =
            encryptValues(tvUint64(20_000e6), tvUint64(6_500), tvUint64(8_000), address(vault), curator);
        vm.prank(curator);
        vault.setDefaultRiskProfile(
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.inputProof()
        );

        (address judge, uint256 judgeKey) = makeAddrAndKey("judge");
        _mintAndWrapUSDC(judge, 50_000e6);
        _mintAndWrapWBNB(judge, 100e6);

        _depositLP(judge, 50_000e6);
        _supplyCollateral(judge, 100e6);

        (, euint64 defLine, euint64 defLtv, euint64 defLiq) = vault.getDefaultRiskProfile();
        assertEq(decrypt(defLine, address(vault), curatorKey), 20_000e6);
        vm.expectRevert();
        this.externalDecryptUint64(defLine, address(vault), judgeKey);
        vm.expectRevert();
        this.externalDecryptUint64(defLtv, address(vault), judgeKey);
        vm.expectRevert();
        this.externalDecryptUint64(defLiq, address(vault), judgeKey);

        uint256 nOver = _borrow(judge, 25_000e6);
        assertFalse(decrypt(vault.getBorrowApproved(nOver), address(vault), judgeKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(judge), address(cUSDC), judgeKey), 0);

        uint256 nOk = _borrow(judge, 15_000e6);
        assertTrue(decrypt(vault.getBorrowApproved(nOk), address(vault), judgeKey));
        assertEq(decrypt(cUSDC.confidentialBalanceOf(judge), address(cUSDC), judgeKey), 15_000e6);

        vm.prank(judge);
        uint256 pId = vault.proveSolvencyThreshold(15_000, verifier);
        (, , , , , , ebool passH) = vault.getPassport(pId);
        assertTrue(decrypt(passH, address(vault), verifierKey));

        _repay(judge, 15_000e6);
        (, euint64 debtEnd, ) = vault.getPosition(judge);
        assertEq(decrypt(debtEnd, address(vault), judgeKey), 0);
    }

    function test_backofficeTokenViewDelegationAndRevocation() public {
        address delegate = makeAddr("goldskyDelegate");
        uint64 expiry = uint64(block.timestamp + 7 days);

        vm.prank(curator);
        vm.expectRevert(CreditVault.UnsupportedToken.selector);
        vault.delegateTokenViewToBackoffice(address(vault), delegate, expiry);

        vm.prank(stranger);
        vm.expectRevert(CreditVault.OnlyCurator.selector);
        vault.delegateTokenViewToBackoffice(address(cUSDC), delegate, expiry);

        vm.startPrank(curator);
        vault.delegateTokenViewToBackoffice(address(cUSDC), delegate, expiry);
        vault.delegateTokenViewToBackoffice(address(cWBNB), delegate, expiry);
        vm.stopPrank();

        IACL aclContract = IACL(ZamaConfig.getBscCoprocessorConfig().ACLAddress);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cUSDC)), expiry);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cWBNB)), expiry);

        vm.roll(block.number + 1);
        vm.prank(curator);
        vault.revokeBackofficeTokenView(address(cUSDC), delegate);
        assertEq(aclContract.getUserDecryptionDelegationExpirationDate(address(vault), delegate, address(cUSDC)), 0);
    }

    // -------------------------------------------------------------------------
    // 11. Phase 4.5 Mandatory P0 Audit Adversarial Regression Tests (6 / 6)
    // -------------------------------------------------------------------------

    /// @notice Regression #1: Frequent borrow(0) calls every 10 hours for 30 days (and sub-hour calls)
    ///         MUST NOT erase accrued interest thanks to fixed hourly steps + encrypted remainder accumulator.
    function test_frequentBorrowZeroCannotEraseInterest() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);

        _borrow(borrower, 25_000e6);
        (, , uint256 initialLastAccrued) = vault.getPosition(borrower);

        // Sub-hour borrow(0) MUST NOT advance lastAccrued
        vm.warp(block.timestamp + 30 minutes);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        _borrow(borrower, 0);
        (, , uint256 afterSubHour) = vault.getPosition(borrower);
        assertEq(afterSubHour, initialLastAccrued, "sub-hour interaction must not advance lastAccrued");

        // Reset to exact initial timestamp + 10 hours and loop 72 times (= 720 hours = 30 days)
        vm.warp(initialLastAccrued);
        for (uint256 i = 0; i < 72; i++) {
            vm.warp(block.timestamp + 10 hours);
            feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
            _borrow(borrower, 0);
        }

        // Expected 30-day 8.00% APR interest on $25,000 = floor(25_000e6 * 800 * 720 / 87_600_000) = 164_383_561
        uint64 expectedInterest = uint64((uint256(25_000e6) * 800 * 720) / 87_600_000);
        (, euint64 principalH, euint64 accIntH, ) = vault.getPositionBreakdown(borrower);
        (, euint64 totalDebtH, ) = vault.getPosition(borrower);

        assertEq(decrypt(principalH, address(vault), borrowerKey), 25_000e6);
        assertEq(decrypt(accIntH, address(vault), borrowerKey), expectedInterest);
        assertEq(decrypt(totalDebtH, address(vault), borrowerKey), 25_000e6 + expectedInterest);
    }

    /// @notice Regression #2: Idle LP deposits NEVER accrue unbacked yield; realized borrower interest backs
    ///         LP yield 1:1 so full principal + realized interest withdraws cleanly with $0 unbacked claim left.
    function test_idleLpDepositsNeverAccrueUnbackedYieldAndWithdrawCleanly() public {
        // Part A: Idle LP waits 180 days with zero borrowers -> MUST receive $0 unbacked yield
        (address idleLp, uint256 idleLpKey) = makeAddrAndKey("idleLp");
        _mintAndWrapUSDC(idleLp, 100_000e6);
        _depositLP(idleLp, 100_000e6);

        vm.warp(block.timestamp + 180 days);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));

        // Attempt to withdraw $110,000 -> receives exact $100,000 principal, $0 unbacked yield
        _withdrawLP(idleLp, 110_000e6);
        assertEq(decrypt(cUSDC.confidentialBalanceOf(idleLp), address(cUSDC), idleLpKey), 100_000e6);
        assertEq(decrypt(vault.getLpBalance(idleLp), address(vault), idleLpKey), 0);

        // Part B: Active LP deposits $100,000; Borrower borrows $25,000 at 8% for 6 months (4,380h) & repays $26,000
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 25_000e6);

        vm.warp(block.timestamp + 4_380 hours); // exact 182.5 days -> exact $1,000 interest
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));

        _mintAndWrapUSDC(borrower, 2_000e6);
        _repay(borrower, 26_000e6);

        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 100_000e6);
        assertEq(decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey), 1_000e6);

        // LP requests $105,000 (over principal) -> strictly capped to $100,000 principal; $1,000 realized reserve stays intact
        _withdrawLP(lp, 105_000e6);
        assertEq(decrypt(cUSDC.confidentialBalanceOf(lp), address(cUSDC), lpKey), 100_000e6);
        assertEq(decrypt(vault.getLpBalance(lp), address(vault), lpKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey), 1_000e6);
        // Exact custody conservation: LP ($100k) + Borrower ($1k) + Vault realized reserve ($1k) == $102k minted
        assertEq(decrypt(cUSDC.confidentialBalanceOf(borrower), address(cUSDC), borrowerKey), 1_000e6);
    }

    /// @notice Regression #7 (v3 External Audit Fix): Late-depositor CANNOT drain realized interest reserve via withdrawLP.
    ///         - LP1 deposits and funds a loan for 1 full year (8,760 hours).
    ///         - Borrower repays principal + accrued interest (growing `_realizedInterestPool` to $2,000).
    ///         - Late-depositor LP2 deposits 2,000 and immediately calls `withdrawLP(4,000)`.
    ///         - Assert LP2 receives at most 2,000 (own principal), `_realizedInterestPool` is unchanged,
    ///           and LP1 can still withdraw their full principal afterward.
    function test_lateDepositorCannotDrainRealizedInterestReserve() public {
        (address lp2, uint256 lp2Key) = makeAddrAndKey("lateDepositorLP2");

        // 1. LP1 deposits $100,000 and funds a $25,000 borrower loan for 1 year at 8.00% APR
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 25_000e6);

        // 2. Advance exactly 1 year (8,760 hours) -> exact 8.00% interest = $2,000.000000
        vm.warp(block.timestamp + 8_760 hours);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));

        // Borrower repays full $25,000 principal + $2,000 accrued interest
        _mintAndWrapUSDC(borrower, 2_000e6);
        _repay(borrower, 27_000e6);

        uint64 reserveBefore = decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey);
        assertEq(reserveBefore, 2_000e6, "expected exact $2,000 realized interest reserve");
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 100_000e6);

        // 3. Late-depositor LP2 deposits 2,000 and immediately attempts withdrawLP(4,000)
        _mintAndWrapUSDC(lp2, 2_000e6);
        _depositLP(lp2, 2_000e6);
        _withdrawLP(lp2, 4_000e6);

        // Assert LP2 receives at most 2,000 (their own principal), with zero reserve drain
        uint64 lp2Received = decrypt(cUSDC.confidentialBalanceOf(lp2), address(cUSDC), lp2Key);
        assertLe(lp2Received, 2_000e6, "LP2 must never receive more than own principal");
        assertEq(lp2Received, 2_000e6, "LP2 should receive exact own principal");
        assertEq(decrypt(vault.getLpBalance(lp2), address(vault), lp2Key), 0);

        // Assert realized interest reserve is completely unchanged
        uint64 reserveAfter = decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey);
        assertEq(reserveAfter, reserveBefore, "interestReserve must remain unchanged after late LP2 withdrawal");

        // 4. Assert LP1 can still withdraw their full $100,000 principal afterward
        _withdrawLP(lp, 100_000e6);
        assertEq(decrypt(cUSDC.confidentialBalanceOf(lp), address(cUSDC), lpKey), 100_000e6);
        assertEq(decrypt(vault.getLpBalance(lp), address(vault), lpKey), 0);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getTotalLpDeposits(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getRealizedInterestPool(), address(vault), curatorKey), 2_000e6);
    }

    /// @notice Regression #3: Pre-transfer capacity capping on BOTH depositLP and supplyCollateral ensures
    ///         excess tokens NEVER enter vault custody uncredited.
    function test_depositLpAndSupplyCollateralClampBeforeTransfer() public {
        // 1. Single depositLP of 2,000,000 cUSDC exceeds MAX_DEBT (1,000,000 cUSDC)
        // Mint in two 1M chunks (USDCMock cap is 1M per call)
        _mintAndWrapUSDC(lp, 1_000_000e6);
        _mintAndWrapUSDC(lp, 1_000_000e6);

        _depositLP(lp, 2_000_000e6);

        // Only 1,000,000 cUSDC leaves LP wallet; 1,000,000 remains safely in LP wallet!
        assertEq(decrypt(vault.getLpBalance(lp), address(vault), lpKey), 1_000_000e6);
        assertEq(decrypt(vault.getPoolLiquidity(), address(vault), curatorKey), 1_000_000e6);
        assertEq(decrypt(cUSDC.confidentialBalanceOf(lp), address(cUSDC), lpKey), 1_000_000e6);

        // 2. Repeated supplyCollateral: 9,000 WBNB then 5,000 WBNB (MAX_COLLATERAL = 10,000 WBNB)
        _mintAndWrapWBNB(borrower, 14_000e6);
        _supplyCollateral(borrower, 9_000e6);
        _supplyCollateral(borrower, 5_000e6);

        // Only 1,000 WBNB leaves borrower wallet on 2nd call; 4,000 WBNB stays in borrower wallet!
        (euint64 colH, , ) = vault.getPosition(borrower);
        assertEq(decrypt(colH, address(vault), borrowerKey), 10_000e6);
        assertEq(decrypt(vault.getTotalCollateral(), address(vault), curatorKey), 10_000e6);
        assertEq(decrypt(cWBNB.confidentialBalanceOf(borrower), address(cWBNB), borrowerKey), 4_000e6);
    }

    /// @notice Regression #4: Empty wallet (0 collateral, both uninitialized and withdrawn-to-zero) MUST FAIL
    ///         proveSolvencyThreshold, and Passport records exact point-in-time block & timestamp metadata.
    function test_emptyWalletFailsSolvencyPassport() public {
        // Configure default profile so fresh empty wallet can invoke proveSolvencyThreshold
        EncryptedInput memory enc =
            encryptValues(tvUint64(50_000e6), tvUint64(7_500), tvUint64(8_500), address(vault), curator);
        vm.prank(curator);
        vault.setDefaultRiskProfile(
            enc.externalEuint64At(0),
            enc.externalEuint64At(1),
            enc.externalEuint64At(2),
            enc.inputProof()
        );

        // Case A: Brand-new uninitialized empty wallet
        (address emptyWallet, ) = makeAddrAndKey("emptyWallet");
        vm.roll(123456);
        vm.prank(emptyWallet);
        uint256 p1 = vault.proveSolvencyThreshold(20_000, verifier);

        (
            address subj1,
            address ver1,
            uint8 kind1,
            uint64 thresh1,
            uint64 blk1,
            uint64 ts1,
            ebool passed1
        ) = vault.getPassport(p1);
        assertEq(subj1, emptyWallet);
        assertEq(ver1, verifier);
        assertEq(kind1, vault.PASSPORT_SOLVENCY());
        assertEq(thresh1, 20_000);
        assertEq(blk1, 123456);
        assertEq(ts1, uint64(block.timestamp));
        assertFalse(decrypt(passed1, address(vault), verifierKey), "empty wallet must fail solvency passport");

        // Case B: Wallet that supplied 10 WBNB then withdrew 10 WBNB (initialized encrypted 0 handle)
        _mintAndWrapWBNB(borrower, 10e6);
        _supplyCollateral(borrower, 10e6);
        (externalEuint64 encW, bytes memory wProof) = encryptUint64(10e6, address(vault), borrower);
        vm.prank(borrower);
        vault.withdrawCollateral(encW, wProof);

        vm.prank(borrower);
        uint256 p2 = vault.proveSolvencyThreshold(10_000, verifier);
        (, , , , , , ebool passed2) = vault.getPassport(p2);
        assertFalse(decrypt(passed2, address(vault), verifierKey), "zero-collateral wallet must fail solvency passport");
    }

    /// @notice Regression #5: Under severe -91% bad-debt crash, keeper repayment is capped BEFORE transfer
    ///         to discounted collateral value (no overpayment), all collateral is seized, and residual bad debt
    ///         remains cleanly recorded on-book without underflow.
    function test_severeBadDebtCapsKeeperRepayment() public {
        _mintAndWrapUSDC(lp, 100_000e6);
        _depositLP(lp, 100_000e6);
        _configureBorrower(borrower, 50_000e6, 7_000, 8_000);
        _mintAndWrapWBNB(borrower, 100e6);
        _supplyCollateral(borrower, 100e6);
        _borrow(borrower, 28_000e6);

        // Extreme -91% crash to $40.00/BNB: 100 WBNB = $4,000 vs $28,000 debt
        vm.prank(curator);
        oracle.setPriceShock(4_000);

        _mintAndWrapUSDC(keeper, 50_000e6);
        _liquidate(keeper, borrower, 28_000e6);

        // Expected capped repayment = ceil(100e6 * 4_000 / 105) = 3_809_523_810 ($3,809.523810)
        uint64 expectedMaxRepay = uint64((uint256(100e6) * 4_000 + 104) / 105);
        assertEq(expectedMaxRepay, 3_809_523_810);

        // Keeper pays ONLY expectedMaxRepay (NO $24k overpayment!) and seizes ALL 100.000000 WBNB
        assertEq(
            decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey),
            50_000e6 - expectedMaxRepay
        );
        assertEq(decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey), 100e6);

        // Borrower collateral is 0; residual bad debt (28_000e6 - expectedMaxRepay) remains cleanly on-book
        (euint64 colAfter, euint64 debtAfter, ) = vault.getPosition(borrower);
        assertEq(decrypt(colAfter, address(vault), borrowerKey), 0);
        assertEq(decrypt(debtAfter, address(vault), borrowerKey), 28_000e6 - expectedMaxRepay);
        assertEq(decrypt(vault.getTotalCollateral(), address(vault), curatorKey), 0);
        assertEq(decrypt(vault.getTotalDebt(), address(vault), curatorKey), 28_000e6 - expectedMaxRepay);
    }

    /// @notice Regression #6: PriceOracleRouter rejects answeredInRound < roundId and future updatedAt > block.timestamp.
    function test_oracleRejectsStaleRoundAndFutureTimestamp() public {
        // answeredInRound < roundId must revert with StaleOracleRound
        feed.setRoundData(10, 9, block.timestamp);
        vm.expectRevert(abi.encodeWithSelector(PriceOracleRouter.StaleOracleRound.selector, uint80(10), uint80(9)));
        oracle.getPriceCents();

        // Future timestamp (updatedAt > block.timestamp) must revert with StaleOraclePrice
        uint256 futureTs = block.timestamp + 60;
        feed.setRoundData(10, 10, futureTs);
        vm.expectRevert(
            abi.encodeWithSelector(PriceOracleRouter.StaleOraclePrice.selector, futureTs, block.timestamp)
        );
        oracle.getPriceCents();

        // Valid round restores clean pricing
        feed.setRoundData(11, 11, block.timestamp);
        (uint64 price, bool shocked, ) = oracle.getPriceCents();
        assertEq(price, 44_000);
        assertFalse(shocked);
    }

    // -------------------------------------------------------------------------
    // 12. Bounded Foundry Fuzz Tests (exercises [fuzz] runs = 64 in foundry.toml)
    // -------------------------------------------------------------------------

    /// @notice Fuzz #1: PriceOracleRouter scales every valid Chainlink price across [$0.01, $10,000.00]
    ///         and cleanly toggles stress-shock mode without rounding drift or overflow.
    function testFuzz_oraclePriceScalingAndShockBounds(uint64 rawPriceCents) public {
        rawPriceCents = uint64(bound(rawPriceCents, oracle.MIN_PRICE_CENTS(), oracle.MAX_PRICE_CENTS()));

        feed.setPrice(int256(uint256(rawPriceCents)) * 1e6);
        (uint64 liveCents, bool liveShocked, uint256 updatedAt) = oracle.getPriceCents();
        assertEq(liveCents, rawPriceCents);
        assertFalse(liveShocked);
        assertEq(updatedAt, block.timestamp);

        vm.prank(curator);
        oracle.setPriceShock(rawPriceCents);
        (uint64 shockCents, bool isShocked, ) = oracle.getPriceCents();
        assertEq(shockCents, rawPriceCents);
        assertTrue(isShocked);

        vm.prank(curator);
        oracle.clearPriceShock();
        (uint64 restoredCents, bool restoredShocked, ) = oracle.getPriceCents();
        assertEq(restoredCents, rawPriceCents);
        assertFalse(restoredShocked);
    }

    /// @notice Fuzz #2: Hourly encrypted interest accrual matches exact floor(principal * 800 * hours / 87_600_000)
    ///         across random borrow sizes [$1, $500k] and horizons [1h, 8760h] with zero uint64 overflow.
    function testFuzz_hourlyInterestAccrualExactFloor(uint64 borrowAmount, uint16 elapsedHours) public {
        borrowAmount = uint64(bound(borrowAmount, 1e6, 500_000e6));
        elapsedHours = uint16(bound(elapsedHours, 1, 8_760));

        _mintAndWrapUSDC(lp, 600_000e6);
        _depositLP(lp, 600_000e6);
        _configureBorrower(borrower, 600_000e6, 7_500, 8_500);
        _mintAndWrapWBNB(borrower, 5_000e6);
        _supplyCollateral(borrower, 5_000e6);

        _borrow(borrower, borrowAmount);

        vm.warp(block.timestamp + uint256(elapsedHours) * 1 hours);
        feed.setPrice(int256(uint256(INITIAL_BNB_PRICE_8DEC)));
        _borrow(borrower, 0);

        uint64 expectedInterest = uint64((uint256(borrowAmount) * 800 * uint256(elapsedHours)) / 87_600_000);
        (, euint64 principalH, euint64 accIntH, ) = vault.getPositionBreakdown(borrower);
        (, euint64 totalDebtH, ) = vault.getPosition(borrower);

        assertEq(decrypt(principalH, address(vault), borrowerKey), borrowAmount);
        assertEq(decrypt(accIntH, address(vault), borrowerKey), expectedInterest);
        assertEq(decrypt(totalDebtH, address(vault), borrowerKey), borrowAmount + expectedInterest);
    }

    /// @notice Fuzz #3: Under arbitrary severe price crashes [-77%, -99.7%], bad-debt liquidation caps keeper
    ///         repayment strictly to ceil(collat * priceCents / 105), preserves exact token conservation,
    ///         and never underflows borrower collateral or debt.
    function testFuzz_badDebtLiquidationCapsKeeperAndConservesAccounting(uint64 collatMicro, uint64 crashPriceCents)
        public
    {
        collatMicro = uint64(bound(collatMicro, 1e6, 500e6)); // 1 to 500 WBNB
        crashPriceCents = uint64(bound(crashPriceCents, 100, 10_000)); // $1.00 to $100.00 / BNB

        // Initial collateral worth collatMicro * 440; borrow 50% (= collatMicro * 220 <= $110,000)
        uint64 initialDebt = collatMicro * 220;

        _mintAndWrapUSDC(lp, 200_000e6);
        _depositLP(lp, 200_000e6);
        _configureBorrower(borrower, 200_000e6, 7_500, 8_500);
        _mintAndWrapWBNB(borrower, collatMicro);
        _supplyCollateral(borrower, collatMicro);
        _borrow(borrower, initialDebt);

        vm.prank(curator);
        oracle.setPriceShock(crashPriceCents);

        _mintAndWrapUSDC(keeper, 200_000e6);
        _liquidate(keeper, borrower, initialDebt);

        uint64 maxRepayFromCollat = uint64((uint256(collatMicro) * uint256(crashPriceCents) + 104) / 105);
        uint64 expectedRepaid = maxRepayFromCollat < initialDebt ? maxRepayFromCollat : initialDebt;
        uint64 expectedSeizeRaw =
            uint64((uint256(expectedRepaid) * 10_500) / (uint256(crashPriceCents) * 100));
        uint64 expectedSeized = expectedSeizeRaw < collatMicro ? expectedSeizeRaw : collatMicro;

        uint64 keeperCusdcAfter = decrypt(cUSDC.confidentialBalanceOf(keeper), address(cUSDC), keeperKey);
        uint64 keeperCwbnbAfter = decrypt(cWBNB.confidentialBalanceOf(keeper), address(cWBNB), keeperKey);
        (euint64 colAfterH, euint64 debtAfterH, ) = vault.getPosition(borrower);
        uint64 colAfter = decrypt(colAfterH, address(vault), borrowerKey);
        uint64 debtAfter = decrypt(debtAfterH, address(vault), borrowerKey);

        assertEq(keeperCusdcAfter, 200_000e6 - expectedRepaid, "keeper must never overpay");
        assertEq(keeperCwbnbAfter, expectedSeized, "keeper seizure mismatch");
        assertEq(colAfter + expectedSeized, collatMicro, "collateral conservation failed");
        assertEq(debtAfter + expectedRepaid, initialDebt, "debt conservation failed");
    }
}
