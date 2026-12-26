import type { Metadata } from "next";
import { Copilot } from "@/components/app/copilot";
export const metadata: Metadata = { title: "Copilot", description: "Ask about any bid, in English or Bangla, and see the sources of each answer." };
export default function Page() { return <Copilot />; }
