/** Hash chain shared by browser and server. Signatures are added on the server only: see server/audit.ts. */
import type { AuditLog } from "./schema";
import { sha256 } from "./hash";

export const GENESIS = "0".repeat(64);
export type Unsigned = Omit<AuditLog, "hash" | "sig" | "prev_hash" | "id">;
export const canonical = (e: Unsigned) => JSON.stringify([e.seq, e.at, e.actor, e.role, e.org_id, e.action, e.target, e.detail]);
export const chainHash = (prev: string, e: Unsigned) => sha256(prev + canonical(e));
/** Finds the first row whose link or hash is wrong. The server repeats this and also checks every signature. */
export function checkChain(rows: AuditLog[]): { ok: boolean; first_bad: number | null; reason: string } {
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev) return { ok: false, first_bad: r.seq, reason: `Row ${r.seq} does not link to the row before it` };
    if (chainHash(prev, r) !== r.hash) return { ok: false, first_bad: r.seq, reason: `Row ${r.seq} was changed after it was written` };
    prev = r.hash;
  }
  return { ok: true, first_bad: null, reason: "Every row links to the one before it" };
}
