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
    { label: "kcal", value: Math.round(kcal).toLocaleString("pl-PL"), strong: true, dot: "" },
    { label: "białko", value: `${formatAmount(protein)} g`, dot: "bg-protein" },
    { label: "węgle", value: `${formatAmount(carbs)} g`, dot: "bg-carbs" },
    { label: "tłuszcz", value: `${formatAmount(fat)} g`, dot: "bg-fat" },
  ];
  return (
    <div className={cn("grid grid-cols-4 gap-2", className)}>
      {items.map((i) => (
        <div key={i.label} className={cn("rounded-2xl px-2 py-3 text-center", i.strong ? "bg-accent text-accent-fg" : "bg-surface-2")}>
          <p className="text-lg font-extrabold leading-none tabular-nums">{i.value}</p>
          <p className={cn("mt-1.5 flex items-center justify-center gap-1 text-[11px] font-medium", i.strong ? "text-accent-fg/85" : "text-muted")}>
            {i.dot ? <span className={cn("size-1.5 rounded-full", i.dot)} /> : null}
            {i.label}
          </p>
        </div>
      ))}
    </div>
  );
}
