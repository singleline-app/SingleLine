// אחסון מקומי במכשיר. kv: נתונים והגדרות, files: קובצי PDF לפי טביעת אצבע (sha-256), items: עריכות, סימונים ורשימות
const open = new Promise((res, rej) => {
  const r = indexedDB.open('singleline', 1);
  r.onupgradeneeded = () => { for (const s of ['kv', 'files', 'items']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); }; r.onerror = () => rej(r.error);
});
async function run(store, mode, fn) {
  const d = await open;
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error);
  });
}
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const all = s => run(s, 'readonly', o => o.getAll());
export const put = (s, k, v) => run(s, 'readwrite', o => o.put(v, k));
export const putMany = (s, L) => run(s, 'readwrite', o => { for (const [k, v] of L) o.put(v, k); });
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
export const keys = s => run(s, 'readonly', o => o.getAllKeys());
export const clear = s => run(s, 'readwrite', o => o.clear());
