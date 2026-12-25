// يكتب دقة الطباعة داخل ملف PNG (المقطع pHYs) لأن canvas لا يفعل ذلك.
function crc32(bytes) {
  let c = ~0;
  for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
export function withDpi(png, dpi = 300) {
  const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33; // بعد التوقيع و IHDR
  const parts = [png.subarray(0, at), chunk];
  // نحذف أي pHYs سابق (يضيفه Safari أحياناً)
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let p = at; p < png.length;) {
    const end = p + dv.getUint32(p) + 12;
    if (String.fromCharCode(...png.subarray(p + 4, p + 8)) !== 'pHYs') parts.push(png.subarray(p, end));
    p = end;
  }
  const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of parts) { out.set(a, o); o += a.length; }
  return out;
}
export async function canvasToPng(canvas) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('تعذّر إنشاء الصورة');
  return new Blob([withDpi(new Uint8Array(await blob.arrayBuffer()))], { type: 'image/png' });
}
