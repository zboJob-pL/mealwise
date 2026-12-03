"use client";
import { useActionState, useEffect, useState } from "react";
import { Check, Link2, Mail, UserPlus } from "lucide-react";
import { addMemberWithoutAccount, createInvite } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { publicSiteUrl } from "@/lib/env";

function inviteUrl(token: string) {
  return `${publicSiteUrl(window.location.origin)}/zaproszenie/${token}`;
}

/** Otwiera aplikację pocztową z gotowym mailem (adresat, temat, treść z linkiem). Wysyłasz jednym dotknięciem. */
function openInviteMail(token: string, email: string | null) {
  const subject = "Zaproszenie do Mealwise";
  const body = `Cześć! Zapraszam Cię do naszego wspólnego planowania posiłków w Mealwise.\n\nKliknij link, zaloguj się przez Google i dołączysz do naszego domu:\n${inviteUrl(token)}\n\nLink jest ważny 7 dni.`;
  window.location.href = `mailto:${email ? encodeURIComponent(email) : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function copyLink(token: string) {
  try {
    await navigator.clipboard.writeText(inviteUrl(token));
    return true;
  } catch {
    return false;
  }
}

export function InviteLinkButton({ token, email }: { token: string; email: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" aria-label="Wyślij mailem jeszcze raz" onClick={() => openInviteMail(token, email)}>
        <Mail className="size-4 text-muted" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Kopiuj link"
        onClick={async () => {
          if (await copyLink(token)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        }}
      >
        {copied ? <Check className="size-4 text-accent" /> : <Link2 className="size-4 text-muted" />}
      </Button>
    </>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(createInvite, undefined);
  const [copied, setCopied] = useState(false);
  const sent = state?.token && state.email ? { token: state.token, email: state.email } : null;

  useEffect(() => {
    if (state?.token && state.email) openInviteMail(state.token, state.email);
  }, [state]);

  return (
    <form action={action} className="space-y-2">
      <p className="font-medium">Zaproś domownika</p>
      <p className="text-sm text-muted">
        Wpisz jego e-mail. Otworzy się Twoja poczta z gotowym zaproszeniem, wystarczy nacisnąć Wyślij. Link jest ważny 7 dni.
      </p>
      <div className="flex gap-2">
        <Input name="email" type="email" required placeholder="e-mail domownika" className="flex-1" autoComplete="off" />
        <Button type="submit" disabled={pending}>
          <Mail className="size-4" />
          Zaproś
        </Button>
      </div>
      {sent ? (
        <p className="text-sm text-accent">
          Zaproszenie dla {sent.email} gotowe w poczcie.{" "}
          <button type="button" className="font-semibold underline" onClick={() => openInviteMail(sent.token, sent.email)}>
            Otwórz ponownie
          </button>{" "}
          ·{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={async () => setCopied(await copyLink(sent.token))}
          >
            {copied ? "Skopiowano" : "Kopiuj link"}
          </button>
        </p>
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
