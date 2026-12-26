import type { Metadata } from "next";
import { AuditLog } from "@/components/audit/audit-log";
import { PublicPage } from "@/components/public-page";
export const metadata: Metadata = { title: "Audit" };
export default function Page() {
  return <PublicPage wide title="Audit" intro="Every upload, edit, AI run, decision, approval, export and role switch is an event. The server adds the time, a hash that includes the row before it, and a signature. The first 100 events are synthetic; yours follow them."><AuditLog /></PublicPage>;
}
