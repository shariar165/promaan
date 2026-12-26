import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Bid decision" };
export default function Page() { return <PageHead title="Bid decision" intro="Check the gates, weigh the score, and record who decided and why." />; }
