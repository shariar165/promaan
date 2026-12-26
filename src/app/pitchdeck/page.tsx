import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Pitch deck" };
export default function Page() { return <PublicPage title="Pitch deck" intro="Twelve printable slides." />; }
