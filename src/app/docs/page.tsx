import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Docs" };
export default function Page() { return <PublicPage title="Docs" intro="Guides, API and test results." />; }
