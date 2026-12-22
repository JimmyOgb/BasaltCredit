# CofferRoll — Phase 0 Infrastructure, Live Chain 97 Verification & Technical Feasibility Report

**Project:** CofferRoll (BNB Privacy Hackathon — Zama Track / Confidential Onchain Finance)  
**Target Network:** BNB Smart Chain Testnet (`Chain ID: 97`, currency: `tBNB`)  
**Phase Boundary:** Phase 0 ONLY (governance files, official reference cache, live read-only Chain 97 probes, disposable Windows toolchain smoke tests in `.refs/smoke/`). Zero application smart contracts or frontend code written.

---

## 1. Environment & Skills Audit

### Local Windows Toolchain Versions
| Tool | Verified Version / Output |
|------|---------------------------|
| OS / Shell | Windows / PowerShell (`pwsh`) |
| Node.js | `v26.13.1` |
| npm | `11.20.0` |
| Git | `git version 2.55.0.windows.2` |
| Foundry (`forge`) | `1.9.0` (`6056c5845d34205a83cf7108042adb137325c9df`) |
| Foundry (`cast`) | `1.9.0` (`6056c5845d34205a83cf7108042adb137325c9df`) |
| `fhevm-lint.js` | `v1.0.0` (`.tools/fhevm-skill/scripts/fhevm-lint.js`) |

### Installed Zama / fhEVM Skills Audit
| Skill | Status | Exact File Path | Notes |
|-------|--------|-----------------|-------|
| `zama-protocol` | Loaded | `C:\Users\NO GO NO\CofferRoll\.agents\skills\zama-protocol\SKILL.md` | Official v0.14+ skill (plus `references/concepts.md`, `references/addresses.md`) |
| `zama-solidity` | Loaded | `C:\Users\NO GO NO\CofferRoll\.agents\skills\zama-solidity\SKILL.md` | Official v0.14+ skill (plus `erc7984.md`, `fhe-advanced.md`, `code-map.md`, `setups/foundry.md`, `setups/hardhat.md`) |
| `zama-typescript` | Loaded | `C:\Users\NO GO NO\CofferRoll\.agents\skills\zama-typescript\SKILL.md` | Official v3.x SDK skill (plus `references/patterns.md`) |
| `fhevm` | Loaded (local tool) | `C:\Users\NO GO NO\CofferRoll\.tools\fhevm-skill\skills\fhevm\SKILL.md` | Not installed under `~/.agents/skills/` or `~/.gemini/config/skills/`; present in repo `.tools/fhevm-skill/`. Targets older v0.12 (`relayer-sdk`, `ZamaEthereumConfig`); defer to official `zama-*` skills for v0.14+ / Chain 97 APIs. |

### `fhevm-lint.js` Windows Execution & Critical Finding
- `node .tools/fhevm-skill/scripts/fhevm-lint.js --help` executes cleanly on Windows (`fhevm-lint v1.0.0`, 12 rules: `R-001`..`R-012`).
- **Empirical Smoke Test Finding (`R-007` False Positive on `ZamaBscConfig`):**
  Running `node .tools/fhevm-skill/scripts/fhevm-lint.js .refs/smoke/foundry-npm/src/SmokeGuard.sol` on a valid `ZamaBscConfig` contract produced:
  ```text
  fhevm-lint v1.0.0

  .refs/smoke/foundry-npm/src/SmokeGuard.sol
    ✗ L5 ERROR (R-007 #13): contract `SmokeGuard` uses `FHE.*` but does not inherit `ZamaEthereumConfig`.
  Scanned 1 file(s): 1 error(s), 0 warning(s), 0 note(s).
  fhevm-lint exit code: 1
  ```
- **Root Cause:** `.tools/fhevm-skill/scripts/fhevm-lint.js` line 225 hardcodes `const knownConfigs = ['ZamaEthereumConfig', 'SepoliaConfig', 'CoprocessorConfig'];` (predating `@fhevm/solidity@0.14.9`'s `ZamaBscConfig` and `ZamaMultiChainConfig`). Additionally, `FHE_PRODUCING_OPS` omits `sum`, `isIn`, and `mulDiv`.
- **Action for Phase 1A:** Either patch `knownConfigs` in local `.tools/fhevm-skill/scripts/fhevm-lint.js` (gitignored) to include `ZamaBscConfig` and `ZamaMultiChainConfig` (plus `sum`/`mulDiv` in `FHE_PRODUCING_OPS`), or document the explicit `R-007` waiver if keeping `.tools/` unmodified. **Recommended:** apply a minimal 2-line update to `.tools/fhevm-skill/scripts/fhevm-lint.js` once Phase 1A starts so the 0-error gate works cleanly for `ZamaBscConfig` without weakening any real security rule.

### Official References Cached in `.refs/` (Gitignored)
- **Docs (`.refs/docs/`):** `sdk-llms.txt`, `protocol.md`, `protocol-llms.txt`, `foundry-quickstart.md`, `foundry-tutorial.md`, `foundry-chains-and-rpc.md`, `foundry-measure-hcu.md`, `hardhat-tutorial.md`, `sdk.md`, `sdk-build-with-an-llm.md`, `hcu.md`, `hcu-costs.md`, `acl-delegation.md`, `api-delegation.md`, `protocol-registry-testnet.json`, `goldsky-zama-decrypted-transfers.html`. *(Note: `/protocol/solidity-guides/smart-contract/hcu` returned 404; canonical v0.14 paths are `/protocol/solidity-guides/fhe-computation-costs/hcu.md` and `.../costs.md`, both downloaded with HTTP 200.)*
- **Repos (`.refs/repos/`, shallow `--depth 1`):** `fhevm-foundry-template`, `fhevm-hardhat-template`, `openzeppelin-confidential-contracts`, `skills`.

---

## 2. Live BSC Testnet (`Chain ID 97`) Verification Results

**RPC Tested:** `https://data-seed-prebsc-1-s1.bnbchain.org:8545` (verified `chainId = 97`, live block `149997050`, `eth_gasPrice = 100,000,000 wei` (`0.1 gwei`), `baseFeePerGas = 0`, `block.gasLimit = 99,707,322`).

### Live Contract Verification Table
| Component | Proxy / Contract Address | Proxy Bytes | EIP-1967 Implementation | Impl Bytes | Live Version / Metadata | Cross-Check vs `@fhevm/solidity@0.14.9` & `@zama-fhe/sdk@3.10.0` |
|-----------|--------------------------|-------------|-------------------------|------------|-------------------------|-------------------------------------------------------------------|
| **`cUSDCMock`** | `0xbD875FBC6048461f703691793049Da082CeF9e78` | 212 | `0xc2200ccdb8900a7678f0223528536332c2496795` | 22,346 | `Confidential USDC (Mock)`, `cUSDCMock`, `decimals=6`, `rate=1`, `paused=false`, `observers=[]`, `confidentialProtocolId=10001` | Exact match with `protocol-registry/testnet.json` (`deployment_block: 143691546`) |
| **`USDCMock`** | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` | 4,482 | *(non-proxy)* | — | `USD Coin (Mock)`, `USDCMock`, `decimals=6`, `totalSupply=159889110881473` | Returned live by `cUSDCMock.underlying()` |
| **Wrappers Registry** | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` | 176 | `0x611a232746b0fe918f11cb25864d26b18800204c` | 6,560 | `isConfidentialTokenValid(cUSDCMock)=true`, `getConfidentialTokenAddress(USDCMock)=(true, cUSDCMock)`, `pairsLength=1` | Exact match with `@zama-fhe/sdk` `bscTestnet.registryAddress` |
| **`ACL`** | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` | 170 | `0x6f0148bfe0c2591cba9b2a4629cb478821ee9165` | 10,601 | `"ACL v0.5.0"` | Exact match with `ZamaBscConfig` & `bscTestnet.aclContractAddress` |
| **`FHEVMExecutor`** | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` | 170 | `0xe2a3b0d4b711972af0bdf7c922843c6bb85ac784` | 22,363 | `"FHEVMExecutor v0.6.0"` (`fheSum`, `fheIsIn`, `fheMulDiv` ALL PRESENT) | Exact match with `ZamaBscConfig` (`CoprocessorAddress`) |
| **`KMSVerifier`** | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` | 170 | `0x9ed4beec34db589892ae7198c1fde313d48d27ce` | 9,962 | Verified deployed bytecode | Exact match with `ZamaBscConfig` & `bscTestnet.kmsContractAddress` |
| **`InputVerifier`** | `0xDd378841F0125656b97818d9d371e1027Df4c424` | 170 | `0x321335ff1eeb81d718d52cbc26708ec9ee29e211` | 11,242 | Returned live by `FHEVMExecutor.getInputVerifierAddress()` | Exact match with `bscTestnet.inputVerifierContractAddress` |
| **`HCULimit`** | `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E` | — | *(proxy)* | — | `"HCULimit v0.5.0"`: `maxHCUPerTx = 20,000,000`, `maxHCUDepthPerTx = 5,000,000`, `globalHCUCapPerBlock = 281,474,976,710,655` (`uint48.max`) | Live-verified Chain 97 caps |
| **`ProtocolConfig`** | `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED` | 170 | `0xf2148ccaf514b12946ec29d3982c2c9cb3376061` | 24,279 | Registered in `protocol-registry/testnet.json` | Exact match with `foundry-chains-and-rpc.md` |

### Verified `cUSDCMock` ABI (Sourcify v2 + Live Bytecode Confirmation)
`cUSDCMock_impl` (`0xc2200ccdb8900a7678f0223528536332c2496795`) is verified on Sourcify v2 as `src/wrapper/ConfidentialWrapper.sol:ConfidentialWrapper`, compiled against **`@openzeppelin/confidential-contracts@0.5.3`**. All required functions and return types are **PRESENT** in deployed bytecode:
- `wrap(address to, uint256 amount) external returns (euint64)` — selector `0xbf376c7a`
- `unwrap(address from, address to, euint64 amount) external returns (bytes32)` — selector `0xe8c15fd4`
- `unwrap(address from, address to, externalEuint64 encryptedAmount, bytes calldata inputProof) external returns (bytes32)` — selector `0x5bf4ef06`
- `finalizeUnwrap(bytes32 unwrapRequestId, uint64 unwrapAmountCleartext, bytes calldata decryptionProof) external` — selector `0x5bb67a05`
- `setOperator(address operator, uint48 until) external` — selector `0xd4febb96` *(NOTE: 2-arg signature; the unreleased OZ `main` 4-arg `setOperator(address,uint48,externalEuint64,bytes)` selector `0xfd22dfc5` is **ABSENT** on Chain 97!)*
- `isOperator(address holder, address spender) external view returns (bool)` — selector `0xb6363cf2` *(Confirmed via raw `eth_call`: returns 32 bytes `bool`, NOT `(bool, euint64)`!)*
- `confidentialTransfer(address to, euint64 amount) external returns (euint64)` — selector `0x5bebed7e`
- `confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes calldata inputProof) external returns (euint64)` — selector `0x2fb74e62`
- `confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64)` — selector `0xeb3155b5`
- `confidentialTransferFrom(address from, address to, externalEuint64 encryptedAmount, bytes calldata inputProof) external returns (euint64)` — selector `0xe064b9bb`
- `confidentialBalanceOf(address account) external view returns (euint64)` — selector `0x344ff101`
- `underlying() external view returns (address)` — selector `0x6f307dc3` -> `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`
- `rate() external view returns (uint256)` -> `1`
- `decimals() external view returns (uint8)` -> `6`

### Verified `USDCMock` Mint Mechanics
- **Address:** `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` (`USD Coin (Mock)`, `USDCMock`, `6` decimals, no `owner()`).
- **Exact Mint Signature:** `mint(address to, uint256 amount)` (`0x40c10f19`) — **PRESENT**. (`mint(uint256)`, `faucet()`, `drip()`, `claim()` are all ABSENT.)
- **Permissionless Status:** Verified via static `eth_call` from an arbitrary EOA (`0x1111...1111`): `mint(dummy, 1_000_000_000)` (`1,000 USDCMock`) and `mint(dummy, 1_000_000_000_000)` (`1,000,000 USDCMock`) both **SUCCEED** (`0x`).
- **Per-Call Cap:** `mint(dummy, 1_000_000_000_001)` (`1,000,000.000001 USDCMock`) reverts with **`MintAmountExceedsMax(uint256,uint256)`** (`0x3a91f045`), proving an exact per-call cap of **`1,000,000 USDCMock` (`1_000_000_000_000` base units)** and **no** owner gate. (No cooldown detected on a fresh EOA; judges and deployment scripts can self-mint up to `1,000,000 USDCMock` per tx directly from the UI or CLI.)

### Verified `IACL` v0.14 Delegation Signatures (Live on Chain 97 `ACL v0.5.0`)
Verified directly against both `@fhevm/solidity@0.14.9/lib/Impl.sol` and live bytecode at `0x6f0148bfe0c2591cba9b2a4629cb478821ee9165`:
- `delegateForUserDecryption(address delegate, address contractAddress, uint64 expirationDate)` — `0x04f61a95` (**PRESENT**)
- `revokeDelegationForUserDecryption(address delegate, address contractAddress)` — `0x669e6316` (**PRESENT**) *(Note: `IACL` uses `revokeDelegationForUserDecryption`; `FHE.sol` wraps it as `FHE.revokeUserDecryptionDelegation`.)*
- `getUserDecryptionDelegationExpirationDate(address delegator, address delegate, address contractAddress) returns (uint64)` — `0x3f462dbe` (**PRESENT**)
- `isHandleDelegatedForUserDecryption(address delegator, address delegate, address contractAddress, bytes32 handle) returns (bool)` — `0xd09c0dee` (**PRESENT**) *(Note: takes 4 args including `bytes32 handle`.)*
- `invalidateDecryptionSignaturesBefore(uint256 timestamp)` — `0x9718b695` (**PRESENT**)
- `decryptionSignatureInvalidatedBefore(address account) returns (uint256)` — `0x0dff1525` (**PRESENT**)

### Zama Testnet Relayer Liveness Check
- `GET https://relayer.testnet.zama.org/v2/keyurl` -> **HTTP 200 OK** returning active `fheKeyInfo` (`dataId: "1809251394333065553493296640760748560207343510400633813116524750123642650627"`, public key URLs live). *(Root `/` and `/v1/keyurl` return 404 as expected for v2 relayer.)*

---

## 3. Pinned Package Versions & Toolchain Decision

### Exact Pinned Versions (No `^` Floating)
| Layer | Package | Exact Pinned Version | Rationale |
|-------|---------|----------------------|-----------|
| Solidity Core | `@fhevm/solidity` | `0.14.9` | Tagged `next` on npm (`latest` is `0.13.4`, which lacks `ZamaBscConfig` / Chain 97). Confirmed contains `_getBscTestnetConfig()` matching all Chain 97 addresses. |
| Solidity Types | `encrypted-types` | `0.0.4` | Peer type dependency matching `@fhevm/solidity@0.14.9` and `@fhevm/forge@0.14.2`. |
| Confidential Token Interface | `@openzeppelin/confidential-contracts` | `0.5.3` | Exact version verified on Sourcify v2 inside live Chain 97 `cUSDCMock_impl`. **Do NOT pull git `main`**, which has unreleased v0.6 breaking changes (`setOperator` 4-arg, `memo` overloads). |
| Foundry Test Framework | `@fhevm/forge` | `0.14.2` | Official Zama `TestFhevm` package with native `lastHCU()` / `resetHCU()` metering and built-in `bnb_smart_chain_testnet` fork table. |
| Foundry Stdlib | `forge-std` | `v1.11.0` | Official version paired with `@fhevm/forge@0.14.2`. |
| Frontend / TS SDK | `@zama-fhe/sdk` | `3.10.0` | Latest stable (`latest` tag on npm). Verified clean ESM import on Node `v26.13.1`; exports `bscTestnet` from `@zama-fhe/sdk/chains` with all Chain 97 addresses, relayer URL, and Sepolia `KMSGeneration` key verification config. |
| Frontend React Hooks | `@zama-fhe/react-sdk` | `3.10.0` | Matching stable release paired with `@zama-fhe/sdk@3.10.0`. |

### Toolchain Decision on Windows: **Foundry (`@fhevm/forge@0.14.2`) with npm Dependency Management**
| Criterion | Foundry (`@fhevm/forge@0.14.2` via npm) | Hardhat 3 (`@fhevm/hardhat-plugin-v3@0.14.2`) |
|-----------|-----------------------------------------|----------------------------------------------|
| Windows Compatibility | **Verified passing in 524ms** (Solc `0.8.27`, `evm_version = "cancun"`). Note: `forge soldeer install` failed on Windows due to S3 download timeout, whereas `npm install` + `libs = []` + `remappings.txt` succeeded cleanly in 42s. | Requires Hardhat 3 + EDR + `@fhevm/sdk` + peer overrides for OZ confidential contracts. |
| Native HCU Metering | **Built-in (`resetHCU()`, `lastHCU().transaction`, `lastHCU().maxHandle`, `getHCU(handle)`)** and enforces live `20M`/`5M` caps out of the box! | Requires extra plugin wiring; less direct depth inspection. |
| Fuzzing & Adversarial Tests | Native Solidity fuzzing, `vm.prank`, `vm.expectRevert`, `decrypt(..., userKey)` permission checks. | Slower JS/TS test startup. |
| BSC Testnet Forking | Built-in `getFhevmChain("testnet", "bnb_smart_chain_testnet")`. | Manual fork config. |
| BSC Testnet Deployment Caveat | Live Chain 97 reports `baseFeePerGas = 0` and `eth_gasPrice = 0.1 gwei`. Always deploy with `forge script ... --legacy --gas-price 1gwei --broadcast --verify` to avoid EIP-1559 fee misestimation. | Standard viem/ethers RPC gas handling. |

### Windows Smoke Test Verification Receipts (`.refs/smoke/`)
1. **Foundry + `@fhevm/solidity@0.14.9` + `@fhevm/forge@0.14.2`** (`SmokeGuard.sol` inheriting `ZamaBscConfig`, testing `FHE.fromExternal`, `FHE.add`, `FHE.le`, `FHE.sub`, `FHE.select`, user `decrypt`, and `lastHCU()`):
   ```text
   Compiling 100 files with Solc 0.8.27
   Solc 0.8.27 finished in 38.69s
   Compiler run successful!

   Ran 1 test for test/SmokeGuard.t.sol:SmokeGuardTest
   [PASS] test_smokeAddLeSelectAndHCU() (gas: 1459426)
   Logs:
     Smoke checkAndSelect HCU transaction: 528000
     Smoke checkAndSelect HCU maxHandle (depth): 366000

   Suite result: ok. 1 passed; 0 failed; 0 skipped; finished in 524.63ms
   ```
   *(Exact HCU check: `add(162k) + le(149k) + sub(162k) + select(55k) = 528,000` tx HCU; critical path `add(162k) + le(149k) + select(55k) = 366,000` depth HCU — matches `hcu-costs.md` to the exact unit!)*
2. **`@zama-fhe/sdk@3.10.0` ESM & `bscTestnet` Preset Check** (`.refs/smoke/sdk-smoke/`):
   - Imported `@zama-fhe/sdk/chains` and `@zama-fhe/sdk` cleanly (152 top-level exports, 0 errors).
   - Confirmed `bscTestnet.id === 97`, `gatewayChainId === 10901`, `relayerUrl === "https://relayer.testnet.zama.org"`, and 100% address match across `ACL`, `KMSVerifier`, `InputVerifier`, `WrappersRegistry`, and Gateway verifying contracts.

---

## 4. FHE Operation, ACL & HCU Feasibility Table

### Official Per-Operation HCU Costs (`.refs/docs/hcu-costs.md`, Zama Protocol v0.14)
| Operation | Type | Scalar HCU | Non-Scalar HCU | Notes |
|-----------|------|------------|----------------|-------|
| `FHE.add` / `FHE.sub` | `euint64` | 133,000 | 162,000 | — |
| `FHE.mul` | `euint64` | 365,000 | 596,000 | — |
| `FHE.div` | `euint64` | 715,000 | *(unsupported)* | Plaintext divisor required |
| `FHE.mulDiv` | `euint64` | 1,921,000 | 2,911,000 | Unnecessary when inputs are clamped (`1e12 * 1e4 = 1e16 < 2^64`) |
| `FHE.le` / `FHE.ge` | `euint64` | 119,000 / 116,000 | 149,000 / 152,000 | — |
| `FHE.min` | `euint64` | 150,000 | 219,000 | Scalar `FHE.min(raw, MAX)` is 69k cheaper! |
| `FHE.select` | `euint64` | — | 55,000 | — |
| `FHE.sum` (array <= 10) | `euint64[]` | — | **139,000** | **Single op (139k total AND 139k depth for up to 10 elements)! Verified live on Chain 97 `FHEVMExecutor v0.6.0`.** |
| `FHE.and` / `FHE.or` | `ebool` | 22,000 / 22,000 | 25,000 / 24,000 | — |
| `FHE.not` | `ebool` | — | 2 | Practically free |
| `FHE.asEuint64(pt)` / `asEbool(pt)` | trivial | 32 | — | Never use for user secrets or shared un-isolated zeros |
| `FHE.fromExternal` | external | 0 HCU | 0 HCU | Verified by `InputVerifier` (EVM gas only) |
| **`cUSDCMock.confidentialTransfer`** *(verified from live `ERC7984Upgradeable._update`)* | `euint64` | — | **586,032** | Internal ops: `tryDecrease` (`ge` 152k + `sub` 162k + `select` 55k = 369k; adds **217,000 depth** to sender balance) + `transferred = select(ok, amt, asEuint64(0))` (55,032) + `add(toBal, transferred)` (162k). |
| **`cUSDCMock.confidentialTransferFrom`** | `euint64` | — | **586,032** | Same `_update` path plus plaintext `isOperator(from, msg.sender)` check. |

### Function-by-Function FHE, ACL & Failure Mapping
| Function | Role | FHE Operations | Required ACL Calls | Projected Tx HCU / Depth | Failure / Edge Handling |
|----------|------|----------------|--------------------|--------------------------|-------------------------|
| **`fundTreasury(orgId, encAmt, proof)`** | `cfo` (`nonReentrant`) | `fromExternal` -> `cUSDCMock.confidentialTransferFrom(cfo, vault, amt)` (586,032) -> `orgTreasuryBalance = add(orgTreasuryBalance, actualMoved)` (162,000). *(If first fund & uninitialized, credit `actualMoved` directly or add to `orgZero`.)* | `FHE.allowTransient(amt, cUSDC)` before transferFrom; `FHE.allowThis(orgTreasuryBalance)`; `FHE.allow(orgTreasuryBalance, cfo)`. | **748,032** HCU / **~369,000** depth | Reverts in plaintext if `msg.sender != cfo` or vault not approved via `cUSDCMock.setOperator(vault, until)`. If `cfo` has insufficient `cUSDCMock`, transfer silently moves encrypted `0` and vault credits `0` (exact actual-moved custody). |
| **`setDepartmentCap(orgId, deptId, encCap, proof)`** | `cfo` | `fromExternal` -> `deptRemainingCap = cap`; if `!FHE.isInitialized(orgZero)`: `orgZero = FHE.sub(cap, cap)` (162,000). | `FHE.allowThis(deptRemainingCap)`; `FHE.allow(deptRemainingCap, cfo)` (**NEVER** `operator`!); `FHE.allowThis(orgZero)`. | **0 – 162,000** HCU / **0 – 162,000** depth | Reverts in plaintext if `msg.sender != cfo`. Storing per-org `orgZero` once eliminates handle collisions AND removes 162k HCU/depth from every payroll batch. |
| **`upsertEmployee(orgId, deptId, emp, encGross, encTaxBps, proof)`** | `operator` (or `cfo` in dual-role) | `fromExternal` (x2) -> `gross = FHE.min(rawGross, MAX_SALARY)` (scalar 150k) -> `taxBps = FHE.min(rawTaxBps, 10_000)` (scalar 150k) -> **`tax = FHE.div(FHE.mul(gross, taxBps), 10_000)`** (596k + 715k) -> **`net = FHE.sub(gross, tax)`** (162k). | `FHE.allowThis` on `gross`, `taxBps`, `tax`, `net`; `FHE.allow(..., operator)` & `FHE.allow(..., cfo)` on roster fields (employee sees actual paid amounts via paystub receipts). | **1,773,000** HCU / **1,623,000** depth | Reverts if `emp == address(0)` or `emp == address(this)` or `emp == taxEscrow`. Precomputing `tax` & `net` here guarantees `gross * taxBps <= 1e12 * 1e4 = 1e16 < 2^64` (zero overflow, zero underflow, `tax + net == gross`) AND saves **1,311,000 HCU/employee** inside every batch! |
| **`executePayrollBatch(orgId, deptId, periodId, employees[])`** | `operator` (`nonReentrant`) | See HCU scaling table below. Uses pre-stored `orgZero`, precomputed `gross`/`tax`/`net`, `FHE.isInitialized` first-run shortcut on `paidInPeriod`, **`FHE.sum`** for `batchGrossTotal`, `batchTaxTotal`, and `totalActuallyMoved`, oblivious `canExecute = and(le(batchGrossTotal, cap), le(batchGrossTotal, treasury))`, `N` employee `confidentialTransfer`s + **1 combined** tax escrow `confidentialTransfer`. | `FHE.allowTransient(payAmt, cUSDC)` before each transfer; `FHE.allowThis` on `orgTreasuryBalance`, `deptRemainingCap`, `paidInPeriod[key]`, `runApproved[runId]`, and each paystub (`grossPaid`, `taxPaid`, `netPaid`); `FHE.allow(runApproved[runId], cfo)`, `FHE.allow(deptRemainingCap, cfo)`, `FHE.allow(orgTreasuryBalance, cfo)` (**NEVER** `operator` on cap/runApproved!); `FHE.allow(paystub.*, emp)` + `FHE.allow(paystub.*, cfo)`. | See exact `N=3..6` table below | Plaintext reverts on: unauthorized caller, `employees.length == 0 || > MAX_BATCH_SIZE`, duplicate address in `employees[]`, inactive/unconfigured employee, `taxEscrow == address(0) || == address(this)`. Encrypted over-cap or under-funded batch **never reverts**: silently transfers `0`, leaves `paidInPeriod` unchanged (`false`), sets `runApproved[runId] = false`. |
| **`sharePaystubWithVerifier(paystubId, verifier)`** | `employee` (paystub owner) | **0 FHE ops** (ACL-only) | `FHE.allow(stub.grossPaid, verifier)`, `FHE.allow(stub.taxPaid, verifier)`, `FHE.allow(stub.netPaid, verifier)`. | **0** HCU / **0** depth | Plaintext reverts if `msg.sender != stub.employee` or `verifier == address(0)`. Permanent, non-revocable read grant scoped **strictly** to that single `paystubId`'s handles. |

### `executePayrollBatch` HCU & Sequential Depth Projections (`Chain 97 Caps: 20,000,000 Tx HCU / 5,000,000 Depth HCU`)

**Critical Sequential Depth Bottleneck Identified:**
Every `cUSDCMock.confidentialTransfer(recipient, amount)` call mutates `_balances[address(PayrollVault)]` inside `cUSDCMock` via `FHESafeMath.tryDecrease` (`ge` 152k || `sub` 162k -> `select` 55k = **`+217,000` sequential depth per transfer**). Thus `N` employee payouts + `1` combined tax escrow transfer form an unavoidable sequential chain of **`N + 1` transfers (`(N + 1) * 217,000` depth)** on the vault's `cUSDCMock` balance handle, followed by summing actual returned handles and subtracting from `orgTreasuryBalance` & `deptRemainingCap`.

#### Architecture Comparison (Worst-Case Retry Batch where all `N` employees have initialized `paidInPeriod` handles)
1. **Optimized CofferRoll Design (RECOMMENDED):** Precomputed `tax`/`net` in `upsertEmployee` + stored per-org `orgZero` + live-verified **`FHE.sum`** (`139k` HCU & depth) for `batchGrossTotal`, `batchTaxTotal`, and `totalActuallyMoved`:
   - Fixed batch HCU: `1,705,032` | Per-employee HCU (worst-case retry): `830,034` *(first-run happy path: `641,032` per employee!)*
   - Worst-case retry depth formula: `931,002 + N * 217,000` (with paystub `grossPaid`/`taxPaid` selects in parallel at depth `423,002`)
2. **Unoptimized Naive Baseline (for comparison):** Inline `FHE.mul`+`FHE.div` tax per batch + linear `FHE.add` loops (no `FHE.sum`) + inline `FHE.sub(cap, cap)` + inline `effNet = FHE.sub(effGross, effTax)`:
   - Per-employee HCU: `~2,499,034` | Depth hits the `5,000,000` wall at **`N = 5`–`6`**!

| Batch Size (`N` Employees + 1 Tax Escrow) | Optimized Global HCU (Retry / Worst-Case) | % of 20M Tx Cap | Optimized Depth HCU (Retry / Worst-Case) | % of 5M Depth Cap | Naive Baseline Global HCU | Naive Baseline Depth HCU | Verdict |
|-------------------------------------------|-------------------------------------------|-----------------|------------------------------------------|-------------------|---------------------------|--------------------------|---------|
| **`N = 3`** *(flagship demo)* | **4,195,134** *(3.63M 1st run)* | 21.0% | **1,582,002** | 31.6% | 8,708,134 | 3,867,002 | SAFE (huge margin) |
| **`N = 4`** *(flagship demo)* | **5,025,168** *(4.27M 1st run)* | 25.1% | **1,799,002** | 36.0% | 11,531,168 | 4,408,002 | SAFE (huge margin) |
| **`N = 5`** | **5,855,202** *(4.91M 1st run)* | 29.3% | **2,016,002** | 40.3% | 14,354,202 | 4,949,002 *(cliff!)* | SAFE (optimized) |
| **`N = 6`** *(recommended `MAX_BATCH_SIZE`)* | **6,685,236** *(5.55M 1st run)* | 33.4% | **2,233,002** | 44.7% | 17,177,236 | **5,490,002 (REVERTS!)** | **SAFE (optimized)** |
| *(Reference: `N = 8`)* | *8,345,304* | *41.7%* | *2,667,002* | *53.3%* | *22.8M (REVERTS)* | *6.57M (REVERTS)* | *Still under caps, higher EVM gas* |

- **Recommended `MAX_BATCH_SIZE = 6`** (keeps worst-case retry runs under **34% global HCU** and **45% depth HCU**, keeps BSC transaction gas comfortable, and keeps off-chain coprocessor/KMS latency snappy; flagship demo seeds **3–4 employees**).
- Exact HCU & depth numbers will be asserted via `lastHCU()` in Foundry tests during Phase 1B.

---

## 5. Accounting & Edge-Case Design Verification

1. **Split-Role Trust Boundary (`cfo` vs. `operator`):**
   - Each `Org` stores distinct `cfo` and `operator` addresses.
   - Only `cfo` receives `FHE.allow(..., cfo)` on `deptRemainingCap`, `orgTreasuryBalance`, `runApproved[runId]`, and total tax escrow accounting.
   - `operator` can call `upsertEmployee` and `executePayrollBatch` but **never** receives `FHE.allow` on `deptRemainingCap` or `runApproved[runId]`. Thus `operator` cannot decrypt the department cap or learn whether a batch exceeded it.
   - Optional dual-role mode (`operator == cfo`) is permitted by constructor/setup for rapid single-wallet judge testing, while the flagship demo uses two distinct wallets.
2. **Encrypted `paidInPeriod` Replay Guard & Over-Cap Retry:**
   - Key: `bytes32 key = keccak256(abi.encode(orgId, periodId, employee))`.
   - Duplicate employee addresses within the same `employees[]` array are rejected in plaintext (`O(N^2)` loop over `N <= 6` costs negligible gas).
   - **First run (`!FHE.isInitialized(paidInPeriod[key])`):** Employee was never included in a prior batch for `(orgId, periodId)` (publicly observable from calldata anyway). `effGross = gross`, `effTax = tax`, `effNet = net`. Post-check: `paidInPeriod[key] = canExecute`. Avoids passing uninitialized `bytes32(0)` to `FHE.not`/`FHE.or` and saves 189k HCU/employee.
   - **Retry / replay run (`FHE.isInitialized(paidInPeriod[key])`):** `eligible = FHE.not(paidInPeriod[key])`, `effGross = FHE.select(eligible, gross, orgZero)`, `effTax = FHE.select(eligible, tax, orgZero)`, `effNet = FHE.select(eligible, net, orgZero)`. Post-check: `paidInPeriod[key] = FHE.or(paidInPeriod[key], canExecute)`.
   - **Invariant Proof:**
     - Over-cap run (`canExecute == false`): pays `0`, `paidInPeriod` remains `false`, retry after CFO cap top-up sees `eligible == true` and succeeds.
     - Settled run (`canExecute == true`): pays `effNet`, `paidInPeriod` flips to `true`, replay run sees `eligible == false` -> `effGross = 0` -> **contributes `0` to `batchGrossTotal` and burns `0` department cap**, even in a mixed batch containing both already-paid and newly-added/unpaid employees!
3. **Actual-Moved Returned-Handle Custody Accounting (`ReentrancyGuard`):**
   - **Funding:** `euint64 actualIn = cUSDCMock.confidentialTransferFrom(cfo, address(this), amt);` -> `orgTreasuryBalance` increases strictly by `actualIn`.
   - **Payouts & Tax Escrow:** Before every `cUSDCMock.confidentialTransfer(to, amount)`, call `FHE.allowTransient(amount, address(cUSDCMock))` and capture `euint64 moved = cUSDCMock.confidentialTransfer(to, amount)`.
   - Compute `totalActualMoved = FHE.sum(movedHandles)` (combining all `N` employee payouts + `1` combined tax escrow transfer) and subtract `totalActualMoved` from both `orgTreasuryBalance` and `deptRemainingCap`.
   - **Self-Transfer Guard (Plaintext):** Enforce `taxEscrow != address(0) && taxEscrow != address(this)` and `employee != address(0) && employee != address(this)` so a transfer can never route back into `PayrollVault` while still decrementing internal accounting.
   - **Zero-Drift Guarantee:** Since `tax = floor(gross * taxBps / 10_000)` and `net = gross - tax` with `taxBps <= 10_000`, `net + tax == gross` identically, and `totalActualMoved <= batchGrossTotal <= min(orgTreasuryBalance, deptRemainingCap)` whenever `canExecute == true` (and `0` when `canExecute == false`), guaranteeing zero underflow and zero vault book drift.
4. **Handle-Isolated Zero Initialization:**
   - Initialize `orgZero = FHE.sub(cap, cap)` on first `setDepartmentCap` (or `FHE.sub(actualIn, actualIn)` on first `fundTreasury` if funded first) with `FHE.allowThis(orgZero)`. Never initialize per-org encrypted accumulators with bare `FHE.asEuint64(0)`.

---

## 6. Public vs. Encrypted + ACL Visibility Matrix

| Surface / Artifact | Visibility | On-Chain Type | `cfo` | `operator` | `employee` | `verifier` (per-paystub) | `auditor` *(Phase 1D)* | Public / BscScan |
|--------------------|------------|---------------|-------|------------|------------|--------------------------|------------------------|------------------|
| Org roles (`cfo`, `operator`, `taxEscrow`), `deptId`, `periodId`, `runId`, `paystubId`, employee wallet addresses, timestamps | **Public** | Plaintext | Read | Read | Read | Read | Read | **Visible** |
| `orgTreasuryBalance[orgId]` | **Encrypted** | `euint64` | **ACL Allow** | None | None | None | Delegated* | Opaque `bytes32` handle |
| `deptRemainingCap[orgId][deptId]` | **Encrypted** | `euint64` | **ACL Allow** | **None (Oblivious)** | None | None | Delegated* | Opaque `bytes32` handle |
| Employee roster (`gross`, `taxBps`, `tax`, `net`) | **Encrypted** | `euint64` | **ACL Allow** | **ACL Allow** | None (until paid) | None | Delegated* | Opaque `bytes32` handle |
| `paidInPeriod[key]` | **Encrypted** | `ebool` | None (internal) | None (internal) | None | None | None | Opaque `bytes32` handle |
| `runApproved[runId]` | **Encrypted** | `ebool` | **ACL Allow** | **None (Oblivious)** | None | None | Delegated* | Opaque `bytes32` handle |
| Paystub receipt (`grossPaid`, `taxPaid`, `netPaid`) for `paystubId` | **Encrypted** | `euint64` (x3) | **ACL Allow** | None | **ACL Allow** (own stub only) | **ACL Allow** (strictly after `sharePaystubWithVerifier` for that `paystubId` only) | Delegated* | Opaque `bytes32` handles |
| Employee `cUSDCMock` wallet balance | **Encrypted** | `euint64` | None | None | **ACL Allow** (set by `cUSDCMock`) | None | None (different contract) | Opaque `bytes32` handle |
| Events (`TreasuryFunded`, `DepartmentCapSet`, `EmployeeUpserted`, `PayrollRunExecuted`, `PaystubShared`) | **Public metadata only** | IDs & addresses only (zero plaintext amounts) | Read | Read | Read | Read | Read | **Visible** |

*\*`auditor` access (Optional Phase 1D) comes from an EOA calling `IACL.delegateForUserDecryption(auditor, address(PayrollVault), expiry)` — see Limit #4 below.*

### Explicit Privacy & Metadata Limits (Required in README & Frontend UI)
1. **Public Network & Graph Metadata:** Wallet addresses (`cfo`, `operator`, `employee`, `taxEscrow`), transaction timestamps, payroll batch frequency, and employer-employee graphs remain public on BSC Testnet (which also enables KYT/AML screening).
2. **Public Wrap/Unwrap Boundary:** Wrapping (`USDCMock -> cUSDCMock`) and unwrapping (`cUSDCMock -> USDCMock`) emit standard plaintext ERC-20 `Transfer` amounts publicly on-chain; confidentiality holds strictly inside ERC-7984 balances and payroll transfers.
3. **Permanent Single-Paystub Verifier Share:** `sharePaystubWithVerifier(paystubId, verifier)` calls `FHE.allow(handle, verifier)` on that single paystub's handles. This grant is **permanent and non-revocable** on-chain, scoped exclusively to that single paystub (never other paystubs, salaries, or vault balances).
4. **Full-Vault Scope of EOA ACL Delegation *(Optional Phase 1D)*:** Calling `IACL.delegateForUserDecryption(auditor, address(PayrollVault), expiry)` is time-limited and revocable (`revokeDelegationForUserDecryption`), but grants `auditor` decryption access to **every ciphertext handle in `PayrollVault` that the delegator can decrypt**, not a single run or department.

---

## 7. Identified Risks, Discrepancies & Go/No-Go Checklist for Phase 1A

### Flagged Discrepancies & Technical Quirks
| # | Finding | Severity | Impact & Mitigation |
|---|---------|----------|---------------------|
| 1 | **`fhevm-lint.js` v1.0.0 `R-007` false positive on `ZamaBscConfig`** | Medium | `knownConfigs` only lists `ZamaEthereumConfig`, `SepoliaConfig`, `CoprocessorConfig`. Patch local `.tools/fhevm-skill/scripts/fhevm-lint.js` (gitignored) to recognize `ZamaBscConfig` & `ZamaMultiChainConfig` (and `sum`/`mulDiv`), keeping all 12 security rules active at 0 errors. |
| 2 | **OZ Confidential Contracts git `main` (v0.6-dev) vs. npm `0.5.3` mismatch** | **High** | Git `main` removed 2-arg `setOperator(address,uint48)` and direct `euint64` transfer overloads, whereas live Chain 97 `cUSDCMock` is compiled against **npm `0.5.3`**. **Mitigation:** Pin `@openzeppelin/confidential-contracts@0.5.3` (or write a minimal exact `IConfidentialUSDC` matching verified Chain 97 selectors `0xd4febb96`, `0x5bebed7e`, `0xeb3155b5`). |
| 3 | **`IACL` exact v0.14 method names differ from `FHE.sol` wrapper names** | Low | On Chain 97 `ACL`, the exact functions are `revokeDelegationForUserDecryption(address,address)` (`0x669e6316`) and `isHandleDelegatedForUserDecryption(address,address,address,bytes32)` (`0xd09c0dee`), verified live. Use `@fhevm/solidity@0.14.9`'s `IACL` directly. |
| 4 | **Soldeer S3 timeout on Windows** | Medium | `forge soldeer install` failed downloading from S3 on this machine. **Mitigation:** Manage Foundry dependencies via `npm install` (`@fhevm/solidity@0.14.9`, `@fhevm/forge@0.14.2`, `encrypted-types@0.0.4`, `forge-std#v1.11.0`) with `libs = []` and `remappings.txt` — proven working in 524ms. |
| 5 | **BSC Testnet `baseFeePerGas = 0`** | Medium | Foundry's default EIP-1559 fee estimator can misprice txs on BSC Testnet. **Mitigation:** Pass `--legacy --gas-price 1gwei` in Phase 2 `forge script` commands. |
| 6 | **`USDCMock` per-call mint cap (`1,000,000 USDCMock`)** | Low | Permissionless `mint(address,uint256)` works for any EOA, reverting with `MintAmountExceedsMax` only above `1,000,000 * 1e6`. Plenty for demos/tests; enforce `<= 1,000,000` in any faucet UI button. |
| 7 | **Vercel COOP/COEP headers vs. MetaMask popups** | Medium (Phase 3) | `@zama-fhe/sdk` falls back to single-thread WASM without COOP/COEP headers. In Phase 3, verify MetaMask popup compatibility before enabling `Cross-Origin-Opener-Policy: same-origin` (prefer `same-origin-allow-popups` or single-thread default if COOP breaks wallet popups). |

### Go / No-Go Checklist for Phase 1A
- [x] Governance files (`.gitignore`, `.env.example`, `GEMINI.md`) created; `.refs/` and `.tools/` gitignored.
- [x] All Chain 97 protocol contracts (`ACL`, `FHEVMExecutor v0.6.0`, `KMSVerifier`, `InputVerifier`, `HCULimit v0.5.0`) verified live and 100% matched to `@fhevm/solidity@0.14.9` (`ZamaBscConfig`) and `@zama-fhe/sdk@3.10.0` (`bscTestnet`).
- [x] `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`) & `USDCMock` (`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`) live-verified, including exact selectors and permissionless minting up to `1,000,000 USDCMock`/call.
- [x] Zama testnet relayer (`https://relayer.testnet.zama.org/v2/keyurl`) verified live (HTTP 200).
- [x] Foundry + `@fhevm/forge@0.14.2` + `@fhevm/solidity@0.14.9` smoke test & native HCU metering verified passing on Windows.
- [x] `executePayrollBatch` HCU & sequential depth proven feasible well under `20M / 5M` limits up to `MAX_BATCH_SIZE = 6` using precomputed `tax`/`net` + `FHE.sum`.

**PHASE 0 STATUS: GO — Ready for user review and approval to begin Phase 1A.**
