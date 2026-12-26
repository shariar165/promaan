"use client";
/** Reads ?bid= and one more parameter from the address. It renders nothing, so the page itself stays in the server HTML. */
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { useStore } from "@/lib/store";

function Reader({ param, onValue }: { param: string; onValue: (id: string) => void }) {
  const q = useSearchParams();
  const bid = q.get("bid"), value = q.get(param);
  const setActiveBid = useStore((s) => s.setActiveBid);
  const ready = useStore((s) => s.ready);
  useEffect(() => { if (ready && bid) setActiveBid(bid); }, [ready, bid, setActiveBid]);
  useEffect(() => { if (ready && value) onValue(value); }, [ready, value, onValue]);
  return null;
}
export function DeepLink(p: { param: string; onValue: (id: string) => void }) { return <Suspense fallback={null}><Reader {...p} /></Suspense>; }
