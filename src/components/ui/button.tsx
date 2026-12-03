import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg shadow-accent hover:bg-accent-strong active:scale-[0.97]",
  secondary: "bg-surface text-fg shadow-soft ring-1 ring-border hover:bg-surface-2 active:scale-[0.97]",
  ghost: "text-fg hover:bg-surface-2 active:bg-surface-2",
  danger: "bg-danger/10 text-danger hover:bg-danger/15 active:scale-[0.97]",
};

const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-sm rounded-full",
  md: "h-12 px-5 rounded-full",
  lg: "h-14 px-6 text-[17px] rounded-full",
  icon: "h-11 w-11 rounded-full",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(
    "inline-flex items-center justify-center gap-2 font-semibold tracking-tight transition disabled:opacity-50 disabled:pointer-events-none select-none",
    variants[variant],
    sizes[size],
    className,
  );
}

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ variant, size, className, ...props }, ref) {
  return <button ref={ref} className={buttonClass(variant, size, className)} {...props} />;
});
