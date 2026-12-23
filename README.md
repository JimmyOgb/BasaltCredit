# BasaltCredit

**Institutional credit without public liquidation cliffs.**

Confidential private credit and anti-liquidation-hunting yield vault deployed live on **BNB Smart Chain Testnet (`Chain ID: 97`)**, powered by **Zama FHEVM** (`@fhevm/solidity@0.14.9` / `ZamaBscConfig`), dual real **ERC-7984** confidential token custody (`cUSDCMock` + `cWBNBMock`), live **Chainlink BNB/USD** pricing, and **Goldsky `zama.decrypted_transfers`** back-office reconciliation.

| Metric / Link | Verified Value |
| :--- | :--- |
| **Live Production App** | [https://basalt-ten.vercel.app](https://basalt-ten.vercel.app) (`/` · `/app` · `/proof`) |
| **Demo Video (3 min)** | `[TO VERIFY: 3-minute narrated demo video URL — recording slot reserved]` |
| **Target Network & Track** | BNB Smart Chain Testnet (`Chain ID: 97`) · BNB Privacy Hackathon — Zama Track (Mainnet Season 6) |
| **Core Vault Contract** | [`0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb`](https://testnet.bscscan.com/address/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) · [Sourcify v2 `exact_match`](https://repo.sourcify.dev/97/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) |
| **Verification Receipts** | Foundry `14/14` passing · `fhevm-lint` `0` errors · `38` live Chain 97 seeded txs · `6/6` live KMS `ACL Denied` proofs |

---

## 1. Problem & Why FHE Is Essential

Public on-chain lending pools force every participant to broadcast their balance sheet in plaintext: institutional LPs leak treasury size on deposit, and borrowers expose exact collateral quantities, debt balances, and liquidation trigger prices on BscScan. Predatory MEV desks exploit those visible cliffs by pushing thin liquidity into known liquidation bands before a borrower can rebalance.

**BasaltCredit** enforces BNB Chain's *"Public Settlement, Private Books"* model using Zama FHEVM—and stops working if any core FHE primitive is stripped out:

1. **Split-Role Oblivious Underwriting:** A Risk Curator encrypts per-borrower `maxCreditLine`, `maxLtvBps`, and `liqThresholdBps` under curator-only ACL. Borrowers draw credit without ever decrypting their hidden underwriting ceiling—over-limit draws settle `0` silently without reverting.
2. **Branchless Anti-Liquidation-Hunting (`FHE.select`):** Keepers can call `liquidate()` against any borrower without learning whether the position is near a cliff. Healthy probes execute the full encrypted solvency path and silently settle `0` repaid / `0` seized with **zero revert side-channel**. Only genuinely underwater positions atomically pull `cUSDCMock` and seize `cWBNBMock`.
3. **1-Bit Selective-Disclosure Passports (`FHE.ge` -> isolated `ebool`):** Borrowers and LPs prove solvency (`>= minHealthBps`) or minimum LP standing (`>= minAmount`) to external verifiers via a single isolated 1-bit `ebool` handle while underlying collateral, debt, and deposit balances remain strictly `ACL Denied`.

---

## 2. 3-Minute Judge Quickstart (Wallet-Free + 1-Wallet Sandbox)

### Path A — 60-Second Wallet-Free Audit (`/proof`)
1. Open **[https://basalt-ten.vercel.app/proof](https://basalt-ten.vercel.app/proof)** (zero wallet connection required).
2. Inspect the live Chain 97 BNB/USD oracle readout at the top (confirming `PriceOracleRouter` is live on Chainlink with `isShocked = false`).
3. Compare **Liquidation #1 (Healthy Probe, `1,799,915` gas, `0` seized, no revert)** side-by-side against **Liquidation #2 (Post-Shock `$220`, `1,737,121` gas, `+4.772727 cWBNB` seized)** and click any tx hash to verify on BscScan Testnet.
4. **Try to Break It (Live Chain 97 ACL Gate):** In the **Live 1-Bit Passport Verifier Console**, load **Passport #2** and click **"Probe Underlying Collateral (ACL Denied)"** (or click **"Re-Verify Live on Chain 97"** on the 6/6 Isolation Matrix). The app queries Chain 97 `ACL v0.5.0` (`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`) live via `persistAllowed(handle, account)` and confirms `false` (`NotEntitledError`).

### Path B — 3-Minute Live 1-Wallet Sandbox (`/app`)
1. Open **[https://basalt-ten.vercel.app/app](https://basalt-ten.vercel.app/app)** and connect one MetaMask wallet (auto-switches/adds BSC Testnet `Chain ID 97`).
2. Use the inline **Testnet Token & ERC-7984 Operator Prep** strip:
   - Click **1-Click Mint + Wrap 10,000 cUSDC** (mints `USDCMock`, approves, wraps into real `cUSDCMock`, sets `CreditVault` as operator).
   - Click **1-Click Mint + Wrap 10 cWBNB** (mints `WBNBMock`, approves, wraps into real `cWBNBMock`, sets `CreditVault` as operator).
3. In **LP Yield Vault**, deposit `1,000 cUSDCMock` and mint a **1-Bit LP Position Passport**.
4. In **Borrower Credit**, supply `5 cWBNBMock` and draw `$500 cUSDCMock` (fresh wallets automatically inherit the Curator's encrypted default `$50k / 75% LTV / 85% Liq` sandbox profile).
5. Click **"Test Silent Zero" (`$100,000` Over-Ceiling Draw)** — the transaction confirms on-chain without reverting, settles `0`, and decrypts `borrowApproved[nonce] = false`.
6. Click **"Decrypt My Handles (KMS)"** to sign a scoped EIP-712 permit and decrypt your live balances via `https://relayer.testnet.zama.org`, then probe seeded `Borrower2` in **Keeper Liquidation Probe**.

---

## 3. Live BSC Testnet (`Chain ID 97`) Deployments

All four BasaltCredit contracts are deployed on BNB Smart Chain Testnet and verified on **Sourcify v2** (`creationMatch: exact_match`, `runtimeMatch: exact_match`):

| Contract | Live Chain 97 Address | Block | Deploy Gas | Deploy Tx | Sourcify v2 |
| :--- | :--- | :---: | :---: | :--- | :--- |
| **`WBNBMock`** | [`0x87d4A1669336882e3355b83f953Ad3B8b944c908`](https://testnet.bscscan.com/address/0x87d4A1669336882e3355b83f953Ad3B8b944c908) | `150060589` | `524,315` | [`0x99fc...a28a`](https://testnet.bscscan.com/tx/0x99fc2ccfbc99d960136bae8caf949348e7e747280b3caa8cf127c3f186c3a28a) | [`exact_match`](https://repo.sourcify.dev/97/0x87d4A1669336882e3355b83f953Ad3B8b944c908) |
| **`cWBNBMock`** | [`0xa27e390CC82793911D805D4cB3E0c50F2117C77A`](https://testnet.bscscan.com/address/0xa27e390CC82793911D805D4cB3E0c50F2117C77A) | `150060590` | `2,628,456` | [`0x7497...f15d`](https://testnet.bscscan.com/tx/0x7497762a7cec4de21c64b9cedc668e243ded39b64b72d27d2951064ffed4f15d) | [`exact_match`](https://repo.sourcify.dev/97/0xa27e390CC82793911D805D4cB3E0c50F2117C77A) |
| **`PriceOracleRouter`** | [`0xf5774466050417568605389711f808E1ff766d7D`](https://testnet.bscscan.com/address/0xf5774466050417568605389711f808E1ff766d7D) | `150060590` | `632,647` | [`0x2254...edac`](https://testnet.bscscan.com/tx/0x225417a94c1cbeb83998f8833f3286d964947e175c62a4e9f757cdded8b7edac) | [`exact_match`](https://repo.sourcify.dev/97/0xf5774466050417568605389711f808E1ff766d7D) |
| **`CreditVault`** | [`0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb`](https://testnet.bscscan.com/address/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) | `150060591` | `4,282,726` | [`0x998b...a813`](https://testnet.bscscan.com/tx/0x998b01a92d7ada559106836e204568c230b3696991aab4c84f967d199bc8a813) | [`exact_match`](https://repo.sourcify.dev/97/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) |

### Canonical Chain 97 Dependencies Used Live
- **`cUSDCMock` (ERC-7984 Wrapper):** [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78)
- **`USDCMock` (Underlying ERC-20):** [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC)
- **Chainlink BNB/USD Price Feed:** [`0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`](https://testnet.bscscan.com/address/0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526) (`8` decimals, scaled to `priceCents`)
- **Zama `ACL` (`ACL v0.5.0`):** [`0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36)
- **Zama `FHEVMExecutor` (`v0.6.0`):** `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` · **`KMSVerifier`:** `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` · **`HCULimit` (`v0.5.0`):** `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org`

---

## 4. Architecture, Lending Economics & Core FHE Mechanisms

```mermaid
flowchart LR
  subgraph Client["Frontend & Wallets (Next.js 15 + @zama-fhe/sdk@3.10.0)"]
    LP["Institutional LP"]
    BR["Borrower"]
    KP["Keeper / Hunter"]
    VF["Counterparty Verifier"]
    CR["Risk Curator"]
  end

  subgraph OnChain["BNB Smart Chain Testnet (Chain ID 97)"]
    CUSDC["cUSDCMock (ERC-7984)"]
    CWBNB["cWBNBMock (ERC-7984)"]
    ORACLE["PriceOracleRouter (Chainlink BNB/USD + Stress Toggle)"]
    VAULT["CreditVault (ZamaBscConfig + ReentrancyGuard)"]
    ACL["Zama ACL v0.5.0 + FHEVMExecutor v0.6.0"]
  end

  subgraph OffChain["Off-Chain Decryption & Back-Office"]
    KMS["Zama KMS & Testnet Relayer"]
    GOLDSKY["Goldsky Turbo Pipeline (zama.decrypted_transfers)"]
  end

  LP -->|"depositLP / withdrawLP"| VAULT
  BR -->|"supplyCollateral / borrow / repay"| VAULT
  KP -->|"liquidate (branchless silent-zero)"| VAULT
  CR -->|"setBorrowerRiskProfile / setDefaultRiskProfile"| VAULT
  VAULT <-->|"actual-moved returned handles"| CUSDC
  VAULT <-->|"actual-moved returned handles"| CWBNB
  ORACLE -->|"getPriceCents()"| VAULT
  VAULT -->|"FHE.allow / FHE.checkSignatures"| ACL
  ACL <--> KMS
  VF -->|"1-bit ebool Passport decrypt"| KMS
  CUSDC -.->|"IACL zero-fund delegate"| GOLDSKY
  CWBNB -.->|"IACL zero-fund delegate"| GOLDSKY
```

### Layer Separation & Core Accounting Invariants
- **Dual Real ERC-7984 Custody & Actual-Moved Accounting:** Every `depositLP`, `withdrawLP`, `supplyCollateral`, `withdrawCollateral`, `borrow`, `repay`, and `liquidate` executes under `ReentrancyGuard`, calls `FHE.allowTransient(amount, token)`, and updates internal encrypted ledgers **strictly with the `euint64` handle returned** by `confidentialTransferFrom` / `confidentialTransfer`. Self-transfers (`address(this)`) are blocked in plaintext.
- **Handle-Isolated Zero & Overflow-Proof `uint64` Math:** `_vaultZero` is initialized via `FHE.sub(seed, seed)` on the first encrypted write. Inputs are clamped (`MAX_COLLATERAL = 10,000 WBNB`, `MAX_DEBT = 1,000,000 USDC`, `priceCents in [1, 1_000_000]`, `maxLtvBps <= 9,000`, `liqThresholdBps <= 9,500`) so `collatUsd6 * liqThresholdBps <= 9.5e17 < 2^64` (100% overflow-free).
- **Lending Economics, Pool Liquidity Clamp & Bad-Debt Safety:** Borrower debt accrues linear interest (`borrowAprBps = 800`, 8.00% APR) and LP deposits accrue yield (`lpYieldAprBps = 500`, 5.00% APR). `withdrawLP` checks `FHE.and(FHE.le(req, lpBal), FHE.le(req, _poolLiquidity))` so LPs cannot drain borrowed cash or underflow. Under severe crashes, `liquidate` derives seizure strictly from `actualRepaid` (so unfunded keepers seize `0`) and clamps seizure with `FHE.min(seizeRaw, pos.collateral)`.
- **Gated On-Chain KMS Breach Proofs:** `requestBreachCheck(borrower)` is strictly restricted to `curator` or `borrower` (`UnauthorizedBreachCheck` for keepers/strangers, preventing free binary probing of healthy positions) and verifies threshold KMS proofs via `FHE.checkSignatures` with replay protection.

---

## 5. Selective Visibility & ACL Matrix (BNB Chain's 5 Exposure Surfaces)

| Exposure Surface | On-Chain / BscScan Visibility | Encrypted Handle / Mechanism | Curator | LP | Borrower | Keeper | Verifier |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Identity** | Wallet addresses & role events public (KYT/AML-compatible) | Plaintext addresses | Read | Read | Read | Read | Read |
| **2. Balances** | Opaque `bytes32` handles inside `CreditVault`, `cUSDCMock`, `cWBNBMock` | `euint64` (`_lpBalances`, `pos.collateral`, `pos.debt`, vault ledgers) | Read (all vault) | Own LP only | Own pos only | **ACL Denied** | **ACL Denied** |
| **3. Credentials** | Passport threshold public; pass/fail opaque | Isolated 1-bit `ebool` (`proveSolvencyThreshold`, `proveMinPosition`) | None | Own passport | Own passport | **ACL Denied** | **1-Bit Only** |
| **4. Transaction Graph** | Tx hashes, timestamps, borrower–vault calls & wrap/unwrap ERC-20 edges public | FHE hides amounts & eligibility, not tx existence | Public | Public | Public | Public | Public |
| **5. Intent / Execution** | `borrow` / `liquidate` status=`success` (zero revert side-channel) | `euint64` ceilings/LTV + `ebool` `liquidationTriggered` / `borrowApproved` | Read (all) | **ACL Denied** | Outcome only (**Ceiling Denied**) | **ACL Denied** | **ACL Denied** |

### Sponsor & Track Alignment Matrix

| Zama / BNB Track Primitive | Load-Bearing Role in BasaltCredit | Exact Repo Location |
| :--- | :--- | :--- |
| **`ZamaBscConfig` (`@fhevm/solidity@0.14.9`)** | Native Chain 97 coprocessor, ACL, KMS, and HCU configuration | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`cWBNBMock.sol`](contracts/src/cWBNBMock.sol) |
| **Dual ERC-7984 Custody (`@openzeppelin/confidential-contracts@0.5.3`)** | Real encrypted liquidity (`cUSDCMock`) + real encrypted collateral (`cWBNBMock`) | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`cWBNBMock.sol`](contracts/src/cWBNBMock.sol) |
| **Branchless FHE Solvency & Liquidation (`FHE.select`, `FHE.min`, `FHE.gt`)** | Silent zero-settlement on over-limit draws & healthy liquidation probes | [`CreditVault.sol`](contracts/src/CreditVault.sol) (`borrow`, `liquidate`) |
| **On-Chain KMS Threshold Proof (`FHE.makePubliclyDecryptable` + `FHE.checkSignatures`)** | Replay-protected 1-bit underwater attestation gated to Curator/Borrower | [`CreditVault.sol`](contracts/src/CreditVault.sol) (`requestBreachCheck`, `verifyBreachCheck`) |
| **1-Bit Selective-Disclosure Passports (`FHE.ge` + scoped `FHE.allow`)** | Proves solvency or minimum LP standing without revealing balances | [`CreditVault.sol`](contracts/src/CreditVault.sol) (`proveSolvencyThreshold`, `proveMinPosition`) |
| **`IACL` Back-Office Delegation + Goldsky `zama.decrypted_transfers`** | Revocable vault/holder delegation to zero-fund compliance pipeline | [`CreditVault.sol`](contracts/src/CreditVault.sol), [`goldsky/pipeline.yaml`](goldsky/pipeline.yaml) |
| **`@zama-fhe/sdk@3.10.0` (`bscTestnet` preset)** | Browser WASM FHE encryption + scoped EIP-712 KMS user decryption | [`web/src/lib/wallet.tsx`](web/src/lib/wallet.tsx), [`scripts/seed-chain97.mjs`](scripts/seed-chain97.mjs) |

---

## 6. Verified On-Chain Proof Receipts & Measured HCU Matrix

### A. Isolated Single-Call `lastHCU()` Matrix (`evidence/phase1a/forge-test.log`)
Measured with `@fhevm/forge@0.14.2` (`resetHCU()` before each isolated call) against Chain 97 live `HCULimit v0.5.0` caps (**`20,000,000` global tx HCU** / **`5,000,000` sequential depth HCU**):

| Operation | Measured Tx HCU | % of 20M Cap | Measured Depth HCU | % of 5M Cap |
| :--- | :---: | :---: | :---: | :---: |
| `setBorrowerRiskProfile` | `830,000` | 4.2% | `368,000` | 7.4% |
| `depositLP` | `748,064` | 3.7% | `369,000` | 7.4% |
| `supplyCollateral` | `886,064` | 4.4% | `519,000` | 10.4% |
| `borrow` (fresh) | `3,815,032` | 19.1% | `2,299,000` | 46.0% |
| `borrow` (with interest) | `5,369,032` | 26.8% | `2,542,000` | 50.8% |
| `withdrawCollateral` (with interest) | `5,157,032` | 25.8% | `2,710,000` | 54.2% |
| `repay` (with interest) | `2,902,032` | 14.5% | `2,199,000` | 44.0% |
| `withdrawLP` (with yield) | `3,061,032` | 15.3% | `2,209,000` | 44.2% |
| **`liquidate` (healthy probe w/ interest)** | **`7,578,096`** | **37.9%** | **`4,058,000`** | **81.2%** |
| **`liquidate` (shocked w/ interest)** | **`7,578,064`** | **37.9%** | **`4,058,000`** | **81.2%** |
| `proveSolvencyThreshold` | `2,193,000` | 11.0% | `1,828,000` | 36.6% |
| `proveMinPosition` | `116,000` | 0.6% | `116,000` | 2.3% |

### B. Live Chain 97 Multi-Party Proof Receipts (`evidence/phase2/DEPLOYMENTS.json` — 38 Seeded Txs)

#### Side-by-Side Live `liquidate()` Comparison
| Metric | Liquidation #1 — Healthy Probe (Silent Zero) | Liquidation #2 — Post-Shock Real Liquidation |
| :--- | :--- | :--- |
| **BSC Testnet Tx** | [`0x09b79fb3...8b0b6`](https://testnet.bscscan.com/tx/0x09b79fb34a294059fdd0e542fb0062011a4c9286073df9ee3fd18dcaf7c8b0b6) | [`0x68fc4541...d534`](https://testnet.bscscan.com/tx/0x68fc454188e2ad147bf85af52034da7a3955a20b275ee2051758e59e8f0fd534) |
| **Block / Status** | `150062136` · `success` (**no revert**) | `150062282` · `success` |
| **Exact On-Chain Gas** | **`1,799,915`** | **`1,737,121`** |
| **Oracle Price** | `$455.38` (Live Chainlink) | `$220.00` (Stress Shock) |
| **KMS `liquidationTriggered`** | **`false`** | **`true`** |
| **Keeper `cUSDCMock` / `cWBNBMock` Delta** | **`0.000000` / `0.000000`** | **`-$1,000.000000` / `+4.772727 cWBNB`** |

#### Key Additional Live Chain 97 Receipts
- **Borrower2 Over-Ceiling Silent Zero (`+$1,000` over hidden `$2,000` cap):** [`0xd3577385...8547`](https://testnet.bscscan.com/tx/0xd35773854364adb6020d8a7ebdf40e61dd3d93f81db3d658463cb53eb1cf8547) (block `150062042`, gas `1,232,726`, KMS `borrowApproved[3] = false`, debt stayed at exact `$1,500.000000`).
- **On-Chain KMS Threshold Proof (`requestBreachCheck` -> `verifyBreachCheck` / `FHE.checkSignatures`):** Request [`0xebd811c9...bb52`](https://testnet.bscscan.com/tx/0xebd811c9fbcd8bc9b91266399ad057438fc266c6b9ebdbc571aef1bc5e4bbb52) (block `150062199`, gas `299,240`) -> Verify [`0x56f74484...503a`](https://testnet.bscscan.com/tx/0x56f74484c26c2922ea1a45d153d18e7a0239d7f6164da7352f143c01cdea503a) (block `150062247`, gas `389,969`, `isUnderwaterClear = true`).
- **Live Oracle Restoration (`clearPriceShock()`):** [`0x96835b67...39d9`](https://testnet.bscscan.com/tx/0x96835b676cf9de32387729de5427745a85fb6462d2ecc78d049377c01da339d9) (block `150062294`, gas `24,686`, restored live Chainlink `$455.38`, `isShocked = false`).
- **Exact Accounting Conservation (KMS Verified):** `poolLiquidity ($22,000) + totalDebt ($3,000) == totalLpDeposits ($25,000)` and `Borrower1 (5.227273) + Borrower2 (10.000000) == totalCollateral (15.227273 cWBNB)`.

#### 6 / 6 Live KMS `ACL Denied` Isolation Table
| Unauthorized Probe | Actor | `ACL.persistAllowed` | Live KMS Result |
| :--- | :--- | :---: | :--- |
| Decrypt own Curator-set `maxCreditLine` (Oblivious Underwriting) | `Borrower1` (`0x5EA0...F921`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral (Anti-Hunting Opacity) | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` debt (Anti-Hunting Opacity) | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `liquidationTriggered[1]` healthy probe outcome | `Keeper` (`0xCdFe...64dB`) | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral despite holding Solvency Passport #2 | `Verifier` (`0x4cFf...9c09`) | `false` | `NotEntitledError` |
| Decrypt `LP` balance despite holding Position Passport #1 | `Verifier` (`0x4cFf...9c09`) | `false` | `NotEntitledError` |

### C. Committed `evidence/` Audit Trail
- [`evidence/phase1a/`](evidence/phase1a/) — `forge-test.log` (`14/14` passing + all 12 `lastHCU()` logs), `fhevm-lint.log` (`0` errors), `SUMMARY.md`.
- [`evidence/phase2/`](evidence/phase2/) — `DEPLOYMENTS.json` (all 4 Sourcify `exact_match` deploys, 38 live txs, KMS clear-value proofs, 6/6 `ACL Denied` receipts), `SUMMARY.md`.
- [`evidence/phase3/`](evidence/phase3/) — `build.log`, local production `qa-report.json`, and 6 desktop/mobile screenshots (`1440x900` & `390x844`).
- [`evidence/phase4/`](evidence/phase4/) — `prod-qa.json` verifying live `https://basalt-ten.vercel.app` across `/`, `/app`, and `/proof` at `1440x900` and `390x844`.

---

## 7. Institutional Back-Office Reconciliation (Goldsky `zama.decrypted_transfers`)

BasaltCredit ships a deployment-ready Goldsky Turbo Pipeline pack in [`goldsky/pipeline.yaml`](goldsky/pipeline.yaml) and [`goldsky/README.md`](goldsky/README.md) targeting `dataset_name: zama.decrypted_transfers` (`version: 1.0.0`, `chain_id: 97`) for both `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`) and deployed `cWBNBMock` (`0xa27e390CC82793911D805D4cB3E0c50F2117C77A`).

- **Zero-Fund Delegate Key:** Uses a dedicated EOA holding zero funds that signs EIP-712 permits inside Goldsky's secret store (`BASALT_DELEGATE_PRIVATE_KEY`).
- **Dual-Side `IACL` Delegation:** Curator calls `CreditVault.delegateTokenViewToBackoffice(token, delegate, expiry)` for vault-side views, while participating holders authorize `IACL.delegateForUserDecryption(delegate, token, expiry)`.
- **Off-Chain Event Reconciliation:** Back-office ETL joins decrypted ERC-7984 transfer rows on `transaction_hash` against public `CreditVault` lifecycle events (`LiquidityDeposited`, `BorrowExecuted`, `DebtRepaid`, `LiquidationAttempted`). *(No faked streams are mocked in the frontend.)*

---

## 8. Honest Trust Model & Known Limitations

1. **Public Graph, Liquidation Tx Existence & Cold-Slot Gas Variance:** Wallet addresses, timestamps, borrower–vault interaction graphs, and the public existence of liquidation transactions remain visible on BSC (enabling KYT/AML screening). Live Chain 97 EVM gas differed by ~3.5% between Liquidation #1 (`1,799,915` gas, cold-slot warm-up) and Liquidation #2 (`1,737,121` gas, warm slots); BasaltCredit does not claim strict timing or gas indistinguishability.
2. **Public ERC-20 Wrap / Unwrap Boundary:** Wrapping (`USDCMock -> cUSDCMock`, `WBNBMock -> cWBNBMock`) and unwrapping emit standard plaintext ERC-20 `Transfer` amounts publicly on BSC. Confidentiality holds strictly inside ERC-7984 balances and `CreditVault` state.
3. **Synthetic Testnet Collateral & Disclosed Stress Shock Toggle:** `WBNBMock` / `cWBNBMock` is testnet-only synthetic collateral priced via Chainlink BNB/USD under a `1 WBNBMock = 1 BNB` demo assumption (replaced by canonical wrapped assets registered in Zama's Wrappers Registry on Q1 2027 BNB Mainnet). The Curator stress-shock toggle emits explicit `PriceShockSet` / `PriceShockCleared` events and is disabled (`isShocked = false`) on live Chainlink pricing.
4. **Persistent 1-Bit Passport ACL vs. Vault-Wide `IACL` Delegation:** Calling `FHE.allow(passed, verifier)` on a 1-bit Solvency or Position Passport grants **permanent, non-revocable** read access to *only that single 1-bit boolean handle* (never exact balances, debt, or collateral). Conversely, optional Goldsky `IACL` delegation is time-limited and revocable, but grants read access to all handles readable by the delegator on that ERC-7984 token contract.

---

## 9. Commercial Path & BNB Mainnet Roadmap

### Willingness-to-Pay Revenue Model
- **Curator Performance Fee (10%–15% of LP Yield):** Institutional credit curators (private credit desks, market-maker treasuries) monetize confidential underwriting while LPs retain 85%–90% of borrower APR spread (`8.00%` borrow / `5.00%` LP baseline).
- **Borrower Origination / Draw Fee (25–50 bps):** Paid by trading firms and DAO treasuries whose MEV/liquidation-hunting avoidance savings far exceed a 25 bps origination fee.
- **Compliance & Back-Office Indexing Tier:** Enterprise SaaS subscription bundling Goldsky `zama.decrypted_transfers` sub-ledger reconciliation, audit exports, and automated 1-bit counterparty solvency passports.

### Path to BNB Mainnet (Zama Q1 2027 Rollout)
1. Swap synthetic `cWBNBMock` for canonical BNB Chain ERC-7984 wrapped collateral (`cWBNB`, `cBTCB`, `cslisBNB`) via Zama's production Wrappers Registry.
2. Remove testnet `setPriceShock` toggle from production `PriceOracleRouter` (immutable Chainlink + Pyth dual-oracle medianizer).
3. Upgrade single-curator EOA to a Safe multisig + timelock with ERC-1271 KMS permit support (`@fhevm/solidity` v0.14+).

---

## 10. Zero-Config Local Run & Verification Suite

All deployed Chain 97 addresses and public RPC/relayer defaults are baked into [`web/src/data/deployments.ts`](web/src/data/deployments.ts) — no manual `.env` setup is required to run the frontend or tests.

### Frontend (Zero-Config Local Run)
```bash
cd web
npm install
npm run dev       # http://localhost:3000
npm run typecheck # 0 TypeScript errors
npm run build     # Verified production build (7/7 static pages)
```

### Smart Contracts, Adversarial Tests & HCU Metering (`14/14` Passing)
```bash
cd contracts
npm install
forge test -vv    # 14 passed, 0 failed, 0 skipped (834.78ms)
```

### Static FHE Security Lint (`0` Errors)
```bash
node .tools/fhevm-skill/scripts/fhevm-lint.js contracts/src
# Scanned 5 file(s): 0 error(s), 0 warning(s), 0 note(s).
```

### License
Released under the [MIT License](LICENSE).
