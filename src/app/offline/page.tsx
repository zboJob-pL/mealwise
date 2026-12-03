import { WifiOff } from "lucide-react";

export const metadata = { title: "Brak połączenia" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
      <WifiOff className="size-10 text-muted" />
      <h1 className="text-xl font-semibold">Brak połączenia</h1>
      <p className="text-muted">Ta strona nie była jeszcze otwierana offline. Wróć, gdy złapiesz zasięg.</p>
    </main>
  );
}
