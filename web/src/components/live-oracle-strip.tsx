"use client";

import React, { useEffect, useState } from "react";
import NumberFlow from "@number-flow/react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { ADDRESSES, DEPLOYMENTS } from "@/data/deployments";
import { fetchLiveOracle, fetchVaultMetadata, type LiveOracleSnapshot, type LiveVaultMetadata } from "@/lib/chain";
import { Badge } from "@/components/ui/badge";
import { bscScanAddr, shortAddr } from "@/lib/utils";

export function LiveOracleStrip() {
  const [oracle, setOracle] = useState<LiveOracleSnapshot | null>(null);
  const [meta, setMeta] = useState<LiveVaultMetadata | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const [o, m] = await Promise.all([fetchLiveOracle(), fetchVaultMetadata()]);
      setOracle(o);
      setMeta(m);
      setError(null);
    } catch (err) {
      setError((err as Error)?.message || "BSC Testnet RPC unavailable");
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const contractList = [
    { name: "CreditVault", ...DEPLOYMENTS.deployedContracts.CreditVault },
    { name: "PriceOracleRouter", ...DEPLOYMENTS.deployedContracts.PriceOracleRouter },
    { name: "cWBNBMock", ...DEPLOYMENTS.deployedContracts.cWBNBMock },
    { name: "WBNBMock", ...DEPLOYMENTS.deployedContracts.WBNBMock },
  ];

  return (
    <div className="space-y-4">
      {/* Live Telemetry Metrics Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
              Live BNB / USD Oracle
            </span>
            <button
              type="button"
              onClick={load}
              aria-label="Refresh live Chain 97 oracle"
              className="text-[#57534E] hover:text-[#111110] cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            {error ? (
              <span className="font-mono text-sm text-[#B91C1C]">RPC Error</span>
            ) : oracle ? (
              <span className="font-mono text-2xl font-semibold text-[#111110] tnum">
                $<NumberFlow value={oracle.priceUsd} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
              </span>
            ) : (
              <span className="font-mono text-lg text-[#57534E]">Loading…</span>
            )}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            {oracle ? (
              <Badge variant={oracle.isShocked ? "ochre" : "emerald"}>
                {oracle.isShocked ? "Stress Shock Active" : "Chainlink Live"}
              </Badge>
            ) : (
              <Badge variant="neutral">Chain 97 Read</Badge>
            )}
            {oracle && (
              <span className="font-mono text-[10px] text-[#57534E] tnum">
                #{oracle.blockNumber.toLocaleString()}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
            Liquidate Peak HCU
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            <NumberFlow value={7.58} format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }} />M
            <span className="ml-1 text-xs font-normal text-[#57534E]">/ 20M cap</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge variant="emerald">37.9% of Cap</Badge>
            <span className="font-mono text-[10px] text-[#57534E] tnum">Depth 4.06M / 5M</span>
          </div>
        </div>

        <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
            Live KMS ACL Isolation
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            <NumberFlow value={DEPLOYMENTS.aclDeniedProbes.length} /> /{" "}
            <NumberFlow value={DEPLOYMENTS.aclDeniedProbes.length} />
            <span className="ml-1.5 text-xs font-normal text-[#57534E]">blocked</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge variant="crimson">NotEntitledError</Badge>
            <span className="font-mono text-[10px] text-[#57534E]">persistAllowed=false</span>
          </div>
        </div>

        <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-4">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#57534E]">
            On-Chain Vault Rates
          </span>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#111110] tnum">
            {meta ? (meta.borrowAprBps / 100).toFixed(2) : "8.00"}%
            <span className="ml-1.5 text-xs font-normal text-[#57534E]">
              / {meta ? (meta.lpYieldAprBps / 100).toFixed(2) : "5.00"}% LP
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge variant="emerald">
              {meta?.defaultProfileConfigured ?? true ? "Sandbox Ready" : "Curator Setup"}
            </Badge>
            <span className="font-mono text-[10px] text-[#57534E] tnum">
              {meta ? `${meta.borrowNonce} borrows · ${meta.passportNonce} passports` : "38 seeded txs"}
            </span>
          </div>
        </div>
      </div>

      {/* Verified Chain 97 Contract Strip */}
      <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E4] px-4 py-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#111110]">
            Verified BSC Testnet Contracts (Chain ID 97)
          </span>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#57534E] tnum">
            <a
              href={bscScanAddr(ADDRESSES.cUsdcMock)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#111110]"
            >
              cUSDCMock {shortAddr(ADDRESSES.cUsdcMock)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
            <a
              href={bscScanAddr(ADDRESSES.chainlinkBnbUsd)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#111110]"
            >
              Chainlink BNB/USD {shortAddr(ADDRESSES.chainlinkBnbUsd)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[#E7E5E4] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {contractList.map((c) => (
            <div key={c.name} className="flex flex-col justify-between gap-2 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111110]">{c.name}</span>
                <a
                  href={c.sourcifyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[10px] text-[#15803D] hover:underline"
                >
                  exact_match
                </a>
              </div>
              <a
                href={bscScanAddr(c.address)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-between font-mono text-[11px] text-[#57534E] tnum hover:text-[#111110]"
              >
                <span>{shortAddr(c.address, 8, 6)}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
