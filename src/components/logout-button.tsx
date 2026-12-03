"use client";
import { useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { clearLocal } from "@/lib/local/sync";
import { Button } from "@/components/ui/button";
import { useSyncStatus } from "@/components/local-sync";

/** Wylogowanie: najpierw czyści dane gospodarstwa zapisane w telefonie. */
export function LogoutButton() {
  const formRef = useRef<HTMLFormElement>(null);
  const cleared = useRef(false);
  const { pending } = useSyncStatus();
  const [warned, setWarned] = useState(false);
  return (
    <form
      ref={formRef}
      action="/auth/wyloguj"
      method="post"
      className="flex flex-col items-end gap-1"
      onSubmit={(e) => {
        if (cleared.current) return;
        e.preventDefault();
        // niewysłane zmiany przepadłyby razem z danymi w telefonie
        if (pending > 0 && !warned) {
          setWarned(true);
          return;
        }
        void clearLocal()
          .catch(() => undefined)
          .finally(() => {
            cleared.current = true;
            formRef.current?.requestSubmit();
          });
      }}
    >
      {warned && pending > 0 ? (
        <p className="max-w-56 text-right text-xs text-danger">
          {pending} {pending === 1 ? "zmiana nie została wysłana" : "zmian nie zostało wysłanych"}. Połącz się z internetem
          albo wyloguj mimo to (przepadną).
        </p>
      ) : null}
      <Button variant={warned && pending > 0 ? "danger" : "secondary"} size="sm">
        <LogOut className="size-4" />
        {warned && pending > 0 ? "Wyloguj mimo to" : "Wyloguj"}
      </Button>
    </form>
  );
}
