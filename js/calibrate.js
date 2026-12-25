import { NO_CAL, STEP, MAX_CROP, uncorrected, visible, refine, SHEET } from './geometry.js';
import { testSheet, checkSheet, fontsReady } from './render.js';
import { canvasToPng } from './png.js';
import * as store from './store.js';
import { $, $$, icon, seg, press, saveImages, saveByHand, toast } from './ui.js';

const EDGES = [['r', 'اليمنى'], ['l', 'اليسرى'], ['t', 'العليا'], ['b', 'السفلى']];
const STEPS = [{ id: 1, name: 'الطباعة' }, { id: 2, name: 'القياس' }, { id: 3, name: 'التحقق' }];
let step = 1, draft, diff = 0;

export function calibrateScreen(root, go) {
  const saved = store.cal();
  if (saved && !saved.ok && step === 1) step = 3; // نكمل من حيث توقف المستخدم
  draft = saved ? { ...saved } : { ...NO_CAL, l: 3, r: 3, t: 3, b: 3, touched: false };
  let file = null, seq = 0;

  // نجهّز الملف مسبقاً: Safari يرفض المشاركة إن تأخرت عن الضغطة.
  async function prepare(make, name, thumb) {
    const n = ++seq, btn = $('.main', root);
    file = null; btn.disabled = true;
    await fontsReady();
    const c = make();
    const blob = await canvasToPng(c).catch(() => null);
    if (n !== seq || !btn.isConnected) return;
    if (!blob) return toast('تعذّر تجهيز الورقة. أغلق التطبيقات الأخرى وحاول مجدداً');
    file = new File([blob], name, { type: 'image/png' });
    if (thumb) { c.className = 'sheet'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'معاينة الورقة'); $('.stage', root).replaceChildren(c); }
    btn.disabled = false;
  }
  function draw() {
    const pathSeg = seg('path', store.PATHS, store.get('path'), 'طريقة الطباعة');
    const bodies = {
      1: `<div class="stage"></div><h2>اطبع ورقة الاختبار</h2>
<p>الطابعة تكبّر الصورة قليلًا وتقص أطرافها. تقيس هذه الورقة المقدار، وتحتاجها مرة واحدة لكل طريقة طباعة.</p>
<h3>من أين ستطبع دائمًا؟</h3>${pathSeg}<p class="dim how"></p>`,
      2: `<h2>ما رقم أول عمود لا يلمس الحافة؟</h2><p class="dim">انظر إلى الورقة المطبوعة، وأدخل الرقم عند كل حافة.</p>
<svg class="sheet zoomed" viewBox="0 0 74 27" role="img" aria-label="مثال: الأعمدة الأولى تلمس الحافة، وأول عمود بينه وبين الحافة فراغ هو المطلوب"></svg>
<div class="edges">${EDGES.map(([k, n]) => `<div role="group" aria-label="الحافة ${n}"><span>${n}</span><div><button type="button" data-k="${k}" data-d="1" aria-label="زيادة">+</button><output data-out="${k}"></output><button type="button" data-k="${k}" data-d="-1" aria-label="إنقاص">−</button></div></div>`).join('')}</div>
<p class="result" aria-live="polite"></p>`,
      3: `<div class="desk" aria-hidden="true"><i></i><b><u></u><s></s><s></s></b></div><h2>ضع بطاقتك البنكية عليها</h2>
<p>إن ظهر خط المستطيل حول البطاقة بالتساوي، فالمعايرة صحيحة.</p>
<div class="two"><button type="button" class="soft" data-off="1">المطبوع أكبر</button><button type="button" class="soft" data-off="-1">المطبوع أصغر</button></div>
<div class="fix" hidden><p>كم الفرق على الضلع الطويل؟</p><div class="stepper"><button type="button" data-f="1" aria-label="زيادة">+</button><output></output><button type="button" data-f="-1" aria-label="إنقاص">−</button></div></div>`,
    };
    const main = { 1: `${icon('save')}احفظ ورقة الاختبار`, 2: `${icon('save')}احفظ ورقة التحقق`, 3: 'المقاس مطابق' }[step];
    root.innerHTML = `<header><a href="#home" aria-label="رجوع">${icon('back')}</a><h1>معايرة الطابعة</h1><span></span></header>
<main class="cal">${seg('step', STEPS, step, 'خطوات المعايرة').replace('class="seg"', 'class="seg dark"').replaceAll('data-v=', 'data-step=')}${bodies[step]}</main>
<footer><button type="button" class="main">${main}</button>${step < 3 ? '<button type="button" class="link">لم يظهر خيار الحفظ؟</button>' : ''}</footer>`;
    press(root, 'step', step);
    $$('[data-step]', root).forEach((b) => { b.onclick = () => { step = +b.dataset.step; draw(); }; });
    const after = (ok) => { if (ok) { if (step === 2) commit(); step++; draw(); } };
    if (step < 3) {
      $('.main', root).onclick = async () => { if (file) after(await saveImages([file])); };
      $('.link', root).onclick = async () => { if (file) after(await saveByHand([file])); };
    }
    if (step === 1) drawPrint(); else if (step === 2) drawMeasure(); else drawCheck();
  }
  const commit = () => store.setCal({ l: draft.l, r: draft.r, t: draft.t, b: draft.b, fine: draft.fine, ok: false });

  function drawPrint() {
    const how = () => {
      $('.how', root).textContent = { photos: 'الصور ← مشاركة ← طباعة، بورق بطاقة بريدية بلا حدود.', canon: 'اختر حجم البطاقة البريدية بلا حدود، ودون قص إضافي.', card: 'انقل الملف كما هو، واختر الطباعة بلا حدود من شاشة الطابعة.' }[store.get('path')];
    };
    how();
    $$('[data-seg=path] button', root).forEach((b) => {
      b.onclick = () => {
        store.set('path', b.dataset.v); press($('[data-seg=path]', root), 'v', b.dataset.v); how();
        const s = store.cal(); draft = s ? { ...s } : { ...NO_CAL, l: 3, r: 3, t: 3, b: 3 };
      };
    });
    prepare(testSheet, 'MiniPrint-test.png', true);
  }
  function drawMeasure() {
    const show = () => {
      EDGES.forEach(([k]) => { $(`[data-out=${k}]`, root).textContent = draft[k].toFixed(1); });
      const u = uncorrected(draft);
      $('.result', root).innerHTML = `دون معايرة تُطبع البطاقة <bdi>${u.w.toFixed(1)} × ${u.h.toFixed(1)}</bdi> ملم. سنعوّض الفرق ليصبح مقاسها <bdi>54 × 86</bdi>.`;
      prepare(() => checkSheet(draft), 'MiniPrint-check.png');
    };
    const pic = $('svg.zoomed', root), hit = 3;
    pic.innerHTML = '<rect width="74" height="27" fill="#f3e3d3"/>' + Array.from({ length: 10 }, (_, i) => {
      const n = (i + 1) * STEP, gap = Math.max(0, n - 2.8) * 2.2, on = n === hit;
      return `<rect x="${3 + i * 7}" y="${gap}" width="5" height="${15 - gap}" fill="${on ? '#c8322b' : '#1f1c22'}"/><text x="${5.5 + i * 7}" y="20.5" fill="${on ? '#c8322b' : '#1f1c22'}">${n}</text>${on ? `<rect x="${2 + i * 7}" y="16.6" width="7" height="6" rx="2" fill="none" stroke="#c8322b" stroke-width=".5"/>` : ''}`;
    }).join('');
    let t;
    $$('[data-k]', root).forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.k; draft[k] = Math.min(MAX_CROP, Math.max(0, draft[k] + STEP * b.dataset.d));
        draft.fine = 1; $(`[data-out=${k}]`, root).textContent = draft[k].toFixed(1);
        $('.main', root).disabled = true; clearTimeout(t); t = setTimeout(() => $('.result', root) && show(), 200);
      };
    });
    show();
  }
  function drawCheck() {
    if (!store.cal()) { step = 2; toast('أدخل أرقام القياس أولًا'); return draw(); }
    let fixing = false;
    const main = $('.main', root);
    const show = () => {
      $('.fix output', root).textContent = `${Math.abs(diff).toFixed(1)} ملم`;
      prepare(() => checkSheet({ ...draft, fine: refine(draft.fine, diff) }), 'MiniPrint-check.png');
    };
    $$('[data-off]', root).forEach((b) => {
      b.onclick = () => {
        fixing = true; diff = b.dataset.off * .5; $('.fix', root).hidden = false;
        $$('[data-off]', root).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
        main.innerHTML = icon('save') + 'احفظ ورقة تحقق جديدة'; show();
        $('.fix', root).scrollIntoView({ block: 'nearest' });
      };
    });
    $$('[data-f]', root).forEach((b) => {
      b.onclick = () => { const s = Math.sign(diff); diff = s * Math.min(6, Math.max(.5, Math.abs(diff) + .5 * b.dataset.f)); show(); };
    });
    main.onclick = async () => {
      if (!fixing) { store.setCal({ ...draft, ok: true }); step = 1; toast('تمت معايرة الطابعة'); return go('home'); }
      if (file && await saveImages([file])) { draft.fine = refine(draft.fine, diff); commit(); draw(); }
    };
  }
  draw();
}
