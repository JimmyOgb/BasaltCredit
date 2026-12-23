# BasaltCredit

**Institutional credit without public liquidation cliffs.**

[![CI](https://github.com/JimmyOgb/BasaltCredit/actions/workflows/ci.yml/badge.svg)](https://github.com/JimmyOgb/BasaltCredit/actions/workflows/ci.yml)
![Network](https://img.shields.io/badge/Network-BSC%20Testnet%20(Chain%2097)-F0B90B?style=flat)
![Sourcify](https://img.shields.io/badge/Sourcify%20v2-4%2F4%20exact__match-15803D?style=flat)
![Foundry](https://img.shields.io/badge/Foundry%20%26%20Fuzz-22%2F22%20Passing-111110?style=flat)

> [!TIP]
> ### Judge Quick Links (3-Second Evaluation)
> - **Live App (1-Wallet Sandbox):** [https://basalt-ten.vercel.app](https://basalt-ten.vercel.app) · [`/app` Sandbox](https://basalt-ten.vercel.app/app)
> - **Wallet-Free Proof Explorer (`/proof`):** [https://basalt-ten.vercel.app/proof](https://basalt-ten.vercel.app/proof)
> - **Narrated Demo Video (2:26, 1080p60):** [https://youtu.be/OwUO3pV0-z0](https://youtu.be/OwUO3pV0-z0)
> - **X Launch Thread:** [https://x.com/JimmyOgb12/status/2135644240956834191](https://x.com/JimmyOgb12/status/2135644240956834191)
> - **GitHub Repository:** [https://github.com/JimmyOgb/BasaltCredit](https://github.com/JimmyOgb/BasaltCredit)

Confidential private credit and anti-liquidation-hunting yield vault (**v2**, P0 audit-remediated) deployed live on **BNB Smart Chain Testnet (`Chain ID: 97`)**, powered by **Zama FHEVM** (`@fhevm/solidity@0.14.9` / `ZamaBscConfig`), dual real **ERC-7984** confidential token custody (`cUSDCMock` + `cWBNBMock`), live **Chainlink BNB/USD** pricing, and a deployment-ready **Goldsky `zama.decrypted_transfers`** back-office pack.

| Metric / Link | Verified Value (v2) |
| :--- | :--- |
| **Live App (1-Wallet Sandbox)** | **[https://basalt-ten.vercel.app](https://basalt-ten.vercel.app)** ([`/` Overview](https://basalt-ten.vercel.app) · [`/app` 1-Wallet Sandbox](https://basalt-ten.vercel.app/app)) |
| **Wallet-Free Proof Explorer (`/proof`)** | **[https://basalt-ten.vercel.app/proof](https://basalt-ten.vercel.app/proof)** *(zero wallet required — live Chain 97 receipts & 6/6 `ACL Denied` probes)* |
| **Narrated Demo Video (2:26, 1080p60)** | **[https://youtu.be/OwUO3pV0-z0](https://youtu.be/OwUO3pV0-z0)** |
| **X Launch Thread** | **[https://x.com/JimmyOgb12/status/2135644240956834191](https://x.com/JimmyOgb12/status/2135644240956834191)** |
| **GitHub Repository** | **[https://github.com/JimmyOgb/BasaltCredit](https://github.com/JimmyOgb/BasaltCredit)** |
| **Target Network & Track** | BNB Smart Chain Testnet (`Chain ID: 97`) · BNB Privacy Hackathon — Zama Track (Mainnet Season 6) |
| **Core Vault Contract (v2)** | [`0x14FCc69FD5d591D198311197221a1B2BeF3593FE`](https://testnet.bscscan.com/address/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) · [Sourcify v2 `exact_match`](https://repo.sourcify.dev/97/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) |
| **Verification Receipts** | Plain `forge test` (`isolate = true`): **`22/22` passing** (`19` unit/adversarial + `3` bounded fuzz × `64` runs) · `fhevm-lint`: **`0` errors** · **`36`** live seeded txs + **`6`** live browser E2E txs · **`6/6`** live KMS `ACL Denied` proofs · [GitHub Actions CI](.github/workflows/ci.yml) |

![BasaltCredit Editorial Landing & Encrypted Architecture on BNB Smart Chain Testnet](evidence/phase4/desktop-home.png)

---

## 1. Problem & Why FHE Is Essential

Public on-chain lending pools broadcast every borrower's collateral size, debt balance, and exact liquidation trigger price in plaintext on BscScan, while institutional LPs leak treasury size on deposit. Predatory MEV desks exploit visible liquidation cliffs by pushing thin liquidity into known liquidation bands before borrowers can rebalance.

**BasaltCredit** enforces BNB Chain's *"Public Settlement, Private Books"* model with **no public liquidation price or position sizes on-chain**—and stops working if any core FHE primitive is stripped out:

1. **Split-Role Oblivious Underwriting:** An immutable Risk Curator encrypts per-borrower `maxCreditLine`, `maxLtvBps`, and `liqThresholdBps` under curator-only ACL. Borrowers draw credit against encrypted collateral while over-limit draws settle `0` silently without reverting.
2. **Branchless Anti-Liquidation-Hunting (`FHE.select`) + 1-Bit Breach Signaling (`requestBreachCheck`):** Healthy liquidation probes execute inside FHE and silently settle `0` repaid / `0` seized with **zero revert side-channel**, while underwater positions settle atomically in real ERC-7984 tokens with bad-debt keeper repayment capping. Because healthy positions expose no plaintext liquidation cliff, third-party keepers do not need to burn gas blindly probing healthy borrowers: the Risk Curator (or borrower / delegated risk sentinel) can call `requestBreachCheck(borrower)` to emit a 1-bit KMS-verified `isUnderwater = true` signal via `FHE.checkSignatures` strictly after a breach, notifying keepers without ever revealing collateral size, debt, or liquidation price beforehand.
3. **Point-in-Time 1-Bit Selective-Disclosure Passports (`FHE.ge` -> isolated `ebool`):** Borrowers and LPs mint isolated 1-bit `ebool` attestations (requiring nonzero collateral for solvency passports and recording exact `issuedAtBlock` & `issuedAtTimestamp`) while underlying collateral, debt, and LP deposit balances remain strictly `ACL Denied`.

---

## 2. 3-Minute Judge Quickstart (Wallet-Free + 1-Wallet Sandbox)

### Path A — 60-Second Wallet-Free Audit (`/proof`)
1. Open **[https://basalt-ten.vercel.app/proof](https://basalt-ten.vercel.app/proof)** (zero wallet connection required).
2. Confirm the live Chain 97 BNB/USD oracle badge reads live Chainlink pricing (`isShocked = false`).
3. Compare **Liquidation #1 (Healthy Probe, `2,195,631` gas, `0` seized, no revert)** side-by-side against **Liquidation #2 (Post-Shock `$220`, `2,117,552` gas, `+4.772727 cWBNB` seized)** and click any tx hash to verify live on BscScan Testnet.
4. **Try to Break It (Live Chain 97 ACL & Nonzero-Collateral Gates):**
   - Load **Passport #3** (empty wallet with `0` collateral -> `false` at block `#150,078,744`) or **Passport #2** (Borrower1 `>= 1.50x` -> `true` at block `#150,078,734`).
   - Click **"Probe Underlying Collateral (ACL Denied)"** or **"Re-Verify Live on Chain 97"** on the 6/6 Isolation Matrix to query Chain 97 `ACL v0.5.0` (`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`) live via `persistAllowed(handle, account)` and observe `false` (`NotEntitledError`).

![BasaltCredit Wallet-Free Chain 97 Proof Explorer — Healthy Silent Zero vs. Post-Shock Settlement](evidence/phase4/desktop-proof.png)

### Path B — 3-Minute Live 1-Wallet Sandbox (`/app`)
1. Open **[https://basalt-ten.vercel.app/app](https://basalt-ten.vercel.app/app)** and connect one MetaMask wallet (auto-switches/adds BSC Testnet `Chain ID 97`; if your wallet has `< 0.01 tBNB`, an inline banner links straight to the official [BNB Chain Testnet Faucet](https://www.bnbchain.org/en/testnet-faucet) and wallet-free `/proof`).
2. Use the inline **Testnet Token & ERC-7984 Operator Prep** strip (3–4 MetaMask confirmations; skips `setOperator` automatically once authorized):
   - **Mint + Wrap 10,000 cUSDC** (mints `USDCMock`, approves, wraps into real `cUSDCMock`, authorizes `CreditVault` v2).
   - **Mint + Wrap 10 cWBNB** (mints `WBNBMock` v2, approves, wraps into real `cWBNBMock` v2, authorizes `CreditVault` v2).
3. In **LP Yield Vault**, deposit `cUSDCMock` and mint a **1-Bit LP Position Passport**.
4. In **Borrower Credit**, supply `cWBNBMock` and draw confidential `cUSDCMock` (fresh wallets automatically inherit the Curator's encrypted default `$50k / 75% LTV / 85% Liq` sandbox profile).
5. Click **"Test Silent Zero" (`$100,000` Over-Ceiling Draw)** — confirms on-chain with zero revert, settles `0`, and decrypts `borrowApproved[nonce] = false`.
6. Click **"Decrypt My Handles (KMS)"** to sign a **gasless (`0 tBNB`) EIP-712 permit** and decrypt your balances via `https://relayer.testnet.zama.org`, then probe seeded `Borrower2` in **Keeper Liquidation Probe**.

![BasaltCredit Live Browser KMS Decryption on basalt-ten.vercel.app/app — $100.00 LP Deposit & $9,900.00 cUSDC Wallet Balance](evidence/phase4/live-browser-kms-decrypted.png)

---

## 3. Live BSC Testnet (`Chain ID 97`) v2 Deployments

All four BasaltCredit v2 contracts are deployed on BNB Smart Chain Testnet and verified on **Sourcify v2** (`creationMatch: exact_match`, `runtimeMatch: exact_match`):

| Contract (v2) | Live Chain 97 Address | Block | Deploy Gas | Deploy Tx | Sourcify v2 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **`WBNBMock`** | [`0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20`](https://testnet.bscscan.com/address/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) | `150077423` | `524,315` | [`0x02f2...fa5d`](https://testnet.bscscan.com/tx/0x02f2089b5628d60e2dfaf16c3b3efd179065ae6a265146ef37a726e010e1fa5d) | [`exact_match`](https://repo.sourcify.dev/97/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) |
| **`cWBNBMock`** | [`0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73`](https://testnet.bscscan.com/address/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) | `150077423` | `2,628,456` | [`0xe8f9...e559`](https://testnet.bscscan.com/tx/0xe8f97316efa3d81d3dbb05304da9b9eca94218cf108d3260f4ab2b8a8d63e559) | [`exact_match`](https://repo.sourcify.dev/97/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) |
| **`PriceOracleRouter`** | [`0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3`](https://testnet.bscscan.com/address/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) | `150077423` | `597,070` | [`0x66ec...3ce0`](https://testnet.bscscan.com/tx/0x66ec8b6fccc4fd7c74349568322f4049ab923976f666549c9f6d0a96ac193ce0) | [`exact_match`](https://repo.sourcify.dev/97/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) |
| **`CreditVault`** | [`0x14FCc69FD5d591D198311197221a1B2BeF3593FE`](https://testnet.bscscan.com/address/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) | `150077425` | `4,640,262` | [`0xbc20...7c77`](https://testnet.bscscan.com/tx/0xbc20c49b52b0fbb72af1adee2e038042dbb0913fabe6c9a7f0d43689c0707c77) | [`exact_match`](https://repo.sourcify.dev/97/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) |

### Canonical Chain 97 Dependencies Used Live
- **`cUSDCMock` (ERC-7984 Wrapper):** [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78)
- **`USDCMock` (Underlying ERC-20):** [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC)
- **Chainlink BNB/USD Feed:** [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) (`8` decimals -> scaled to `priceCents`, validated with `answeredInRound >= roundId` and `updatedAt <= block.timestamp`)
- **Zama `ACL` (`ACL v0.5.0`):** [`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36)
- **Zama `FHEVMExecutor` (`v0.6.0`):** `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` · **`KMSVerifier`:** `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` · **`HCULimit` (`v0.5.0`):** `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org`

---

## 4. Architecture, Hardened Lending Economics & Core FHE Mechanisms

```mermaid
flowchart LR
  subgraph Client["Frontend & Wallets (Next.js 15 + @zama-fhe/sdk@3.10.0)"]
    LP["Institutional LP"]
    BR["Borrower"]
    KP["Keeper / Hunter"]
    VF["Counterparty Verifier"]
    CR["Immutable Risk Curator"]
  end

  subgraph OnChain["BNB Smart Chain Testnet (Chain ID 97)"]
    CUSDC["cUSDCMock (ERC-7984)"]
    CWBNB["cWBNBMock v2 (ERC-7984)"]
    ORACLE["PriceOracleRouter v2 (Chainlink + Stress Toggle)"]
    VAULT["CreditVault v2 (ZamaBscConfig + ReentrancyGuard)"]
    ACL["Zama ACL v0.5.0 + FHEVMExecutor v0.6.0"]
  end

  subgraph OffChain["Off-Chain Decryption & Back-Office"]
    KMS["Zama KMS & Testnet Relayer"]
    GOLDSKY["Goldsky Pipeline Config (zama.decrypted_transfers)"]
  end

  LP -->|"pre-capped depositLP / realized-backed withdrawLP"| VAULT
  BR -->|"pre-capped supplyCollateral / borrow / repay"| VAULT
  KP -->|"liquidate (silent-zero + bad-debt cap)"| VAULT
  CR -->|"setBorrowerRiskProfile / setDefaultRiskProfile"| VAULT
  VAULT <-->|"actual-moved returned handles"| CUSDC
  VAULT <-->|"actual-moved returned handles"| CWBNB
  ORACLE -->|"getPriceCents() (round + future-ts guarded)"| VAULT
  VAULT -->|"FHE.allow / FHE.checkSignatures"| ACL
  ACL <--> KMS
  VF -->|"Point-in-time 1-bit ebool Passport decrypt"| KMS
  CUSDC -.->|"IACL zero-fund delegate"| GOLDSKY
  CWBNB -.->|"IACL zero-fund delegate"| GOLDSKY
```

### Hardened Accounting & Custody Invariants (v2)
- **Strictly Realized-Interest-Backed LP Accounting:** Idle LP deposits **never** accrue unbacked time-based yield. `CreditVault` tracks `_poolPrincipalCash` and `_realizedInterestPool` separately; `repay()` and `liquidate()` split actual repaid `cUSDCMock` into interest first (`_realizedInterestPool`) and principal (`_poolPrincipalCash`). `withdrawLP()` clamps principal cleanly to `min(req, lpBal, _poolPrincipalCash)` and bounds any yield leg strictly by `_realizedInterestPool` (and principal redeemed), guaranteeing total vault payouts can never exceed actual `cUSDCMock` in custody.
- **Interest-Erasure-Proof Hourly Accrual + Encrypted Remainder:** `_accrueBorrowerDebt` accrues on fixed `1 hour` steps (`HOURS_PER_YEAR = 8,760`, `INTEREST_DENOM = 87,600,000`, `MAX_APR_BPS = 2,000` so `1e12 * 2000 * 8760 = 1.752e19 < uint64.max`), NEVER advances `lastAccrued` when `elapsedHours == 0`, and carries sub-unit remainders in vault-only encrypted `debtRemainder`. Repeated `borrow(0)` calls cannot erase accrued interest.
- **Pre-Transfer Capacity Capping (`depositLP` & `supplyCollateral`):** Remaining capacity against `MAX_DEBT` (`1,000,000 USDC`) and `MAX_COLLATERAL` (`10,000 WBNB`) is computed inside FHE **before** calling `confidentialTransferFrom`, ensuring excess tokens remain in the caller's wallet and zero uncredited tokens ever enter vault custody.
- **Bad-Debt Keeper Repayment Cap (`liquidate`):** Before pulling `cUSDCMock`, keeper repayment is clamped to `maxRepayFromCollat = ceil(collat * priceCents / 105)` (collateral value discounted by the 5% bonus). Under extreme `-91%` crashes, keepers never overpay; all remaining collateral is seized without underflow, and any unpaid debt after collateral reaches `0` remains explicitly on-book as bad-debt residual.
- **Nonzero Collateral Solvency Guard & Immutable Curator:** `proveSolvencyThreshold` requires `FHE.gt(collat, _vaultZero)` (empty wallets always fail) and records `issuedAtBlock` & `issuedAtTimestamp`. `curator` is immutable on both `CreditVault` and `PriceOracleRouter`, preventing ACL half-migration or curator desync.

---

## 5. Selective Visibility & Complete ACL Handle Matrix (BNB Chain's 5 Exposure Surfaces)

Every encrypted state handle inside [`CreditVault.sol`](contracts/src/CreditVault.sol) is mapped below against its exact on-chain ACL grants:

| Exposure Surface | On-Chain / BscScan Visibility | Exact Encrypted Handle(s) & Mechanism | Curator | LP | Borrower | Keeper | Verifier / Public |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Identity** | Wallet addresses & lifecycle events public (KYT/AML-compatible) | Plaintext addresses | Read | Read | Read | Read | Read |
| **2. Balances (Vault & User)** | Opaque `bytes32` handles inside `CreditVault`, `cUSDCMock`, `cWBNBMock` | `euint64`: `_lpBalances`, `pos.collateral`, `pos.debt`, `pos.debtPrincipal`, `pos.accruedInterest`; vault ledgers `_poolPrincipalCash`, `_realizedInterestPool`, `_totalLpDeposits`, `_totalCollateral`, `_totalDebt` | Read (all) | Own LP only | Own pos + breakdown | **ACL Denied** | **ACL Denied** |
| **2b. Internal Vault Math** | Opaque `bytes32` handles (no user views) | `euint64`: `pos.debtRemainder`, `_vaultZero` (`FHE.allowThis` **only**) | **ACL Denied** | **ACL Denied** | **ACL Denied** | **ACL Denied** | **ACL Denied** |
| **3. Selective Passports** | Threshold, `issuedAtBlock`, `issuedAtTimestamp` public; pass/fail opaque | Isolated 1-bit `ebool`: `_passports[id].passed` (`proveSolvencyThreshold`, `proveMinPosition`) | None *(unless verifier)* | Own passport | Own passport | **ACL Denied** | **1-Bit Only** |
| **3b. 1-Bit Breach Proof** | Plaintext `isUnderwaterClear` after `verifyBreachCheck` | 1-bit `ebool`: `BreachCheck.isUnderwaterHandle` (`FHE.makePubliclyDecryptable`, gated to Curator/Borrower request + `FHE.checkSignatures`) | Public after request | Public after request | Public after request | Public after request | **1-Bit Public** *(after request)* |
| **4. Transaction Graph** | Tx hashes, timestamps, borrower–vault calls & wrap/unwrap ERC-20 edges public | FHE hides amounts & eligibility, not tx existence | Public | Public | Public | Public | Public |
| **5. Intent & Execution** | `borrow` / `withdrawCollateral` / `liquidate` status=`success` (zero revert side-channel) | `euint64`: `_defaultRiskProfile.*`, `_riskProfiles[b].{maxCreditLine,maxLtvBps,liqThresholdBps}`; `ebool`: `_borrowApproved[n]`, `_withdrawCollateralApproved[n]`, `_liquidationTriggered[n]` | Read (all) | **ACL Denied** | Outcomes only (**Ceiling/LTV Denied**) | **ACL Denied** | **ACL Denied** |

### Sponsor & Track Alignment Matrix

| Zama / BNB Track Primitive | Load-Bearing Role in BasaltCredit | Exact Repo Location |
| :--- | :--- | :--- |
| **`ZamaBscConfig` (`@fhevm/solidity@0.14.9`)** | Native Chain 97 coprocessor, ACL, KMS, and HCU configuration | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`cWBNBMock.sol`](contracts/src/cWBNBMock.sol) |
| **Dual ERC-7984 Custody (`@openzeppelin/confidential-contracts@0.5.3`)** | Real encrypted liquidity (`cUSDCMock`) + real encrypted collateral (`cWBNBMock` v2) | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`cWBNBMock.sol`](contracts/src/cWBNBMock.sol) |
| **Branchless FHE Solvency, Accrual & Liquidation** | Silent zero-settlement, hourly remainder accrual, pre-transfer caps, bad-debt keeper cap | [`CreditVault.sol`](contracts/src/CreditVault.sol) |
| **On-Chain KMS Threshold Proof (`FHE.makePubliclyDecryptable` + `FHE.checkSignatures`)** | Replay-protected 1-bit underwater attestation gated to Curator/Borrower | [`CreditVault.sol`](contracts/src/CreditVault.sol) (`requestBreachCheck`, `verifyBreachCheck`) |
| **Point-in-Time 1-Bit Passports (`FHE.ge` + `FHE.gt` + scoped `FHE.allow`)** | Nonzero-collateral solvency & LP standing proofs with block/timestamp freshness | [`CreditVault.sol`](contracts/src/CreditVault.sol) (`proveSolvencyThreshold`, `proveMinPosition`) |
| **`IACL` Back-Office Delegation + Goldsky `zama.decrypted_transfers`** | Revocable vault/holder delegation + ready-to-deploy Chain 97 pipeline config | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`goldsky/pipeline.yaml`](goldsky/pipeline.yaml) |
| **`@zama-fhe/sdk@3.10.0` (`bscTestnet` preset)** | Browser WASM FHE encryption + gasless EIP-712 KMS user decryption | [`web/src/lib/wallet.tsx`](web/src/lib/wallet.tsx), [`scripts/seed-chain97.mjs`](scripts/seed-chain97.mjs) |

---

## 6. Verified On-Chain Proof Receipts & Measured HCU Matrix (v2)

### A. Isolated Single-Call `lastHCU()` Matrix (`evidence/phase1a/forge-test.log`)
Measured with plain `forge test -vv` (`isolate = true`, `@fhevm/forge@0.14.2`, **`22/22` tests passing**: `19` unit/adversarial + `3` bounded fuzz × `64` runs) against Chain 97 live `HCULimit v0.5.0` caps (**`20,000,000` global tx HCU** / **`5,000,000` sequential depth HCU**):

| Operation (v2) | Measured Tx HCU | % of 20M Cap | Measured Depth HCU | % of 5M Cap |
| :--- | :---: | :---: | :---: | :---: |
| `setBorrowerRiskProfile` | `830,000` | 4.2% | `368,000` | 7.4% |
| `depositLP` (pre-transfer cap) | `1,696,128` | 8.5% | `1,024,032` | 20.5% |
| `supplyCollateral` (pre-transfer cap) | `1,141,096` | 5.7% | `805,032` | 16.1% |
| `borrow` (fresh) | `3,977,032` | 19.9% | `2,461,000` | 49.2% |
| `borrow` (with hourly interest + rem) | `6,220,032` | 31.1% | `2,704,000` | 54.1% |
| `withdrawCollateral` (with interest) | `6,170,032` | 30.9% | `2,898,000` | 58.0% |
| `repay` (with interest + realized split) | `4,620,032` | 23.1% | `2,685,000` | 53.7% |
| `withdrawLP` (realized-interest-backed) | `3,253,032` | 16.3% | `2,007,000` | 40.1% |
| **`liquidate` (healthy probe w/ interest)** | **`10,525,096`** | **52.6%** | **`4,382,000`** | **87.6%** |
| **`liquidate` (shocked w/ interest + bad-debt cap)** | **`10,525,064`** | **52.6%** | **`4,382,000`** | **87.6%** |
| `proveSolvencyThreshold` (nonzero guard) | `2,370,000` | 11.9% | `1,853,000` | 37.1% |
| `proveMinPosition` | `116,000` | 0.6% | `116,000` | 2.3% |

### B. Live Chain 97 v2 Multi-Party Proof Receipts (`evidence/phase2/DEPLOYMENTS.json` — 36 Seeded Txs)

#### Side-by-Side Live `liquidate()` Comparison (v2)
| Metric | Liquidation #1 — Healthy Probe (Silent Zero) | Liquidation #2 — Post-Shock Real Liquidation |
| :--- | :--- | :--- |
| **BSC Testnet Tx** | [`0x62c4cfd1...08fdf`](https://testnet.bscscan.com/tx/0x62c4cfd1463ccefeadd1a6af0e1520a3c8a5e01fa2f776d72fe4d383b3b08fdf) | [`0xcba6b98c...3843`](https://testnet.bscscan.com/tx/0xcba6b98c29ca28e71fa4bb0f99919945ef24977fb35a561c7f234ff1dfc23843) |
| **Block / Status** | `150079017` · `success` (**no revert**) | `150079174` · `success` |
| **Exact On-Chain Gas** | **`2,195,631`** | **`2,117,552`** |
| **Oracle Price** | `$450.88` (Live Chainlink) | `$220.00` (Stress Shock) |
| **KMS `liquidationTriggered`** | **`false`** | **`true`** |
| **Keeper `cUSDCMock` / `cWBNBMock` Delta** | **`0.000000` / `0.000000`** | **`-$1,000.000000` / `+4.772727 cWBNB`** |

#### Key Additional Live v2 Chain 97 Receipts
- **Empty Wallet Solvency Guard (`Passport #3 -> false`, block `150078744`):** [`0x10b236e3...e010`](https://testnet.bscscan.com/tx/0x10b236e3f3b0045fdff112056285a9b4bef174e597a9f43ee93c98f0db78e010) (gas `259,216`, KMS decrypted `false`).
- **Borrower2 Over-Ceiling Silent Zero (`+$1,000` over hidden `$2,000` cap):** [`0xcb56b63e...7b5`](https://testnet.bscscan.com/tx/0xcb56b63e09c29e7dc8bfee69460f91355704b89acac75486534e24f125f6d7b5) (block `150078888`, gas `1,340,756`, KMS `borrowApproved[3] = false`).
- **Borrower2 Principal/Interest Repayment (`$200` repaid):** [`0x683b5903...088a`](https://testnet.bscscan.com/tx/0x683b590324a41b0b0b053d7c34e5b37027b94d04f04d272d80951403722a088a) (block `150078922`, gas `1,254,945`, debt reduced to exact `$1,300.000000`).
- **On-Chain KMS Threshold Proof (`requestBreachCheck` -> `verifyBreachCheck` / `FHE.checkSignatures`):** Request [`0x599b114f...2f2f`](https://testnet.bscscan.com/tx/0x599b114fe16bbac4c61f67b92a93bbda5cb1165ec14f956acc11ff558ed82f2f) (block `150079092`, gas `300,591`) -> Verify [`0x993df698...042a`](https://testnet.bscscan.com/tx/0x993df698b8164dd9e969ce8f57612c55ad2d63cf388d5be4606cad64553d042a) (block `150079140`, gas `389,993`, `isUnderwaterClear = true`).
- **Live Oracle Restoration (`clearPriceShock()`):** [`0x9ac396ae...5052`](https://testnet.bscscan.com/tx/0x9ac396aef0c433709a890fc452053dcec045888f2ccebe11a743d47aa3985052) (block `150079178`, gas `22,609`, restored live Chainlink `$449.37`, `isShocked = false`).
- **Exact Accounting Conservation (KMS Verified):** `poolLiquidity ($22,200) + totalDebt ($2,800) == totalLpDeposits ($25,000)` and `Borrower1 (5.227273) + Borrower2 (10.000000) == totalCollateral (15.227273 cWBNB)`.

#### Live Browser Production E2E Proof (`https://basalt-ten.vercel.app/app` -> [`evidence/phase4/live-browser-e2e.json`](evidence/phase4/live-browser-e2e.json))
All 6 transactions below were driven directly through the deployed Vercel UI buttons using in-browser `@zama-fhe/sdk@3.10.0` WASM encryption and live gasless EIP-712 Zama KMS decryption (**`0` console errors, `0` page errors**):

| # | Production UI Button Action | Block | Gas Used | Result | BscScan Receipt |
| :-: | :--- | :-: | :-: | :--- | :--- |
| 1 | Faucet: Mint `10,000 USDCMock` | `150084192` | `52,587` | `success` | [`0x1d7a…211ca`](https://testnet.bscscan.com/tx/0x1d7aeee97cc17b7bdb5c96c651961ea8672e1b9cb0a7a3631624ddcbfb9211ca) |
| 2 | Faucet: Approve `cUSDCMock` | `150084196` | `46,904` | `success` | [`0x8e77…c0bf8`](https://testnet.bscscan.com/tx/0x8e7772e61c336ae9e32c2956bb2e430374ab450d877dec3727429488c7ec0bf8) |
| 3 | Faucet: Wrap `10,000 cUSDCMock` | `150084200` | `374,973` | `success` | [`0x5245…6c138`](https://testnet.bscscan.com/tx/0x524574aa5995cc4fedb778054f07e3389c1df972109a994eb759bb54c786c138) |
| 4 | Faucet: `setOperator(CreditVault v2)` | `150084248` | `51,210` | `success` | [`0xce59…40008`](https://testnet.bscscan.com/tx/0xce59d1b9b489c9da60ba9dee4e6c763529fca80bb6c0451eb7f49de73b440008) |
| 5 | **LP Tab: In-Browser FHE WASM `depositLP(100)` + Live KMS Decrypt** | `150084392` | `961,864` | **`$100.00` LP / `$9,900.00` Wallet** | [`0xd4df…cd644`](https://testnet.bscscan.com/tx/0xd4df719839916de1be00eb2ecc5c229846c561dae92ef44d153ed78bbbbcd644) |
| 6 | **Keeper Tab: In-Browser Healthy `liquidate(Borrower2, 100)`** | `150084485` | `2,163,300` | **Silent Zero (No Revert)** | [`0x9eba…05679`](https://testnet.bscscan.com/tx/0x9eba6bf3b3993e48e60ef2be54cb97b5ec4ea6a4d083a236dee04ea7b2a05679) |

#### 6 / 6 Live KMS `ACL Denied` Isolation Table
| Unauthorized Probe | Actor | `ACL.persistAllowed` | Live KMS Result |
| :--- | :--- | :---: | :--- |
| Decrypt own Curator-set `maxCreditLine` (Oblivious Underwriting) | `Borrower1` (`0x5EA0...F921`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral (Position Opacity) | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` debt (Position Opacity) | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `liquidationTriggered[1]` healthy probe outcome | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral despite holding Solvency Passport #2 | `Verifier` (`0x4cFf...9c09`) | `false` | `NotEntitledError` |
| Decrypt `LP` balance despite holding Position Passport #1 | `Verifier` (`0x4cFf...9c09`) | `false` | `NotEntitledError` |

### C. Committed `evidence/` Audit Trail
- [`evidence/phase1a/`](evidence/phase1a/) — `forge-test.log` (**`22/22` passing**: `19` unit/adversarial + `3` bounded fuzz × `64` runs + all 12 v2 `lastHCU()` readings), `fhevm-lint.log` (`0` errors), `SUMMARY.md`.
- [`evidence/phase2/`](evidence/phase2/) — `DEPLOYMENTS.json` (all 4 v2 Sourcify `exact_match` deploys, 36 live txs, KMS clear-value proofs, Passport #3 empty-wallet guard, 6/6 `ACL Denied` receipts), `SUMMARY.md`.
- [`evidence/phase4/`](evidence/phase4/) — `prod-qa.json` (6/6 viewport QA on live `https://basalt-ten.vercel.app` at `1440x900` & `390x844`), `live-browser-e2e.json` (6 live browser-button Chain 97 txs), `live-browser-kms-decrypted.png`, and 6 production viewport screenshots.

---

## 7. Institutional Back-Office Reconciliation (Goldsky `zama.decrypted_transfers`)

BasaltCredit provides a **ready-to-deploy Chain 97 pipeline config + `IACL` delegation flow** (not a live hosted stream on the static frontend) in [`goldsky/pipeline.yaml`](goldsky/pipeline.yaml) and [`goldsky/README.md`](goldsky/README.md):

- Targets `dataset_name: zama.decrypted_transfers` (`version: 1.0.0`, `chain_id: 97`, `start_at: 150077423`) covering both `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`) and deployed v2 `cWBNBMock` (`0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73`).
- Includes active console debug sink plus documented persistent **PostgreSQL** and **HMAC Webhook** sink templates.
- Uses a dedicated zero-fund `IACL` delegate key (`BASALT_DELEGATE_PRIVATE_KEY`) authorized via `CreditVault.delegateTokenViewToBackoffice(...)` and per-holder `IACL.delegateForUserDecryption(...)`, joined off-chain on `transaction_hash` against `CreditVault` events.

---

## 8. Honest Trust Model, Inference Boundaries & Known Limitations

BasaltCredit eliminates public on-chain liquidation cliffs (**no public liquidation price or position sizes exist on-chain**), while explicitly disclosing all remaining public metadata and interactive inference boundaries:

1. **Public Graph, Cold-Slot Gas & Keeper Balance-Delta Inference:** Wallet addresses, timestamps, and liquidation tx existence remain visible on BSC (enabling KYT/AML screening). Live Chain 97 EVM gas differed by ~3.5% between Liquidation #1 (`2,195,631` gas, cold slots) and Liquidation #2 (`2,117,552` gas, warm slots). Keepers learn whether a liquidation settled from their own post-tx `cUSDCMock`/`cWBNBMock` balance delta, and submitting a large repay cap against an underwater position can bound the borrower's debt or seized collateral.
2. **Borrower Probing & Public ERC-20 Wrap/Unwrap Boundary:** Although borrowers are ACL-denied on `maxCreditLine`, repeated borrow-and-decrypt probing can infer a hidden credit ceiling over multiple transactions. Wrapping (`USDCMock -> cUSDCMock`, `WBNBMock -> cWBNBMock`) and unwrapping emit standard plaintext ERC-20 transfer amounts publicly.
3. **Synthetic Testnet Collateral, Bad-Debt Residual & Stress Toggle:** `WBNBMock` / `cWBNBMock` is synthetic testnet collateral priced via Chainlink BNB/USD under a `1 WBNBMock = 1 BNB` demo assumption (swapped to canonical wrapped assets on BNB Mainnet). Under extreme bad-debt crashes, keeper repayment caps at bonus-discounted collateral value (`ceil(collat * priceCents / 105)`) and any unpaid debt after collateral exhaustion stays explicitly recorded on-book as bad-debt residual. The Curator stress-shock toggle emits explicit `PriceShockSet` / `PriceShockCleared` events and is disabled (`isShocked = false`) on live Chainlink pricing.
4. **Point-in-Time Passports, Range Narrowing & `IACL` Delegation Scope:** Each 1-bit Solvency or Position Passport is a **point-in-time** attestation recording `issuedAtBlock` and `issuedAtTimestamp`, while `FHE.allow(passed, verifier)` grants permanent, non-revocable read access to *only that single 1-bit boolean handle* (issuing multiple passports at different thresholds to the same verifier can narrow a borrower's health-factor range). Optional Goldsky `IACL` delegation is time-limited and revocable, but grants read access to all handles readable by the delegator on that ERC-7984 token contract. In v2, realized interest distribution is gated to active LPs and bounded by redeemed principal & `_realizedInterestPool` (full multi-LP epoch pro-rata share indexing is scoped for mainnet v3).

---

## 9. Commercial Path & BNB Mainnet Roadmap

### Willingness-to-Pay Revenue Model
- **Curator Performance Fee (10%–15% of Realized LP Yield):** Institutional credit curators monetize confidential underwriting out of actual repaid borrower interest while LPs retain 85%–90%.
- **Borrower Origination / Draw Fee (25–50 bps):** Paid by trading firms and DAO treasuries whose liquidation-hunting avoidance savings far exceed origination costs.
- **Compliance & Back-Office Indexing Tier:** Enterprise SaaS tier bundling Goldsky `zama.decrypted_transfers` PostgreSQL/SIEM reconciliation and automated point-in-time solvency passports.

### Path to BNB Mainnet (Zama Q1 2027 Rollout)
1. Swap synthetic `cWBNBMock` for canonical BNB Chain ERC-7984 wrapped collateral (`cWBNB`, `cBTCB`, `cslisBNB`) via Zama's production Wrappers Registry.
2. Remove testnet `setPriceShock` toggle from production `PriceOracleRouter` (immutable Chainlink + Pyth dual-oracle medianizer).
3. Deploy with a Safe multisig + timelock as immutable `curator` using ERC-1271 KMS permit support (`@fhevm/solidity` v0.14+), and add epoch-based multi-LP pro-rata yield accounting.

---

## 10. Zero-Config Local Run & Verification Suite

All deployed v2 Chain 97 addresses and public RPC/relayer defaults are baked into [`web/src/data/deployments.ts`](web/src/data/deployments.ts) — no manual `.env` setup is required to run the frontend or tests. Automated checks run on every push via [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

### Frontend (Zero-Config Local Run)
```bash
cd web
npm install
npm run dev       # http://localhost:3000
npm run typecheck # 0 TypeScript errors
npm run build     # Verified production build (7/7 static pages)
```

### Smart Contracts, Adversarial Regressions, Fuzzing & HCU Metering (`22/22` Passing)
```bash
cd contracts
npm install
forge test -vv    # isolate = true baked into foundry.toml -> 22 passed (19 unit/adversarial + 3 fuzz x 64 runs), 0 failed
```

### Static FHE Security Lint (`0` Errors, `0` Warnings)
Static FHE anti-pattern analysis was executed locally against all 5 contracts in `contracts/src/` using the external `fhevm-lint` (`v1.0.0`) analyzer, reporting `0 error(s), 0 warning(s), 0 note(s)`. The full scan output is committed at [`evidence/phase1a/fhevm-lint.log`](evidence/phase1a/fhevm-lint.log).

### License
Released under the [MIT License](LICENSE).
