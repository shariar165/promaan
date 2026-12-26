"use client";
/** Microphone button on the Web Speech API. Where the browser has none, a line says that typing works. */
import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { useT } from "@/lib/store";
import { copilot } from "@/i18n/copilot";

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognition = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const engine = () => { const w = window as unknown as Record<string, (new () => Recognition) | undefined>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
const never = () => () => {};

export function useVoiceSupport(): "unknown" | "yes" | "no" {
  return useSyncExternalStore(never, () => (engine() ? "yes" : "no"), () => "unknown");
}
export function VoiceButton({ lang, onText, disabled }: { lang: "en" | "bn"; onText: (text: string) => void; disabled?: boolean }) {
  const t = useT(copilot);
  const [on, setOn] = useState(false);
  const rec = useRef<Recognition | null>(null);
  useEffect(() => () => rec.current?.abort(), []);
  const start = () => {
    const Engine = engine();
    if (!Engine) return;
    const r = new Engine();
    r.lang = lang === "bn" ? "bn-BD" : "en-US";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => onText(Array.from(e.results, (x) => x[0].transcript).join(" ").trim());
    r.onerror = (e) => { if (e.error !== "aborted" && e.error !== "no-speech") toast.error(t.voiceFail); };
    r.onend = () => { setOn(false); rec.current = null; };
    rec.current = r;
    try { r.start(); setOn(true); } catch { toast.error(t.voiceFail); }
  };
  return (
    <>
      <Button onClick={() => (on ? rec.current?.stop() : start())} aria-pressed={on} disabled={disabled}>{on ? <Square aria-hidden className="size-4" /> : <Mic aria-hidden className="size-4" />}{on ? t.stop : t.speak}</Button>
      <span role="status" className="sr-only">{on ? t.listening : ""}</span>
    </>
  );
}
