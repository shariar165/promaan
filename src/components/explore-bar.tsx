"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PUBLIC_ROUTES } from "@/lib/contracts";
import { useT } from "@/lib/store";
import { common } from "@/i18n/common";
import { cn } from "./ui";
/** On every page: one link to each public route. */
export function ExploreBar() {
  const path = usePathname();
  const t = useT(common);
  return (
    <footer className={cn("no-print border-t bg-sunk", (path.startsWith("/app") || path === "/admin") && "pb-20 lg:pb-0 lg:pl-60")}>
      <nav aria-label={t.explore} className="mx-auto max-w-7xl px-4 pt-4 sm:px-6"><p className="text-sm font-semibold">{t.explore}</p>
        <ul className="mt-1 flex flex-wrap gap-x-1">{PUBLIC_ROUTES.map((r) => <li key={r.href}><Link href={r.href} prefetch={false} aria-current={path === r.href ? "page" : undefined} className="inline-flex min-h-11 items-center rounded px-2 text-sm text-stamp underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:text-ink">{r.label}</Link></li>)}</ul></nav>
      <p className="mx-auto max-w-7xl px-4 pb-5 pt-1 text-xs text-mute sm:px-6">{t.footer}</p>
    </footer>
  );
}
