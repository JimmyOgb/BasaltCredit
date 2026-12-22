// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import {WBNBMock} from "../src/WBNBMock.sol";
import {cWBNBMock} from "../src/cWBNBMock.sol";
import {PriceOracleRouter} from "../src/PriceOracleRouter.sol";
import {CreditVault} from "../src/CreditVault.sol";

/// @title DeployBasaltCredit
/// @notice Deploys BasaltCredit's 4-contract stack to BNB Smart Chain Testnet (Chain ID 97).
///         Run with: forge script script/DeployBasaltCredit.s.sol --rpc-url $BSC_TESTNET_RPC_URL \
///                     --legacy --gas-price 1gwei --broadcast
contract DeployBasaltCredit is Script {
    // Live-verified Chain 97 canonical addresses (Phase 0 & 0.6)
    address public constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;
    address public constant CHAINLINK_BNB_USD = 0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526;

    uint256 public constant MAX_STALE_PERIOD = 1 days;
    uint64 public constant BORROW_APR_BPS = 800; // 8.00% APR
    uint64 public constant LP_YIELD_APR_BPS = 500; // 5.00% APR

    function run() external {
        require(block.chainid == 97, "DeployBasaltCredit: target chain must be BSC Testnet (97)");

        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address curator = vm.addr(deployerKey);

        console2.log("=== Deploying BasaltCredit to BSC Testnet (Chain ID 97) ===");
        console2.log("Curator / Deployer:", curator);

        vm.startBroadcast(deployerKey);

        WBNBMock wbnb = new WBNBMock();
        cWBNBMock cWbnb = new cWBNBMock(IERC20(address(wbnb)));
        PriceOracleRouter oracle = new PriceOracleRouter(CHAINLINK_BNB_USD, curator, MAX_STALE_PERIOD);
        CreditVault vault = new CreditVault(
            CUSDC_MOCK,
            address(cWbnb),
            address(oracle),
            curator,
            BORROW_APR_BPS,
            LP_YIELD_APR_BPS
        );

        vm.stopBroadcast();

        console2.log("WBNBMock:          ", address(wbnb));
        console2.log("cWBNBMock:         ", address(cWbnb));
        console2.log("PriceOracleRouter: ", address(oracle));
        console2.log("CreditVault:       ", address(vault));
    }
}
