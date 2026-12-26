"use client";
/** Draws a Mermaid diagram in the browser. The source always stays in the page, so readers without JavaScript have it too. */
import { useEffect, useId, useState } from "react";
import { useStore } from "@/lib/store";

export function Mermaid({ title, note, source }: { title: string; note?: string; source: string }) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const theme = useStore((s) => s.theme);
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, theme: theme === "dark" ? "dark" : "neutral", fontFamily: '"Inter Variable", system-ui, sans-serif', flowchart: { useMaxWidth: false }, er: { useMaxWidth: false } });
        const out = await mermaid.render(`${id}${theme}`, source);
        if (live) { setSvg(out.svg); setFailed(false); }
      } catch { if (live) setFailed(true); }
    })();
    return () => { live = false; };
  }, [id, source, theme]);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2"><h3 className="text-lg">{title}</h3>{note && <p className="max-w-2xl text-sm text-mute">{note}</p>}</figcaption>
      {!failed && (
        <div role="img" aria-label={`Diagram: ${title}`} tabIndex={0} className="min-h-40 overflow-x-auto rounded-md border bg-card p-4">
          {svg ? <div className="w-max [&_svg]:h-auto" dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="text-sm text-mute">Drawing the diagram. Its source is below.</p>}
        </div>
      )}
      <details open={failed} className="mt-1 text-sm">
        <summary className="inline-flex min-h-11 items-center text-stamp underline-offset-4 hover:underline">{failed ? "The diagram could not be drawn. This is its source" : "Diagram source"}</summary>
        <pre className="overflow-x-auto rounded-md border bg-sunk p-3 text-xs leading-relaxed"><code>{source}</code></pre>
      </details>
    </figure>
  );
}
