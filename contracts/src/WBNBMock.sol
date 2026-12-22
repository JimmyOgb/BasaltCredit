// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title WBNBMock
/// @notice Permissionless testnet collateral ERC-20 (6 decimals for 1:1 rate=1 ERC-7984 wrapping into cWBNBMock).
contract WBNBMock is ERC20 {
    uint256 public constant MAX_MINT_PER_CALL = 100_000 * 1e6;

    error MintAmountExceedsMax(uint256 requested, uint256 maxAllowed);

    constructor() ERC20("Wrapped BNB (Mock)", "WBNBMock") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Permissionless testnet faucet mint capped at 100,000 WBNBMock per call.
    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT_PER_CALL) {
            revert MintAmountExceedsMax(amount, MAX_MINT_PER_CALL);
        }
        _mint(to, amount);
    }
}
