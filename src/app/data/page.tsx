import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Data" };
export default function Page() { return <PublicPage title="Data" intro="Every table, field and privacy class." />; }
