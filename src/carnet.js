// Les tirs gardes sur l'appareil (IndexedDB)
const base = () => new Promise((ok, non) => { const r = indexedDB.open('replay', 1); r.onupgradeneeded = () => r.result.createObjectStore('tirs', { keyPath: 'date' }); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
const faire = async (mode, f) => { const b = await base(); return new Promise((ok, non) => { const r = f(b.transaction('tirs', mode).objectStore('tirs')); r.onsuccess = () => { ok(r.result); b.close(); }; r.onerror = () => non(r.error); }); };
export const carnet = { garder: (x) => faire('readwrite', (s) => s.put(x)), effacer: (d) => faire('readwrite', (s) => s.delete(d)), tous: async () => (await faire('readonly', (s) => s.getAll())).sort((a, b) => b.date - a.date) };
