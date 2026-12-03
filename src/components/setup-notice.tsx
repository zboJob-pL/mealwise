export function SetupNotice() {
  return (
    <div className="rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm">
      <p className="font-semibold">Aplikacja nie jest jeszcze połączona z bazą danych</p>
      <p className="mt-1 text-muted">
        Ustaw zmienne <code>NEXT_PUBLIC_SUPABASE_URL</code> i <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>{" "}
        w hostingu albo w pliku <code>.env.local</code>. Instrukcja jest w pliku <code>docs/SETUP.md</code>.
      </p>
    </div>
  );
}
