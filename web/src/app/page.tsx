import Link from "next/link";
import { ArrowRight, ShieldCheck, EyeOff, FileCheck2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LandingArchitectureBeam } from "@/components/landing-architecture-beam";
import { LiveOracleStrip } from "@/components/live-oracle-strip";
import { InView } from "@/components/motion-primitives/in-view";
import { DEPLOYMENTS } from "@/data/deployments";
import { bscScanTx, shortHash } from "@/lib/utils";

const STEPS = [
  {
    num: "01",
    title: "Institutional LPs Supply Real cUSDCMock",
    body: "Liquidity providers wrap USDCMock into Zama's canonical ERC-7984 cUSDCMock and deposit into CreditVault with pre-transfer capacity capping. LP principal withdrawals are live (capped strictly to each LP's own encrypted principal); repaid borrower interest accrues transparently in the vault reserve while fair pro-rata encrypted yield distribution is planned on the roadmap.",
    proofLabel: "TX #13 · LP Deposit ($25,000 cUSDC)",
    txHash: "0x9ddbecd78e35987ccd73e6ecc5a760c7da6163e8afd39cb5e4354771c8825855",
    badge: "Principal-Safe Custody",
    badgeVariant: "emerald" as const,
  },
  {
    num: "02",
    title: "Oblivious Credit Underwriting",
    body: "An immutable Risk Curator sets encrypted credit ceilings, max LTV, and liquidation thresholds under curator-only ACL. Borrowers draw credit against encrypted cWBNBMock collateral while over-limit draws settle 0 silently without reverting.",
    proofLabel: "TX #30 · Over-Ceiling Draw -> Silent 0",
    txHash: "0x9f889fedabcac4028bbf6f4dc2c741afb3a36ca5d4a3607b02978ddbae238653",
    badge: "ACL Denied on Ceiling",
    badgeVariant: "crimson" as const,
  },
  {
    num: "03",
    title: "Zero-Revert Anti-Liquidation-Hunting",
    body: "No public liquidation price or position sizes exist on-chain. Healthy liquidation probes execute inside FHE and silently settle 0 repaid / 0 seized with no revert; underwater positions settle atomically with a bad-debt repayment cap protecting keepers from overpayment.",
    proofLabel: "TX #36 · Healthy Probe (2,171,416 gas, 0 seized)",
    txHash: DEPLOYMENTS.liquidationComparison.healthyProbeSilentZero.txHash,
    badge: "Silent Zero Settlement",
    badgeVariant: "crimson" as const,
  },
  {
    num: "04",
    title: "Point-in-Time 1-Bit Passports & Reconciliation",
    body: "Borrowers and LPs mint isolated point-in-time 1-bit ebool Passports (with nonzero collateral guard and block/timestamp metadata), while optional IACL delegation configures Goldsky zama.decrypted_transfers reconciliation.",
    proofLabel: "TX #21 · Solvency Passport #2 (>= 1.50x)",
    txHash: "0x584fc2ba86fa8af9bf425ed0bf418c6df3b1e2a411013fe665f4933c9c2371fc",
    badge: "1-Bit Selective Disclosure",
    badgeVariant: "emerald" as const,
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-[1160px] space-y-12 px-4 py-10 sm:px-6 sm:py-14">
      {/* Above-the-fold editorial hero */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="emerald">LIVE ON BNB SMART CHAIN TESTNET · CHAIN ID 97</Badge>
          <Badge variant="neutral">ZAMA FHEVM · DUAL ERC-7984 CUSTODY</Badge>
        </div>

        <div className="max-w-3xl space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight text-[#111110] sm:text-5xl sm:leading-[1.08]">
            Institutional credit without public liquidation cliffs.
          </h1>
          <p className="text-sm leading-relaxed text-[#57534E] sm:text-base">
            Public DeFi exposes every borrower&apos;s collateral size, debt balance, and exact
            liquidation price—inviting predatory stop-hunting before a position ever breaches.{" "}
            <strong className="font-medium text-[#111110]">BasaltCredit</strong> keeps collateral,
            credit ceilings, and health factors encrypted end-to-end with Zama FHEVM while settling
            real ERC-7984 tokens on BNB Chain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <Link href="/app">
              Launch 1-Wallet Sandbox
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/proof">
              <span className="hidden sm:inline">Inspect Live Chain 97 Proofs (No Wallet Required)</span>
              <span className="sm:hidden">Inspect Live Proofs (No Wallet)</span>
            </Link>
          </Button>
        </div>
      </section>

      {/* Stakes Comparison Strip */}
      <section className="grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-[#E7E5E4] bg-[#E7E5E4] md:grid-cols-2">
        <div className="bg-[#FFFFFF] p-5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#B91C1C]">
            <EyeOff className="h-3.5 w-3.5" />
            Legacy Public Lending Pools
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
            Every BscScan observer can compute exact liquidation prices from plaintext collateral
            and debt slots. Predatory desks push thin liquidity into known cliffs, and institutional
            LPs leak their treasury size on deposit.
          </p>
        </div>
        <div className="bg-[#FFFFFF] p-5">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#15803D]">
            <ShieldCheck className="h-3.5 w-3.5" />
            BasaltCredit Confidential Vault
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
            Collateral (<span className="font-mono text-[#111110]">cWBNBMock</span>), liquidity (
            <span className="font-mono text-[#111110]">cUSDCMock</span>), credit ceilings, and LTV
            thresholds stay encrypted under split-role ACLs. Healthy liquidation probes settle{" "}
            <span className="font-mono text-[#111110]">0</span> without reverting; counterparties
            verify standing via 1-bit KMS passports.
          </p>
        </div>
      </section>

      {/* Single restrained showpiece visual on / */}
      <InView>
        <LandingArchitectureBeam />
      </InView>

      {/* Live Chain 97 Telemetry + Contract Strip */}
      <InView>
        <LiveOracleStrip />
      </InView>

      {/* 01 -> 04 Mechanism Walkthrough with real Chain 97 receipts */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#E7E5E4] pb-3">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#57534E]">
              Mechanism Walkthrough
            </span>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#111110]">
              How confidential credit executes on Chain 97
            </h2>
          </div>
          <Link
            href="/proof"
            className="inline-flex items-center gap-1 font-mono text-xs text-[#111110] hover:underline"
          >
            View all 41 verified v3 receipts
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {STEPS.map((s) => (
            <div
              key={s.num}
              className="flex flex-col justify-between rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-5"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#57534E] tnum">
                    {s.num}
                  </span>
                  <Badge variant={s.badgeVariant}>{s.badge}</Badge>
                </div>
                <h3 className="text-sm font-semibold text-[#111110]">{s.title}</h3>
                <p className="text-xs leading-relaxed text-[#57534E]">{s.body}</p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E7E5E4] pt-3 font-mono text-[11px] tnum">
                <span className="truncate text-[#57534E]">{s.proofLabel}</span>
                <a
                  href={bscScanTx(s.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-[#111110] underline-offset-2 hover:underline"
                >
                  {shortHash(s.txHash, 8, 4)}
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom CTA Bar */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] p-6 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111110]">
            <Lock className="h-3.5 w-3.5 text-[#15803D]" />
            Ready to test live FHE execution or inspect multi-party KMS proofs?
          </div>
          <p className="text-xs text-[#57534E]">
            Use one MetaMask wallet on <span className="font-mono">/app</span> (default $50k / 75% /
            85% sandbox profile pre-configured) or audit all 41 seeded v3 Chain 97 transactions on{" "}
            <span className="font-mono">/proof</span> without connecting a wallet.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/proof">
              <FileCheck2 className="h-3.5 w-3.5" />
              Proof Explorer
            </Link>
          </Button>
          <Button asChild>
            <Link href="/app">
              Open Sandbox
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
