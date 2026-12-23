// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {Script, console2} from "forge-std/Script.sol";
import {CreditVault} from "../src/CreditVault.sol";

/// @title DeployCreditVaultV3
/// @notice Surgical v3 deployment of `CreditVault` (principal-only `withdrawLP` audit fix) wired to the
///         existing Sourcify-verified Chain 97 `cUSDCMock`, `cWBNBMock`, and `PriceOracleRouter` contracts.
///         Run with: forge script script/DeployCreditVaultV3.s.sol --rpc-url $BSC_TESTNET_RPC_URL \
///                     --legacy --with-gas-price 1000000000 --broadcast
contract DeployCreditVaultV3 is Script {
    // Live-verified Chain 97 canonical & BasaltCredit supporting contracts (no immutable CreditVault references)
    address public constant CUSDC_MOCK = 0xbD875FBC6048461f703691793049Da082CeF9e78;
    address public constant CWBNB_MOCK = 0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73;
    address public constant PRICE_ORACLE_ROUTER = 0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3;

    uint64 public constant BORROW_APR_BPS = 800; // 8.00% APR

    function run() external {
        require(block.chainid == 97, "DeployCreditVaultV3: target chain must be BSC Testnet (97)");

        uint256 deployerKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address curator = vm.addr(deployerKey);

        console2.log("=== Deploying BasaltCredit v3 CreditVault to BSC Testnet (Chain ID 97) ===");
        console2.log("Curator / Deployer:", curator);
        console2.log("Existing cUSDCMock:", CUSDC_MOCK);
        console2.log("Existing cWBNBMock:", CWBNB_MOCK);
        console2.log("Existing Oracle:   ", PRICE_ORACLE_ROUTER);

        vm.startBroadcast(deployerKey);

        CreditVault vault = new CreditVault(
            CUSDC_MOCK,
            CWBNB_MOCK,
            PRICE_ORACLE_ROUTER,
            curator,
            BORROW_APR_BPS
        );

        vm.stopBroadcast();

        console2.log("CreditVault (v3):  ", address(vault));
    }
}
