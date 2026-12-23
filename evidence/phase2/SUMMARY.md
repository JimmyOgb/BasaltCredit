# BasaltCredit v2 — Phase 4.5 Live BSC Testnet Deployment & KMS Verification Summary

- **Release:** BasaltCredit **v2** (all 6 P0 audit findings remediated & regression-tested: `19/19` Foundry tests passing, `fhevm-lint` `0` errors)
- **Network:** BNB Smart Chain Testnet (`Chain ID: 97`)
- **RPC:** `https://data-seed-prebsc-1-s1.bnbchain.org:8545`
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org` (`@zama-fhe/sdk@3.10.0` `bscTestnet` preset)
- **Full Machine-Readable Receipt:** [`evidence/phase2/DEPLOYMENTS.json`](DEPLOYMENTS.json)
- **Secret Hygiene:** Deployer key stays in gitignored `.env`; the 5 seeded demo wallet keys (`LP`, `Borrower1`, `Borrower2`, `Keeper`, `Verifier`) are isolated strictly in gitignored `.env.seeded`. **Zero private keys appear in `evidence/phase2/` or any tracked file.**

---

## 1. Deployed & Sourcify-Verified v2 Contracts (Chain ID 97)

All 4 v2 contracts deployed via `forge script script/DeployBasaltCredit.s.sol --legacy --with-gas-price 1000000000 --broadcast` (`8,390,103` total deploy gas) and verified on Sourcify v2 (`creationMatch: exact_match`, `runtimeMatch: exact_match`).

| Contract | Live Chain 97 Address (v2) | Block | Gas Used | Deploy Tx | Sourcify v2 |
|----------|----------------------------|-------|----------|-----------|-------------|
| **`WBNBMock`** | [`0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20`](https://testnet.bscscan.com/address/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) | `150077423` | `524,315` | [`0x02f2...fa5d`](https://testnet.bscscan.com/tx/0x02f2089b5628d60e2dfaf16c3b3efd179065ae6a265146ef37a726e010e1fa5d) | [`exact_match`](https://repo.sourcify.dev/97/0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20) |
| **`cWBNBMock`** | [`0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73`](https://testnet.bscscan.com/address/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) | `150077423` | `2,628,456` | [`0xe8f9...e559`](https://testnet.bscscan.com/tx/0xe8f97316efa3d81d3dbb05304da9b9eca94218cf108d3260f4ab2b8a8d63e559) | [`exact_match`](https://repo.sourcify.dev/97/0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73) |
| **`PriceOracleRouter`** | [`0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3`](https://testnet.bscscan.com/address/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) | `150077423` | `597,070` | [`0x66ec...3ce0`](https://testnet.bscscan.com/tx/0x66ec8b6fccc4fd7c74349568322f4049ab923976f666549c9f6d0a96ac193ce0) | [`exact_match`](https://repo.sourcify.dev/97/0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3) |
| **`CreditVault`** | [`0x14FCc69FD5d591D198311197221a1B2BeF3593FE`](https://testnet.bscscan.com/address/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) | `150077425` | `4,640,262` | [`0xbc20...7c77`](https://testnet.bscscan.com/tx/0xbc20c49b52b0fbb72af1adee2e038042dbb0913fabe6c9a7f0d43689c0707c77) | [`exact_match`](https://repo.sourcify.dev/97/0x14FCc69FD5d591D198311197221a1B2BeF3593FE) |

*(Canonical Chain 97 dependencies: `cUSDCMock` `0xbD875FBC6048461f703691793049Da082CeF9e78`, `USDCMock` `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, Chainlink BNB/USD `0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526`, Zama `ACL` `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`. `goldsky/pipeline.yaml` is pinned to `start_at: 150077423` covering both `cUSDCMock` and v2 `cWBNBMock`.)*

---

## 2. Live Chain 97 `liquidate` Comparison (Healthy Silent Zero vs. Post-Shock Real Liquidation)

Both liquidation calls succeeded cleanly on Chain 97 with **zero reverts** (`status = success`):

| Metric | Liquidation #1 — Healthy Probe (Silent Zero) | Liquidation #2 — Post-Shock Real Liquidation |
|--------|----------------------------------------------|----------------------------------------------|
| **Tx Hash** | [`0x62c4cfd1...08fdf`](https://testnet.bscscan.com/tx/0x62c4cfd1463ccefeadd1a6af0e1520a3c8a5e01fa2f776d72fe4d383b3b08fdf) | [`0xcba6b98c...3843`](https://testnet.bscscan.com/tx/0xcba6b98c29ca28e71fa4bb0f99919945ef24977fb35a561c7f234ff1dfc23843) |
| **Block Number** | `150079017` | `150079174` |
| **On-Chain Status** | `success` (**no revert**) | `success` |
| **Exact Gas Used** | **`2,195,631`** | **`2,117,552`** |
| **Active Oracle Price** | `$450.88` (Live Chainlink) | `$220.00` (Stress Shock) |
| **KMS `liquidationTriggered`** | **`false`** (Curator/Borrower1 only) | **`true`** (Curator/Borrower1 only) |
| **Keeper `cUSDCMock` Delta** | **`0.000000`** (`14,000.000000` unchanged) | **`-1,000.000000`** (`13,000.000000` remaining) |
| **Keeper `cWBNBMock` Seized** | **`0.000000`** | **`+4.772727 cWBNBMock`** (`4,772,727` micro-WBNB, exact 5% bonus) |

---

## 3. Live Oracle Restoration (`clearPriceShock`)

| Oracle Checkpoint | `priceCents` | USD / BNB | `isShocked` | Verification Tx / Timestamp |
|-------------------|--------------|-----------|-------------|-----------------------------|
| **Initial Live Chainlink** | `45088` | `$450.88` | `false` | `updatedAt = 1797994014` |
| **Stress Shock Applied** | `22000` | `$220.00` | `true` | [`0x94f0e6af...0fc6`](https://testnet.bscscan.com/tx/0x94f0e6af12238448d97f6308c869dd6cf5bd143d10eeeaee7e630ad91a870fc6) (block `150079088`, gas `45,180`) |
| **Restored (`clearPriceShock`)** | **`44937`** | **`$449.37`** | **`false`** | [`0x9ac396ae...5052`](https://testnet.bscscan.com/tx/0x9ac396aef0c433709a890fc452053dcec045888f2ccebe11a743d47aa3985052) (block `150079178`, gas `22,609`) |

---

## 4. Key V2 Lifecycle Receipts & Real KMS Decryption Proofs (36 Seeded Txs Total)

- **Default Sandbox Profile (`$50k / 75% / 85%`):** [`0x03fe0415...79b3`](https://testnet.bscscan.com/tx/0x03fe0415be4f10cb05a17b722e2fb1e50d9d5035c383f86f8b747c23ca1379b3) (block `150078486`, gas `700,732`)
- **LP Deposit (`25,000 cUSDCMock`):** [`0x3985e6ed...b31c`](https://testnet.bscscan.com/tx/0x3985e6ed3d2fa63b4594c75867c2d901da027d2ee26af9fc8d6fbfb5369fb31c) (block `150078621`, gas `916,310`)
- **Passport #1 (`LP >= $10,000` -> `true`, block `150078626`):** [`0x0b732f38...040c`](https://testnet.bscscan.com/tx/0x0b732f381eafc86e4bd6c00c033e81819c78758d9e89c18ddea7d39416db040c)
- **Passport #2 (`Borrower1 >= 1.50x` -> `true`, block `150078734`):** [`0x32d40285...7650`](https://testnet.bscscan.com/tx/0x32d4028516ea6f93b855681c0a6131ed2050df13fedbbc2a11fa1a6921847650)
- **Passport #3 (Empty Wallet Nonzero Collateral Guard -> `false`, block `150078744`):** [`0x10b236e3...e010`](https://testnet.bscscan.com/tx/0x10b236e3f3b0045fdff112056285a9b4bef174e597a9f43ee93c98f0db78e010)
- **Borrower2 Over-Ceiling Silent Zero (`+$1,000` over hidden `$2k` cap):** [`0xcb56b63e...7b5`](https://testnet.bscscan.com/tx/0xcb56b63e09c29e7dc8bfee69460f91355704b89acac75486534e24f125f6d7b5) (block `150078888`, gas `1,340,756`, `borrowApproved[3] = false`)
- **Borrower2 Principal/Interest Repayment (`$200` repaid):** [`0x683b5903...088a`](https://testnet.bscscan.com/tx/0x683b590324a41b0b0b053d7c34e5b37027b94d04f04d272d80951403722a088a) (block `150078922`, gas `1,254,945`, debt reduced to exact `$1,300`)
- **On-Chain KMS Threshold Proof (`requestBreachCheck` -> `verifyBreachCheck` / `FHE.checkSignatures`):** [`0x993df698...042a`](https://testnet.bscscan.com/tx/0x993df698b8164dd9e969ce8f57612c55ad2d63cf388d5be4606cad64553d042a) (block `150079140`, gas `389,993`, `isUnderwater = true`)
- **Exact Vault Conservation (KMS Verified):** `poolLiquidity ($22,200) + totalDebt ($2,800) == totalLpDeposits ($25,000)`; `realizedInterestPool = $0` (sub-hour run); `totalCollateral = 15.227273 cWBNB` (`5.227273` Borrower1 + `10.000000` Borrower2).
- **Negative `ACL Denied` Isolation:** **6 / 6** unauthorized probes confirmed `ACL.persistAllowed = false` and live KMS `NotEntitledError`.

**Deployer Remaining Balance:** `0.11928057 tBNB`
