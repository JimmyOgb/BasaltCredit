# BasaltCredit — Antigravity Workspace Rules (BNB Privacy Hackathon: Zama Track)

## Project Identity & Core Hook
- **Name:** BasaltCredit (use this exact spelling everywhere: repo, UI, README, metadata).
- **Headline Mechanism:** Confidential Private Credit & Anti-Liquidation-Hunting Yield Vault — *"Institutional credit without public liquidation cliffs."* Institutional LPs supply real `cUSDCMock` (ERC-7984) into a confidential credit pool; a Risk Curator sets encrypted per-borrower credit ceilings and LTV thresholds; borrowers post real encrypted `cWBNBMock` (ERC-7984) collateral and draw credit without exposing position size, debt, or liquidation price on BscScan. Healthy liquidation probes silently settle `0` (zero revert side-channels); underwater positions settle atomically in real ERC-7984 tokens; 1-bit Solvency & Position Passports prove standing to counterparties without revealing balances.
- **Target Network:** BNB Smart Chain Testnet ONLY (`Chain ID: 97`, currency: `tBNB`).
- **Hackathon Track:** BNB Privacy Hackathon — Zama Track (Confidential Onchain Finance / Zama Developer Program Mainnet Season 6).

## Non-Negotiable Engineering Rules
1. **Live Production vs. Automated Testing Boundary:**
   - **Production Deployment & Frontend UI:** 100% live BSC Testnet (`Chain ID 97`) contracts, real Zama testnet relayer (`https://relayer.testnet.zama.org`), and real on-chain transactions. Zero fake ciphertexts, zero hardcoded balances, zero simulated UI transactions.
   - **Automated Unit & Adversarial Tests:** Use Zama's official Foundry FHE testing framework (`@fhevm/forge@0.14.2` / `TestFhevm`) to verify encrypted math, native `lastHCU()` tx + depth metering, overflows, silent-zero liquidation hunts, and ACL isolation. Never represent local test outputs as live on-chain transactions.
2. **Read Skills Before Coding:** Always activate `zama-protocol` and `zama-solidity` before writing Solidity, and `zama-typescript` before writing frontend/SDK code. Do not rely on outdated training memory for Zama imports or addresses.
3. **Pinned Chain 97 Packages (Do Not Float `^` or `latest`):**
   - **Solidity:** `@fhevm/solidity` `0.14.9` (tagged `next` on npm; includes `ZamaBscConfig` for Chain 97). Do NOT install `0.13.4` (`latest`).
   - **Confidential Tokens:** `@openzeppelin/confidential-contracts` `0.5.3` (matches live Chain 97 `cUSDCMock` bytecode). Do NOT pull unreleased git `main`.
   - **Foundry Test Harness:** `@fhevm/forge` `0.14.2`, `encrypted-types` `0.0.4`, `forge-std` `v1.11.0` (managed via npm + `libs = []` + `remappings.txt` on Windows).
   - **TypeScript SDK:** `@zama-fhe/sdk` `3.10.0` and `@zama-fhe/react-sdk` `3.10.0` with the `bscTestnet` preset from `@zama-fhe/sdk/chains`. NEVER install `fhevmjs` or legacy `@zama-fhe/relayer-sdk`.
4. **No Sepolia Lock-In:** All FHE contracts (`CreditVault`, `cWBNBMock`) must inherit `ZamaBscConfig` from `@fhevm/solidity/config/ZamaConfig.sol`. NEVER inherit `ZamaEthereumConfig` alone.
5. **Dual Real ERC-7984 Custody:**
   - **Debt & LP Liquidity Asset:** Official Zama deployed `cUSDCMock` (`0xbD875FBC6048461f703691793049Da082CeF9e78`) wrapping `USDCMock` (`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`).
   - **Collateral Asset:** Deployed `cWBNBMock` (`ERC7984ERC20Wrapper` inheriting `ZamaBscConfig`) wrapping permissionless mintable `WBNBMock` (6 decimals, `rate = 1`). No internal-only mock collateral balances.

## FHEVM Correctness, Accounting & Security Invariants
- **Split-Role Trust Boundary:**
  - `curator` (Risk Curator / Underwriter): configures encrypted per-borrower `maxCreditLine`, `maxLtvBps`, `liqThresholdBps`, manages stress-test oracle shock mode, and can decrypt vault-level risk handles.
  - `lp` (Institutional Lender): deposits/withdraws real `cUSDCMock`, decrypts own encrypted LP balance & yield, and issues 1-bit LP Position Passports (`proveMinPosition`).
  - `borrower`: supplies/withdraws real `cWBNBMock`, borrows/repays `cUSDCMock` **without** ACL read access to `maxCreditLine` / `maxLtvBps` / `liqThresholdBps` (oblivious underwriting ceiling), decrypts own collateral & debt, and issues 1-bit Solvency Passports (`proveSolvencyThreshold`).
  - `keeper` (Liquidator / Hunter): submits liquidation attempts against any borrower; no public liquidation price or position sizes are exposed on-chain (healthy probes silently settle `0` with zero revert; keepers can infer whether a liquidation settled only from their own post-tx balance delta).
  - Support a **1-Wallet Judge Sandbox** workflow on `/app` (single wallet acting across roles) while defaulting `/proof` to a real multi-wallet seeded Chain 97 deployment proving `ACL Denied` isolation.
- **Actual-Moved Custody & Payout Accounting (`ReentrancyGuard`):**
  - Before every `confidentialTransfer` / `confidentialTransferFrom`, call `FHE.allowTransient(amount, address(token))`.
  - Credit LP deposits, collateral supplies, repayments, borrows, withdrawals, and liquidation seizures **strictly** with the `euint64` handle returned by `confidentialTransferFrom(...)` / `confidentialTransfer(...)` under `nonReentrant`, so vault books never drift if an ERC-7984 transfer silently moves zero.
  - Reject `msg.sender == address(this)` and `borrower == address(this)` in plaintext checks to prevent self-transfer accounting drift.
- **Handle-Isolated Zero Initialization:** Initialize vault encrypted zero (`_vaultZero`) with a handle-isolated zero (`FHE.sub(x, x)` on first encrypted input) with `FHE.allowThis(_vaultZero)`, never bare `FHE.asEuint64(0)` for accumulators.
- **Overflow-Proof Clamped `uint64` Valuation Math:**
  - Clamp collateral deposits (`MAX_COLLATERAL = 10_000 * 1e6`), debt/credit ceilings (`MAX_DEBT = 1_000_000 * 1e6`), `maxLtvBps <= 9_000`, `liqThresholdBps` in `[maxLtvBps, 9_500]`, and oracle `priceCents` (`uint64`, USD * 100) in `[1, 1_000_000]` ($0.01 to $10,000/BNB).
  - Compute `collateralUsd6 = FHE.div(FHE.mul(collateral, priceCents), 100)` (`max 1e16 / 100 = 1e14 < 2^64`).
  - Compare `FHE.mul(debtWithInterest, 10_000)` (`<= 1e17`) against `FHE.mul(collateralUsd6, thresholdBps)` (`<= 1e18 < 1.844e19`) — 100% overflow-free and underflow-free.
  - Liquidation seizure: `seizeRaw = FHE.div(FHE.mul(actualRepaid, LIQ_BONUS_BPS), priceCents * 100)` clamped via `FHE.min(seizeRaw, pos.collateral)`.
- **Branchless Anti-Liquidation-Hunting Enforcement:**
  - Never branch or `require()` on an `ebool`.
  - `borrow`: `canBorrow = FHE.and(FHE.and(okCollat, okCreditLine), okLiquidity)` -> transfer `FHE.select(canBorrow, reqAmt, _vaultZero)`.
  - `withdrawCollateral`: checks post-withdrawal `debtScaled <= newCollatUsd6 * maxLtvBps` -> transfer `FHE.select(canWithdraw, reqAmt, _vaultZero)`.
  - `liquidate`: `isUnderwater = FHE.gt(debtScaled, collatUsd6 * liqThresholdBps)` -> `effectiveRepay = FHE.select(isUnderwater, FHE.min(repayCap, debtWithInterest), _vaultZero)` -> pull `actualRepaid` (`cUSDCMock`) -> seize `actualSeized` (`cWBNBMock`). Healthy positions silently settle `0` with zero revert leak.
- **1-Bit Selective-Disclosure Passports + Goldsky Back-Office Pack:**
  - `proveSolvencyThreshold(uint64 minHealthBps, address verifier)` and `proveMinPosition(uint64 minAmount, address verifier)` create isolated 1-bit `ebool` handles with `FHE.allow(handle, msg.sender)` and `FHE.allow(handle, verifier)` — never exposing underlying collateral, debt, or balance.
  - Include `goldsky/pipeline.yaml` configured for `dataset_name: zama.decrypted_transfers`, `chain_id: 97` (`cUSDCMock` + `cWBNBMock`) using a dedicated zero-fund delegate key authorized via `IACL.delegateForUserDecryption`.
- **HCU Budget Awareness:**
  - Respect Chain 97 live limits (**20,000,000 global HCU** and **5,000,000 sequential HCU depth** per tx).
  - Assert measured `lastHCU().transaction` and `lastHCU().maxHandle` for every core function in Foundry tests.
- **ACL Discipline:** Immediately call `FHE.allowThis(handle)` and `FHE.allow(handle, authorizedAddr)` on every newly created or mutated stored ciphertext handle.
- **Explicit Privacy & Metadata Limits (Must Appear in README & UI):**
  1. Wallet addresses, tx timestamps, the public existence/timing of liquidation transactions, and borrower-vault interaction graphs stay public on BSC (enabling KYT/AML screening); FHE conceals amounts, LTV/credit ceilings, and liquidation eligibility, not transaction existence.
  2. Wrapping (`USDCMock -> cUSDCMock`, `WBNBMock -> cWBNBMock`) and unwrapping expose plaintext amounts publicly via standard ERC-20 transfers.
  3. `WBNBMock` / `cWBNBMock` is synthetic testnet-only collateral priced via Chainlink BNB/USD under a `1 WBNBMock = 1 BNB` demo assumption (replaced by canonical wrappers on Q1 2027 BNB Mainnet).
  4. 1-bit Solvency/Position Passport `FHE.allow(attestationHandle, verifier)` grants **permanent, non-revocable** read access to *only that single 1-bit boolean handle* (never exact balances, debt, or collateral).
  5. Timing/coprocessor latency and EVM gas can vary slightly between initialized and uninitialized slots; never claim strict timing indistinguishability.
  6. Optional `IACL` decryption delegation (`CreditVault.delegateTokenViewToBackoffice` + per-holder `IACL.delegateForUserDecryption`, used by Goldsky `zama.decrypted_transfers` reconciliation against `CreditVault` events) is time-limited and revocable, but grants read access to all transfers/handles on that token contract readable by the delegator.

## Prioritized Build Roadmap
- **Phase 0 & 0.5 (Complete):** Live Chain 97 probe, toolchain smoke test, competitive teardown (`PHASE0_REPORT.md`, `PHASE0_5_AUDIT.md`).
- **Phase 0.6 & 1A (Current):** Lock `PIVOT_SPEC.md`, scaffold Foundry workspace, implement `WBNBMock`, `cWBNBMock`, `PriceOracleRouter` (Chainlink BNB/USD + Stress Shock), `CreditVault`, `goldsky/pipeline.yaml`, full Foundry unit + adversarial + `lastHCU()` test suite, and `fhevm-lint.js` 0-error gate.
- **Phase 2:** Live BSC Testnet (`97`) deployment (`--legacy --gas-price 1gwei`), Sourcify/BscScan verification, and seeded end-to-end proof transactions (LP deposit, Collateral supply, Healthy Borrow, Blocked Liquidation Hunt returning silent `0`, Stress Price Shock + Real Liquidation, 1-Bit Solvency Passport) with verified tx receipts in `evidence/`.
- **Phase 3:** Next.js frontend matching the Editorial Fintech design system (`/` Landing, `/app` 1-Wallet Judge Sandbox + Role Tabs, `/proof` Wallet-Free Live Chain 97 Proof Explorer + Goldsky Back-Office Panel), responsive audit (`1440x900` & `390x844`), Vercel deploy.
- **Live V2 Deployed Contracts (BSC Testnet Chain ID 97 — Sourcify v2 `exact_match`):**
  - `WBNBMock` (v2): `0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20` (Block `150077423`)
  - `cWBNBMock` (v2): `0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73` (Block `150077423`)
  - `PriceOracleRouter` (v2): `0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3` (Block `150077423`)
  - `CreditVault` (v2): `0x14FCc69FD5d591D198311197221a1B2BeF3593FE` (Block `150077425`)

## Mandatory Quality Gates
- `node .tools/fhevm-skill/scripts/fhevm-lint.js` reports 0 errors on all Solidity files after every edit.
- All unit, adversarial, ACL-isolation, and `lastHCU()` budget tests pass before advancing phases.
- `.env` and private keys remain strictly excluded from git (`.env.example` stays tracked).

## Verified BSC Testnet (Chain 97) Addresses, ABIs & Pinned Versions
*All values below were empirically verified live against BSC Testnet (`Chain ID 97`, block `149997050`) and npm/Sourcify v2.*

### Live Chain 97 Addresses
- **RPC:** `https://data-seed-prebsc-1-s1.bnbchain.org:8545` (`baseFeePerGas = 0`, `eth_gasPrice = 0.1 gwei`; use `--legacy --gas-price 1gwei` with `forge script`)
- **Zama Testnet Relayer:** `https://relayer.testnet.zama.org` (`GET /v2/keyurl` -> HTTP 200 live)
- **Chainlink BNB/USD Feed:** `0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526` (`description = "BNB / USD"`, `decimals = 8`, live verified `$439.36`)
- **`cUSDCMock` (ERC-7984 Wrapper Proxy):** `0xbD875FBC6048461f703691793049Da082CeF9e78` (EIP-1967 impl `0xc2200ccdb8900a7678f0223528536332c2496795`, `decimals = 6`, `rate = 1`, `paused = false`)
- **`USDCMock` (`cUSDCMock.underlying()`):** `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` (`decimals = 6`, permissionless `mint(address,uint256)` capped at `1,000,000 * 1e6` per call via `MintAmountExceedsMax`)
- **Wrappers Registry:** `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` (EIP-1967 impl `0x611a232746b0fe918f11cb25864d26b18800204c`; `getConfidentialTokenAddress(USDCMock)` -> `(true, cUSDCMock)`)
- **`ACL` (`ACL v0.5.0`):** `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` (matches `ZamaBscConfig`)
- **`FHEVMExecutor` (`FHEVMExecutor v0.6.0`):** `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` (matches `ZamaBscConfig`; supports `fheSum`, `fheIsIn`, `fheMulDiv`)
- **`KMSVerifier`:** `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` (matches `ZamaBscConfig`)
- **`InputVerifier`:** `0xDd378841F0125656b97818d9d371e1027Df4c424` (returned by `FHEVMExecutor.getInputVerifierAddress()`)
- **`HCULimit` (`HCULimit v0.5.0`):** `0x7bDfa66E82659de3e47C6bc69E97B82f7142441E` (`maxHCUPerTx = 20,000,000`, `maxHCUDepthPerTx = 5,000,000`, `globalHCUCapPerBlock = 281,474,976,710,655`)
- **`ProtocolConfig`:** `0xC320dd3d4e15D8E4c20dff42fE09Aa936A88b3ED`

### Live-Verified Critical ABI Signatures
- **`cUSDCMock` (`@openzeppelin/confidential-contracts@0.5.3`):**
  - `wrap(address to, uint256 amount) external returns (euint64)` (`0xbf376c7a`)
  - `unwrap(address from, address to, euint64 amount) external returns (bytes32)` (`0xe8c15fd4`)
  - `unwrap(address from, address to, externalEuint64 encryptedAmount, bytes calldata inputProof) external returns (bytes32)` (`0x5bf4ef06`)
  - `finalizeUnwrap(bytes32 unwrapRequestId, uint64 unwrapAmountCleartext, bytes calldata decryptionProof) external` (`0x5bb67a05`)
  - `setOperator(address operator, uint48 until) external` (`0xd4febb96`) — **2-arg signature only**
  - `isOperator(address holder, address spender) external view returns (bool)` (`0xb6363cf2`) — **returns single `bool`**
  - `confidentialTransfer(address to, euint64 amount) external returns (euint64)` (`0x5bebed7e`)
  - `confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64)` (`0xeb3155b5`)
  - `confidentialBalanceOf(address account) external view returns (euint64)` (`0x344ff101`)
- **`IACL` (Chain 97 `ACL v0.5.0`):**
  - `delegateForUserDecryption(address delegate, address contractAddress, uint64 expirationDate)` (`0x04f61a95`)
  - `revokeDelegationForUserDecryption(address delegate, address contractAddress)` (`0x669e6316`)
  - `getUserDecryptionDelegationExpirationDate(address delegator, address delegate, address contractAddress) returns (uint64)` (`0x3f462dbe`)
  - `isHandleDelegatedForUserDecryption(address delegator, address delegate, address contractAddress, bytes32 handle) returns (bool)` (`0xd09c0dee`)
  - `invalidateDecryptionSignaturesBefore(uint256 timestamp)` (`0x9718b695`)

### Pinned Versions & Toolchain (Do Not Float `^`)
- **Contract Toolchain:** Foundry `1.9.0` + npm dependencies (`libs = []`, `remappings.txt`, `evm_version = "cancun"`, `solc_version = "0.8.27"`)
- `@fhevm/solidity`: `0.14.9`
- `@fhevm/forge`: `0.14.2`
- `encrypted-types`: `0.0.4`
- `forge-std`: `v1.11.0`
- `@openzeppelin/confidential-contracts`: `0.5.3`
- `@zama-fhe/sdk`: `3.10.0` (verified `bscTestnet` preset from `@zama-fhe/sdk/chains`)
- `@zama-fhe/react-sdk`: `3.10.0`

## Frontend Design System (Editorial Fintech — Reference: https://veilpay-dusky.vercel.app)
- **Visual Reference:** Match the restrained, editorial-instrument fintech aesthetic of `https://veilpay-dusky.vercel.app` (inspect its live layout and visual hierarchy during Phase 3), while keeping 100% original **BasaltCredit** branding, BNB Smart Chain Testnet copy, and Zama FHE data flows (zero VeilPay or Stellar/Soroban references).
- **Color Tokens (Strict Light Ground — No Dark-Mode Crypto Gradients):**
  - Ground: `#FAFAF8` (warm paper-stone)
  - Card / Elevated Surface: `#FFFFFF`
  - Primary Ink: `#111110`
  - Secondary Slate: `#57534E`
  - Structural Hairlines: `1px solid #E7E5E4`
  - Semantic Accents (surgical use only):
    - Deep Emerald `#15803D` — verified ACL decryptions, healthy positions, valid 1-bit passports
    - Surgical Crimson `#B91C1C` — silent zero-settlement / blocked liquidation hunts, `ACL Denied` probes, price shock alerts, errors
    - Warm Ochre `#B45309` — live client-side FHE encryption, KMS relayer decryption, pending Chain 97 confirmations
- **Typography:**
  - UI & Editorial Headings: `Inter`
  - Monospace / Data Figures: `JetBrains Mono` with `font-variant-numeric: tabular-nums` on all ciphertext handles, currency amounts, LTV/APR rates, HCU/gas figures, addresses, and tx hashes.
- **Component & Motion Stack:**
  - Next.js (compatible with `@zama-fhe/sdk` WASM/webpack config), Tailwind CSS, `shadcn/ui`, Motion Primitives, Magic UI (`AnimatedBeam`), `@number-flow/react`, and `sonner`.
  - Enforce **one restrained showpiece visual per page** (e.g., `AnimatedBeam` Credit Pool + Anti-Hunting Shield diagram on `/`, live `NumberFlow` decrypted vault cards on `/app`, high-contrast BscScan vs. Encrypted diff + Goldsky Back-Office table on `/proof`).
- **Route Architecture:**
  - `/` — Editorial landing (*"Institutional credit without public liquidation cliffs"*), `AnimatedBeam` architecture visual, and live Chain 97 verified contract strip.
  - `/app` — **1-Wallet Judge Sandbox + Role Tabs** (**LP Yield Vault**, **Borrower Credit Line**, **Keeper Liquidation Probe**, **Curator Risk Controls**) for a full end-to-end flow with one MetaMask wallet in <3 minutes.
  - `/proof` — **Wallet-Free Live Chain 97 Proof Explorer** (Healthy Borrow, Blocked Liquidation Hunt returning silent `0`, Post-Shock Real Liquidation, 1-Bit Solvency Passport, Goldsky `zama.decrypted_transfers` Back-Office Reconciliation Panel) + explicit Public-vs-Encrypted metadata table.
- **Viewport & Polish Gate:** Verify `1440x900` desktop and `390x844` mobile with zero horizontal overflow, clean hairline alignment, and zero console errors.
