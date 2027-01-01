// Wörter aus „Daruma Lesen“. Beide Apps liegen unter derselben Adresse und teilen sich diese kleine Ablage im Browser.
// „woerter“: was dort zum Übertragen ausgewählt wurde. „kennt“: was es hier schon gibt, damit dort nichts doppelt angelegt wird.
const text = (x, n) => String(x ?? '').trim().slice(0, n);
const oeffnen = () => new Promise((ja, nein) => {
  const r = indexedDB.open('daruma-postfach', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('woerter'); r.result.createObjectStore('kennt'); };
  r.onsuccess = () => ja(r.result); r.onerror = () => nein(r.error);
});
async function tun(ort, art, f) {
  const d = await oeffnen();
  try { return await new Promise((ja, nein) => { const t = d.transaction(ort, art), r = f(t.objectStore(ort)); t.oncomplete = () => ja(r?.result); t.onerror = t.onabort = () => nein(t.error); }); } finally { d.close(); }
}
/** Wartende Wörter: [{id, jp, k, de}], das älteste zuerst. */
export const lesen = async () => ((await tun('woerter', 'readonly', (s) => s.getAll())) ?? []).filter((w) => w?.id && w.jp && w.k && w.de).sort((a, b) => (a.t || 0) - (b.t || 0))
  .map((w) => ({ id: w.id, jp: text(w.jp, 48), k: text(w.k, 100), de: text(w.de, 120) }));
export const leeren = (ids) => tun('woerter', 'readwrite', (s) => { for (const i of ids) s.delete(i); });
export const kenntSchreiben = (woerter) => tun('kennt', 'readwrite', (s) => s.put(woerter.map(({ jp, k, de }) => ({ jp, k, de })), 'liste'));
