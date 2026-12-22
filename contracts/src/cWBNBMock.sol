// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC7984} from "@openzeppelin/confidential-contracts/token/ERC7984/ERC7984.sol";
import {ERC7984ERC20Wrapper} from "@openzeppelin/confidential-contracts/token/ERC7984/extensions/ERC7984ERC20Wrapper.sol";

/// @title cWBNBMock
/// @notice Real ERC-7984 confidential wrapper over WBNBMock (6 decimals, rate = 1) on BNB Smart Chain Testnet.
contract cWBNBMock is ERC7984ERC20Wrapper, ZamaBscConfig {
    constructor(IERC20 underlying_)
        ERC7984(
            "Confidential Wrapped BNB (Mock)",
            "cWBNBMock",
            "data:application/json;utf8,{\"name\":\"Confidential Wrapped BNB (Mock)\",\"symbol\":\"cWBNBMock\",\"description\":\"BasaltCredit confidential collateral wrapper over WBNBMock\"}"
        )
        ERC7984ERC20Wrapper(underlying_)
    {}
}
