/** Page text of uploaded files stays in the browser, in IndexedDB. It is never part of localStorage. */
import type { Page } from "./schema";
const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("promaan", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("pages", { keyPath: "id" });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  if (typeof indexedDB === "undefined") return undefined;
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction("pages", mode);
    const req = fn(tx.objectStore("pages"));
    tx.oncomplete = () => { ok(req ? req.result : undefined); db.close(); };
    tx.onerror = () => { no(tx.error); db.close(); };
  });
}
export const putPages = (pages: Page[]) => run("readwrite", (s) => { pages.forEach((p) => s.put(p)); });
export const allPages = async () => (await run<Page[]>("readonly", (s) => s.getAll() as IDBRequest<Page[]>)) ?? [];
export const clearPages = () => run("readwrite", (s) => { s.clear(); });
