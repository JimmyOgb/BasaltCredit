# BasaltCredit — Goldsky Back-Office Reconciliation Pack (`chain_id: 97`)

This directory contains the production-ready Goldsky Turbo Pipeline configuration (`pipeline.yaml`) for streaming authorized decrypted ERC-7984 transfer records from BNB Smart Chain Testnet (`Chain ID 97`) into an institutional back-office ledger or compliance database.

## Delegation & Reconciliation Model (Explicit Scope)
1. **On-chain privacy stays intact:** Every `cUSDCMock` and `cWBNBMock` transfer emits only an encrypted `euint64` handle on BSC Testnet.
2. **Zero-fund delegate key:** Create a dedicated EOA that holds **no funds** and never submits transactions — it only signs EIP-712 decryption permits inside Goldsky's Turbo secrets backend.
3. **Dual-Side `IACL` Authorization (Required for Full Reconciliation):**
   - **Vault-side (Contract Delegation):** The Risk Curator calls `CreditVault.delegateTokenViewToBackoffice(cUSDCMock, delegateAddress, expiry)` and `CreditVault.delegateTokenViewToBackoffice(cWBNBMock, delegateAddress, expiry)` (which invokes `FHE.delegateUserDecryption(delegate, token, expiry)` on Chain 97 `ACL` `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36`). Because Zama's `IACL` forbids `contractAddress == msg.sender`, `CreditVault` delegates only external ERC-7984 token views (`cUSDCMock` and `cWBNBMock`), never internal `CreditVault` storage handles.
   - **Holder-side (EOA Delegation):** Each participating holder (`LP`, `Borrower`, `Keeper`) who wants their wallet-side transfers decrypted by the back-office pipeline must independently authorize `delegateAddress` per token contract on Chain 97 `ACL`:
     ```solidity
     IACL(0x9Adac873Ae2f737AF011f0778305Cff0B220ac36).delegateForUserDecryption(
         delegateAddress,
         0xbD875FBC6048461f703691793049Da082CeF9e78, // cUSDCMock
         expiryTimestamp
     );
     ```
     Delegations are time-boxed and revocable anytime via `IACL.revokeDelegationForUserDecryption(delegateAddress, tokenContract)` (or `CreditVault.revokeBackofficeTokenView` for the vault).
4. **Off-Chain Back-Office Ledger Reconciliation:**
   - Goldsky's `zama.decrypted_transfers` dataset streams **decrypted ERC-7984 token transfer records** (`transaction_hash`, `token_address`, `from_address`, `to_address`, `amount_handle`, `zama_amount`, `zama_delegator`, `zama_error`).
   - Your back-office ETL joins these decrypted transfer rows on `transaction_hash` against public `CreditVault` lifecycle events (`LiquidityDeposited`, `LiquidityWithdrawn`, `CollateralSupplied`, `BorrowExecuted`, `DebtRepaid`, `LiquidationAttempted`) to classify each movement (LP inflow/outflow, borrow draw, repayment, or liquidation settlement) into a full audit-ready sub-ledger.
5. **Deploy Pipeline:**
   ```bash
   goldsky secret create --name BASALT_DELEGATE_PRIVATE_KEY \
     --value '{"type":"turbo","value":"0x<ZERO_FUND_DELEGATE_PRIVATE_KEY>"}'
   goldsky turbo apply goldsky/pipeline.yaml
   ```
   *(BSC Testnet `chain_id: 97` does not require a Zama relayer API key. On BNB Mainnet in Q1 2027, add `relayer_api_key: ZAMA_RELAYER_API_KEY` under `secrets`.)*
