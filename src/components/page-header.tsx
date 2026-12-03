import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  action?: ReactNode;
}) {
  return (
    <header className="pt-safe sticky top-0 z-20 -mx-4 mb-4 bg-bg/85 px-4 backdrop-blur-xl md:static md:mx-0 md:bg-transparent md:px-0 md:backdrop-blur-none">
      <div className="flex min-h-14 items-end justify-between gap-3 pb-2 pt-3 md:pt-8">
        <div className="min-w-0">
          {back ? (
            <Link href={back.href} className="-ml-1.5 mb-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent">
              <ChevronLeft className="size-5" />
              {back.label}
            </Link>
          ) : null}
          <h1 className="line-clamp-2 text-balance break-words text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
    </header>
  );
}
