import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Audit" };
export default function Page() { return <PublicPage title="Audit" intro="Every event, hashed and signed." />; }
