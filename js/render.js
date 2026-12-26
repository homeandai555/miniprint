import { SHEET, PPM, PX, CARD, BANK, SLOTS, STEP, MAX_CROP, NO_CAL, paperToFile, place, windowSize } from './geometry.js';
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
  if (fr.dots) {
    ctx.fillStyle = fr.dots; ctx.beginPath();
    for (let y = -1.35; y < CARD.h + 3; y += 2.7) for (let x = -1.35; x < CARD.w + 3; x += 2.7) { ctx.moveTo(x + .38, y); ctx.arc(x, y, .38, 0, 7); }
    ctx.fill();
  }
  const ws = windowSize(item.land), off = mk(ws.w * res, ws.h * res);
  const o = off.getContext('2d', { willReadFrequently: true });
  const p = place(image.width, image.height, item.land, item.z, item.x, item.y);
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
function drawCaption(ctx, item, fr) {
  const cap = item.cap.trim(), date = item.cal ? formatDate(item.date, item.cal) : '';
  if (!cap && !date) return;
  const cx = CARD.w / 2, mid = 77.5;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  const f = FONTS.find((k) => k.id === item.font) || FONTS[0];
  let size = f.size;
  ctx.font = `${f.weight} ${size}px ${f.css}`;
  const cw = cap ? ctx.measureText(cap).width : 0;
  if (cw > 47) size *= 47 / cw;
  ctx.font = `2.5px ${UI}`;
  const dw = date ? ctx.measureText(date).width : 0;
  if (fr.dots) {
    const w = Math.max(Math.min(cw, 47), dw) + 5, h = cap && date ? 13 : 8.5;
    ctx.fillStyle = fr.bg; ctx.beginPath(); ctx.roundRect(cx - w / 2, mid - h / 2, w, h, 2); ctx.fill();
  }
  ctx.fillStyle = fr.ink;
  if (cap) { ctx.font = `${f.weight} ${size}px ${f.css}`; ctx.fillText(cap, cx, date ? mid - 1.9 : mid); }
  if (date) { ctx.font = `2.5px ${UI}`; ctx.fillText(date, cx, cap ? mid + 4 : mid); }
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
