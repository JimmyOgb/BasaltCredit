import { createPublicClient, fallback, http, type Address, type Hex } from "viem";
import { bscTestnet } from "viem/chains";
import { ADDRESSES } from "@/data/deployments";
import {
  ACL_ABI,
  CREDIT_VAULT_ABI,
  ERC20_MOCK_ABI,
  ERC7984_WRAPPER_ABI,
  PRICE_ORACLE_ROUTER_ABI,
} from "@/data/abis";

export const bscTestnetChain = {
  ...bscTestnet,
  rpcUrls: {
    default: { http: [ADDRESSES.rpcUrl] },
  },
};

export const publicClient = createPublicClient({
  chain: bscTestnetChain,
  transport: fallback([
    http(ADDRESSES.rpcUrl, { timeout: 12_000, retryCount: 1 }),
    http("https://bsc-testnet-rpc.publicnode.com", { timeout: 15_000, retryCount: 2 }),
    http("https://data-seed-prebsc-2-s1.bnbchain.org:8545", { timeout: 15_000, retryCount: 1 }),
  ]),
});

export interface LiveOracleSnapshot {
  priceCents: number;
  priceUsd: number;
  isShocked: boolean;
  updatedAt: number;
  blockNumber: number;
}

export interface LiveVaultMetadata {
  curator: Address;
  borrowAprBps: number;
  borrowNonce: number;
  liquidationNonce: number;
  passportNonce: number;
  defaultProfileConfigured: boolean;
}

export interface LivePassportRecord {
  passportId: number;
  subject: Address;
  verifier: Address;
  kind: number;
  threshold: bigint;
  issuedAtBlock: number;
  issuedAtTimestamp: number;
  passedHandle: Hex;
}

export async function fetchLiveOracle(): Promise<LiveOracleSnapshot> {
  const [[priceCents, isShocked, updatedAt], blockNumber] = await Promise.all([
    publicClient.readContract({
      address: ADDRESSES.oracleRouter,
      abi: PRICE_ORACLE_ROUTER_ABI,
      functionName: "getPriceCents",
    }),
    publicClient.getBlockNumber(),
  ]);

  return {
    priceCents: Number(priceCents),
    priceUsd: Number(priceCents) / 100,
    isShocked,
    updatedAt: Number(updatedAt),
    blockNumber: Number(blockNumber),
  };
}

export async function fetchVaultMetadata(): Promise<LiveVaultMetadata> {
  const [curator, borrowAprBps, borrowNonce, liquidationNonce, passportNonce, defProfile] =
    await Promise.all([
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "curator" }),
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "borrowAprBps" }),
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "borrowNonce" }),
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "liquidationNonce" }),
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "passportNonce" }),
      publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "getDefaultRiskProfile" }),
    ]);

  return {
    curator,
    borrowAprBps: Number(borrowAprBps),
    borrowNonce: Number(borrowNonce),
    liquidationNonce: Number(liquidationNonce),
    passportNonce: Number(passportNonce),
    defaultProfileConfigured: defProfile[0],
  };
}

export async function fetchPassportById(passportId: number): Promise<LivePassportRecord | null> {
  if (passportId <= 0) return null;
  const res = await publicClient.readContract({
    address: ADDRESSES.creditVault,
    abi: CREDIT_VAULT_ABI,
    functionName: "getPassport",
    args: [BigInt(passportId)],
  });
  if (!res[0] || res[0] === "0x0000000000000000000000000000000000000000") return null;
  return {
    passportId,
    subject: res[0],
    verifier: res[1],
    kind: Number(res[2]),
    threshold: res[3],
    issuedAtBlock: Number(res[4]),
    issuedAtTimestamp: Number(res[5]),
    passedHandle: res[6],
  };
}

export async function checkAclAllowed(handle: Hex, account: Address): Promise<boolean> {
  return publicClient.readContract({
    address: ADDRESSES.acl,
    abi: ACL_ABI,
    functionName: "persistAllowed",
    args: [handle, account],
  });
}

export async function fetchWalletChainState(account: Address) {
  const [
    tbnbWei,
    usdcBal,
    wbnbBal,
    cUsdcHandle,
    cWbnbHandle,
    isUsdcOp,
    isWbnbOp,
    lpBalHandle,
    position,
    riskProfile,
  ] = await Promise.all([
    publicClient.getBalance({ address: account }),
    publicClient.readContract({ address: ADDRESSES.usdcMock, abi: ERC20_MOCK_ABI, functionName: "balanceOf", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.wbnbMock, abi: ERC20_MOCK_ABI, functionName: "balanceOf", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.cUsdcMock, abi: ERC7984_WRAPPER_ABI, functionName: "confidentialBalanceOf", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.cWbnbMock, abi: ERC7984_WRAPPER_ABI, functionName: "confidentialBalanceOf", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.cUsdcMock, abi: ERC7984_WRAPPER_ABI, functionName: "isOperator", args: [account, ADDRESSES.creditVault] }),
    publicClient.readContract({ address: ADDRESSES.cWbnbMock, abi: ERC7984_WRAPPER_ABI, functionName: "isOperator", args: [account, ADDRESSES.creditVault] }),
    publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "getLpBalance", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "getPosition", args: [account] }),
    publicClient.readContract({ address: ADDRESSES.creditVault, abi: CREDIT_VAULT_ABI, functionName: "getRiskProfile", args: [account] }),
  ]);

  return {
    tbnbWei,
    usdcBal,
    wbnbBal,
    cUsdcHandle,
    cWbnbHandle,
    isUsdcOp,
    isWbnbOp,
    lpBalHandle,
    collateralHandle: position[0],
    debtHandle: position[1],
    lastAccrued: Number(position[2]),
    hasBespokeProfile: riskProfile[0],
    maxCreditLineHandle: riskProfile[1],
  };
}
