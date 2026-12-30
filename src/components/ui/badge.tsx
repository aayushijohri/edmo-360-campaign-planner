import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "border-ivory-border bg-ivory-subtle text-navy",
        secondary: "border-ivory-border bg-ivory-subtle text-muted-foreground",
        burgundy: "border-burgundy-border bg-burgundy-soft text-burgundy",
        success: "border-teal-border bg-teal-soft text-teal-accent",
        warning: "border-violet-border bg-violet-soft text-violet-accent",
        destructive: "border-burgundy-border bg-burgundy-soft text-burgundy",
        navy: "border-navy-muted bg-navy-light text-slate-100",
        outline: "border-ivory-borderDark text-navy bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
