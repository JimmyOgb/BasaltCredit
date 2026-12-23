/**
 * BasaltCredit v3 — Live BSC Testnet (Chain ID 97) Multi-Party Seeding & KMS Proof Script
 *
 * Security & Secret Hygiene:
 *   - Reads DEPLOYER_PRIVATE_KEY from gitignored `.env`.
 *   - Loads 5 demo wallet keys (LP, Borrower1, Borrower2, Keeper, Verifier) strictly from gitignored `.env.seeded`.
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
// Live-Verified Chain 97 Canonical & Deployed v2 Addresses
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
  wbnbMock: getAddress("0xd65b5Bfd3132a6Be858e7B75e6358DB53F98cF20"),
  cWbnbMock: getAddress("0xFf200F2cB3e92E0c2e4Ec009aA9D70b4Ae105E73"),
  priceOracleRouter: getAddress("0x2AF7038Cbd2e1940D61C9D4FE15293d5C93dc5D3"),
  creditVault: getAddress("0x7F465d6C46aA880eDDF08FB8F19fC3598674E321"),
};

const DEPLOY_RECEIPTS = {
  WBNBMock: {
    address: DEPLOYED.wbnbMock,
    txHash: "0x02f2089b5628d60e2dfaf16c3b3efd179065ae6a265146ef37a726e010e1fa5d",
    blockNumber: 150077423,
    gasUsed: 524315,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.wbnbMock}`,
  },
  cWBNBMock: {
    address: DEPLOYED.cWbnbMock,
    txHash: "0xe8f97316efa3d81d3dbb05304da9b9eca94218cf108d3260f4ab2b8a8d63e559",
    blockNumber: 150077423,
    gasUsed: 2628456,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.cWbnbMock}`,
  },
  PriceOracleRouter: {
    address: DEPLOYED.priceOracleRouter,
    txHash: "0x66ec8b6fccc4fd7c74349568322f4049ab923976f666549c9f6d0a96ac193ce0",
    blockNumber: 150077423,
    gasUsed: 597070,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.priceOracleRouter}`,
  },
  CreditVault: {
    address: DEPLOYED.creditVault,
    txHash: "0x9931b6d6635004610a8b31008ffdeb286ef6c65fcd37fe7a0062e511cf5177cb",
    blockNumber: 150135576,
    gasUsed: 4598744,
    sourcifyMatch: "exact_match",
    sourcifyUrl: `https://repo.sourcify.dev/97/${DEPLOYED.creditVault}`,
  },
};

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
      "# BasaltCredit Seeded Demo Wallet Keys (BSC Testnet Chain ID 97 ONLY)",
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

const GAS_PRICE = 1_000_000_000n;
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
  const rpcUrl =
    process.env.BSC_TESTNET_RPC_URL ||
    rootEnv.BSC_TESTNET_RPC_URL ||
    "https://data-seed-prebsc-1-s1.bnbchain.org:8545";
  const deployerPk = normalizePk(rootEnv.DEPLOYER_PRIVATE_KEY);
  const seededKeys = loadOrCreateSeededKeys();

  const chainWithRpc = {
    ...viemBscTestnet,
    rpcUrls: { default: { http: [rpcUrl] } },
  };
  const zamaChain = { ...zamaBscTestnet, network: rpcUrl };

  const publicClient = createPublicClient({
    chain: chainWithRpc,
    transport: http(rpcUrl, { timeout: 60_000, retryCount: 4 }),
  });

  const blockNum = await publicClient.getBlockNumber();
  console.log(`Connected to BSC Testnet (Chain 97) @ block ${blockNum}`);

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
      relayers: { [zamaChain.id]: nodeRelayer({ timeout: 180_000 }) },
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

  async function encryptWithRetry(actor, params, label, maxAttempts = 6) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await actor.sdk.encrypt(params);
      } catch (err) {
        lastErr = err;
        console.log(`  [FHE encrypt retry ${attempt}/${maxAttempts}] ${label}: ${err?.message || err}`);
        await sleep(5000);
      }
    }
    throw lastErr;
  }

  async function decryptWithRetry(actor, inputs, label, maxAttempts = 8) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await actor.sdk.decryption.decryptValues(inputs);
      } catch (err) {
        if (err instanceof NotEntitledError || err?.name === "NotEntitledError") throw err;
        lastErr = err;
        console.log(`  [KMS retry ${attempt}/${maxAttempts}] ${label}: ${err?.message || err}`);
        await sleep(6000);
      }
    }
    throw lastErr;
  }

  async function publicDecryptWithRetry(actor, handles, label, maxAttempts = 10) {
    let lastErr;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await actor.sdk.decryption.decryptPublicValues(handles);
      } catch (err) {
        lastErr = err;
        console.log(`  [KMS public retry ${attempt}/${maxAttempts}] ${label}: ${err?.message || err}`);
        await sleep(7000);
      }
    }
    throw lastErr;
  }

  // 0. Top up seeded wallets if below minimum threshold
  const fundingTargets = [
    [actors.lp, parseEther("0.010")],
    [actors.borrower1, parseEther("0.014")],
    [actors.borrower2, parseEther("0.014")],
    [actors.keeper, parseEther("0.016")],
    [actors.verifier, parseEther("0.002")],
  ];

  console.log("\n=== Step 0: Verifying Gas Balances for 5 Seeded Wallets ===");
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
        label: `Top up ${targetActor.name} gas (+${formatEther(topUp)} tBNB)`,
        actor: "Curator",
        actorAddress: actors.curator.address,
        contract: targetActor.address,
        functionName: "transfer",
        txHash: hash,
        blockNumber: Number(rc.blockNumber),
        gasUsed: Number(rc.gasUsed),
        status: rc.status,
      });
      console.log(`  Topped up ${targetActor.name} (+${formatEther(topUp)} tBNB) tx=${hash}`);
    } else {
      console.log(`  ${targetActor.name} ready (${formatEther(cur)} tBNB)`);
    }
  }

  const [initialPriceCents, initialIsShocked, initialUpdatedAt] = await publicClient.readContract({
    address: DEPLOYED.priceOracleRouter,
    abi: ABI.oracle,
    functionName: "getPriceCents",
  });
  console.log(
    `\nLive Chainlink BNB/USD via PriceOracleRouter v2: $${(Number(initialPriceCents) / 100).toFixed(2)} (priceCents=${initialPriceCents}, isShocked=${initialIsShocked}, updatedAt=${initialUpdatedAt})`
  );
  if (initialIsShocked) throw new Error("Oracle started shocked unexpectedly");

  const operatorExpiry = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;

  // 1. Curator Risk Configuration
  console.log("\n=== Step 1: Curator Encrypted Risk Profiles (v3) ===");
  {
    const encDef = await encryptWithRetry(actors.curator, {
      values: [
        { type: "euint64", value: 50_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    }, "setDefaultRiskProfile");
    await sendWrite(actors.curator, "Curator setDefaultRiskProfile ($50k / 75% / 85%)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "setDefaultRiskProfile",
      args: [encDef.encryptedValues[0], encDef.encryptedValues[1], encDef.encryptedValues[2], encDef.inputProof],
    });

    const encB1 = await encryptWithRetry(actors.curator, {
      values: [
        { type: "euint64", value: 10_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    }, "setBorrowerRiskProfile(Borrower1)");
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

    const encB2 = await encryptWithRetry(actors.curator, {
      values: [
        { type: "euint64", value: 2_000_000_000n },
        { type: "euint64", value: 7_500n },
        { type: "euint64", value: 8_500n },
      ],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.curator.address,
    }, "setBorrowerRiskProfile(Borrower2)");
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

  // 2. Institutional LP Supplies Real cUSDCMock + Issues 1-Bit Position Passport #1
  console.log("\n=== Step 2: LP Deposit $25,000 cUSDCMock & Issue Passport #1 ===");
  const LP_MINT = 30_000_000_000n; // 30,000 USDC fresh wrap
  const LP_DEPOSIT = 25_000_000_000n; // 25,000 cUSDC deposit
  await sendWrite(actors.lp, "LP mint 30,000 USDCMock", {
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
  await sendWrite(actors.lp, "LP wrap 30,000 USDCMock -> cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "wrap",
    args: [actors.lp.address, LP_MINT],
  });
  await sendWrite(actors.lp, "LP setOperator(CreditVault v3) on cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encLp = await encryptWithRetry(actors.lp, {
      values: [{ type: "euint64", value: LP_DEPOSIT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.lp.address,
    }, "LP depositLP");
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

  // 3. Borrower1 Supplies 10 cWBNBMock, Borrows $2,500 cUSDCMock, Issues Solvency Passport #2
  console.log("\n=== Step 3: Borrower1 Collateral (10 cWBNB), Borrow ($2,500), Solvency Passport #2 ===");
  const B1_COLLAT = 10_000_000n;
  const B1_BORROW = 2_500_000_000n;
  await sendWrite(actors.borrower1, "Borrower1 mint 10 WBNBMock (v2)", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "mint",
    args: [actors.borrower1.address, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 approve cWBNBMock (v2)", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "approve",
    args: [DEPLOYED.cWbnbMock, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 wrap 10 WBNBMock -> cWBNBMock (v2)", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "wrap",
    args: [actors.borrower1.address, B1_COLLAT],
  });
  await sendWrite(actors.borrower1, "Borrower1 setOperator(CreditVault v3) on cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encCol = await encryptWithRetry(actors.borrower1, {
      values: [{ type: "euint64", value: B1_COLLAT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower1.address,
    }, "Borrower1 supplyCollateral");
    await sendWrite(actors.borrower1, "Borrower1 supplyCollateral(10 cWBNBMock)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "supplyCollateral",
      args: [encCol.encryptedValues[0], encCol.inputProof],
    });
  }
  {
    const encBor = await encryptWithRetry(actors.borrower1, {
      values: [{ type: "euint64", value: B1_BORROW }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower1.address,
    }, "Borrower1 borrow");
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

  // 3b. Empty Wallet Solvency Passport #3 (v2 P0 regression proof live on Chain 97!)
  const emptyPassportRc = await sendWrite(
    actors.verifier,
    "Verifier (empty wallet, 0 collateral) proveSolvencyThreshold(>= 2.00x, Curator) [Passport #3 -> false]",
    {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "proveSolvencyThreshold",
      args: [20_000n, actors.curator.address],
    }
  );
  const emptyPassportEv = parseEventLogs({
    abi: ABI.vault,
    logs: emptyPassportRc.logs,
    eventName: "PassportIssued",
  })[0];
  const emptyPassportId = Number(emptyPassportEv.args.passportId);

  // 4. Borrower2 Oblivious Ceiling + Live Repayment Proof
  console.log("\n=== Step 4: Borrower2 Oblivious Ceiling ($1,500 OK -> +$1,000 Silent Zero -> $200 Repay) ===");
  const B2_COLLAT = 10_000_000n;
  const B2_BORROW_OK = 1_500_000_000n;
  const B2_BORROW_OVER = 1_000_000_000n;
  const B2_REPAY = 200_000_000n;
  await sendWrite(actors.borrower2, "Borrower2 mint 10 WBNBMock (v2)", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "mint",
    args: [actors.borrower2.address, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 approve cWBNBMock (v2)", {
    address: DEPLOYED.wbnbMock,
    abi: ABI.wbnbMock,
    functionName: "approve",
    args: [DEPLOYED.cWbnbMock, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 wrap 10 WBNBMock -> cWBNBMock (v2)", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "wrap",
    args: [actors.borrower2.address, B2_COLLAT],
  });
  await sendWrite(actors.borrower2, "Borrower2 setOperator(CreditVault v3) on cWBNBMock", {
    address: DEPLOYED.cWbnbMock,
    abi: ABI.cWbnbMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  await sendWrite(actors.borrower2, "Borrower2 setOperator(CreditVault v3) on cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });
  {
    const encCol = await encryptWithRetry(actors.borrower2, {
      values: [{ type: "euint64", value: B2_COLLAT }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    }, "Borrower2 supplyCollateral");
    await sendWrite(actors.borrower2, "Borrower2 supplyCollateral(10 cWBNBMock)", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "supplyCollateral",
      args: [encCol.encryptedValues[0], encCol.inputProof],
    });
  }
  {
    const encOk = await encryptWithRetry(actors.borrower2, {
      values: [{ type: "euint64", value: B2_BORROW_OK }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    }, "Borrower2 borrow ok");
    await sendWrite(actors.borrower2, "Borrower2 borrow(1,500 cUSDCMock) [Within Hidden Ceiling]", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "borrow",
      args: [encOk.encryptedValues[0], encOk.inputProof],
    });
  }
  {
    const encOver = await encryptWithRetry(actors.borrower2, {
      values: [{ type: "euint64", value: B2_BORROW_OVER }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    }, "Borrower2 borrow over");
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
  {
    const encRepay = await encryptWithRetry(actors.borrower2, {
      values: [{ type: "euint64", value: B2_REPAY }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.borrower2.address,
    }, "Borrower2 repay");
    await sendWrite(actors.borrower2, "Borrower2 repay(200 cUSDCMock) [Principal/Interest Split]", {
      address: DEPLOYED.creditVault,
      abi: ABI.vault,
      functionName: "repay",
      args: [encRepay.encryptedValues[0], encRepay.inputProof],
    });
  }

  // 5. Keeper Healthy Liquidation Hunt Probe (Silent Zero, No Revert)
  console.log("\n=== Step 5: Keeper Healthy Liquidation Hunt Probe (Silent Zero, No Revert) ===");
  const KEEPER_MINT = 5_000_000_000n; // +5,000 USDC fresh wrap
  await sendWrite(actors.keeper, "Keeper mint 5,000 USDCMock", {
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
  await sendWrite(actors.keeper, "Keeper wrap 5,000 USDCMock -> cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "wrap",
    args: [actors.keeper.address, KEEPER_MINT],
  });
  await sendWrite(actors.keeper, "Keeper setOperator(CreditVault v3) on cUSDCMock", {
    address: CANONICAL.cUsdcMock,
    abi: ABI.cUsdcMock,
    functionName: "setOperator",
    args: [DEPLOYED.creditVault, operatorExpiry],
  });

  // Record exact Keeper cUSDCMock & cWBNBMock baselines BEFORE healthy probe (cWBNBMock is reused from v2)
  console.log("  Reading Keeper cUSDCMock & cWBNBMock baselines before healthy probe...");
  await sleep(10_000);
  const [keeperCusdcBeforeProbeH, keeperCwbnbBeforeProbeH] = await Promise.all([
    publicClient.readContract({
      address: CANONICAL.cUsdcMock,
      abi: ABI.cUsdcMock,
      functionName: "confidentialBalanceOf",
      args: [actors.keeper.address],
    }),
    publicClient.readContract({
      address: DEPLOYED.cWbnbMock,
      abi: ABI.cWbnbMock,
      functionName: "confidentialBalanceOf",
      args: [actors.keeper.address],
    }),
  ]);
  const ZERO_HANDLE = "0x0000000000000000000000000000000000000000000000000000000000000000";
  const baselineInputs = [{ encryptedValue: keeperCusdcBeforeProbeH, contractAddress: CANONICAL.cUsdcMock }];
  if (keeperCwbnbBeforeProbeH !== ZERO_HANDLE) {
    baselineInputs.push({ encryptedValue: keeperCwbnbBeforeProbeH, contractAddress: DEPLOYED.cWbnbMock });
  }
  const keeperBaselineDec = await decryptWithRetry(
    actors.keeper,
    baselineInputs,
    "Keeper cUSDC/cWBNB baselines"
  );
  const keeperCusdcBaseline = BigInt(keeperBaselineDec[keeperCusdcBeforeProbeH]);
  const keeperCwbnbBaseline =
    keeperCwbnbBeforeProbeH === ZERO_HANDLE ? 0n : BigInt(keeperBaselineDec[keeperCwbnbBeforeProbeH]);
  console.log(`  Keeper baselines: cUSDC=${keeperCusdcBaseline}, cWBNB=${keeperCwbnbBaseline}`);

  let healthyLiqTx;
  {
    const encProbe = await encryptWithRetry(actors.keeper, {
      values: [{ type: "euint64", value: 2_500_000_000n }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.keeper.address,
    }, "Keeper healthy liquidate");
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

  const keeperPreInputs = [{ encryptedValue: keeperUsdcHandlePre, contractAddress: CANONICAL.cUsdcMock }];
  if (keeperWbnbHandlePre !== ZERO_HANDLE) {
    keeperPreInputs.push({ encryptedValue: keeperWbnbHandlePre, contractAddress: DEPLOYED.cWbnbMock });
  }
  const keeperPreDec = await decryptWithRetry(
    actors.keeper,
    keeperPreInputs,
    "Keeper pre-shock balances"
  );
  const curatorLiq1Dec = await decryptWithRetry(
    actors.curator,
    [{ encryptedValue: liq1TriggeredHandle, contractAddress: DEPLOYED.creditVault }],
    "Curator liquidationTriggered[1]"
  );

  const keeperPreCwbnb =
    keeperWbnbHandlePre === ZERO_HANDLE ? 0n : BigInt(keeperPreDec[keeperWbnbHandlePre]);
  const preShockProof = {
    liquidationTriggeredHandle: liq1TriggeredHandle,
    liquidationTriggeredClear: Boolean(curatorLiq1Dec[liq1TriggeredHandle]),
    keeperCusdcBalanceClear: BigInt(keeperPreDec[keeperUsdcHandlePre]).toString(),
    keeperCusdcDeltaMicro: (BigInt(keeperPreDec[keeperUsdcHandlePre]) - keeperCusdcBaseline).toString(),
    keeperCwbnbBalanceClear: keeperPreCwbnb.toString(),
    keeperCwbnbDeltaMicro: (keeperPreCwbnb - keeperCwbnbBaseline).toString(),
  };
  console.log("  Pre-shock healthy probe KMS proof:", preShockProof);
  if (
    preShockProof.liquidationTriggeredClear !== false ||
    preShockProof.keeperCusdcDeltaMicro !== "0" ||
    preShockProof.keeperCwbnbDeltaMicro !== "0"
  ) {
    throw new Error(`Healthy probe invariant failed: ${JSON.stringify(preShockProof)}`);
  }

  // 6. Stress Price Shock ($220/BNB) -> KMS Public Breach Proof -> Real Liquidation -> Clear Shock
  console.log("\n=== Step 6: Stress Price Shock ($220/BNB) -> KMS Breach Check -> Real Liquidation ===");
  const SHOCK_PRICE_CENTS = 22_000n;
  const LIQ_REPAY_CAP = 1_000_000_000n; // $1,000 cUSDC
  const EXPECTED_SEIZED_CWBNB = (LIQ_REPAY_CAP * 10_500n) / (SHOCK_PRICE_CENTS * 100n); // 4,772,727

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
    if (!clearIsUnderwater) throw new Error("Expected Borrower1 underwater under $220 shock");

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

    const encLiq2 = await encryptWithRetry(actors.keeper, {
      values: [{ type: "euint64", value: LIQ_REPAY_CAP }],
      contractAddress: DEPLOYED.creditVault,
      userAddress: actors.keeper.address,
    }, "Keeper shocked liquidate");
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

  const [finalPriceCents, finalIsShocked, finalUpdatedAt] = await publicClient.readContract({
    address: DEPLOYED.priceOracleRouter,
    abi: ABI.oracle,
    functionName: "getPriceCents",
  });
  console.log(
    `Final PriceOracleRouter v2 state: $${(Number(finalPriceCents) / 100).toFixed(2)} (isShocked=${finalIsShocked}, updatedAt=${finalUpdatedAt})`
  );
  if (finalIsShocked) throw new Error("CRITICAL: PriceOracleRouter still shocked!");

  // 8. Live Multi-Party KMS User Decryption Proofs + Negative ACL Denied Probes
  console.log("\n=== Step 8: Live Multi-Party KMS User Decryption & ACL Isolation Proofs (v2) ===");
  await sleep(15_000);

  const [
    poolLiqH,
    realizedIntH,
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
    passport3,
    keeperCusdcH,
    keeperCwbnbH,
  ] = await Promise.all([
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPoolLiquidity" }),
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getRealizedInterestPool" }),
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
    publicClient.readContract({ address: DEPLOYED.creditVault, abi: ABI.vault, functionName: "getPassport", args: [BigInt(emptyPassportId)] }),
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
  // v2 getPassport 7-tuple: [subject, verifier, kind, threshold, issuedAtBlock, issuedAtTimestamp, passed]
  const passport1PassedH = passport1[6];
  const passport2PassedH = passport2[6];
  const passport3PassedH = passport3[6];

  const curatorDec = await decryptWithRetry(
    actors.curator,
    [
      { encryptedValue: poolLiqH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: realizedIntH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalLpH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalCollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: totalDebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1MaxLineH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1MaxLtvH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1LiqThreshH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b2MaxLineH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: liq2TriggeredH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: passport3PassedH, contractAddress: DEPLOYED.creditVault },
    ],
    "Curator vault & risk handles"
  );

  const lpDec = await decryptWithRetry(
    actors.lp,
    [{ encryptedValue: lpBalH, contractAddress: DEPLOYED.creditVault }],
    "LP vault balance"
  );

  const b1Dec = await decryptWithRetry(
    actors.borrower1,
    [
      { encryptedValue: b1CollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b1DebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow1OkH, contractAddress: DEPLOYED.creditVault },
    ],
    "Borrower1 position"
  );

  const b2Dec = await decryptWithRetry(
    actors.borrower2,
    [
      { encryptedValue: b2CollatH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: b2DebtH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow2OkH, contractAddress: DEPLOYED.creditVault },
      { encryptedValue: borrow3OkH, contractAddress: DEPLOYED.creditVault },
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

  const keeperPostShockCusdc = BigInt(keeperDec[keeperCusdcH]);
  const keeperPostShockDelta = keeperPostShockCusdc - keeperCusdcBaseline;
  const keeperPostShockCwbnb = BigInt(keeperDec[keeperCwbnbH]);
  const keeperPostShockCwbnbSeized = keeperPostShockCwbnb - keeperCwbnbBaseline;

  const authorizedProofs = {
    curator: {
      poolLiquidityMicro: BigInt(curatorDec[poolLiqH]).toString(),
      realizedInterestPoolMicro: BigInt(curatorDec[realizedIntH]).toString(),
      totalLpDepositsMicro: BigInt(curatorDec[totalLpH]).toString(),
      totalCollateralMicro: BigInt(curatorDec[totalCollatH]).toString(),
      totalDebtMicro: BigInt(curatorDec[totalDebtH]).toString(),
      borrower1MaxCreditLineMicro: BigInt(curatorDec[b1MaxLineH]).toString(),
      borrower1MaxLtvBps: BigInt(curatorDec[b1MaxLtvH]).toString(),
      borrower1LiqThresholdBps: BigInt(curatorDec[b1LiqThreshH]).toString(),
      borrower2MaxCreditLineMicro: BigInt(curatorDec[b2MaxLineH]).toString(),
      liquidation1Triggered: preShockProof.liquidationTriggeredClear,
      liquidation2Triggered: Boolean(curatorDec[liq2TriggeredH]),
      passport3EmptyWalletPassed: Boolean(curatorDec[passport3PassedH]),
    },
    lp: {
      vaultLpBalanceMicro: BigInt(lpDec[lpBalH]).toString(),
    },
    borrower1: {
      postLiquidationCollateralMicro: BigInt(b1Dec[b1CollatH]).toString(),
      postLiquidationDebtMicro: BigInt(b1Dec[b1DebtH]).toString(),
      borrow1Approved: Boolean(b1Dec[borrow1OkH]),
    },
    borrower2: {
      collateralMicro: BigInt(b2Dec[b2CollatH]).toString(),
      debtMicro: BigInt(b2Dec[b2DebtH]).toString(),
      borrow2WithinCeilingApproved: Boolean(b2Dec[borrow2OkH]),
      borrow3OverCeilingApproved: Boolean(b2Dec[borrow3OkH]),
    },
    keeper: {
      preShockCusdcBalanceMicro: preShockProof.keeperCusdcBalanceClear,
      preShockCwbnbBalanceMicro: preShockProof.keeperCwbnbBalanceClear,
      postShockCusdcBalanceMicro: keeperPostShockCusdc.toString(),
      postShockCusdcDeltaMicro: keeperPostShockDelta.toString(),
      postShockCwbnbBalanceMicro: keeperPostShockCwbnb.toString(),
      postShockCwbnbSeizedMicro: keeperPostShockCwbnbSeized.toString(),
      expectedSeizedCwbnbMicro: EXPECTED_SEIZED_CWBNB.toString(),
    },
    verifier: {
      passport1LpMin10kId: lpPassportId,
      passport1IssuedAtBlock: Number(passport1[4]),
      passport1IssuedAtTimestamp: Number(passport1[5]),
      passport1LpMin10kHandle: passport1PassedH,
      passport1LpMin10kPassed: Boolean(verifierDec[passport1PassedH]),
      passport2Borrower1Solvency150xId: solvencyPassportId,
      passport2IssuedAtBlock: Number(passport2[4]),
      passport2IssuedAtTimestamp: Number(passport2[5]),
      passport2Borrower1Solvency150xHandle: passport2PassedH,
      passport2Borrower1Solvency150xPassed: Boolean(verifierDec[passport2PassedH]),
      passport3EmptyWalletSolvencyId: emptyPassportId,
      passport3IssuedAtBlock: Number(passport3[4]),
      passport3IssuedAtTimestamp: Number(passport3[5]),
      passport3EmptyWalletHandle: passport3PassedH,
      passport3EmptyWalletPassed: Boolean(curatorDec[passport3PassedH]),
    },
  };

  console.log("\nAuthorized KMS Decryption Proofs (v3):");
  console.log(JSON.stringify(authorizedProofs, null, 2));

  // Fail-closed mathematical assertions
  if (authorizedProofs.curator.liquidation2Triggered !== true) {
    throw new Error("Expected liquidation #2 to trigger under $220 shock!");
  }
  if (keeperPostShockCwbnbSeized !== EXPECTED_SEIZED_CWBNB) {
    throw new Error(
      `Expected Keeper seized cWBNB delta ${EXPECTED_SEIZED_CWBNB}, got ${keeperPostShockCwbnbSeized}`
    );
  }
  if (keeperPostShockDelta !== -LIQ_REPAY_CAP) {
    throw new Error(`Expected Keeper cUSDC delta ${-LIQ_REPAY_CAP}, got ${keeperPostShockDelta}`);
  }
  if (
    authorizedProofs.borrower2.borrow2WithinCeilingApproved !== true ||
    authorizedProofs.borrower2.borrow3OverCeilingApproved !== false ||
    authorizedProofs.borrower2.debtMicro !== (B2_BORROW_OK - B2_REPAY).toString()
  ) {
    throw new Error("Borrower2 oblivious ceiling / repayment invariant failed!");
  }
  if (
    authorizedProofs.verifier.passport1LpMin10kPassed !== true ||
    authorizedProofs.verifier.passport2Borrower1Solvency150xPassed !== true ||
    authorizedProofs.verifier.passport3EmptyWalletPassed !== false
  ) {
    throw new Error("Passport verification invariant failed!");
  }
  // Exact conservation: poolLiquidity ($22,200) + totalDebt ($2,800) == totalLpDeposits ($25,000)
  if (
    BigInt(authorizedProofs.curator.poolLiquidityMicro) + BigInt(authorizedProofs.curator.totalDebtMicro) !==
    BigInt(authorizedProofs.curator.totalLpDepositsMicro)
  ) {
    throw new Error("Vault accounting conservation check failed!");
  }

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
      throw new Error(`SECURITY FAILURE: ${label} was NOT denied!`);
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
      "Keeper decrypts Borrower1 collateral (Position Opacity)",
      b1CollatH,
      DEPLOYED.creditVault
    ),
    await probeAclDenied(
      actors.keeper,
      "Keeper decrypts Borrower1 debt (Position Opacity)",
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

  const finalDeployerBal = await publicClient.getBalance({ address: actors.curator.address });
  const evidenceDir = path.join(ROOT_DIR, "evidence", "phase2");
  fs.mkdirSync(evidenceDir, { recursive: true });

  const deploymentsJson = toJsonSafe({
    protocol: "BasaltCredit",
    version: "v3 (Audit Remediated — Principal-Only LP Withdrawals)",
    phase: "V3 Live BSC Testnet Deployment, Sourcify Verification & Multi-Party KMS Proofs",
    generatedAtUtc: new Date().toISOString(),
    network: {
      name: "BNB Smart Chain Testnet",
      chainId: 97,
      rpcUrl: "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
      relayerUrl: CANONICAL.relayerUrl,
      explorerBaseUrl: "https://testnet.bscscan.com",
    },
    canonicalChain97: CANONICAL,
    deployedContracts: DEPLOY_RECEIPTS,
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
        keeperCusdcDeltaMicro: keeperPostShockDelta.toString(),
        keeperCwbnbSeizedMicro: keeperPostShockCwbnbSeized.toString(),
      },
    },
    onChainKmsBreachProof: breachProofReceipt,
    handlesSnapshot: {
      poolLiquidity: poolLiqH,
      realizedInterestPool: realizedIntH,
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
      passport3EmptyWalletSolvency: passport3PassedH,
    },
    authorizedKmsDecryptions: authorizedProofs,
    aclDeniedProbes,
    transactions: txLog,
    deployerRemainingTbnb: formatEther(finalDeployerBal),
  });

  const outPath = path.join(evidenceDir, "DEPLOYMENTS.json");
  fs.writeFileSync(outPath, JSON.stringify(deploymentsJson, null, 2) + "\n", "utf8");
  console.log(`\nWrote v2 live deployment & KMS receipt to: ${outPath}`);
  console.log(`Total seeded txs: ${txLog.length} | Deployer remaining tBNB: ${formatEther(finalDeployerBal)}`);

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
  console.error("\nFATAL ERROR in v2 seeding:", err);
  process.exit(1);
});
