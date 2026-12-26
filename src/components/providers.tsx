"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { Toaster } from "sonner";
import { useStore } from "@/lib/store";

/** Reads ?bid= from the address, so every page can be linked to one bid. */
function BidParam() {
  const bid = useSearchParams().get("bid");
  const path = usePathname();
  const ready = useStore((s) => s.ready), db = useStore((s) => s.db), org = useStore((s) => s.session.org_id), setActiveBid = useStore((s) => s.setActiveBid);
  useEffect(() => { if (ready && bid && db.opportunities.some((o) => o.id === bid && o.org_id === org)) setActiveBid(bid); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready, bid, path]);
  return null;
}
/** Seed first, then the visitor's own changes after mount. */
export function Providers({ children }: { children: React.ReactNode }) {
  const lang = useStore((s) => s.lang), theme = useStore((s) => s.theme), hydrate = useStore((s) => s.hydrate);
  useEffect(() => { void hydrate(); }, [hydrate]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.dataset.lang = lang; document.documentElement.lang = lang; }, [lang]);
  return <><Suspense><BidParam /></Suspense>{children}<Toaster position="top-center" theme={theme} toastOptions={{ className: "!font-sans" }} /></>;
}
