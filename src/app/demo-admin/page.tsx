import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Demo admin" };
export default function Page() { return <PublicPage title="Demo admin" intro="Open the admin console as Imran Chowdhury." />; }
