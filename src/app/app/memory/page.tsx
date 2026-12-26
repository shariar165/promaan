import type { Metadata } from "next";
import { Memory } from "@/components/app/memory";
export const metadata: Metadata = { title: "Memory" };
export default function Page() { return <Memory />; }
