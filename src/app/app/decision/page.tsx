import type { Metadata } from "next";
import { Decision } from "@/components/app/decision";
export const metadata: Metadata = { title: "Bid decision" };
export default function Page() { return <Decision />; }
