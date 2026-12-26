"use client";
import { Button, LinkButton } from "./ui";
export function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-lg px-4 py-20">
      <h1 className="text-2xl">This page could not load</h1>
      <p className="mt-2 text-mute">Your work is still saved in this browser. Try the page again. If it fails twice, reset the demo from the menu.</p>
      <p className="mt-2 font-mono text-xs text-mute">{error.digest ?? error.message.slice(0, 160)}</p>
      <div className="mt-5 flex gap-3"><Button variant="primary" onClick={reset}>Try again</Button><LinkButton href="/app">Back to the pipeline</LinkButton></div>
    </div>
  );
}
