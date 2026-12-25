// يقرأ تاريخ التقاط الصورة من JPEG. يعيد 'YYYY-MM-DD' أو null.
export function photoDate(buf) {
  try {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return null;
    for (let p = 2; p < v.byteLength - 10;) {
      const mark = v.getUint16(p), len = v.getUint16(p + 2);
      if (mark === 0xffe1 && v.getUint32(p + 4) === 0x45786966) return fromTiff(v, p + 10);
      if ((mark & 0xff00) !== 0xff00 || mark === 0xffda) return null;
      p += 2 + len;
    }
  } catch { /* ملف غير مكتمل */ }
  return null;
}
function fromTiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le);
  const find = (ifd, tag) => {
    for (let i = 0, n = u16(ifd); i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return e; }
    return 0;
  };
  const exif = find(t + u32(t + 4), 0x8769);
  if (!exif) return null;
  const e = find(t + u32(exif + 8), 0x9003);
  if (!e) return null;
  let s = '';
  for (let i = 0, o = t + u32(e + 8); i < 10; i++) s += String.fromCharCode(v.getUint8(o + i));
  const m = /^(\d{4}):(\d\d):(\d\d)$/.exec(s);
  return m && +m[1] > 1900 && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
