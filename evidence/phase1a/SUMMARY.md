# Phase 1A Verification & 7-Point Pre-Deploy Audit Receipt — BasaltCredit

- **Static Lint Gate (`fhevm-lint v1.0.0`):** `0 error(s), 0 warning(s), 0 note(s)` across all 5 files in `contracts/src/` (`evidence/phase1a/fhevm-lint.log`).
- **Foundry FHEVM Test Suite (`@fhevm/forge@0.14.2`, `@fhevm/solidity@0.14.9`, `@openzeppelin/confidential-contracts@0.5.3`):** **14 / 14 tests PASSED** in `834.78ms` (`evidence/phase1a/forge-test.log`).

## 7-Point Pre-Deploy Audit Results
1. **Lending Economics & Liquidity Clamp:** Verified `withdrawLP` clamps against available pool cash (`_poolLiquidity`), preventing `FHE.sub` wrap-around or draining borrowed funds; verified `-91%` severe bad-debt crash clamps collateral seizure via `FHE.min(seizeRaw, collat)` with zero underflow (`test_severeBadDebtShockClampsSeizureWithoutUnderflow`).
2. **Unfunded Keeper Protection:** Verified `liquidate` derives seizure strictly from `actualRepaid` returned by `cUSDC.confidentialTransferFrom`; an unfunded keeper moves `0` and seizes `0 cWBNB` (`test_unfundedKeeperSeizesZeroCollateral`).
3. **`requestBreachCheck` Access Control (Fixed):** Restricted strictly to `curator` or `borrower` (`UnauthorizedBreachCheck` for keepers/strangers, eliminating free binary probing of healthy borrowers; `test_kmsBreachCheckAndReplayProtection`).
4. **1-Wallet Judge Sandbox (Added):** Added curator-configured encrypted `setDefaultRiskProfile(...)` (curator-only ACL) applied automatically to unprofiled wallets so judges with a fresh MetaMask wallet run LP -> Collateral -> Borrow -> Over-limit silent `0` -> Passport -> Repay immediately (`test_defaultRiskProfileEnablesOneWalletJudgeSandboxWithCuratorOnlyAcl`).
5. **Live Chain 97 Oracle Freshness & Explicit Shock Events:** Live-verified Chainlink BNB/USD (`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`) updated ~57m prior (`updatedAt = 1797960323`, `$439.36`; Binance Oracle `0x1A26...702C` was ~11 months stale at `1769403669`). Split shock events into explicit `PriceShockSet` and `PriceShockCleared`.
6. **Goldsky Delegation & Reconciliation:** Added curator-only `delegateTokenViewToBackoffice` / `revokeBackofficeTokenView` for external `cUSDC`/`cWBNB` token views (`test_backofficeTokenViewDelegationAndRevocation` verified against `IACL`), and documented per-holder `IACL` delegation + off-chain event reconciliation in `goldsky/README.md` & `PIVOT_SPEC.md`.
7. **Isolated `lastHCU()` Measurements & Trust-Model Notes:** Confirmed every `lastHCU()` reading calls `resetHCU()` immediately before a single isolated function invocation; added explicit synthetic collateral, public metadata, and persistent passport ACL notes to `PIVOT_SPEC.md` and `GEMINI.md`.

## Isolated Single-Call `lastHCU()` Matrix (vs. Chain 97 Live Caps: `20,000,000` Tx / `5,000,000` Depth)

| Operation | Measured Tx HCU | % of 20M Cap | Measured Depth HCU | % of 5M Cap |
|-----------|-----------------|--------------|---------------------|-------------|
| `setBorrowerRiskProfile` | `830,000` | 4.2% | `368,000` | 7.4% |
| `depositLP` | `748,064` | 3.7% | `369,000` | 7.4% |
| `supplyCollateral` | `886,064` | 4.4% | `519,000` | 10.4% |
| `borrow` (fresh) | `3,815,032` | 19.1% | `2,299,000` | 46.0% |
| `borrow` (with interest) | `5,369,032` | 26.8% | `2,542,000` | 50.8% |
| `withdrawCollateral` (with interest) | `5,157,032` | 25.8% | `2,710,000` | 54.2% |
| `repay` (with interest) | `2,902,032` | 14.5% | `2,199,000` | 44.0% |
| `withdrawLP` (with yield) | `3,061,032` | 15.3% | `2,209,000` | 44.2% |
| `liquidate` (healthy probe w/ interest) | `7,578,096` | 37.9% | `4,058,000` | 81.2% |
| `liquidate` (shocked w/ interest) | `7,578,064` | 37.9% | `4,058,000` | 81.2% |
| `proveSolvencyThreshold` | `2,193,000` | 11.0% | `1,828,000` | 36.6% |
| `proveMinPosition` | `116,000` | 0.6% | `116,000` | 2.3% |

*(All values measured on local `@fhevm/forge@0.14.2` cleartext stack; live Chain 97 deployment follows in Phase 2.)*
