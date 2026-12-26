import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import * as g from '../js/geometry.js';
import { withDpi } from '../js/png.js';
import { photoDate } from '../js/exif.js';
import * as L from '../js/layout.js';
import { applyLook, LOOKS } from '../js/looks.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('الورقة 1748 × 1181 والبطاقتان داخلها دون تداخل', () => {
  assert.deepEqual(g.PX, { w: 1748, h: 1181 });
  const [a, b] = g.SLOTS;
  assert.ok(a.x > 0 && a.x + 54 < b.x && b.x + 54 < 148 && a.y === 7);
});
// طابعة افتراضية: تقص الحواف ثم تمدد الباقي على الورقة كاملة
const print = (l, r, t, b) => (px, py) => [((px / g.PPM - l) * 148) / (148 - l - r), ((py / g.PPM - t) * 100) / (100 - t - b)];
const read = (c) => Math.ceil(c / g.STEP - 1e-9) * g.STEP; // ما سيقرؤه المستخدم من الأعمدة
test('التعويض يعيد المقاس الحقيقي لأي قص', () => {
  let worst = 0;
  for (let l = 0; l <= 6; l += .7) for (let r = 0; r <= 6; r += .9) for (let t = 0; t <= 5; t += .8) {
    const b = 5 - t, p = print(l, r, t, b), m = g.paperToFile({ l: read(l), r: read(r), t: read(t), b: read(b), fine: 1 });
    const at = (x, y) => p(m.a * x + m.e, m.d * y + m.f);
    for (const s of g.SLOTS) {
      const [x0, y0] = at(s.x, s.y), [x1, y1] = at(s.x + 54, s.y + 86);
      worst = Math.max(worst, Math.abs(x1 - x0 - 54), Math.abs(y1 - y0 - 86), Math.abs(x0 - s.x), Math.abs(y0 - s.y));
    }
  }
  assert.ok(worst < .55, 'أسوأ خطأ ' + worst);
});
test('التصحيح الدقيق يلغي الفرق المقيس ويبقي المركز', () => {
  const f = g.refine(1, 1.2), m = g.paperToFile({ ...g.NO_CAL, fine: f });
  near((m.a / g.PPM) * (g.BANK.w + 1.2), g.BANK.w);
  near((m.a * 74 + m.e) / g.PPM, 74);
});
test('الصورة تغطي النافذة دائماً', () => {
  for (const land of [true, false]) for (const [w, h] of [[3000, 4000], [4000, 3000], [5000, 900]]) {
    const win = g.windowSize(land), p = g.place(w, h, win, 1.3, 999, -999);
    assert.ok((p.w - win.w) / 2 - Math.abs(p.x) > -1e-9 && (p.h - win.h) / 2 - Math.abs(p.y) > -1e-9);
  }
});
test('PNG يحمل 300 DPI مرة واحدة', () => {
  const ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4); d.copy(b, 8); return b; };
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', Buffer.alloc(13)), ch('pHYs', Buffer.alloc(9)), ch('IDAT', deflateSync(Buffer.alloc(5))), ch('IEND', Buffer.alloc(0))]);
  const out = Buffer.from(withDpi(new Uint8Array(png)));
  assert.equal(out.toString('latin1').split('pHYs').length, 2);
  assert.equal(out.readUInt32BE(41), 11811);
  assert.equal(out.length, png.length);
});
test('تاريخ EXIF', () => {
  const b = Buffer.alloc(90); b.writeUInt16BE(0xffd8, 0); b.writeUInt16BE(0xffe1, 2); b.writeUInt16BE(80, 4); b.write('Exif\0\0', 6);
  const t = 12; b.write('II', t); b.writeUInt16LE(42, t + 2); b.writeUInt32LE(8, t + 4);
  b.writeUInt16LE(1, t + 8); b.writeUInt16LE(0x8769, t + 10); b.writeUInt32LE(26, t + 18);
  b.writeUInt16LE(1, t + 26); b.writeUInt16LE(0x9003, t + 28); b.writeUInt32LE(44, t + 36); b.write('2024:07:03 10:00:00', t + 44);
  assert.equal(photoDate(b.buffer.slice(b.byteOffset, b.byteOffset + 90)), '2024-07-03');
  assert.equal(photoDate(new ArrayBuffer(4)), null);
});
test('الطوابع: شدة صفر لا تغيّر، والرمادي بلا لون تقريباً', () => {
  const im = () => ({ width: 2, height: 1, data: new Uint8ClampedArray([200, 40, 90, 255, 10, 220, 30, 255]) });
  for (const l of LOOKS) assert.deepEqual(applyLook(im(), l.id, 0).data, im().data);
  const d = applyLook(im(), 'mono', 1).data;
  assert.ok(Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2]) < 8);
});
test('ملف العمل دون إنترنت سليم، وكل ملفاته موجودة', async () => {
  const { readFileSync, existsSync, readdirSync } = await import('node:fs');
  const root = new URL('../', import.meta.url), src = readFileSync(new URL('sw.js', root), 'utf8');
  const list = new Function('self', src + '\nreturn [...FILES, ...FONTS];')({ addEventListener() {} });
  for (const f of list) assert.ok(existsSync(new URL(f, root)), f);
  for (const d of ['js', 'fonts']) for (const f of readdirSync(new URL(d, root))) if (!f.endsWith('.txt')) assert.ok(list.includes(`${d}/${f}`), f);
});
const it = (o) => ({ cap: '', cal: '', date: '2026-01-01', land: true, z: 1, x: 0, y: 0, ...o });
const doc = (format, c = {}, fit = 'fill') => ({ format, fit, collage: { ...L.COLLAGE, ...c } });
test('كل قوالب الكولاج داخل الورقة دون تداخل، بكل عدد واتجاه ومسافة', () => {
  for (const t of [...L.TEMPLATES, { id: null }]) for (let n = 1; n <= 20; n++) for (const land of [true, false]) for (const gap of [0, 3, 8]) for (const cap of ['', 'يوم']) {
    const d = doc('collage', { tpl: t.id, land, gap, cap }), items = Array.from({ length: n }, () => it()), pages = L.pagesOf(d, n);
    assert.deepEqual([...new Set(pages.flat())], items.map((_, i) => i));
    for (const p of pages) {
      const l = L.pageLayout(d, items, p), P = l.photos.map((q) => q.rect);
      assert.ok(p.every((i) => l.photos.some((q) => q.i === i)));
      P.forEach((a, i) => {
        assert.ok(a.w > 8 && a.h > 8 && a.x > -1e-6 && a.y > -1e-6 && a.x + a.w < l.w + 1e-6 && a.y + a.h < l.h + 1e-6, `${t.id} ${n}`);
        P.slice(i + 1).forEach((b) => assert.ok(a.x + a.w < b.x + 1e-6 || b.x + b.w < a.x + 1e-6 || a.y + a.h < b.y + 1e-6 || b.y + b.h < a.y + 1e-6, `تداخل ${t.id} ${n}`));
      });
      for (const x of l.texts) assert.ok(P.every((a) => a.y + a.h <= x.mid - 5), 'النص فوق الصور');
    }
  }
});
test('الصورة الكاملة تملأ الورقة، والميني يبقى صورتين', () => {
  const a = L.pageLayout(doc('full'), [it()], [0]).photos[0].rect, b = L.pageLayout(doc('full'), [it({ land: false })], [0]).photos[0].rect;
  assert.deepEqual([a.w, a.h, b.w, b.h], [148, 100, 100, 148]);
  assert.deepEqual(L.pagesOf(doc('mini'), 3), [[0, 1], [2, 2]]);
  assert.deepEqual(L.pagesOf(doc('mini'), 3, 'blank'), [[0, 1], [2, null]]);
  assert.equal(L.pagesOf(doc('full'), 3).length, 3);
});
test('النسخ تتوزع على الأوراق، وفي الكولاج تتكرر الورقة كلها', () => {
  assert.deepEqual(L.pagesOf(doc('mini'), [2, 1, 3]), [[0, 0], [1, 2], [2, 2]]);
  assert.deepEqual(L.pagesOf(doc('mini'), [1, 2], 'blank'), [[0, 1], [1, null]]);
  assert.deepEqual(L.pagesOf(doc('mini'), [1, 2]), [[0, 1], [1, 1]]);
  assert.deepEqual(L.pagesOf(doc('full'), [2, 1]), [[0], [0], [1]]);
  assert.deepEqual(L.pagesOf(doc('collage', { copies: 2 }), [3, 1, 1]), [[0, 1, 2], [0, 1, 2]]);
  assert.deepEqual(L.copiesOf([it(), it({ n: 4 })]), [1, 4]);
});
test('قص كل مقاس مستقل عن الآخر', () => {
  const p = it({ z: 1.5, x: 2 }), img = { width: 4000, height: 3000 };
  Object.assign(p, L.cropPatch(p, 'full', { w: 148, h: 100 }, img, 2, 10, 5));
  assert.equal(p.x, 2); near(L.cropOf(p, 'full', { w: 148, h: 100 }).x, 10); assert.equal(L.cropOf(p, 'collage', { w: 9, h: 9 }).z, 1);
});
