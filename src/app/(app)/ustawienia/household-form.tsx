"use client";
import { useActionState } from "react";
import { updateHousehold } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import type { Household } from "@/lib/types";

export function HouseholdSettingsForm({ household }: { household: Household }) {
  const [state, action, pending] = useActionState(updateHousehold, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Nazwa">
        <Input name="name" defaultValue={household.name} required maxLength={80} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gotowanie co">
          <Select name="cookEveryDays" defaultValue={household.cook_every_days}>
            {[1, 2, 3, 4].map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "codziennie" : `${d} dni`}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Szybkie danie do">
          <Select name="maxPrepMinutes" defaultValue={household.max_prep_minutes}>
            {[15, 20, 30, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>
          Zapisz
        </Button>
        {state?.ok ? <span className="text-sm text-accent">Zapisano</span> : null}
        {state?.error ? <span className="text-sm text-danger">{state.error}</span> : null}
      </div>
    </form>
  );
}
