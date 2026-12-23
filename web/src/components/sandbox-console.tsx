"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import NumberFlow from "@number-flow/react";
import { formatEther, getAddress, isAddress, parseEventLogs, type Address, type Hex } from "viem";
import { toast } from "sonner";
import {
  Wallet,
  Lock,
  Unlock,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  ArrowUpRight,
  Droplets,
  AlertTriangle,
  KeyRound,
  SlidersHorizontal,
} from "lucide-react";
import { ADDRESSES, DEPLOYMENTS } from "@/data/deployments";
import {
  CREDIT_VAULT_ABI,
  ERC20_MOCK_ABI,
  ERC7984_WRAPPER_ABI,
  PRICE_ORACLE_ROUTER_ABI,
} from "@/data/abis";
import {
  checkAclAllowed,
  fetchLiveOracle,
  fetchVaultMetadata,
  fetchWalletChainState,
  publicClient,
  type LiveOracleSnapshot,
  type LiveVaultMetadata,
} from "@/lib/chain";
import { useWallet } from "@/lib/wallet";
import {
  bscScanTx,
  formatMicro,
  isZeroHandle,
  parseMicro,
  shortAddr,
  shortHash,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DecryptedWalletSnapshot {
  lpBalance: number | null;
  collateral: number | null;
  debt: number | null;
  cUsdcBalance: number | null;
  cWbnbBalance: number | null;
}

export function SandboxConsole() {
  const {
    address,
    isWrongChain,
    isConnecting,
    fheStage,
    connect,
    disconnect,
    switchToBscTestnet,
    encryptUint64,
    decryptHandles,
    sendTx,
  } = useWallet();

  // Live on-chain public state (loads wallet-free!)
  const [oracle, setOracle] = useState<LiveOracleSnapshot | null>(null);
  const [vaultMeta, setVaultMeta] = useState<LiveVaultMetadata | null>(null);
  const [chainState, setChainState] = useState<Awaited<ReturnType<typeof fetchWalletChainState>> | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedWalletSnapshot>({
    lpBalance: null,
    collateral: null,
    debt: null,
    cUsdcBalance: null,
    cWbnbBalance: null,
  });
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // LP Tab state
  const [lpDepositAmt, setLpDepositAmt] = useState("1000");
  const [lpWithdrawAmt, setLpWithdrawAmt] = useState("250");
  const [lpMinPassportAmt, setLpMinPassportAmt] = useState("500");
  const [lpVerifierAddr, setLpVerifierAddr] = useState<string>(DEPLOYMENTS.seededActorsPublic.verifier);

  // Borrower Tab state
  const [collatAmt, setCollatAmt] = useState("5");
  const [withdrawCollatAmt, setWithdrawCollatAmt] = useState("1");
  const [borrowAmt, setBorrowAmt] = useState("500");
  const [repayAmt, setRepayAmt] = useState("250");
  const [solvencyMinBps, setSolvencyMinBps] = useState("12000");
  const [solvencyVerifier, setSolvencyVerifier] = useState<string>(DEPLOYMENTS.seededActorsPublic.verifier);
  const [lastOverLimitResult, setLastOverLimitResult] = useState<{
    txHash: string;
    nonce: number;
    gasUsed: number;
    approvedClear: boolean | null;
  } | null>(null);

  // Keeper Tab state
  const [keeperTarget, setKeeperTarget] = useState<string>(DEPLOYMENTS.seededActorsPublic.borrower2);
  const [keeperRepayCap, setKeeperRepayCap] = useState("500");
  const [keeperProbeResult, setKeeperProbeResult] = useState<{
    txHash: string;
    nonce: number;
    gasUsed: number;
    target: string;
    collatAcl: boolean;
    debtAcl: boolean;
    liqAcl: boolean;
  } | null>(null);
  const [aclCheckOnly, setAclCheckOnly] = useState<{
    target: string;
    collatHandle: Hex;
    debtHandle: Hex;
    collatAllowed: boolean;
    debtAllowed: boolean;
  } | null>(null);

  // Curator Tab state
  const [shockUsdInput, setShockUsdInput] = useState("220");
  const [curBorrower, setCurBorrower] = useState("");
  const [curMaxLine, setCurMaxLine] = useState("10000");
  const [curMaxLtv, setCurMaxLtv] = useState("7500");
  const [curLiqThresh, setCurLiqThresh] = useState("8500");
  const [delegateToken, setDelegateToken] = useState<"cUSDC" | "cWBNB">("cUSDC");
  const [delegateAddr, setDelegateAddr] = useState("");

  // Last passport issued receipt
  const [lastPassport, setLastPassport] = useState<{
    passportId: number;
    kind: string;
    txHash: string;
    verifier: string;
  } | null>(null);

  const isCurator = Boolean(
    address && vaultMeta && address.toLowerCase() === vaultMeta.curator.toLowerCase()
  );
  const tbnbBalanceNum = chainState ? Number(formatEther(chainState.tbnbWei)) : null;
  const isLowTbnb = Boolean(address && tbnbBalanceNum !== null && tbnbBalanceNum < 0.01);

  const refreshPublic = useCallback(async () => {
    try {
      const [o, m] = await Promise.all([fetchLiveOracle(), fetchVaultMetadata()]);
      setOracle(o);
      setVaultMeta(m);
    } catch {
      // keep previous state
    }
  }, []);

  const refreshWallet = useCallback(async () => {
    if (!address) {
      setChainState(null);
      return;
    }
    try {
      const st = await fetchWalletChainState(address);
      setChainState(st);
    } catch {
      // ignore transient RPC errors
    }
  }, [address]);

  useEffect(() => {
    refreshPublic();
  }, [refreshPublic]);

  // Reset decrypted private state whenever wallet address changes (Zama SDK rule)
  useEffect(() => {
    setDecrypted({
      lpBalance: null,
      collateral: null,
      debt: null,
      cUsdcBalance: null,
      cWbnbBalance: null,
    });
    setLastOverLimitResult(null);
    setKeeperProbeResult(null);
    setAclCheckOnly(null);
    refreshWallet();
  }, [address, refreshWallet]);

  const requireConnected = () => {
    if (!address) {
      toast.error("Connect your MetaMask wallet on BSC Testnet (Chain ID 97) first.");
      return false;
    }
    return true;
  };

  // -------------------------------------------------------------------------
  // Testnet Faucet Helpers (Mint -> Approve -> Wrap -> optional SetOperator)
  // -------------------------------------------------------------------------
  const prepUsdcFaucet = async () => {
    if (!requireConnected() || !address) return;
    setBusyAction("faucet-usdc");
    try {
      const amt = 10_000_000_000n; // 10,000 USDCMock
      const alreadyOp = await publicClient.readContract({
        address: ADDRESSES.cUsdcMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "isOperator",
        args: [address, ADDRESSES.creditVault],
      });
      const totalSteps = alreadyOp ? 3 : 4;
      await sendTx({
        label: `1/${totalSteps} Mint 10,000 USDCMock`,
        address: ADDRESSES.usdcMock,
        abi: ERC20_MOCK_ABI,
        functionName: "mint",
        args: [address, amt],
      });
      await sendTx({
        label: `2/${totalSteps} Approve cUSDCMock wrapper`,
        address: ADDRESSES.usdcMock,
        abi: ERC20_MOCK_ABI,
        functionName: "approve",
        args: [ADDRESSES.cUsdcMock, amt],
      });
      await sendTx({
        label: `3/${totalSteps} Wrap 10,000 USDCMock -> cUSDCMock`,
        address: ADDRESSES.cUsdcMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "wrap",
        args: [address, amt],
      });
      if (!alreadyOp) {
        const expiry = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
        await sendTx({
          label: "4/4 Authorize CreditVault as cUSDCMock operator",
          address: ADDRESSES.cUsdcMock,
          abi: ERC7984_WRAPPER_ABI,
          functionName: "setOperator",
          args: [ADDRESSES.creditVault, expiry],
        });
      }
      await refreshWallet();
      toast.success(
        alreadyOp
          ? "10,000 cUSDCMock wrapped (CreditVault operator already authorized)."
          : "10,000 cUSDCMock wrapped and CreditVault authorized!"
      );
    } catch {
      // toasted by sendTx
    } finally {
      setBusyAction(null);
    }
  };

  const prepWbnbFaucet = async () => {
    if (!requireConnected() || !address) return;
    setBusyAction("faucet-wbnb");
    try {
      const amt = 10_000_000n; // 10 WBNBMock (6 dec)
      const alreadyOp = await publicClient.readContract({
        address: ADDRESSES.cWbnbMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "isOperator",
        args: [address, ADDRESSES.creditVault],
      });
      const totalSteps = alreadyOp ? 3 : 4;
      await sendTx({
        label: `1/${totalSteps} Mint 10 WBNBMock`,
        address: ADDRESSES.wbnbMock,
        abi: ERC20_MOCK_ABI,
        functionName: "mint",
        args: [address, amt],
      });
      await sendTx({
        label: `2/${totalSteps} Approve cWBNBMock wrapper`,
        address: ADDRESSES.wbnbMock,
        abi: ERC20_MOCK_ABI,
        functionName: "approve",
        args: [ADDRESSES.cWbnbMock, amt],
      });
      await sendTx({
        label: `3/${totalSteps} Wrap 10 WBNBMock -> cWBNBMock`,
        address: ADDRESSES.cWbnbMock,
        abi: ERC7984_WRAPPER_ABI,
        functionName: "wrap",
        args: [address, amt],
      });
      if (!alreadyOp) {
        const expiry = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
        await sendTx({
          label: "4/4 Authorize CreditVault as cWBNBMock operator",
          address: ADDRESSES.cWbnbMock,
          abi: ERC7984_WRAPPER_ABI,
          functionName: "setOperator",
          args: [ADDRESSES.creditVault, expiry],
        });
      }
      await refreshWallet();
      toast.success(
        alreadyOp
          ? "10 cWBNBMock wrapped (CreditVault operator already authorized)."
          : "10 cWBNBMock wrapped and CreditVault authorized!"
      );
    } catch {
      // toasted by sendTx
    } finally {
      setBusyAction(null);
    }
  };

  // Explicit click-only KMS user decryption for the connected wallet's 5 handles
  const decryptMyVault = async () => {
    if (!requireConnected() || !address) return;
    setBusyAction("decrypt-all");
    try {
      const fresh = await fetchWalletChainState(address);
      setChainState(fresh);

      const items: { encryptedValue: Hex; contractAddress: Address }[] = [];
      if (!isZeroHandle(fresh.lpBalHandle)) {
        items.push({ encryptedValue: fresh.lpBalHandle, contractAddress: ADDRESSES.creditVault });
      }
      if (!isZeroHandle(fresh.collateralHandle)) {
        items.push({ encryptedValue: fresh.collateralHandle, contractAddress: ADDRESSES.creditVault });
      }
      if (!isZeroHandle(fresh.debtHandle)) {
        items.push({ encryptedValue: fresh.debtHandle, contractAddress: ADDRESSES.creditVault });
      }
      if (!isZeroHandle(fresh.cUsdcHandle)) {
        items.push({ encryptedValue: fresh.cUsdcHandle, contractAddress: ADDRESSES.cUsdcMock });
      }
      if (!isZeroHandle(fresh.cWbnbHandle)) {
        items.push({ encryptedValue: fresh.cWbnbHandle, contractAddress: ADDRESSES.cWbnbMock });
      }

      if (items.length === 0) {
        setDecrypted({ lpBalance: 0, collateral: 0, debt: 0, cUsdcBalance: 0, cWbnbBalance: 0 });
        toast.info("All handles are currently zero (uninitialized). Use the faucet strip to begin.");
        return;
      }

      const res = await decryptHandles(items);
      const num = (h: Hex) => (isZeroHandle(h) ? 0 : Number(BigInt(res[h] ?? 0n)) / 1e6);

      setDecrypted({
        lpBalance: num(fresh.lpBalHandle),
        collateral: num(fresh.collateralHandle),
        debt: num(fresh.debtHandle),
        cUsdcBalance: num(fresh.cUsdcHandle),
        cWbnbBalance: num(fresh.cWbnbHandle),
      });
      toast.success("Decrypted all authorized vault & ERC-7984 handles via Zama KMS.");
    } catch (err) {
      toast.error((err as Error)?.message?.slice(0, 160) || "KMS decryption failed");
    } finally {
      setBusyAction(null);
    }
  };

  // -------------------------------------------------------------------------
  // LP Tab Actions
  // -------------------------------------------------------------------------
  const handleDepositLP = async () => {
    if (!requireConnected()) return;
    setBusyAction("lp-deposit");
    try {
      const micro = parseMicro(lpDepositAmt, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      await sendTx({
        label: `Deposit ${lpDepositAmt} cUSDCMock`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "depositLP",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch (err) {
      if (!(err as Error)?.message?.includes("reverted")) {
        toast.error((err as Error)?.message || "Deposit failed");
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleWithdrawLP = async () => {
    if (!requireConnected()) return;
    setBusyAction("lp-withdraw");
    try {
      const micro = parseMicro(lpWithdrawAmt, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      await sendTx({
        label: `Withdraw ${lpWithdrawAmt} cUSDCMock`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "withdrawLP",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleProveMinLp = async () => {
    if (!requireConnected()) return;
    if (!isAddress(lpVerifierAddr)) {
      toast.error("Enter a valid verifier address.");
      return;
    }
    setBusyAction("lp-passport");
    try {
      const micro = parseMicro(lpMinPassportAmt, 6);
      const rc = await sendTx({
        label: `Mint LP Position Passport (>= $${lpMinPassportAmt})`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "proveMinPosition",
        args: [micro, getAddress(lpVerifierAddr)],
      });
      const ev = parseEventLogs({
        abi: CREDIT_VAULT_ABI,
        logs: rc.logs,
        eventName: "PassportIssued",
      })[0];
      if (ev) {
        setLastPassport({
          passportId: Number(ev.args.passportId),
          kind: `LP Position >= $${lpMinPassportAmt}`,
          txHash: rc.transactionHash,
          verifier: getAddress(lpVerifierAddr),
        });
      }
      await refreshPublic();
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  // -------------------------------------------------------------------------
  // Borrower Tab Actions
  // -------------------------------------------------------------------------
  const handleSupplyCollateral = async () => {
    if (!requireConnected()) return;
    setBusyAction("b-supply");
    try {
      const micro = parseMicro(collatAmt, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      await sendTx({
        label: `Supply ${collatAmt} cWBNBMock collateral`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "supplyCollateral",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleWithdrawCollateral = async () => {
    if (!requireConnected()) return;
    setBusyAction("b-withdraw");
    try {
      const micro = parseMicro(withdrawCollatAmt, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      await sendTx({
        label: `Withdraw ${withdrawCollatAmt} cWBNBMock`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "withdrawCollateral",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleBorrow = async (amountOverride?: string, isAdversarial = false) => {
    if (!requireConnected()) return;
    const raw = amountOverride ?? borrowAmt;
    setBusyAction(isAdversarial ? "b-adversarial" : "b-borrow");
    try {
      const micro = parseMicro(raw, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      const rc = await sendTx({
        label: isAdversarial
          ? `Adversarial Over-Limit Borrow ($${raw} -> Silent 0)`
          : `Borrow $${raw} cUSDCMock`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "borrow",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      const ev = parseEventLogs({
        abi: CREDIT_VAULT_ABI,
        logs: rc.logs,
        eventName: "BorrowExecuted",
      })[0];
      const nonce = ev ? Number(ev.args.nonce) : 0;

      if (isAdversarial && nonce > 0) {
        let approvedClear: boolean | null = null;
        try {
          const handle = await publicClient.readContract({
            address: ADDRESSES.creditVault,
            abi: CREDIT_VAULT_ABI,
            functionName: "getBorrowApproved",
            args: [BigInt(nonce)],
          });
          const dec = await decryptHandles([
            { encryptedValue: handle, contractAddress: ADDRESSES.creditVault },
          ]);
          approvedClear = Boolean(dec[handle]);
        } catch {
          approvedClear = null;
        }
        setLastOverLimitResult({
          txHash: rc.transactionHash,
          nonce,
          gasUsed: Number(rc.gasUsed),
          approvedClear,
        });
      }
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleRepay = async () => {
    if (!requireConnected()) return;
    setBusyAction("b-repay");
    try {
      const micro = parseMicro(repayAmt, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      await sendTx({
        label: `Repay $${repayAmt} cUSDCMock`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "repay",
        args: [enc.encryptedValues[0], enc.inputProof],
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleProveSolvency = async () => {
    if (!requireConnected()) return;
    if (!isAddress(solvencyVerifier)) {
      toast.error("Enter a valid verifier address.");
      return;
    }
    setBusyAction("b-passport");
    try {
      const bps = BigInt(Math.round(Number(solvencyMinBps)));
      const rc = await sendTx({
        label: `Mint 1-Bit Solvency Passport (>= ${(Number(bps) / 10000).toFixed(2)}x)`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "proveSolvencyThreshold",
        args: [bps, getAddress(solvencyVerifier)],
      });
      const ev = parseEventLogs({
        abi: CREDIT_VAULT_ABI,
        logs: rc.logs,
        eventName: "PassportIssued",
      })[0];
      if (ev) {
        setLastPassport({
          passportId: Number(ev.args.passportId),
          kind: `Solvency >= ${(Number(bps) / 10000).toFixed(2)}x`,
          txHash: rc.transactionHash,
          verifier: getAddress(solvencyVerifier),
        });
      }
      await refreshPublic();
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  // -------------------------------------------------------------------------
  // Keeper Liquidation Probe & Wallet-Free ACL Opacity Check
  // -------------------------------------------------------------------------
  const handleInspectTargetAcl = async () => {
    if (!isAddress(keeperTarget)) {
      toast.error("Enter a valid target borrower address.");
      return;
    }
    setBusyAction("k-acl");
    try {
      const target = getAddress(keeperTarget);
      const probeWallet = address ?? (DEPLOYMENTS.seededActorsPublic.keeper as Address);
      const pos = await publicClient.readContract({
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "getPosition",
        args: [target],
      });
      const [collatAllowed, debtAllowed] = await Promise.all([
        checkAclAllowed(pos[0], probeWallet),
        checkAclAllowed(pos[1], probeWallet),
      ]);
      setAclCheckOnly({
        target,
        collatHandle: pos[0],
        debtHandle: pos[1],
        collatAllowed,
        debtAllowed,
      });
      if (!collatAllowed && !debtAllowed) {
        toast.info(`ACL Denied confirmed on Chain 97 for ${shortAddr(probeWallet)}`);
      }
    } catch (err) {
      toast.error((err as Error)?.message || "ACL inspection failed");
    } finally {
      setBusyAction(null);
    }
  };

  const handleLiquidateProbe = async () => {
    if (!requireConnected() || !address) return;
    if (!isAddress(keeperTarget)) {
      toast.error("Enter a valid target borrower address.");
      return;
    }
    setBusyAction("k-liq");
    try {
      const target = getAddress(keeperTarget);
      const micro = parseMicro(keeperRepayCap, 6);
      const enc = await encryptUint64(ADDRESSES.creditVault, [micro]);
      const rc = await sendTx({
        label: `Keeper liquidate(${shortAddr(target)}, $${keeperRepayCap} cap)`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "liquidate",
        args: [target, enc.encryptedValues[0], enc.inputProof],
      });
      const ev = parseEventLogs({
        abi: CREDIT_VAULT_ABI,
        logs: rc.logs,
        eventName: "LiquidationAttempted",
      })[0];
      const nonce = ev ? Number(ev.args.nonce) : 0;

      const [pos, liqHandle] = await Promise.all([
        publicClient.readContract({
          address: ADDRESSES.creditVault,
          abi: CREDIT_VAULT_ABI,
          functionName: "getPosition",
          args: [target],
        }),
        nonce > 0
          ? publicClient.readContract({
              address: ADDRESSES.creditVault,
              abi: CREDIT_VAULT_ABI,
              functionName: "getLiquidationTriggered",
              args: [BigInt(nonce)],
            })
          : Promise.resolve("0x0000000000000000000000000000000000000000000000000000000000000000" as Hex),
      ]);

      const [collatAcl, debtAcl, liqAcl] = await Promise.all([
        checkAclAllowed(pos[0], address),
        checkAclAllowed(pos[1], address),
        isZeroHandle(liqHandle) ? Promise.resolve(false) : checkAclAllowed(liqHandle, address),
      ]);

      setKeeperProbeResult({
        txHash: rc.transactionHash,
        nonce,
        gasUsed: Number(rc.gasUsed),
        target,
        collatAcl,
        debtAcl,
        liqAcl,
      });
      await Promise.all([refreshWallet(), refreshPublic()]);
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  // -------------------------------------------------------------------------
  // Curator Actions (Strictly Curator-only on-chain; read-only for other wallets)
  // -------------------------------------------------------------------------
  const handleSetPriceShock = async () => {
    if (!isCurator) return;
    setBusyAction("c-shock");
    try {
      const cents = BigInt(Math.round(Number(shockUsdInput) * 100));
      await sendTx({
        label: `Set Stress-Test Price Shock ($${shockUsdInput}/BNB)`,
        address: ADDRESSES.oracleRouter,
        abi: PRICE_ORACLE_ROUTER_ABI,
        functionName: "setPriceShock",
        args: [cents],
      });
      await refreshPublic();
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearPriceShock = async () => {
    if (!isCurator) return;
    setBusyAction("c-clear");
    try {
      await sendTx({
        label: "Clear Price Shock (Restore Live Chainlink BNB/USD)",
        address: ADDRESSES.oracleRouter,
        abi: PRICE_ORACLE_ROUTER_ABI,
        functionName: "clearPriceShock",
      });
      await refreshPublic();
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleSetBespokeProfile = async () => {
    if (!isCurator) return;
    if (!isAddress(curBorrower)) {
      toast.error("Enter a valid borrower address.");
      return;
    }
    setBusyAction("c-profile");
    try {
      const lineMicro = parseMicro(curMaxLine, 6);
      const ltv = BigInt(Math.round(Number(curMaxLtv)));
      const liq = BigInt(Math.round(Number(curLiqThresh)));
      const enc = await encryptUint64(ADDRESSES.creditVault, [lineMicro, ltv, liq]);
      await sendTx({
        label: `Underwrite ${shortAddr(curBorrower)}`,
        address: ADDRESSES.creditVault,
        abi: CREDIT_VAULT_ABI,
        functionName: "setBorrowerRiskProfile",
        args: [
          getAddress(curBorrower),
          enc.encryptedValues[0],
          enc.encryptedValues[1],
          enc.encryptedValues[2],
          enc.inputProof,
        ],
      });
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelegateBackoffice = async (revoke = false) => {
    if (!isCurator) return;
    if (!isAddress(delegateAddr)) {
      toast.error("Enter a valid zero-fund Goldsky delegate address.");
      return;
    }
    setBusyAction(revoke ? "c-revoke" : "c-delegate");
    try {
      const token = delegateToken === "cUSDC" ? ADDRESSES.cUsdcMock : ADDRESSES.cWbnbMock;
      if (revoke) {
        await sendTx({
          label: `Revoke ${delegateToken} back-office delegation`,
          address: ADDRESSES.creditVault,
          abi: CREDIT_VAULT_ABI,
          functionName: "revokeBackofficeTokenView",
          args: [token, getAddress(delegateAddr)],
        });
      } else {
        const exp = BigInt(Math.floor(Date.now() / 1000) + 14 * 24 * 3600);
        await sendTx({
          label: `Delegate ${delegateToken} view to Goldsky back-office`,
          address: ADDRESSES.creditVault,
          abi: CREDIT_VAULT_ABI,
          functionName: "delegateTokenViewToBackoffice",
          args: [token, getAddress(delegateAddr), exp],
        });
      }
    } catch {
      // handled
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      {/* Page Title & Wallet Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E4] pb-5 md:flex-row md:items-end">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald">1-WALLET JUDGE SANDBOX</Badge>
            <Badge variant="neutral">DEFAULT PROFILE: $50K / 75% LTV / 85% LIQ</Badge>
            {fheStage !== "idle" && (
              <Badge variant="ochre">
                {fheStage === "encrypting"
                  ? "FHE Encrypting…"
                  : fheStage === "decrypting"
                  ? "KMS Decrypting…"
                  : fheStage === "signing"
                  ? "Wallet Signature…"
                  : "Confirming Chain 97…"}
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111110] sm:text-3xl">
            Confidential Credit Console
          </h1>
          <p className="text-xs text-[#57534E]">
            Complete the entire LP, Borrower, Keeper, and Passport flow with one MetaMask wallet on
            BNB Smart Chain Testnet (Chain ID 97).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!address ? (
            <Button onClick={connect} disabled={isConnecting}>
              <Wallet className="h-3.5 w-3.5" />
              {isConnecting ? "Connecting…" : "Connect MetaMask (Chain 97)"}
            </Button>
          ) : (
            <>
              {isWrongChain && (
                <Button variant="ochre" onClick={switchToBscTestnet}>
                  Switch to Chain 97
                </Button>
              )}
              <Badge variant="neutral" className="py-1.5">
                {shortAddr(address, 6, 4)}
                {tbnbBalanceNum !== null && (
                  <span
                    className={`ml-1.5 border-l border-[#E7E5E4] pl-1.5 ${
                      isLowTbnb ? "text-[#B45309]" : "text-[#111110]"
                    }`}
                  >
                    {tbnbBalanceNum.toFixed(4)} tBNB
                  </span>
                )}
                {isCurator && <span className="ml-1 text-[#15803D]">· Curator</span>}
              </Badge>
              <Button variant="outline" size="sm" onClick={disconnect}>
                Disconnect
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Judge Gas & Wallet-Free Fallback Banner */}
      {(!address || isLowTbnb) && (
        <div
          className={`flex flex-col justify-between gap-3 rounded-sm border px-4 py-3 text-xs sm:flex-row sm:items-center ${
            isLowTbnb
              ? "border-[#B45309]/35 bg-[#FFFBEB] text-[#57534E]"
              : "border-[#E7E5E4] bg-[#FFFFFF] text-[#57534E]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className={`mt-0.5 h-4 w-4 shrink-0 ${
                isLowTbnb ? "text-[#B45309]" : "text-[#57534E]"
              }`}
            />
            <div>
              {isLowTbnb ? (
                <>
                  <strong className="font-semibold text-[#111110]">
                    Low Testnet Gas ({tbnbBalanceNum?.toFixed(4)} tBNB):
                  </strong>{" "}
                  Live BSC Testnet FHE transactions require ~0.01 tBNB. Claim free{" "}
                  <span className="font-mono text-[#111110]">tBNB</span> from the BNB Chain Faucet
                  or inspect verified live proofs without spending gas on{" "}
                  <span className="font-mono text-[#111110]">/proof</span>.
                </>
              ) : (
                <>
                  <strong className="font-semibold text-[#111110]">
                    No MetaMask or 0 tBNB?
                  </strong>{" "}
                  Inspect all 41 verified v3 Chain 97 transactions, silent-zero liquidation proofs, and
                  live <span className="font-mono text-[#111110]">ACL Denied</span> checks
                  wallet-free — or grab free testnet gas before connecting.
                </>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-[11px]">
            <a
              href="https://www.bnbchain.org/en/testnet-faucet"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] px-2.5 py-1.5 text-[#111110] hover:border-[#111110]"
            >
              BNB Testnet Faucet
              <ArrowUpRight className="h-3 w-3" />
            </a>
            <Link
              href="/proof"
              className="inline-flex items-center gap-1 rounded-sm border border-[#15803D]/30 bg-[#F0FDF4] px-2.5 py-1.5 text-[#15803D] hover:border-[#15803D]"
            >
              Wallet-Free /proof
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Inline Testnet Faucet & Operator Prep Strip */}
      <Card>
        <div className="flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Droplets className="h-3.5 w-3.5 text-[#B45309]" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#111110]">
                Testnet Token &amp; ERC-7984 Operator Prep
              </span>
            </div>
            <p className="text-xs text-[#57534E]">
              Mints permissionless testnet ERC-20s, wraps into real ERC-7984 tokens, and calls{" "}
              <span className="font-mono text-[#111110]">setOperator(CreditVault)</span> if not yet
              authorized (3–4 MetaMask confirmations; skips operator tx once set).
            </p>
            <p className="text-[11px] text-[#57534E]">
              <span className="font-mono font-medium text-[#15803D]">KMS Decrypt:</span> Gasless (0
              tBNB) EIP-712 permit — proves wallet ownership to Zama KMS off-chain.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={prepUsdcFaucet}
              disabled={!address || busyAction !== null}
            >
              {busyAction === "faucet-usdc"
                ? "Preparing cUSDCMock…"
                : chainState?.isUsdcOp
                ? "Mint + Wrap 10,000 cUSDC (3 txs)"
                : "Mint + Wrap (3–4 txs) · cUSDC"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={prepWbnbFaucet}
              disabled={!address || busyAction !== null}
            >
              {busyAction === "faucet-wbnb"
                ? "Preparing cWBNBMock…"
                : chainState?.isWbnbOp
                ? "Mint + Wrap 10 cWBNB (3 txs)"
                : "Mint + Wrap (3–4 txs) · cWBNB"}
            </Button>
            <Button
              variant="emerald"
              size="sm"
              onClick={decryptMyVault}
              disabled={!address || busyAction !== null}
            >
              <Unlock className="h-3.5 w-3.5" />
              {busyAction === "decrypt-all" ? "Decrypting KMS…" : "Decrypt My Handles (KMS)"}
            </Button>
          </div>
        </div>

        {/* Live Operator, Gas & Plaintext Status Bar */}
        <div className="grid grid-cols-2 gap-px border-t border-[#E7E5E4] bg-[#E7E5E4] sm:grid-cols-5">
          <div className="bg-[#FAFAF8] px-4 py-2.5 font-mono text-[11px] tnum">
            <span className="text-[#57534E]">tBNB Gas: </span>
            <span className={isLowTbnb ? "text-[#B45309] font-semibold" : "text-[#111110]"}>
              {tbnbBalanceNum !== null ? tbnbBalanceNum.toFixed(4) : "—"}
            </span>
          </div>
          <div className="bg-[#FAFAF8] px-4 py-2.5 font-mono text-[11px] tnum">
            <span className="text-[#57534E]">USDCMock: </span>
            <span className="text-[#111110]">
              {chainState ? formatMicro(chainState.usdcBal) : "—"}
            </span>
          </div>
          <div className="bg-[#FAFAF8] px-4 py-2.5 font-mono text-[11px] tnum">
            <span className="text-[#57534E]">cUSDC Operator: </span>
            <span className={chainState?.isUsdcOp ? "text-[#15803D]" : "text-[#57534E]"}>
              {chainState ? (chainState.isUsdcOp ? "Authorized" : "Not Set") : "—"}
            </span>
          </div>
          <div className="bg-[#FAFAF8] px-4 py-2.5 font-mono text-[11px] tnum">
            <span className="text-[#57534E]">WBNBMock: </span>
            <span className="text-[#111110]">
              {chainState ? formatMicro(chainState.wbnbBal, 6, 4) : "—"}
            </span>
          </div>
          <div className="bg-[#FAFAF8] px-4 py-2.5 font-mono text-[11px] tnum col-span-2 sm:col-span-1">
            <span className="text-[#57534E]">cWBNB Operator: </span>
            <span className={chainState?.isWbnbOp ? "text-[#15803D]" : "text-[#57534E]"}>
              {chainState ? (chainState.isWbnbOp ? "Authorized" : "Not Set") : "—"}
            </span>
          </div>
        </div>
      </Card>

      {/* Single restrained showpiece on /app: Live NumberFlow Decrypted Vault Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
              My LP Deposit (cUSDC)
            </span>
            {decrypted.lpBalance !== null ? (
              <Badge variant="emerald">KMS Decrypted</Badge>
            ) : (
              <Badge variant="neutral">Encrypted</Badge>
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            {decrypted.lpBalance !== null ? (
              <>
                $<NumberFlow value={decrypted.lpBalance} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
              </>
            ) : (
              <span className="text-[#57534E]">••••••••</span>
            )}
          </div>
          <p className="mt-1.5 truncate font-mono text-[10px] text-[#57534E] tnum">
            {chainState ? shortHash(chainState.lpBalHandle, 12, 6) : "Connect wallet to read handle"}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
              My Collateral (cWBNB)
            </span>
            {decrypted.collateral !== null ? (
              <Badge variant="emerald">KMS Decrypted</Badge>
            ) : (
              <Badge variant="neutral">Encrypted</Badge>
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            {decrypted.collateral !== null ? (
              <>
                <NumberFlow value={decrypted.collateral} format={{ minimumFractionDigits: 2, maximumFractionDigits: 4 }} />{" "}
                <span className="text-xs font-normal text-[#57534E]">cWBNB</span>
              </>
            ) : (
              <span className="text-[#57534E]">••••••••</span>
            )}
          </div>
          <p className="mt-1.5 truncate font-mono text-[10px] text-[#57534E] tnum">
            {chainState ? shortHash(chainState.collateralHandle, 12, 6) : "Encrypted euint64 slot"}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
              My Drawn Debt (cUSDC)
            </span>
            {decrypted.debt !== null ? (
              <Badge variant="emerald">KMS Decrypted</Badge>
            ) : (
              <Badge variant="neutral">Encrypted</Badge>
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            {decrypted.debt !== null ? (
              <>
                $<NumberFlow value={decrypted.debt} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
              </>
            ) : (
              <span className="text-[#57534E]">••••••••</span>
            )}
          </div>
          <p className="mt-1.5 truncate font-mono text-[10px] text-[#57534E] tnum">
            {chainState ? shortHash(chainState.debtHandle, 12, 6) : "Encrypted euint64 slot"}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
              Live BNB / USD Oracle
            </span>
            <Badge variant={oracle?.isShocked ? "ochre" : "emerald"}>
              {oracle?.isShocked ? "Shock Active" : "Chainlink"}
            </Badge>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            {oracle ? (
              <>
                $<NumberFlow value={oracle.priceUsd} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
              </>
            ) : (
              <span className="text-base text-[#57534E]">Loading…</span>
            )}
          </div>
          <p className="mt-1.5 font-mono text-[10px] text-[#57534E] tnum">
            {decrypted.cUsdcBalance !== null
              ? `Wallet: $${decrypted.cUsdcBalance.toFixed(2)} cUSDC · ${decrypted.cWbnbBalance?.toFixed(4)} cWBNB`
              : "Click Decrypt My Handles to reveal balances"}
          </p>
        </Card>
      </div>

      {/* Latest Passport Receipt Banner (if issued in this session) */}
      {lastPassport && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#15803D]/30 bg-[#F0FDF4] px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#15803D]" />
            <span className="font-medium text-[#111110]">
              Issued 1-Bit Passport #{lastPassport.passportId} ({lastPassport.kind}) for Verifier{" "}
              <span className="font-mono">{shortAddr(lastPassport.verifier)}</span>
            </span>
          </div>
          <a
            href={bscScanTx(lastPassport.txHash)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-[#15803D] underline"
          >
            BscScan Receipt
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Four Hairline Role Tabs */}
      <Tabs defaultValue="borrower" className="w-full">
        <TabsList>
          <TabsTrigger value="lp">LP Liquidity Vault</TabsTrigger>
          <TabsTrigger value="borrower">Borrower Credit</TabsTrigger>
          <TabsTrigger value="keeper">Keeper Liquidation Probe</TabsTrigger>
          <TabsTrigger value="curator">Curator Controls</TabsTrigger>
        </TabsList>

        {/* TAB 1: LP LIQUIDITY VAULT */}
        <TabsContent value="lp" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Supply &amp; Withdraw cUSDCMock (Principal-Only Custody)</CardTitle>
                <CardDescription>
                  Deposits pre-cap at remaining vault capacity before pulling tokens so excess funds
                  never enter custody uncredited. <strong>LP principal withdrawals are live</strong>{" "}
                  and strictly capped to your own encrypted principal balance &amp;{" "}
                  <span className="font-mono">_poolPrincipalCash</span> via branchless{" "}
                  <span className="font-mono">FHE.select</span>; repaid borrower interest accrues
                  transparently in the vault reserve (<span className="font-mono">_realizedInterestPool</span>)
                  while fair pro-rata encrypted yield distribution is on the roadmap.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Deposit Amount (cUSDCMock)
                  </label>
                  <div className="flex gap-2">
                    <Input value={lpDepositAmt} onChange={(e) => setLpDepositAmt(e.target.value)} />
                    <Button
                      onClick={handleDepositLP}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "lp-deposit" ? "Depositing…" : "Deposit LP"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#E7E5E4] pt-4">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Withdraw Principal (cUSDCMock · Capped to Own Principal &amp; Pool Cash)
                  </label>
                  <div className="flex gap-2">
                    <Input value={lpWithdrawAmt} onChange={(e) => setLpWithdrawAmt(e.target.value)} />
                    <Button
                      variant="outline"
                      onClick={handleWithdrawLP}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "lp-withdraw" ? "Withdrawing…" : "Withdraw LP"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Mint 1-Bit LP Position Passport</CardTitle>
                <CardDescription>
                  Calls <span className="font-mono">proveMinPosition(minAmount, verifier)</span> to
                  mint an isolated 1-bit <span className="font-mono">ebool</span> proving your LP
                  deposit exceeds a threshold without revealing your exact balance.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Minimum LP Balance Threshold (USDC)
                  </label>
                  <Input
                    value={lpMinPassportAmt}
                    onChange={(e) => setLpMinPassportAmt(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Counterparty Verifier Address
                  </label>
                  <Input
                    value={lpVerifierAddr}
                    onChange={(e) => setLpVerifierAddr(e.target.value)}
                  />
                </div>
                <Button
                  variant="emerald"
                  className="w-full"
                  onClick={handleProveMinLp}
                  disabled={!address || busyAction !== null}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  {busyAction === "lp-passport" ? "Issuing Passport…" : "Issue 1-Bit LP Passport"}
                </Button>
                <p className="text-[11px] text-[#57534E]">
                  Disclosure: <span className="font-mono">FHE.allow</span> grants permanent read
                  access to only this single 1-bit handle—never your underlying deposit balance.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: BORROWER CREDIT */}
        <TabsContent value="borrower" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Collateral Custody (cWBNBMock)</CardTitle>
                <CardDescription>
                  Fresh wallets automatically inherit the Curator&apos;s encrypted default sandbox
                  profile (<span className="font-mono">$50,000 max line · 75% LTV · 85% Liq</span>),
                  while risk ceiling handles remain ACL-restricted to the Curator.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Supply Collateral (cWBNBMock)
                  </label>
                  <div className="flex gap-2">
                    <Input value={collatAmt} onChange={(e) => setCollatAmt(e.target.value)} />
                    <Button
                      onClick={handleSupplyCollateral}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "b-supply" ? "Supplying…" : "Supply cWBNB"}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#E7E5E4] pt-4">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Withdraw Collateral (Branchless LTV Guard)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={withdrawCollatAmt}
                      onChange={(e) => setWithdrawCollatAmt(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      onClick={handleWithdrawCollateral}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "b-withdraw" ? "Withdrawing…" : "Withdraw cWBNB"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Confidential Credit Draw &amp; Repayment</CardTitle>
                <CardDescription>
                  Draws <span className="font-mono">cUSDCMock</span> without exposing debt size.
                  Exceeding LTV, pool liquidity, or the Curator&apos;s oblivious credit ceiling
                  silently transfers <span className="font-mono text-[#B91C1C]">0</span> with no revert.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Borrow Amount (cUSDCMock)
                  </label>
                  <div className="flex gap-2">
                    <Input value={borrowAmt} onChange={(e) => setBorrowAmt(e.target.value)} />
                    <Button
                      onClick={() => handleBorrow()}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "b-borrow" ? "Drawing…" : "Draw Credit"}
                    </Button>
                  </div>
                </div>

                {/* Adversarial "Try to Break It" button */}
                <div className="rounded-sm border border-[#B91C1C]/25 bg-[#FEF2F2] p-3">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#B91C1C]">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Try to Break It: Over-Ceiling Draw ($100,000)
                      </span>
                      <p className="text-[11px] text-[#57534E]">
                        Exceeds the hidden $50k ceiling &amp; LTV — confirms silent zero settlement.
                      </p>
                    </div>
                    <Button
                      variant="crimson"
                      size="sm"
                      onClick={() => handleBorrow("100000", true)}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "b-adversarial" ? "Testing…" : "Test Silent Zero"}
                    </Button>
                  </div>
                  {lastOverLimitResult && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#B91C1C]/20 pt-2 font-mono text-[11px] tnum">
                      <span className="text-[#B91C1C]">
                        Nonce #{lastOverLimitResult.nonce} · Silent Zero (no revert, gas{" "}
                        {lastOverLimitResult.gasUsed.toLocaleString()})
                        {lastOverLimitResult.approvedClear === false && " · KMS borrowApproved=false"}
                      </span>
                      <a
                        href={bscScanTx(lastOverLimitResult.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#111110] underline"
                      >
                        {shortHash(lastOverLimitResult.txHash, 8, 4)}
                      </a>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-[#E7E5E4] pt-4">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Repay Debt (cUSDCMock · Capped at Accrued Debt)
                  </label>
                  <div className="flex gap-2">
                    <Input value={repayAmt} onChange={(e) => setRepayAmt(e.target.value)} />
                    <Button
                      variant="outline"
                      onClick={handleRepay}
                      disabled={!address || busyAction !== null}
                    >
                      {busyAction === "b-repay" ? "Repaying…" : "Repay Debt"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 1-Bit Solvency Passport */}
          <Card>
            <CardHeader>
              <CardTitle>Mint Point-in-Time 1-Bit Solvency Passport</CardTitle>
              <CardDescription>
                Requires nonzero collateral (empty wallets always fail) and proves health factor ≥
                threshold (e.g., <span className="font-mono">12000</span> = 1.20×,{" "}
                <span className="font-mono">15000</span> = 1.50×) at the recorded issuance block &amp;
                timestamp.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
              <div className="space-y-1.5">
                <label className="font-mono text-[11px] text-[#57534E]">
                  Min Health Factor (bps, 10000 = 1.00x)
                </label>
                <Input
                  value={solvencyMinBps}
                  onChange={(e) => setSolvencyMinBps(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-mono text-[11px] text-[#57534E]">Verifier Address</label>
                <Input
                  value={solvencyVerifier}
                  onChange={(e) => setSolvencyVerifier(e.target.value)}
                />
              </div>
              <Button
                variant="emerald"
                onClick={handleProveSolvency}
                disabled={!address || busyAction !== null}
              >
                <KeyRound className="h-3.5 w-3.5" />
                {busyAction === "b-passport" ? "Minting…" : "Mint Solvency Passport"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: KEEPER LIQUIDATION PROBE */}
        <TabsContent value="keeper" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Anti-Liquidation-Hunting Probe</CardTitle>
                  <CardDescription>
                    No public liquidation price or position sizes exist on-chain. Healthy positions
                    silently settle <span className="font-mono text-[#B91C1C]">0</span> with zero
                    revert while keeping collateral, debt, and{" "}
                    <span className="font-mono">liquidationTriggered</span> ACL-denied (keepers infer
                    settlement only from their own post-tx token balance delta).
                  </CardDescription>
                </div>
                <Badge variant="crimson">Zero Revert Side-Channel</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Seeded Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-[#57534E]">Seeded Presets:</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setKeeperTarget(DEPLOYMENTS.seededActorsPublic.borrower2)}
                >
                  Borrower2 (Healthy · 10 cWBNB / $1.3k)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setKeeperTarget(DEPLOYMENTS.seededActorsPublic.borrower1)}
                >
                  Borrower1 (Post-Shock · 5.23 cWBNB / $1.5k)
                </Button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Target Borrower Address
                  </label>
                  <Input value={keeperTarget} onChange={(e) => setKeeperTarget(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Repay Cap (cUSDCMock)
                  </label>
                  <Input
                    value={keeperRepayCap}
                    onChange={(e) => setKeeperRepayCap(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleLiquidateProbe}
                  disabled={!address || busyAction !== null}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {busyAction === "k-liq"
                    ? "Submitting Liquidation…"
                    : "Execute Live liquidate() Probe"}
                </Button>
                <Button
                  variant="crimson"
                  onClick={handleInspectTargetAcl}
                  disabled={busyAction !== null}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {busyAction === "k-acl"
                    ? "Checking Chain 97 ACL…"
                    : "Verify ACL Denied (Wallet-Free)"}
                </Button>
              </div>

              {aclCheckOnly && (
                <div className="rounded-sm border border-[#B91C1C]/25 bg-[#FEF2F2] p-3.5 font-mono text-[11px] tnum space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#B91C1C]">
                      Live Chain 97 ACL Check · Target {shortAddr(aclCheckOnly.target)}
                    </span>
                    <Badge variant={aclCheckOnly.collatAllowed || aclCheckOnly.debtAllowed ? "emerald" : "crimson"}>
                      {aclCheckOnly.collatAllowed || aclCheckOnly.debtAllowed ? "Authorized (Owner/Curator)" : "ACL Denied"}
                    </Badge>
                  </div>
                  <div className="text-[#57534E]">
                    Collateral Handle: <span className="text-[#111110]">{shortHash(aclCheckOnly.collatHandle, 14, 8)}</span>{" "}
                    · persistAllowed = <span className="text-[#B91C1C]">{String(aclCheckOnly.collatAllowed)}</span>
                  </div>
                  <div className="text-[#57534E]">
                    Debt Handle: <span className="text-[#111110]">{shortHash(aclCheckOnly.debtHandle, 14, 8)}</span>{" "}
                    · persistAllowed = <span className="text-[#B91C1C]">{String(aclCheckOnly.debtAllowed)}</span>
                  </div>
                </div>
              )}

              {keeperProbeResult && (
                <div className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-4 space-y-2 font-mono text-[11px] tnum">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#111110]">
                      Liquidation Nonce #{keeperProbeResult.nonce} Settled (No Revert)
                    </span>
                    <a
                      href={bscScanTx(keeperProbeResult.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#15803D] underline"
                    >
                      {shortHash(keeperProbeResult.txHash, 10, 6)}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="text-[#57534E]">
                    Gas Used: <span className="text-[#111110]">{keeperProbeResult.gasUsed.toLocaleString()}</span>{" "}
                    · Target: <span className="text-[#111110]">{shortAddr(keeperProbeResult.target)}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Badge variant={keeperProbeResult.collatAcl ? "emerald" : "crimson"}>
                      Collateral: {keeperProbeResult.collatAcl ? "Allowed" : "ACL Denied"}
                    </Badge>
                    <Badge variant={keeperProbeResult.debtAcl ? "emerald" : "crimson"}>
                      Debt: {keeperProbeResult.debtAcl ? "Allowed" : "ACL Denied"}
                    </Badge>
                    <Badge variant={keeperProbeResult.liqAcl ? "emerald" : "crimson"}>
                      liquidationTriggered: {keeperProbeResult.liqAcl ? "Allowed" : "ACL Denied"}
                    </Badge>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: CURATOR CONTROLS */}
        <TabsContent value="curator" className="space-y-4">
          {!isCurator && (
            <div className="flex items-start gap-2.5 rounded-sm border border-[#B45309]/30 bg-[#FFFBEB] p-3.5 text-xs text-[#57534E]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <strong className="font-semibold text-[#111110]">Read-Only View:</strong> Curator
                controls are gated on-chain to{" "}
                <span className="font-mono text-[#111110]">
                  {vaultMeta ? shortAddr(vaultMeta.curator, 8, 6) : shortAddr(DEPLOYMENTS.seededActorsPublic.curator, 8, 6)}
                </span>
                . Non-curator wallets can inspect live oracle state and configuration below.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>Oracle Router &amp; Stress-Test Shock</CardTitle>
                  <button
                    type="button"
                    onClick={refreshPublic}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[#57534E] hover:text-[#111110] cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Refresh
                  </button>
                </div>
                <CardDescription>
                  Production pricing reads live Chainlink BNB/USD. Stress shock is an explicitly
                  disclosed testnet toggle emitting <span className="font-mono">PriceShockSet</span>{" "}
                  and <span className="font-mono">PriceShockCleared</span>.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3 font-mono text-xs tnum">
                  <div>
                    <div className="text-[10px] text-[#57534E]">ACTIVE PRICE</div>
                    <div className="mt-0.5 font-semibold text-[#111110]">
                      {oracle ? `$${oracle.priceUsd.toFixed(2)}` : "Loading…"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#57534E]">MODE</div>
                    <div className="mt-0.5">
                      <Badge variant={oracle?.isShocked ? "ochre" : "emerald"}>
                        {oracle?.isShocked ? "Stress Shock" : "Chainlink Live"}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-mono text-[11px] text-[#57534E]">
                    Shock Price (USD / BNB)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={shockUsdInput}
                      onChange={(e) => setShockUsdInput(e.target.value)}
                      disabled={!isCurator}
                    />
                    <Button
                      variant="ochre"
                      onClick={handleSetPriceShock}
                      disabled={!isCurator || busyAction !== null}
                    >
                      Set Shock
                    </Button>
                    <Button
                      variant="emerald"
                      onClick={handleClearPriceShock}
                      disabled={!isCurator || busyAction !== null}
                    >
                      Clear Shock
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bespoke Oblivious Risk Underwriting</CardTitle>
                <CardDescription>
                  Encrypts per-borrower <span className="font-mono">maxCreditLine</span>,{" "}
                  <span className="font-mono">maxLtvBps</span>, and{" "}
                  <span className="font-mono">liqThresholdBps</span> under curator-only ACL.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  placeholder="Borrower address (0x...)"
                  value={curBorrower}
                  onChange={(e) => setCurBorrower(e.target.value)}
                  disabled={!isCurator}
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    placeholder="Line USDC"
                    value={curMaxLine}
                    onChange={(e) => setCurMaxLine(e.target.value)}
                    disabled={!isCurator}
                  />
                  <Input
                    placeholder="LTV bps"
                    value={curMaxLtv}
                    onChange={(e) => setCurMaxLtv(e.target.value)}
                    disabled={!isCurator}
                  />
                  <Input
                    placeholder="Liq bps"
                    value={curLiqThresh}
                    onChange={(e) => setCurLiqThresh(e.target.value)}
                    disabled={!isCurator}
                  />
                </div>
                <Button
                  className="w-full"
                  onClick={handleSetBespokeProfile}
                  disabled={!isCurator || busyAction !== null}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Set Encrypted Borrower Profile
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* IACL Goldsky Back-Office Token Delegation */}
          <Card>
            <CardHeader>
              <CardTitle>IACL Goldsky Back-Office Token View Delegation</CardTitle>
              <CardDescription>
                Delegates <span className="font-mono">CreditVault</span>&apos;s user-decryption view
                on <span className="font-mono">cUSDCMock</span> or{" "}
                <span className="font-mono">cWBNBMock</span> to a dedicated zero-fund Goldsky Turbo
                Pipeline delegate key (14-day revocable window).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  variant={delegateToken === "cUSDC" ? "default" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => setDelegateToken("cUSDC")}
                >
                  cUSDC
                </Button>
                <Button
                  type="button"
                  variant={delegateToken === "cWBNB" ? "default" : "outline"}
                  size="sm"
                  className="flex-1"
                  onClick={() => setDelegateToken("cWBNB")}
                >
                  cWBNB
                </Button>
              </div>
              <Input
                className="sm:col-span-2"
                placeholder="Zero-fund Goldsky delegate address (0x...)"
                value={delegateAddr}
                onChange={(e) => setDelegateAddr(e.target.value)}
                disabled={!isCurator}
              />
              <div className="flex gap-2">
                <Button
                  variant="emerald"
                  className="flex-1"
                  onClick={() => handleDelegateBackoffice(false)}
                  disabled={!isCurator || busyAction !== null}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Delegate
                </Button>
                <Button
                  variant="crimson"
                  onClick={() => handleDelegateBackoffice(true)}
                  disabled={!isCurator || busyAction !== null}
                >
                  Revoke
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
