import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));
  const handoff = searchParams.get("h");

  // Logowanie z aplikacji na ekranie iPhone'a: tokeny są w części adresu po "#", której serwer nie widzi.
  // Przeglądarka przenosi ją przez przekierowanie, a resztę robi strona /auth/gotowe.
  if (!code && handoff && /^[0-9a-f]{64}$/.test(handoff)) {
    const url = new URL("/auth/gotowe", origin);
    url.searchParams.set("h", handoff);
    url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, origin));
  }

  return NextResponse.redirect(new URL("/logowanie?blad=link", origin));
}
