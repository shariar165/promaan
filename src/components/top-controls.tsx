"use client";
import { Languages, Moon, Sun } from "lucide-react";
import { useStore, useT } from "@/lib/store";
import { common } from "@/i18n/common";
const cls = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm hover:bg-stamp-soft";
export function LangButton() {
  const { lang, setLang } = useStore();
  const t = useT(common);
  return <button type="button" className={cls} onClick={() => setLang(lang === "en" ? "bn" : "en")}><Languages aria-hidden className="size-4" /><span lang={lang === "en" ? "bn" : "en"}>{t.language}</span></button>;
}
export function ThemeButton() {
  const { theme, setTheme } = useStore();
  const t = useT(common);
  return <button type="button" className={cls} aria-pressed={theme === "dark"} aria-label={t.theme} onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}</button>;
}
