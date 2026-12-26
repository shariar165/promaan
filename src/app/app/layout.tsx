import { AppShell } from "@/components/app-shell";
import { AutomationRunner } from "@/components/automation-runner";
export default function Layout({ children }: { children: React.ReactNode }) { return <AppShell><AutomationRunner />{children}</AppShell>; }
