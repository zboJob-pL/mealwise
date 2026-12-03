/** Szkielet strony: pokazuje się od razu po kliknięciu, zanim serwer odda dane. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Wczytywanie" className="animate-pulse space-y-4 pt-2">
      <div className="space-y-2">
        <div className="h-4 w-32 rounded-full bg-surface-2" />
        <div className="h-8 w-48 rounded-full bg-surface-2" />
      </div>
      <div className="h-36 rounded-3xl bg-surface shadow-soft" />
      <div className="space-y-3 rounded-3xl bg-surface p-4 shadow-soft">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="size-16 shrink-0 rounded-2xl bg-surface-2" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-16 rounded-full bg-surface-2" />
              <div className="h-4 w-3/4 rounded-full bg-surface-2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
