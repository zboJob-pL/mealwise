"use client";
import { useActionState, useEffect, useState } from "react";
import { Check, Link2, Share, UserPlus } from "lucide-react";
import { addMemberWithoutAccount, createInvite } from "@/app/actions/household";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { publicSiteUrl } from "@/lib/env";

function inviteUrl(token: string) {
  return `${publicSiteUrl(window.location.origin)}/zaproszenie/${token}`;
}

async function shareOrCopy(token: string): Promise<"shared" | "copied" | "failed"> {
  const url = inviteUrl(token);
  if (navigator.share) {
    try {
      await navigator.share({ title: "Mealwise", text: "Dołącz do naszego planowania posiłków", url });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "failed";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

export function InviteLinkButton({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Udostępnij link"
      onClick={async () => {
        const r = await shareOrCopy(token);
        if (r !== "failed") {
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        }
      }}
    >
      {done ? <Check className="size-4 text-accent" /> : <Share className="size-4 text-muted" />}
    </Button>
  );
}

export function InviteForm() {
  const [state, action, pending] = useActionState(createInvite, undefined);
  const [status, setStatus] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!state?.token) return;
    const token = state.token;
    shareOrCopy(token).then((r) => {
      setStatus(
        r === "copied"
          ? "Link skopiowany. Wyślij go domownikowi, np. w wiadomości."
          : r === "shared"
            ? "Zaproszenie udostępnione."
            : "Zaproszenie gotowe. Skopiuj link poniżej i wyślij domownikowi.",
      );
      setManualUrl(r === "failed" ? inviteUrl(token) : null);
    });
  }, [state]);

  return (
    <form action={action} className="space-y-2">
      <p className="font-medium">Zaproś domownika</p>
      <p className="text-sm text-muted">Link jest ważny 7 dni. Po kliknięciu osoba loguje się i dołącza do domu.</p>
      <div className="flex gap-2">
        <Input name="email" type="email" placeholder="e-mail (opcjonalnie)" className="flex-1" />
        <Button type="submit" disabled={pending}>
          <Link2 className="size-4" />
          Utwórz link
        </Button>
      </div>
      {status ? <p className="text-sm text-accent">{status}</p> : null}
      {manualUrl ? (
        <Input readOnly value={manualUrl} onFocus={(e) => e.currentTarget.select()} className="text-sm" aria-label="Link zaproszenia" />
      ) : null}
      {state?.ok ? <p className="text-sm text-accent">Dodano domownika.</p> : null}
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
