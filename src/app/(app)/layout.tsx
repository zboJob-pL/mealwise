export const dynamic = "force-dynamic";

import { isSupabaseConfigured } from "@/lib/env";
import { requireHousehold } from "@/lib/session";
import { SideNav, TabBar } from "@/components/app-nav";
import { SetupNotice } from "@/components/setup-notice";
import { BackgroundRefresh } from "@/components/background-refresh";
import { LocalSync } from "@/components/local-sync";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-6">
        <SetupNotice />
      </main>
    );
  }

  const { household, user } = await requireHousehold();

  return (
    <div className="flex min-h-dvh">
      <SideNav householdName={household.name} />
      <div className="pb-tabbar min-w-0 flex-1 px-4 md:px-10 md:pb-12">
        <div className="mx-auto max-w-3xl">{children}</div>
      </div>
      <TabBar />
      <BackgroundRefresh />
      <LocalSync userId={user.id} />
    </div>
  );
}
