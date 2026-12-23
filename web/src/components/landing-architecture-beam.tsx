"use client";

import React, { useRef } from "react";
import { ShieldCheck, Lock, Landmark, KeyRound, Activity, Database } from "lucide-react";
import { AnimatedBeam } from "@/components/magicui/animated-beam";
import { Badge } from "@/components/ui/badge";

export function LandingArchitectureBeam() {
  const containerRef = useRef<HTMLDivElement>(null);
  const lpRef = useRef<HTMLDivElement>(null);
  const borrowerRef = useRef<HTMLDivElement>(null);
  const vaultRef = useRef<HTMLDivElement>(null);
  const drawRef = useRef<HTMLDivElement>(null);
  const passportRef = useRef<HTMLDivElement>(null);
  const goldskyRef = useRef<HTMLDivElement>(null);

  return (
    <div className="rounded-sm border border-[#E7E5E4] bg-[#FFFFFF]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E4] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#111110]">
            Encrypted Credit Architecture
          </span>
          <Badge variant="emerald">Dual ERC-7984 Custody</Badge>
        </div>
        <span className="font-mono text-[11px] text-[#57534E] tnum">
          Zama FHEVM · Chain ID 97
        </span>
      </div>

      {/* Desktop / tablet interactive beam diagram */}
      <div
        ref={containerRef}
        className="relative grid grid-cols-1 gap-4 px-4 py-6 sm:px-6 md:grid-cols-3 md:items-center md:gap-8 md:py-9"
      >
        {/* Left Inputs */}
        <div className="relative z-10 flex flex-col gap-4">
          <div
            ref={lpRef}
            className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110]">
                <Landmark className="h-3.5 w-3.5 text-[#15803D]" />
                Institutional LP
              </span>
              <span className="font-mono text-[10px] text-[#57534E]">cUSDCMock</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#57534E]">
              Supplies real encrypted liquidity; principal withdrawals are live while repaid interest accrues in the vault reserve.
            </p>
          </div>

          <div
            ref={borrowerRef}
            className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110]">
                <Lock className="h-3.5 w-3.5 text-[#B45309]" />
                Borrower Collateral
              </span>
              <span className="font-mono text-[10px] text-[#57534E]">cWBNBMock</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#57534E]">
              Posts real encrypted collateral; credit ceiling &amp; LTV stay hidden under curator ACL.
            </p>
          </div>
        </div>

        {/* Center FHE Engine */}
        <div className="relative z-10 flex justify-center">
          <div
            ref={vaultRef}
            className="w-full rounded-sm border border-[#111110] bg-[#111110] p-4 text-[#FAFAF8]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wide">
                <ShieldCheck className="h-4 w-4 text-[#4ADE80]" />
                CreditVault
              </span>
              <span className="rounded-sm border border-white/20 px-1.5 py-0.5 font-mono text-[10px] text-white/80">
                FHE.select
              </span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-white/75">
              No public liquidation price or position sizes on-chain. Healthy probes silently settle{" "}
              <span className="font-mono text-white">0</span> with zero revert leak; underwater
              positions settle atomically in ERC-7984 tokens with bad-debt keeper capping.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/15 pt-2.5 font-mono text-[10px] tnum">
              <div>
                <div className="text-white/55">TX HCU PEAK (V3)</div>
                <div className="text-white">10.53M / 20M</div>
              </div>
              <div>
                <div className="text-white/55">HEALTHY PROBE</div>
                <div className="text-[#4ADE80]">0 SEIZED</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Outputs */}
        <div className="relative z-10 flex flex-col gap-3">
          <div
            ref={drawRef}
            className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110]">
                <Activity className="h-3.5 w-3.5 text-[#15803D]" />
                Confidential Credit Draw
              </span>
              <span className="font-mono text-[10px] text-[#15803D]">euint64</span>
            </div>
            <p className="mt-1 text-[11px] text-[#57534E]">
              Over-ceiling draws settle <span className="font-mono text-[#B91C1C]">0</span> silently.
            </p>
          </div>

          <div
            ref={passportRef}
            className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110]">
                <KeyRound className="h-3.5 w-3.5 text-[#15803D]" />
                1-Bit Solvency Passport
              </span>
              <span className="font-mono text-[10px] text-[#15803D]">ebool</span>
            </div>
            <p className="mt-1 text-[11px] text-[#57534E]">
              Proves health or LP size to verifiers without exposing balances.
            </p>
          </div>

          <div
            ref={goldskyRef}
            className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111110]">
                <Database className="h-3.5 w-3.5 text-[#B45309]" />
                Goldsky Back-Office
              </span>
              <span className="font-mono text-[10px] text-[#57534E]">IACL</span>
            </div>
            <p className="mt-1 text-[11px] text-[#57534E]">
              Delegated <span className="font-mono">zama.decrypted_transfers</span> reconciliation.
            </p>
          </div>
        </div>

        {/* Animated Beams (hidden on stacked small screens so there is zero overlap) */}
        <div className="hidden md:block">
          <AnimatedBeam
            containerRef={containerRef}
            fromRef={lpRef}
            toRef={vaultRef}
            curvature={-28}
            gradientStartColor="#15803D"
            gradientStopColor="#111110"
            duration={4.5}
          />
          <AnimatedBeam
            containerRef={containerRef}
            fromRef={borrowerRef}
            toRef={vaultRef}
            curvature={28}
            gradientStartColor="#B45309"
            gradientStopColor="#111110"
            duration={4.8}
            delay={0.6}
          />
          <AnimatedBeam
            containerRef={containerRef}
            fromRef={vaultRef}
            toRef={drawRef}
            curvature={-30}
            gradientStartColor="#111110"
            gradientStopColor="#15803D"
            duration={4.4}
            delay={0.3}
          />
          <AnimatedBeam
            containerRef={containerRef}
            fromRef={vaultRef}
            toRef={passportRef}
            curvature={0}
            gradientStartColor="#111110"
            gradientStopColor="#15803D"
            duration={4.6}
            delay={0.9}
          />
          <AnimatedBeam
            containerRef={containerRef}
            fromRef={vaultRef}
            toRef={goldskyRef}
            curvature={30}
            gradientStartColor="#111110"
            gradientStopColor="#B45309"
            duration={5.0}
            delay={1.2}
          />
        </div>
      </div>
    </div>
  );
}
