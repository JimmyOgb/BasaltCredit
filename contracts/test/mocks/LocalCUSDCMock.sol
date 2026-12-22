// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @notice Local Foundry test replica matching Chain 97 USDCMock (6 decimals, 1,000,000 cap).
contract LocalUSDCMock is ERC20 {
    uint256 public constant MAX_MINT = 1_000_000 * 1e6;
    error MintAmountExceedsMax(uint256 requested, uint256 maxAllowed);

    constructor() ERC20("USD Coin (Mock)", "USDCMock") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        if (amount > MAX_MINT) revert MintAmountExceedsMax(amount, MAX_MINT);
        _mint(to, amount);
    }
}

/// @notice Local Foundry test replica matching Chain 97 cUSDCMock (OZ Confidential Contracts 0.5.3 + ZamaBscConfig).
contract LocalCUSDCWrapper is ERC7984ERC20Wrapper, ZamaBscConfig {
    constructor(IERC20 underlying_)
        ERC7984("Confidential USDC (Mock)", "cUSDCMock", "")
        ERC7984ERC20Wrapper(underlying_)
    {}
}
