"use client";
import { useActionState, useMemo, useState } from "react";
import { Dumbbell } from "lucide-react";
import { updateNutritionProfile } from "@/app/actions/profile";
import type { MemberProfileRow } from "@/lib/plan-view";
import { ACTIVITY_LEVELS, effectiveTargets, PROTEIN_PER_KG, type NutritionProfile } from "@/lib/targets";
import { addDays } from "@/lib/dates";
import { parseDecimal } from "@/lib/parse";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { MacroSummary } from "@/components/recipes/macro-summary";

const num = (v: string) => (v.trim() === "" ? null : parseDecimal(v));

export function ProfileForm({ member, today }: { member: MemberProfileRow; today: string }) {
  const [state, action, pending] = useActionState(updateNutritionProfile, undefined);
  const s = (v: number | string | null) => (v == null ? "" : String(v));
  const [f, setF] = useState({
    sex: s(member.sex),
    birth_year: s(member.birth_year),
    height_cm: s(member.height_cm),
    weight_kg: s(member.weight_kg),
    activity: s(member.activity ?? 1.4),
    default_servings: s(member.default_servings ?? 1),
    training: Boolean(member.training_from),
    training_from: s(member.training_from) || today,
    training_to: s(member.training_to) || (member.training_from ? "" : addDays(today, 56)),
    kcal_override: s(member.kcal_override),
    protein_override: s(member.protein_override),
    fat_override: s(member.fat_override),
    carbs_override: s(member.carbs_override),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  const targets = useMemo(() => {
    const p: NutritionProfile = {
      sex: (f.sex || null) as NutritionProfile["sex"],
      birth_year: num(f.birth_year),
      height_cm: num(f.height_cm),
      weight_kg: num(f.weight_kg),
      activity: Number(f.activity),
      training_from: f.training ? f.training_from : null,
      training_to: f.training ? f.training_to : null,
      kcal_override: num(f.kcal_override),
      protein_override: num(f.protein_override),
      fat_override: num(f.fat_override),
      carbs_override: num(f.carbs_override),
    };
    return effectiveTargets(p, today);
  }, [f, today]);

  return (
    <form action={action} className="space-y-4 pb-6">
      <input type="hidden" name="id" value={member.id} />
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Card className="space-y-4 p-4">
          <div className="space-y-1.5">
            <span className="text-sm font-medium text-muted">Płeć</span>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["k", "Kobieta"],
                ["m", "Mężczyzna"],
              ].map(([v, label]) => (
                <label
                  key={v}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-center rounded-2xl border text-sm font-medium",
                    f.sex === v ? "border-accent bg-accent-soft text-accent-strong" : "border-border text-muted",
                  )}
                >
                  <input type="radio" name="sex" value={v} checked={f.sex === v} onChange={set("sex")} className="sr-only" />
                  {label}
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Rok urodz.">
              <Input name="birth_year" inputMode="numeric" value={f.birth_year} onChange={set("birth_year")} placeholder="1990" />
            </Field>
            <Field label="Wzrost (cm)">
              <Input name="height_cm" inputMode="numeric" value={f.height_cm} onChange={set("height_cm")} placeholder="175" />
            </Field>
            <Field label="Waga (kg)">
              <Input name="weight_kg" inputMode="decimal" value={f.weight_kg} onChange={set("weight_kg")} placeholder="75" />
            </Field>
          </div>
          <Field label="Ile porcji zwykle je" hint="Domyślnie przy każdym daniu w planie. Przy konkretnym daniu zmienisz to w planie.">
            <Select name="default_servings" value={f.default_servings} onChange={set("default_servings")}>
              {[0.5, 1, 1.5, 2, 2.5, 3].map((v) => (
                <option key={v} value={String(v)}>
                  {String(v).replace(".", ",")} {v === 1 ? "porcja" : v < 5 && Number.isInteger(v) ? "porcje" : "porcji"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Aktywność">
            <Select name="activity" value={f.activity} onChange={set("activity")}>
              {ACTIVITY_LEVELS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>

          <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
            <span className="flex items-center gap-3">
              <Dumbbell className="size-5 text-accent" />
              <span>
                <span className="block font-medium">Tryb treningowy</span>
                <span className="block text-xs text-muted">
                  Białko {PROTEIN_PER_KG.training.toLocaleString("pl-PL")} g/kg zamiast {PROTEIN_PER_KG.normal.toLocaleString("pl-PL")} g/kg, kcal +5%
                </span>
              </span>
            </span>
            <input type="checkbox" name="training" checked={f.training} onChange={set("training")} className="size-5 accent-[var(--accent)]" />
          </label>
          {f.training ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Od">
                <Input type="date" name="training_from" value={f.training_from} onChange={set("training_from")} />
              </Field>
              <Field label="Do (opcjonalnie)">
                <Input type="date" name="training_to" value={f.training_to} onChange={set("training_to")} />
              </Field>
            </div>
          ) : null}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <p className="mb-3 text-sm font-medium text-muted">Cel na dziś</p>
            {targets ? (
              <MacroSummary kcal={targets.kcal} protein={targets.protein} fat={targets.fat} carbs={targets.carbs} />
            ) : (
              <p className="text-sm text-muted">
                Uzupełnij płeć, wiek, wzrost i wagę albo wpisz kcal ręcznie. Bez profilu osoba dostaje standardową porcję.
              </p>
            )}
          </Card>
          <Card className="space-y-3 p-4">
            <p className="text-sm font-medium text-muted">Ręczne nadpisanie (puste = automatycznie)</p>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  ["kcal_override", "kcal"],
                  ["protein_override", "białko g"],
                  ["fat_override", "tłuszcz g"],
                  ["carbs_override", "węgle g"],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="block">
                  <Input name={k} inputMode="numeric" value={f[k]} onChange={set(k)} placeholder="auto" className="px-2 text-center" />
                  <span className="mt-1 block text-center text-[11px] text-muted">{label}</span>
                </label>
              ))}
            </div>
          </Card>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          Zapisz profil
        </Button>
        {state?.ok ? <span className="text-sm text-accent">Zapisano</span> : null}
        {state?.error ? <span className="text-sm text-danger">{state.error}</span> : null}
      </div>
    </form>
  );
}
