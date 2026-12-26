import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Copilot" };
export default function Page() { return <PageHead title="Copilot" intro="Ask about any bid, in English or Bangla." />; }
