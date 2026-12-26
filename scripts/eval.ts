/** Runs every offline check and writes public/eval.json, which /data, /security and /docs render. */
import { writeFileSync } from "node:fs";
import type { EvalData } from "../src/lib/eval-data";
import { extractorScores, goldenCases, guardCases } from "./cases";
const golden = goldenCases(), guard = guardCases(), extractor = extractorScores();
const n = (xs: { pass: boolean }[]) => ({ passed: xs.filter((x) => x.pass).length, total: xs.length });
const out: EvalData = { generated_at: new Date().toISOString(), golden: { ...n(golden), cases: golden }, extractor, guard: { ...n(guard), cases: guard } };
writeFileSync("public/eval.json", JSON.stringify(out, null, 1));
console.log(`golden ${out.golden.passed}/${out.golden.total}, guard ${out.guard.passed}/${out.guard.total}, extractor P ${extractor.precision} R ${extractor.recall} type ${extractor.type_accuracy} strength ${extractor.strength_accuracy}`);
for (const c of [...golden, ...guard]) if (!c.pass) console.log("FAIL", c.name, "| expected", c.expected, "| actual", c.actual);
if (out.golden.passed < out.golden.total || out.guard.passed < out.guard.total) process.exitCode = 1;
