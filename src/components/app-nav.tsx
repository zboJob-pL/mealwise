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

/** Dolny pasek na telefonie. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/85 backdrop-blur-xl md:hidden"
      aria-label="Nawigacja"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition",
                  active ? "text-accent" : "text-muted",
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="size-6" strokeWidth={active ? 2.4 : 1.8} />
                {label}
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
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-border bg-surface px-3 py-6 md:flex">
      <div className="mb-8 flex items-center gap-2.5 px-3">
        <Logo className="size-8" />
        <div className="min-w-0">
          <p className="font-bold leading-tight">Mealwise</p>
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
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition",
                  active ? "bg-accent-soft text-accent-strong" : "text-muted hover:bg-surface-2 hover:text-fg",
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
