import type { Metadata } from "next";
import { DemoUser } from "@/components/site/demo-user";
export const metadata: Metadata = { title: "Demo user" };
export default function Page() { return <DemoUser />; }
