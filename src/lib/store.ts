"use client";
/**
 * The visitor's private sandbox. The seed is read-only; every change is an overlay in this browser.
 * `usePromaan()` merges both and shows only rows of the active workspace. Every write names an audit event.
 */
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { authorize, type Action } from "./authorize";
import { bidView, type BidRows, type BidView } from "./bid";
import { api, openSession, setCurrentProfile } from "./client";
import type { RunInfo, SessionInfo } from "./contracts";
import { newId } from "./hash";
import { allPages, clearPages, putPages } from "./idb";
import type { AuditEvent, AuditLog, DB, Page, Row, TableName } from "./schema";
import { chunkItem } from "./tools/proof";
import { SEED } from "./seed";

type AnyRow = { id: string };
type Overlay = { up: Partial<Record<TableName, Record<string, AnyRow>>>; del: Partial<Record<TableName, string[]>> };
const EMPTY: Overlay = { up: {}, del: {} };
export type UiLang = "en" | "bn";
const FIRST_BID: Record<string, string> = { "org-meghna": "bid-health", "org-lakeshore": "bid-climate", "org-cedar": "bid-afterschool", "org-promaan": "bid-zero" };
const toSession = (id: string): SessionInfo => { const p = SEED.profiles.find((x) => x.id === id)!; return { profile_id: p.id, name: p.name, role: p.role, org_id: p.org_id }; };

function mergeTable<T extends TableName>(t: T, o: Overlay): Row<T>[] {
  const up = o.up[t], del = o.del[t];
  if (!up && !del?.length) return SEED[t] as Row<T>[];
  const gone = new Set(del ?? []);
  const seedIds = new Set<string>();
  const out: AnyRow[] = [];
  for (const r of SEED[t] as AnyRow[]) { seedIds.add(r.id); if (!gone.has(r.id)) out.push(up?.[r.id] ?? r); }
  for (const r of Object.values(up ?? {}) as AnyRow[]) if (!seedIds.has(r.id) && !gone.has(r.id)) out.push(r);
  return out as Row<T>[];
}
const mergeAll = (o: Overlay): DB => Object.fromEntries((Object.keys(SEED) as TableName[]).map((t) => [t, mergeTable(t, o)])) as unknown as DB;

type State = {
  ready: boolean; session: SessionInfo; lang: UiLang; theme: "light" | "dark"; activeBid: string; overlay: Overlay; db: DB; audit: AuditLog[]; pending: number;
  deletedAt: Record<string, string>;
  save: <T extends TableName>(table: T, rows: Row<T> | Row<T>[], audit: AuditEvent | null) => void;
  remove: (table: TableName, ids: string | string[], audit: AuditEvent | null) => void;
  /** Adds an audit event to the chain. Safe to call many times; events are sent one by one. */
  log: (action: string, target: string, detail?: string) => void;
  addBid: (rows: BidRows, audit: AuditEvent) => void;
  saveRun: (run: RunInfo) => string;
  switchProfile: (profile_id: string) => Promise<void>;
  setLang: (l: UiLang) => void; setTheme: (t: "light" | "dark") => void; setActiveBid: (id: string) => void;
  deleteWorkspace: () => void; restoreWorkspace: () => void; resetDemo: () => Promise<void>; hydrate: () => Promise<void>;
};

/** A deleted workspace can be restored for 7 days. After that its rows are dropped from this browser. */
export const undoOver = (deletedAt: string) => Date.now() - Date.parse(deletedAt) > 7 * 86_400_000;

let queue: Promise<void> = Promise.resolve();
export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ready: false, session: toSession("p-nusrat"), lang: "en", theme: "light", activeBid: "bid-health", overlay: EMPTY, db: SEED, audit: [], pending: 0, deletedAt: {},
      save(table, rows, audit) {
        const list = (Array.isArray(rows) ? rows : [rows]) as AnyRow[];
        if (list.length) set((s) => {
          const up = { ...s.overlay.up, [table]: { ...s.overlay.up[table], ...Object.fromEntries(list.map((r) => [r.id, r])) } };
          const ids = new Set(list.map((r) => r.id));
          const overlay = { up, del: { ...s.overlay.del, [table]: (s.overlay.del[table] ?? []).filter((x) => !ids.has(x)) } };
          return { overlay, db: { ...s.db, [table]: mergeTable(table, overlay) } };
        });
        if (audit) get().log(audit.action, audit.target, audit.detail);
      },
      remove(table, ids, audit) {
        const list = Array.isArray(ids) ? ids : [ids];
        set((s) => {
          const mine = { ...s.overlay.up[table] };
          list.forEach((i) => delete mine[i]);
          const overlay = { up: { ...s.overlay.up, [table]: mine }, del: { ...s.overlay.del, [table]: [...new Set([...(s.overlay.del[table] ?? []), ...list])] } };
          return { overlay, db: { ...s.db, [table]: mergeTable(table, overlay) } };
        });
        if (audit) get().log(audit.action, audit.target, audit.detail);
      },
      log(action, target, detail = "") {
        const event = { action, target: target.slice(0, 160), detail: detail.slice(0, 500) };
        set((s) => ({ pending: s.pending + 1 }));
        queue = queue.then(async () => {
          const tail = get().audit.at(-1) ?? SEED.audit_logs.at(-1)!;
          try {
            const { row } = await api<{ row: AuditLog }>("/api/audit", { seq: tail.seq + 1, prev_hash: tail.hash, event });
            set((s) => ({ audit: [...s.audit, row].slice(-800) }));
          } catch { /* offline: the change stays in the sandbox, the event is not signed */ }
          set((s) => ({ pending: Math.max(0, s.pending - 1) }));
        });
      },
      addBid(rows, audit) {
        const { save } = get();
        (Object.keys(rows) as (keyof BidRows)[]).forEach((t) => { if (t in TABLE_KEYS && rows[t].length) save(t, rows[t] as never, null); });
        void putPages(rows.pages).catch(() => {});
        set({ activeBid: rows.opportunities[0].id });
        get().log(audit.action, audit.target, audit.detail);
      },
      saveRun(run) {
        const id = newId("run");
        get().save("ai_runs", { ...run, id, org_id: get().session.org_id, at: new Date().toISOString(), feedback: "none" }, { action: "ai.run", target: run.agent, detail: `${run.purpose} (${run.provider}, ${run.model})` });
        return id;
      },
      async switchProfile(profile_id) {
        const session = toSession(profile_id);
        setCurrentProfile(profile_id);
        const sameOrg = session.org_id === get().session.org_id;
        set({ session, activeBid: sameOrg ? get().activeBid : FIRST_BID[session.org_id] });
        try { await openSession(profile_id); get().log("session.switch", session.name, `Now acting as ${session.role}`); } catch { /* the UI still works from the seed */ }
      },
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      setActiveBid: (activeBid) => { if (get().activeBid !== activeBid) set({ activeBid }); },
      deleteWorkspace() { const o = get().session.org_id; set((s) => ({ deletedAt: { ...s.deletedAt, [o]: new Date().toISOString() } })); get().log("workspace.delete", o, "Can be undone for 7 days"); },
      restoreWorkspace() { const o = get().session.org_id; set((s) => { const d = { ...s.deletedAt }; delete d[o]; return { deletedAt: d }; }); get().log("workspace.restore", o, "Workspace restored"); },
      async resetDemo() {
        await clearPages().catch(() => {});
        set({ overlay: EMPTY, db: SEED, audit: [], deletedAt: {}, activeBid: FIRST_BID[get().session.org_id] });
        get().log("sandbox.reset", "Demo data", "Sandbox cleared; the audit chain starts again from the seed");
      },
      async hydrate() {
        await useStore.persist.rehydrate();
        const pages = await allPages().catch(() => [] as Page[]);
        set((s) => {
          let overlay = pages.length ? { ...s.overlay, up: { ...s.overlay.up, pages: Object.fromEntries(pages.map((p) => [p.id, p])) } } : s.overlay;
          for (const [org, at] of Object.entries(s.deletedAt)) if (undoOver(at)) {
            const mine = scopeDb(mergeAll(overlay), org);
            overlay = { ...overlay, up: Object.fromEntries((Object.keys(overlay.up) as TableName[]).filter((t) => !["agents", "automations", "feature_flags"].includes(t)).map((t) => { const ids = new Set((mine[t] as AnyRow[]).map((r) => r.id)); return [t, Object.fromEntries(Object.entries(overlay.up[t] ?? {}).filter(([id]) => !ids.has(id)))]; })) };
          }
          return { overlay, db: mergeAll(overlay), ready: true };
        });
        setCurrentProfile(get().session.profile_id);
        openSession(get().session.profile_id).catch(() => {});
      },
    }),
    {
      name: "promaan-sandbox-v1", version: 1, skipHydration: true, storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ session: s.session, lang: s.lang, theme: s.theme, activeBid: s.activeBid, audit: s.audit, deletedAt: s.deletedAt, overlay: { up: Object.fromEntries(Object.entries(s.overlay.up).filter(([t]) => t !== "pages")), del: s.overlay.del } }) as unknown as State,
    },
  ),
);
const TABLE_KEYS: Record<string, true> = Object.fromEntries(Object.keys(SEED).map((t) => [t, true]));

/** Only rows of one workspace: other workspaces' bids, libraries and drafts are never handed to a page. */
export function scopeDb(db: DB, org_id: string): DB {
  const bids = new Set(db.opportunities.filter((o) => o.org_id === org_id).map((o) => o.id));
  const docs = new Set(db.documents.filter((d) => bids.has(d.opportunity_id)).map((d) => d.id));
  const shared = new Set(["organizations", "guidance_notes", "agents", "automations", "feature_flags"]);
  return Object.fromEntries((Object.keys(db) as TableName[]).map((t) => [t, shared.has(t) ? db[t] : (db[t] as Record<string, unknown>[]).filter((r) => t === "pages" ? docs.has(r.document_id as string) : r.org_id !== undefined ? r.org_id === org_id : bids.has(r.opportunity_id as string))])) as unknown as DB;
}

/** Main hook. `db` holds this workspace only; `can()` asks the same policy table the server uses. */
export function usePromaan() {
  const s = useStore();
  const db = useMemo(() => scopeDb(s.db, s.session.org_id), [s.db, s.session.org_id]);
  const org = db.organizations.find((o) => o.id === s.session.org_id)!;
  const chunks = useMemo(() => db.evidence_items.flatMap(chunkItem), [db.evidence_items]);
  /** Which providers may see text now: consent and admin approval both count. Spread this into every runAi() call. */
  const aiOptions = useMemo(() => {
    const yes = (k: string) => db.consents.some((c) => c.key === k && c.granted);
    const on = (id: string) => db.feature_flags.some((f) => f.id === id && f.enabled);
    const providers: ("groq" | "openrouter")[] = [];
    if (yes("ai_drafting") && on("provider_groq")) providers.push("groq");
    if (yes("ai_drafting") && yes("openrouter_free") && on("provider_openrouter")) providers.push("openrouter");
    return { providers };
  }, [db.consents, db.feature_flags]);
  return {
    ...s, db, org, aiOptions, deleted: s.deletedAt[s.session.org_id] ?? null,
    can: (action: Action, authorId?: string | null) => authorize(s.session.role, action, { actorId: s.session.profile_id, authorId }),
    person: (id: string | null | undefined) => s.db.profiles.find((p) => p.id === id)?.name ?? (id || "Unassigned"),
    /** Citable passages, always cut from the present library. */
    chunks,
  };
}
export type Promaan = ReturnType<typeof usePromaan>;
/** The active bid with everything a page needs: requirements, sections, sentences, readiness and blockers. */
export function useBid(id?: string): BidView | null {
  const { db, activeBid } = usePromaan();
  const want = id ?? activeBid;
  return useMemo(() => bidView(db, want) ?? (db.opportunities[0] ? bidView(db, db.opportunities[0].id) : null), [db, want]);
}
export const useLang = () => useStore((s) => s.lang);
/** Module dictionaries look like { en: {...}, bn: {...} }; this returns the active one. */
export function useT<T>(dict: { en: T; bn: { [K in keyof T]: T[K] extends string ? string : T[K] } }): T { return (useLang() === "bn" ? dict.bn : dict.en) as T; }
