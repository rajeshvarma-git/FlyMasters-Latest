import { cn } from "@telecaller/lib/utils";
import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "gold";
  size?: "sm" | "md" | "lg";
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: Props) {
  const variants = {
    primary: "bg-navy-900 text-white hover:bg-navy-800",
    secondary: "bg-white text-navy-900 border border-slate-300 hover:border-navy-900",
    ghost: "text-slate-600 hover:bg-slate-100",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    gold: "bg-gold-500 text-navy-950 hover:bg-gold-400 font-semibold",
  };
  const sizes = {
    sm: "min-h-10 px-3 text-sm",
    md: "min-h-11 px-4 text-[15px] sm:min-h-10",
    lg: "min-h-11 px-6 text-[15px]",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}
