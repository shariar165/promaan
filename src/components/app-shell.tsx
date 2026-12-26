"use client";
import { BookOpen, CalendarClock, FileInput, Gauge, Kanban, ListChecks, Menu, MessageSquareText, NotebookPen, RotateCcw, Scale, Send, ShieldCheck, Brain, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ROLE_LABEL } from "@/lib/authorize";
import { api } from "@/lib/client";
import type { Health } from "@/lib/contracts";
import { SEED } from "@/lib/seed";
import { undoOver, usePromaan, useStore, useT } from "@/lib/store";
import { common } from "@/i18n/common";
import { Logo } from "./logo";
import { LangButton, ThemeButton } from "./top-controls";
import { Button, Modal, Pill, Select, cn } from "./ui";

type Key = keyof typeof common.en;
const GROUPS: { key: Key; items: { href: string; key: Key; icon: LucideIcon }[] }[] = [
  { key: "work", items: [{ href: "/app", key: "pipeline", icon: Kanban }, { href: "/app/intake", key: "intake", icon: FileInput }, { href: "/app/matrix", key: "matrix", icon: ListChecks }, { href: "/app/decision", key: "decision", icon: Scale }] },
  { key: "proof", items: [{ href: "/app/library", key: "library", icon: BookOpen }, { href: "/app/studio", key: "studio", icon: NotebookPen }, { href: "/app/review", key: "review", icon: Gauge }] },
  { key: "finish", items: [{ href: "/app/plan", key: "plan", icon: CalendarClock }, { href: "/app/submit", key: "submit", icon: Send }, { href: "/app/copilot", key: "copilot", icon: MessageSquareText }, { href: "/app/memory", key: "memory", icon: Brain }, { href: "/admin", key: "admin", icon: ShieldCheck }] },
];
const ALL = GROUPS.flatMap((g) => g.items);
const PHONE = ["/app", "/app/matrix", "/app/studio", "/app/copilot"];

/** Persona and workspace switcher. Changing it signs a new role cookie on the server. */
export function PersonaSelect({ className }: { className?: string }) {
  const { session, switchProfile } = usePromaan();
  const t = useT(common);
  return (
    <label className={cn("block text-xs text-mute", className)}>{t.actingAs}
      <Select className="mt-1" value={session.profile_id} onChange={(e) => { void switchProfile(e.target.value); }}>
        {SEED.organizations.filter((o) => o.id !== "org-promaan").map((o) => <optgroup key={o.id} label={o.name}>{SEED.profiles.filter((p) => p.org_id === o.id).map((p) => <option key={p.id} value={p.id}>{p.name}, {ROLE_LABEL[p.role].toLowerCase()}</option>)}</optgroup>)}
      </Select>
    </label>
  );
}
/** Picks the active bid of the workspace. */
export function BidSelect({ className }: { className?: string }) {
  const { db, activeBid, setActiveBid } = usePromaan();
  const t = useT(common);
  const live = db.opportunities.filter((o) => o.outcome === "pending" || o.id === activeBid);
  if (!live.length) return null;
  return <label className={cn("block min-w-0 text-xs text-mute", className)}>{t.bid}<Select className="mt-1" value={live.some((b) => b.id === activeBid) ? activeBid : live[0].id} onChange={(e) => setActiveBid(e.target.value)}>{live.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</Select></label>;
}
export function ModePill() {
  const t = useT(common);
  const [mode, setMode] = useState<Health["mode"]>("offline");
  useEffect(() => { fetch("/api/health").then((r) => r.json()).then((h: Health) => setMode(h.mode)).catch(() => {}); }, []);
  return <Pill tone={mode === "online" ? "ok" : "mute"}>{mode === "online" ? t.online : t.offline}</Pill>;
}
/** Page title row for app pages. `bid` adds the bid picker. */
export function PageHead({ title, intro, actions, bid = true }: { title: string; intro: React.ReactNode; actions?: React.ReactNode; bid?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-2xl"><h1 className="text-3xl">{title}</h1><p className="mt-1 text-mute">{intro}</p></div>
      <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">{bid && <BidSelect className="w-full sm:w-72" />}{actions}</div>
    </div>
  );
}
function NavLinks({ onGo }: { onGo?: () => void }) {
  const path = usePathname();
  const t = useT(common);
  return <>{GROUPS.map((g) => <div key={g.key} className="mb-2"><p className="px-3 pb-1 text-xs text-mute">{t[g.key]}</p><ul>{g.items.map(({ href, key, icon: I }) => <li key={href}><Link href={href} onClick={onGo} aria-current={path === href ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-stamp-soft aria-[current=page]:bg-stamp-soft aria-[current=page]:font-semibold aria-[current=page]:text-stamp"><I aria-hidden className="size-4 shrink-0" />{t[key]}</Link></li>)}</ul></div>)}</>;
}
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const t = useT(common);
  const { deleted, restoreWorkspace, can, org } = usePromaan();
  const resetDemo = useStore((s) => s.resetDemo);
  const [more, setMore] = useState(false);
  const reset = <Button className="w-full" onClick={() => { void resetDemo().then(() => toast.success(t.resetDone)); setMore(false); }}><RotateCcw aria-hidden className="size-4" />{t.reset}</Button>;
  const tab = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 px-1 text-[11px] aria-[current=page]:font-semibold aria-[current=page]:text-stamp";
  return (
    <div className="lg:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:bg-card focus:p-3">{t.skip}</a>
      <aside className="no-print fixed inset-y-0 left-0 z-20 hidden w-60 flex-col overflow-y-auto border-r bg-card p-3 lg:flex">
        <div className="mb-3 px-3"><Logo href="/" /></div>
        <nav aria-label="App" className="flex-1"><NavLinks /></nav>
        <PersonaSelect className="mb-3" />{reset}
      </aside>
      <header className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-paper px-4 py-1 sm:px-6"><div className="lg:hidden"><Logo href="/" /></div><p className="hidden truncate text-sm text-mute lg:block">{org?.name}, {org?.city}</p><div className="flex items-center gap-1"><ModePill /><LangButton /><ThemeButton /></div></header>
      <main id="main" className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6">
        {deleted ? <div className="mx-auto max-w-md py-16 text-center"><h1 className="text-2xl">{t.deletedTitle}</h1><p className="mt-2 text-mute">{t.deletedText}</p>{!undoOver(deleted) && <Button variant="primary" className="mt-5" onClick={() => { const v = can("workspace.delete"); if (!v.ok) { toast.error(v.reason); return; } api("/api/admin", { action: "workspace.restore", target: org.id }).then(() => restoreWorkspace(), (e: Error) => toast.error(e.message)); }}>{t.restore}</Button>}</div> : children}
      </main>
      <nav aria-label="App" className="no-print fixed inset-x-0 bottom-0 z-20 flex border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {ALL.filter((i) => PHONE.includes(i.href)).map(({ href, key, icon: I }) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={tab}><I aria-hidden className="size-5" />{t[key]}</Link>)}
        <button type="button" className={tab} onClick={() => setMore(true)}><Menu aria-hidden className="size-5" />{t.more}</button>
      </nav>
      <Modal open={more} onOpenChange={setMore} title={t.more}><NavLinks onGo={() => setMore(false)} /><PersonaSelect className="mb-3" />{reset}</Modal>
    </div>
  );
}
