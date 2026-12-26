"use client";
/** Runs the due automations once when the app opens, writes them to the log and says so in one quiet toast. */
import { useEffect } from "react";
import { toast } from "sonner";
import { copilot } from "@/i18n/copilot";
import { dueAutomations, runAutomation } from "@/lib/automations";
import { authorize } from "@/lib/authorize";
import { newId } from "@/lib/hash";
import { scopeDb, useStore } from "@/lib/store";

const KEY = "promaan-automations";

export function AutomationRunner() {
  const ready = useStore((s) => s.ready), org = useStore((s) => s.session.org_id);
  useEffect(() => {
    if (!ready) return;
    const { db: all, session, save, lang, deletedAt } = useStore.getState();
    // Only people who may run automations trigger them, and only once per browser session and workspace.
    if (deletedAt[org] || !authorize(session.role, "automation.run").ok) return;
    try { if (sessionStorage.getItem(`${KEY}-${org}`)) return; sessionStorage.setItem(`${KEY}-${org}`, "1"); } catch { return; }
    const db = scopeDb(all, org), due = dueAutomations(db);
    if (!due.length) return;
    const at = new Date().toISOString();
    const runs = due.map((a) => ({ a, r: runAutomation(a.id, db) }));
    const found = runs.reduce((n, x) => n + x.r.items.length, 0);
    save("automation_runs", runs.map(({ a, r }) => ({ id: newId("arun"), org_id: org, automation_id: a.id, at, trigger: "app_open" as const, result: r.result.slice(0, 600), items: r.items.length })), { action: "automation.run", target: "Due automations", detail: `${due.map((a) => a.name).join(", ")}: ${found} items` });
    const t = copilot[lang];
    toast(t.autoToast.replace("{n}", String(runs.length)).replace("{m}", String(found)), { description: t.autoWhere, duration: 5000 });
  }, [ready, org]);
  return null;
}
