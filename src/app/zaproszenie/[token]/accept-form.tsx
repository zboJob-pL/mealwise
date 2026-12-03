"use client";
import { useActionState } from "react";
import { acceptInvite } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function AcceptInviteForm({ token, defaultName }: { token: string; defaultName: string }) {
  const [state, action, pending] = useActionState(acceptInvite, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field label="Jak masz na imię?">
        <Input name="displayName" required defaultValue={defaultName} maxLength={60} />
      </Field>
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Dołączam…" : "Dołącz"}
      </Button>
    </form>
  );
}
