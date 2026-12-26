import type { Metadata } from "next";
import { Review } from "@/components/app/review";
export const metadata: Metadata = { title: "Review" };
export default function Page() { return <Review />; }
