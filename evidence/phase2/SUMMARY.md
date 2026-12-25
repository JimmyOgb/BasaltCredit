# BasaltCredit v3 — Live BSC Testnet Deployment & KMS Verification Summary

- **Release:** BasaltCredit **v3** (AI-assisted / internal security review remediation closing the late-depositor `withdrawLP` reserve-drain vector; `23/23` Foundry unit/adversarial/fuzz tests passing, `fhevm-lint` `0` errors)
- **Network:** BNB Smart Chain Testnet (`Chain ID: 97`)
- **RPC:** `https://data-seed-prebsc-1-s1.bnbchain.org:8545`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org` (`@zama-fhe/sdk@3.10.0` `bscTestnet` preset)
- **Full Machine-Readable Receipt:** [`evidence/phase2/DEPLOYMENTS.json`](DEPLOYMENTS.json) *(prior v2 receipt snapshot archived locally under gitignored `.refs/archive/v2/`)*
- **Secret Hygiene:** Deployer key stays in gitignored `.env`; the 5 seeded demo wallet keys (`LP`, `Borrower1`, `Borrower2`, `Keeper`, `Verifier`) are isolated strictly in gitignored `.env.seeded`. **Zero private keys appear in `evidence/phase2/` or any tracked file.**

---

## 1. Deployed & Sourcify-Verified v3 Contracts (Chain ID 97)

Because `WBNBMock`, `cWBNBMock`, and `PriceOracleRouter` hold no immutable references to `CreditVault`, only **`CreditVault` (v3)** was redeployed and verified on **Sourcify v2 (`creationMatch: exact_match`, `runtimeMatch: exact_match`, Match ID `63155392`)**, wired directly to the existing verified supporting contracts:

| Contract | Live Chain 97 Address | Block | Gas Used | Deploy Tx | Sourcify v2 |
|----------|-----------------------|-------|----------|-----------|-------------|
| **`CreditVault` (v3)** | [`0x7F465d6C46aA880eDDF08FB8F19fC3598674E321`](https://testnet.bscscan.com/address/0x7F465d6C46aA880eDDF08FB8F19fC3598674E321) | `150135576` | `4,598,744` | [`0x9931...77cb`](https://testnet.bscscan.com/tx/0x9931b6d6635004610a8b31008ffdeb286ef6c65fcd37fe7a0062e511cf5177cb) | [`exact_match`](https://repo.sourcify.dev/97/0x7F465d6C46aA880eDDF08FB8F19fC3598674E321) |
| **`PriceOracleRouter`** | [`0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3`](https://testnet.bscscan.com/address/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) | `150077423` | `597,070` | [`0x66ec...3ce0`](https://testnet.bscscan.com/tx/0x66ec8b6fccc4fd7c74349568322f4049ab923976f666549c9f6d0a96ac193ce0) | [`exact_match`](https://repo.sourcify.dev/97/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) |
| **`cWBNBMock`** | [`0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73`](https://testnet.bscscan.com/address/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) | `150077423` | `2,628,456` | [`0xe8f9...e559`](https://testnet.bscscan.com/tx/0xe8f97316efa3d81d3dbb05304da9b9eca94218cf108d3260f4ab2b8a8d63e559) | [`exact_match`](https://repo.sourcify.dev/97/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) |
| **`WBNBMock`** | [`0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20`](https://testnet.bscscan.com/address/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) | `150077423` | `524,315` | [`0x02f2...fa5d`](https://testnet.bscscan.com/tx/0x02f2089b5628d60e2dfaf16c3b3efd179065ae6a265146ef37a726e010e1fa5d) | [`exact_match`](https://repo.sourcify.dev/97/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) |

*(Canonical Chain 97 dependencies: `cUSDCMock` `0xbD875FBC6048461f703691793049Da082CeF9e78`, `USDCMock` `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, Chainlink BNB/USD `0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`, Zama `ACL` `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`. `goldsky/pipeline.yaml` is pinned to `start_at: 150135576` covering both `cUSDCMock` and `cWBNBMock` joined against `CreditVault` v3 events.)*

---

## 2. Live Chain 97 `liquidate` Comparison (Healthy Silent Zero vs. Post-Shock Real Liquidation)

Both liquidation calls succeeded cleanly on Chain 97 with **zero reverts** (`status = success`):

| Metric | Liquidation #1 — Healthy Probe (Silent Zero) | Liquidation #2 — Post-Shock Real Liquidation |
|--------|----------------------------------------------|----------------------------------------------|
| **Tx Hash** | [`0x18bda925...8ab3`](https://testnet.bscscan.com/tx/0x18bda925ad89e587a12182822f1094e524087d0b5839886eb84ef206501e8ab3) | [`0x4528f20f...22e1`](https://testnet.bscscan.com/tx/0x4528f20fa93cdf1c9f45e296813571cef76bdf541252e179490a66cc514822e1) |
| **Block Number** | `150136798` | `150136927` |
| **On-Chain Status** | `success` (**no revert**) | `success` |
| **Exact Gas Used** | **`2,171,416`** | **`2,117,516`** |
| **Active Oracle Price** | `$450.74` (Live Chainlink) | `$220.00` (Stress Shock) |
| **KMS `liquidationTriggered`** | **`false`** (Curator/Borrower1 only) | **`true`** (Curator/Borrower1 only) |
| **Keeper `cUSDCMock` Delta** | **`0.000000`** (`18,000.000000` unchanged) | **`-1,000.000000`** (`17,000.000000` remaining) |
| **Keeper `cWBNBMock` Delta** | **`0.000000`** (`4.772727` baseline unchanged) | **`+4.772727 cWBNBMock`** (`4,772,727` micro-WBNB, exact 5% bonus) |

---

## 3. Live Oracle Restoration (`clearPriceShock`)

| Oracle Checkpoint | `priceCents` | USD / BNB | `isShocked` | Verification Tx / Timestamp |
|-------------------|--------------|-----------|-------------|-----------------------------|
| **Initial Live Chainlink** | `45074` | `$450.74` | `false` | `updatedAt = 1798018465` |
| **Stress Shock Applied** | `22000` | `$220.00` | `true` | [`0xb6d887eb...124a`](https://testnet.bscscan.com/tx/0xb6d887ebc09708cf40ea7d0e348097822e7635bdab27f76f1e0e470d84de124a) (block `150136849`, gas `45,180`) |
| **Restored (`clearPriceShock`)** | **`45033`** | **`$450.33`** | **`false`** | [`0x2a3426b6...3d01`](https://testnet.bscscan.com/tx/0x2a3426b68674f0ff29cd657b8cfae94a68fcea974a7364fab9178e06e1573d01) (block `150136932`, gas `22,609`) |

---

## 4. Key V3 Lifecycle Receipts & Real KMS Decryption Proofs (41 Seeded Txs Total)

- **Default Sandbox Profile (`$50k / 75% / 85%`):** [`0x8894b3cb...4da7`](https://testnet.bscscan.com/tx/0x8894b3cb99ea436443b583d1a30c09233a58e693c92e4541dfaa07ba5eb24da7) (block `150136262`, gas `700,804`)
- **LP Deposit (`25,000 cUSDCMock`):** [`0x9ddbecd7...5855`](https://testnet.bscscan.com/tx/0x9ddbecd78e35987ccd73e6ecc5a760c7da6163e8afd39cb5e4354771c8825855) (block `150136402`, gas `916,274`)
- **Passport #1 (`LP >= $10,000` -> `true`, block `150136406`):** [`0x8422e4cf...9927`](https://testnet.bscscan.com/tx/0x8422e4cf64daad8b493d64e35e08490ddb58e5a5643d92201b9d28ef52499927)
- **Passport #2 (`Borrower1 >= 1.50x` -> `true`, block `150136509`):** [`0x584fc2ba...71fc`](https://testnet.bscscan.com/tx/0x584fc2ba86fa8af9bf425ed0bf418c6df3b1e2a411013fe665f4933c9c2371fc)
- **Passport #3 (Empty Wallet Nonzero Collateral Guard -> `false`, block `150136512`):** [`0xc9948139...241e`](https://testnet.bscscan.com/tx/0xc9948139b18600f3762b222ef82348e3cbb9cf6eeb89ba7e0fb0b7625311241e)
- **Borrower2 Over-Ceiling Silent Zero (`+$1,000` over hidden `$2k` cap):** [`0x9f889fed...8653`](https://testnet.bscscan.com/tx/0x9f889fedabcac4028bbf6f4dc2c741afb3a36ca5d4a3607b02978ddbae238653) (block `150136653`, gas `1,340,816`, `borrowApproved[3] = false`)
- **Borrower2 Principal/Interest Repayment (`$200` repaid):** [`0x7da27554...5aaf`](https://testnet.bscscan.com/tx/0x7da27554da0660088f1af3369b11a2d7168b1d538eaba9e7ea3b50f29bb45aaf) (block `150136688`, gas `1,254,957`, debt reduced to exact `$1,300`)
- **On-Chain KMS Threshold Proof (`requestBreachCheck` -> `verifyBreachCheck` / `FHE.checkSignatures`):** [`0xc1999e37...8c53`](https://testnet.bscscan.com/tx/0xc1999e3759f2f8d14a003ed2374ca7f17edc9348b28b9c62e1e7c8b351ae8c53) (block `150136899`, gas `389,981`, `isUnderwater = true`)
- **Exact Vault Conservation (KMS Verified):** `poolLiquidity ($22,200) + totalDebt ($2,800) == totalLpDeposits ($25,000)`; `realizedInterestPool = $0` (sub-hour run); `totalCollateral = 15.227273 cWBNB` (`5.227273` Borrower1 + `10.000000` Borrower2).
- **Negative `ACL Denied` Isolation:** **6 / 6** unauthorized probes confirmed `ACL.persistAllowed = false` and live KMS `NotEntitledError`.

**Deployer Remaining Balance:** `0.09292692 tBNB`
