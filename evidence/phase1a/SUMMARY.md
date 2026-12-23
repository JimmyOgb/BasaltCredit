# Phase 1A & Phase 4.5 (v2) Verification Receipt — BasaltCredit

- **Static Lint Gate (`fhevm-lint v1.0.0`):** `0 error(s), 0 warning(s), 0 note(s)` across all 5 files in `contracts/src/` (`evidence/phase1a/fhevm-lint.log`).
- **Foundry FHEVM Test Suite (`isolate = true` in `foundry.toml`, plain `forge test -vv`):** **22 / 22 tests PASSED** (`19` unit/adversarial + `3` bounded fuzz tests × `64` runs = `192` fuzz executions; `0` failed, `0` skipped) in `14.48s` (`evidence/phase1a/forge-test.log`).

## Bounded Foundry Fuzz Invariants Verified (3 × 64 Runs)
1. **`testFuzz_oraclePriceScalingAndShockBounds` (`64` runs):** Verified exact Chainlink scaling and shock toggle/restoration across the entire valid `[$0.01, $10,000.00]` range.
2. **`testFuzz_hourlyInterestAccrualExactFloor` (`64` runs):** Verified encrypted hourly accrual equals exact `floor(principal * 800 * elapsedHours / 87_600_000)` across random borrows (`$1`–`$500k`) and horizons (`1h`–`8,760h`) with zero `uint64` overflow.
3. **`testFuzz_badDebtLiquidationCapsKeeperAndConservesAccounting` (`64` runs):** Verified severe `-77%` to `-99.7%` crashes cap keeper repayment strictly at `ceil(collat * priceCents / 105)` with exact collateral & debt conservation and zero underflow.

## P0 Audit Remediation Regressions Verified (6 / 6)
1. **Hourly Step + Encrypted Remainder Accumulator (`test_frequentBorrowZeroCannotEraseInterest`):** Verified sub-hour `borrow(0)` does not advance `lastAccrued`, and 72 consecutive 10-hour `borrow(0)` calls over 30 days accrue exact 8% APR interest (`164,383,561` micro-USDC) with zero erasure.
2. **Realized-Interest-Backed LP Accounting (`test_idleLpDepositsNeverAccrueUnbackedYieldAndWithdrawCleanly`):** Removed unbacked time-based `_accrueLpYield()`; verified idle LP accrues `$0` unbacked yield over 180 days, and active LP withdraws full `$100,000` principal + `$1,000` realized repaid borrower interest with `$0` unbacked claim left.
3. **Pre-Transfer Capacity Capping (`test_depositLpAndSupplyCollateralClampBeforeTransfer`):** Verified both `depositLP` (`2M` request vs `1M` cap) and `supplyCollateral` (`9k + 5k` WBNB vs `10k` cap) clamp BEFORE `confidentialTransferFrom` so `0` uncredited tokens enter vault custody.
4. **Solvency Passport Nonzero Collateral Guard & Point-in-Time Metadata (`test_emptyWalletFailsSolvencyPassport`):** Verified both uninitialized empty wallets and withdrawn-to-zero wallets fail `proveSolvencyThreshold`, and `issuedAtBlock` / `issuedAtTimestamp` are recorded on every `Passport`.
5. **Bad-Debt Keeper Repayment Cap (`test_severeBadDebtCapsKeeperRepayment`):** Under `-91%` crash (`$40/BNB`), verified keeper pays only `ceil(collat * priceCents / 105) = $3,809.523810` (zero overpayment), seizes all `100 cWBNB`, and residual bad debt stays recorded without underflow.
6. **Immutable Curator & Hardened Chainlink Validation (`test_oracleRejectsStaleRoundAndFutureTimestamp`):** Made `curator` immutable on both `CreditVault` and `PriceOracleRouter`; verified `answeredInRound < roundId` (`StaleOracleRound`) and `updatedAt > block.timestamp` (`StaleOraclePrice`) revert cleanly.

## Isolated Single-Call `lastHCU()` Matrix (v2 vs. Chain 97 Live Caps: `20,000,000` Tx / `5,000,000` Depth)

| Operation | Measured Tx HCU | % of 20M Cap | Measured Depth HCU | % of 5M Cap |
|-----------|-----------------|--------------|---------------------|-------------|
| `setBorrowerRiskProfile` | `830,000` | 4.2% | `368,000` | 7.4% |
| `depositLP` (pre-transfer cap) | `1,696,128` | 8.5% | `1,024,032` | 20.5% |
| `supplyCollateral` (pre-transfer cap) | `1,141,096` | 5.7% | `805,032` | 16.1% |
| `borrow` (fresh) | `3,977,032` | 19.9% | `2,461,000` | 49.2% |
| `borrow` (with hourly interest + rem) | `6,220,032` | 31.1% | `2,704,000` | 54.1% |
| `withdrawCollateral` (with interest) | `6,170,032` | 30.9% | `2,898,000` | 58.0% |
| `repay` (with interest + realized split) | `4,620,032` | 23.1% | `2,685,000` | 53.7% |
| `withdrawLP` (realized-interest-backed) | `3,253,032` | 16.3% | `2,007,000` | 40.1% |
| `liquidate` (healthy probe w/ interest) | `10,525,096` | 52.6% | `4,382,000` | 87.6% |
| `liquidate` (shocked w/ interest + bad-debt cap) | `10,525,064` | 52.6% | `4,382,000` | 87.6% |
| `proveSolvencyThreshold` (nonzero guard) | `2,370,000` | 11.9% | `1,853,000` | 37.1% |
| `proveMinPosition` | `116,000` | 0.6% | `116,000` | 2.3% |
