export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const I = {
  back: 'M9 5l7 7-7 7', go: 'M15 5l-7 7 7 7', ruler: 'M4 17V7h16v10zM8 7v4M12 7v6M16 7v4', photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', save: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14', plus: 'M12 5v14M5 12h14',
  copies: 'M8 8h12v13H8zM16 8V3H4v13h4', grid: 'M4 4h16v16H4zM13 4v16M13 12h7', crop: 'M7 2v15h15M2 7h15v15', look: 'M12 3a9 9 0 1 0 0 18V3zM12 8h7M12 12h9M12 16h7', frame: 'M5 3h14v18H5zM8 6h8v9H8z', text: 'M5 7V5h14v2M12 5v14M9 19h6',
};
export const icon = (n, s = 24) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${I[n]}"/></svg>`;
export const seg = (name, opts, val, label) => `<div class="seg" role="group" aria-label="${label}" data-seg="${name}">${opts.map((o) => `<button type="button" data-v="${o.id}" aria-pressed="${o.id === val}">${o.name}</button>`).join('')}</div>`;
export const press = (root, attr, val) => $$(`[data-${attr}]`, root).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(val))));

let timer, shown = 0;
/** تعيد دالة تخفي هذه الرسالة وحدها إن كانت ما زالت ظاهرة. */
export function toast(msg, action, fn) {
  const t = $('#toast'), b = document.createElement('button');
  t.textContent = msg; t.hidden = false;
  if (action) { b.type = 'button'; b.textContent = action; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); }
  clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, action ? 7000 : 3500);
  const me = ++shown;
  return () => { if (me === shown) t.hidden = true; };
}
/** نافذة سفلية. تعيد قيمة الزر المضغوط أو '' عند الإغلاق. html ثابت، لا يحتوي نصاً من المستخدم. */
export function sheet(html, setup) {
  const d = $('#sheet');
  d.innerHTML = `<form method="dialog">${html}</form>`;
  setup?.(d);
  d.returnValue = '';
  d.showModal();
  return new Promise((r) => { d.onclose = () => { d.innerHTML = ''; r(d.returnValue); }; });
}
/** يحفظ صوراً: قائمة المشاركة على الهاتف، أو نافذة ضغط مطوّل بديلة. */
export async function saveImages(files) {
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  return saveByHand(files);
}
export async function saveByHand(files) {
  const urls = files.map((f) => URL.createObjectURL(f));
  const touch = matchMedia('(pointer: coarse)').matches;
  const v = await sheet(`<h2>${touch ? 'اضغط مطوّلاً على الصورة' : 'نزّل الصورة'}</h2><p>${touch ? 'ثم اختر «حفظ في الصور».' : 'ثم انقلها إلى هاتفك بجودتها الأصلية.'}</p><div class="byhand">${urls.map((u, i) => `<a href="${u}" download="${files[i].name}"><img src="${u}" alt="ورقة ${i + 1}"></a>`).join('')}</div><button class="main" value="ok">حفظتها</button>`);
  urls.forEach((u) => URL.revokeObjectURL(u));
  return v === 'ok';
}
