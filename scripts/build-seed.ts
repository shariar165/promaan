/** Writes src/lib/seed/seed.json with the same code the app runs, and checks every row against the schema. */
import { writeFileSync } from "node:fs";
import { TABLES, type TableName } from "../src/lib/schema";
import { bidView } from "../src/lib/bid";
import { sha256 } from "../src/lib/hash";
import { buildSeed } from "../src/lib/seed/build";

const db = buildSeed();
let bad = 0;
for (const t of Object.keys(TABLES) as TableName[]) {
  const ids = new Set<string>();
  for (const row of db[t]) {
    const r = TABLES[t].safeParse(row);
    if (!r.success) { bad++; console.error(t, (row as { id: string }).id, r.error.issues[0]); }
    if (ids.has(row.id)) { bad++; console.error("duplicate id", t, row.id); }
    ids.add(row.id);
  }
}
if (bad) process.exit(1);
const json = JSON.stringify(db);
writeFileSync("src/lib/seed/seed.json", json);
writeFileSync("src/lib/seed/checksum.json", JSON.stringify({ sha256: sha256(json) }));
console.log(`seed ok: ${(json.length / 1024).toFixed(0)} KB, sha256 ${sha256(json).slice(0, 16)}`);
for (const o of db.opportunities.filter((x) => x.outcome === "pending")) {
  const v = bidView(db, o.id)!;
  const c = (p: string) => v.sentences.filter((s) => s.proof === p).length;
  console.log(o.id, "raw", v.readiness.raw, "score", v.readiness.score, v.readiness.parts.map((p) => p.detail).join(" "), "| g/a/r", c("green"), c("amber"), c("red"), "| blockers", v.blockers.length, v.next?.title);
}
