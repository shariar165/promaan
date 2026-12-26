import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Memory" };
export default function Page() { return <PageHead title="Memory" intro="What Promaan remembers, and your controls over it." />; }
