import { CARD, SHEET, windowSize } from './geometry.js';
import { LOOKS, applyLook } from './looks.js';
import { FRAMES, FONTS, cardCanvas, photoSheet, pageCanvas, pageSheet, paperPreview, fontsReady } from './render.js';
import { FORMATS, TEMPLATES, COLLAGE, MAX_COPIES, copiesOf, templateFor, pagesOf, pageLayout, fullOf, cropOf, cropPatch } from './layout.js';
import { canvasToPng } from './png.js';
import { photoDate } from './exif.js';
import * as store from './store.js';
import { calibrateScreen } from './calibrate.js';
import { $, $$, icon, seg, press, toast, sheet, saveImages, saveByHand } from './ui.js';

const app = $('#app'), MAX = 2200, ZMAX = 3;
let items = [], cur = 0, tool = 'crop', leave = null;
const go = (r) => { if (location.hash === '#' + r) route(); else location.hash = r; };

// ---------- الصور
const cache = new Map(); // نحتفظ بآخر صور قليلة فقط حفاظاً على ذاكرة الهاتف
async function image(id) {
  if (cache.has(id)) { const v = cache.get(id); cache.delete(id); cache.set(id, v); return v; }
  const p = store.getPhoto(id).then((b) => { if (!b) throw new Error('missing'); return decode(new Blob([b], { type: 'image/jpeg' })); });
  cache.set(id, p); p.catch(() => cache.delete(id));
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  return p;
}
async function decode(blob) {
  const url = URL.createObjectURL(blob), im = new Image();
  try { im.src = url; await im.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return im;
}
const today = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** إعدادات الدفعة: المقاس وتصميم الكولاج. */
const doc = () => { const c = { ...COLLAGE, ...store.get('collage') }; return { format: store.get('format'), fit: store.get('fit'), collage: { ...c, date: c.date || today() } }; };
const setCollage = (o) => store.set('collage', { ...store.get('collage'), ...o });
const newBatch = () => setCollage({ tpl: null, cap: '', cal: '', date: '', copies: 1 }); // النص يخص الدفعة السابقة
let saving;
const persist = () => { clearTimeout(saving); saving = setTimeout(flush, 300); };
const flush = () => { clearTimeout(saving); return store.saveItems(items).catch(() => toast('تعذّر الحفظ. قد تكون مساحة الهاتف ممتلئة')); };
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => document.hidden && flush());

async function importFiles(files, replace) {
  document.body.classList.add('busy');
  const fresh = []; let bad = 0;
  for (const [i, f] of files.entries()) {
    $('#busy span').textContent = `تجهيز الصورة ${i + 1} من ${files.length}`;
    try {
      const im = await decode(f), k = Math.min(1, MAX / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .93));
      const id = crypto.randomUUID?.() || Date.now() + '-' + Math.random();
      const it = { id, land: c.width > c.height, z: 1, x: 0, y: 0, look: 'classic', amt: 80, frame: 'white', cap: '', font: store.get('font'), cal: 'g', date: photoDate(await f.slice(0, 262144).arrayBuffer()) || today(f.lastModified) };
      c.width = 0;
      await store.putPhoto(id, await blob.arrayBuffer());
      fresh.push(it);
    } catch { bad++; }
  }
  document.body.classList.remove('busy');
  if (bad) toast(bad === 1 ? 'تعذّر فتح صورة واحدة' : `تعذّر فتح ${bad} من الصور`);
  if (!fresh.length) return;
  if (replace) { store.dropPhotos(items.map((i) => i.id)).catch(() => {}); items = []; newBatch(); }
  cur = items.length; items = [...items, ...fresh]; tool = 'crop';
  await flush(); navigator.storage?.persist?.();
  go('edit');
}
$('#pick').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  let replace = false;
  if (items.length && location.hash !== '#edit') {
    const v = await sheet('<h2>لديك دفعة لم تكتمل</h2><button class="main" value="add">أضف الصور إليها</button><button class="soft" value="new">احذفها وابدأ دفعة جديدة</button>');
    if (!v) return;
    replace = v === 'new';
  }
  importFiles(files, replace);
};
const pick = () => $('#pick').click();
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const photosText = (n) => count(n, 'صورة واحدة', 'صورتان', 'صور', 'صورة');
const cardsText = (n) => count(n, 'بطاقة واحدة', 'بطاقتان', 'بطاقات', 'بطاقة');
const sheetsText = (n) => count(n, 'ورقة واحدة', 'ورقتان', 'أوراق', 'ورقة');
const onSheets = (n) => (n === 2 ? 'ورقتين' : sheetsText(n));

// ---------- البداية
const SAMPLES = [['dunes', 'ليلة البر', 'fade', 'black'], ['swing', 'ضحكة العصر', 'warm', 'pink'], ['beach', 'يوم البحر', 'classic', 'white']];
function home() {
  const c = store.cal(), n = items.length, ios = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  app.innerHTML = `<div class="home"><header><h1 dir="ltr">MiniPrint</h1><a class="chip" href="#calibrate">${icon('ruler', 20)}${c?.ok ? 'الطابعة معايَرة' : 'معايرة الطابعة'}</a></header>
<div class="hero" aria-hidden="true"></div>
<div class="acts"><h2>صور العائلة بين يديك</h2>
<button type="button" class="main" id="choose">${icon('photo')}اختر صورًا من الألبوم</button>
${n ? `<a class="row" href="#edit"><span><b>أكمل الدفعة الحالية</b><small>${photosText(n)} على ${onSheets(pagesOf(doc(), copiesOf(items)).length)}</small></span>${icon('go', 20)}</a>` : !c ? `<a class="row" href="#calibrate"><span><b>ابدأ بمعايرة الطابعة</b><small>مرة واحدة، لتخرج البطاقات بمقاسها الصحيح</small></span>${icon('go', 20)}</a>` : ''}
${ios ? '<p class="tip">للتثبيت: مشاركة ← إضافة إلى الشاشة الرئيسية. ثبّته قبل المعايرة، فبياناته منفصلة عن Safari.</p>' : ''}
<p class="tip">${icon('lock', 17)}تُعالَج صورك على هاتفك ولا تُرفع إلى أي خادم</p></div></div>`;
  $('#choose').onclick = pick;
  const hero = $('.hero');
  (async () => {
    await fontsReady();
    const mine = items.slice(-3);
    const src = mine.length ? mine.map((it) => [it, () => image(it.id)]) : SAMPLES.map(([f, cap, look, frame]) => [{ cap, look, frame, amt: 80, z: 1, x: 0, y: 0, cal: '' }, () => sample(f)]);
    const w = Math.min(210, hero.clientHeight * .53), out = [];
    for (const [it, load] of src) { try { out.push(cardCanvas({ ...it, land: false, ...(it.land ? { x: 0, y: 0 } : {}) }, await load(), w)); } catch { /* صورة مفقودة */ } }
    out.forEach((el, i) => { el.className = 'card p' + (3 - out.length + i); });
    if (hero.isConnected) hero.replaceChildren(...out);
  })();
}
async function sample(f) { const im = new Image(); im.src = `samples/${f}.svg`; await im.decode(); return im; }

// ---------- التحرير
const TOOLS = [['crop', 'القص'], ['look', 'الطابع'], ['frame', 'الإطار'], ['text', 'النص'], ['copies', 'النسخ']];
const THUMB = 58; // عرض الصورة المصغّرة مع المسافة
const thumbCache = new Map();
const stepper = (n, label) => `<div class="stepper"><button type="button" data-n="-1" aria-label="أنقص ${label}"${n <= 1 ? ' disabled' : ''}>−</button><output aria-label="${label}">${n}</output><button type="button" data-n="1" aria-label="زد ${label}"${n >= MAX_COPIES ? ' disabled' : ''}>+</button></div>`;
const GRID_TOOLS = [['grid', 'القالب'], ['crop', 'القص'], ['look', 'الطابع'], ['frame', 'الخلفية'], ['text', 'النص']];
const NAMES = { mini: 'بطاقات ميني', full: 'صورة كاملة', collage: 'كولاج' };
/** رسم صغير للقالب بأبعاد الورقة. */
function tplIcon(t, land) {
  if (t.strip) land = false;
  const W = land ? 59 : 40, H = land ? 40 : 59, cells = t.strip ? [0, .5].flatMap((x) => [0, 1, 2, 3].map((r) => [x, r / 4, .5, .25])) : t.cells.map(([a, b, w, h]) => (land ? [a, b, w, h] : [b, a, h, w]));
  return `<svg aria-hidden="true" width="${W}" height="${H}">${cells.map(([x, y, w, h]) => `<rect x="${x * W + 1}" y="${y * H + 1}" width="${w * W - 2}" height="${h * H - 2}" rx="1.5"/>`).join('')}</svg>`;
}
const CALS = [{ id: 'g', name: 'ميلادي' }, { id: 'h', name: 'هجري' }, { id: '', name: 'بلا تاريخ' }];
function edit() {
  if (!items.length) return go('home');
  cur = Math.min(cur, items.length - 1);
  const { format } = doc(), mini = format === 'mini', full = format === 'full', collage = format === 'collage', tools = collage ? GRID_TOOLS : TOOLS;
  if (!tools.some(([id]) => id === tool)) tool = 'crop';
  app.innerHTML = `<div class="edit"><header><a href="#home" aria-label="رجوع">${icon('back')}</a><h1 id="count" class="sr"></h1>${seg('format', FORMATS, format, 'المقاس')}<a class="next" href="#print">التالي</a></header>
<div class="table"><canvas class="card" tabindex="0" role="img" aria-label="${NAMES[format]}. اسحب الصورة لتحريكها، أو استخدم الأسهم"></canvas></div>
<div class="thumbs"></div><section class="panel"><div class="opts"></div><nav>${tools.map(([id, n]) => `<button type="button" data-tool="${id}">${icon(id)}${n}</button>`).join('')}</nav></section></div>`;
  const cv = $('canvas.card'), table = $('.table'), opts = $('.opts');
  let im = null, frame = 0, width = 200, load = 0, closeTip = null;
  const small = new Map(); // نسخ مصغّرة لصور ورقة الكولاج الظاهرة
  let L = null, hit = null, swapping = false;
  const it = () => items[cur];
  const page = () => pagesOf(doc(), items.length).find((p) => p.includes(cur));
  const lay = () => { if (!mini) L = pageLayout(doc(), items, full ? [cur] : page()); };
  /** نافذة الصورة المختارة على الشاشة بالملم، مع مركزها. */
  const win = () => {
    if (mini) { const l = it().land, w = windowSize(l), c = CARD.win; return { ...w, cx: (l ? CARD.h - c.y - c.h : c.x) + w.w / 2, cy: (l ? c.x : c.y) + w.h / 2 }; }
    const r = (L.photos.find((p) => hit && p.i === hit.i && p.rect.x === hit.rect.x && p.rect.y === hit.rect.y) || L.photos.find((p) => p.i === cur)).rect;
    return { w: r.w, h: r.h, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
  };
  const crop = () => cropOf(it(), format, win());
  const whole = () => full && doc().fit === 'all'; // الصورة كلها ظاهرة، فلا قص
  const draw = () => {
    if (mini) { if (im) cardCanvas(it(), im, width, cv); return; }
    lay();
    const pics = new Map(small); if (im) pics.set(it().id, im);
    if (full && !im) return;
    pageCanvas(L, items, pics, format, width, cv, collage && L.photos.some((p) => p.i !== cur) ? cur : null);
  };
  async function loadPage() {
    if (!collage) return;
    const ids = page().map((i) => items[i].id);
    for (const id of [...small.keys()]) if (!ids.includes(id)) small.delete(id);
    for (const id of ids) {
      if (small.has(id)) continue;
      try {
        const m = await image(id), k = Math.min(1, 1100 / Math.max(m.width, m.height)), c = document.createElement('canvas');
        c.width = m.width * k; c.height = m.height * k; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, c.width, c.height);
        if (!cv.isConnected) return;
        small.set(id, c); paint();
      } catch { /* تظهر فارغة */ }
    }
  }
  const paint = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (cv.isConnected && items.length) draw(); }); };
  const change = (o) => { Object.assign(it(), o); persist(); paint(); };
  const move = (z, x, y) => {
    z = Math.min(ZMAX, Math.max(1, z));
    if (whole()) return;
    change(cropPatch(it(), format, win(), im, z, x, y));
    const s = $('#zoom'); if (s) { s.value = z * 100; $('#zv').textContent = Math.round(z * 100) + '%'; }
  };
  const fit = () => {
    const w = table.clientWidth - 40, h = table.clientHeight - 24;
    if (!mini) { lay(); width = Math.min(w / L.w, h / L.h) * L.w; return paint(); }
    const [cw, ch] = it().land ? [CARD.h, CARD.w] : [CARD.w, CARD.h];
    width = Math.min(w / cw, h / ch) * CARD.w; paint();
  };
  const ro = new ResizeObserver(fit); ro.observe(table);
  async function select(i) {
    cur = i; hit = null; im = small.get(it().id) || null; const n = ++load;
    $('#count').textContent = `صورة ${i + 1} من ${items.length}`;
    press(app, 'i', i); fit(); panel(); loadPage();
    $(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    try { const m = await image(it().id); if (n !== load) return; im = m; fit(); if (tool === 'look') panel(); } catch { if (n === load) toast('تعذّر فتح هذه الصورة'); }
  }
  function badges() {
    items.forEach((x, i) => { const n = mini || full ? x.n || 1 : 1, b = $(`[data-i="${i}"]`); b.dataset.copies = n > 1 ? '×' + n : ''; b.setAttribute('aria-label', `صورة ${i + 1}${n > 1 ? `، ${n} نسخ` : ''}`); });
  }
  function thumbs() {
    const row = $('.thumbs'), at = row.scrollLeft;
    row.innerHTML = items.map((_, i) => `<button type="button" data-i="${i}"><canvas></canvas></button>`).join('') + `<button type="button" id="more" aria-label="أضف صورًا">${icon('plus', 22)}</button>`;
    $('#more').onclick = pick; badges(); row.scrollLeft = at;
    for (const id of thumbCache.keys()) if (!items.some((x) => x.id === id)) thumbCache.delete(id);
    items.forEach((x, i) => { const c = thumbCache.get(x.id); if (c) $(`[data-i="${i}"] canvas`).replaceWith(c); });
    $$('[data-i]').forEach((b) => { b.onclick = () => tap(+b.dataset.i); });
    (async () => { for (const { id } of [...items]) { if (thumbCache.has(id)) continue; try { const c = document.createElement('canvas'); square(c, await image(id), 96); if (!cv.isConnected) return; const i = items.findIndex((x) => x.id === id); if (i < 0) continue; thumbCache.set(id, c); $(`[data-i="${i}"] canvas`).replaceWith(c); } catch { /* تظهر فارغة */ } } })();
  }
  /** ينقل صورة إلى موضع آخر، وتبقى الصورة المختارة مختارة. */
  function reorder(from, to) {
    if (to < 0 || to >= items.length || from === to) return;
    const id = it().id, [x] = items.splice(from, 1); items.splice(to, 0, x); persist();
    thumbs(); select(items.findIndex((q) => q.id === id));
  }
  // ضغطة مطوّلة ثم سحب باللمس، أو سحب مباشر بالفأرة. السحب السريع باللمس يبقى لتمرير الشريط.
  function sortable(row) {
    let d = null, block = false;
    const btns = () => $$('[data-i]', row);
    const begin = () => { d.on = true; swapping = false; closeTip?.(); row.classList.add('sorting'); d.el.classList.add('held'); d.raf = requestAnimationFrame(tick); };
    const render = () => {
      // الصفحة من اليمين إلى اليسار: التقدم في الترتيب يعني الحركة يساراً
      const dx = d.x - d.x0 + (row.scrollLeft - d.s0);
      d.to = Math.max(0, Math.min(items.length - 1, d.from + Math.round(-dx / THUMB)));
      btns().forEach((b, i) => {
        const shift = i > d.from && i <= d.to ? THUMB : i < d.from && i >= d.to ? -THUMB : 0;
        b.style.transform = i === d.from ? `translateX(${dx}px) scale(1.15)` : shift ? `translateX(${shift}px)` : '';
      });
    };
    const tick = () => { // تمرير تلقائي قرب الطرفين
      if (!d?.on) return;
      const r = row.getBoundingClientRect(), v = d.x < r.left + 44 ? -5 : d.x > r.right - 44 ? 5 : 0;
      if (v) row.scrollLeft += v;
      render(); d.raf = requestAnimationFrame(tick);
    };
    const end = (e, ok) => {
      if (!d || e.pointerId !== d.id) return;
      const { on, from, to, raf, timer } = d; clearTimeout(timer); cancelAnimationFrame(raf); d = null;
      if (!on) return;
      block = true; setTimeout(() => { block = false; }, 50);
      row.classList.remove('sorting'); btns().forEach((b) => { b.style.transform = ''; b.classList.remove('held'); });
      if (ok && to !== from) reorder(from, to);
    };
    row.onpointerdown = (e) => {
      const el = e.target.closest('[data-i]'); if (!el || d || items.length < 2 || e.button) return;
      d = { id: e.pointerId, el, from: +el.dataset.i, to: +el.dataset.i, x: e.clientX, x0: e.clientX, y0: e.clientY, s0: row.scrollLeft, mouse: e.pointerType === 'mouse' };
      if (!d.mouse) d.timer = setTimeout(begin, 280);
    };
    row.onpointermove = (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.x = e.clientX;
      if (d.on) return render();
      const far = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
      if (d.mouse && far > 5) { row.setPointerCapture(e.pointerId); begin(); } else if (!d.mouse && far > 9) { clearTimeout(d.timer); d = null; }
    };
    row.onpointerup = (e) => end(e, true);
    row.onpointercancel = (e) => end(e, false);
    row.oncontextmenu = (e) => e.preventDefault();
    row.addEventListener('touchmove', (e) => { if (d?.on) e.preventDefault(); }, { passive: false });
    row.addEventListener('click', (e) => { if (block) { block = false; e.preventDefault(); e.stopPropagation(); } }, true);
  }
  function tap(i) {
    if (!swapping) return select(i);
    swapping = false; closeTip?.();
    if (i !== cur) { [items[cur], items[i]] = [items[i], items[cur]]; persist(); thumbs(); }
    select(i);
  }
  const square = (c, m, s) => { const k = Math.max(s / m.width, s / m.height); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, (s - m.width * k) / 2, (s - m.height * k) / 2, m.width * k, m.height * k); return x; };
  const all = (keys, src = it(), get = (x) => Object.fromEntries(keys.map((k) => [k, x[k]])), put = (x, v) => Object.assign(x, v)) => {
    const old = new Map(items.map((x) => [x.id, get(x)])), val = get(src);
    items.forEach((x) => put(x, val)); persist();
    closeTip = toast('طُبّق على كل الصور', 'تراجع', () => { items.forEach((x) => { if (old.has(x.id)) put(x, old.get(x.id)); }); persist(); if (cv.isConnected) { badges(); panel(); paint(); } });
  };
  function remove() {
    const gone = items[cur], at = cur; items.splice(cur, 1); persist();
    // نحذف ملف الصورة عند التشغيل القادم حتى يعمل التراجع
    toast('حُذفت الصورة', 'تراجع', () => { items.splice(at, 0, gone); cur = at; persist(); go('edit'); });
    if (!items.length) return go('home');
    thumbs(); select(Math.min(at, items.length - 1));
  }
  // بعد إعادة رسم اللوحة يبقى التركيز على الزر نفسه
  const refocus = (v) => { panel(); const b = $(`[data-n="${v}"]`); (b.disabled ? $(`[data-n="${-v}"]`) : b).focus({ preventScroll: true }); };
  function panel() {
    swapping = false;
    const k = it(); press(app, 'tool', tool); opts.className = `opts ${tool}${mini ? '' : ' tall'}`;
    if (tool === 'grid') {
      const { collage: c } = doc(), t = templateFor(c.tpl, items.length), n = pagesOf(doc(), items.length).length;
      opts.innerHTML = `<div class="strip tpls">${TEMPLATES.filter((q) => q.strip || q.n <= items.length).map((q) => `<button type="button" data-tpl="${q.id}" aria-label="${q.name}">${tplIcon(q, c.land)}</button>`).join('')}</div>${t.strip ? '' : seg('land', [{ id: '1', name: 'ورقة عرضية' }, { id: '', name: 'ورقة طولية' }], c.land ? '1' : '', 'اتجاه الورقة')}<div class="count"><p class="dim">${t.name}، ${photosText(items.length)} على ${onSheets(n)}</p><b>النسخ</b>${stepper(c.copies, 'نسخ الورقة')}</div>`;
      press(opts, 'tpl', t.id);
      const on = $('.tpls [aria-pressed=true]'), row = $('.tpls'); row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - row.clientWidth / 2 + 33;
      const redo = (o) => { setCollage(o); hit = null; panel(); fit(); loadPage(); };
      $$('[data-n]').forEach((b) => { b.onclick = () => { setCollage({ copies: c.copies + +b.dataset.n }); refocus(b.dataset.n); }; });
      $$('[data-tpl]').forEach((b) => { b.onclick = () => redo({ tpl: b.dataset.tpl }); });
      $$('[data-seg=land] button').forEach((b) => { b.onclick = () => redo({ land: !!b.dataset.v }); });
    } else if (tool === 'crop') {
      const z = mini ? k.z : crop().z, f = full && fullOf(k);
      opts.innerHTML = `${full ? seg('fit', [{ id: 'fill', name: 'املأ الورقة' }, { id: 'all', name: 'أظهر الصورة كلها' }], doc().fit, 'ملاءمة الصورة') : ''}${whole() ? '<p class="dim">تظهر الصورة دون أي قص، وقد يبقى هامش فارغ حولها. يُطبّق على كل الصور.</p>' : `<label for="zoom"><span>التكبير</span><output id="zv" dir="ltr">${Math.round(z * 100)}%</output></label><input id="zoom" type="range" min="100" max="${ZMAX * 100}" value="${z * 100}">`}<div class="three">${collage ? `<button type="button" class="soft" id="swap"${items.length < 2 ? ' disabled' : ''}>بدّل المكان</button>` : `<button type="button" class="soft" id="turn">${mini ? (k.land ? 'بطاقة طولية' : 'بطاقة عرضية') : f.land ? 'ورقة طولية' : 'ورقة عرضية'}</button>`}<button type="button" class="soft" id="reset">إعادة الضبط</button><button type="button" class="soft" id="del">حذف الصورة</button></div>${collage ? '<p class="dim">اضغط أي صورة في الورقة لتختارها، ثم اسحبها لضبط موضعها.</p>' : ''}`;
      if ($('#zoom')) $('#zoom').oninput = (e) => { if (im) { const c = crop(); move(e.target.value / 100, c.x, c.y); } };
      if (collage) $('#swap').onclick = () => {
        const set = (on) => { swapping = on; $('#swap')?.setAttribute('aria-pressed', String(on)); };
        set(!swapping); closeTip?.();
        if (swapping) closeTip = toast('اضغط الصورة التي تريد التبديل معها', 'إلغاء', () => set(false));
      };
      else $('#turn').onclick = () => { change(mini ? { land: !k.land, z: 1, x: 0, y: 0 } : { full: { ...k.full, land: !f.land, z: 1, x: 0, y: 0 } }); fit(); panel(); };
      $$('[data-seg=fit] button').forEach((b) => { b.onclick = () => { store.set('fit', b.dataset.v); panel(); paint(); }; });
      $('#reset').onclick = () => im && move(1, 0, 0);
      $('#del').onclick = remove;
    } else if (tool === 'copies') {
      const n = k.n || 1, total = copiesOf(items).reduce((a, b) => a + b, 0), one = items.length < 2 ? ' disabled' : '';
      opts.innerHTML = `<div class="count"><p><b>نسخ هذه الصورة</b><small>${mini ? cardsText(total) + ' على ' : ''}${mini ? onSheets(pagesOf(doc(), copiesOf(items)).length) : sheetsText(total)}</small></p>${stepper(n, 'نسخ هذه الصورة')}</div><div class="three"><button type="button" class="soft" id="prev"${cur ? '' : ' disabled'}>قدّمها</button><button type="button" class="soft" id="later"${cur < items.length - 1 ? '' : ' disabled'}>أخّرها</button><button type="button" class="soft" id="all"${one}>النسخ للكل</button></div>${items.length > 1 ? '<p class="dim">للترتيب: اضغط مطوّلًا على صورة مصغّرة واسحبها.</p>' : ''}`;
      $$('[data-n]').forEach((b) => { b.onclick = () => { change({ n: n + +b.dataset.n }); badges(); refocus(b.dataset.n); }; });
      $('#prev').onclick = () => { reorder(cur, cur - 1); ($('#prev').disabled ? $('#later') : $('#prev')).focus({ preventScroll: true }); };
      $('#later').onclick = () => { reorder(cur, cur + 1); ($('#later').disabled ? $('#prev') : $('#later')).focus({ preventScroll: true }); };
      $('#all').onclick = () => { all(['n']); badges(); panel(); };
    } else if (tool === 'look') {
      opts.innerHTML = `<div class="strip">${LOOKS.map((l) => `<button type="button" data-look="${l.id}"><canvas></canvas>${l.name}</button>`).join('')}</div><div class="line"><label for="amt">الشدة</label><input id="amt" type="range" min="0" max="100" value="${k.amt}"><button type="button" class="soft" id="all">تطبيق على الكل</button></div>${collage ? '<p class="dim">يتغيّر طابع الصورة المختارة فقط.</p>' : ''}`;
      press(opts, 'look', k.look);
      if (im) LOOKS.forEach((l) => { const x = square($(`[data-look=${l.id}] canvas`), im, 132); x.putImageData(applyLook(x.getImageData(0, 0, 132, 132), l.id, 1), 0, 0); });
      $$('[data-look]').forEach((b) => { b.onclick = () => { change({ look: b.dataset.look }); press(opts, 'look', b.dataset.look); }; });
      $('#amt').oninput = (e) => change({ amt: +e.target.value });
      $('#all').onclick = () => all(['look', 'amt']);
    } else if (tool === 'frame') {
      const c = doc().collage, val = mini ? k.frame : full ? fullOf(k).frame : c.bg;
      opts.innerHTML = `<div class="frames">${[...(full ? [{ id: 'none', name: 'بلا' }] : []), ...FRAMES].map((f) => `<button type="button" data-frame="${f.id}"><i class="f-${f.id}"></i>${f.name}</button>`).join('')}</div>${collage ? `<div class="two"><div><h3>المسافة</h3>${seg('gap', [{ id: '0', name: 'بلا' }, { id: '3', name: 'رفيعة' }, { id: '6', name: 'عريضة' }], String(c.gap), 'المسافة بين الصور')}</div><div><h3>الزوايا</h3>${seg('round', [{ id: '0', name: 'حادة' }, { id: '3', name: 'دائرية' }], String(c.round), 'زوايا الصور')}</div></div>` : '<button type="button" class="soft" id="all">تطبيق على الكل</button>'}`;
      press(opts, 'frame', val);
      $$('[data-frame]').forEach((b) => {
        b.onclick = () => {
          const v = b.dataset.frame; press(opts, 'frame', v);
          if (mini) change({ frame: v }); else if (full) change({ full: { ...it().full, frame: v } }); else { setCollage({ bg: v }); paint(); }
        };
      });
      for (const s of ['gap', 'round']) $$(`[data-seg=${s}] button`).forEach((b) => { b.onclick = () => { setCollage({ [s]: +b.dataset.v }); press($(`[data-seg=${s}]`), 'v', b.dataset.v); paint(); }; });
      if (mini) $('#all').onclick = () => all(['frame']);
      if (full) $('#all').onclick = () => all([], it(), (x) => fullOf(x).frame, (x, frame) => { x.full = { ...x.full, frame }; });
    } else {
      const k = collage ? doc().collage : { ...it(), ...(full ? { cal: fullOf(it()).cal } : {}) };
      const change2 = (o) => { if (collage) { setCollage(o); paint(); } else change(full && 'cal' in o ? { full: { ...it().full, cal: o.cal } } : o); };
      opts.innerHTML = `<div class="pair"><div><label for="cap">${collage ? 'عبارة أسفل الورقة' : 'عبارة أسفل الصورة'}</label><input id="cap" type="text" maxlength="${mini ? 28 : 40}" enterkeyhint="done" autocomplete="off" placeholder="مثال: أول يوم مدرسة"></div><div><label for="date">التاريخ</label><input id="date" type="date"></div></div>${seg('font', FONTS, k.font || 'ruqaa', 'خط العبارة')}${seg('cal', CALS, k.cal, 'التقويم')}`;
      const cap = $('#cap'), date = $('#date'); cap.value = k.cap; date.value = k.date; date.disabled = !k.cal;
      cap.oninput = () => change2({ cap: cap.value });
      cap.onkeydown = (e) => { if (e.key === 'Enter') cap.blur(); };
      date.onchange = () => { if (date.value) change2({ date: date.value }); else date.value = k.date; };
      $$('[data-seg=font] button').forEach((b) => {
        b.onclick = () => {
          const src = it();
          // الصور القادمة تبدأ بآخر خط اختاره المستخدم
          change2({ font: b.dataset.v }); if (!collage) store.set('font', b.dataset.v); press($('[data-seg=font]'), 'v', b.dataset.v);
          if (!collage && items.some((x) => (x.font || 'ruqaa') !== b.dataset.v)) closeTip = toast('تغيّر خط هذه الصورة', 'تطبيق على الكل', () => { all(['font'], src); panel(); paint(); });
        };
      });
      $$('[data-seg=cal] button').forEach((b) => { b.onclick = () => { change2({ cal: b.dataset.v }); press($('[data-seg=cal]'), 'v', b.dataset.v); date.disabled = !b.dataset.v; }; });
    }
  }
  $$('[data-seg=format] button').forEach((b) => {
    b.onclick = () => {
      const v = b.dataset.v; if (v === format) return;
      store.set('format', v); tool = v === 'collage' ? 'grid' : 'crop'; go('edit'); $(`[data-seg=format] [data-v=${v}]`)?.focus({ preventScroll: true });
    };
  });
  $$('[data-tool]').forEach((b) => { b.onclick = () => { tool = b.dataset.tool; panel(); }; });

  // سحب بإصبع، وتكبير بإصبعين
  const pts = new Map(); let base = null;
  const start = () => {
    const p = [...pts.values()]; if (!p.length || !im) { base = null; return; }
    const k = crop();
    base = { cx: p.reduce((s, q) => s + q.x, 0) / p.length, cy: p.reduce((s, q) => s + q.y, 0) / p.length, d: p[1] ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, z: k.z, x: k.x, y: k.y };
  };
  const pick2 = (e) => {
    const r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * L.w, y = ((e.clientY - r.top) / r.height) * L.h;
    const p = L.photos.find(({ rect: q }) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
    if (!p) return false;
    if (swapping || p.i !== cur) { const was = swapping; tap(p.i); if (was) return false; }
    hit = L.photos.find((q) => q.i === cur && q.rect.x === p.rect.x && q.rect.y === p.rect.y) || null;
    return true;
  };
  cv.onpointerdown = (e) => { if (collage && !pts.size && !pick2(e)) return; if (!im || pts.size > 1) return; cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start(); };
  cv.onpointermove = (e) => {
    if (!pts.has(e.pointerId) || !base) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()], mm = (mini ? CARD.w : L.w) / width, r = cv.getBoundingClientRect(), v = win();
    const cx = p.reduce((s, q) => s + q.x, 0) / p.length, cy = p.reduce((s, q) => s + q.y, 0) / p.length;
    const z = Math.min(ZMAX, Math.max(1, base.d && p[1] ? base.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / base.d : base.z)), q = z / base.z;
    // نثبّت النقطة الواقعة بين الإصبعين. مركز النافذة بإحداثيات الشاشة:
    const wx = r.left + v.cx / mm, wy = r.top + v.cy / mm;
    move(z, (cx - wx) * mm - ((base.cx - wx) * mm - base.x) * q, (cy - wy) * mm - ((base.cy - wy) * mm - base.y) * q);
  };
  cv.onpointerup = cv.onpointercancel = (e) => { pts.delete(e.pointerId); start(); };
  cv.addEventListener('wheel', (e) => { e.preventDefault(); if (im) { const c = crop(); move(c.z * Math.exp(-e.deltaY / 400), c.x, c.y); } }, { passive: false });
  cv.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d && im) { e.preventDefault(); const c = crop(); move(c.z, c.x + d[0], c.y + d[1]); } };
  leave = () => { ro.disconnect(); closeTip?.(); };
  fontsReady().then(paint); sortable($('.thumbs')); thumbs(); select(cur);
}

// ---------- الطباعة
function print() {
  if (!items.length) return go('home');
  const n = items.length, d = doc(), mini = d.format === 'mini', copies = copiesOf(items), total = copies.reduce((a, b) => a + b, 0), plan = () => pagesOf(d, copies, store.get('odd')), pages = plan().length, odd = mini && total % 2 === 1, c = store.cal();
  // الأوراق المتطابقة تُرسم مرة واحدة وتُعرض مع عددها، ويبقى لكل نسخة ملفها
  const same = plan().map((p, i, a) => a.findIndex((q) => q.join() === p.join())), times = (i) => same.filter((s) => s === i).length;
  const lays = mini ? [] : plan().map((p) => pageLayout(d, items, p)), cuts = mini || lays.some((l) => l.cuts.length);
  app.innerHTML = `<div class="print"><header><a href="#edit" aria-label="رجوع">${icon('back')}</a><h1>معاينة الطباعة</h1><span></span></header>
<main><p class="dim">${mini && total > n ? cardsText(total) : photosText(n)} على ${onSheets(pages)} من <bdi>RP-108</bdi></p>${plan().map((_, i) => (same[i] !== i ? '' : `<div class="sheet slot${lays[i] && !lays[i].land ? ' up' : ''}" data-p="${i}"${times(i) > 1 ? ` data-copies="×${times(i)}"` : ''}></div>`)).join('')}</main>
<footer>${odd ? seg('odd', [{ id: 'repeat', name: 'كرّر الصورة الأخيرة' }, { id: 'blank', name: 'اترك مكانها فارغًا' }], store.get('odd'), 'المكان المتبقي') : ''}
${cuts ? '<button type="button" class="switch" role="switch">علامات القص<i></i></button>' : ''}
<a class="calrow" href="#calibrate"><span>${c?.ok ? (mini ? 'مقاس البطاقة <bdi>54 × 86</bdi> ملم' : 'مقاس الورقة <bdi>100 × 148</bdi> ملم') : c ? 'لم تتحقق من المعايرة بعد' : mini ? 'لم تُعاير الطابعة، فالمقاس غير مضمون' : 'قد تقص الطابعة جزءًا من الحواف'}</span><b>${c?.ok ? 'مراجعة المعايرة' : c ? 'أكملها الآن' : 'عايرها الآن'}</b></a>
<button type="button" class="main" id="save" disabled></button><button type="button" class="link">لم يظهر خيار الحفظ؟</button></footer></div>`;
  let files = [], run = 0;
  const saveBtn = $('#save'), sw = $('.switch');
  const label = pages === 1 ? 'احفظ الورقة في الصور' : pages === 2 ? 'احفظ الورقتين في الصور' : `احفظ ${sheetsText(pages)} في الصور`;
  const show = (el, p) => { el.setAttribute('role', 'img'); el.setAttribute('aria-label', `الورقة ${p + 1}${times(p) > 1 ? `، ${times(p)} نسخ` : ''}`); $(`.slot[data-p="${p}"]`).replaceChildren(el); };
  const fileName = (p) => `MiniPrint-${today()}-${p + 1}.png`;
  const png = async (canvas, p) => { const f = new File([await canvasToPng(canvas)], fileName(p), { type: 'image/png' }); canvas.width = 0; return f; };
  async function build() {
    const r = ++run; files = []; saveBtn.disabled = true; saveBtn.textContent = 'تجهيز الأوراق…';
    sw?.setAttribute('aria-checked', String(store.get('marks')));
    await fontsReady();
    const out = [];
    try {
      for (let p = 0; p < pages; p++) {
        if (same[p] !== p) { out.push(new File([out[same[p]]], fileName(p), { type: 'image/png' })); continue; }
        if (!mini) {
          const file = await pageSheet(lays[p], items, image, d.format, store.calOrNone(), store.get('marks'));
          if (r !== run || !saveBtn.isConnected) return;
          show(paperPreview(file, store.calOrNone(), !lays[p].land), p);
          out.push(await png(file, p)); continue;
        }
        const pair = plan()[p].map((i) => (i === null ? null : items[i])), cards = [];
        for (const it of pair) cards.push(it && { item: it, image: await image(it.id) });
        if (r !== run || !saveBtn.isConnected) return;
        // المعاينة هي الورقة كما ستخرج من الطابعة، والملف يحمل التعويض
        const view = photoSheet(cards, undefined, store.get('marks'));
        const small = document.createElement('canvas'); small.width = 1050; small.height = Math.round(1050 * SHEET.h / SHEET.w);
        const x = small.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(view, 0, 0, small.width, small.height); view.width = 0;
        show(small, p);
        const full = photoSheet(cards, store.calOrNone(), store.get('marks'));
        out.push(await png(full, p));
      }
    } catch { if (r === run) { saveBtn.textContent = 'تعذّر تجهيز الأوراق'; toast('تعذّر تجهيز الأوراق. جرّب عددًا أقل من الصور'); } return; }
    if (r !== run) return;
    files = out; saveBtn.disabled = false; saveBtn.innerHTML = icon('save') + label;
  }
  const done = async (ok) => {
    if (!ok) return;
    const how = { photos: ['افتح الورقة في تطبيق الصور', 'اختر مشاركة، ثم طباعة'], canon: ['افتح تطبيق Canon واختر الورقة'], card: ['انقل الأوراق إلى بطاقة الذاكرة وأدخلها في الطابعة'] }[store.get('path')];
    const v = await sheet(`<h2>${pages === 1 ? 'الورقة جاهزة' : pages === 2 ? 'الورقتان جاهزتان' : 'الأوراق جاهزة'} للطباعة</h2><ol>${[...how, 'استخدم إعدادات ورقة المعايرة نفسها', 'اطبع نسخة واحدة من كل ورقة'].map((s) => `<li>${s}</li>`).join('')}</ol><button class="main" value="ok">فهمت</button><button class="soft" value="clear">أنهِ الدفعة واحذف صورها من التطبيق</button>`);
    if (v === 'clear') { store.dropPhotos(items.map((i) => i.id)).catch(() => {}); items = []; newBatch(); cache.clear(); await flush(); go('home'); }
  };
  saveBtn.onclick = async () => done(files.length && await saveImages(files));
  $('.link').onclick = async () => done(files.length && await saveByHand(files));
  if (sw) sw.onclick = () => { store.set('marks', !store.get('marks')); build(); };
  $$('[data-seg=odd] button').forEach((b) => { b.onclick = () => { store.set('odd', b.dataset.v); press(app, 'v', b.dataset.v); build(); }; });
  leave = () => { run++; };
  build();
}

// ---------- التنقل
function route() {
  leave?.(); leave = null; scrollTo(0, 0);
  ({ edit, print, calibrate: () => calibrateScreen(app, go) }[location.hash.slice(1)] || home)();
}
addEventListener('hashchange', route);
(async () => {
  try {
    items = await store.loadItems();
    const keep = new Set(items.map((i) => i.id)), ids = await store.photoIds();
    items = items.filter((i) => ids.includes(i.id));
    const orphans = ids.filter((i) => !keep.has(i)); if (orphans.length) await store.dropPhotos(orphans);
  } catch { toast('التخزين غير متاح. لن تُحفظ دفعتك بعد إغلاق التطبيق'); }
  route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
