import { NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseKey, supabaseUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.string().regex(/^[0-9a-f]{64}$/);
const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("put"), id: idSchema, access_token: z.string().min(10), refresh_token: z.string().min(5) }),
  z.object({ action: z.literal("claim"), id: idSchema }),
]);

/**
 * put: okienko logowania zapisuje sesję pod identyfikatorem (bez ustawiania ciasteczek w okienku,
 * żeby stara kopia sesji nie została tam po przekazaniu).
 * claim: aplikacja odbiera sesję i dostaje ciasteczka logowania.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const body = parsed.data;

  if (body.action === "put") {
    const supabase = createSupabaseClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${body.access_token}` } },
    });
    const { error } = await supabase.rpc("put_auth_handoff", { p_id: body.id, p_refresh_token: body.refresh_token });
    return NextResponse.json({ ok: !error }, { status: error ? 400 : 200 });
  }

  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("claim_auth_handoff", { p_id: body.id });
  if (error || typeof token !== "string") return NextResponse.json({ ok: false });
  const { error: refreshError } = await supabase.auth.refreshSession({ refresh_token: token });
  return NextResponse.json({ ok: !refreshError });
}
