"use client";
/** Takes pasted text to Intake through session storage. Nothing leaves the browser here. */
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, LinkButton, Notice, Textarea } from "@/components/ui";
import { landing } from "@/i18n/landing";
import { useT } from "@/lib/store";

export const PASTE_KEY = "promaan-paste";
const MIN = 80;
export function PasteRfp() {
  const t = useT(landing);
  const router = useRouter();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<"" | "short" | "store">("");
  const length = text.trim().length;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (length < MIN) return setProblem("short");
    try { sessionStorage.setItem(PASTE_KEY, text); } catch { return setProblem("store"); }
    router.push("/app/intake?paste=1");
  };
  return (
    <form onSubmit={submit} noValidate className="mt-7 max-w-2xl">
      <Field label={t.pasteLabel} hint={t.pasteHint}>
        {(id) => <Textarea id={id} rows={6} value={text} placeholder={t.pastePlaceholder} aria-invalid={problem === "short" && length < MIN} onChange={(e) => { setText(e.target.value); if (problem) setProblem(""); }} />}
      </Field>
      {problem && <Notice tone="bad" className="mt-3">{problem === "short" ? t.tooShort.replace("{n}", String(length)) : t.noStore}</Notice>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" className="px-6">{t.readIt}</Button>
        <span className="text-sm text-mute">{t.or}</span>
        <LinkButton href="/app/matrix?bid=bid-health">{t.trySample}</LinkButton>
      </div>
    </form>
  );
}
