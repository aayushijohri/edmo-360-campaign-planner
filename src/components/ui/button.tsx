import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-burgundy text-white shadow-sm hover:bg-burgundy-hover",
        destructive: "bg-burgundy text-white shadow-sm hover:bg-burgundy-hover",
        gold: "bg-gold text-navy font-semibold shadow-sm hover:bg-gold-hover",
        navy: "bg-navy text-white shadow-sm hover:bg-navy-light",
        outline:
          "border border-ivory-borderDark bg-ivory-card text-navy hover:bg-ivory-subtle",
        secondary:
          "bg-ivory-subtle text-navy hover:bg-ivory-border/70 border border-ivory-border",
        ghost: "text-navy hover:bg-ivory-subtle",
        link: "text-burgundy underline-offset-4 hover:underline",
        success: "bg-teal-accent text-white shadow-sm hover:bg-[#0F766E]",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-5 text-sm",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
