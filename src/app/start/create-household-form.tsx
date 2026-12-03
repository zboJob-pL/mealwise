"use client";
import { useActionState } from "react";
import { createHousehold } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function CreateHouseholdForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(createHousehold, undefined);
  return (
    <form action={action} className="mt-8 space-y-4">
      <Field label="Nazwa gospodarstwa">
        <Input name="name" required placeholder="np. Dom" defaultValue="Dom" maxLength={80} />
      </Field>
      <Field label="Jak masz na imię?" hint="Tak zobaczą Cię domownicy, np. przy porcjach.">
        <Input name="displayName" required defaultValue={defaultName} maxLength={60} />
      </Field>
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Zakładam…" : "Załóż gospodarstwo"}
      </Button>
    </form>
  );
}
