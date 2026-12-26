import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Self-audit" };
export default function Page() { return <PublicPage title="Self-audit" intro="The contest is the RFP, and this app is the answer." />; }
