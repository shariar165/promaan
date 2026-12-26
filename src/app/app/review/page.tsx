import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Review" };
export default function Page() { return <PageHead title="Review" intro="Read the bid as an evaluator would, and clear every blocker." />; }
