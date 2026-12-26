import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Prompt" };
export default function Page() { return <PublicPage title="Prompt" intro="The master prompt that built this app." />; }
