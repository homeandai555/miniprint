// الطوابع اللونية. نحسبها بكسلاً بكسلاً لأن ctx.filter غير مضمون في Safari،
// وبذلك تتطابق المعاينة مع الملف المطبوع.
// sat: التشبع، con: التباين، lo/hi: لون الظلال والإضاءة، gam: السطوع، vig: تعتيم الأطراف
export const LOOKS = [
  { id: 'none', name: 'الأصل' },
  { id: 'classic', name: 'فوري', sat: 1.06, con: .16, lo: [.05, .075, .085], hi: [1, .985, .925], gam: .9, vig: .2 },
  { id: 'warm', name: 'دافئ', sat: 1.12, con: .08, lo: [.05, .025, .01], hi: [1, .955, .83], gam: .92, vig: .12 },
  { id: 'cool', name: 'بارد', sat: .9, con: .1, lo: [.02, .05, .1], hi: [.93, .985, 1], gam: .92, vig: .12 },
  { id: 'fade', name: 'باهت', sat: .72, con: -.12, lo: [.14, .13, .14], hi: [.98, .96, .92], gam: .92, vig: .05 },
  { id: 'vivid', name: 'زاهٍ', sat: 1.38, con: .2, lo: [0, 0, 0], hi: [1, 1, 1], gam: .94, vig: .08 },
  { id: 'mono', name: 'رمادي', sat: 0, con: .24, lo: [.035, .035, .04], hi: [1, .995, .98], gam: .92, vig: .2 },
];
const luts = {};
function lut(k) {
  return luts[k.id] ??= k.lo.map((lo, c) => Float32Array.from({ length: 256 }, (_, i) => {
    let x = (i / 255) ** k.gam;
    x += k.con * (x * x * (3 - 2 * x) - x) * 2;
    return 255 * (lo + (k.hi[c] - lo) * Math.min(1, Math.max(0, x)));
  }));
}
/** يعدّل ImageData في مكانها. amt من 0 إلى 1. */
export function applyLook(img, id, amt) {
  const k = LOOKS.find((l) => l.id === id);
  if (!k?.lo || amt <= 0) return img;
  const { data: d, width: w, height: h } = img, [R, G, B] = lut(k);
  const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;
  for (let y = 0, i = 0; y < h; y++) {
    const dy = (y / h - .5) * 2;
    for (let x = 0; x < w; x++, i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], dx = (x / w - .5) * 2;
      const q = (dx * dx + dy * dy) / 2, v = 1 - k.vig * q * q;
      const m = .299 * r + .587 * g + .114 * b;
      d[i] = r + (R[cl(m + (r - m) * k.sat)] * v - r) * amt;
      d[i + 1] = g + (G[cl(m + (g - m) * k.sat)] * v - g) * amt;
      d[i + 2] = b + (B[cl(m + (b - m) * k.sat)] * v - b) * amt;
    }
  }
  return img;
}
