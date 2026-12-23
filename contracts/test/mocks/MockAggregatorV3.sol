// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {IAggregatorV3} from "../../src/interfaces/IAggregatorV3.sol";

/// @notice Local Foundry test helper simulating BSC Testnet Chainlink BNB/USD (8 decimals).
contract MockAggregatorV3 is IAggregatorV3 {
    uint8 public override decimals;
    string public override description;
    int256 public answer;
    uint256 public updatedAt;
    uint80 public roundId;
    uint80 public answeredInRound;

    constructor(uint8 decimals_, string memory description_, int256 initialAnswer_) {
        decimals = decimals_;
        description = description_;
        answer = initialAnswer_;
        updatedAt = block.timestamp;
        roundId = 1;
        answeredInRound = 1;
    }

    function setPrice(int256 newAnswer) external {
        answer = newAnswer;
        updatedAt = block.timestamp;
        roundId++;
        answeredInRound = roundId;
    }

    function setUpdatedAt(uint256 newUpdatedAt) external {
        updatedAt = newUpdatedAt;
    }

    function setRoundData(uint80 newRoundId, uint80 newAnsweredInRound, uint256 newUpdatedAt) external {
        roundId = newRoundId;
        answeredInRound = newAnsweredInRound;
        updatedAt = newUpdatedAt;
    }

    function latestRoundData()
        external
        view
        override
        returns (uint80, int256, uint256, uint256, uint80)
    {
        return (roundId, answer, updatedAt, updatedAt, answeredInRound);
    }
}
