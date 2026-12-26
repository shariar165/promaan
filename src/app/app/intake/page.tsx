import type { Metadata } from "next";
import { Intake } from "@/components/app/intake";
export const metadata: Metadata = { title: "Intake" };
export default function Page() { return <Intake />; }
