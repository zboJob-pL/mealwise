"use client";
import { useRef } from "react";
import { LogOut } from "lucide-react";
import { clearLocal } from "@/lib/local/sync";
import { Button } from "@/components/ui/button";

/** Wylogowanie: najpierw czyści dane gospodarstwa zapisane w telefonie. */
export function LogoutButton() {
  const formRef = useRef<HTMLFormElement>(null);
  const cleared = useRef(false);
  return (
    <form
      ref={formRef}
      action="/auth/wyloguj"
      method="post"
      onSubmit={(e) => {
        if (cleared.current) return;
        e.preventDefault();
        void clearLocal()
          .catch(() => undefined)
          .finally(() => {
            cleared.current = true;
            formRef.current?.requestSubmit();
          });
      }}
    >
      <Button variant="secondary" size="sm">
        <LogOut className="size-4" />
        Wyloguj
      </Button>
    </form>
  );
}
