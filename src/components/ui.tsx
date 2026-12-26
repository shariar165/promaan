"use client";
/** UI kit. Calm, exact, ruled like an editor's desk. Status colours always come with an icon and a word. */
import clsx, { type ClassValue } from "clsx";
import { AlertTriangle, Check, CircleDashed, Info, Lock, X } from "lucide-react";
import Link from "next/link";
import { Dialog, Switch as RSwitch, Tabs as RTabs } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { toast } from "sonner";
import { twMerge } from "tailwind-merge";
import type { Verdict } from "@/lib/authorize";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

type Variant = "primary" | "outline" | "ghost" | "danger";
const base = "inline-flex items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors min-h-11 disabled:opacity-50 select-none text-center";
const variants: Record<Variant, string> = {
  primary: "bg-stamp text-stamp-ink hover:opacity-90",
  outline: "border border-line-strong bg-card text-ink hover:bg-stamp-soft",
  ghost: "text-stamp hover:bg-stamp-soft",
  danger: "border border-bad text-bad-ink bg-card hover:bg-bad-soft",
};
export const buttonClass = (variant: Variant = "outline", className?: string) => cn(base, variants[variant], className);
export function Button({ variant = "outline", className, ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" {...p} className={buttonClass(variant, className)} />;
}
export function LinkButton({ variant = "outline", className, ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link {...p} className={buttonClass(variant, className)} />;
}
/** A button that asks the policy table first. When blocked it stays visible and says why. */
export function GuardButton({ verdict, onClick, children, variant = "outline", className, ...p }: ComponentProps<"button"> & { verdict: Verdict; variant?: Variant }) {
  if (verdict.ok) return <Button {...p} variant={variant} className={className} onClick={onClick}>{children}</Button>;
  return (
    <Button {...p} variant="outline" className={cn(className, "text-mute")} aria-disabled title={verdict.reason} onClick={() => toast.error(verdict.reason)}>
      <Lock aria-hidden className="size-4" />{children}
    </Button>
  );
}
export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section {...p} className={cn("rounded-md border bg-card p-4 sm:p-5", className)} />;
}
export function Heading({ children, note, action, as: As = "h2", className }: { children: ReactNode; note?: ReactNode; action?: ReactNode; as?: "h2" | "h3"; className?: string }) {
  return (
    <div className={cn("mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0"><As className={As === "h2" ? "text-xl" : "text-lg"}>{children}</As>{note && <p className="mt-0.5 text-sm text-mute">{note}</p>}</div>
      {action}
    </div>
  );
}
export type Tone = "ok" | "warn" | "bad" | "info" | "mute";
const tones: Record<Tone, string> = { ok: "bg-ok-soft text-ok-ink", warn: "bg-warn-soft text-warn-ink", bad: "bg-bad-soft text-bad-ink", info: "bg-stamp-soft text-stamp", mute: "bg-sunk text-mute" };
const toneIcon = { ok: Check, warn: AlertTriangle, bad: X, info: Info, mute: CircleDashed };
export function Pill({ tone = "mute", children, icon = true, className }: { tone?: Tone; children: ReactNode; icon?: boolean; className?: string }) {
  const I = toneIcon[tone];
  return <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium", tones[tone], className)}>{icon && <I aria-hidden className="size-3.5 shrink-0" />}{children}</span>;
}
export function Notice({ tone = "info", title, children, className }: { tone?: Tone; title?: ReactNode; children?: ReactNode; className?: string }) {
  const I = toneIcon[tone];
  return (
    <div role={tone === "bad" ? "alert" : "note"} className={cn("flex gap-3 rounded-md p-3 text-sm", tones[tone], className)}>
      <I aria-hidden className="mt-0.5 size-4 shrink-0" /><div className="min-w-0">{title && <p className="font-semibold">{title}</p>}{children && <div className="text-ink">{children}</div>}</div>
    </div>
  );
}
const control = "w-full rounded-md border border-line-strong bg-card px-3 text-sm text-ink min-h-11 placeholder:text-mute";
export function Input({ className, ...p }: ComponentProps<"input">) { return <input {...p} className={cn(control, className)} />; }
export function Textarea({ className, ...p }: ComponentProps<"textarea">) { return <textarea {...p} className={cn(control, "py-2 leading-relaxed", className)} />; }
export function Select({ className, ...p }: ComponentProps<"select">) { return <select {...p} className={cn(control, "pr-8", className)} />; }
/** Label, control and hint, wired together. Pass a function to receive the id. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return <div className={cn("min-w-0", className)}><label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>{children(id)}{hint && <p className="mt-1 text-xs text-mute">{hint}</p>}</div>;
}
export function Toggle({ label, checked, onChange, disabled, hint }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label htmlFor={id} className="min-w-0 text-sm">{label}{hint && <span className="block text-xs text-mute">{hint}</span>}</label>
      <RSwitch.Root id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="relative h-7 w-12 shrink-0 rounded-full border border-line-strong bg-sunk transition-colors data-[state=checked]:border-stamp data-[state=checked]:bg-stamp disabled:opacity-50">
        <RSwitch.Thumb className="block size-5 translate-x-1 rounded-full bg-line-strong transition-transform data-[state=checked]:translate-x-[1.4rem] data-[state=checked]:bg-stamp-ink" />
      </RSwitch.Root>
    </div>
  );
}
export function Modal({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; description?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("fixed z-50 flex max-h-[92dvh] flex-col overflow-y-auto border bg-paper p-5 shadow-xl max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-xl sm:left-1/2 sm:top-1/2 sm:w-[min(94vw,34rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg", wide && "sm:w-[min(94vw,64rem)]")}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <div><Dialog.Title className="text-xl">{title}</Dialog.Title>{description && <Dialog.Description className="mt-1 text-sm text-mute">{description}</Dialog.Description>}</div>
            <Dialog.Close className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-sunk" aria-label="Close"><X aria-hidden className="size-5" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/** Tabs with their panels. All panels stay in the HTML so readers without JavaScript see them. */
export function Tabs({ value, onChange, tabs, label, className }: { value: string; onChange: (v: string) => void; label: string; tabs: { value: string; label: ReactNode; content: ReactNode }[]; className?: string }) {
  return (
    <RTabs.Root value={value} onValueChange={onChange} className={className}>
      <RTabs.List aria-label={label} className="no-bar mb-4 flex gap-1 overflow-x-auto border-b">
        {tabs.map((t) => <RTabs.Trigger key={t.value} value={t.value} className="-mb-px min-h-11 shrink-0 border-b-2 border-transparent px-3 text-sm font-medium text-mute hover:text-ink data-[state=active]:border-stamp data-[state=active]:text-ink">{t.label}</RTabs.Trigger>)}
      </RTabs.List>
      {tabs.map((t) => <RTabs.Content key={t.value} value={t.value} forceMount className="data-[state=inactive]:hidden">{t.content}</RTabs.Content>)}
    </RTabs.Root>
  );
}
export function Empty({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return <div className="rounded-md border border-dashed border-line-strong px-4 py-8 text-center"><p className="font-serif text-lg">{title}</p>{children && <div className="mx-auto mt-1 max-w-md text-sm text-mute">{children}</div>}{action && <div className="mt-4 flex justify-center">{action}</div>}</div>;
}
export function Skeleton({ className }: { className?: string }) { return <div aria-hidden className={cn("h-4 animate-pulse rounded bg-sunk", className)} />; }
/** Table that scrolls inside its own box, so the page never scrolls sideways. */
export function Table({ head, children, caption, className }: { head: ReactNode[]; children: ReactNode; caption: string; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-md border bg-card", className)} tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left text-sm [&_td]:border-t [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top"><caption className="sr-only">{caption}</caption>
        <thead className="bg-sunk text-xs text-mute"><tr>{head.map((h, i) => <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
    </div>
  );
}
export function Stat({ label, value, note }: { label: ReactNode; value: ReactNode; note?: ReactNode }) {
  return <div className="min-w-0 border-l-2 border-line-strong pl-3"><p className="text-xs text-mute">{label}</p><p className="font-serif text-2xl tabular-nums">{value}</p>{note && <p className="text-xs text-mute">{note}</p>}</div>;
}
export function Bar({ value, max = 100, tone = "info", label }: { value: number; max?: number; tone?: Tone; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / (max || 1)) * 100));
  const fill = { ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", info: "bg-stamp", mute: "bg-line-strong" }[tone];
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} className="h-2 w-full overflow-hidden rounded-full bg-sunk"><div className={cn("h-full rounded-full", fill)} style={{ width: `${pct}%` }} /></div>;
}
