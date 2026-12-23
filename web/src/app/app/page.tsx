import type { Metadata } from "next";
import { SandboxConsole } from "@/components/sandbox-console";

export const metadata: Metadata = {
  title: "Sandbox Console — BasaltCredit",
  description:
    "1-Wallet Judge Sandbox and split-role FHE credit console on BNB Smart Chain Testnet (Chain ID 97).",
};

export default function AppSandboxPage() {
  return <SandboxConsole />;
}
