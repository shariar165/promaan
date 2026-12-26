import type { Metadata } from "next";
import { Landing } from "@/components/site/landing";
export const metadata: Metadata = { title: { absolute: "Promaan: no proof, no claim" } };
export default function Page() { return <Landing />; }
