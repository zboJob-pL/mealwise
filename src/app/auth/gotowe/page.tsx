import { Logo } from "@/components/logo";
import { HandoffFinish } from "./handoff-finish";

export const metadata = { title: "Zalogowano" };

export default function HandoffPage() {
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 py-10 text-center">
      <Logo className="size-16" />
      <HandoffFinish />
    </main>
  );
}
