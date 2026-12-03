import { cn } from "@/lib/cn";
import { formatAmount } from "@/lib/units";

export function MacroSummary({
  kcal,
  protein,
  fat,
  carbs,
  className,
}: {
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  className?: string;
}) {
  const items = [
    { label: "kcal", value: Math.round(kcal).toLocaleString("pl-PL"), strong: true },
    { label: "białko", value: `${formatAmount(protein)} g` },
    { label: "tłuszcz", value: `${formatAmount(fat)} g` },
    { label: "węgle", value: `${formatAmount(carbs)} g` },
  ];
  return (
    <div className={cn("grid grid-cols-4 gap-2", className)}>
      {items.map((i) => (
        <div key={i.label} className={cn("rounded-xl px-2 py-2.5 text-center", i.strong ? "bg-accent-soft" : "bg-surface-2")}>
          <p className={cn("text-lg font-bold leading-none", i.strong && "text-accent-strong")}>{i.value}</p>
          <p className="mt-1 text-[11px] text-muted">{i.label}</p>
        </div>
      ))}
    </div>
  );
}
