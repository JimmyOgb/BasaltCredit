import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { WalletProvider } from "@/lib/wallet";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BasaltCredit — Institutional Credit Without Public Liquidation Cliffs",
  description:
    "Confidential private credit vault with a realized-interest reserve and anti-liquidation-hunting engine on BNB Smart Chain Testnet (Chain ID 97), powered by Zama FHEVM and dual ERC-7984 custody.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="flex min-h-screen flex-col bg-[#FAFAF8] font-sans text-[#111110] antialiased">
        <WalletProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
          <Toaster
            position="bottom-right"
            toastOptions={{
              className:
                "!rounded-sm !border !border-[#E7E5E4] !bg-[#FFFFFF] !text-[#111110] !font-sans !text-xs !shadow-sm",
            }}
          />
        </WalletProvider>
      </body>
    </html>
  );
}
