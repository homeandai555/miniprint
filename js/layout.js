// تخطيط الورقة لكل مقاس. حساب فقط، دون رسم. كل المقاسات بالمليمتر.
import { SHEET, place } from './geometry.js';

export const FORMATS = [{ id: 'mini', name: 'ميني' }, { id: 'full', name: 'كاملة' }, { id: 'collage', name: 'كولاج' }];

// كل خلية [x, y, w, h] كنسبة من الورقة العرضية. الورقة الطولية تبدّل المحورين.
const t3 = 1 / 3, t6 = 2 / 3;
const grid = (c, r) => Array.from({ length: c * r }, (_, i) => [(i % c) / c, Math.floor(i / c) / r, 1 / c, 1 / r]);
export const TEMPLATES = [
  { id: '2a', n: 2, name: 'صورتان متساويتان', cells: grid(2, 1) },
  { id: '2b', n: 2, name: 'كبيرة وصغيرة', cells: [[0, 0, .64, 1], [.64, 0, .36, 1]] },
  { id: '3a', n: 3, name: 'كبيرة واثنتان', cells: [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]] },
  { id: '3b', n: 3, name: 'ثلاثة أعمدة', cells: grid(3, 1) },
  { id: '3c', n: 3, name: 'عريضة واثنتان', cells: [[0, 0, 1, .58], [0, .58, .5, .42], [.5, .58, .5, .42]] },
  { id: '4a', n: 4, name: 'شبكة من أربع', cells: grid(2, 2) },
  { id: '4b', n: 4, name: 'كبيرة وثلاث', cells: [[0, 0, .68, 1], [.68, 0, .32, t3], [.68, t3, .32, t3], [.68, t6, .32, t3]] },
  { id: '5a', n: 5, name: 'كبيرة وأربع', cells: [[0, 0, .5, 1], [.5, 0, .25, .5], [.75, 0, .25, .5], [.5, .5, .25, .5], [.75, .5, .25, .5]] },
  { id: '5b', n: 5, name: 'اثنتان وثلاث', cells: [[0, 0, .5, .56], [.5, 0, .5, .56], [0, .56, t3, .44], [t3, .56, t3, .44], [t6, .56, t3, .44]] },
  { id: '6a', n: 6, name: 'شبكة من ست', cells: grid(3, 2) },
  { id: '6b', n: 6, name: 'كبيرة وخمس', cells: [[0, 0, t6, t6], [t6, 0, t3, t3], [t6, t3, t3, t3], [0, t6, t3, t3], [t3, t6, t3, t3], [t6, t6, t3, t3]] },
  { id: '9a', n: 9, name: 'شبكة من تسع', cells: grid(3, 3) },
  { id: 'strip', n: 4, name: 'شريطان للقص', strip: true },
];
export const COLLAGE = { tpl: null, land: true, gap: 3, round: 0, bg: 'white', cap: '', cal: '', date: '', font: 'ruqaa', copies: 1 };

/** القالب المختار، أو الأنسب لعدد الصور. */
export function templateFor(id, count) {
  const t = TEMPLATES.find((k) => k.id === id);
  if (t && (t.strip || t.n <= count)) return t;
  return count === 1 ? TEMPLATES.at(-1) : TEMPLATES.find((k) => k.n === count) || TEMPLATES.find((k) => k.id === '4a');
}
/** لأي عدد متبقٍ في الورقة الأخيرة، حتى لا تظهر خلايا فارغة. */
function cellsFor(tpl, n) {
  if (n === tpl.n) return tpl.cells;
  const same = TEMPLATES.find((t) => t.n === n && !t.strip);
  if (same) return same.cells;
  const rows = n < 4 ? 1 : n < 9 ? 2 : 3, out = [];
  for (let r = 0, left = n; r < rows; r++) {
    const c = Math.floor(left / (rows - r)); left -= c;
    for (let i = 0; i < c; i++) out.push([i / c, r / rows, 1 / c, 1 / rows]);
  }
  return out;
}

export const MAX_COPIES = 10;
export const copiesOf = (items) => items.map((i) => i.n || 1);
/**
 * أرقام الصور في كل ورقة. null = مكان فارغ.
 * copies: عدد نسخ كل صورة (أو عدد الصور). في الكولاج تتكرر الأوراق نفسها بدل الصور.
 */
export function pagesOf(doc, copies, odd = 'repeat') {
  const list = typeof copies === 'number' ? Array(copies).fill(1) : copies, count = list.length, collage = doc.format === 'collage';
  const seq = list.flatMap((n, i) => Array(collage ? 1 : n).fill(i)), out = [];
  const step = { mini: 2, full: 1, collage: templateFor(doc.collage.tpl, count).n }[doc.format];
  for (let i = 0; i < seq.length; i += step) {
    const p = seq.slice(i, i + step);
    if (doc.format === 'mini' && p.length < 2) p.push(odd === 'repeat' ? p[0] : null);
    out.push(p);
  }
  return collage ? Array.from({ length: doc.collage.copies || 1 }, () => out).flat() : out;
}

const paper = (land) => (land ? { w: SHEET.w, h: SHEET.h } : { w: SHEET.h, h: SHEET.w });
export const fullOf = (item) => ({ z: 1, x: 0, y: 0, land: item.land, frame: 'none', cal: '', ...item.full });
const hasText = (t) => !!(t.cap.trim() || t.cal);
const text = (t, r, scale, extra) => ({ cap: t.cap, cal: t.cal, date: t.date, font: t.font, cx: r.x + r.w / 2, mid: r.y + r.h / 2, max: r.w - 6, scale, ...extra });

/**
 * يصف ورقة «صورة كاملة» أو «كولاج»:
 * { w, h, land, bg, photos: [{ i, rect, round, fit }], texts, cuts }
 */
export function pageLayout(doc, items, page) {
  return doc.format === 'full' ? fullLayout(doc, items, page[0]) : collageLayout(doc, items.length, page);
}
function fullLayout(doc, items, i) {
  // التاريخ في الصورة الكاملة اختياري، فلا يُكتب فوق الصورة إلا إن طلبه المستخدم
  const f = fullOf(items[i]), it = { ...items[i], cal: f.cal }, { w, h } = paper(f.land), base = { w, h, land: f.land, cuts: [] };
  const fit = doc.fit === 'all' ? 'all' : 'fill';
  if (f.frame === 'none') {
    const texts = hasText(it) ? [text(it, { x: 0, y: h - 21, w, h: 15 }, 1.35, { over: fit === 'fill' })] : [];
    return { ...base, bg: 'white', photos: [{ i, rect: { x: 0, y: 0, w, h: fit === 'all' && texts.length ? h - 21 : h }, round: 0, fit }], texts };
  }
  const m = 6, foot = hasText(it) ? 18 : m;
  return { ...base, bg: f.frame, photos: [{ i, rect: { x: m, y: m, w: w - 2 * m, h: h - m - foot }, round: 0, fit }], texts: foot > m ? [text(it, { x: 0, y: h - foot, w, h: foot - 1.5 }, 1.3)] : [] };
}
function collageLayout(doc, count, page) {
  const c = doc.collage, tpl = templateFor(c.tpl, count), words = hasText(c);
  if (tpl.strip) {
    const { w, h } = paper(false), half = w / 2, m = 5, gap = Math.max(1.5, c.gap), foot = words ? 17 : m;
    const cw = half - 2 * m, ch = (h - m - foot - 3 * gap) / 4, photos = [], texts = [];
    for (const x of [0, half]) {
      for (let r = 0; r < 4; r++) photos.push({ i: page[r % page.length], rect: { x: x + m, y: m + r * (ch + gap), w: cw, h: ch }, round: c.round, fit: 'fill' });
      if (words) texts.push(text(c, { x, y: h - foot, w: half, h: foot - 2 }, .85));
    }
    return { w, h, land: false, bg: c.bg, photos, texts, cuts: [[half, 0, half, m - .5], [half, h - m + .5, half, h]] };
  }
  const { w, h } = paper(c.land), g = c.gap, m = g ? g + 2 : 0, foot = words ? 16 : m;
  const W = w - 2 * m + g, H = h - m - foot + g;
  const photos = cellsFor(tpl, page.length).map(([a, b, cw, ch], k) => {
    const [x, y, fw, fh] = c.land ? [a, b, cw, ch] : [b, a, ch, cw];
    return { i: page[k], rect: { x: m + x * W, y: m + y * H, w: fw * W - g, h: fh * H - g }, round: c.round, fit: 'fill' };
  });
  return { w, h, land: c.land, bg: c.bg, photos, texts: words ? [text(c, { x: 0, y: h - foot, w, h: foot - 2 }, 1.1)] : [], cuts: [] };
}

// موضع الصورة داخل إطارها: بالملم في الميني، وكنسبة من الإطار في غيره كي يبقى صالحاً عند تغيير القالب.
const KEY = { full: 'full', collage: 'col' };
export function cropOf(item, format, win) {
  if (format === 'mini') return { z: item.z, x: item.x, y: item.y };
  const c = { z: 1, x: 0, y: 0, ...item[KEY[format]] };
  return { z: c.z, x: c.x * win.w, y: c.y * win.h };
}
export function cropPatch(item, format, win, image, z, x, y) {
  const p = place(image.width, image.height, win, z, x, y);
  return format === 'mini' ? { z, x: p.x, y: p.y } : { [KEY[format]]: { ...item[KEY[format]], z, x: p.x / win.w, y: p.y / win.h } };
}
