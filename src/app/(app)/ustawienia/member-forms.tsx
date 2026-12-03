"use client";
import { useActionState, useState } from "react";
import { Check, Copy, UserPlus } from "lucide-react";
import { addMemberWithoutAccount, createInvite } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { publicSiteUrl } from "@/lib/env";

function inviteUrl(token: string) {
  return `${publicSiteUrl(window.location.origin)}/zaproszenie/${token}`;
}

async function copyLink(token: string) {
  try {
    await navigator.clipboard.writeText(inviteUrl(token));
    return true;
  } catch {
    return false;
  }
}

function CopyButton({ token, label }: { token: string; label?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant={label ? "secondary" : "ghost"}
      size={label ? undefined : "icon"}
      aria-label="Kopiuj link"
      onClick={async () => {
        if (await copyLink(token)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      }}
    >
      {copied ? <Check className="size-4 text-accent" /> : <Copy className={label ? "size-4" : "size-4 text-muted"} />}
      {label ? (copied ? "Skopiowano" : "Kopiuj") : null}
    </Button>
  );
}

export function InviteLinkButton({ token }: { token: string }) {
  return <CopyButton token={token} />;
}

export function InviteForm() {
  const [state, action, pending] = useActionState(createInvite, undefined);

  return (
    <form action={action} className="space-y-2">
      <p className="font-medium">Zaproś domownika</p>
      <p className="text-sm text-muted">
        Wpisz e-mail domownika (ten z jego konta Google). Wystarczy, że wejdzie do aplikacji i zaloguje się, a dołączy sam.
        Zamiast tego możesz wysłać mu link. Zaproszenie jest ważne 7 dni.
      </p>
      <div className="flex gap-2">
        <Input name="email" type="email" placeholder="e-mail domownika" className="flex-1" autoComplete="off" />
        <Button type="submit" disabled={pending}>
          <UserPlus className="size-4" />
          Zaproś
        </Button>
      </div>
      {state?.token && state.email ? (
        <p className="text-sm text-accent">
          Gotowe. Gdy {state.email} zaloguje się w aplikacji, dołączy do domu. Link, jeśli wolisz go wysłać:
        </p>
      ) : null}
      {state?.token ? (
        <div className="flex gap-2">
          <Input
            readOnly
            value={inviteUrl(state.token)}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 text-sm"
            aria-label="Link zaproszenia"
          />
          <CopyButton token={state.token} label />
        </div>
      ) : null}
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}

export function AddMemberForm() {
  const [state, action, pending] = useActionState(addMemberWithoutAccount, undefined);
  return (
    <form action={action} className="space-y-2">
      <p className="font-medium">Domownik bez konta</p>
      <p className="text-sm text-muted">Np. dziecko. Będzie mieć własne porcje i cele kcal, bez logowania.</p>
      <div className="flex gap-2">
        <Input name="displayName" placeholder="Imię" className="flex-1" maxLength={60} required />
        <Button type="submit" variant="secondary" disabled={pending}>
          <UserPlus className="size-4" />
          Dodaj
        </Button>
      </div>
      {state?.ok ? <p className="text-sm text-accent">Dodano domownika.</p> : null}
      {state?.error ? <p className="text-sm text-danger">{state.error}</p> : null}
    </form>
  );
}
