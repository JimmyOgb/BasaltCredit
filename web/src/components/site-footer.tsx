import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ADDRESSES, DEPLOYMENTS } from "@/data/deployments";
import { bscScanAddr, shortAddr } from "@/lib/utils";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-[#E7E5E4] bg-[#FFFFFF]">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-4 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold tracking-[0.16em] text-[#111110]">
              BASALTCREDIT
            </span>
            <span className="font-mono text-[11px] text-[#57534E]">
              BNB Privacy Hackathon · Zama FHEVM Track
            </span>
          </div>
          <p className="text-xs text-[#57534E]">
            Live on BNB Smart Chain Testnet (Chain ID 97) with real ERC-7984 custody and Zama KMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[11px] text-[#57534E] tnum">
          <a
            href={bscScanAddr(ADDRESSES.creditVault)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#111110]"
          >
            Vault {shortAddr(ADDRESSES.creditVault)}
            <ArrowUpRight className="h-3 w-3" />
          </a>
          <a
            href={DEPLOYMENTS.deployedContracts.CreditVault.sourcifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#111110]"
          >
            Sourcify exact_match
            <ArrowUpRight className="h-3 w-3" />
          </a>
          <Link href="/proof" className="hover:text-[#111110]">
            41 Live v3 Proofs
          </Link>
        </div>
      </div>
    </footer>
  );
}
