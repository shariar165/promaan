import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Library" };
export default function Page() { return <PageHead title="Library" intro="The only source Promaan may cite." />; }
