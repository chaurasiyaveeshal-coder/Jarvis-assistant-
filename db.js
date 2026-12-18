// IndexedDB layer. One object store per collection; every change is written immediately.
const NAME = 'jarvis-life-os', VERSION = 1;
export const STORES = ['goals', 'tasks', 'habits', 'events', 'notes', 'xp', 'achievements', 'rewards', 'meta'];
let db;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      for (const s of [...STORES, 'private'])
        if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' });
    };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); };
    r.onerror = () => no(r.error);
  });
}
export const all = s => req(db.transaction(s).objectStore(s).getAll());
export const get = (s, id) => req(db.transaction(s).objectStore(s).get(id));
function write(stores, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(stores, 'readwrite', { durability: 'strict' });
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error || new Error('Write aborted'));
    try { fn(t); } catch (e) { t.abort(); no(e); }
  });
}
export const put = (s, v) => write([s], t => t.objectStore(s).put(v));
export const del = (s, id) => write([s], t => t.objectStore(s).delete(id));
// Atomic: either the whole import/restore lands, or none of it does.
export const bulk = (data, replace) => write(STORES, t => {
  for (const s of STORES) {
    const os = t.objectStore(s);
    if (replace) os.clear();
    for (const v of data[s] || []) os.put(v);
  }
});
