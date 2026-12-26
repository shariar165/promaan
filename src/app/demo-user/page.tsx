import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Demo user" };
export default function Page() { return <PublicPage title="Demo user" intro="Pick a person and follow a bid in six steps." />; }
