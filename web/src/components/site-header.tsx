"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { ADDRESSES } from "@/data/deployments";
import { fetchLiveOracle, type LiveOracleSnapshot } from "@/lib/chain";
import { bscScanAddr, cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/app", label: "Sandbox" },
  { href: "/proof", label: "Proof Explorer" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [oracle, setOracle] = useState<LiveOracleSnapshot | null>(null);
  const [oracleError, setOracleError] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLiveOracle()
      .then((snap) => {
        if (active) {
          setOracle(snap);
          setOracleError(false);
        }
      })
      .catch(() => {
        if (active) setOracleError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E7E5E4] bg-[#FAFAF8]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-6">
          <Link
            href="/"
            className="shrink-0 font-mono text-sm font-semibold tracking-[0.18em] text-[#111110]"
          >
            BASALTCREDIT
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-[#111110] text-[#FAFAF8]"
                      : "text-[#57534E] hover:bg-[#F5F5F4] hover:text-[#111110]"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <a
              href={bscScanAddr(ADDRESSES.creditVault)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-xs font-medium text-[#57534E] transition-colors hover:text-[#111110]"
            >
              Contract
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] px-2.5 py-1 font-mono text-[11px] text-[#57534E] tnum">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full animate-pulse-dot",
                oracleError
                  ? "bg-[#B91C1C]"
                  : oracle?.isShocked
                  ? "bg-[#B45309]"
                  : "bg-[#15803D]"
              )}
            />
            <span className="hidden sm:inline">BSC Testnet · 97</span>
            <span className="sm:hidden">Chain 97</span>
            {oracle && (
              <span className="border-l border-[#E7E5E4] pl-2 text-[#111110]">
                BNB ${oracle.priceUsd.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Mobile navigation rail */}
      <div className="flex items-center justify-between gap-2 border-t border-[#E7E5E4] px-4 py-1.5 md:hidden">
        <div className="flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-[#111110] text-[#FAFAF8]"
                    : "text-[#57534E] hover:text-[#111110]"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
        <a
          href={bscScanAddr(ADDRESSES.creditVault)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-mono text-[11px] text-[#57534E] hover:text-[#111110]"
        >
          BscScan
          <ArrowUpRight className="h-3 w-3" />
        </a>
      </div>
    </header>
  );
}
