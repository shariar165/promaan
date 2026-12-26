import type { Metadata } from "next";
import { PageHead } from "@/components/app-shell";
export const metadata: Metadata = { title: "Submit" };
export default function Page() { return <PageHead title="Submit" intro="Final checks, sign-off and export. A person always submits." />; }
