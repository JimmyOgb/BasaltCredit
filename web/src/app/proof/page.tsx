import type { Metadata } from "next";
import { ProofExplorer } from "@/components/proof-explorer";

export const metadata: Metadata = {
  title: "Proof Explorer — BasaltCredit",
  description:
    "Wallet-free live Chain 97 proof explorer, KMS ACL isolation matrix, and 1-bit passport verifier console for BasaltCredit.",
};

export default function ProofPage() {
  return <ProofExplorer />;
}
