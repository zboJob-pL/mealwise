import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-12 text-center shadow-soft">
      <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-accent-soft text-accent">
        <Icon className="size-7" />
      </div>
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      {children ? <div className="mt-1.5 max-w-xs text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
