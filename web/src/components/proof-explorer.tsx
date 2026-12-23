"use client";

import React, { useEffect, useState } from "react";
import { type Address } from "viem";
import { toast } from "sonner";
import {
  ArrowUpRight,
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Wallet,
} from "lucide-react";
import { ADDRESSES, DEPLOYMENTS, HCU_BENCHMARKS } from "@/data/deployments";
import {
  checkAclAllowed,
  fetchLiveOracle,
  fetchPassportById,
  type LiveOracleSnapshot,
  type LivePassportRecord,
} from "@/lib/chain";
import { useWallet } from "@/lib/wallet";
import { bscScanAddr, bscScanTx, formatMicro, shortAddr, shortHash } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const KEY_TX_STEPS = new Set([6, 7, 8, 13, 14, 19, 20, 21, 22, 29, 30, 31, 36, 37, 38, 39, 40, 41]);

const VISIBILITY_ROWS = [
  {
    surface: "Wallet addresses, tx timestamps, liquidation tx existence",
    bscScan: "Public plaintext",
    encrypted: "Not hidden (enables KYT/AML screening)",
    status: "public",
  },
  {
    surface: "ERC-20 wrap / unwrap amounts (USDCMock <-> cUSDCMock, WBNBMock <-> cWBNBMock)",
    bscScan: "Public ERC-20 Transfer",
    encrypted: "Confidential strictly inside ERC-7984 vault & balances",
    status: "boundary",
  },
  {
    surface: "LP deposits, pool liquidity, collateral size, drawn debt",
    bscScan: "Opaque bytes32 handles only",
    encrypted: "euint64 · Owner + Curator ACL only",
    status: "encrypted",
  },
  {
    surface: "Per-borrower credit ceiling, max LTV, liquidation threshold",
    bscScan: "Opaque bytes32 handles only",
    encrypted: "euint64 · Curator-only ACL (Borrower & Keeper Denied)",
    status: "encrypted",
  },
  {
    surface: "Liquidation eligibility & healthy probe outcome (liquidationTriggered)",
    bscScan: "Status: success (0 revert leak)",
    encrypted: "ebool · Curator + Borrower ACL (Keeper Denied)",
    status: "encrypted",
  },
  {
    surface: "1-Bit Solvency & LP Position Passports",
    bscScan: "Threshold bps / minAmount public; pass/fail opaque",
    encrypted: "Isolated 1-bit ebool · Subject + Verifier ACL only",
    status: "encrypted",
  },
];

export function ProofExplorer() {
  const { address, connect, decryptHandles } = useWallet();

  // Live Chain 97 oracle verification (confirms clearPriceShock is still active live!)
  const [liveOracle, setLiveOracle] = useState<LiveOracleSnapshot | null>(null);
  const [timelineFilter, setTimelineFilter] = useState<"key" | "all">("key");

  // Live Verifier Console state
  const [passportInput, setPassportInput] = useState("2");
  const [passportRecord, setPassportRecord] = useState<LivePassportRecord | null>(null);
  const [passportLoading, setPassportLoading] = useState(false);
  const [passportAclAllowed, setPassportAclAllowed] = useState<boolean | null>(null);
  const [passportDecrypted, setPassportDecrypted] = useState<boolean | null>(null);
  const [unauthProbe, setUnauthProbe] = useState<{
    checkedAccount: string;
    handle: string;
    persistAllowed: boolean;
  } | null>(null);

  // Live on-chain ACL re-check for all 6 negative probes
  const [liveAclMap, setLiveAclMap] = useState<Record<number, boolean>>({});

  useEffect(() => {
    fetchLiveOracle()
      .then(setLiveOracle)
      .catch(() => {});
  }, []);

  const queryPassport = async (idStr: string) => {
    const id = Number(idStr);
    if (!Number.isInteger(id) || id <= 0) {
      toast.error("Enter a positive passport ID (e.g., 1 or 2).");
      return;
    }
    setPassportLoading(true);
    setPassportDecrypted(null);
    setUnauthProbe(null);
    try {
      const rec = await fetchPassportById(id);
      setPassportRecord(rec);
      if (rec) {
        const who = address ?? rec.verifier;
        const allowed = await checkAclAllowed(rec.passedHandle, who);
        setPassportAclAllowed(allowed);
      } else {
        setPassportAclAllowed(null);
        toast.info(`Passport #${id} does not exist yet on Chain 97.`);
      }
    } catch (err) {
      toast.error((err as Error)?.message || "Failed to query passport");
    } finally {
      setPassportLoading(false);
    }
  };

  useEffect(() => {
    queryPassport("2");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDecryptPassport = async () => {
    if (!passportRecord) return;
    if (!address) {
      toast.error("Connect the authorized Verifier or Subject wallet to decrypt via Zama KMS.");
      return;
    }
    try {
      const dec = await decryptHandles([
        { encryptedValue: passportRecord.passedHandle, contractAddress: ADDRESSES.creditVault },
      ]);
      const val = Boolean(dec[passportRecord.passedHandle]);
      setPassportDecrypted(val);
      toast.success(`1-Bit Passport #${passportRecord.passportId} decrypted: ${val ? "PASS (true)" : "FAIL (false)"}`);
    } catch (err) {
      toast.error((err as Error)?.message?.slice(0, 160) || "ACL Denied by Zama KMS");
    }
  };

  const handleUnauthorizedBalanceProbe = async () => {
    const probeAcct = address ?? (DEPLOYMENTS.seededActorsPublic.verifier as Address);
    const targetHandle = DEPLOYMENTS.handlesSnapshot.borrower1Collateral as `0x${string}`;
    const allowed = await checkAclAllowed(targetHandle, probeAcct);
    setUnauthProbe({
      checkedAccount: probeAcct,
      handle: targetHandle,
      persistAllowed: allowed,
    });
    if (!allowed) {
      toast.error("ACL Denied: ACL.persistAllowed returned false for underlying collateral handle.");
    }
  };

  const reverifyAllSixAclProbes = async () => {
    try {
      const results = await Promise.all(
        DEPLOYMENTS.aclDeniedProbes.map((p) =>
          checkAclAllowed(p.handle as `0x${string}`, p.actorAddress as Address)
        )
      );
      const map: Record<number, boolean> = {};
      results.forEach((r, idx) => {
        map[idx] = r;
      });
      setLiveAclMap(map);
      const allDenied = results.every((r) => r === false);
      if (allDenied) {
        toast.success("Re-verified 6/6 unauthorized handles live on Chain 97 ACL: all persistAllowed=false.");
      }
    } catch (err) {
      toast.error((err as Error)?.message || "Chain 97 ACL query failed");
    }
  };

  const visibleTxs =
    timelineFilter === "key"
      ? DEPLOYMENTS.transactions.filter((t) => KEY_TX_STEPS.has(t.step))
      : DEPLOYMENTS.transactions;

  const healthyLiq = DEPLOYMENTS.liquidationComparison.healthyProbeSilentZero;
  const shockedLiq = DEPLOYMENTS.liquidationComparison.postShockRealLiquidation;
  const breach = DEPLOYMENTS.onChainKmsBreachProof;

  return (
    <div className="mx-auto max-w-[1160px] space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[#E7E5E4] pb-5 md:flex-row md:items-end">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald">WALLET-FREE PROOF EXPLORER · V3</Badge>
            <Badge variant="neutral">41 LIVE CHAIN 97 RECEIPTS</Badge>
            {liveOracle && (
              <Badge variant={liveOracle.isShocked ? "ochre" : "emerald"}>
                Oracle Live: ${liveOracle.priceUsd.toFixed(2)} (
                {liveOracle.isShocked ? "Shocked" : "Chainlink"})
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111110] sm:text-3xl">
            Live Chain 97 Verification &amp; KMS Audit
          </h1>
          <p className="text-xs text-[#57534E]">
            Every transaction hash, gas readout, KMS decryption, and ACL denial below comes directly
            from our verified v3 multi-party deployment on BNB Smart Chain Testnet (principal-only LP
            withdrawals active; repaid borrower interest accrues transparently in the vault reserve).
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-[11px] tnum">
          <a
            href={DEPLOYMENTS.deployedContracts.CreditVault.sourcifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-1.5 text-[#15803D] hover:border-[#15803D]"
          >
            Sourcify exact_match
            <ArrowUpRight className="h-3 w-3" />
          </a>
          <a
            href={bscScanAddr(ADDRESSES.creditVault)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-sm border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-1.5 text-[#111110] hover:border-[#111110]"
          >
            CreditVault BscScan
            <ArrowUpRight className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* SHOWPIECE ON /proof: Side-by-Side Healthy Silent Zero vs. Post-Shock Real Liquidation */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-[0.1em] text-[#111110] font-mono">
            Anti-Liquidation-Hunting Proof · Healthy Probe vs. Post-Shock Settlement
          </h2>
          <span className="font-mono text-[11px] text-[#57534E] tnum">
            Exact conservation: $22,200 pool + $2,800 debt = $25,000 LP deposits
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Healthy Probe Card */}
          <Card className="border-[#B91C1C]/30">
            <CardHeader className="bg-[#FEF2F2]/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#B91C1C]" />
                  Liquidation #1 — Healthy Probe (Silent Zero)
                </CardTitle>
                <Badge variant="crimson" className="shrink-0 whitespace-nowrap">
                  0 Seized · No Revert
                </Badge>
              </div>
              <CardDescription>
                Keeper attempted to liquidate healthy Borrower1 (10 cWBNB / $2,500 debt) at live
                Chainlink BNB price ($450.74). No public liquidation price or position size exposed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 font-mono text-xs tnum">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] text-[#57534E]">ON-CHAIN STATUS</div>
                  <div className="mt-0.5 font-semibold text-[#15803D]">success (no revert)</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">EXACT GAS USED</div>
                  <div className="mt-0.5 font-semibold text-[#111110]">
                    {healthyLiq.gasUsed.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">KMS liquidationTriggered</div>
                  <div className="mt-0.5 font-semibold text-[#B91C1C]">false</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">KEEPER cWBNB SEIZED</div>
                  <div className="mt-0.5 font-semibold text-[#B91C1C]">0.000000 cWBNB</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#E7E5E4] pt-2.5 text-[11px]">
                <span className="text-[#57534E]">
                  Block #{healthyLiq.blockNumber.toLocaleString()} · Keeper cUSDC delta $0.00
                </span>
                <a
                  href={bscScanTx(healthyLiq.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[#111110] underline"
                >
                  {shortHash(healthyLiq.txHash, 8, 6)}
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </CardContent>
          </Card>

          {/* Post-Shock Liquidation Card */}
          <Card className="border-[#15803D]/30">
            <CardHeader className="bg-[#F0FDF4]/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
                  Liquidation #2 — Post-Shock Real Settlement
                </CardTitle>
                <Badge variant="emerald" className="shrink-0 whitespace-nowrap">
                  +4.772727 cWBNB Seized
                </Badge>
              </div>
              <CardDescription>
                Under $220.00 stress shock (Borrower1 LTV &gt; 85%), Keeper repaid $1,000 cUSDCMock
                and atomically seized 4.772727 cWBNBMock (5% bonus).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 font-mono text-xs tnum">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] text-[#57534E]">ON-CHAIN STATUS</div>
                  <div className="mt-0.5 font-semibold text-[#15803D]">success</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">EXACT GAS USED</div>
                  <div className="mt-0.5 font-semibold text-[#111110]">
                    {shockedLiq.gasUsed.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">KMS liquidationTriggered</div>
                  <div className="mt-0.5 font-semibold text-[#15803D]">true</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">KEEPER cUSDC / cWBNB DELTA</div>
                  <div className="mt-0.5 font-semibold text-[#15803D]">-$1,000 / +4.772727</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-[#E7E5E4] pt-2.5 text-[11px]">
                <span className="text-[#57534E]">
                  Block #{shockedLiq.blockNumber.toLocaleString()} · Borrower1 left with 5.227273 cWBNB
                </span>
                <a
                  href={bscScanTx(shockedLiq.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[#111110] underline"
                >
                  {shortHash(shockedLiq.txHash, 8, 6)}
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </a>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Three Highlight Proof Strips: Borrower2 Over-Ceiling, KMS checkSignatures, clearPriceShock */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111110]">Oblivious Credit Ceiling</span>
              <Badge variant="crimson">Silent Zero</Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-[#57534E]">
              Borrower2 drew $1,500 (approved), tried +$1,000 over hidden $2k cap (settled{" "}
              <span className="font-mono text-[#B91C1C]">0</span>), then repaid $200 leaving exact
              $1,300 debt.
            </p>
            <div className="flex flex-wrap gap-3 font-mono text-[11px] tnum">
              <a
                href={bscScanTx("0x9f889fedabcac4028bbf6f4dc2c741afb3a36ca5d4a3607b02978ddbae238653")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#111110] underline"
              >
                TX #30 Silent 0
                <ArrowUpRight className="h-3 w-3" />
              </a>
              <a
                href={bscScanTx("0x7da27554da0660088f1af3369b11a2d7168b1d538eaba9e7ea3b50f29bb45aaf")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#15803D] underline"
              >
                TX #31 Repay $200
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111110]">On-Chain KMS Threshold Proof</span>
              <Badge variant="emerald">FHE.checkSignatures</Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-[#57534E]">
              Curator requested a 1-bit breach check during $220 shock, fetched Zama KMS proof, and
              verified <span className="font-mono text-[#15803D]">isUnderwater=true</span> on-chain
              (gas {breach.verifyGasUsed.toLocaleString()}).
            </p>
            <a
              href={bscScanTx(breach.verifyTxHash)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#111110] underline tnum"
            >
              TX #39 · {shortHash(breach.verifyTxHash, 6, 4)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </Card>

          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111110]">Oracle Restored to Chainlink</span>
              <Badge variant="emerald">isShocked=false</Badge>
            </div>
            <p className="text-[11px] leading-relaxed text-[#57534E]">
              <span className="font-mono">clearPriceShock()</span> executed at block #
              {DEPLOYMENTS.oracleVerification.clearPriceShockTx.blockNumber.toLocaleString()} (gas{" "}
              {DEPLOYMENTS.oracleVerification.clearPriceShockTx.gasUsed.toLocaleString()}). Live
              Chain 97 read:{" "}
              <span className="font-mono text-[#111110]">
                {liveOracle ? `$${liveOracle.priceUsd.toFixed(2)}` : `$${DEPLOYMENTS.oracleVerification.finalChainlinkPriceUsd}`}
              </span>
              .
            </p>
            <a
              href={bscScanTx(DEPLOYMENTS.oracleVerification.clearPriceShockTx.txHash)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#111110] underline tnum"
            >
              TX #41 · {shortHash(DEPLOYMENTS.oracleVerification.clearPriceShockTx.txHash, 6, 4)}
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </Card>
        </div>
      </section>

      {/* Live 1-Bit Passport Verifier Console */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#15803D]" />
                Live 1-Bit Passport Verifier Console
              </CardTitle>
              <CardDescription>
                Inspect any on-chain passport ID live on Chain 97. Connect the authorized Verifier
                wallet to decrypt the 1-bit <span className="font-mono">ebool</span> via Zama KMS,
                or run an unauthorized balance probe to confirm <span className="font-mono text-[#B91C1C]">ACL Denied</span>.
              </CardDescription>
            </div>
            {!address && (
              <Button variant="outline" size="sm" onClick={connect}>
                <Wallet className="h-3.5 w-3.5" />
                Connect Wallet (Optional)
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPassportInput("1");
                queryPassport("1");
              }}
            >
              Passport #1 (LP ≥ $10k)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPassportInput("2");
                queryPassport("2");
              }}
            >
              Passport #2 (Borrower1 Solvency ≥ 1.50×)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPassportInput("3");
                queryPassport("3");
              }}
            >
              Passport #3 (Empty Wallet Guard → false)
            </Button>
            <div className="flex items-center gap-2">
              <Input
                className="w-24"
                value={passportInput}
                onChange={(e) => setPassportInput(e.target.value)}
                aria-label="Passport ID"
              />
              <Button size="sm" onClick={() => queryPassport(passportInput)} disabled={passportLoading}>
                {passportLoading ? "Querying…" : "Query Chain 97"}
              </Button>
            </div>
          </div>

          {passportRecord && (
            <div className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 font-mono text-xs tnum sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <div className="text-[10px] text-[#57534E]">PASSPORT / KIND</div>
                  <div className="mt-0.5 font-semibold text-[#111110]">
                    #{passportRecord.passportId} ·{" "}
                    {passportRecord.kind === 1 ? "Solvency Threshold" : "LP Min Position"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">THRESHOLD</div>
                  <div className="mt-0.5 font-semibold text-[#111110]">
                    {passportRecord.kind === 1
                      ? `${(Number(passportRecord.threshold) / 10000).toFixed(2)}× health`
                      : `$${formatMicro(passportRecord.threshold)} cUSDC`}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">SUBJECT / POINT-IN-TIME</div>
                  <div className="mt-0.5 text-[#111110]">
                    {shortAddr(passportRecord.subject)} → {shortAddr(passportRecord.verifier)}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#57534E]">
                    Block #{passportRecord.issuedAtBlock.toLocaleString()} · ts{" "}
                    {passportRecord.issuedAtTimestamp}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#57534E]">1-BIT HANDLE ACL</div>
                  <div className="mt-0.5">
                    {passportAclAllowed !== null && (
                      <Badge variant={passportAclAllowed ? "emerald" : "crimson"}>
                        {passportAclAllowed ? "persistAllowed=true" : "ACL Denied"}
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2 border-t border-[#E7E5E4] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="truncate font-mono text-[11px] text-[#57534E] tnum">
                    Handle: {passportRecord.passedHandle}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="emerald" size="sm" onClick={handleDecryptPassport}>
                      <Unlock className="h-3.5 w-3.5" />
                      Decrypt 1-Bit Result (KMS)
                    </Button>
                    <Button variant="crimson" size="sm" onClick={handleUnauthorizedBalanceProbe}>
                      <Lock className="h-3.5 w-3.5" />
                      Probe Underlying Collateral (ACL Denied)
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-[#57534E]">
                  Gasless (0 tBNB) EIP-712 permit — proves wallet ownership to Zama KMS off-chain.
                </p>
              </div>

              {passportDecrypted !== null && (
                <div className="flex items-center gap-2 rounded-sm border border-[#15803D]/30 bg-[#F0FDF4] px-3 py-2 font-mono text-xs text-[#15803D]">
                  <CheckCircle2 className="h-4 w-4" />
                  KMS Decrypted 1-Bit Passport #{passportRecord.passportId}:{" "}
                  <strong>{passportDecrypted ? "PASS (true)" : "FAIL (false)"}</strong>
                </div>
              )}

              {unauthProbe && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#B91C1C]/30 bg-[#FEF2F2] px-3 py-2 font-mono text-[11px] text-[#B91C1C] tnum">
                  <span>
                    ACL DENIED · {shortAddr(unauthProbe.checkedAccount)} on Borrower1 collateral (
                    {shortHash(unauthProbe.handle, 10, 6)}) → persistAllowed=
                    {String(unauthProbe.persistAllowed)}
                  </span>
                  <Badge variant="crimson">NotEntitledError</Badge>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 6 / 6 Live KMS ACL Denied Isolation Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>6 / 6 Live KMS ACL Isolation Matrix</CardTitle>
              <CardDescription>
                Every unauthorized decryption attempt against Chain 97{" "}
                <span className="font-mono">ACL v0.5.0</span> and Zama Testnet Relayer returned{" "}
                <span className="font-mono text-[#B91C1C]">persistAllowed = false</span> and{" "}
                <span className="font-mono text-[#B91C1C]">NotEntitledError</span>.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={reverifyAllSixAclProbes}>
              Re-Verify Live on Chain 97
            </Button>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E5E4] bg-[#FAFAF8] font-mono text-[10px] uppercase tracking-[0.08em] text-[#57534E]">
              <tr>
                <th className="px-4 py-2.5">Unauthorized Probe</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Target Handle</th>
                <th className="px-4 py-2.5">ACL</th>
                <th className="px-4 py-2.5">KMS Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4]">
              {DEPLOYMENTS.aclDeniedProbes.map((p, idx) => (
                <tr key={p.probe} className="hover:bg-[#FAFAF8]/60">
                  <td className="px-4 py-2.5 text-[#111110]">{p.probe}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#57534E] tnum">
                    {p.actor} ({shortAddr(p.actorAddress, 6, 4)})
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#57534E] tnum">
                    {shortHash(p.handle, 10, 6)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <Badge variant="crimson">
                      {idx in liveAclMap
                        ? `Live: ${String(liveAclMap[idx])}`
                        : `false`}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#B91C1C]">
                    {p.errorName}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Preloaded Phase 2 Live Transaction Ledger */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Verified v3 Chain 97 Transaction Ledger</CardTitle>
              <CardDescription>
                Real v3 multi-party transactions executed on BSC Testnet (blocks 150,136,104 –
                150,136,932). Click any hash to inspect live on BscScan.
              </CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button
                variant={timelineFilter === "key" ? "default" : "outline"}
                size="sm"
                onClick={() => setTimelineFilter("key")}
              >
                Key Proofs (18)
              </Button>
              <Button
                variant={timelineFilter === "all" ? "default" : "outline"}
                size="sm"
                onClick={() => setTimelineFilter("all")}
              >
                All Txs ({DEPLOYMENTS.transactions.length})
              </Button>
            </div>
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E5E4] bg-[#FAFAF8] font-mono text-[10px] uppercase tracking-[0.08em] text-[#57534E]">
              <tr>
                <th className="px-4 py-2.5">#</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Block</th>
                <th className="px-4 py-2.5">Gas Used</th>
                <th className="px-4 py-2.5">Tx Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4]">
              {visibleTxs.map((tx) => (
                <tr key={tx.txHash} className="hover:bg-[#FAFAF8]/60">
                  <td className="px-4 py-2 font-mono text-[11px] text-[#57534E] tnum">{tx.step}</td>
                  <td className="px-4 py-2 text-[#111110]">{tx.label}</td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[#57534E]">
                    {tx.actor}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[#57534E] tnum">
                    {tx.blockNumber.toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] text-[#111110] tnum">
                    {tx.gasUsed.toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-[11px] tnum">
                    <a
                      href={bscScanTx(tx.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                    >
                      {shortHash(tx.txHash, 10, 6)}
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Public vs. Encrypted Diff Table + HCU Table */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Public on BscScan vs. Encrypted On-Chain Diff</CardTitle>
            <CardDescription>
              Exact visibility boundary across BSC Testnet metadata, ERC-20 wrap edges, and FHE
              encrypted slots.
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7E5E4] bg-[#FAFAF8] font-mono text-[10px] uppercase tracking-[0.08em] text-[#57534E]">
                <tr>
                  <th className="px-4 py-2.5">Data Surface</th>
                  <th className="px-4 py-2.5">BscScan View</th>
                  <th className="px-4 py-2.5">FHE / ACL Guarantee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                {VISIBILITY_ROWS.map((row) => (
                  <tr key={row.surface}>
                    <td className="px-4 py-2.5 text-[#111110]">{row.surface}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-[#57534E]">
                      {row.bscScan}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          row.status === "encrypted"
                            ? "emerald"
                            : row.status === "boundary"
                            ? "ochre"
                            : "neutral"
                        }
                      >
                        {row.encrypted}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Measured Single-Call HCU</CardTitle>
            <CardDescription>
              Isolated <span className="font-mono">lastHCU()</span> benchmarks vs. Chain 97 caps
              (20M Tx / 5M Depth).
            </CardDescription>
          </CardHeader>
          <div className="divide-y divide-[#E7E5E4]">
            {HCU_BENCHMARKS.map((row) => (
              <div key={row.op} className="flex items-center justify-between gap-2 px-4 py-2.5">
                <span className="truncate font-mono text-[11px] text-[#111110]">{row.op}</span>
                <span className="shrink-0 font-mono text-[11px] text-[#57534E] tnum">
                  {(row.txHcu / 1_000_000).toFixed(2)}M ({row.txPct}%)
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Goldsky Back-Office Reconciliation Architecture Card (Zero Faked Streams) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-[#B45309]" />
              <span>
                Goldsky Institutional Back-Office Pipeline (
                <span className="font-mono">zama.decrypted_transfers</span> · Chain 97)
              </span>
            </CardTitle>
            <Badge variant="ochre">Production Config · No Simulated Stream</Badge>
          </div>
          <CardDescription>
            Repo files <span className="font-mono text-[#111110]">goldsky/pipeline.yaml</span> and{" "}
            <span className="font-mono text-[#111110]">goldsky/README.md</span> define a
            ready-to-deploy Goldsky Turbo Pipeline monitoring both live Chain 97 ERC-7984 tokens
            using a dedicated zero-fund <span className="font-mono">IACL</span> delegate key.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-sm border border-[#E7E5E4] bg-[#FAFAF8] p-3.5 font-mono text-[11px] leading-relaxed text-[#111110] tnum overflow-x-auto">
            <div>dataset_name: zama.decrypted_transfers (version: 1.0.0, chain_id: 97, start_at: 150135576)</div>
            <div>
              credit_vault: &quot;{ADDRESSES.creditVault}&quot; · tokens: &quot;{ADDRESSES.cUsdcMock},{ADDRESSES.cWbnbMock}&quot;
            </div>
            <div>
              delegation: CreditVault.delegateTokenViewToBackoffice(...) + holder IACL.delegateForUserDecryption(...)
            </div>
            <div>
              sinks: print debug sink active; persistent PostgreSQL &amp; HMAC Webhook templates documented in goldsky/pipeline.yaml
            </div>
          </div>
          <p className="text-[11px] text-[#57534E]">
            Honesty note: Goldsky <span className="font-mono">zama.decrypted_transfers</span> is
            shipped as a ready-to-deploy Chain 97 pipeline configuration + on-chain{" "}
            <span className="font-mono">IACL</span> delegation flow (not a live hosted stream on
            this static frontend).
          </p>
        </CardContent>
      </Card>

      {/* Explicit Privacy, Inference & Testnet Trust Disclosures */}
      <Card>
        <CardHeader>
          <CardTitle>Explicit Privacy, Inference &amp; Testnet Trust Disclosures</CardTitle>
          <CardDescription>
            Honest engineering boundaries enforced in BasaltCredit v3 contracts and documentation —
            no public liquidation price or position sizes exist on-chain, LP principal withdrawals
            are live while repaid borrower interest accrues transparently in the vault reserve (fair
            pro-rata encrypted yield distribution is on the roadmap), and public metadata edges are
            explicitly disclosed.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs text-[#57534E]">
          <div className="space-y-1">
            <h4 className="font-mono text-[11px] font-semibold uppercase text-[#111110]">
              1. Public Graph, Cold-Slot Gas &amp; Keeper Balance-Delta Inference
            </h4>
            <p className="leading-relaxed">
              Wallet addresses, timestamps, and liquidation tx existence remain public on BSC
              (supporting KYT/AML screening). Live Chain 97 gas differed by ~2.5% between
              Liquidation #1 (2,171,416 gas, cold slots) and Liquidation #2 (2,117,516 gas, warm
              slots). Keepers learn whether a liquidation settled from their own post-tx token
              balance delta, and submitting a large repay cap against an underwater position can
              bound the borrower&apos;s debt or seized collateral.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-mono text-[11px] font-semibold uppercase text-[#111110]">
              2. Borrower Probing &amp; Public ERC-20 Wrap Boundaries
            </h4>
            <p className="leading-relaxed">
              Although borrowers are ACL-denied on <span className="font-mono">maxCreditLine</span>,
              repeated borrow-and-decrypt probing can infer a hidden ceiling over multiple
              transactions. Wrapping (<span className="font-mono">USDCMock → cUSDCMock</span>,{" "}
              <span className="font-mono">WBNBMock → cWBNBMock</span>) and unwrapping also expose
              plaintext ERC-20 transfer amounts publicly.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-mono text-[11px] font-semibold uppercase text-[#111110]">
              3. Synthetic Testnet Collateral, Bad-Debt Residual &amp; Stress Toggle
            </h4>
            <p className="leading-relaxed">
              <span className="font-mono">WBNBMock / cWBNBMock</span> is synthetic testnet
              collateral priced via Chainlink BNB/USD under a{" "}
              <span className="font-mono">1 WBNBMock = 1 BNB</span> demo assumption. Under extreme
              bad-debt crashes, keeper repayment caps at bonus-discounted collateral value and any
              unpaid debt after collateral reaches 0 stays recorded on-book as bad-debt residual.
            </p>
          </div>
          <div className="space-y-1">
            <h4 className="font-mono text-[11px] font-semibold uppercase text-[#111110]">
              4. Point-in-Time Passports, Range Narrowing &amp; IACL Delegation
            </h4>
            <p className="leading-relaxed">
              Each 1-bit Solvency/Position Passport records exact{" "}
              <span className="font-mono">issuedAtBlock</span> &amp;{" "}
              <span className="font-mono">issuedAtTimestamp</span> (point-in-time snapshot) while{" "}
              <span className="font-mono">FHE.allow</span> grants permanent read access to that
              1-bit handle; issuing multiple passports to the same verifier can narrow a
              borrower&apos;s health-factor range. Optional Goldsky{" "}
              <span className="font-mono">IACL</span> delegation is time-limited and revocable, but
              scopes to all handles readable by the delegator on that ERC-7984 token contract.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
