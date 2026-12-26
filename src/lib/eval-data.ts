/** Test results shown on /data, /security and /docs. Written by scripts/eval.ts, never typed by hand. */
import raw from "../../public/eval.json";
export type EvalCase = { name: string; expected: string; actual: string; pass: boolean };
export type EvalData = {
  generated_at: string;
  golden: { passed: number; total: number; cases: EvalCase[] };
  extractor: { precision: number; recall: number; type_accuracy: number; strength_accuracy: number; docs: { key: string; name: string; labels: number; found: number; matched: number; precision: number; recall: number; type_accuracy: number; strength_accuracy: number }[]; limits: string[] };
  guard: { passed: number; total: number; cases: (EvalCase & { kind: "injection" | "policy" | "privacy"; input: string })[] };
};
export const EVAL = raw as unknown as EvalData;
