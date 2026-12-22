# BasaltCredit — Phase 0.6 Architecture & HCU Specification

**Protocol Name:** BasaltCredit  
**Track:** BNB Privacy Hackathon — Zama Track (Mainnet Season 6: Confidential Onchain Finance)  
**Target Chain:** BNB Smart Chain Testnet (`Chain ID 97`)  
**Headline:** *"Institutional credit without public liquidation cliffs."*

---

## 1. Contract Architecture (Modular, Dual Real ERC-7984 Custody)

| Contract | File | Role & Inheritance |
|----------|------|--------------------|
| **`WBNBMock`** | `contracts/src/WBNBMock.sol` | Permissionless mintable ERC-20 (`decimals = 6`, per-call cap `100,000 WBNB`) representing test collateral on Chain 97. |
| **`cWBNBMock`** | `contracts/src/cWBNBMock.sol` | Real `ERC7984ERC20Wrapper` (`@openzeppelin/confidential-contracts@0.5.3`) + `ZamaBscConfig`, wrapping `WBNBMock` 1:1 (`decimals = 6`, `rate = 1`) into confidential collateral. |
| **`PriceOracleRouter`** | `contracts/src/PriceOracleRouter.sol` | Reads live BSC Testnet Chainlink BNB/USD (`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`, 8 decimals -> scaled to `priceCents`, 2 decimals) with an explicitly disclosed **Stress-Test Price Shock Market** (`setPriceShock(uint64)` / `clearPriceShock()`) so judges can test a deterministic on-chain crash & liquidation live in <60s. |
| **`CreditVault`** | `contracts/src/CreditVault.sol` | Core FHEVM private credit & yield pool (`ZamaBscConfig`, `ReentrancyGuard`). Holds real `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`) liquidity and real `cWBNBMock` collateral. |
| **`IConfidentialToken`** | `contracts/src/interfaces/IConfidentialToken.sol` | Exact live-verified Chain 97 `cUSDCMock` / OZ `0.5.3` interface (`setOperator(address,uint48)`, `isOperator(address,address) returns (bool)`, `confidentialTransfer(address,euint64) returns (euint64)`, `confidentialTransferFrom(address,address,euint64) returns (euint64)`). |
| **Goldsky Pipeline** | `goldsky/pipeline.yaml` | Production-ready Goldsky Turbo Pipeline (`dataset_name: zama.decrypted_transfers`, `version: 1.0.0`, `chain_id: 97`) streaming authorized decrypted `cUSDCMock` & `cWBNBMock` flows via a zero-fund `IACL` delegate key. |

---

## 2. Core FHEVM Invariants & Zero-Overflow Math

- **Bounds (Zero `uint64` Overflow Proof — `uint64.max ≈ 1.844e19`):**
  - `MAX_COLLATERAL = 10_000 * 1e6` (`1e10` micro-WBNB)
  - `MAX_DEBT = 1_000_000 * 1e6` (`1e12` micro-USDC)
  - `MAX_PRICE_CENTS = 1_000_000` (`$10,000.00 / WBNB`, `priceCents >= 1`)
  - `MAX_LTV_BPS = 9_000` (90%), `MAX_LIQ_THRESHOLD_BPS = 9_500` (95%), `LIQ_BONUS_BPS = 10_500` (5% keeper bonus), `BPS_DENOM = 10_000`
  - **Collateral Value (`micro-USDC`):** `collatUsd6 = FHE.div(FHE.mul(collateral, priceCents), 100)` (`<= 1e10 * 1e6 / 100 = 1e14`)
  - **LTV / Breach Check:** `debtScaled = FHE.mul(debtWithInterest, 10_000)` (`<= 1e16`) vs `limitScaled = FHE.mul(collatUsd6, thresholdBps)` (`<= 1e14 * 9_500 = 9.5e17 < 1.844e19`)
  - **Liquidation Seizure:** `seizeRaw = FHE.div(FHE.mul(actualRepaid, 10_500), priceCents * 100)` clamped with `FHE.min(seizeRaw, pos.collateral)` (`<= 1e12 * 10_500 = 1.05e16 < 1.844e19`)
  - **Interest Accrual (Plaintext APR + Elapsed Seconds -> Scalar Multiplier):**
    - `elapsedBps = (elapsed * borrowAprBps) / SECONDS_PER_YEAR` (clamped `<= 10_000`). If `elapsedBps > 0`, `interest = FHE.div(FHE.mul(debt, elapsedBps), 10_000)`; if `elapsedBps == 0`, skip FHE interest ops (0 HCU).
- **Actual-Moved Custody:** Every `depositLP`, `withdrawLP`, `supplyCollateral`, `withdrawCollateral`, `borrow`, `repay`, and `liquidate` updates internal encrypted state strictly using the `euint64` handle returned by `confidentialTransferFrom` / `confidentialTransfer` (preceded by `FHE.allowTransient(amount, token)` under `nonReentrant`).
- **Handle-Isolated Zero:** `_vaultZero` is initialized via `FHE.sub(firstHandle, firstHandle)` on the first encrypted write (`FHE.allowThis(_vaultZero)`).
- **Split-Role Oblivious Underwriting + 1-Wallet Judge Sandbox:** `curator` sets bespoke per-borrower `(maxCreditLine, maxLtvBps, liqThresholdBps)` via `setBorrowerRiskProfile` AND an encrypted default baseline risk profile via `setDefaultRiskProfile` (applied automatically to unprofiled wallets so judges with a fresh MetaMask wallet can run LP -> Collateral -> Borrow -> Repay -> Passport immediately). All ceiling/LTV handles stay strictly ACL-restricted to `curator` ONLY — **never** granted to `borrower` or keepers.
- **Lending Economics, Liquidity Clamp & Bad-Debt Safety:**
  - Borrower debt accrues simple linear interest on `elapsedBps = (elapsed * borrowAprBps) / 365 days` (clamped `<= 10_000`), and LP balances accrue yield at `lpYieldAprBps <= borrowAprBps`.
  - `withdrawLP` checks `FHE.and(FHE.le(reqAmount, lpBal), FHE.le(reqAmount, _poolLiquidity))` — strictly clamped against **actual available pool cash** (`_poolLiquidity`), never total assets including outstanding debt, so LPs cannot trigger `FHE.sub` wrap-around or drain borrowed funds.
  - During severe price shocks (bad debt), `liquidate` gates collateral seizure on **`actualRepaid`** (the handle returned by `cUSDC.confidentialTransferFrom`, so unfunded keepers seize `0`), clamps seizure via `FHE.min(seizeRaw, pos.collateral)`, and clamps aggregate reductions with `FHE.min(total, delta)` so `FHE.sub` cannot underflow.
- **Anti-Liquidation-Hunting (`liquidate` + Gated `requestBreachCheck`):**
  - `liquidate` evaluates `isUnderwater = FHE.gt(debtScaled, collatUsd6 * liqThresholdBps)`. When healthy, `effectiveRepay = 0`, `actualRepaid = 0`, `actualSeized = 0` — transaction succeeds silently with zero revert side-channel and leaks no collateral size, debt size, or liquidation cliff.
  - `requestBreachCheck(borrower)` is strictly gated to **`curator` or `borrower` only** (`UnauthorizedBreachCheck` for keepers/strangers), preventing free off-chain binary probing of healthy borrowers.
- **Live Oracle Freshness & Auditable Stress Shock (`PriceOracleRouter`):**
  - Verified live on Chain 97 (Dec 22, 2026): Chainlink BNB/USD (`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`) updated ~57 minutes prior (`updatedAt = 1797960323`, `$439.36`), whereas Binance Oracle (`0x1A26d803C2e796601794f8C5609549643832702C`) was ~11 months stale (`updatedAt = 1769403669`). Chainlink is the active production oracle; `setPriceShock` / `clearPriceShock` emit explicit `PriceShockSet` / `PriceShockCleared` events.
- **1-Bit Selective-Disclosure Passports + Goldsky Reconciliation:**
  - `proveSolvencyThreshold(uint64 minHealthBps, address verifier)` and `proveMinPosition(uint64 minAmount, address verifier)` grant `FHE.allow` ONLY on an isolated 1-bit `ebool`.
  - Goldsky `zama.decrypted_transfers` streams decrypted ERC-7984 transfer rows (authorized via `CreditVault.delegateTokenViewToBackoffice` for vault token views + each holder's `IACL.delegateForUserDecryption`), joined off-chain on `transaction_hash` against `CreditVault` events (`LiquidityDeposited`, `BorrowExecuted`, `DebtRepaid`, `LiquidationAttempted`).

## 2.5 Explicit Trust-Model & Testnet Assumptions
1. **Synthetic Testnet Collateral:** `WBNBMock` / `cWBNBMock` is a testnet-only permissionless collateral mock priced using the Chainlink BNB/USD feed under a `1 WBNBMock = 1 BNB` demo assumption (Mainnet Q1 2027 replaces this with canonical wrapped BNB / yield-bearing collateral wrappers registered in Zama's Wrappers Registry).
2. **Public Transaction & Metadata Graph:** FHE conceals collateral size, debt size, LTV/credit ceilings, and liquidation eligibility — **not** the public existence of a liquidation transaction, wallet addresses, or timing metadata on BSC.
3. **Persistent 1-Bit Passport ACL:** Calling `FHE.allow(passed, verifier)` on a 1-bit Solvency or Position Passport grants **permanent, non-revocable** read access to that specific `ebool` handle only (never balances, debt, or collateral).

---

## 3. Projected Per-Function HCU & Sequential Depth Budget (`Chain 97 Caps: 20M Tx / 5M Depth`)

| Function | Primary Role | Core FHE Operations | Projected Global HCU | % of 20M | Projected Depth HCU | % of 5M |
|----------|--------------|---------------------|----------------------|----------|---------------------|---------|
| `setBorrowerRiskProfile` | `curator` | 3x `fromExternal`, 3x scalar `min`, 1x `max` | **~668,000** | 3.3% | **~368,000** | 7.4% |
| `depositLP` | `lp` | `fromExternal`, `cUSDC.transferFrom` (586k), 3x `add` (LP bal, totalShares, poolLiquidity) | **~1,072,032** | 5.4% | **~369,000** | 7.4% |
| `withdrawLP` | `lp` | `fromExternal`, 2x `le`, `and`, `select`, `cUSDC.transfer` (586k), 3x `sub` | **~1,450,032** | 7.3% | **~792,000** | 15.8% |
| `supplyCollateral` | `borrower` | `fromExternal`, `cWBNB.transferFrom` (586k), `min` clamp, 2x `add` | **~1,060,032** | 5.3% | **~519,000** | 10.4% |
| `withdrawCollateral` | `borrower` | `fromExternal`, `le`, `sub`, `collatUsd6`, `mul`, `le`, `and`, `select`, `cWBNB.transfer` (586k), `sub` | **~3,420,000** | 17.1% | **~2,280,000** | 45.6% |
| `borrow` *(with interest)* | `borrower` | Interest accrual (1.24M), `collatUsd6` (1.08M), `mul` LTV (596k), 3x `le` + 2x `and`, `select`, `cUSDC.transfer` (586k), 3x state updates | **~5,060,000** *(~3.8M fresh)* | 25.3% | **~2,720,000** *(~2.1M fresh)* | 54.4% |
| `repay` *(with interest)* | `borrower` | Interest accrual (1.24M), `min`, `cUSDC.transferFrom` (586k), 3x state updates | **~2,752,000** *(~1.5M fresh)* | 13.8% | **~1,980,000** *(~0.9M fresh)* | 39.6% |
| `liquidate` *(with interest)* | `keeper` | Interest accrual (1.24M), `collatUsd6` (1.08M), `mul` liqThreshold (596k), `gt`, `min`, `select`, `cUSDC.transferFrom` (586k), `seizeRaw` (1.08M), `min`, `cWBNB.transfer` (586k), state updates | **~6,500,000** *(~5.2M fresh)* | 32.5% | **~3,758,000** *(~2.5M fresh)* | 75.2% |
| `proveSolvencyThreshold` | `borrower` | Interest accrual (opt), `collatUsd6` (1.08M), `mul` liqThreshold (596k), `mul` minHealth (365k), `ge` (152k) | **~2,193,000** | 11.0% | **~1,828,000** | 36.6% |
| `proveMinPosition` | `lp` | Scalar `ge` (116k) | **~116,000** | 0.6% | **~116,000** | 2.3% |

*Every single operation sits comfortably inside Chain 97's `20,000,000` global HCU and `5,000,000` depth HCU limits. Exact `lastHCU()` values will be empirically measured and asserted in Phase 1A Foundry tests.*
