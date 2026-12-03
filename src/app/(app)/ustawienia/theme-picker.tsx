"use client";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { applyTheme, readTheme, type ThemeChoice } from "@/lib/theme";

const OPTIONS: { id: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Jasny", icon: Sun },
  { id: "dark", label: "Ciemny", icon: Moon },
  { id: "system", label: "Systemowy", icon: Monitor },
];

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function ThemePicker() {
  const current = useSyncExternalStore(subscribe, readTheme, () => "system" as ThemeChoice);

  return (
    <div role="radiogroup" aria-label="Wygląd" className="grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-2 p-1.5">
      {OPTIONS.map(({ id, label, icon: Icon }) => {
        const on = current === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              applyTheme(id);
              listeners.forEach((fn) => fn());
            }}
            className={cn(
              "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition",
              on ? "bg-surface text-accent-strong shadow-soft" : "text-muted",
            )}
          >
            <Icon className="size-5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
