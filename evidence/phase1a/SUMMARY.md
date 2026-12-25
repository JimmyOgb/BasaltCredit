# Phase 1A & v3 Audit Remediation Verification Receipt — BasaltCredit

- **Static Lint Gate (`fhevm-lint v1.0.0`):** `0 error(s), 0 warning(s), 0 note(s)` across all 5 files in `contracts/src/` (`evidence/phase1a/fhevm-lint.log`).
- **Foundry FHEVM Test Suite (`isolate = true` in `foundry.toml`, plain `forge test -vv`):** **23 / 23 tests PASSED** (`20` unit/adversarial + `3` bounded fuzz tests × `64` runs = `192` fuzz executions; `0` failed, `0` skipped) in `15.10s` (`evidence/phase1a/forge-test.log`).

## v2 → v3 AI-Assisted / Internal Security Review Remediation Verified (7 / 7 Regressions)
- **Late-Depositor Reserve-Drain Fix (`test_lateDepositorCannotDrainRealizedInterestReserve`):** Restricted `CreditVault.withdrawLP` strictly to principal-only withdrawals (`min(requested, _lpBalances[msg.sender], _poolPrincipalCash)` via branchless `FHE.select`). Reproduced the exact AI-assisted / internal security review scenario (`LP1` funds a 1-year loan -> borrower repays principal + `$2,000` accrued interest -> late-depositor `LP2` deposits `$2,000` and immediately requests `withdrawLP($4,000)`): verified `LP2` receives exact `$2,000`, `_realizedInterestPool` stays completely unchanged at `$2,000`, and `LP1` subsequently withdraws their full `$100,000` principal cleanly. Zero lines touched in `liquidate()` (`lastHCU()` depth unchanged at `4,382,000 / 5,000,000`).

## Bounded Foundry Fuzz Invariants Verified (3 × 64 Runs)
1. **`testFuzz_oraclePriceScalingAndShockBounds` (`64` runs):** Verified exact Chainlink scaling and shock toggle/restoration across the entire valid `[$0.01, $10,000.00]` range.
2. **`testFuzz_hourlyInterestAccrualExactFloor` (`64` runs):** Verified encrypted hourly accrual equals exact `floor(principal * 800 * elapsedHours / 87_600_000)` across random borrows (`$1`–`$500k`) and horizons (`1h`–`8,760h`) with zero `uint64` overflow.
3. **`testFuzz_badDebtLiquidationCapsKeeperAndConservesAccounting` (`64` runs):** Verified severe `-77%` to `-99.7%` crashes cap keeper repayment strictly at `ceil(collat * priceCents / 105)` with exact collateral & debt conservation and zero underflow.

## Prior P0 Internal Review Remediation Regressions Still Enforced (6 / 6)
1. **Hourly Step + Encrypted Remainder Accumulator (`test_frequentBorrowZeroCannotEraseInterest`):** Sub-hour `borrow(0)` does not advance `lastAccrued`, and 72 consecutive 10-hour `borrow(0)` calls over 30 days accrue exact 8% APR interest (`164,383,561` micro-USDC).
2. **No Unbacked Time-Based LP Yield (`test_idleLpDepositsNeverAccrueUnbackedYieldAndWithdrawCleanly`):** Idle LP accrues `$0` unbacked yield over 180 days; repaid borrower interest accumulates transparently in `_realizedInterestPool` while `withdrawLP` caps cleanly to principal.
3. **Pre-Transfer Capacity Capping (`test_depositLpAndSupplyCollateralClampBeforeTransfer`):** Both `depositLP` (`2M` vs `1M` cap) and `supplyCollateral` (`9k + 5k` WBNB vs `10k` cap) clamp BEFORE `confidentialTransferFrom`.
4. **Solvency Passport Nonzero Collateral Guard & Point-in-Time Metadata (`test_emptyWalletFailsSolvencyPassport`):** Both uninitialized empty wallets and withdrawn-to-zero wallets fail `proveSolvencyThreshold`; `issuedAtBlock` and `issuedAtTimestamp` are recorded on every `Passport`.
5. **Bad-Debt Keeper Repayment Cap (`test_severeBadDebtCapsKeeperRepayment`):** Under `-91%` crash (`$40/BNB`), keeper pays only `ceil(collat * priceCents / 105) = $3,809.523810`, seizes all `100 cWBNB`, and residual bad debt stays recorded without underflow.
6. **Immutable Curator & Hardened Chainlink Validation (`test_oracleRejectsStaleRoundAndFutureTimestamp`):** `curator` is immutable on `CreditVault` and `PriceOracleRouter`; `answeredInRound < roundId` and `updatedAt > block.timestamp` revert cleanly.

## Isolated Single-Call `lastHCU()` Matrix (v3 vs. Chain 97 Live Caps: `20,000,000` Tx / `5,000,000` Depth)

| Operation | Measured Tx HCU | % of 20M Cap | Measured Depth HCU | % of 5M Cap |
|-----------|-----------------|--------------|---------------------|-------------|
| `setBorrowerRiskProfile` | `830,000` | 4.2% | `368,000` | 7.4% |
| `depositLP` (pre-transfer cap) | `1,696,128` | 8.5% | `1,024,032` | 20.5% |
| `supplyCollateral` (pre-transfer cap) | `1,141,096` | 5.7% | `805,032` | 16.1% |
| `borrow` (fresh) | `3,977,032` | 19.9% | `2,461,000` | 49.2% |
| `borrow` (with hourly interest + rem) | `6,220,032` | 31.1% | `2,704,000` | 54.1% |
| `withdrawCollateral` (with interest) | `6,170,032` | 30.9% | `2,898,000` | 58.0% |
| `repay` (with interest + realized split) | `4,620,032` | 23.1% | `2,685,000` | 53.7% |
| **`withdrawLP` (principal-only v3)** | **`1,699,032`** | **8.5%** | **`996,000`** | **19.9%** |
| **`liquidate` (healthy probe w/ interest — unchanged)** | **`10,525,096`** | **52.6%** | **`4,382,000`** | **87.6%** |
| **`liquidate` (shocked w/ interest + bad-debt cap — unchanged)** | **`10,525,064`** | **52.6%** | **`4,382,000`** | **87.6%** |
| `proveSolvencyThreshold` (nonzero guard) | `2,370,000` | 11.9% | `1,853,000` | 37.1% |
| `proveMinPosition` | `116,000` | 0.6% | `116,000` | 2.3% |
