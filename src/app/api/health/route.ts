import { NextResponse } from "next/server";
import { isDemoMode, hasSupabaseConfig } from "@/lib/env";
import { getExecutionProvider } from "@/lib/providers/execution";
import { getStorageProvider } from "@/lib/providers/storage";

export async function GET() {
  const demo = isDemoMode();
  const [exec, storage] = await Promise.all([
    getExecutionProvider().healthCheck().catch((e: Error) => ({ ok: false, details: e.message })),
    getStorageProvider().healthCheck().catch((e: Error) => ({ ok: false, details: e.message })),
  ]);

  return NextResponse.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    demoMode: demo,
    integrations: {
      supabase: {
        ok: demo || hasSupabaseConfig(),
        details: demo ? "Demo Store active" : hasSupabaseConfig() ? "Configured" : "Missing config",
      },
      execution: exec,
      media: {
        ok: true,
        details: "Recording-only mode (no live streaming; saved to Supabase Storage)",
      },
      storage,
    },
  });
}
