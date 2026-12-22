// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IAggregatorV3} from "./interfaces/IAggregatorV3.sol";

/// @title PriceOracleRouter
/// @notice Production Chainlink BNB/USD oracle router with an explicitly disclosed Stress-Test Price Shock Market
///         for live BSC Testnet liquidation demos without waiting for real market crashes.
contract PriceOracleRouter {
    uint64 public constant MIN_PRICE_CENTS = 1; // $0.01
    uint64 public constant MAX_PRICE_CENTS = 1_000_000; // $10,000.00

    IAggregatorV3 public immutable chainlinkFeed;
    uint8 public immutable feedDecimals;
    address public curator;
    uint256 public maxStalePeriod;

    bool public stressShockActive;
    uint64 public shockPriceCents;

    event CuratorUpdated(address indexed previousCurator, address indexed newCurator);
    event MaxStalePeriodUpdated(uint256 previousPeriod, uint256 newPeriod);
    event PriceShockSet(uint64 shockPriceCents, uint256 timestamp);
    event PriceShockCleared(uint256 timestamp);

    error OnlyCurator();
    error InvalidAddress();
    error InvalidPrice(uint256 rawPrice);
    error StaleOraclePrice(uint256 updatedAt, uint256 currentTime);
    error InvalidStalePeriod();

    modifier onlyCurator() {
        if (msg.sender != curator) revert OnlyCurator();
        _;
    }

    constructor(address chainlinkFeed_, address curator_, uint256 maxStalePeriod_) {
        if (chainlinkFeed_ == address(0) || curator_ == address(0)) revert InvalidAddress();
        if (maxStalePeriod_ == 0) revert InvalidStalePeriod();

        chainlinkFeed = IAggregatorV3(chainlinkFeed_);
        feedDecimals = IAggregatorV3(chainlinkFeed_).decimals();
        curator = curator_;
        maxStalePeriod = maxStalePeriod_;
    }

    /// @notice Returns the active BNB/USD price in centi-dollars (2 decimals, e.g., $439.36 => 43_936).
    ///         Uses live Chainlink by default; returns shockPriceCents only when Stress-Test Price Shock is active.
    function getPriceCents() external view returns (uint64 priceCents, bool isShocked, uint256 updatedAt) {
        if (stressShockActive) {
            return (shockPriceCents, true, block.timestamp);
        }

        (, int256 answer, , uint256 roundUpdatedAt, ) = chainlinkFeed.latestRoundData();
        if (answer <= 0) revert InvalidPrice(0);
        if (roundUpdatedAt == 0 || block.timestamp > roundUpdatedAt + maxStalePeriod) {
            revert StaleOraclePrice(roundUpdatedAt, block.timestamp);
        }

        uint256 scaled;
        uint256 unsignedAnswer = uint256(answer);
        if (feedDecimals >= 2) {
            scaled = unsignedAnswer / (10 ** (feedDecimals - 2));
        } else {
            scaled = unsignedAnswer * (10 ** (2 - feedDecimals));
        }

        if (scaled < MIN_PRICE_CENTS || scaled > MAX_PRICE_CENTS) {
            revert InvalidPrice(scaled);
        }

        return (uint64(scaled), false, roundUpdatedAt);
    }

    /// @notice Explicitly disclosed Stress-Test Price Shock toggle for deterministic testnet liquidation demos.
    function setPriceShock(uint64 newShockPriceCents) external onlyCurator {
        if (newShockPriceCents < MIN_PRICE_CENTS || newShockPriceCents > MAX_PRICE_CENTS) {
            revert InvalidPrice(newShockPriceCents);
        }
        stressShockActive = true;
        shockPriceCents = newShockPriceCents;
        emit PriceShockSet(newShockPriceCents, block.timestamp);
    }

    /// @notice Clears Stress-Test Price Shock and restores live Chainlink BNB/USD pricing.
    function clearPriceShock() external onlyCurator {
        stressShockActive = false;
        shockPriceCents = 0;
        emit PriceShockCleared(block.timestamp);
    }

    function setMaxStalePeriod(uint256 newMaxStalePeriod) external onlyCurator {
        if (newMaxStalePeriod == 0) revert InvalidStalePeriod();
        uint256 prev = maxStalePeriod;
        maxStalePeriod = newMaxStalePeriod;
        emit MaxStalePeriodUpdated(prev, newMaxStalePeriod);
    }

    function transferCurator(address newCurator) external onlyCurator {
        if (newCurator == address(0)) revert InvalidAddress();
        address prev = curator;
        curator = newCurator;
        emit CuratorUpdated(prev, newCurator);
    }
}
