"use client";
import { useEffect, useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { GoogleIcon } from "@/components/google-icon";
import {
  claimHandoff,
  clearPendingHandoff,
  isStandalone,
  readPendingHandoff,
  startStandaloneGoogleLogin,
} from "@/lib/pwa-login";

type Stage = "start" | "sent" | "handoff";

export function LoginForm({ next, linkError }: { next: string; linkError?: boolean }) {
  const [stage, setStage] = useState<Stage>("start");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    linkError ? "Link logowania wygasł lub był już użyty. Spróbuj ponownie." : null,
  );

  // Aplikacja z ekranu iPhone'a: czekamy, aż okienko logowania Google przekaże sesję.
  useEffect(() => {
    const pending = readPendingHandoff();
    if (!pending) return;
    void Promise.resolve().then(() => setStage("handoff"));
    let stopped = false;
    const tryClaim = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      const current = readPendingHandoff();
      if (!current) return setStage("start");
      if (await claimHandoff(current.id).catch(() => false)) {
        stopped = true;
        clearPendingHandoff();
        window.location.replace(current.next);
      }
    };
    void tryClaim();
    const timer = setInterval(tryClaim, 2000);
    document.addEventListener("visibilitychange", tryClaim);
    window.addEventListener("focus", tryClaim);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tryClaim);
      window.removeEventListener("focus", tryClaim);
    };
  }, []);

  const redirectTo = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

  async function google() {
    setBusy(true);
    setError(null);
    if (isStandalone()) {
      try {
        await startStandaloneGoogleLogin(next);
      } catch {
        setError("Nie udało się połączyć z Google. Spróbuj ponownie.");
        setBusy(false);
      }
      return;
    }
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

  if (stage === "handoff") {
    return (
      <div className="space-y-4 text-center">
        <p className="flex items-center justify-center gap-2 font-semibold">
          <Loader2 className="size-5 animate-spin text-accent" /> Kończę logowanie przez Google…
        </p>
        <p className="text-sm text-muted">
          Jeśli widzisz okienko Google, zaloguj się w nim, a potem dotknij „Gotowe”. Aplikacja zaloguje się sama.
        </p>
        <button
          className="min-h-11 text-sm text-muted underline"
          onClick={() => {
            clearPendingHandoff();
            setBusy(false);
            setStage("start");
          }}
        >
          Anuluj i zacznij od nowa
        </button>
      </div>
    );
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
      <Button variant="secondary" size="lg" className="w-full" onClick={google} disabled={busy}>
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
