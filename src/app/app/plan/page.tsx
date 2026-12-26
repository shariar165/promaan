import type { Metadata } from "next";
import { Plan } from "@/components/app/plan";
export const metadata: Metadata = { title: "Plan" };
export default function Page() { return <Plan />; }
