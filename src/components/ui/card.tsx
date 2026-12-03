import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-3xl bg-surface shadow-soft", className)} {...props} />;
}

export function Chip({
  className,
  active,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { active?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
        active ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted",
        className,
      )}
      {...props}
    />
  );
}
