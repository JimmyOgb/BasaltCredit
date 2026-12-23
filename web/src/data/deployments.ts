// Auto-generated from evidence/phase2/DEPLOYMENTS.json — 100% live Chain 97 receipts (zero private keys).
export const DEPLOYMENTS = {
  "protocol": "BasaltCredit",
  "phase": "Phase 2 — Live BSC Testnet Deployment, Sourcify Verification & Multi-Party KMS Proofs",
  "generatedAtUtc": "2026-12-23T01:16:28.335Z",
  "network": {
    "name": "BNB Smart Chain Testnet",
    "chainId": 97,
    "rpcUrl": "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
    "relayerUrl": "https://relayer.testnet.zama.org",
    "explorerBaseUrl": "https://testnet.bscscan.com"
  },
  "canonicalChain97": {
    "chainId": 97,
    "usdcMock": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
    "cUsdcMock": "0xbD875FBC6048461f703691793049Da082CeF9e78",
    "chainlinkBnbUsd": "0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526",
    "acl": "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
    "fhevmExecutor": "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
    "kmsVerifier": "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
    "inputVerifier": "0xDd378841F0125656b97818d9d371e1027Df4c424",
    "hcuLimit": "0x7bDfa66E82659de3e47C6bc69E97B82f7142441E",
    "wrappersRegistry": "0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43",
    "relayerUrl": "https://relayer.testnet.zama.org"
  },
  "deployedContracts": {
    "WBNBMock": {
      "address": "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
      "txHash": "0x99fc2ccfbc99d960136bae8caf949348e7e747280b3caa8cf127c3f186c3a28a",
      "blockNumber": 150060589,
      "gasUsed": 524315,
      "sourcifyMatch": "exact_match",
      "sourcifyUrl": "https://repo.sourcify.dev/97/0x87d4A1669336882e3355b83f953Ad3B8b944c908"
    },
    "cWBNBMock": {
      "address": "0xa27e390CC82793911D805D4cB3E0c50F2117C77A",
      "txHash": "0x7497762a7cec4de21c64b9cedc668e243ded39b64b72d27d2951064ffed4f15d",
      "blockNumber": 150060590,
      "gasUsed": 2628456,
      "sourcifyMatch": "exact_match",
      "sourcifyUrl": "https://repo.sourcify.dev/97/0xa27e390CC82793911D805D4cB3E0c50F2117C77A"
    },
    "PriceOracleRouter": {
      "address": "0xf5774466050417568605389711f808E1ff766d7D",
      "txHash": "0x225417a94c1cbeb83998f8833f3286d964947e175c62a4e9f757cdded8b7edac",
      "blockNumber": 150060590,
      "gasUsed": 632647,
      "sourcifyMatch": "exact_match",
      "sourcifyUrl": "https://repo.sourcify.dev/97/0xf5774466050417568605389711f808E1ff766d7D"
    },
    "CreditVault": {
      "address": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "txHash": "0x998b01a92d7ada559106836e204568c230b3696991aab4c84f967d199bc8a813",
      "blockNumber": 150060591,
      "gasUsed": 4282726,
      "sourcifyMatch": "exact_match",
      "sourcifyUrl": "https://repo.sourcify.dev/97/0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb"
    }
  },
  "seededActorsPublic": {
    "curator": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
    "lp": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
    "borrower1": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
    "borrower2": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
    "keeper": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
    "verifier": "0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09"
  },
  "oracleVerification": {
    "initialChainlinkPriceCents": 45538,
    "initialChainlinkPriceUsd": "455.38",
    "initialIsShocked": false,
    "shockAppliedPriceCents": 22000,
    "clearPriceShockTx": {
      "txHash": "0x96835b676cf9de32387729de5427745a85fb6462d2ecc78d049377c01da339d9",
      "blockNumber": 150062294,
      "gasUsed": 24686
    },
    "finalChainlinkPriceCents": 45538,
    "finalChainlinkPriceUsd": "455.38",
    "finalIsShocked": false,
    "finalUpdatedAt": 1797988044
  },
  "liquidationComparison": {
    "healthyProbeSilentZero": {
      "nonce": 1,
      "txHash": "0x09b79fb34a294059fdd0e542fb0062011a4c9286073df9ee3fd18dcaf7c8b0b6",
      "blockNumber": 150062136,
      "gasUsed": 1799915,
      "status": "success",
      "priceCents": 45538,
      "liquidationTriggeredHandle": "0x86b2a72784d3398e32fe4ba3c5c33a5f20e19df243ff00000000000000610000",
      "liquidationTriggeredClear": false,
      "keeperCusdcBalanceClear": "10000000000",
      "keeperCwbnbBalanceClear": "0"
    },
    "postShockRealLiquidation": {
      "nonce": 2,
      "txHash": "0x68fc454188e2ad147bf85af52034da7a3955a20b275ee2051758e59e8f0fd534",
      "blockNumber": 150062282,
      "gasUsed": 1737121,
      "status": "success",
      "priceCents": 22000,
      "expectedSeizedCwbnb": "4772727",
      "liquidationTriggeredHandle": "0x3a40424b2bc5cd36362bd3254629db08e953a8d10bff00000000000000610000",
      "liquidationTriggeredClear": true,
      "keeperCusdcDeltaMicro": "-1000000000",
      "keeperCwbnbSeizedMicro": "4772727"
    }
  },
  "onChainKmsBreachProof": {
    "checkId": "0x3a0936001d1d324894345e61667841aa1a3d86c6450dc8d6aab16d95742394ec",
    "isUnderwaterHandle": "0x6c6075daa2f8b95b2ba0df1e408caeb866ec9c123cff00000000000000610000",
    "isUnderwaterClear": true,
    "requestTxHash": "0xebd811c9fbcd8bc9b91266399ad057438fc266c6b9ebdbc571aef1bc5e4bbb52",
    "requestBlockNumber": 150062199,
    "verifyTxHash": "0x56f74484c26c2922ea1a45d153d18e7a0239d7f6164da7352f143c01cdea503a",
    "verifyBlockNumber": 150062247,
    "verifyGasUsed": 389969
  },
  "handlesSnapshot": {
    "poolLiquidity": "0x5555afeaa6622fb8633e5519b3ab366b872452dd7fff00000000000000610500",
    "totalLpDeposits": "0x355feef952644a08fbf0b31aa62c2c8cfd672d0a83ff00000000000000610500",
    "totalCollateral": "0x7fc19d005bd0399612dc59cdbf8fb5c8c928517504ff00000000000000610500",
    "totalDebt": "0x1ffea9ce9a5158706541113a8787cc40303dc6b331ff00000000000000610500",
    "lpBalance": "0x2ef81e158f5e7f63a43865d8aa31b0ce36f6083fc0ff00000000000000610500",
    "borrower1Collateral": "0x494ff89edd56d8c5ffadadbee666d22573655bb5b5ff00000000000000610500",
    "borrower1Debt": "0xe4f952cfe93612594799256fca5894888774738026ff00000000000000610500",
    "borrower1MaxCreditLine": "0x4e6edf9d84decd54cf140bf992553898f30939b9e7ff00000000000000610500",
    "borrower2Collateral": "0xed038b490ee01a387d5626c72c961b75cffc253e2eff00000000000000610500",
    "borrower2Debt": "0xb6a6e63e9ca1192861fabc142016939149d407ef83ff00000000000000610500",
    "borrower2MaxCreditLine": "0xcea6e5e22ebb4f32a3255c753038603082a8dff43aff00000000000000610500",
    "liquidation1Triggered": "0x86b2a72784d3398e32fe4ba3c5c33a5f20e19df243ff00000000000000610000",
    "liquidation2Triggered": "0x3a40424b2bc5cd36362bd3254629db08e953a8d10bff00000000000000610000",
    "passport1LpMin10k": "0x1d8755b07387e16bb0c9bbda2b7f3d0e6ee97d27b0ff00000000000000610000",
    "passport2Borrower1Solvency150x": "0x669e2c4ed2780ce01c93aefa269b152fff4f850fa2ff00000000000000610000"
  },
  "authorizedKmsDecryptions": {
    "curator": {
      "poolLiquidityMicro": "22000000000",
      "totalLpDepositsMicro": "25000000000",
      "totalCollateralMicro": "15227273",
      "totalDebtMicro": "3000000000",
      "borrower1MaxCreditLineMicro": "10000000000",
      "borrower1MaxLtvBps": "7500",
      "borrower1LiqThresholdBps": "8500",
      "borrower2MaxCreditLineMicro": "2000000000",
      "liquidation1Triggered": false,
      "liquidation2Triggered": true
    },
    "lp": {
      "vaultLpBalanceMicro": "25000000000",
      "walletCusdcBalanceMicro": "25000000000"
    },
    "borrower1": {
      "postLiquidationCollateralMicro": "5227273",
      "postLiquidationDebtMicro": "1500000000",
      "borrow1Approved": true,
      "walletCusdcBalanceMicro": "2500000000"
    },
    "borrower2": {
      "collateralMicro": "10000000",
      "debtMicro": "1500000000",
      "borrow2WithinCeilingApproved": true,
      "borrow3OverCeilingApproved": false,
      "walletCusdcBalanceMicro": "1500000000"
    },
    "keeper": {
      "preShockCusdcBalanceMicro": "10000000000",
      "preShockCwbnbBalanceMicro": "0",
      "postShockCusdcBalanceMicro": "9000000000",
      "postShockCwbnbBalanceMicro": "4772727",
      "expectedSeizedCwbnbMicro": "4772727"
    },
    "verifier": {
      "passport1LpMin10kId": 1,
      "passport1LpMin10kHandle": "0x1d8755b07387e16bb0c9bbda2b7f3d0e6ee97d27b0ff00000000000000610000",
      "passport1LpMin10kPassed": true,
      "passport2Borrower1Solvency150xId": 2,
      "passport2Borrower1Solvency150xHandle": "0x669e2c4ed2780ce01c93aefa269b152fff4f850fa2ff00000000000000610000",
      "passport2Borrower1Solvency150xPassed": true
    }
  },
  "aclDeniedProbes": [
    {
      "probe": "Borrower1 decrypts own Curator-set maxCreditLine (Oblivious Underwriting)",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "handle": "0x4e6edf9d84decd54cf140bf992553898f30939b9e7ff00000000000000610500",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921 is not entitled to decrypt encrypted value 0x4e6edf9d84decd54cf140bf992553898f30939b9e7ff00000000000000610500 on contract 0x5831aecFFf602ED9f711F54AA"
    },
    {
      "probe": "Keeper decrypts Borrower1 collateral (Anti-Hunting Opacity)",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "handle": "0x494ff89edd56d8c5ffadadbee666d22573655bb5b5ff00000000000000610500",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB is not entitled to decrypt encrypted value 0x494ff89edd56d8c5ffadadbee666d22573655bb5b5ff00000000000000610500 on contract 0x5831aecFFf602ED9f711F54AA"
    },
    {
      "probe": "Keeper decrypts Borrower1 debt (Anti-Hunting Opacity)",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "handle": "0xe4f952cfe93612594799256fca5894888774738026ff00000000000000610500",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB is not entitled to decrypt encrypted value 0xe4f952cfe93612594799256fca5894888774738026ff00000000000000610500 on contract 0x5831aecFFf602ED9f711F54AA"
    },
    {
      "probe": "Keeper decrypts liquidationTriggered[1] healthy probe outcome",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "handle": "0x86b2a72784d3398e32fe4ba3c5c33a5f20e19df243ff00000000000000610000",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB is not entitled to decrypt encrypted value 0x86b2a72784d3398e32fe4ba3c5c33a5f20e19df243ff00000000000000610000 on contract 0x5831aecFFf602ED9f711F54AA"
    },
    {
      "probe": "Verifier decrypts Borrower1 collateral despite holding Solvency Passport #2",
      "actor": "Verifier",
      "actorAddress": "0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09",
      "handle": "0x494ff89edd56d8c5ffadadbee666d22573655bb5b5ff00000000000000610500",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09 is not entitled to decrypt encrypted value 0x494ff89edd56d8c5ffadadbee666d22573655bb5b5ff00000000000000610500 on contract 0x5831aecFFf602ED9f711F54AA"
    },
    {
      "probe": "Verifier decrypts LP balance despite holding Position Passport #1",
      "actor": "Verifier",
      "actorAddress": "0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09",
      "handle": "0x2ef81e158f5e7f63a43865d8aa31b0ce36f6083fc0ff00000000000000610500",
      "contractAddress": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "aclPersistAllowed": false,
      "kmsRejected": true,
      "errorName": "NotEntitledError",
      "errorMessage": "Account 0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09 is not entitled to decrypt encrypted value 0x2ef81e158f5e7f63a43865d8aa31b0ce36f6083fc0ff00000000000000610500 on contract 0x5831aecFFf602ED9f711F54AA"
    }
  ],
  "transactions": [
    {
      "step": 1,
      "label": "Fund LP gas (0.01 tBNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "functionName": "transfer",
      "txHash": "0x0cfb4e96b29644a84f5ff7f0acc3fbebad25892781ec0d579ea6dcb9a24d0bdb",
      "blockNumber": 150061383,
      "gasUsed": 21000,
      "status": "success"
    },
    {
      "step": 2,
      "label": "Fund Borrower1 gas (0.015 tBNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "functionName": "transfer",
      "txHash": "0x81f2299827e20e32ddfd231fa656348748475130587a977ecc5ed4e9afb68ddb",
      "blockNumber": 150061392,
      "gasUsed": 21000,
      "status": "success"
    },
    {
      "step": 3,
      "label": "Fund Borrower2 gas (0.012 tBNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "functionName": "transfer",
      "txHash": "0xb181bf8e6ec80828f3619b6d1a0b3ddd8384930229cae6b4fcc8aa14bfb12566",
      "blockNumber": 150061400,
      "gasUsed": 21000,
      "status": "success"
    },
    {
      "step": 4,
      "label": "Fund Keeper gas (0.016 tBNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "functionName": "transfer",
      "txHash": "0x0b1fa9a2812839c570129826c582cdfa2986801b191980bd6315c62aab1cc517",
      "blockNumber": 150061404,
      "gasUsed": 21000,
      "status": "success"
    },
    {
      "step": 5,
      "label": "Fund Verifier gas (0.002 tBNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x4cFf1cB6C401d0dDE1880761B1486Ad1624A9c09",
      "functionName": "transfer",
      "txHash": "0xccb7c574ec083cde662bb7ef6051304b58010c30b2d72fdf3f77fe8a411cd899",
      "blockNumber": 150061408,
      "gasUsed": 21000,
      "status": "success"
    },
    {
      "step": 6,
      "label": "Curator setDefaultRiskProfile ($50k / 75% / 85%)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "setDefaultRiskProfile",
      "txHash": "0x7c588be5dbcafcfb030cdcb33577325ef7426c778f977a348962aaeb868a15d4",
      "blockNumber": 150061662,
      "gasUsed": 703352,
      "status": "success"
    },
    {
      "step": 7,
      "label": "Curator setBorrowerRiskProfile(Borrower1: $10k / 75% / 85%)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "setBorrowerRiskProfile",
      "txHash": "0xcfcb9f055c4b90074f963c9d8a39b75f272cdcc8947d4ad5229ec7229b699cb7",
      "blockNumber": 150061692,
      "gasUsed": 639228,
      "status": "success"
    },
    {
      "step": 8,
      "label": "Curator setBorrowerRiskProfile(Borrower2: $2k / 75% / 85%)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "setBorrowerRiskProfile",
      "txHash": "0xb636d0972717340862be0b32c70b4ecc89f802b348f37daefe7495e88fc19dbb",
      "blockNumber": 150061723,
      "gasUsed": 639180,
      "status": "success"
    },
    {
      "step": 9,
      "label": "LP mint 50,000 USDCMock",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
      "functionName": "mint",
      "txHash": "0xba891d340329b788f677397afe135802521bf48cf96f74c98267017c548f0898",
      "blockNumber": 150061728,
      "gasUsed": 52587,
      "status": "success"
    },
    {
      "step": 10,
      "label": "LP approve cUSDCMock",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
      "functionName": "approve",
      "txHash": "0x684530aa3f55ae6d50047d7fd05737003833ac04839c49e6ebf2ef55c3233aa3",
      "blockNumber": 150061732,
      "gasUsed": 46904,
      "status": "success"
    },
    {
      "step": 11,
      "label": "LP wrap 50,000 USDCMock -> cUSDCMock",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0xbD875FBC6048461f703691793049Da082CeF9e78",
      "functionName": "wrap",
      "txHash": "0x5d1d568a37e2b5d092a70d2d827c9f3c03539f1b9ac7c7d0eb3f73e3889cd9b6",
      "blockNumber": 150061737,
      "gasUsed": 374973,
      "status": "success"
    },
    {
      "step": 12,
      "label": "LP setOperator(CreditVault) on cUSDCMock",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0xbD875FBC6048461f703691793049Da082CeF9e78",
      "functionName": "setOperator",
      "txHash": "0xe146e9e407f4a8710755c6e4a70ba5bc28089c88db19277e97f876746aa91362",
      "blockNumber": 150061742,
      "gasUsed": 51210,
      "status": "success"
    },
    {
      "step": 13,
      "label": "LP depositLP(25,000 cUSDCMock)",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "depositLP",
      "txHash": "0x0f697c820e76f97e1438256ee93dd1cd5eccea626116089303c5aa19da1c9d1b",
      "blockNumber": 150061779,
      "gasUsed": 861795,
      "status": "success"
    },
    {
      "step": 14,
      "label": "LP proveMinPosition(>= $10,000, Verifier) [Passport #1]",
      "actor": "LP",
      "actorAddress": "0xC38aD0F0f0BCA393cbab6354b405CD922F099f96",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "proveMinPosition",
      "txHash": "0xcb02e7ff49c3ebabdae424912902a092e1284e2d8b118848d88811382a7e9f6f",
      "blockNumber": 150061784,
      "gasUsed": 286359,
      "status": "success"
    },
    {
      "step": 15,
      "label": "Borrower1 mint 10 WBNBMock",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
      "functionName": "mint",
      "txHash": "0xeb6c30ed76f2e1c33ac9c597fc76bfa3d0c0a6af6a8c755368d0add77f6fc90c",
      "blockNumber": 150061796,
      "gasUsed": 68405,
      "status": "success"
    },
    {
      "step": 16,
      "label": "Borrower1 approve cWBNBMock",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
      "functionName": "approve",
      "txHash": "0x7377b034135a2f838e8096f66c1824e455835d3281ff374acbe739fbd9662edb",
      "blockNumber": 150061801,
      "gasUsed": 46330,
      "status": "success"
    },
    {
      "step": 17,
      "label": "Borrower1 wrap 10 WBNBMock -> cWBNBMock",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0xa27e390CC82793911D805D4cB3E0c50F2117C77A",
      "functionName": "wrap",
      "txHash": "0x51278201dbe55c7205fa3b4f7967dad8add32287e54160229c8549354bc61e4d",
      "blockNumber": 150061806,
      "gasUsed": 358526,
      "status": "success"
    },
    {
      "step": 18,
      "label": "Borrower1 setOperator(CreditVault) on cWBNBMock",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0xa27e390CC82793911D805D4cB3E0c50F2117C77A",
      "functionName": "setOperator",
      "txHash": "0x7bc64707ba88be370146995257b8c2ddbc04c05e6ed309292307bf37b3ccb848",
      "blockNumber": 150061811,
      "gasUsed": 46217,
      "status": "success"
    },
    {
      "step": 19,
      "label": "Borrower1 supplyCollateral(10 cWBNBMock)",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "supplyCollateral",
      "txHash": "0x2209e48e7dd2f3f4f1fb790b289c85b3011e3367cd71ec47a5487823780499e5",
      "blockNumber": 150061856,
      "gasUsed": 823344,
      "status": "success"
    },
    {
      "step": 20,
      "label": "Borrower1 borrow(2,500 cUSDCMock) [Healthy]",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "borrow",
      "txHash": "0xea3cc0d3cf35bef34c49759070e7b925895d12836cabb910e5c9db731d0e03c5",
      "blockNumber": 150061885,
      "gasUsed": 1282758,
      "status": "success"
    },
    {
      "step": 21,
      "label": "Borrower1 proveSolvencyThreshold(>= 1.50x, Verifier) [Passport #2]",
      "actor": "Borrower1",
      "actorAddress": "0x5EA08d7B1e75C3A98Ea2126C3a13a93bc349F921",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "proveSolvencyThreshold",
      "txHash": "0xaea0cb56fb6e57e9bafae111b21773291db65b90f585922389b295f6d07e645e",
      "blockNumber": 150061896,
      "gasUsed": 373470,
      "status": "success"
    },
    {
      "step": 22,
      "label": "Borrower2 mint 10 WBNBMock",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
      "functionName": "mint",
      "txHash": "0x0511a1e4a6c7d5d26215104233d1e8c29958f1b1c3c08b0ab082ed31697273ab",
      "blockNumber": 150061904,
      "gasUsed": 51305,
      "status": "success"
    },
    {
      "step": 23,
      "label": "Borrower2 approve cWBNBMock",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0x87d4A1669336882e3355b83f953Ad3B8b944c908",
      "functionName": "approve",
      "txHash": "0xe4717e0104ca855572c6de45d261e3e78c1db89eeb64d858cbfd9b6b13c81c16",
      "blockNumber": 150061911,
      "gasUsed": 46330,
      "status": "success"
    },
    {
      "step": 24,
      "label": "Borrower2 wrap 10 WBNBMock -> cWBNBMock",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0xa27e390CC82793911D805D4cB3E0c50F2117C77A",
      "functionName": "wrap",
      "txHash": "0xf7b33bcb1e5e98ed0263c60829ee9a29e9e665fde9f2149356c577f61a917abc",
      "blockNumber": 150061916,
      "gasUsed": 370775,
      "status": "success"
    },
    {
      "step": 25,
      "label": "Borrower2 setOperator(CreditVault) on cWBNBMock",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0xa27e390CC82793911D805D4cB3E0c50F2117C77A",
      "functionName": "setOperator",
      "txHash": "0x7b8321d7b6e69ebe48b2f8564f41cd7308e403b992e9640b6b4549354e49215b",
      "blockNumber": 150061921,
      "gasUsed": 46217,
      "status": "success"
    },
    {
      "step": 26,
      "label": "Borrower2 supplyCollateral(10 cWBNBMock)",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "supplyCollateral",
      "txHash": "0xe103a081bdc19aaf33c4b35a43ea94800269355d6c81df6105eeac9433fead48",
      "blockNumber": 150061968,
      "gasUsed": 823856,
      "status": "success"
    },
    {
      "step": 27,
      "label": "Borrower2 borrow(1,500 cUSDCMock) [Within Hidden Ceiling]",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "borrow",
      "txHash": "0xefa8e0a7964b557a518ca5115cbeec03b09f17f566b58f49ccde1d3909badec0",
      "blockNumber": 150062008,
      "gasUsed": 1290050,
      "status": "success"
    },
    {
      "step": 28,
      "label": "Borrower2 borrow(1,000 cUSDCMock) [Over Hidden $2k Ceiling -> Silent Zero]",
      "actor": "Borrower2",
      "actorAddress": "0xB0363A1cC9AD94A04d1f9378D20d1b8E57dae206",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "borrow",
      "txHash": "0xd35773854364adb6020d8a7ebdf40e61dd3d93f81db3d658463cb53eb1cf8547",
      "blockNumber": 150062042,
      "gasUsed": 1232726,
      "status": "success"
    },
    {
      "step": 29,
      "label": "Keeper mint 10,000 USDCMock",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
      "functionName": "mint",
      "txHash": "0x4ff3bb81e364bdda28f98ae37c3c2aa9f7ae79b026f3911938121d6f2a3e3d59",
      "blockNumber": 150062056,
      "gasUsed": 52587,
      "status": "success"
    },
    {
      "step": 30,
      "label": "Keeper approve cUSDCMock",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC",
      "functionName": "approve",
      "txHash": "0x54a0579ba3b79ac6a5e1a2b1aa70ea7a22124c796d939cfce780f7922d9f2f0d",
      "blockNumber": 150062061,
      "gasUsed": 46904,
      "status": "success"
    },
    {
      "step": 31,
      "label": "Keeper wrap 10,000 USDCMock -> cUSDCMock",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0xbD875FBC6048461f703691793049Da082CeF9e78",
      "functionName": "wrap",
      "txHash": "0x24a787c05f26d46533e841024a6767102181dd5e7784bcbf62b4b31e9085abaf",
      "blockNumber": 150062080,
      "gasUsed": 374973,
      "status": "success"
    },
    {
      "step": 32,
      "label": "Keeper setOperator(CreditVault) on cUSDCMock",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0xbD875FBC6048461f703691793049Da082CeF9e78",
      "functionName": "setOperator",
      "txHash": "0x9782ee5d149302e59364cc478b621723f655682e0ca3ffdeca229a6070d8b1c2",
      "blockNumber": 150062087,
      "gasUsed": 51210,
      "status": "success"
    },
    {
      "step": 33,
      "label": "Keeper liquidate(Borrower1, $2,500 cap) [HEALTHY PROBE -> Silent Zero]",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "liquidate",
      "txHash": "0x09b79fb34a294059fdd0e542fb0062011a4c9286073df9ee3fd18dcaf7c8b0b6",
      "blockNumber": 150062136,
      "gasUsed": 1799915,
      "status": "success"
    },
    {
      "step": 34,
      "label": "Curator setPriceShock($220.00 / BNB)",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0xf5774466050417568605389711f808E1ff766d7D",
      "functionName": "setPriceShock",
      "txHash": "0x6fcff002f64af3dd2ea3651e7cf000047e2df5e096d2c254cea11ff0347191f2",
      "blockNumber": 150062194,
      "gasUsed": 47218,
      "status": "success"
    },
    {
      "step": 35,
      "label": "Curator requestBreachCheck(Borrower1) [1-Bit KMS Public Proof]",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "requestBreachCheck",
      "txHash": "0xebd811c9fbcd8bc9b91266399ad057438fc266c6b9ebdbc571aef1bc5e4bbb52",
      "blockNumber": 150062199,
      "gasUsed": 299240,
      "status": "success"
    },
    {
      "step": 36,
      "label": "Curator verifyBreachCheck(checkId, true, kmsProof) [FHE.checkSignatures]",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "verifyBreachCheck",
      "txHash": "0x56f74484c26c2922ea1a45d153d18e7a0239d7f6164da7352f143c01cdea503a",
      "blockNumber": 150062247,
      "gasUsed": 389969,
      "status": "success"
    },
    {
      "step": 37,
      "label": "Keeper liquidate(Borrower1, $1,000 cap) [POST-SHOCK REAL LIQUIDATION]",
      "actor": "Keeper",
      "actorAddress": "0xCdFe5C9A91e72B241f7Bb3413Cdc4Ca897Ae64dB",
      "contract": "0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb",
      "functionName": "liquidate",
      "txHash": "0x68fc454188e2ad147bf85af52034da7a3955a20b275ee2051758e59e8f0fd534",
      "blockNumber": 150062282,
      "gasUsed": 1737121,
      "status": "success"
    },
    {
      "step": 38,
      "label": "Curator clearPriceShock() [Restore Live Chainlink BNB/USD]",
      "actor": "Curator",
      "actorAddress": "0xE4220c4b71877bb94EB173f467ef5c5557017085",
      "contract": "0xf5774466050417568605389711f808E1ff766d7D",
      "functionName": "clearPriceShock",
      "txHash": "0x96835b676cf9de32387729de5427745a85fb6462d2ecc78d049377c01da339d9",
      "blockNumber": 150062294,
      "gasUsed": 24686,
      "status": "success"
    }
  ],
  "deployerRemainingTbnb": "0.044083983"
} as const;

export const ADDRESSES = {
  chainId: 97,
  rpcUrl: process.env.NEXT_PUBLIC_BSC_TESTNET_RPC_URL || DEPLOYMENTS.network.rpcUrl,
  relayerUrl: process.env.NEXT_PUBLIC_ZAMA_RELAYER_URL || DEPLOYMENTS.network.relayerUrl,
  usdcMock: (process.env.NEXT_PUBLIC_USDC_MOCK_ADDRESS || DEPLOYMENTS.canonicalChain97.usdcMock) as `0x${string}`,
  cUsdcMock: (process.env.NEXT_PUBLIC_CUSDC_MOCK_ADDRESS || DEPLOYMENTS.canonicalChain97.cUsdcMock) as `0x${string}`,
  chainlinkBnbUsd: (process.env.NEXT_PUBLIC_CHAINLINK_BNB_USD_ADDRESS || DEPLOYMENTS.canonicalChain97.chainlinkBnbUsd) as `0x${string}`,
  acl: DEPLOYMENTS.canonicalChain97.acl as `0x${string}`,
  wbnbMock: (process.env.NEXT_PUBLIC_WBNB_MOCK_ADDRESS || DEPLOYMENTS.deployedContracts.WBNBMock.address) as `0x${string}`,
  cWbnbMock: (process.env.NEXT_PUBLIC_CWBNB_MOCK_ADDRESS || DEPLOYMENTS.deployedContracts.cWBNBMock.address) as `0x${string}`,
  oracleRouter: (process.env.NEXT_PUBLIC_ORACLE_ROUTER_ADDRESS || DEPLOYMENTS.deployedContracts.PriceOracleRouter.address) as `0x${string}`,
  creditVault: (process.env.NEXT_PUBLIC_CREDIT_VAULT_ADDRESS || DEPLOYMENTS.deployedContracts.CreditVault.address) as `0x${string}`,
} as const;

// Measured isolated single-call HCU metrics from Phase 1A Foundry suite (@fhevm/forge@0.14.2)
// vs. live Chain 97 HCULimit caps (20,000,000 global tx HCU / 5,000,000 sequential depth HCU)
export const HCU_BENCHMARKS = [
  { op: "setBorrowerRiskProfile", txHcu: 830_000, depthHcu: 368_000, txPct: 4.2, depthPct: 7.4 },
  { op: "depositLP", txHcu: 748_064, depthHcu: 369_000, txPct: 3.7, depthPct: 7.4 },
  { op: "supplyCollateral", txHcu: 886_064, depthHcu: 519_000, txPct: 4.4, depthPct: 10.4 },
  { op: "borrow (with interest)", txHcu: 5_369_032, depthHcu: 2_542_000, txPct: 26.8, depthPct: 50.8 },
  { op: "repay (with interest)", txHcu: 2_902_032, depthHcu: 2_199_000, txPct: 14.5, depthPct: 44.0 },
  { op: "liquidate (healthy / shocked)", txHcu: 7_578_096, depthHcu: 4_058_000, txPct: 37.9, depthPct: 81.2 },
  { op: "proveSolvencyThreshold", txHcu: 2_193_000, depthHcu: 1_828_000, txPct: 11.0, depthPct: 36.6 },
  { op: "proveMinPosition", txHcu: 116_000, depthHcu: 116_000, txPct: 0.6, depthPct: 2.3 },
] as const;
