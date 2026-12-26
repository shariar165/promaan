import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Studio" };
export default function Page() { return <PageHead title="Studio" intro="Requirement, draft and evidence side by side." />; }
