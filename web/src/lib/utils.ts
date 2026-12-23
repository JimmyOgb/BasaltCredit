import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortAddr(addr: string, start = 6, end = 4): string {
  if (!addr || addr.length <= start + end + 2) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function shortHash(hash: string, start = 10, end = 6): string {
  if (!hash || hash.length <= start + end + 2) return hash;
  return `${hash.slice(0, start)}…${hash.slice(-end)}`;
}

export function formatMicro(raw: bigint | string | number, decimals = 6, maxFrac = 2): string {
  const val = typeof raw === "bigint" ? Number(raw) / 10 ** decimals : Number(raw) / 10 ** decimals;
  if (!Number.isFinite(val)) return "0.00";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: Math.min(2, maxFrac),
    maximumFractionDigits: maxFrac,
  });
}

export function parseMicro(input: string, decimals = 6): bigint {
  const cleaned = input.trim().replace(/,/g, "");
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) {
    throw new Error("Enter a valid positive number.");
  }
  const [whole, frac = ""] = cleaned.split(".");
  const padded = frac.slice(0, decimals).padEnd(decimals, "0");
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded);
}

export function bscScanTx(hash: string): string {
  return `https://testnet.bscscan.com/tx/${hash}`;
}

export function bscScanAddr(addr: string): string {
  return `https://testnet.bscscan.com/address/${addr}`;
}

export function isZeroHandle(handle?: string | null): boolean {
  return !handle || /^0x0+$/.test(handle);
}
