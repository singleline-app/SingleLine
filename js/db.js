// אחסון מקומי במכשיר. kv: נתונים והגדרות, files: קובצי PDF לפי טביעת אצבע (sha-256)
const open = new Promise((res, rej) => {
  const r = indexedDB.open('panels-v2', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('files'); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function run(store, mode, fn) {
  const d = await open;
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error);
  });
}
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const put = (s, k, v) => run(s, 'readwrite', o => o.put(v, k));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
export const keys = s => run(s, 'readonly', o => o.getAllKeys());
export const clear = s => run(s, 'readwrite', o => o.clear());
