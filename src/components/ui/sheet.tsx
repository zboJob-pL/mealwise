"use client";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "./button";

/** Okienko od dołu ekranu (na iPhonie), poza resztą strony (nie w środku <p> ani linku). */
export function Sheet({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="pb-safe flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
          <h3 className="min-w-0 text-lg font-bold leading-snug">{title}</h3>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Zamknij" className="shrink-0">
            <X className="size-5" />
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
