"use client";
import { useState } from "react";
import { Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { GoogleIcon } from "@/components/google-icon";

type Stage = "start" | "sent";

export function LoginForm({ next, linkError }: { next: string; linkError?: boolean }) {
  const [stage, setStage] = useState<Stage>("start");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    linkError ? "Link logowania wygasł lub był już użyty. Spróbuj ponownie." : null,
  );

  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo() },
    });
    if (error) {
      setError("Nie udało się połączyć z Google. Spróbuj ponownie.");
      setBusy(false);
    }
  }

  async function sendLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo() },
    });
    setBusy(false);
    if (error) {
      setError(
        error.status === 429
          ? "Za dużo prób. Odczekaj chwilę i spróbuj ponownie."
          : "Nie udało się wysłać wiadomości. Sprawdź adres e-mail.",
      );
      return;
    }
    setStage("sent");
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: "email",
    });
    if (error) {
      setBusy(false);
      setError("Kod jest nieprawidłowy albo wygasł.");
      return;
    }
    window.location.assign(next);
  }

  if (stage === "sent") {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-accent-soft p-4 text-sm">
          <p className="font-semibold">Sprawdź skrzynkę {email}</p>
          <p className="mt-1 text-muted">
            Kliknij link w wiadomości albo wpisz kod z maila poniżej. Kod przydaje się, gdy aplikacja jest
            zainstalowana na ekranie iPhone’a.
          </p>
        </div>
        <form onSubmit={verifyCode} className="space-y-3">
          <Input
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="Kod z wiadomości"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 10))}
            className="text-center text-lg tracking-[0.3em]"
            aria-label="Kod z wiadomości"
          />
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={busy || code.length < 6}>
            Zaloguj kodem
          </Button>
        </form>
        <button className="w-full text-sm text-muted underline" onClick={() => setStage("start")}>
          Użyj innego adresu
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Button variant="secondary" size="lg" className="w-full bg-surface border border-border" onClick={google} disabled={busy}>
        <GoogleIcon className="size-5" />
        Kontynuuj z Google
      </Button>

      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-border" />
        albo e-mailem
        <span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={sendLink} className="space-y-3">
        <Input
          type="email"
          required
          autoComplete="email"
          placeholder="twoj@email.pl"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Adres e-mail"
        />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !email}>
          <Mail className="size-5" />
          Wyślij link logowania
        </Button>
      </form>
      {error ? <p className="text-center text-sm text-danger">{error}</p> : null}
      <p className="text-center text-xs text-muted">Bez hasła. Wyślemy jednorazowy link i kod.</p>
    </div>
  );
}
