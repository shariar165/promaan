import type { Metadata } from "next";
import { Studio } from "@/components/app/studio";
export const metadata: Metadata = { title: "Studio" };
export default function Page() { return <Studio />; }
