/**
 * BasaltCredit — Phase 2 Live BSC Testnet (Chain ID 97) Multi-Party Seeding & KMS Proof Script
 *
 * Security & Secret Hygiene:
 *   - Reads DEPLOYER_PRIVATE_KEY from gitignored `.env`.
 *   - Generates/reads 5 demo wallet keys (LP, Borrower1, Borrower2, Keeper, Verifier) strictly
 *     in gitignored `.env.seeded`.
 *   - NEVER prints private keys or writes them to `evidence/` or any tracked file.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createPublicClient,
  createWalletClient,
  http,
  parseEther,
  formatEther,
  getAddress,
  parseEventLogs,
} from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { bscTestnet as viemBscTestnet } from "viem/chains";
import { ZamaSDK, MemoryStorage, NotEntitledError } from "@zama-fhe/sdk";
import { bscTestnet as zamaBscTestnet } from "@zama-fhe/sdk/chains";
import { node as nodeRelayer } from "@zama-fhe/sdk/node";
import { createConfig } from "@zama-fhe/sdk/viem";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

// ---------------------------------------------------------------------------
// Live-Verified Chain 97 Canonical & Deployed Addresses
// ---------------------------------------------------------------------------
const CANONICAL = {
  chainId: 97,
  usdcMock: getAddress("0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC"),
  cUsdcMock: getAddress("0xbD875FBC6048461f703691793049Da082CeF9e78"),
  chainlinkBnbUsd: getAddress("0x2514895c72f50D8bd4B4F9b1110F0D6bD2c97526"),
  acl: getAddress("0x9Adac873Ae2f737AF011f0778305Cff0B220ac36"),
  fhevmExecutor: getAddress("0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08"),
  kmsVerifier: getAddress("0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB"),
  inputVerifier: getAddress("0xDd378841F0125656b97818d9d371e1027Df4c424"),
  hcuLimit: getAddress("0x7bDfa66E82659de3e47C6bc69E97B82f7142441E"),
  wrappersRegistry: getAddress("0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43"),
  relayerUrl: "https://relayer.testnet.zama.org",
};

const DEPLOYED = {
  wbnbMock: getAddress("0x87d4A1669336882e3355b83f953Ad3B8b944c908"),
  cWbnbMock: getAddress("0xa27e390CC82793911D805D4cB3E0c50F2117C77A"),
  priceOracleRouter: getAddress("0xf5774466050417568605389711f808E1ff766d7D"),
  creditVault: getAddress("0x5831aecFFf602ED9f711F54AA681f2f30982D1Fb"),
};

const DEPLOY_RECEIPTS = {
  WBNBMock: {
    address: DEPLOYED.wbnbMock,
    txHash: "0x99fc2ccfbc99d960136bae8caf949348e7e747280b3caa8cf127c3f186c3a28a",
    blockNumber: 150060589,
    gasUsed: 524315,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.wbnbMock}`,
  },
  cWBNBMock: {
    address: DEPLOYED.cWbnbMock,
    txHash: "0x7497762a7cec4de21c64b9cedc668e243ded39b64b72d27d2951064ffed4f15d",
    blockNumber: 150060590,
    gasUsed: 2628456,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.cWbnbMock}`,
  },
  PriceOracleRouter: {
    address: DEPLOYED.priceOracleRouter,
    txHash: "0x225417a94c1cbeb83998f8833f3286d964947e175c62a4e9f757cdded8b7edac",
    blockNumber: 150060590,
    gasUsed: 632647,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.priceOracleRouter}`,
  },
  CreditVault: {
    address: DEPLOYED.creditVault,
    txHash: "0x998b01a92d7ada559106836e204568c230b3696991aab4c84f967d199bc8a813",
    blockNumber: 150060591,
    gasUsed: 4282726,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.creditVault}`,
  },
};

// ---------------------------------------------------------------------------
// Load ABIs from Foundry artifacts + verified minimal interfaces
// ---------------------------------------------------------------------------
function loadArtifactAbi(relPath) {
  const full = path.join(ROOT_DIR, "contracts", "out", relPath);
  return JSON.parse(fs.readFileSync(full, "utf8")).abi;
}

const ABI = {
  wbnbMock: loadArtifactAbi("WBNBMock.sol/WBNBMock.json"),
  cWbnbMock: loadArtifactAbi("cWBNBMock.sol/cWBNBMock.json"),
  oracle: loadArtifactAbi("PriceOracleRouter.sol/PriceOracleRouter.json"),
  vault: loadArtifactAbi("CreditVault.sol/CreditVault.json"),
  usdcMock: [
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
  ],
  cUsdcMock: [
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
  ],
  acl: [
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
  ],
};

// ---------------------------------------------------------------------------
// Env & Secret Loading (Strictly gitignored .env & .env.seeded)
// ---------------------------------------------------------------------------
function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

function normalizePk(pk) {
  if (!pk) throw new Error("Missing required private key");
  const clean = pk.trim();
  return clean.startsWith("0x") ? clean : `0x${clean}`;
}

function loadOrCreateSeededKeys() {
  const seededPath = path.join(ROOT_DIR, ".env.seeded");
  const required = [
    "LP_PRIVATE_KEY",
    "BORROWER1_PRIVATE_KEY",
    "BORROWER2_PRIVATE_KEY",
    "KEEPER_PRIVATE_KEY",
    "VERIFIER_PRIVATE_KEY",
  ];
  const existing = parseEnvFile(seededPath);
  let changed = false;
  for (const key of required) {
    if (!existing[key]) {
      existing[key] = generatePrivateKey();
      changed = true;
    } else {
      existing[key] = normalizePk(existing[key]);
    }
  }
  if (changed || !fs.existsSync(seededPath)) {
    const lines = [
      "# BasaltCredit Phase 2 Seeded Demo Wallet Keys (BSC Testnet Chain ID 97 ONLY)",
      "# GITIGNORED via .env.* — NEVER commit or copy private keys into evidence/ or tracked files.",
      ...required.map((k) => `${k}=${existing[k]}`),
      "",
    ];
    fs.writeFileSync(seededPath, lines.join("\n"), { mode: 0o600 });
    console.log("Created/updated gitignored .env.seeded with 5 testnet demo wallet keys.");
  } else {
    console.log("Loaded existing 5 testnet demo wallet keys from gitignored .env.seeded.");
  }
  return existing;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const GAS_PRICE = 1_000_000_000n; // 1 gwei legacy on BSC Testnet
const txLog = [];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toJsonSafe(obj) {
  return JSON.parse(
    JSON.stringify(obj, (_, v) => (typeof v === "bigint" ? v.toString() : v))
  );
}

async function main() {
  const rootEnv = parseEnvFile(path.join(ROOT_DIR, ".env"));
  const rpcUrl = rootEnv.BSC_TESTNET_RPC_URL || "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
  const deployerPk = normalizePk(rootEnv.DEPLOYER_PRIVATE_KEY);
  const seededKeys = loadOrCreateSeededKeys();

  const chainWithRpc = {
    ...viemBscTestnet,
    rpcUrls: {
      default: { http: [rpcUrl] },
    },
  };
  const zamaChain = {
    ...zamaBscTestnet,
    network: rpcUrl,
  };

  const publicClient = createPublicClient({
    chain: chainWithRpc,
    transport: http(rpcUrl, { timeout: 60_000, retryCount: 4 }),
  });

  const blockNum = await publicClient.getBlockNumber();
  console.log(`Connected to BSC Testnet (Chain 97) @ block ${blockNum}`);

  // Build isolated Actor contexts (viem WalletClient + ZamaSDK with isolated MemoryStorage)
  function makeActor(name, pk) {
    const account = privateKeyToAccount(pk);
    const walletClient = createWalletClient({
      account,
      chain: chainWithRpc,
      transport: http(rpcUrl, { timeout: 60_000, retryCount: 4 }),
    });
    const config = createConfig({
      chains: [zamaChain],
      publicClient,
      walletClient,
      relayers: {
        [zamaChain.id]: nodeRelayer({ timeout: 180_000 }),
      },
      storage: new MemoryStorage(),
    });
    const sdk = new ZamaSDK(config);
    return { name, address: account.address, account, walletClient, sdk };
  }

  const actors = {
    curator: makeActor("Curator", deployerPk),
    lp: makeActor("LP", seededKeys.LP_PRIVATE_KEY),
    borrower1: makeActor("Borrower1", seededKeys.BORROWER1_PRIVATE_KEY),
    borrower2: makeActor("Borrower2", seededKeys.BORROWER2_PRIVATE_KEY),
    keeper: makeActor("Keeper", seededKeys.KEEPER_PRIVATE_KEY),
    verifier: makeActor("Verifier", seededKeys.VERIFIER_PRIVATE_KEY),
  };

  console.log("Public actor addresses:");
  for (const [k, a] of Object.entries(actors)) {
    const bal = await publicClient.getBalance({ address: a.address });
    console.log(`  ${k.padEnd(10)} ${a.address}  (${formatEther(bal)} tBNB)`);
  }

  async function sendWrite(actor, label, { address, abi, functionName, args = [], gasOverride }) {
    let gas = gasOverride;
    if (!gas) {
      const est = await publicClient.estimateContractGas({
        account: actor.account,
        address,
        abi,
        functionName,
        args,
      });
      gas = (est * 125n) / 100n + 25_000n;
    }
    const hash = await actor.walletClient.writeContract({
      address,
      abi,
      functionName,
      args,
      type: "legacy",
      gasPrice: GAS_PRICE,
      gas,
    });
    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: 1,
      timeout: 120_000,
    });
    if (receipt.status !== "success") {
      throw new Error(`Tx reverted for ${label}: ${hash}`);
    }
    const entry = {
      step: txLog.length + 1,
      label,
      actor: actor.name,
      actorAddress: actor.address,
      contract: address,
      functionName,
      txHash: hash,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: Number(receipt.gasUsed),
      status: receipt.status,
    };
    txLog.push(entry);
    console.log(
      `[TX #${entry.step}] ${label} | ${actor.name} | block=${entry.blockNumber} | gas=${entry.gasUsed} | ${hash}`
    );
    return receipt;
  }

  async function decryptWithRetry(actor, inputs, label, maxAttempts = 8) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await actor.sdk.decryption.decryptValues(inputs);
        return res;
      } catch (err) {
        if (err instanceof NotEntitledError || err?.name === "NotEntitledError") {
          throw err;
        }
        lastErr = err;
        console.log(
          `  [KMS retry ${attempt}/${maxAttempts}] ${label}: ${err?.message || err}`
        );
        await sleep(6000);
      }
    }
    throw lastErr;
  }

  async function publicDecryptWithRetry(actor, handles, label, maxAttempts = 10) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await actor.sdk.decryption.decryptPublicValues(handles);
        return res;
      } catch (err) {
        lastErr = err;
        console.log(
          `  [KMS public retry ${attempt}/${maxAttempts}] ${label}: ${err?.message || err}`
        );
        await sleep(7000);
      }
    }
    throw lastErr;
  }

  // -------------------------------------------------------------------------
  // 0. Fund the 5 Seeded Testnet Wallets with tBNB Gas
  // -------------------------------------------------------------------------
  const fundingTargets = [
    [actors.lp, parseEther("0.010")],
    [actors.borrower1, parseEther("0.015")],
    [actors.borrower2, parseEther("0.012")],
    [actors.keeper, parseEther("0.016")],
    [actors.verifier, parseEther("0.002")],
  ];

  console.log("\n=== Step 0: Funding 5 Seeded Testnet Wallets ===");
  for (const [targetActor, minBal] of fundingTargets) {
    const cur = await publicClient.getBalance({ address: targetActor.address });
    if (cur < minBal) {
      const topUp = minBal - cur;
      const hash = await actors.curator.walletClient.sendTransaction({
        to: targetActor.address,
        value: topUp,
        type: "legacy",
        gasPrice: GAS_PRICE,
        gas: 21_000n,
      });
      const rc = await publicClient.waitForTransactionReceipt({ hash, confirmations: 1 });
      if (rc.status !== "success") throw new Error(`Funding failed for ${targetActor.name}`);
      txLog.push({
        step: txLog.length + 1,
        label: `Fund ${targetActor.name} gas (${formatEther(topUp)} tBNB)`,
        actor: "Curator",
        actorAddress: actors.curator.address,
        contract: targetActor.address,
        functionName: "transfer",
        txHash: hash,
        blockNumber: Number(rc.blockNumber),
        gasUsed: Number(rc.gasUsed),
        status: rc.status,
      });
      console.log(`  Funded ${targetActor.name} (+${formatEther(topUp)} tBNB) tx=${hash}`);
    } else {
      console.log(`  ${targetActor.name} already funded (${formatEther(cur)} tBNB)`);
    }
  }

  // Check initial live Chainlink BNB/USD price via PriceOracleRouter
  const [initialPriceCents, initialIsShocked, initialUpdatedAt] = await publicClient.readContract({
    address: DEPLOYED.priceOracleRouter,
    abi: ABI.oracle,
    functionName: "getPriceCents",
  });
  console.log(
    `\nLive Chainlink BNB/USD via PriceOracleRouter: $${(Number(initialPriceCents) / 100).toFixed(2)} (priceCents=${initialPriceCents}, isShocked=${initialIsShocked}, updatedAt=${initialUpdatedAt})`
  );
  if (initialIsShocked) {
    throw new Error("Oracle started in shocked state unexpectedly");
  }

  const operatorExpiry = Math.floor(Date.now() / 1000) + 30 * 24 * 3600; // +30 days

  // -------------------------------------------------------------------------
  // 1. Curator Risk Configuration (Default Sandbox Profile + Bespoke Profiles)
  // -------------------------------------------------------------------------
  console.log("\n=== Step 1: Curator Encrypted Risk Profiles ===");
  {
    // Default Risk Profile for 1-Wallet Judge Sandbox: $50,000 credit line, 75% LTV, 85% Liq
    const encDef = await actors.curator.sdk.encrypt({
      values: [
        { type: "euint64", value: 50_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    });
    await sendWrite(actors.curator, "Curator setDefaultRiskProfile ($50k / 75% / 85%)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "setDefaultRiskProfile",
      args: [
        encDef.encryptedValues[0],
        encDef.encryptedValues[1],
        encDef.encryptedValues[2],
        encDef.inputProof,
      ],
    });

    // Borrower1 Bespoke Profile: $10,000 credit line, 75% LTV, 85% Liq
    const encB1 = await actors.curator.sdk.encrypt({
      values: [
        { type: "euint64", value: 10_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    });
    await sendWrite(actors.curator, "Curator setBorrowerRiskProfile(Borrower1: $10k / 75% / 85%)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "setBorrowerRiskProfile",
      args: [
        actors.borrower1.address,
        encB1.encryptedValues[0],
        encB1.encryptedValues[1],
        encB1.encryptedValues[2],
        encB1.inputProof,
      ],
    });

    // Borrower2 Bespoke Profile: tight $2,000 oblivious credit line, 75% LTV, 85% Liq
    const encB2 = await actors.curator.sdk.encrypt({
      values: [
        { type: "euint64", value: 2_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    });
    await sendWrite(actors.curator, "Curator setBorrowerRiskProfile(Borrower2: $2k / 75% / 85%)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "setBorrowerRiskProfile",
      args: [
        actors.borrower2.address,
        encB2.encryptedValues[0],
        encB2.encryptedValues[1],
        encB2.encryptedValues[2],
        encB2.inputProof,
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 2. Institutional LP Supplies Real cUSDCMock + Issues 1-Bit Position Passport
  // -------------------------------------------------------------------------
  console.log("\n=== Step 2: LP Mint, Wrap cUSDCMock, Deposit $25,000, Issue Passport #1 ===");
  const LP_MINT = 50_000_000_000n; // 50,000 USDC
  const LP_DEPOSIT = 25_000_000_000n; // 25,000 cUSDC
  await sendWrite(actors.lp, "LP mint 50,000 USDCMock", {
    address: CANONICAL.usdcMock,
    abi: ABI.usdcMock,
    functionName: "mint",
    args: [actors.lp.address, LP_MINT],
  });
  await sendWrite(actors.lp, "LP approve cUSDCMock", {
    address: CANONICAL.usdcMock,
    abi: ABI.usdcMock,
    functionName: "approve",
    args: [CANONICAL.cUsdcMock, LP_MINT],
  });
  await sendWrite(actors.lp, "LP wrap 50,000 USDCMock -> cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "wrap",
    args: [actors.lp.address, LP_MINT],
  });
  await sendWrite(actors.lp, "LP setOperator(CreditVault) on cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encLp = await actors.lp.sdk.encrypt({
      values: [{ type: "euint64", value: LP_DEPOSIT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.lp.address,
    });
    await sendWrite(actors.lp, "LP depositLP(25,000 cUSDCMock)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "depositLP",
      args: [encLp.encryptedValues[0], encLp.inputProof],
    });
  }
  const lpPassportRc = await sendWrite(
    actors.lp,
    "LP proveMinPosition(>= $10,000, Verifier) [Passport #1]",
    {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "proveMinPosition",
      args: [10_000_000_000n, actors.verifier.address],
    }
  );
  const lpPassportEv = parseEventLogs({
    abi: ABI.vault,
    logs: lpPassportRc.logs,
    eventName: "PassportIssued",
  })[0];
  const lpPassportId = Number(lpPassportEv.args.passportId);
  console.log(`  Issued LP Position Passport #${lpPassportId}`);

  // -------------------------------------------------------------------------
  // 3. Borrower1 Supplies 10 cWBNBMock, Borrows $2,500 cUSDCMock, Issues Solvency Passport
  // -------------------------------------------------------------------------
  console.log("\n=== Step 3: Borrower1 Collateral (10 cWBNB), Borrow ($2,500), Solvency Passport #2 ===");
  const B1_COLLAT = 10_000_000n; // 10 WBNB (6 dec)
  const B1_BORROW = 2_500_000_000n; // 2,500 USDC (6 dec)
  await sendWrite(actors.borrower1, "Borrower1 mint 10 WBNBMock", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "mint",
    args: [actors.borrower1.address, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 approve cWBNBMock", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "approve",
    args: [DEPLOYED.cWbnbMock, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 wrap 10 WBNBMock -> cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "wrap",
    args: [actors.borrower1.address, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 setOperator(CreditVault) on cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encCol = await actors.borrower1.sdk.encrypt({
      values: [{ type: "euint64", value: B1_COLLAT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower1.address,
    });
    await sendWrite(actors.borrower1, "Borrower1 supplyCollateral(10 cWBNBMock)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "supplyCollateral",
      args: [encCol.encryptedValues[0], encCol.inputProof],
    });
  }
  {
    const encBor = await actors.borrower1.sdk.encrypt({
      values: [{ type: "euint64", value: B1_BORROW }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower1.address,
    });
    await sendWrite(actors.borrower1, "Borrower1 borrow(2,500 cUSDCMock) [Healthy]", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "borrow",
      args: [encBor.encryptedValues[0], encBor.inputProof],
    });
  }
  const b1PassportRc = await sendWrite(
    actors.borrower1,
    "Borrower1 proveSolvencyThreshold(>= 1.50x, Verifier) [Passport #2]",
    {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "proveSolvencyThreshold",
      args: [15_000n, actors.verifier.address],
    }
  );
  const b1PassportEv = parseEventLogs({
    abi: ABI.vault,
    logs: b1PassportRc.logs,
    eventName: "PassportIssued",
  })[0];
  const solvencyPassportId = Number(b1PassportEv.args.passportId);
  console.log(`  Issued Borrower1 Solvency Passport #${solvencyPassportId}`);

  // -------------------------------------------------------------------------
  // 4. Borrower2 Oblivious Credit Line Proof (Borrow $1,500 OK, Over-Line +$1,000 Silent Zero)
  // -------------------------------------------------------------------------
  console.log("\n=== Step 4: Borrower2 Oblivious Credit Line ($1,500 OK -> +$1,000 Over-Line Silent Zero) ===");
  const B2_COLLAT = 10_000_000n; // 10 WBNB
  const B2_BORROW_OK = 1_500_000_000n; // $1,500 (within $2,000 oblivious ceiling)
  const B2_BORROW_OVER = 1_000_000_000n; // +$1,000 (total $2,500 > $2,000 oblivious ceiling -> silent 0!)
  await sendWrite(actors.borrower2, "Borrower2 mint 10 WBNBMock", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "mint",
    args: [actors.borrower2.address, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 approve cWBNBMock", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "approve",
    args: [DEPLOYED.cWbnbMock, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 wrap 10 WBNBMock -> cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "wrap",
    args: [actors.borrower2.address, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 setOperator(CreditVault) on cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encCol = await actors.borrower2.sdk.encrypt({
      values: [{ type: "euint64", value: B2_COLLAT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    });
    await sendWrite(actors.borrower2, "Borrower2 supplyCollateral(10 cWBNBMock)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "supplyCollateral",
      args: [encCol.encryptedValues[0], encCol.inputProof],
    });
  }
  {
    const encOk = await actors.borrower2.sdk.encrypt({
      values: [{ type: "euint64", value: B2_BORROW_OK }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    });
    await sendWrite(actors.borrower2, "Borrower2 borrow(1,500 cUSDCMock) [Within Hidden Ceiling]", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "borrow",
      args: [encOk.encryptedValues[0], encOk.inputProof],
    });
  }
  {
    const encOver = await actors.borrower2.sdk.encrypt({
      values: [{ type: "euint64", value: B2_BORROW_OVER }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    });
    await sendWrite(
      actors.borrower2,
      "Borrower2 borrow(1,000 cUSDCMock) [Over Hidden $2k Ceiling -> Silent Zero]",
      {
        address: DEPLOYED.creditVault,
        abi: ABI.vault,
        functionName: "borrow",
        args: [encOver.encryptedValues[0], encOver.inputProof],
      }
    );
  }

  // -------------------------------------------------------------------------
  // 5. Keeper Healthy Liquidation Hunt Probe (Guardrail #2a: Silent Zero, No Revert)
  // -------------------------------------------------------------------------
  console.log("\n=== Step 5: Keeper Healthy Liquidation Hunt Probe (Must Silently Settle 0, No Revert) ===");
  const KEEPER_MINT = 10_000_000_000n; // 10,000 USDC
  await sendWrite(actors.keeper, "Keeper mint 10,000 USDCMock", {
    address: CANONICAL.usdcMock,
    abi: ABI.usdcMock,
    functionName: "mint",
    args: [actors.keeper.address, KEEPER_MINT],
  });
  await sendWrite(actors.keeper, "Keeper approve cUSDCMock", {
    address: CANONICAL.usdcMock,
    abi: ABI.usdcMock,
    functionName: "approve",
    args: [CANONICAL.cUsdcMock, KEEPER_MINT],
  });
  await sendWrite(actors.keeper, "Keeper wrap 10,000 USDCMock -> cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "wrap",
    args: [actors.keeper.address, KEEPER_MINT],
  });
  await sendWrite(actors.keeper, "Keeper setOperator(CreditVault) on cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });

  let healthyLiqTx;
  {
    const encProbe = await actors.keeper.sdk.encrypt({
      values: [{ type: "euint64", value: 2_500_000_000n }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.keeper.address,
    });
    const rc = await sendWrite(
      actors.keeper,
      "Keeper liquidate(Borrower1, $2,500 cap) [HEALTHY PROBE -> Silent Zero]",
      {
        address: DEPLOYED.creditVault,
        abi: ABI.vault,
        functionName: "liquidate",
        args: [actors.borrower1.address, encProbe.encryptedValues[0], encProbe.inputProof],
      }
    );
    healthyLiqTx = {
      nonce: 1,
      txHash: rc.transactionHash,
      blockNumber: Number(rc.blockNumber),
      gasUsed: Number(rc.gasUsed),
      status: rc.status,
      priceCents: Number(initialPriceCents),
    };
  }

  // Wait briefly & decrypt Keeper's balances + Borrower1's position BEFORE shock to prove silent zero!
  console.log("  Waiting 12s for coprocessor evaluation before pre-shock KMS verification...");
  await sleep(12_000);

  const keeperUsdcHandlePre = await publicClient.readContract({
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "confidentialBalanceOf",
    args: [actors.keeper.address],
  });
  const keeperWbnbHandlePre = await publicClient.readContract({
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "confidentialBalanceOf",
    args: [actors.keeper.address],
  });
  const liq1TriggeredHandle = await publicClient.readContract({
    address: DEPLOYED.creditVault,
    abi: ABI.vault,
    functionName: "getLiquidationTriggered",
    args: [1n],
  });

  const keeperPreDec = await decryptWithRetry(
    actors.keeper,
    [
      { encryptedValue: keeperUsdcHandlePre, contractAddress: CANONICAL.cUsdcMock },
      { encryptedValue: keeperWbnbHandlePre, contractAddress: DEPLOYED.cWbnbMock },
    ],
    "Keeper pre-shock balances"
  );
  const curatorLiq1Dec = await decryptWithRetry(
    actors.curator,
    [{ encryptedValue: liq1TriggeredHandle, contractAddress: DEPLOYED.creditVault }],
    "Curator liquidationTriggered[1]"
  );

  const preShockProof = {
    liquidationTriggeredHandle: liq1TriggeredHandle,
    liquidationTriggeredClear: Boolean(curatorLiq1Dec[liq1TriggeredHandle]),
    keeperCusdcBalanceClear: BigInt(keeperPreDec[keeperUsdcHandlePre]).toString(),
    keeperCwbnbBalanceClear: BigInt(keeperPreDec[keeperWbnbHandlePre]).toString(),
  };
  console.log("  Pre-shock healthy probe KMS proof:", preShockProof);
  if (
    preShockProof.liquidationTriggeredClear !== false ||
    preShockProof.keeperCusdcBalanceClear !== KEEPER_MINT.toString() ||
    preShockProof.keeperCwbnbBalanceClear !== "0"
  ) {
    throw new Error(`Healthy probe invariant failed: ${JSON.stringify(preShockProof)}`);
  }

  // -------------------------------------------------------------------------
  // 6. Stress Price Shock ($220.00/BNB) -> KMS Public Breach Proof -> Real Liquidation -> Clear Shock
  // -------------------------------------------------------------------------
  console.log("\n=== Step 6: Stress Price Shock ($220/BNB) -> KMS Breach Check -> Real Liquidation ===");
  const SHOCK_PRICE_CENTS = 22_000n; // $220.00 / BNB
  const LIQ_REPAY_CAP = 1_000_000_000n; // $1,000 cUSDC
  const EXPECTED_SEIZED_CWBNB = (LIQ_REPAY_CAP * 10_500n) / (SHOCK_PRICE_CENTS * 100n); // 4,772,727 (4.772727 WBNB)

  let shockedLiqTx;
  let breachProofReceipt = null;
  let clearShockTx;

  try {
    await sendWrite(actors.curator, "Curator setPriceShock($220.00 / BNB)", {
      address: DEPLOYED.priceOracleRouter,
      abi: ABI.oracle,
      functionName: "setPriceShock",
      args: [SHOCK_PRICE_CENTS],
    });

    // 6a. Real On-Chain KMS Public Threshold Proof (requestBreachCheck -> decryptPublicValues -> verifyBreachCheck)
    const reqBreachRc = await sendWrite(
      actors.curator,
      "Curator requestBreachCheck(Borrower1) [1-Bit KMS Public Proof]",
      {
        address: DEPLOYED.creditVault,
        abi: ABI.vault,
        functionName: "requestBreachCheck",
        args: [actors.borrower1.address],
      }
    );
    const breachEv = parseEventLogs({
      abi: ABI.vault,
      logs: reqBreachRc.logs,
      eventName: "BreachCheckRequested",
    })[0];
    const checkId = breachEv.args.checkId;
    const breachHandle = breachEv.args.handle;
    console.log(`  BreachCheckRequested checkId=${checkId} handle=${breachHandle}`);
    console.log("  Waiting 15s for Zama KMS public decryption signature...");
    await sleep(15_000);

    const pubDec = await publicDecryptWithRetry(
      actors.curator,
      [breachHandle],
      "BreachCheck public decryption"
    );
    const clearIsUnderwater = Boolean(pubDec.clearValues[breachHandle]);
    console.log(`  KMS Public Decryption result: isUnderwater=${clearIsUnderwater}`);
    if (!clearIsUnderwater) {
      throw new Error("Expected Borrower1 to be underwater under $220 price shock!");
    }

    const verifyRc = await sendWrite(
      actors.curator,
      "Curator verifyBreachCheck(checkId, true, kmsProof) [FHE.checkSignatures]",
      {
        address: DEPLOYED.creditVault,
        abi: ABI.vault,
        functionName: "verifyBreachCheck",
        args: [checkId, clearIsUnderwater, pubDec.decryptionProof],
      }
    );
    breachProofReceipt = {
      checkId,
      isUnderwaterHandle: breachHandle,
      isUnderwaterClear: clearIsUnderwater,
      requestTxHash: reqBreachRc.transactionHash,
      requestBlockNumber: Number(reqBreachRc.blockNumber),
      verifyTxHash: verifyRc.transactionHash,
      verifyBlockNumber: Number(verifyRc.blockNumber),
      verifyGasUsed: Number(verifyRc.gasUsed),
    };

    // 6b. Keeper executes real liquidation against underwater Borrower1
    const encLiq2 = await actors.keeper.sdk.encrypt({
      values: [{ type: "euint64", value: LIQ_REPAY_CAP }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.keeper.address,
    });
    const liq2Rc = await sendWrite(
      actors.keeper,
      "Keeper liquidate(Borrower1, $1,000 cap) [POST-SHOCK REAL LIQUIDATION]",
      {
        address: DEPLOYED.creditVault,
        abi: ABI.vault,
        functionName: "liquidate",
        args: [actors.borrower1.address, encLiq2.encryptedValues[0], encLiq2.inputProof],
      }
    );
    shockedLiqTx = {
      nonce: 2,
      txHash: liq2Rc.transactionHash,
      blockNumber: Number(liq2Rc.blockNumber),
      gasUsed: Number(liq2Rc.gasUsed),
      status: liq2Rc.status,
      priceCents: Number(SHOCK_PRICE_CENTS),
      expectedSeizedCwbnb: EXPECTED_SEIZED_CWBNB.toString(),
    };
  } finally {
    // Guardrail #3: ALWAYS clear PriceShock so PriceOracleRouter returns to live Chainlink BNB/USD
    console.log("\n=== Step 7: Restoring Live Chainlink BNB/USD Oracle (clearPriceShock) ===");
    const clearRc = await sendWrite(
      actors.curator,
      "Curator clearPriceShock() [Restore Live Chainlink BNB/USD]",
      {
        address: DEPLOYED.priceOracleRouter,
        abi: ABI.oracle,
        functionName: "clearPriceShock",
      }
    );
    clearShockTx = {
      txHash: clearRc.transactionHash,
      blockNumber: Number(clearRc.blockNumber),
      gasUsed: Number(clearRc.gasUsed),
    };
  }

  // Confirm live Chainlink oracle restored
  const [finalPriceCents, finalIsShocked, finalUpdatedAt] = await publicClient.readContract({
    address: DEPLOYED.priceOracleRouter,
    abi: ABI.oracle,
    functionName: "getPriceCents",
  });
  console.log(
    `Final PriceOracleRouter state: $${(Number(finalPriceCents) / 100).toFixed(2)} (isShocked=${finalIsShocked}, updatedAt=${finalUpdatedAt})`
  );
  if (finalIsShocked) {
    throw new Error("CRITICAL: PriceOracleRouter is still shocked after clearPriceShock()!");
  }

  // -------------------------------------------------------------------------
  // 8. Live Multi-Party KMS User Decryption Proofs + Negative ACL Denied Probes
  // -------------------------------------------------------------------------
  console.log("\n=== Step 8: Live Multi-Party KMS User Decryption & ACL Isolation Proofs ===");
  console.log("  Waiting 15s for coprocessor settlement of post-shock liquidation handles...");
  await sleep(15_000);

  // Read all final on-chain ciphertext handles
  const [
    poolLiqH,
    totalLpH,
    totalCollatH,
    totalDebtH,
    lpBalH,
    b1Pos,
    b2Pos,
    b1Profile,
    b2Profile,
    borrow1OkH,
    borrow2OkH,
    borrow3OkH,
    liq2TriggeredH,
    passport1,
    passport2,
    lpCusdcH,
    b1CusdcH,
    b2CusdcH,
    keeperCusdcH,
    keeperCwbnbH,
  ] = await Promise.all([
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPoolLiquidity" }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getTotalLpDeposits" }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getTotalCollateral" }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getTotalDebt" }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getLpBalance", args: [actors.lp.address] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPosition", args: [actors.borrower1.address] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPosition", args: [actors.borrower2.address] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getRiskProfile", args: [actors.borrower1.address] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getRiskProfile", args: [actors.borrower2.address] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getBorrowApproved", args: [1n] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getBorrowApproved", args: [2n] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getBorrowApproved", args: [3n] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getLiquidationTriggered", args: [2n] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPassport", args: [BigInt(lpPassportId)] }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPassport", args: [BigInt(solvencyPassportId)] }),
    publicClient.readContract({ address: CANONICAL.cUsdcMock, abi: ABI.cUsdcMock, functionName: "confidentialBalanceOf", args: [actors.lp.address] }),
    publicClient.readContract({ address: CANONICAL.cUsdcMock, abi: ABI.cUsdcMock, functionName: "confidentialBalanceOf", args: [actors.borrower1.address] }),
    publicClient.readContract({ address: CANONICAL.cUsdcMock, abi: ABI.cUsdcMock, functionName: "confidentialBalanceOf", args: [actors.borrower2.address] }),
    publicClient.readContract({ address: CANONICAL.cUsdcMock, abi: ABI.cUsdcMock, functionName: "confidentialBalanceOf", args: [actors.keeper.address] }),
    publicClient.readContract({ address: DEPLOYED.cWbnbMock, abi: ABI.cWbnbMock, functionName: "confidentialBalanceOf", args: [actors.keeper.address] }),
  ]);

  const b1CollatH = b1Pos[0];
  const b1DebtH = b1Pos[1];
  const b2CollatH = b2Pos[0];
  const b2DebtH = b2Pos[1];
  const b1MaxLineH = b1Profile[1];
  const b1MaxLtvH = b1Profile[2];
  const b1LiqThreshH = b1Profile[3];
  const b2MaxLineH = b2Profile[1];
  const passport1PassedH = passport1[5];
  const passport2PassedH = passport2[5];

  // Authorized KMS decryptions by each role
  const curatorDec = await decryptWithRetry(
    actors.curator,
    [
      { encryptedValue: poolLiqH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalLpH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalCollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalDebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1MaxLineH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1MaxLtvH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1LiqThreshH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b2MaxLineH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: liq2TriggeredH, contractAddress: DEPLOYED.creditVault },
    ],
    "Curator vault & risk handles"
  );

  const lpDec = await decryptWithRetry(
    actors.lp,
    [
      { encryptedValue: lpBalH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: lpCusdcH, contractAddress: CANONICAL.cUsdcMock },
    ],
    "LP balances"
  );

  const b1Dec = await decryptWithRetry(
    actors.borrower1,
    [
      { encryptedValue: b1CollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1DebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow1OkH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1CusdcH, contractAddress: CANONICAL.cUsdcMock },
    ],
    "Borrower1 position & balances"
  );

  const b2Dec = await decryptWithRetry(
    actors.borrower2,
    [
      { encryptedValue: b2CollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b2DebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow2OkH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow3OkH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b2CusdcH, contractAddress: CANONICAL.cUsdcMock },
    ],
    "Borrower2 position & oblivious ceiling receipts"
  );

  const keeperDec = await decryptWithRetry(
    actors.keeper,
    [
      { encryptedValue: keeperCusdcH, contractAddress: CANONICAL.cUsdcMock },
      { encryptedValue: keeperCwbnbH, contractAddress: DEPLOYED.cWbnbMock },
    ],
    "Keeper post-liquidation balances"
  );

  const verifierDec = await decryptWithRetry(
    actors.verifier,
    [
      { encryptedValue: passport1PassedH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: passport2PassedH, contractAddress: DEPLOYED.creditVault },
    ],
    "Verifier 1-bit Passports"
  );

  // Strict fail-closed assertions on all decrypted clear values
  const authorizedProofs = {
    curator: {
      poolLiquidityMicro: BigInt(curatorDec[poolLiqH]).toString(),
      totalLpDepositsMicro: BigInt(curatorDec[totalLpH]).toString(),
      totalCollateralMicro: BigInt(curatorDec[totalCollatH]).toString(),
      totalDebtMicro: BigInt(curatorDec[totalDebtH]).toString(),
      borrower1MaxCreditLineMicro: BigInt(curatorDec[b1MaxLineH]).toString(),
      borrower1MaxLtvBps: BigInt(curatorDec[b1MaxLtvH]).toString(),
      borrower1LiqThresholdBps: BigInt(curatorDec[b1LiqThreshH]).toString(),
      borrower2MaxCreditLineMicro: BigInt(curatorDec[b2MaxLineH]).toString(),
      liquidation1Triggered: preShockProof.liquidationTriggeredClear,
      liquidation2Triggered: Boolean(curatorDec[liq2TriggeredH]),
    },
    lp: {
      vaultLpBalanceMicro: BigInt(lpDec[lpBalH]).toString(),
      walletCusdcBalanceMicro: BigInt(lpDec[lpCusdcH]).toString(),
    },
    borrower1: {
      postLiquidationCollateralMicro: BigInt(b1Dec[b1CollatH]).toString(),
      postLiquidationDebtMicro: BigInt(b1Dec[b1DebtH]).toString(),
      borrow1Approved: Boolean(b1Dec[borrow1OkH]),
      walletCusdcBalanceMicro: BigInt(b1Dec[b1CusdcH]).toString(),
    },
    borrower2: {
      collateralMicro: BigInt(b2Dec[b2CollatH]).toString(),
      debtMicro: BigInt(b2Dec[b2DebtH]).toString(),
      borrow2WithinCeilingApproved: Boolean(b2Dec[borrow2OkH]),
      borrow3OverCeilingApproved: Boolean(b2Dec[borrow3OkH]),
      walletCusdcBalanceMicro: BigInt(b2Dec[b2CusdcH]).toString(),
    },
    keeper: {
      preShockCusdcBalanceMicro: preShockProof.keeperCusdcBalanceClear,
      preShockCwbnbBalanceMicro: preShockProof.keeperCwbnbBalanceClear,
      postShockCusdcBalanceMicro: BigInt(keeperDec[keeperCusdcH]).toString(),
      postShockCwbnbBalanceMicro: BigInt(keeperDec[keeperCwbnbH]).toString(),
      expectedSeizedCwbnbMicro: EXPECTED_SEIZED_CWBNB.toString(),
    },
    verifier: {
      passport1LpMin10kId: lpPassportId,
      passport1LpMin10kHandle: passport1PassedH,
      passport1LpMin10kPassed: Boolean(verifierDec[passport1PassedH]),
      passport2Borrower1Solvency150xId: solvencyPassportId,
      passport2Borrower1Solvency150xHandle: passport2PassedH,
      passport2Borrower1Solvency150xPassed: Boolean(verifierDec[passport2PassedH]),
    },
  };

  console.log("\nAuthorized KMS Decryption Proofs:");
  console.log(JSON.stringify(authorizedProofs, null, 2));

  // Verify mathematical invariants on live Chain 97 decrypted outputs
  if (authorizedProofs.curator.liquidation2Triggered !== true) {
    throw new Error("Expected liquidation #2 to trigger under $220 shock!");
  }
  if (authorizedProofs.keeper.postShockCwbnbBalanceMicro !== EXPECTED_SEIZED_CWBNB.toString()) {
    throw new Error(
      `Expected Keeper seized cWBNB ${EXPECTED_SEIZED_CWBNB}, got ${authorizedProofs.keeper.postShockCwbnbBalanceMicro}`
    );
  }
  if (authorizedProofs.keeper.postShockCusdcBalanceMicro !== (KEEPER_MINT - LIQ_REPAY_CAP).toString()) {
    throw new Error(
      `Expected Keeper remaining cUSDC ${KEEPER_MINT - LIQ_REPAY_CAP}, got ${authorizedProofs.keeper.postShockCusdcBalanceMicro}`
    );
  }
  if (
    authorizedProofs.borrower2.borrow2WithinCeilingApproved !== true ||
    authorizedProofs.borrower2.borrow3OverCeilingApproved !== false ||
    authorizedProofs.borrower2.debtMicro !== B2_BORROW_OK.toString()
  ) {
    throw new Error("Borrower2 oblivious credit ceiling invariant failed!");
  }
  if (
    authorizedProofs.verifier.passport1LpMin10kPassed !== true ||
    authorizedProofs.verifier.passport2Borrower1Solvency150xPassed !== true
  ) {
    throw new Error("Verifier 1-bit Passport decryption invariant failed!");
  }

  // Negative / Adversarial ACL Denied Probes (On-Chain ACL.persistAllowed == false + Live KMS Rejection)
  async function probeAclDenied(actor, label, handle, contractAddress) {
    const aclAllowed = await publicClient.readContract({
      address: CANONICAL.acl,
      abi: ABI.acl,
      functionName: "persistAllowed",
      args: [handle, actor.address],
    });
    let kmsRejected = false;
    let errorName = null;
    let errorMessage = null;
    try {
      await actor.sdk.decryption.decryptValues([{ encryptedValue: handle, contractAddress }]);
    } catch (err) {
      kmsRejected = true;
      errorName = err?.name || "Error";
      errorMessage = (err?.message || String(err)).slice(0, 200);
    }
    if (aclAllowed !== false || !kmsRejected) {
      throw new Error(
        `SECURITY FAILURE: ${label} was NOT denied! aclAllowed=${aclAllowed}, kmsRejected=${kmsRejected}`
      );
    }
    console.log(`  [ACL DENIED VERIFIED] ${label} | persistAllowed=false | ${errorName}`);
    return {
      probe: label,
      actor: actor.name,
      actorAddress: actor.address,
      handle,
      contractAddress,
      aclPersistAllowed: aclAllowed,
      kmsRejected,
      errorName,
      errorMessage,
    };
  }

  console.log("\nRunning Negative / Adversarial ACL Isolation Probes:");
  const aclDeniedProbes = [
    await probeAclDenied(
      actors.borrower1,
      "Borrower1 decrypts own Curator-set maxCreditLine (Oblivious Underwriting)",
      b1MaxLineH,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.keeper,
      "Keeper decrypts Borrower1 collateral (Anti-Hunting Opacity)",
      b1CollatH,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.keeper,
      "Keeper decrypts Borrower1 debt (Anti-Hunting Opacity)",
      b1DebtH,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.keeper,
      "Keeper decrypts liquidationTriggered[1] healthy probe outcome",
      liq1TriggeredHandle,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.verifier,
      "Verifier decrypts Borrower1 collateral despite holding Solvency Passport #2",
      b1CollatH,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.verifier,
      "Verifier decrypts LP balance despite holding Position Passport #1",
      lpBalH,
      DEPLOYED.creditVault
    ),
  ];

  // Capture final deployer tBNB balance
  const finalDeployerBal = await publicClient.getBalance({ address: actors.curator.address });

  // Build final evidence/phase2/DEPLOYMENTS.json (ZERO private keys!)
  const evidenceDir = path.join(ROOT_DIR, "evidence", "phase2");
  fs.mkdirSync(evidenceDir, { recursive: true });

  const deploymentsJson = toJsonSafe({
    protocol: "BasaltCredit",
    phase: "Phase 2 — Live BSC Testnet Deployment, Sourcify Verification & Multi-Party KMS Proofs",
    generatedAtUtc: new Date().toISOString(),
    network: {
      name: "BNB Smart Chain Testnet",
      chainId: 97,
      rpcUrl,
      relayerUrl: CANONICAL.relayerUrl,
      explorerBaseUrl: "https://testnet.bscscan.com",
    },
    canonicalChain97: CANONICAL,
    deployedContracts: DEPLOY_RECEIPTS,
    // Public addresses ONLY (private keys are strictly isolated in gitignored .env / .env.seeded)
    seededActorsPublic: {
      curator: actors.curator.address,
      lp: actors.lp.address,
      borrower1: actors.borrower1.address,
      borrower2: actors.borrower2.address,
      keeper: actors.keeper.address,
      verifier: actors.verifier.address,
    },
    oracleVerification: {
      initialChainlinkPriceCents: Number(initialPriceCents),
      initialChainlinkPriceUsd: (Number(initialPriceCents) / 100).toFixed(2),
      initialIsShocked,
      shockAppliedPriceCents: Number(SHOCK_PRICE_CENTS),
      clearPriceShockTx: clearShockTx,
      finalChainlinkPriceCents: Number(finalPriceCents),
      finalChainlinkPriceUsd: (Number(finalPriceCents) / 100).toFixed(2),
      finalIsShocked,
      finalUpdatedAt: Number(finalUpdatedAt),
    },
    liquidationComparison: {
      healthyProbeSilentZero: {
        ...healthyLiqTx,
        ...preShockProof,
      },
      postShockRealLiquidation: {
        ...shockedLiqTx,
        liquidationTriggeredHandle: liq2TriggeredH,
        liquidationTriggeredClear: authorizedProofs.curator.liquidation2Triggered,
        keeperCusdcDeltaMicro: (-LIQ_REPAY_CAP).toString(),
        keeperCwbnbSeizedMicro: authorizedProofs.keeper.postShockCwbnbBalanceMicro,
      },
    },
    onChainKmsBreachProof: breachProofReceipt,
    handlesSnapshot: {
      poolLiquidity: poolLiqH,
      totalLpDeposits: totalLpH,
      totalCollateral: totalCollatH,
      totalDebt: totalDebtH,
      lpBalance: lpBalH,
      borrower1Collateral: b1CollatH,
      borrower1Debt: b1DebtH,
      borrower1MaxCreditLine: b1MaxLineH,
      borrower2Collateral: b2CollatH,
      borrower2Debt: b2DebtH,
      borrower2MaxCreditLine: b2MaxLineH,
      liquidation1Triggered: liq1TriggeredHandle,
      liquidation2Triggered: liq2TriggeredH,
      passport1LpMin10k: passport1PassedH,
      passport2Borrower1Solvency150x: passport2PassedH,
    },
    authorizedKmsDecryptions: authorizedProofs,
    aclDeniedProbes,
    transactions: txLog,
    deployerRemainingTbnb: formatEther(finalDeployerBal),
  });

  const outPath = path.join(evidenceDir, "DEPLOYMENTS.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentsJson, null, 2) + "\n", "utf8");
  console.log(`\nWrote Phase 2 live deployment & KMS receipt to: ${outPath}`);
  console.log(`Total seeded txs: ${txLog.length} | Deployer remaining tBNB: ${formatEther(finalDeployerBal)}`);

  // Cleanly dispose SDK instances and exit (prevents lingering WASM/keepalive handles)
  for (const a of Object.values(actors)) {
    try {
      a.sdk.dispose?.();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("\nFATAL ERROR in Phase 2 seeding:", err);
  process.exit(1);
});
