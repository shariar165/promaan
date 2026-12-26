/** The six automations as pure functions on one workspace. They read and report; a person makes every change. */
import { bidView } from "./bid";
import type { Automation, DB, Opportunity } from "./schema";
import { DAY, DEMO_NOW, daysLeft, formatInZone, isExpired, nowMs, zoneCity } from "./time";
import { diffRequirements, extractDocument, removedRefs } from "./tools/extract";
import { chunkItem, proofCheck } from "./tools/proof";

export type AutomationItem = { label: string; href: string };
export type AutomationResult = { result: string; items: AutomationItem[] };
export const DEADLINE_MARKS = [14, 7, 3, 1] as const;
export const EXPIRY_DAYS = 60;

const live = (db: DB) => db.opportunities.filter((o) => o.outcome === "pending" && o.stage !== "submitted");
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function deadlineGuard(db: DB): AutomationResult {
  const rows = live(db).map((bid) => ({ bid, d: daysLeft(bid.deadline) }));
  const items = rows.flatMap(({ bid, d }) => {
    // The tightest mark that is reached: 13 days left reports under 14, 6 days left under 7.
    const mark = d === null || d < 0 ? undefined : [...DEADLINE_MARKS].reverse().find((m) => d <= m);
    return mark && bid.deadline ? [{ d: d!, label: `${bid.title}: ${count(d!, "day")} left (${mark}-day warning), due ${formatInZone(bid.deadline, bid.timezone)} ${zoneCity(bid.timezone)} time`, href: `/app/plan?bid=${bid.id}` }] : [];
  }).sort((a, b) => a.d - b.d).map(({ label, href }) => ({ label, href }));
  const missing = rows.filter((r) => r.d === null).map(({ bid }) => ({ label: `${bid.title}: no deadline set`, href: `/app/intake?bid=${bid.id}` }));
  const all = [...items, ...missing];
  return { result: all.length ? `${count(items.length, "live bid")} within ${DEADLINE_MARKS[0]} days of the deadline${missing.length ? `, ${missing.length} without a deadline` : ""}.` : `No live bid is within ${DEADLINE_MARKS[0]} days of its deadline.`, items: all };
}

/** Changes of an addendum: saved rows when a person applied it, otherwise a fresh comparison of the text. */
export function addendumChanges(db: DB, bid: Opportunity): { kind: "new" | "changed" | "removed"; ref: string; before: string; after: string; section_ids: string[] }[] {
  const saved = db.requirement_changes.filter((c) => c.opportunity_id === bid.id);
  if (saved.length) return saved;
  const reqs = db.requirements.filter((r) => r.opportunity_id === bid.id);
  return db.addenda.filter((a) => a.opportunity_id === bid.id).flatMap((a) => {
    const pages = db.pages.filter((p) => p.document_id === a.document_id).sort((x, y) => x.number - y.number);
    if (!pages.length) return [];
    const x = extractDocument(pages, { timezone: bid.timezone });
    return diffRequirements(reqs, x.requirements, removedRefs(pages.map((p) => p.text).join("\n"))).map((d) => {
      const section = reqs.find((r) => r.id === d.before_id)?.section_id;
      return { kind: d.kind, ref: d.ref, before: d.before, after: d.after, section_ids: section ? [section] : [] };
    });
  });
}
function addendumCheck(db: DB): AutomationResult {
  const items: AutomationItem[] = [];
  let changes = 0;
  for (const bid of live(db)) {
    const open = db.addenda.filter((a) => a.opportunity_id === bid.id && !a.applied);
    const flagged = db.sections.filter((s) => s.opportunity_id === bid.id && s.flagged);
    const found = open.length ? addendumChanges(db, bid) : [];
    changes += found.length;
    for (const a of open) items.push({ label: `${a.title}, ${bid.title}: ${count(found.length, "clause")} to check${a.new_deadline ? `, new deadline ${formatInZone(a.new_deadline, bid.timezone)}` : ""}`, href: `/app/matrix?bid=${bid.id}` });
    const hit = new Set([...found.flatMap((c) => c.section_ids), ...flagged.map((s) => s.id)]);
    for (const s of db.sections.filter((x) => hit.has(x.id) && x.status !== "empty")) items.push({ label: `Draft affected: ${s.title}`, href: `/app/studio?bid=${bid.id}&section=${s.id}` });
  }
  return { result: items.length ? `${count(changes, "clause")} new, changed or removed by an open addendum. ${count(items.length, "place")} to check.` : "No open addendum and no flagged draft.", items };
}
function expiryWatch(db: DB): AutomationResult {
  const limit = nowMs() + EXPIRY_DAYS * DAY;
  const rows = db.evidence_items.filter((e) => e.expires_on && Date.parse(e.expires_on) < limit).sort((a, b) => Date.parse(a.expires_on!) - Date.parse(b.expires_on!));
  const gone = rows.filter((e) => isExpired(e.expires_on)).length;
  return {
    result: rows.length ? `${gone} expired, ${rows.length - gone} ${rows.length - gone === 1 ? "expires" : "expire"} within ${EXPIRY_DAYS} days.` : `Nothing expires within ${EXPIRY_DAYS} days.`,
    items: rows.map((e) => ({ label: `${e.title}: ${isExpired(e.expires_on) ? "expired" : "expires"} ${formatInZone(e.expires_on!, "UTC", "en", false)}`, href: `/app/library?item=${e.id}` })),
  };
}
function claimSweep(db: DB): AutomationResult {
  const chunks = db.evidence_items.flatMap(chunkItem);
  let checked = 0, changed = 0, red = 0;
  const items: AutomationItem[] = [];
  for (const bid of live(db)) {
    const org = db.organizations.find((o) => o.id === bid.org_id)?.name ?? "";
    for (const s of db.sentences.filter((x) => x.opportunity_id === bid.id)) {
      checked++;
      const now = proofCheck(s, { chunks, items: db.evidence_items, allow: [org, bid.issuer, bid.title] });
      const moved = now.proof !== s.proof;
      if (moved) changed++;
      if (now.proof === "red") red++;
      if (moved || now.proof === "red") items.push({ label: `${moved ? `Was ${s.proof}, now ${now.proof}` : "Unproven"}: ${s.text.length > 90 ? `${s.text.slice(0, 90)}…` : s.text}`, href: `/app/studio?bid=${bid.id}&section=${s.section_id}` });
    }
  }
  return { result: `${count(checked, "sentence")} checked again: ${red} unproven, ${changed} changed colour.`, items };
}
function staleNudge(db: DB): AutomationResult {
  const ids = new Set(live(db).map((b) => b.id));
  const late = db.tasks.filter((t) => t.status !== "done" && ids.has(t.opportunity_id) && Date.parse(t.due) < nowMs()).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  return {
    result: late.length ? `${count(late.length, "task")} overdue.` : "No task is overdue.",
    items: late.map((t) => ({ label: `${t.title}: ${count(Math.max(1, Math.floor((nowMs() - Date.parse(t.due)) / DAY)), "day")} late, ${db.profiles.find((p) => p.id === t.owner)?.name ?? "no owner"}`, href: `/app/plan?bid=${t.opportunity_id}` })),
  };
}
function weeklyDigest(db: DB): AutomationResult {
  const views = live(db).map((b) => bidView(db, b.id)!).sort((a, b) => Date.parse(a.bid.deadline ?? "9999-12-31") - Date.parse(b.bid.deadline ?? "9999-12-31"));
  const blockers = views.reduce((n, v) => n + v.blockers.length, 0);
  return {
    result: views.length ? `${count(views.length, "live bid")}, average readiness ${Math.round(views.reduce((n, v) => n + v.readiness.score, 0) / views.length)}, ${count(blockers, "blocker")}.` : "No live bid.",
    items: views.map((v) => ({ label: `${v.bid.title}: stage ${v.bid.stage}, readiness ${v.readiness.score}, ${count(v.blockers.length, "blocker")}`, href: v.next?.href ?? `/app/matrix?bid=${v.bid.id}` })),
  };
}

const RUN: Record<string, (db: DB) => AutomationResult> = { "deadline-guard": deadlineGuard, "addendum-check": addendumCheck, "expiry-watch": expiryWatch, "claim-sweep": claimSweep, "stale-nudge": staleNudge, "weekly-digest": weeklyDigest };
/** Runs one automation on the rows of one workspace. */
export function runAutomation(id: string, db: DB): AutomationResult {
  return RUN[id]?.(db) ?? { result: "This automation has no code.", items: [] };
}
/** Switched on and due on the demo clock: daily ones after a day, the digest on Saturdays, the addendum check while one is open. */
export function dueAutomations(db: DB): Automation[] {
  return db.automations.filter((a) => {
    if (!a.enabled || !RUN[a.id]) return false;
    const age = a.last_run ? nowMs() - Date.parse(a.last_run) : Infinity;
    if (a.id === "weekly-digest") return new Date(DEMO_NOW).getUTCDay() === 6 && age >= DAY;
    if (a.id === "addendum-check") return db.addenda.some((x) => !x.applied) && age >= DAY;
    return age >= DAY;
  });
}
