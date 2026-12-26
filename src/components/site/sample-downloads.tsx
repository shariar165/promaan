"use client";
/** Saves the sample documents as text files, so anyone can feed them to Intake again. */
import { Download } from "lucide-react";
import { Button } from "@/components/ui";
import { download } from "@/lib/download";

export type SampleFile = { key: string; name: string; pages: number; words: number; text: string };
export function SampleDownloads({ files }: { files: SampleFile[] }) {
  return (
    <ul className="divide-y rounded-md border bg-card">
      {files.map((f) => (
        <li key={f.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="min-w-0"><p className="break-words text-sm font-medium">{f.name}</p><p className="text-xs tabular-nums text-mute">{f.pages} {f.pages === 1 ? "page" : "pages"}, {f.words.toLocaleString("en-US")} words</p></div>
          <Button onClick={() => download(`promaan-sample-${f.key}.txt`, f.text)}><Download aria-hidden className="size-4" />Download .txt</Button>
        </li>
      ))}
    </ul>
  );
}
