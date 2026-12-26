import assert from "node:assert/strict";
import { test } from "node:test";
import { extractorScores, goldenCases, guardCases } from "../scripts/cases";
for (const c of goldenCases()) test(`golden: ${c.name}`, () => assert.equal(c.actual, c.expected));
for (const c of guardCases()) test(`${c.kind}: ${c.name}`, () => assert.equal(c.actual, c.expected));
test("extractor finds at least 95% of labelled clauses", () => { const e = extractorScores(); assert.ok(e.recall >= 0.95 && e.precision >= 0.95, JSON.stringify(e)); });
