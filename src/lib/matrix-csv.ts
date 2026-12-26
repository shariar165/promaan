/** The compliance matrix as CSV. Used by the Matrix page and by the submission pack. */
import type { BidView } from "./bid";
import { toCsv } from "./download";

export const MATRIX_HEAD = ["Ref", "Quote", "Page", "Type", "Strength", "Owner", "Status", "Evidence", "Section"];
/** `evidence` turns an evidence id into its title. Without it the id is written, so nothing is lost. */
export function matrixCsv(view: BidView, person: (id: string) => string, evidence: (id: string) => string = (id) => id): string {
  const section = new Map(view.sections.map((s) => [s.id, s.title]));
  return toCsv(MATRIX_HEAD, view.requirements.map((r) => [
    r.ref, r.quote, r.page, r.type, r.strength, person(r.owner), r.status.replace(/_/g, " "), r.evidence_ids.map(evidence).join("; "), (r.section_id && section.get(r.section_id)) || "",
  ]));
}
