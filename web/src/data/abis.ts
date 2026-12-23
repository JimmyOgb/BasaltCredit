export const ERC20_MOCK_ABI = [
  {
    type: "function",
    name: "mint",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export const ERC7984_WRAPPER_ABI = [
  {
    type: "function",
    name: "wrap",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "setOperator",
    stateMutability: "nonpayable",
    inputs: [
      { name: "operator", type: "address" },
      { name: "until", type: "uint48" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "isOperator",
    stateMutability: "view",
    inputs: [
      { name: "holder", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "confidentialBalanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
] as const;

export const PRICE_ORACLE_ROUTER_ABI = [
  {
    type: "function",
    name: "getPriceCents",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "priceCents", type: "uint64" },
      { name: "isShocked", type: "bool" },
      { name: "updatedAt", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "curator",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "stressShockActive",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "setPriceShock",
    stateMutability: "nonpayable",
    inputs: [{ name: "newShockPriceCents", type: "uint64" }],
    outputs: [],
  },
  {
    type: "function",
    name: "clearPriceShock",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
] as const;

export const CREDIT_VAULT_ABI = [
  {
    type: "function",
    name: "curator",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "borrowAprBps",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint64" }],
  },
  {
    type: "function",
    name: "getRealizedInterestPool",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "borrowNonce",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "liquidationNonce",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "passportNonce",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "getPoolLiquidity",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getTotalLpDeposits",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getTotalCollateral",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getTotalDebt",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getLpBalance",
    stateMutability: "view",
    inputs: [{ name: "lp", type: "address" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getPosition",
    stateMutability: "view",
    inputs: [{ name: "borrower", type: "address" }],
    outputs: [
      { name: "collateral", type: "bytes32" },
      { name: "debt", type: "bytes32" },
      { name: "lastAccrued", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "getRiskProfile",
    stateMutability: "view",
    inputs: [{ name: "borrower", type: "address" }],
    outputs: [
      { name: "configured", type: "bool" },
      { name: "maxCreditLine", type: "bytes32" },
      { name: "maxLtvBps", type: "bytes32" },
      { name: "liqThresholdBps", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "getDefaultRiskProfile",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "configured", type: "bool" },
      { name: "maxCreditLine", type: "bytes32" },
      { name: "maxLtvBps", type: "bytes32" },
      { name: "liqThresholdBps", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "getBorrowApproved",
    stateMutability: "view",
    inputs: [{ name: "nonce", type: "uint256" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getLiquidationTriggered",
    stateMutability: "view",
    inputs: [{ name: "nonce", type: "uint256" }],
    outputs: [{ name: "", type: "bytes32" }],
  },
  {
    type: "function",
    name: "getPassport",
    stateMutability: "view",
    inputs: [{ name: "passportId", type: "uint256" }],
    outputs: [
      { name: "subject", type: "address" },
      { name: "verifier", type: "address" },
      { name: "kind", type: "uint8" },
      { name: "threshold", type: "uint64" },
      { name: "issuedAtBlock", type: "uint64" },
      { name: "issuedAtTimestamp", type: "uint64" },
      { name: "passed", type: "bytes32" },
    ],
  },
  {
    type: "function",
    name: "depositLP",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "withdrawLP",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "supplyCollateral",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "withdrawCollateral",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [{ name: "nonce", type: "uint256" }],
  },
  {
    type: "function",
    name: "borrow",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [{ name: "nonce", type: "uint256" }],
  },
  {
    type: "function",
    name: "repay",
    stateMutability: "nonpayable",
    inputs: [
      { name: "encAmount", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "liquidate",
    stateMutability: "nonpayable",
    inputs: [
      { name: "borrower", type: "address" },
      { name: "encRepayCap", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [{ name: "nonce", type: "uint256" }],
  },
  {
    type: "function",
    name: "proveSolvencyThreshold",
    stateMutability: "nonpayable",
    inputs: [
      { name: "minHealthBps", type: "uint64" },
      { name: "verifier", type: "address" },
    ],
    outputs: [{ name: "passportId", type: "uint256" }],
  },
  {
    type: "function",
    name: "proveMinPosition",
    stateMutability: "nonpayable",
    inputs: [
      { name: "minAmount", type: "uint64" },
      { name: "verifier", type: "address" },
    ],
    outputs: [{ name: "passportId", type: "uint256" }],
  },
  {
    type: "function",
    name: "setBorrowerRiskProfile",
    stateMutability: "nonpayable",
    inputs: [
      { name: "borrower", type: "address" },
      { name: "encMaxCreditLine", type: "bytes32" },
      { name: "encMaxLtvBps", type: "bytes32" },
      { name: "encLiqThresholdBps", type: "bytes32" },
      { name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "delegateTokenViewToBackoffice",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "delegate", type: "address" },
      { name: "expirationDate", type: "uint64" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "revokeBackofficeTokenView",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "delegate", type: "address" },
    ],
    outputs: [],
  },
  {
    type: "event",
    name: "BorrowExecuted",
    inputs: [
      { name: "nonce", type: "uint256", indexed: true },
      { name: "borrower", type: "address", indexed: true },
      { name: "priceCents", type: "uint64", indexed: false },
    ],
  },
  {
    type: "event",
    name: "LiquidationAttempted",
    inputs: [
      { name: "nonce", type: "uint256", indexed: true },
      { name: "keeper", type: "address", indexed: true },
      { name: "borrower", type: "address", indexed: true },
      { name: "priceCents", type: "uint64", indexed: false },
      { name: "oracleShocked", type: "bool", indexed: false },
    ],
  },
  {
    type: "event",
    name: "PassportIssued",
    inputs: [
      { name: "passportId", type: "uint256", indexed: true },
      { name: "subject", type: "address", indexed: true },
      { name: "verifier", type: "address", indexed: true },
      { name: "kind", type: "uint8", indexed: false },
      { name: "threshold", type: "uint64", indexed: false },
      { name: "issuedAtBlock", type: "uint64", indexed: false },
      { name: "issuedAtTimestamp", type: "uint64", indexed: false },
    ],
  },
] as const;

export const ACL_ABI = [
  {
    type: "function",
    name: "persistAllowed",
    stateMutability: "view",
    inputs: [
      { name: "handle", type: "bytes32" },
      { name: "account", type: "address" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;
