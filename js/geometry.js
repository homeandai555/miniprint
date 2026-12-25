// كل المقاسات بالمليمتر. الورقة بالعرض: 148 × 100.
export const SHEET = { w: 148, h: 100 };
export const PPM = 300 / 25.4; // بكسل لكل ملم عند 300 DPI
export const PX = { w: Math.round(SHEET.w * PPM), h: Math.round(SHEET.h * PPM) };
export const CARD = { w: 54, h: 86, win: { x: 4, y: 7, w: 46, h: 62 } };
export const BANK = { w: 85.6, h: 53.98, r: 3.18 };
export const STEP = 0.5; // دقة تدريج ورقة الاختبار
export const MAX_CROP = 7;

const gap = (SHEET.w - 2 * CARD.w) / 3;
const top = (SHEET.h - CARD.h) / 2;
export const SLOTS = [{ x: gap, y: top }, { x: gap * 2 + CARD.w, y: top }];

export const NO_CAL = { l: 0, r: 0, t: 0, b: 0, fine: 1 };

// العمود رقم n هو أول عمود لا يلمس الحافة، فالقص الحقيقي بين n-0.5 و n: نأخذ المنتصف.
const crop = (n) => Math.max(0, n - STEP / 2);

/** الجزء الظاهر من الملف بعد قص الطابعة. */
export function visible(cal) {
  const l = crop(cal.l), t = crop(cal.t);
  return { x: l, y: t, w: SHEET.w - l - crop(cal.r), h: SHEET.h - t - crop(cal.b) };
}

/** مصفوفة canvas تحوّل موضعاً حقيقياً على الورق (ملم) إلى بكسل في الملف. */
export function paperToFile(cal = NO_CAL) {
  const v = visible(cal), f = cal.fine || 1;
  const kx = v.w / SHEET.w, ky = v.h / SHEET.h;
  return {
    a: kx * f * PPM, d: ky * f * PPM,
    e: (v.x + (v.w * (1 - f)) / 2) * PPM, f: (v.y + (v.h * (1 - f)) / 2) * PPM,
  };
}

/** مقاس البطاقة لو طُبعت دون تعويض. */
export function uncorrected(cal) {
  const v = visible(cal);
  return { w: (CARD.w * SHEET.w) / v.w, h: (CARD.h * SHEET.h) / v.h };
}

/** معامل التصحيح الدقيق بعد ورقة التحقق: diff = زيادة الضلع الطويل المطبوع بالملم. */
export const refine = (fine, diff) => (fine * BANK.w) / (BANK.w + diff);

/** مقاس نافذة الصورة حسب اتجاه البطاقة. */
export const windowSize = (land) => (land ? { w: CARD.win.h, h: CARD.win.w } : { w: CARD.win.w, h: CARD.win.h });

/** يضمن أن تغطي الصورة النافذة دائماً. x و y بالملم من المركز. */
export function place(iw, ih, land, z, x, y) {
  const win = windowSize(land);
  const s = Math.max(win.w / iw, win.h / ih) * z;
  const w = iw * s, h = ih * s, mx = (w - win.w) / 2, my = (h - win.h) / 2;
  const cl = (v, m) => Math.max(-m, Math.min(m, v)) || 0;
  return { w, h, x: cl(x, mx), y: cl(y, my) };
}
