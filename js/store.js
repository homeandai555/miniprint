import { NO_CAL } from './geometry.js';
// الصور في IndexedDB، والإعدادات في localStorage. لا شيء يغادر الجهاز.
const open = new Promise((ok, no) => {
  const r = indexedDB.open('miniprint', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('photos'); r.result.createObjectStore('meta'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
open.catch(() => {});
async function tx(store, mode, fn) {
  const t = (await open).transaction(store, mode), req = fn(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(req?.result); t.onerror = t.onabort = () => no(t.error); });
}
// نخزن ArrayBuffer لا Blob: أكثر ثباتاً في Safari.
export const putPhoto = (id, buf) => tx('photos', 'readwrite', (s) => s.put(buf, id));
export const getPhoto = (id) => tx('photos', 'readonly', (s) => s.get(id));
export const dropPhotos = (ids) => tx('photos', 'readwrite', (s) => { ids.forEach((i) => s.delete(i)); });
export const photoIds = () => tx('photos', 'readonly', (s) => s.getAllKeys());
export const saveItems = (items) => tx('meta', 'readwrite', (s) => s.put(items, 'items'));
export const loadItems = async () => (await tx('meta', 'readonly', (s) => s.get('items'))) || [];

const KEY = 'miniprint.settings';
export const PATHS = [{ id: 'photos', name: 'تطبيق الصور' }, { id: 'canon', name: 'تطبيق Canon' }, { id: 'card', name: 'بطاقة ذاكرة' }];
const blank = { path: 'photos', marks: true, odd: 'repeat', font: 'ruqaa', format: 'mini', fit: 'fill', collage: {}, cals: {} };
let settings = blank;
try { settings = { ...blank, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* أول استخدام */ }
export const get = (k) => settings[k];
export function set(k, v) {
  settings = { ...settings, [k]: v };
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* التخزين ممتلئ أو ممنوع */ }
}
export const cal = () => settings.cals[settings.path] || null;
export const calOrNone = () => cal() || NO_CAL;
export const setCal = (c) => set('cals', { ...settings.cals, [settings.path]: c });
