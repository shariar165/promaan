import { NextResponse } from "next/server";
import type { Health } from "@/lib/contracts";
import { secretState } from "@/lib/server/session";
import checksum from "@/lib/seed/checksum.json";

export const dynamic = "force-dynamic";
export async function GET() {
  const groq = !!process.env.GROQ_API_KEY, openrouter = !!process.env.OPENROUTER_API_KEY;
  const body: Health = { ok: true, mode: groq || openrouter ? "online" : "offline", providers: { groq, openrouter }, session_secret: secretState(), seed_checksum: checksum.sha256, time: new Date().toISOString() };
  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}
