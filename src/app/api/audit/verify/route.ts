import { NextResponse } from "next/server";
import { AuditVerify } from "@/lib/contracts";
import { verifyRows } from "@/lib/server/audit";
import { readBody } from "@/lib/server/session";

export async function POST(req: Request) {
  const b = await readBody(req, AuditVerify, 1_500_000);
  if (b.bad) return b.bad;
  return NextResponse.json(verifyRows(b.data.rows));
}
