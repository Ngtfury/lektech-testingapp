import { NextResponse } from "next/server";
import { isDemoMode, hasSupabaseConfig } from "@/lib/env";
import { clearDemoSessionCookie } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  if (isDemoMode()) {
    await clearDemoSessionCookie();
    return NextResponse.json({ ok: true });
  }

  if (hasSupabaseConfig()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  return NextResponse.json({ ok: true });
}
