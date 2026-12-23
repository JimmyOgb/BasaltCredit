"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  createWalletClient,
  custom,
  getAddress,
  type Abi,
  type Address,
  type EIP1193Provider,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { toast } from "sonner";
import { ADDRESSES } from "@/data/deployments";
import { bscTestnetChain, publicClient } from "@/lib/chain";
import { bscScanTx, shortAddr } from "@/lib/utils";

declare global {
  interface Window {
    ethereum?: EIP1193Provider & {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, cb: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, cb: (...args: unknown[]) => void) => void;
    };
  }
}

export type FheStage = "idle" | "encrypting" | "signing" | "confirming" | "decrypting";

interface EncryptResultShape {
  encryptedValues: readonly Hex[];
  inputProof: Hex;
}

interface WalletContextValue {
  address: Address | null;
  chainId: number | null;
  isWrongChain: boolean;
  isConnecting: boolean;
  fheStage: FheStage;
  connect: () => Promise<Address | null>;
  disconnect: () => void;
  switchToBscTestnet: () => Promise<boolean>;
  encryptUint64: (contractAddress: Address, values: bigint[]) => Promise<EncryptResultShape>;
  decryptHandles: (
    items: { encryptedValue: Hex; contractAddress: Address }[]
  ) => Promise<Record<Hex, bigint | boolean | string>>;
  sendTx: (params: {
    label: string;
    address: Address;
    abi: Abi | readonly unknown[];
    functionName: string;
    args?: readonly unknown[];
  }) => Promise<TransactionReceipt>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

const BSC_TESTNET_HEX = "0x61";

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [fheStage, setFheStage] = useState<FheStage>("idle");

  // Lazily created ZamaSDK instance — disposed & reset on account or chain change
  const sdkRef = useRef<{
    account: Address;
    chainId: number;
    sdk: {
      encrypt: (params: {
        values: { type: "euint64"; value: bigint }[];
        contractAddress: Address;
        userAddress: Address;
      }) => Promise<EncryptResultShape>;
      decryption: {
        decryptValues: (
          inputs: { encryptedValue: Hex; contractAddress: Address }[]
        ) => Promise<Record<Hex, bigint | boolean | string>>;
      };
      dispose?: () => void;
    };
  } | null>(null);

  const resetSdk = useCallback(() => {
    if (sdkRef.current) {
      try {
        sdkRef.current.sdk.dispose?.();
      } catch {
        // ignore dispose errors
      }
      sdkRef.current = null;
    }
  }, []);

  useEffect(() => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!eth?.on) return;

    const handleAccountsChanged = (accounts: unknown) => {
      resetSdk();
      const arr = Array.isArray(accounts) ? accounts : [];
      if (arr.length > 0 && typeof arr[0] === "string") {
        setAddress(getAddress(arr[0]));
      } else {
        setAddress(null);
      }
    };

    const handleChainChanged = (hexId: unknown) => {
      resetSdk();
      if (typeof hexId === "string") {
        setChainId(parseInt(hexId, 16));
      }
    };

    eth.on("accountsChanged", handleAccountsChanged);
    eth.on("chainChanged", handleChainChanged);
    return () => {
      eth.removeListener?.("accountsChanged", handleAccountsChanged);
      eth.removeListener?.("chainChanged", handleChainChanged);
      resetSdk();
    };
  }, [resetSdk]);

  const switchToBscTestnet = useCallback(async (): Promise<boolean> => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!eth) {
      toast.error("No browser wallet detected. Install MetaMask to send live Chain 97 transactions.");
      return false;
    }
    try {
      await eth.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: BSC_TESTNET_HEX }],
      });
      setChainId(97);
      resetSdk();
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4902) {
        try {
          await eth.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: BSC_TESTNET_HEX,
                chainName: "BNB Smart Chain Testnet",
                nativeCurrency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
                rpcUrls: [ADDRESSES.rpcUrl],
                blockExplorerUrls: ["https://testnet.bscscan.com"],
              },
            ],
          });
          setChainId(97);
          resetSdk();
          return true;
        } catch (addErr) {
          toast.error(`Failed to add BSC Testnet: ${(addErr as Error)?.message || "Rejected"}`);
          return false;
        }
      }
      toast.error(`Network switch failed: ${(err as Error)?.message || "Rejected"}`);
      return false;
    }
  }, [resetSdk]);

  const connect = useCallback(async (): Promise<Address | null> => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!eth) {
      toast.error("MetaMask or EIP-1193 wallet not found in this browser.");
      return null;
    }
    setIsConnecting(true);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      if (!accounts?.length) return null;
      const checksummed = getAddress(accounts[0]);
      setAddress(checksummed);

      const rawChain = (await eth.request({ method: "eth_chainId" })) as string;
      const numericChain = parseInt(rawChain, 16);
      setChainId(numericChain);
      resetSdk();

      if (numericChain !== 97) {
        toast.info("Switching wallet to BNB Smart Chain Testnet (Chain ID 97)…");
        await switchToBscTestnet();
      } else {
        toast.success(`Connected ${shortAddr(checksummed)} on BSC Testnet (97)`);
      }
      return checksummed;
    } catch (err) {
      toast.error((err as Error)?.message || "Wallet connection rejected.");
      return null;
    } finally {
      setIsConnecting(false);
    }
  }, [resetSdk, switchToBscTestnet]);

  const disconnect = useCallback(() => {
    resetSdk();
    setAddress(null);
    toast.info("Disconnected wallet session.");
  }, [resetSdk]);

  const ensureSdk = useCallback(async () => {
    const eth = typeof window !== "undefined" ? window.ethereum : undefined;
    if (!eth || !address) {
      throw new Error("Connect a BSC Testnet wallet first.");
    }
    if (chainId !== 97) {
      const ok = await switchToBscTestnet();
      if (!ok) throw new Error("Wallet must be on BNB Smart Chain Testnet (Chain ID 97).");
    }

    if (sdkRef.current && sdkRef.current.account === address && sdkRef.current.chainId === 97) {
      return sdkRef.current.sdk;
    }

    // Dynamic client-only import keeps WASM & browser APIs strictly out of SSR
    const [{ ZamaSDK, MemoryStorage }, { bscTestnet }, { web }, { createConfig }] =
      await Promise.all([
        import("@zama-fhe/sdk"),
        import("@zama-fhe/sdk/chains"),
        import("@zama-fhe/sdk/web"),
        import("@zama-fhe/sdk/viem"),
      ]);

    const walletClient = createWalletClient({
      account: address,
      chain: bscTestnetChain,
      transport: custom(eth),
    });

    const zamaChain = {
      ...bscTestnet,
      network: ADDRESSES.rpcUrl,
      relayerUrl: ADDRESSES.relayerUrl,
    };

    const config = createConfig({
      chains: [zamaChain],
      publicClient,
      walletClient,
      ethereum: eth,
      relayers: {
        // Single-thread fallback works cleanly without COOP/COEP headers that break MetaMask popups
        [zamaChain.id]: web({ offloadEncrypt: "auto", timeout: 180_000 }),
      },
      storage: new MemoryStorage(),
    });

    const sdk = new ZamaSDK(config) as unknown as NonNullable<typeof sdkRef.current>["sdk"];
    sdkRef.current = { account: address, chainId: 97, sdk };
    return sdk;
  }, [address, chainId, switchToBscTestnet]);

  const encryptUint64 = useCallback(
    async (contractAddress: Address, values: bigint[]): Promise<EncryptResultShape> => {
      if (!address) throw new Error("Connect wallet first.");
      setFheStage("encrypting");
      const toastId = toast.loading("Encrypting inputs with Zama FHE (Chain 97 relayer)…");
      try {
        const sdk = await ensureSdk();
        const res = await sdk.encrypt({
          values: values.map((value) => ({ type: "euint64" as const, value })),
          contractAddress,
          userAddress: address,
        });
        toast.dismiss(toastId);
        return res;
      } catch (err) {
        toast.dismiss(toastId);
        throw err;
      } finally {
        setFheStage("idle");
      }
    },
    [address, ensureSdk]
  );

  const decryptHandles = useCallback(
    async (items: { encryptedValue: Hex; contractAddress: Address }[]) => {
      setFheStage("decrypting");
      const toastId = toast.loading("Requesting EIP-712 permit & KMS decryption…");
      try {
        const sdk = await ensureSdk();
        const out = await sdk.decryption.decryptValues(items);
        toast.dismiss(toastId);
        return out;
      } catch (err) {
        toast.dismiss(toastId);
        throw err;
      } finally {
        setFheStage("idle");
      }
    },
    [ensureSdk]
  );

  const sendTx = useCallback(
    async ({
      label,
      address: contractAddress,
      abi,
      functionName,
      args = [],
    }: {
      label: string;
      address: Address;
      abi: Abi | readonly unknown[];
      functionName: string;
      args?: readonly unknown[];
    }): Promise<TransactionReceipt> => {
      const eth = typeof window !== "undefined" ? window.ethereum : undefined;
      if (!eth || !address) throw new Error("Connect wallet first.");
      if (chainId !== 97) {
        const ok = await switchToBscTestnet();
        if (!ok) throw new Error("Switch wallet to BSC Testnet (Chain ID 97).");
      }

      const walletClient = createWalletClient({
        account: address,
        chain: bscTestnetChain,
        transport: custom(eth),
      });

      setFheStage("signing");
      const toastId = toast.loading(`${label}: waiting for wallet signature…`);
      try {
        let gas: bigint | undefined;
        try {
          const est = await publicClient.estimateContractGas({
            account: address,
            address: contractAddress,
            abi: abi as Abi,
            functionName,
            args,
          });
          gas = (est * 125n) / 100n + 25_000n;
        } catch {
          gas = undefined;
        }

        const hash = await walletClient.writeContract({
          address: contractAddress,
          abi: abi as Abi,
          functionName,
          args,
          type: "legacy",
          gasPrice: 1_000_000_000n,
          ...(gas ? { gas } : {}),
        });

        setFheStage("confirming");
        toast.loading(`${label}: confirming on BSC Testnet…`, { id: toastId });
        const receipt = await publicClient.waitForTransactionReceipt({
          hash,
          confirmations: 1,
          timeout: 120_000,
        });

        if (receipt.status !== "success") {
          toast.error(`${label} reverted on-chain`, {
            id: toastId,
            action: {
              label: "BscScan",
              onClick: () => window.open(bscScanTx(hash), "_blank", "noopener,noreferrer"),
            },
          });
          throw new Error(`${label} reverted (${hash})`);
        }

        toast.success(`${label} confirmed (gas ${Number(receipt.gasUsed).toLocaleString()})`, {
          id: toastId,
          action: {
            label: "View on BscScan",
            onClick: () => window.open(bscScanTx(hash), "_blank", "noopener,noreferrer"),
          },
        });
        return receipt;
      } catch (err) {
        toast.error((err as Error)?.message?.slice(0, 140) || `${label} failed`, { id: toastId });
        throw err;
      } finally {
        setFheStage("idle");
      }
    },
    [address, chainId, switchToBscTestnet]
  );

  return (
    <WalletContext.Provider
      value={{
        address,
        chainId,
        isWrongChain: Boolean(address && chainId !== null && chainId !== 97),
        isConnecting,
        fheStage,
        connect,
        disconnect,
        switchToBscTestnet,
        encryptUint64,
        decryptHandles,
        sendTx,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
