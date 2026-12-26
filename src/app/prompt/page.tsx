import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { PublicPage } from "@/components/public-page";
import { Stat } from "@/components/ui";
import { CopyPrompt } from "@/components/deck/copy-prompt";

export const metadata: Metadata = { title: "Prompt" };
export const dynamic = "force-static";
/** Reads PROMAAN_PROMPT.md at build time and shows it word for word. */
export default function Page() {
  const text = readFileSync(join(process.cwd(), "PROMAAN_PROMPT.md"), "utf8").replace(/\r\n/g, "\n").trimEnd();
  const words = text.split(/\s+/).length;
  return (
    <PublicPage title="Prompt" intro="The one master prompt that built this app, word for word. The page reads PROMAAN_PROMPT.md from the repository when the app is built.">
      <div className="mb-6 grid max-w-xl grid-cols-2 gap-4"><Stat label="Words" value={words.toLocaleString("en")} note="Contest minimum: 150" /><Stat label="Characters" value={text.length.toLocaleString("en")} note="Contest maximum: 20,000" /></div>
      <CopyPrompt text={text} />
      <pre tabIndex={0} aria-label="Master prompt" className="mt-4 whitespace-pre-wrap break-words rounded-md border bg-card p-4 font-mono text-[13px] leading-relaxed sm:p-6">{text}</pre>
    </PublicPage>
  );
}
