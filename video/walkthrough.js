// Slotwise walkthrough film. One paused GSAP timeline, seeked frame by frame by
// render.mjs, so every frame is deterministic. Scene start times come from the
// voiceover (timing.json), so each scene cuts on its narration line.
import { SLOTS, deliveryFee, isPeak, ridersFree } from '../shared/model.js';

const gsap = window.gsap;
const T = await (await fetch('./timing.json')).json();
const OUT = 'expo.out'; // ≈ cubic-bezier(0.16, 1, 0.3, 1)
const TILT = 'sine.inOut';
const tl = gsap.timeline({ paused: true });
const cues = []; // sound cues, read by render.mjs for the sound design
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const scenesEl = $('#scenes');

// Scene windows: each starts a beat before its narration line.
const LEAD = 0.18;
const start = (k) => (k === 'a' ? 0 : Math.max(0, T[k] - LEAD));
const W = {
  s1: [0, start('c')],
  s2: [start('c'), start('d')],
  s3: [start('d'), start('e')],
  s5: [start('e'), start('f')],
  s6: [start('f'), start('g')],
  s8: [start('g'), start('g') + 1.15],
  s9: [start('g') + 1.15, start('h')],
  s11: [start('h'), start('i')],
  s13: [start('i'), start('j')],
  s14: [start('j'), start('k')],
  s15: [start('k'), start('k') + 1.45],
  s16: [start('k') + 1.45, start('l')],
  s19: [start('l'), T.end],
};

// ---------- helpers ----------
const HAND = `<svg viewBox="0 0 56 64" width="58" height="66"><path d="M20 4c-3 0-5 2.2-5 5v24.5l-3.6-3.4c-2.2-2-5.6-1.9-7.5.3-1.8 2-1.7 5 .2 6.9L17 50.5C20.6 55.3 25.4 58 31 58h4c9.4 0 17-7.6 17-17V27c0-2.8-2.2-5-5-5-1 0-1.9.3-2.7.8C43.6 20.6 41.5 19 39 19c-1.2 0-2.3.4-3.2 1-.9-2-2.9-3.4-5.3-3.4-1.1 0-2.1.3-3 .8V9c0-2.8-2.2-5-5-5z" fill="#fff" stroke="#14111f" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
const CLOCK = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="none" stroke="#fff" stroke-width="9"/><path d="M50 26v26l16 11" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const RIDER = `<svg viewBox="0 0 64 64"><circle cx="18" cy="46" r="9" fill="none" stroke="currentColor" stroke-width="4"/><circle cx="48" cy="46" r="9" fill="none" stroke="currentColor" stroke-width="4"/><path d="M18 46h16l8-16h-10M42 30l6 16M30 22h8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="34" cy="12" r="5" fill="currentColor"/></svg>`;

function addScene(id, html, cls = '') {
  const s = document.createElement('section');
  s.className = `scene ${cls}`;
  s.id = id;
  s.innerHTML = html;
  scenesEl.appendChild(s);
  return s;
}

function cut(id) {
  const [a, b] = W[id];
  tl.set(`#${id}`, { autoAlpha: 1 }, a);
  tl.set(`#${id}`, { autoAlpha: 0 }, b);
  cues.push({ t: a, type: 'cut' });
}

// Words build from blur.
function blurIn(targets, t, { stagger = 0.06, dur = 0.7, y = 26 } = {}) {
  tl.fromTo(
    targets,
    { autoAlpha: 0, filter: 'blur(18px)', y },
    { autoAlpha: 1, filter: 'blur(0px)', y: 0, duration: dur, ease: OUT, stagger },
    t,
  );
}
function blurOut(targets, t, dur = 0.35) {
  tl.to(targets, { autoAlpha: 0, filter: 'blur(16px)', duration: dur, ease: 'power2.in' }, t);
}

// Glow: three blurred blobs at the bottom; colour shifts by section.
function glow(t, [c1, c2, c3], opacity = 0.75, dur = 0.8) {
  tl.to('#g1', { backgroundColor: c1, opacity, duration: dur, ease: TILT }, t);
  tl.to('#g2', { backgroundColor: c2, opacity: opacity * 0.9, duration: dur, ease: TILT }, t);
  tl.to('#g3', { backgroundColor: c3, opacity, duration: dur, ease: TILT }, t);
}

// Position of an element inside a positioned ancestor (ignores transforms).
function pos(el, root) {
  let x = 0;
  let y = 0;
  let n = el;
  while (n && n !== root) {
    x += n.offsetLeft;
    y += n.offsetTop;
    n = n.offsetParent;
  }
  return { x, y, cx: x + el.offsetWidth / 2, cy: y + el.offsetHeight / 2 };
}

function cursorIn(root) {
  const c = document.createElement('div');
  c.className = 'cursor';
  c.innerHTML = HAND;
  const r = document.createElement('div');
  r.className = 'ripple';
  root.append(r, c);
  return { c, r };
}
function move({ c }, from, to, t, dur = 0.55) {
  tl.fromTo(
    c,
    { x: from.x - 20, y: from.y - 5, autoAlpha: 1 },
    { x: to.x - 20, y: to.y - 5, duration: dur, ease: 'power3.inOut', immediateRender: false },
    t,
  );
}
function click({ c, r }, p, t) {
  tl.to(c, { scale: 0.84, duration: 0.08, transformOrigin: '20px 5px', ease: 'power2.out' }, t);
  tl.to(c, { scale: 1, duration: 0.22, ease: 'back.out(3)' }, t + 0.08);
  tl.fromTo(r, { x: p.x, y: p.y, scale: 0.3, autoAlpha: 0.9 }, { scale: 1.7, autoAlpha: 0, duration: 0.55, ease: OUT }, t);
  cues.push({ t, type: 'click' });
}
function count(el, from, to, t, dur, fmt) {
  const o = { v: from };
  tl.to(o, { v: to, duration: dur, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)) }, t);
  el.textContent = fmt(from);
}

// ---------- S1: 7 PM is chaos -> 3 PM is empty ----------
{
  const bars = [30, 42, 55, 70, 88, 100, 92, 76].map((h) => `<i style="height:${h}%"></i>`).join('');
  const wave = [10, 22, 14, 30, 18, 26, 12, 28, 16, 22, 10, 18].map((h) => `<i style="height:${h}px"></i>`).join('');
  const s = addScene(
    's1',
    `<div class="clutter">
      <div class="msg" style="left:120px;top:150px"><span class="av" style="--c:#f4511e">A</span><div><b>Arjun · rider</b><p>Stuck at my 3rd drop, running 25 min late…</p></div></div>
      <div class="msg" style="left:1380px;top:120px"><span class="av" style="--c:#7b4be8">N</span><div><b>Neha</b><p>Where's my order?? It said 7 PM</p></div></div>
      <div class="cal" style="left:1460px;top:640px"><b>7:00 PM</b><span>48 orders waiting</span><div class="bars">${bars}</div></div>
      <div class="voice" style="left:200px;top:720px"><span class="play">▶</span><div class="wave">${wave}</div><span>Rider · 0:12</span></div>
      <div class="tag hot" style="left:760px;top:180px">Surge pay ×1.6</div>
      <div class="tag warm" style="left:1100px;top:860px">Riders busy</div>
      <div class="msg" style="left:90px;top:430px;width:390px"><span class="av" style="--c:#2fa36b">K</span><div><b>Kabir · rider</b><p>Can't take more, 6 orders on me</p></div></div>
      <div class="msg" style="left:1450px;top:390px;width:380px"><span class="av" style="--c:#e0458f">R</span><div><b>Riya</b><p>Delivery slot full again 😩</p></div></div>
    </div>
    <div class="center"><div class="line" id="l1"><span class="w gray">7 PM</span> <span class="w r">is</span> <span class="w r">chaos.</span></div></div>
    <div class="center"><div class="line" id="l1b"><span class="w gray">3 PM</span> <span class="w r">is</span> <span class="w r">empty.</span></div></div>
    <div class="idle">${Array.from({ length: 7 }, () => `<div class="rider" style="color:#6f6c7e">${RIDER}</div>`).join('')}</div>`,
  );
  cut('s1');
  const items = $$('.clutter > *', s);
  items.forEach((el, i) => {
    const t0 = 0.05 + i * 0.07;
    tl.fromTo(el, { autoAlpha: 0, scale: 0.86, filter: 'blur(14px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: OUT }, t0);
    tl.to(el, { x: (i % 2 ? -1 : 1) * (26 + i * 5), y: (i % 3) * 10 - 12, duration: 2.6, ease: 'none' }, t0);
    cues.push({ t: t0 + 0.05, type: 'pop', soft: true });
  });
  const [l1w, l1b] = [$$('#l1 .w', s), $$('#l1b .w', s)];
  blurIn(l1w[0], 0.25);
  blurIn(l1w.slice(1), T.a + 0.75);
  tl.to(l1w[0], { color: '#f4f3f8', duration: 0.4 }, T.a + 0.75);
  // 3 PM: clutter clears, idle riders sit dim
  const tb = T.b - LEAD;
  tl.to(items, { autoAlpha: 0, scale: 1.18, filter: 'blur(20px)', duration: 0.45, ease: 'power2.in', stagger: 0.02 }, tb);
  blurOut(l1w, tb, 0.3);
  blurIn(l1b[0], tb + 0.2);
  blurIn(l1b.slice(1), tb + 0.55);
  tl.to(l1b[0], { color: '#f4f3f8', duration: 0.4 }, tb + 0.55);
  tl.fromTo($$('.rider', s), { autoAlpha: 0, y: 30 }, { autoAlpha: 0.9, y: 0, duration: 0.6, ease: OUT, stagger: 0.06 }, tb + 0.5);
  glow(0, ['#f4511e', '#e0458f', '#7b4be8'], 0.55);
  glow(tb, ['#2b2f6b', '#3a2a7a', '#22315e'], 0.45);
}

// ---------- S2: Can price move the rush? ----------
{
  const s = addScene('s2', `<div class="center"><div class="line" id="l2"><span class="w gray">Can</span> <span class="w r">price</span> <span class="w r">alone</span> <span class="w r grad">move the rush?</span></div></div>`);
  cut('s2');
  const [a] = W.s2;
  const w = $$('#l2 .w', s);
  blurIn(w[0], a + 0.1);
  blurIn(w.slice(1), a + 0.5, { stagger: 0.09 });
  tl.to(w[0], { color: '#f4f3f8', duration: 0.4 }, a + 0.5);
  glow(a + 0.5, ['#f4511e', '#c04bf2', '#ffb23f'], 0.85);
}

// ---------- S3: Meet Slotwise (white) ----------
{
  const s = addScene(
    's3',
    `<div class="topglow"></div>
     <div class="center"><div class="line" id="l3"><span class="w">Meet</span> <span class="w"><span class="mark" id="m3s" style="width:62px;height:62px;display:inline-block;vertical-align:-8px">${CLOCK}</span></span> <span class="w grad">Slotwise.</span></div></div>
     <div class="center"><div class="mark" id="m3">${CLOCK}</div></div>
     <div class="sub">A delivery-slot pricing experiment.</div>`,
  );
  cut('s3');
  const [a] = W.s3;
  const w = $$('#l3 .w', s);
  blurIn(w.slice(0, 2), a + 0.1, { stagger: 0.12 });
  blurIn(w[2], a + 0.55);
  // mark grows to the centre
  blurOut(w, a + 1.2, 0.3);
  tl.fromTo('#m3', { autoAlpha: 0, scale: 0.26, x: -40, y: 0 }, { autoAlpha: 1, scale: 1, x: 0, y: -60, duration: 0.9, ease: OUT }, a + 1.25);
  tl.to('#m3', { rotation: 6, duration: 1.4, ease: TILT }, a + 1.6);
  blurIn($('.sub', s), a + 1.7);
  tl.set('.g', { opacity: 0 }, a);
}

// ---------- S5: the flag ----------
{
  const s = addScene(
    's5',
    `<div class="persp"><div class="cam" id="c5">
      <div class="panel flagpanel" id="fp">
        <div class="crumb">Flagsmith · Slotwise · Development</div>
        <h3>Feature flag</h3>
        <div class="ftitle"><code>slot_pricing</code><span class="pill">Multivariate</span><span class="pill green">● Experiment running</span></div>
        <h4>Two versions</h4>
        <div class="fields">
          <div class="field"><label>Control</label><div class="input" id="fc"><code>flat</code><span>₹30 on every slot</span></div></div>
          <div class="field"><label>Variation</label><div class="input" id="fv"><code>load_priced</code><span>₹15 off-peak · ₹40 peak</span></div></div>
          <div class="field"><label>Split</label><div class="input"><span class="split"><i id="sp"></i></span><span>50 / 50</span></div></div>
          <div class="field"><label>Rollout</label><div class="input"><span>100% of shoppers</span></div></div>
        </div>
      </div>
    </div></div>`,
  );
  cut('s5');
  const [a, b] = W.s5;
  glow(a, ['#ffb23f', '#5b2bd6', '#f4511e'], 0.7, 0.01);
  tl.fromTo('#fp', { autoAlpha: 0, rotationX: 48, rotationZ: -9, y: 340, scale: 0.86 }, { autoAlpha: 1, rotationX: 16, rotationZ: -3, y: 0, scale: 1, duration: 1.1, ease: OUT }, a);
  tl.fromTo('#c5', { x: 60, rotationY: 6 }, { x: -60, rotationY: -4, duration: b - a, ease: TILT }, a);
  tl.to('#fp', { rotationX: 8, rotationZ: -1, duration: b - a - 1, ease: TILT }, a + 1.0);
  tl.to('#sp', { width: '50%', duration: 0.7, ease: OUT }, a + 1.1);
  tl.set('#fc', { attr: { class: 'input hl' } }, T.e + 1.6);
  tl.set('#fc', { attr: { class: 'input' } }, T.e + 2.6);
  tl.set('#fv', { attr: { class: 'input hl' } }, Math.min(b - 0.4, T.e + 2.6));
}

// ---------- S6: the slot picker (load_priced) ----------
{
  const cards = SLOTS.map((sl) => {
    const fee = deliveryFee('load_priced', sl);
    const peak = isPeak(sl);
    const icon = Number(sl.id.split('-')[0]) < 17 ? '☀️' : '🌙';
    return `<div class="card" data-id="${sl.id}"><div class="sel"></div><div class="t"><span>${sl.label}</span><span>${icon}</span></div>
      <div class="fee ${peak ? '' : 'cheap'}">₹${fee} delivery</div>
      <span class="chip ${peak ? 'busy' : 'free'}">${peak ? 'Riders busy' : `${ridersFree(sl)} riders free`}</span></div>`;
  }).join('');
  const s = addScene(
    's6',
    `<div class="persp"><div class="cam" id="c6">
      <div class="panel slotpanel" id="spnl">
        <div class="sp-head"><h3>Pick a delivery slot</h3><span class="pill orange">Variation · load_priced</span></div>
        <div class="hint">⚡ Delivery costs less when more riders are free</div>
        <div class="grid">${cards}</div>
        <div class="billrow" id="bill"><span>Delivery <b>₹15</b> · 3 – 5 PM</span><span>To pay <b>₹565</b></span></div>
      </div>
    </div></div>`,
  );
  cut('s6');
  const [a, b] = W.s6;
  const cam = $('#c6', s);
  const cardEls = $$('.card', s);
  tl.fromTo('#spnl', { autoAlpha: 0, y: 120, rotationX: 18 }, { autoAlpha: 1, y: 0, rotationX: 6, duration: 0.8, ease: OUT }, a);
  tl.fromTo(cardEls, { autoAlpha: 0, y: 30, filter: 'blur(10px)' }, { autoAlpha: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: OUT, stagger: 0.07 }, a + 0.2);
  tl.fromTo(cam, { scale: 1 }, { scale: 1.07, duration: b - a, ease: TILT }, a);
  const cur = cursorIn(cam);
  const target = pos($('.card[data-id="15-17"]', s), cam);
  move(cur, { x: 1500, y: 1000 }, { x: target.cx, y: target.cy }, a + 0.6, 0.6);
  const tc = a + 1.25;
  click(cur, { x: target.cx, y: target.cy }, tc);
  tl.to($('.card[data-id="15-17"] .sel', s), { autoAlpha: 1, duration: 0.2 }, tc);
  tl.fromTo('#bill', { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: OUT }, tc + 0.2);
  // "₹40 at peak": the busy chips pulse
  tl.to($$('.chip.busy', s), { scale: 1.12, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.out', stagger: 0.05 }, Math.min(b - 0.7, tc + 0.9));
}

// ---------- S8: Place order ----------
{
  const s = addScene('s8', `<div class="persp"><div class="cam" id="c8"><div class="halo"></div><div class="bigpill" id="bp">Place order</div><div class="under">Tomorrow, 3 – 5 PM · ₹565</div></div></div>`);
  cut('s8');
  const [a] = W.s8;
  const cam = $('#c8', s);
  tl.fromTo(cam, { scale: 0.94 }, { scale: 1.1, duration: 1.15, ease: 'power2.out' }, a);
  tl.fromTo('#bp', { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: OUT }, a);
  const cur = cursorIn(cam);
  move(cur, { x: 1300, y: 900 }, { x: 980, y: 560 }, a + 0.15, 0.4);
  click(cur, { x: 980, y: 560 }, a + 0.6);
  tl.to('#bp', { scale: 0.96, duration: 0.08 }, a + 0.6);
  tl.to('#bp', { scale: 1, duration: 0.3, ease: 'back.out(3)' }, a + 0.68);
  tl.to($('.halo', s), { opacity: 1, scale: 1.25, duration: 0.5, ease: OUT }, a + 0.62);
}

// ---------- S9: Every order is an event (real rows from the run) ----------
{
  const rows = [
    ['$flag_exposure', 'load_priced', 'sim_929afff3_2', '#7b4be8', '👁'],
    ['order_placed', 'value ₹73 · 11 AM – 1 PM', 'sim_929afff3_2', '#f4511e', '🛒'],
    ['offpeak_slot_chosen', '11 AM – 1 PM · fee ₹15', 'sim_929afff3_2', '#2fa36b', '☀️'],
    ['$flag_exposure', 'control', 'sim_929afff3_5', '#7b4be8', '👁'],
    ['order_placed', 'value ₹40 · 7 – 9 PM', 'sim_929afff3_5', '#f4511e', '🛒'],
    ['$flag_exposure', 'load_priced', 'sim_929afff3_0', '#7b4be8', '👁'],
  ];
  const s = addScene(
    's9',
    `<div class="left"><div class="line" id="l9" style="font-size:58px"><span class="w gray">Every</span> <span class="w gray">order</span> <span class="w r">is an</span> <span class="w r grad">event.</span></div></div>
     <div class="events">${rows
       .map(([e, d, id, c, ic]) => `<div class="ev"><span class="dot" style="background:${c}33">${ic}</span><div><code>${e}</code><small>${d}</small></div><span class="id mono">${id}</span></div>`)
       .join('')}</div>`,
  );
  cut('s9');
  const [a] = W.s9;
  glow(a, ['#ffb23f', '#5b2bd6', '#f4511e'], 0.7, 0.4);
  const w = $$('#l9 .w', s);
  blurIn(w.slice(0, 2), a + 0.05, { stagger: 0.08 });
  blurIn(w.slice(2), a + 0.45, { stagger: 0.08 });
  tl.to(w.slice(0, 2), { color: '#f4f3f8', duration: 0.4 }, a + 0.45);
  $$('.ev', s).forEach((el, i) => {
    const t0 = a + 0.4 + i * 0.16;
    tl.fromTo(el, { autoAlpha: 0, y: 40, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: OUT }, t0);
    cues.push({ t: t0, type: 'pop' });
  });
}

// ---------- S11: 820 simulated shoppers ----------
function phoneHTML(variant) {
  const lp = variant === 'load_priced';
  const slots = SLOTS.map((sl) => {
    const fee = deliveryFee(variant, sl);
    const peak = isPeak(sl);
    const icon = Number(sl.id.split('-')[0]) < 17 ? '☀️' : '🌙';
    return `<div class="p-slot"><b>${sl.label} ${icon}</b><span class="${lp && !peak ? 'c' : ''}">₹${fee} delivery</span>${lp ? `<em class="${peak ? 'b' : 'f'}">${peak ? 'Riders busy' : `${ridersFree(sl)} riders free`}</em>` : ''}</div>`;
  }).join('');
  return `<div class="p-hero"><small>Home › Demo address, Pune</small><h5>Checkout</h5></div>
    <div class="p-card"><h6>Pick a delivery slot</h6><div class="p-grid">${slots}</div></div>
    <div class="p-bar"><b>₹550</b><i>Pick a slot</i></div>`;
}
{
  const feed = [
    ['sim_929afff3_2', 'load_priced', 'Ordered 11 AM – 1 PM · off-peak ✓ · ₹73'],
    ['sim_929afff3_1', 'load_priced', 'Ordered 3 – 5 PM · off-peak ✓ · ₹73'],
    ['sim_929afff3_6', 'control', 'Left without ordering'],
    ['sim_929afff3_5', 'control', 'Ordered 7 – 9 PM · peak · ₹40'],
    ['sim_929afff3_0', 'load_priced', 'Ordered 5 – 7 PM · peak · ₹74'],
    ['sim_929afff3_3', 'control', 'Ordered 5 – 7 PM · peak · ₹64'],
    ['sim_929afff3_4', 'load_priced', 'Left without ordering'],
    ['sim_929afff3_7', 'control', 'Ordered 7 – 9 PM · peak · ₹40'],
    ['sim_929afff3_8', 'control', 'Ordered 1 – 3 PM · off-peak ✓ · ₹88'],
    ['sim_929afff3_9', 'load_priced', 'Ordered 3 – 5 PM · off-peak ✓ · ₹73'],
    ['sim_929afff3_14', 'load_priced', 'Ordered 7 – 9 PM · peak · ₹50'],
    ['sim_929afff3_12', 'control', 'Ordered 3 – 5 PM · off-peak ✓ · ₹88'],
  ];
  const s = addScene(
    's11',
    `<div class="persp"><div class="cam" id="c11">
      <div class="phone" id="ph1" style="left:250px;top:110px">${phoneHTML('flat')}</div>
      <div class="pill tagv" style="left:340px;top:60px">flat · ₹30 everywhere</div>
      <div class="phone" id="ph2" style="left:80px;top:560px;transform:scale(0.42)">${phoneHTML('load_priced')}</div>
      <div class="pill orange tagv" id="tg2" style="left:84px;top:930px;font-size:18px">load_priced</div>
      <div class="feed"><div class="feed-head"><b>Simulated shoppers</b><span class="counter" id="ctr">0</span></div>
        <div class="bwrap"><div class="bubbles" id="bubs">${feed
          .map(([id, v, out]) => `<div class="bub q"><code>${id}</code> → <b>${v === 'control' ? 'control (flat)' : 'load_priced'}</b></div><div class="bub a">${out}</div>`)
          .join('')}</div></div></div>
      <div class="note" style="left:860px;top:1010px">Simulated traffic through real Flagsmith bucketing · hypothetical orders</div>
    </div></div>`,
  );
  cut('s11');
  const [a, b] = W.s11;
  const D = b - a;
  glow(a, ['#5b2bd6', '#7b4be8', '#3a2a7a'], 0.55, 0.3);
  tl.fromTo('#ph1', { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: OUT }, a);
  tl.fromTo('#ph2', { autoAlpha: 0, x: -40, scale: 0.42 }, { autoAlpha: 1, x: 0, scale: 0.42, duration: 0.6, ease: OUT }, a + 0.25);
  tl.fromTo('.feed', { autoAlpha: 0, x: 80 }, { autoAlpha: 1, x: 0, duration: 0.7, ease: OUT }, a + 0.1);
  tl.fromTo('#c11', { scale: 1 }, { scale: 1.06, x: -40, duration: D * 0.45, ease: TILT }, a + 0.3);
  tl.fromTo('#bubs', { y: 0 }, { y: -720, duration: D * 0.55, ease: TILT }, a + D * 0.42);
  count($('#ctr', s), 0, 820, a + 0.3, D - 0.6, (v) => Math.round(v).toLocaleString('en-IN'));
}

// ---------- S13: Off-peak orders +83% ----------
{
  const s = addScene(
    's13',
    `<div class="persp"><div class="cam" id="c13"><div class="rep">
      <div class="panel card2" style="left:0;width:1040px;height:760px">
        <span class="pill green">Primary · winning</span>
        <h3>Off-peak slot chosen</h3>
        <div class="meta">820 simulated shoppers · Flagsmith Bayesian engine</div>
        <div class="barrow"><span>flat</span><div class="bar"><i id="b1" style="background:#6f6c7e"></i></div><b id="v1">23.3%</b></div>
        <div class="barrow"><span>load_priced</span><div class="bar"><i id="b2" style="background:linear-gradient(90deg,#ffb23f,#f4511e)"></i></div><b id="v2">42.6%</b></div>
        <div style="display:flex;align-items:flex-end;gap:30px;margin-top:40px">
          <div class="big" id="lift">+0.0%</div>
          <div style="font-size:22px;color:#a9a5bb;padding-bottom:12px">lift vs control<br/><b style="color:#3ddc97">&gt;99.9%</b> chance to beat it</div>
        </div>
        <div class="ci"><div class="axis"></div><div class="zero" style="left:14%"></div>
          <div class="range" id="ci1" style="left:31%;width:60%;background:linear-gradient(90deg,#3ddc97,#2fa36b)"></div>
          <div class="lbl" style="left:14%">0%</div><div class="lbl" style="left:31%">+44.9%</div><div class="lbl" style="left:91%">+121.2%</div></div>
      </div>
      <div class="shot" style="left:1100px;width:1180px"><img src="../docs/screenshots/flagsmith-experiment-analysis.png" alt=""/><span class="pill violet cap">In the Flagsmith dashboard</span></div>
    </div></div></div>`,
  );
  cut('s13');
  const [a, b] = W.s13;
  glow(a, ['#2fa36b', '#ffb23f', '#5b2bd6'], 0.6, 0.3);
  tl.fromTo($('.card2', s), { autoAlpha: 0, y: 160, rotationX: 14 }, { autoAlpha: 1, y: 0, rotationX: 0, duration: 0.7, ease: OUT }, a);
  tl.to('#b1', { width: '35%', duration: 0.8, ease: OUT }, a + 0.3);
  tl.to('#b2', { width: '64%', duration: 0.9, ease: OUT }, a + 0.4);
  count($('#lift', s), 0, 83.0, a + 0.4, 1.0, (v) => `+${v.toFixed(1)}%`);
  tl.fromTo('#ci1', { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: OUT }, a + 0.8);
  tl.fromTo($('.shot', s), { autoAlpha: 0, rotationY: -18, x: 80 }, { autoAlpha: 1, rotationY: -8, x: 0, duration: 0.8, ease: OUT }, a + 0.5);
  tl.fromTo('#c13', { x: 40 }, { x: -380, duration: b - a - 0.6, ease: TILT }, a + 1.1);
  for (let i = 0; i < 6; i++) cues.push({ t: a + 0.45 + i * 0.15, type: 'tick', step: i });
}

// ---------- S14: the guardrail ----------
{
  const s = addScene(
    's14',
    `<div class="persp"><div class="cam" id="c14">
      <div class="tabs"><div class="tab">Primary ✓</div><div class="tab">Secondary</div><div class="tab" id="tg">Guardrail</div></div>
      <div class="panel card2" id="gp" style="left:140px;top:230px;width:1640px;height:700px">
        <span class="pill warn">Guardrail · should not decrease</span>
        <h3>Order placed</h3>
        <div class="meta">Cheaper off-peak slots are no good if the ₹40 peak fee drives people away</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:60px;margin-top:10px">
          <div>
            <div class="barrow"><span>flat</span><div class="bar"><i id="gb1" style="background:#6f6c7e"></i></div><b>80.8%</b></div>
            <div class="barrow"><span>load_priced</span><div class="bar"><i id="gb2" style="background:#ffb547"></i></div><b>77.7%</b></div>
            <div style="display:flex;align-items:flex-end;gap:26px;margin-top:36px"><div class="big" id="glift" style="color:#ffb547">−0.0%</div>
              <div style="font-size:22px;color:#a9a5bb;padding-bottom:12px">lift vs control</div></div>
          </div>
          <div>
            <div style="font-size:22px;color:#a9a5bb;margin-top:30px">95% credible interval</div>
            <div class="ci" style="margin-top:30px"><div class="axis"></div>
              <div class="range" id="ci2" style="left:10%;width:58%;background:linear-gradient(90deg,#ff7a59,#ffb547)"></div>
              <div class="zero" id="z2" style="left:56%"></div>
              <div class="lbl" style="left:10%">−10.6%</div><div class="lbl" style="left:56%">0%</div><div class="lbl" style="left:68%">+2.9%</div></div>
            <div id="nc" style="margin-top:60px"><span class="pill warn" style="font-size:30px;padding:14px 28px">⚠ Not cleared</span>
              <p style="font-size:24px;color:#d8d4e8;margin-top:18px">Could still lose up to about 1 order in 10.</p></div>
          </div>
        </div>
      </div>
    </div></div>`,
  );
  cut('s14');
  const [a, b] = W.s14;
  glow(a, ['#ff7a59', '#5b2bd6', '#ffb547'], 0.55, 0.3);
  const cam = $('#c14', s);
  const cur = cursorIn(cam);
  const tg = pos($('#tg', s), cam);
  move(cur, { x: tg.cx + 260, y: tg.cy + 220 }, { x: tg.cx, y: tg.cy }, a, 0.35);
  click(cur, { x: tg.cx, y: tg.cy }, a + 0.4);
  tl.set('#tg', { attr: { class: 'tab on' } }, a + 0.4);
  tl.to(cur.c, { autoAlpha: 0, duration: 0.3 }, a + 0.9);
  tl.fromTo('#gp', { autoAlpha: 0, y: 120, rotationX: 12 }, { autoAlpha: 1, y: 0, rotationX: 0, duration: 0.7, ease: OUT }, a + 0.55);
  tl.to('#gb1', { width: '81%', duration: 0.8, ease: OUT }, a + 0.8);
  tl.to('#gb2', { width: '78%', duration: 0.8, ease: OUT }, a + 0.9);
  count($('#glift', s), 0, 3.9, a + 0.9, 0.8, (v) => `−${v.toFixed(1)}%`);
  tl.fromTo('#ci2', { scaleX: 0 }, { scaleX: 1, duration: 0.8, ease: OUT }, a + 1.2);
  tl.fromTo('#z2', { boxShadow: '0 0 0 0 rgba(255,181,71,0)' }, { boxShadow: '0 0 0 10px rgba(255,181,71,0.35)', duration: 0.3, yoyo: true, repeat: 3 }, a + 1.8);
  tl.fromTo('#nc', { autoAlpha: 0, scale: 0.9 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' }, a + 2.0);
  cues.push({ t: a + 2.0, type: 'warn' });
  tl.fromTo(cam, { scale: 1, y: 0 }, { scale: 1.05, y: -30, duration: b - a, ease: TILT }, a);
}

// ---------- S15: the decision ----------
{
  const s = addScene(
    's15',
    `<div class="panel dialog" id="dlg">
      <h3>Roll out <code style="font-size:36px">load_priced</code> to everyone?</h3>
      <div class="check"><i style="background:rgba(61,220,151,.18);color:#3ddc97">✓</i>Primary: off-peak orders +83%</div>
      <div class="check"><i style="background:rgba(255,181,71,.18);color:#ffb547">!</i>Guardrail: orders placed not shown to hold</div>
      <div class="opts"><div class="opt">Ship to everyone<small>Roll out now</small></div><div class="opt" id="keep"><div class="sel"></div>Keep testing<small>Until the guardrail clears</small></div></div>
      <div class="confirm" id="cf">Confirm decision</div>
    </div>`,
  );
  cut('s15');
  const [a] = W.s15;
  glow(a, ['#5b2bd6', '#7b4be8', '#9b5cf6'], 0.6, 0.2);
  tl.fromTo('#dlg', { autoAlpha: 0, y: 60, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: OUT }, a);
  const cur = cursorIn(s);
  const k = pos($('#keep', s), s);
  const c = pos($('#cf', s), s);
  move(cur, { x: 1500, y: 980 }, { x: k.cx, y: k.cy }, a + 0.15, 0.35);
  click(cur, { x: k.cx, y: k.cy }, a + 0.55);
  tl.to($('#keep .sel', s), { autoAlpha: 1, duration: 0.15 }, a + 0.55);
  tl.to(cur.c, { x: c.cx - 20, y: c.cy - 5, duration: 0.35, ease: 'power3.inOut' }, a + 0.7);
  click(cur, { x: c.cx, y: c.cy }, a + 1.1);
  tl.to('#cf', { scale: 0.97, duration: 0.08, yoyo: true, repeat: 1 }, a + 1.1);
}

// ---------- S16: Decision: keep testing ----------
{
  const arcs = [0, 1, 2]
    .map((i) => {
      const r = 260 + i * 120;
      return `<path class="arc" d="M ${960 - 420 - i * 60} ${430 + i * 10} Q ${960 - 900} ${430 - r} ${960 - 1200} ${470 + i * 40}" />
              <path class="arc" d="M ${960 + 420 + i * 60} ${430 + i * 10} Q ${960 + 900} ${430 - r} ${960 + 1200} ${470 + i * 40}" />`;
    })
    .join('');
  const s = addScene(
    's16',
    `<svg class="arcs" viewBox="0 0 1920 1080"><defs><linearGradient id="ag" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#d9c8ff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
       <g fill="none" stroke="url(#ag)" stroke-width="3">${arcs}</g></svg>
     <div class="decision" id="dec">Decision: keep testing</div>
     <div class="medal" id="md">✓</div>
     <div class="why">Until orders placed are shown not to fall · about 5,000 shoppers per version</div>`,
  );
  cut('s16');
  const [a, b] = W.s16;
  glow(a, ['#5b2bd6', '#7b4be8', '#5b2bd6'], 0.95, 0.3);
  tl.fromTo('#dec', { autoAlpha: 0, scale: 0.85, filter: 'blur(16px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.6, ease: OUT }, a);
  $$('.arc', s).forEach((p) => {
    const len = p.getTotalLength();
    tl.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.out' }, a + 0.05);
  });
  cues.push({ t: a, type: 'sweep' });
  tl.fromTo('#md', { autoAlpha: 0, scale: 0.6, rotationY: -90 }, { autoAlpha: 1, scale: 1, rotationY: 0, duration: 0.8, ease: OUT }, a + 0.45);
  tl.to('#md', { rotationY: 25, duration: Math.max(0.5, b - a - 1.2), ease: TILT }, a + 1.25);
  blurIn($('.why', s), a + 0.8);
}

// ---------- S19: end card ----------
{
  const s = addScene(
    's19',
    `<div class="glass" style="left:-200px;top:-620px;width:1300px;height:900px"></div>
     <div class="glass" style="left:820px;top:-700px;width:1400px;height:950px"></div>
     <div class="center" style="align-items:flex-start;padding-top:250px"><div class="mark" id="m19" style="width:210px;height:210px">${CLOCK}</div></div>
     <div class="wordmark"><span id="wm">Slot</span><span class="caret" id="caret"></span></div>
     <div class="tagline">Flatten the 7 PM rush.</div>
     <div class="gh">View on GitHub →</div>
     <div class="fine">github.com/rokadepiyush49-rgb/Slotwise-Flagsmith · Built with Flagsmith Experimentation · simulated traffic, hypothetical orders</div>`,
  );
  cut('s19');
  const [a, b] = W.s19;
  glow(a, ['#5b2bd6', '#7b4be8', '#5b2bd6'], 0.7, 0.4);
  tl.fromTo('#m19', { autoAlpha: 0, scale: 0.7, filter: 'blur(14px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 0.7, ease: OUT }, a);
  tl.fromTo('.wordmark', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, a + 0.05);
  const word = 'Slotwise';
  const typed = { n: 4 };
  tl.to(typed, { n: word.length, duration: 0.45, ease: 'none', onUpdate: () => ($('#wm').textContent = word.slice(0, Math.round(typed.n))) }, a + 0.25);
  for (let i = 0; i < 4; i++) cues.push({ t: a + 0.25 + i * 0.11, type: 'key' });
  tl.to('#caret', { autoAlpha: 0, duration: 0.1 }, a + 0.8);
  blurIn($('.tagline', s), Math.max(a + 0.9, T.l + 0.9));
  tl.fromTo('.gh', { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: OUT }, a + 1.4);
  tl.to('.fine', { autoAlpha: 1, duration: 0.6 }, a + 1.7);
  cues.push({ t: a + 0.1, type: 'resolve' });
  tl.to('#fade', { opacity: 1, duration: 0.35, ease: 'power1.in' }, b - 0.35);
}

tl.set({}, {}, T.end);
window.__duration = T.end;
window.__cues = cues.sort((x, y) => x.t - y.t);
window.__seek = (t) => {
  tl.time(t, false); // no return value: Puppeteer would try to serialise the timeline
};
await document.fonts.ready;
await Promise.all([...document.images].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r)))));
tl.time(0, false);
window.__ready = true;
