import { SHEET, PPM, PX, CARD, BANK, SLOTS, STEP, MAX_CROP, NO_CAL, paperToFile, place, windowSize } from './geometry.js';
import { cropOf } from './layout.js';
import { applyLook } from './looks.js';

const INK = '#1f1c22';
export const FRAMES = [
  { id: 'white', name: 'أبيض', bg: '#ffffff', ink: INK },
  { id: 'black', name: 'أسود', bg: '#2a2830', ink: '#f6efe6' },
  { id: 'pink', name: 'وردي', bg: '#f6c9c6', ink: INK },
  { id: 'sky', name: 'سماوي', bg: '#bcdde6', ink: INK },
  { id: 'sun', name: 'أصفر', bg: '#f5d36b', ink: INK },
  { id: 'dots', name: 'منقّط', bg: '#ffffff', ink: INK, dots: '#e2574c' },
];
const UI = '"IBM Plex Sans Arabic", -apple-system, system-ui, sans-serif';
// خطوط العبارة. size بالملم، وهو مضبوط لتبدو الخطوط متقاربة الحجم.
export const FONTS = [
  { id: 'ruqaa', name: 'رقعة', css: '"Aref Ruqaa", "Diwan Thuluth", serif', weight: 400, size: 5.2 },
  { id: 'hand', name: 'خط يد', css: 'Caveat, "Playpen Sans Arabic", cursive', weight: 400, size: 4.9 },
  { id: 'alexandria', name: 'عريض', css: 'Alexandria, system-ui, sans-serif', weight: 600, size: 3.9 },
  { id: 'plex', name: 'بسيط', css: UI, weight: 500, size: 4.3 },
];
export const fontsReady = () => Promise.all([...FONTS.map((f) => `${f.weight} 20px ${f.css}`), `20px ${UI}`, `600 20px ${UI}`].map((f) => document.fonts.load(f, 'يوم Aa 1'))).catch(() => {});

export function formatDate(iso, cal) {
  const [y, m, d] = iso.split('-').map(Number);
  const loc = cal === 'h' ? 'ar-SA-u-ca-islamic-umalqura-nu-latn' : 'ar-u-ca-gregory-nu-latn';
  return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d));
}
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

/** يرسم بطاقة عمودية 54 × 86 عند الأصل. الوحدة ملم، و res عدد البكسلات لكل ملم للصورة الداخلية. */
export function drawCard(ctx, item, image, res, bleed = 0) {
  const fr = FRAMES.find((f) => f.id === item.frame) || FRAMES[0], { win } = CARD;
  ctx.save();
  ctx.beginPath(); ctx.rect(-bleed, -bleed, CARD.w + 2 * bleed, CARD.h + 2 * bleed); ctx.clip();
  ctx.fillStyle = fr.bg; ctx.fillRect(-bleed, -bleed, CARD.w + 2 * bleed, CARD.h + 2 * bleed);
  drawDots(ctx, fr, -1.35, CARD.w + 3, CARD.h + 3);
  const ws = windowSize(item.land), off = mk(ws.w * res, ws.h * res);
  const o = off.getContext('2d', { willReadFrequently: true });
  const p = place(image.width, image.height, ws, item.z, item.x, item.y);
  o.imageSmoothingQuality = 'high';
  o.scale(off.width / ws.w, off.height / ws.h);
  o.drawImage(image, (ws.w - p.w) / 2 + p.x, (ws.h - p.h) / 2 + p.y, p.w, p.h);
  if (item.look !== 'none') o.putImageData(applyLook(o.getImageData(0, 0, off.width, off.height), item.look, item.amt / 100), 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  if (item.land) { ctx.translate(win.x, win.y + win.h); ctx.rotate(-Math.PI / 2); } else ctx.translate(win.x, win.y);
  ctx.drawImage(off, 0, 0, ws.w, ws.h);
  ctx.restore();
  drawCaption(ctx, item, fr);
  ctx.restore();
}
function drawDots(ctx, fr, from, w, h) {
  if (!fr.dots) return;
  ctx.fillStyle = fr.dots; ctx.beginPath();
  for (let y = from; y < h; y += 2.7) for (let x = from; x < w; x += 2.7) { ctx.moveTo(x + .38, y); ctx.arc(x, y, .38, 0, 7); }
  ctx.fill();
}
const drawCaption = (ctx, item, fr) => drawText(ctx, { ...item, cx: CARD.w / 2, mid: 77.5, max: 47, scale: 1 }, fr);
/** عبارة وتاريخ حول النقطة (cx, mid). over: نص أبيض فوق الصورة. */
function drawText(ctx, t, fr) {
  const cap = t.cap.trim(), date = t.cal ? formatDate(t.date, t.cal) : '', k = t.scale;
  if (!cap && !date) return;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  const f = FONTS.find((x) => x.id === t.font) || FONTS[0], small = `${t.over ? 500 : 400} ${2.5 * k}px ${UI}`;
  let size = f.size * k;
  ctx.font = `${f.weight} ${size}px ${f.css}`;
  const cw = cap ? ctx.measureText(cap).width : 0;
  if (cw > t.max) size *= t.max / cw;
  ctx.font = small;
  const dw = date ? ctx.measureText(date).width : 0;
  if (fr.dots && !t.over) {
    const w = Math.max(Math.min(cw, t.max), dw) + 5, h = (cap && date ? 13 : 8.5) * k;
    ctx.fillStyle = fr.bg; ctx.beginPath(); ctx.roundRect(t.cx - w / 2, t.mid - h / 2, w, h, 2); ctx.fill();
  }
  ctx.fillStyle = t.over ? '#fff' : fr.ink;
  if (cap) { ctx.font = `${f.weight} ${size}px ${f.css}`; ctx.fillText(cap, t.cx, date ? t.mid - 1.9 * k : t.mid); }
  if (date) { ctx.font = small; ctx.fillText(date, t.cx, cap ? t.mid + 4 * k : t.mid); }
  ctx.restore();
}

// ---------- صورة كاملة وكولاج
const BLEED = 8; // امتداد خارج حدود الورقة، تقصه الطابعة
const frameOf = (id) => FRAMES.find((f) => f.id === id) || FRAMES[0];
export function drawBack(ctx, l) {
  const fr = frameOf(l.bg);
  ctx.fillStyle = fr.bg; ctx.fillRect(-BLEED, -BLEED, l.w + 2 * BLEED, l.h + 2 * BLEED);
  drawDots(ctx, fr, -BLEED, l.w + BLEED, l.h + BLEED);
}
/** cache اختياري: يحفظ الصور المعالجة كي لا يُعاد حساب الخلايا التي لم تتغير أثناء السحب. */
export function drawPhoto(ctx, l, part, item, image, format, res, cache) {
  let r = part.rect;
  if (part.fit === 'all') {
    const s = Math.min(r.w / image.width, r.h / image.height), w = image.width * s, h = image.height * s;
    r = { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }
  const paint = (q) => {
    const c = part.fit === 'all' ? { z: 1, x: 0, y: 0 } : cropOf(item, format, q);
    const k = Math.min(res, Math.sqrt(4.2e6 / (q.w * q.h))); // حد لذاكرة الآيفون، ويبقى فوق 300 DPI
    const key = [item.id, item.look, item.amt, c.z, c.x, c.y, q.w, q.h, k, image.width].join();
    let off = cache?.old.get(key);
    if (!off) {
      off = mk(q.w * k, q.h * k);
      const o = off.getContext('2d', { willReadFrequently: true }), p = place(image.width, image.height, q, c.z, c.x, c.y);
      o.imageSmoothingQuality = 'high'; o.scale(off.width / q.w, off.height / q.h);
      o.drawImage(image, (q.w - p.w) / 2 + p.x, (q.h - p.h) / 2 + p.y, p.w, p.h);
      if (item.look !== 'none') o.putImageData(applyLook(o.getImageData(0, 0, off.width, off.height), item.look, item.amt / 100), 0, 0);
    }
    cache?.now.set(key, off);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(off, q.x, q.y, q.w, q.h);
  };
  const e = .01, L = r.x < e, T = r.y < e, R = r.x + r.w > l.w - e, B = r.y + r.h > l.h - e;
  if (!cache && part.fit !== 'all' && (L || T || R || B)) {
    // الصورة تلامس حافة الورقة: نمدها خارجها فقط، حتى لا يظهر خيط أبيض
    ctx.save(); ctx.beginPath(); ctx.rect(-BLEED, -BLEED, l.w + 2 * BLEED, l.h + 2 * BLEED); ctx.rect(0, 0, l.w, l.h); ctx.clip('evenodd');
    paint({ x: r.x - (L ? BLEED : 0), y: r.y - (T ? BLEED : 0), w: r.w + (L ? BLEED : 0) + (R ? BLEED : 0), h: r.h + (T ? BLEED : 0) + (B ? BLEED : 0) });
    ctx.restore();
  }
  ctx.save();
  if (part.round) { ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, Math.min(part.round, r.w / 2, r.h / 2)); ctx.clip(); }
  paint(r);
  ctx.restore();
}
export function drawTexts(ctx, l) {
  for (const t of l.texts) {
    if (t.over) {
      const g = ctx.createLinearGradient(0, l.h - 34, 0, l.h);
      g.addColorStop(0, 'rgb(0 0 0 / 0)'); g.addColorStop(1, 'rgb(0 0 0 / .55)');
      ctx.fillStyle = g; ctx.fillRect(-BLEED, l.h - 34, l.w + 2 * BLEED, 34 + BLEED);
    }
    drawText(ctx, t, frameOf(l.bg));
  }
}
/** معاينة سريعة على شاشة التحرير. images: Map من رقم الصورة إلى الصورة. */
export function pageCanvas(l, items, images, format, width, canvas, sel) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), k = width / l.w, res = k * dpr;
  canvas.width = Math.round(l.w * res); canvas.height = Math.round(l.h * res);
  canvas.style.width = l.w * k + 'px'; canvas.style.height = l.h * k + 'px';
  const ctx = canvas.getContext('2d'), cache = { old: canvas._parts || new Map(), now: new Map() };
  ctx.scale(res, res); drawBack(ctx, l);
  for (const p of l.photos) {
    const im = images.get(items[p.i].id);
    if (im) drawPhoto(ctx, l, p, items[p.i], im, format, res, cache);
    else { ctx.fillStyle = '#d9d2cb'; ctx.fillRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h); }
  }
  canvas._parts = cache.now;
  drawTexts(ctx, l);
  if (sel != null) {
    ctx.strokeStyle = '#c8322b'; ctx.lineWidth = 2.5 / k;
    for (const { i, rect: r, round } of l.photos) if (i === sel) { const o = 1.25 / k; ctx.beginPath(); ctx.roundRect(r.x + o, r.y + o, r.w - 2 * o, r.h - 2 * o, Math.max(0, round - o)); ctx.stroke(); }
  }
}
/** ورقة كاملة للطباعة. load يحمّل صورة واحدة في كل مرة حفاظاً على الذاكرة. */
export async function pageSheet(l, items, load, format, cal, marks) {
  const [c, ctx] = sheetCanvas();
  toPaper(ctx, cal);
  if (!l.land) { ctx.translate(0, SHEET.h); ctx.rotate(-Math.PI / 2); }
  drawBack(ctx, l);
  for (const p of l.photos) drawPhoto(ctx, l, p, items[p.i], await load(items[p.i].id), format, PPM * 2);
  drawTexts(ctx, l);
  if (marks) { ctx.strokeStyle = frameOf(l.bg).ink; ctx.lineWidth = .2; ctx.beginPath(); for (const [x, y, X, Y] of l.cuts) { ctx.moveTo(x, y); ctx.lineTo(X, Y); } ctx.stroke(); }
  return c;
}
/** يستخرج من ملف الطباعة ما سيظهر على الورق، بالاتجاه الصحيح للعين. */
export function paperPreview(file, cal, upright) {
  const m = paperToFile(cal), W = 1050, H = Math.round((W * SHEET.h) / SHEET.w), s = upright ? mk(H, W) : mk(W, H), x = s.getContext('2d');
  x.imageSmoothingQuality = 'high';
  if (upright) { x.translate(H, 0); x.rotate(Math.PI / 2); }
  x.drawImage(file, m.e, m.f, SHEET.w * m.a, SHEET.h * m.d, 0, 0, W, H);
  return s;
}

/** بطاقة للعرض على الشاشة، تُدار إذا كانت عرضية. width = عرض البطاقة العمودية ببكسلات الشاشة. */
export function cardCanvas(item, image, width, canvas = mk(1, 1)) {
  const dpr = Math.min(3, window.devicePixelRatio || 1), k = width / CARD.w;
  const W = item.land ? CARD.h : CARD.w, H = item.land ? CARD.w : CARD.h;
  canvas.width = Math.round(W * k * dpr); canvas.height = Math.round(H * k * dpr);
  canvas.style.width = W * k + 'px'; canvas.style.height = H * k + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(k * dpr, k * dpr);
  if (item.land) { ctx.translate(CARD.h, 0); ctx.rotate(Math.PI / 2); }
  drawCard(ctx, item, image, k * dpr);
  return canvas;
}
function sheetCanvas(bg = '#fff') {
  const c = mk(PX.w, PX.h), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  return [c, ctx];
}
const toPaper = (ctx, cal) => { const m = paperToFile(cal); ctx.setTransform(m.a, 0, 0, m.d, m.e, m.f); };

/** ورقة طباعة: حتى بطاقتين [{item, image}]. */
export function photoSheet(cards, cal, marks) {
  const [c, ctx] = sheetCanvas();
  toPaper(ctx, cal);
  cards.forEach((k, i) => {
    if (!k) return;
    ctx.save(); ctx.translate(SLOTS[i].x, SLOTS[i].y);
    drawCard(ctx, k.item, k.image, PPM * 2, k.item.frame === 'white' ? 0 : 1.2);
    if (marks) {
      ctx.strokeStyle = INK; ctx.lineWidth = .2; ctx.beginPath();
      for (const [x, sx] of [[0, -1], [CARD.w, 1]]) for (const [y, sy] of [[0, -1], [CARD.h, 1]]) {
        ctx.moveTo(x + sx * 1.6, y); ctx.lineTo(x + sx * 5, y);
        ctx.moveTo(x, y + sy * 1.6); ctx.lineTo(x, y + sy * 5);
      }
      ctx.stroke();
    }
    ctx.restore();
  });
  return c;
}

/** ورقة الاختبار: أعمدة تبدأ على أعماق معروفة من كل حافة، دون أي تعويض. */
export function testSheet() {
  const [c, ctx] = sheetCanvas('#f3e3d3');
  toPaper(ctx, NO_CAL);
  const n = MAX_CROP / STEP, pitch = 5.4, len = 13;
  const edges = [['العليا', SHEET.w / 2, 0, 0], ['اليمنى', SHEET.w, SHEET.h / 2, 90], ['السفلى', SHEET.w / 2, SHEET.h, 180], ['اليسرى', 0, SHEET.h / 2, 270]];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  for (const [name, x, y, deg] of edges) {
    ctx.save(); ctx.translate(x, y); ctx.rotate((deg * Math.PI) / 180);
    for (let i = 1; i <= n; i++) {
      const d = i * STEP, cx = (i - (n + 1) / 2) * pitch;
      ctx.fillStyle = i % 2 ? INK : '#c8322b';
      ctx.fillRect(cx - 2.2, d, 4.4, len - d);
      ctx.font = `600 2.9px ${UI}`; ctx.fillText(String(d), cx, len + 2.4);
    }
    ctx.fillStyle = INK; ctx.font = `600 4px ${UI}`; ctx.fillText('الحافة ' + name, 0, len + 8);
    ctx.restore();
  }
  ctx.fillStyle = INK;
  ctx.font = `600 5.6px ${UI}`; ctx.fillText('ورقة اختبار MiniPrint', 74, 43);
  ctx.font = `3.7px ${UI}`;
  ctx.fillText('عند كل حافة: ما رقم أول عمود لا يلمس الحافة؟', 74, 51);
  ctx.fillText('إن ظهر إطار أبيض حول الورقة، فأوقف الطباعة بحدود وأعدها', 74, 57);
  return c;
}
/** ورقة التحقق: مستطيل بمقاس البطاقة البنكية بعد التعويض. */
export function checkSheet(cal) {
  const [c, ctx] = sheetCanvas();
  toPaper(ctx, cal);
  const x = (SHEET.w - BANK.w) / 2, y = 17, lw = .5;
  ctx.strokeStyle = INK; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.roundRect(x - lw / 2, y - lw / 2, BANK.w + lw, BANK.h + lw, BANK.r + lw / 2); ctx.stroke();
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  ctx.font = `600 5px ${UI}`; ctx.fillText('ضع بطاقتك البنكية هنا', 74, 38);
  ctx.font = `3.5px ${UI}`;
  ctx.fillText('الخط ظاهر حولها بالتساوي: المقاس صحيح', 74, 47);
  ctx.fillText('الخط مختفٍ تحتها: المطبوع أصغر', 74, 53);
  ctx.beginPath(); ctx.lineWidth = .2;
  for (let i = 0; i <= 100; i++) { ctx.moveTo(24 + i, 80); ctx.lineTo(24 + i, 80 + (i % 10 ? i % 5 ? 2 : 3 : 4.5)); }
  ctx.stroke();
  ctx.font = `2.8px ${UI}`;
  for (let i = 0; i <= 100; i += 10) ctx.fillText(String(i), 24 + i, 87);
  ctx.fillText('للتأكد بمسطرة: طول هذا التدريج 100 ملم', 74, 91.5);
  return c;
}
