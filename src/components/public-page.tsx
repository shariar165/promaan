import { LinkButton } from "./ui";
import { Logo } from "./logo";
import { LangButton, ThemeButton } from "./top-controls";
/** Frame for every public page outside the app: header, one h1, a short intro, content. `lang` shows the language switch. */
export function PublicHeader({ lang = false }: { lang?: boolean }) {
  return (
    <header className="no-print sticky top-0 z-30 border-b bg-paper"><div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-1.5 sm:px-6"><Logo /><div className="flex items-center gap-1">{lang && <LangButton />}<ThemeButton /><LinkButton href="/app" variant="primary" className="ml-1">Open the app</LinkButton></div></div></header>
  );
}
export function PublicPage({ title, intro, children, lang, wide }: { title: string; intro: React.ReactNode; children?: React.ReactNode; lang?: boolean; wide?: boolean }) {
  return <><PublicHeader lang={lang} /><main id="main" className={`mx-auto px-4 pb-16 pt-8 sm:px-6 sm:pt-12 ${wide ? "max-w-7xl" : "max-w-5xl"}`}><h1 className="text-3xl sm:text-4xl">{title}</h1><div className="mt-3 max-w-2xl text-mute">{intro}</div><div className="mt-8">{children}</div></main></>;
}
/** A titled block with an anchor. */
export function Block({ id, title, note, children }: { id: string; title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return <section id={id} className="mt-12 first:mt-0"><h2 className="text-2xl">{title}</h2>{note && <p className="mt-1 max-w-2xl text-sm text-mute">{note}</p>}<div className="mt-4">{children}</div></section>;
}
