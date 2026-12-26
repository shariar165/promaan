import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Architecture" };
export default function Page() { return <PublicPage title="Architecture" intro="How Promaan is built." />; }
