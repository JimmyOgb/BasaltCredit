# BasaltCredit — Phase 2 Live BSC Testnet Deployment & KMS Verification Summary

- **Network:** BNB Smart Chain Testnet (`Chain ID: 97`)
- **RPC:** `https://data-seed-prebsc-1-s1.bnbchain.org:8545`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org` (`@zama-fhe/sdk@3.10.0` `bscTestnet` preset)
- **Generated (UTC):** `2026-12-23T01:16:28Z`
- **Full Machine-Readable Receipt:** [`evidence/phase2/DEPLOYMENTS.json`](DEPLOYMENTS.json)
- **Secret Hygiene:** Deployer key stays in gitignored `.env`; the 5 seeded demo wallet keys (`LP`, `Borrower1`, `Borrower2`, `Keeper`, `Verifier`) are isolated strictly in gitignored `.env.seeded`. **Zero private keys appear in `evidence/phase2/` or any tracked file.**

---

## 1. Deployed & Sourcify-Verified Contracts (Chain ID 97)

All 4 contracts deployed via `forge script script/DeployBasaltCredit.s.sol --legacy --with-gas-price 1000000000 --broadcast` (`8,068,144` total deploy gas) and verified on Sourcify v2 (`creationMatch: exact_match`, `runtimeMatch: exact_match`).

| Contract | Live Chain 97 Address | Block | Gas Used | Deploy Tx | Sourcify v2 |
|----------|-----------------------|-------|----------|-----------|-------------|
| **`WBNBMock`** | [`0x87d4A1669336882e3355b83f953Ad3B8b944c908`](https://testnet.bscscan.com/address/0x87d4A1669336882e3355b83f953Ad3B8b944c908) | `150060589` | `524,315` | [`0x99fc...a28a`](https://testnet.bscscan.com/tx/0x99fc2ccfbc99d960136bae8caf949348e7e747280b3caa8cf127c3f186c3a28a) | [`exact_match`](https://repo.sourcify.dev/97/0x87d4A1669336882e3355b83f953Ad3B8b944c908) |
| **`cWBNBMock`** | [`0xa27e390CC82793911D805D4cB3E0c50F2117C77A`](https://testnet.bscscan.com/address/0xa27e390CC82793911D805D4cB3E0c50F2117C77A) | `150060590` | `2,628,456` | [`0x7497...f15d`](https://testnet.bscscan.com/tx/0x7497762a7cec4de21c64b9cedc668e243ded39b64b72d27d2951064ffed4f15d) | [`exact_match`](https://repo.sourcify.dev/97/0xa27e390CC82793911D805D4cB3E0c50F2117C77A) |
| **`PriceOracleRouter`** | [`0xf5774466050417568605389711f808E1ff766d7D`](https://testnet.bscscan.com/address/0xf5774466050417568605389711f808E1ff766d7D) | `150060590` | `632,647` | [`0x2254...edac`](https://testnet.bscscan.com/tx/0x225417a94c1cbeb83998f8833f3286d964947e175c62a4e9f757cdded8b7edac) | [`exact_match`](https://repo.sourcify.dev/97/0xf5774466050417568605389711f808E1ff766d7D) |
| **`CreditVault`** | [`0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb`](https://testnet.bscscan.com/address/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) | `150060591` | `4,282,726` | [`0x998b...a813`](https://testnet.bscscan.com/tx/0x998b01a92d7ada559106836e204568c230b3696991aab4c84f967d199bc8a813) | [`exact_match`](https://repo.sourcify.dev/97/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb) |

*(Canonical Chain 97 dependencies used live: `cUSDCMock` `0xbD875FBC6048461f703691793049Da082CeF9e78`, `USDCMock` `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, Chainlink BNB/USD `0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`, Zama `ACL` `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`. `goldsky/pipeline.yaml` has been updated to stream both `cUSDCMock` and deployed `cWBNBMock`.)*

---

## 2. Multi-Party Seeded Roles (Public Addresses Only)

| Role | Public Address | On-Chain Actions Completed |
|------|----------------|----------------------------|
| **Curator (Deployer)** | `0xE4220c4b71877bb94EB173f467ef5c5557017085` | Configured default sandbox profile (`$50k / 75% / 85%`), bespoke profiles for `Borrower1` & `Borrower2`, ran `$220` stress shock + KMS breach check + `clearPriceShock()` |
| **Institutional LP** | `0xC38aD0F0f0BCA393cbab6354b405CD922F099f96` | Minted & wrapped `50,000 cUSDCMock`, deposited `25,000 cUSDCMock`, issued **Passport #1** (`>= $10,000` LP position) |
| **Borrower1** | `0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921` | Supplied `10 cWBNBMock`, borrowed `$2,500 cUSDCMock`, issued **Passport #2** (`>= 1.50x` solvency), survived healthy liquidation probe, partially liquidated post-shock |
| **Borrower2** | `0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206` | Supplied `10 cWBNBMock`, borrowed `$1,500` (approved), attempted `+$1,000` over hidden `$2,000` ceiling (silent `0`, remained healthy) |
| **Keeper (Hunter)** | `0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB` | Minted & wrapped `10,000 cUSDCMock`, ran healthy probe (silent `0`), executed post-shock real liquidation (`-$1,000 cUSDC` -> `+4.772727 cWBNB`) |
| **Verifier** | `0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09` | Decrypted 1-bit Passports #1 & #2 (`true`), denied on all underlying balances (`NotEntitledError`) |

---

## 3. Guardrail #2 — Live Chain 97 `liquidate` Comparison (Healthy Silent Zero vs. Post-Shock Real Liquidation)

Both liquidation calls succeeded cleanly on Chain 97 with **zero reverts** (`status = success`):

| Metric | Liquidation #1 — Healthy Probe (Silent Zero) | Liquidation #2 — Post-Shock Real Liquidation |
|--------|----------------------------------------------|----------------------------------------------|
| **Tx Hash** | [`0x09b79fb3...8b0b6`](https://testnet.bscscan.com/tx/0x09b79fb34a294059fdd0e542fb0062011a4c9286073df9ee3fd18dcaf7c8b0b6) | [`0x68fc4541...d534`](https://testnet.bscscan.com/tx/0x68fc454188e2ad147bf85af52034da7a3955a20b275ee2051758e59e8f0fd534) |
| **Block Number** | `150062136` | `150062282` |
| **On-Chain Status** | `success` (**no revert leak**) | `success` |
| **Exact Gas Used** | **`1,799,915`** | **`1,737,121`** |
| **Active Oracle Price** | `$455.38` (Live Chainlink) | `$220.00` (Stress Shock) |
| **KMS `liquidationTriggered`** | **`false`** (Curator/Borrower1 only) | **`true`** (Curator/Borrower1 only) |
| **Keeper `cUSDCMock` Change** | **`0.000000`** (`10,000.000000` unchanged) | **`-1,000.000000`** (`9,000.000000` remaining) |
| **Keeper `cWBNBMock` Seized** | **`0.000000`** | **`+4.772727 cWBNBMock`** (`4,772,727` micro-WBNB, exact 5% bonus) |

*(Note: EVM gas differs by ~3.5% due to first-time warm-up of uninitialized storage slots vs. initialized slots, consistent with our explicit non-timing-indistinguishability disclosure in `GEMINI.md`.)*

---

## 4. Guardrail #3 — Live Oracle Restoration (`clearPriceShock`)

| Oracle Checkpoint | `priceCents` | USD / BNB | `isShocked` | Verification Tx / Timestamp |
|-------------------|--------------|-----------|-------------|-----------------------------|
| **Initial Live Chainlink** | `45538` | `$455.38` | `false` | `updatedAt = 1797988044` |
| **Stress Shock Applied** | `22000` | `$220.00` | `true` | [`0x6fcff002...91f2`](https://testnet.bscscan.com/tx/0x6fcff002f64af3dd2ea3651e7cf000047e2df5e096d2c254cea11ff0347191f2) (block `150062194`, gas `47,218`) |
| **Restored (`clearPriceShock`)** | **`45538`** | **`$455.38`** | **`false`** | [`0x96835b67...39d9`](https://testnet.bscscan.com/tx/0x96835b676cf9de32387729de5427745a85fb6462d2ecc78d049377c01da339d9) (block `150062294`, gas `24,686`) |

`PriceOracleRouter` (`0xf5774466050417568605389711f808E1ff766d7D`) is confirmed back on **live Chainlink BNB/USD pricing** for judges.

---

## 5. Key Lifecycle Receipts & Real KMS Decryption Proofs (38 Seeded Txs Total)

### Key Protocol Transactions
- **Default Sandbox Profile (`$50k / 75% / 85%`):** [`0x7c588be5...15d4`](https://testnet.bscscan.com/tx/0x7c588be5dbcafcfb030cdcb33577325ef7426c778f977a348962aaeb868a15d4) (block `150061662`, gas `703,352`)
- **LP Deposit (`25,000 cUSDCMock`):** [`0x0f697c82...9d1b`](https://testnet.bscscan.com/tx/0x0f697c820e76f97e1438256ee93dd1cd5eccea626116089303c5aa19da1c9d1b) (block `150061779`, gas `861,795`)
- **Passport #1 (`LP >= $10,000`):** [`0xcb02e7ff...9f6f`](https://testnet.bscscan.com/tx/0xcb02e7ff49c3ebabdae424912902a092e1284e2d8b118848d88811382a7e9f6f) (block `150061784`, gas `286,359`)
- **Borrower1 Collateral (`10 cWBNBMock`):** [`0x2209e48e...99e5`](https://testnet.bscscan.com/tx/0x2209e48e7dd2f3f4f1fb790b289c85b3011e3367cd71ec47a5487823780499e5) (block `150061856`, gas `823,344`)
- **Borrower1 Borrow (`$2,500 cUSDCMock`):** [`0xea3cc0d3...03c5`](https://testnet.bscscan.com/tx/0xea3cc0d3cf35bef34c49759070e7b925895d12836cabb910e5c9db731d0e03c5) (block `150061885`, gas `1,282,758`)
- **Passport #2 (`Borrower1 >= 1.50x` solvency):** [`0xaea0cb56...645e`](https://testnet.bscscan.com/tx/0xaea0cb56fb6e57e9bafae111b21773291db65b90f585922389b295f6d07e645e) (block `150061896`, gas `373,470`)
- **Borrower2 Borrow #2 (`$1,500` approved):** [`0xefa8e0a7...dec0`](https://testnet.bscscan.com/tx/0xefa8e0a7964b557a518ca5115cbeec03b09f17f566b58f49ccde1d3909badec0) (block `150062008`, gas `1,290,050`)
- **Borrower2 Borrow #3 (`+$1,000` over hidden `$2k` ceiling -> silent `0`):** [`0xd3577385...8547`](https://testnet.bscscan.com/tx/0xd35773854364adb6020d8a7ebdf40e61dd3d93f81db3d658463cb53eb1cf8547) (block `150062042`, gas `1,232,726`)
- **On-Chain KMS Threshold Breach Check (`requestBreachCheck` -> `verifyBreachCheck` / `FHE.checkSignatures`):**
  - Request: [`0xebd811c9...bb52`](https://testnet.bscscan.com/tx/0xebd811c9fbcd8bc9b91266399ad057438fc266c6b9ebdbc571aef1bc5e4bbb52) (block `150062199`, gas `299,240`)
  - Verify (`isUnderwater = true`): [`0x56f74484...503a`](https://testnet.bscscan.com/tx/0x56f74484c26c2922ea1a45d153d18e7a0239d7f6164da7352f143c01cdea503a) (block `150062247`, gas `389,969`)

### Live Authorized KMS User Decryption Matrix (Exact Accounting Conservation)
| Actor | Decrypted Clear Values (Live via `https://relayer.testnet.zama.org`) |
|-------|----------------------------------------------------------------------|
| **Curator** | `poolLiquidity = 22,000.000000 cUSDC`, `totalLpDeposits = 25,000.000000 cUSDC`, `totalDebt = 3,000.000000 cUSDC`, `totalCollateral = 15.227273 cWBNB`, `liq1 = false`, `liq2 = true` |
| **LP** | `vaultLpBalance = 25,000.000000 cUSDC`, `wallet cUSDC = 25,000.000000 cUSDC` |
| **Borrower1** | `postLiqCollateral = 5.227273 cWBNB`, `postLiqDebt = 1,500.000000 cUSDC`, `borrow1Approved = true`, `wallet cUSDC = 2,500.000000 cUSDC` |
| **Borrower2** | `collateral = 10.000000 cWBNB`, `debt = 1,500.000000 cUSDC`, `borrow2Approved = true`, `borrow3OverCeilingApproved = false`, `wallet cUSDC = 1,500.000000 cUSDC` |
| **Keeper** | Pre-shock: `10,000.000000 cUSDC / 0 cWBNB` -> Post-shock: `9,000.000000 cUSDC / 4.772727 cWBNB` |
| **Verifier** | **Passport #1 (`LP >= $10k`) = `true`**, **Passport #2 (`Borrower1 >= 1.50x`) = `true`** |

*(Exact vault conservation check: `poolLiquidity ($22,000) + totalDebt ($3,000) == totalLpDeposits ($25,000)`; `Borrower1 (5.227273) + Borrower2 (10.000000) == totalCollateral (15.227273)`.)*

### Negative / Adversarial `ACL Denied` Isolation Proofs (6 / 6 Blocked)
| Probe | Unauthorized Actor | On-Chain `ACL.persistAllowed` | Live Zama KMS / SDK Result |
|-------|--------------------|-------------------------------|----------------------------|
| Decrypt own `maxCreditLine` (oblivious underwriting) | `Borrower1` | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral (anti-hunting opacity) | `Keeper` | `false` | `NotEntitledError` |
| Decrypt `Borrower1` debt (anti-hunting opacity) | `Keeper` | `false` | `NotEntitledError` |
| Decrypt `liquidationTriggered[1]` healthy probe outcome | `Keeper` | `false` | `NotEntitledError` |
| Decrypt `Borrower1` collateral despite holding Passport #2 | `Verifier` | `false` | `NotEntitledError` |
| Decrypt `LP` vault balance despite holding Passport #1 | `Verifier` | `false` | `NotEntitledError` |

---

**Deployer Remaining Balance:** `0.044083983 tBNB`  
**Phase 2 Status:** COMPLETE & LIVE-VERIFIED — Ready for user review before Phase 3 frontend build.
