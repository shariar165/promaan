"use client";
import { cn } from "./ui";
/** Readiness as a ring with its number. 75 or more is ready, 60 to 74 is close, below 60 is not ready. */
export function ReadinessRing({ score, size = 56, label = "Readiness", className }: { score: number; size?: number; label?: string; className?: string }) {
  const r = 20, c = 2 * Math.PI * r;
  const tone = score >= 75 ? "stroke-ok" : score >= 60 ? "stroke-warn" : "stroke-bad";
  return (
    <span role="img" aria-label={`${label} ${score} of 100`} className={cn("relative inline-flex shrink-0 items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" className="size-full -rotate-90" aria-hidden><circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" className="stroke-line" /><circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className={tone} strokeDasharray={`${(score / 100) * c} ${c}`} /></svg>
      <span className="absolute font-serif font-semibold tabular-nums" style={{ fontSize: size * 0.32 }}>{score}</span>
    </span>
  );
}
