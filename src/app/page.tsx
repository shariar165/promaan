import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: { absolute: "Promaan: no proof, no claim" } };
export default function Page() { return <PublicPage title="No proof, no claim" intro="Promaan answers RFPs, grants and tenders from your own evidence." />; }
