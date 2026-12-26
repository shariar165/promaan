import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Presentation" };
export default function Page() { return <PublicPage title="Presentation" intro="Ten slides." />; }
