import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Matrix" };
export default function Page() { return <PageHead title="Matrix" intro="Every requirement with its exact quote, owner, status and evidence." />; }
