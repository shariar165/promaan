import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Intake" };
export default function Page() { return <PageHead title="Intake" intro="Add a document and see what it asks for, with the page of every line." />; }
