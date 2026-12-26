import type { Metadata } from "next";
import { Matrix } from "@/components/app/matrix";
export const metadata: Metadata = { title: "Matrix" };
export default function Page() { return <Matrix />; }
