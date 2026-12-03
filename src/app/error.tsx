"use client";
import { buttonClass } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold tracking-tight">Coś poszło nie tak</h1>
      <p className="text-muted">Spróbuj ponownie za chwilę. Jeśli błąd się powtarza, przekaż poniższy kod.</p>
      {error.digest ? <code className="rounded-lg bg-surface-2 px-3 py-2 text-xs">{error.digest}</code> : null}
      <button type="button" onClick={reset} className={buttonClass("primary")}>
        Spróbuj ponownie
      </button>
    </main>
  );
}
