import Link from "next/link";
/** Word mark with the Proof Line under it. */
export function Logo({ href = "/" }: { href?: string }) {
  return <Link href={href} className="inline-flex min-h-11 items-center font-serif text-xl font-semibold tracking-tight" aria-label="Promaan home"><span className="underline decoration-ok decoration-[3px] underline-offset-[5px]">Promaan</span></Link>;
}
