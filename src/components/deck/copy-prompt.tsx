"use client";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { download } from "@/lib/download";
import { Button } from "@/components/ui";
export function CopyPrompt({ text }: { text: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => { navigator.clipboard.writeText(text).then(() => toast.success("Prompt copied"), () => toast.error("The browser blocked copying. Use Download instead.")); }}><Copy aria-hidden className="size-4" />Copy prompt</Button>
      <Button onClick={() => download("PROMAAN_PROMPT.md", text, "text/markdown;charset=utf-8")}>Download</Button>
    </div>
  );
}
