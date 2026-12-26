/** Server half of the audit chain: adds the time, the hash and an HMAC signature. */
import type { AuditEvent, AuditLog } from "../schema";
import { chainHash, checkChain } from "../auditChain";
import type { VerifyResult } from "../contracts";
import seed from "../seed/seed.json";
import { hmac, safeEqual, type Session } from "./session";

const sign = (hash: string) => hmac(hash, "audit");
export const seedChain = (): AuditLog[] => (seed.audit_logs as AuditLog[]).map((r) => ({ ...r, sig: sign(r.hash) }));

export function appendRow(session: Session, seq: number, prev_hash: string, event: AuditEvent): AuditLog {
  const e = { seq, at: new Date().toISOString(), actor: session.profile_id, role: session.role, org_id: session.org_id, action: event.action, target: event.target, detail: event.detail };
  const hash = chainHash(prev_hash, e);
  return { ...e, id: `log-${seq}-${hash.slice(0, 8)}`, prev_hash, hash, sig: sign(hash) };
}
export function verifyRows(rows: AuditLog[]): VerifyResult {
  const chain = checkChain(rows);
  if (!chain.ok) return { ...chain, checked: rows.length };
  const bad = rows.find((r) => !safeEqual(r.sig, sign(r.hash)));
  if (bad) return { ok: false, checked: rows.length, first_bad: bad.seq, reason: `Row ${bad.seq} has a wrong signature` };
  return { ok: true, checked: rows.length, first_bad: null, reason: "Every hash and signature is correct" };
}
