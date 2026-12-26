import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Security" };
export default function Page() { return <PublicPage title="Security" intro="Roles, controls and tests." />; }
