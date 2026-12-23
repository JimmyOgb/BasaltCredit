import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[11px] font-medium leading-tight tnum",
  {
    variants: {
      variant: {
        neutral: "border-[#E7E5E4] bg-[#FAFAF8] text-[#57534E]",
        ink: "border-[#111110] bg-[#111110] text-[#FAFAF8]",
        emerald: "border-[#15803D]/25 bg-[#F0FDF4] text-[#15803D]",
        crimson: "border-[#B91C1C]/25 bg-[#FEF2F2] text-[#B91C1C]",
        ochre: "border-[#B45309]/25 bg-[#FFFBEB] text-[#B45309]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
