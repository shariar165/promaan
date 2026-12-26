import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Plan" };
export default function Page() { return <PageHead title="Plan" intro="A schedule built backwards from the deadline." />; }
