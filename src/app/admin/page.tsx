import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Admin" };
export default function Page() { return <PageHead title="Admin" intro="Members, agents, providers and automations of this workspace." />; }
