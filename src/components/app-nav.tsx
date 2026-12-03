"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, Settings, ShoppingCart, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { Logo } from "@/components/logo";

const TABS = [
  { href: "/", label: "Dziś", icon: Sun },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/przepisy", label: "Przepisy", icon: BookOpen },
  { href: "/lista", label: "Lista", icon: ShoppingCart },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Dolny pasek na telefonie: pływający, aktywna zakładka jako pomarańczowa pigułka. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav className="bottom-safe fixed inset-x-3 z-30 md:hidden" aria-label="Nawigacja">
      <ul className="mx-auto flex max-w-md items-center justify-between gap-1 rounded-full bg-surface/95 p-1.5 shadow-[0_12px_32px_-12px_rgb(31_26_22/0.35)] ring-1 ring-border backdrop-blur-xl">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className={cn("min-w-0", active ? "flex-[1.6]" : "flex-1")}>
              <Link
                href={href}
                prefetch
                className={cn(
                  "flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all duration-200",
                  active ? "bg-accent text-accent-fg shadow-accent" : "text-muted active:bg-surface-2",
                )}
                aria-current={active ? "page" : undefined}
                aria-label={label}
              >
                <Icon className="size-[22px] shrink-0" strokeWidth={active ? 2.3 : 1.9} />
                {active ? <span className="truncate">{label}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Boczny pasek na komputerze. */
export function SideNav({ householdName }: { householdName: string }) {
  const pathname = usePathname();
  const items = [...TABS, { href: "/ustawienia", label: "Ustawienia", icon: Settings }];
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-surface px-4 py-6 shadow-soft md:flex">
      <div className="mb-8 flex items-center gap-2.5 px-3">
        <Logo className="size-8" />
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight tracking-tight">Mealwise</p>
          <p className="truncate text-xs text-muted">{householdName}</p>
        </div>
      </div>
      <ul className="space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                prefetch
                className={cn(
                  "flex items-center gap-3 rounded-full px-4 py-3 text-[15px] font-semibold transition",
                  active ? "bg-accent text-accent-fg shadow-accent" : "text-muted hover:bg-surface-2 hover:text-fg",
                )}
              >
                <Icon className="size-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
