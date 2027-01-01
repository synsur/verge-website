/* =========================================================
   home.js: the flight, the live edge, the desk, the film, the day
   slider and the capture demo. No analytics here; site.js owns every event.

   The panel follows the shipped app (v2.1):
     - 300 pt panel, 8 pt line, dock spring 0.38 / 0.86
     - a task leaves the moment it is ticked; a chore fills, strikes
       through, holds 0.7 s and then leaves with its streak + 1
     - Today repeats what is due from Chores and Quick Tasks
     - ticks sit on a 7:00 to 23:00 spine, rings are today's chores
     - tones are SoundService.swift's droplet and resolve ladder
   ========================================================= */
(function(){
'use strict';

const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const WIDE    = matchMedia('(min-width: 901px)');
const sleep   = ms => new Promise(r => setTimeout(r, ms));
const esc     = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clock   = m => { const h = Math.floor(m / 60), n = Math.round(m % 60); return ((h + 11) % 12 + 1) + ':' + String(n).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); };

/* ---------- sound: off until someone does something themselves ---------- */
let actx = null, combo = 0, lastDone = 0;
function tone(seconds, fn) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const n = Math.floor(seconds * actx.sampleRate), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = fn(i / actx.sampleRate);
    const src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination); src.start();
  } catch (_) {}
}
function droplet() {
  const D = .085;
  tone(D, t => Math.sin(2 * Math.PI * (520 * t + 460 * t * t * t / (3 * D * D))) * (1 - Math.exp(-t * 900)) * Math.exp(-t * 34) * .16);
}
function resolve() {
  const now = performance.now();
  combo = now - lastDone < 8000 ? Math.min(combo + 1, 4) : 0; lastDone = now;
  const f = 220 * Math.pow(2, combo * 2 / 12), w = 2 * Math.PI * f;
  tone(.19, t => (Math.sin(w * t) + .35 * Math.sin(1.5 * w * t) + .18 * Math.sin(2 * w * t)) * (1 - Math.exp(-t * 260)) * Math.exp(-t * 16) * .13);
}

/* =====================  the list  ===================== */
const START = () => [
  { id:'dentist', type:'task',  title:'call the dentist',        due:'Today 3:30 PM', today:1, urgent:1, at:15.5 },
  { id:'flights', type:'task',  title:'book the Lisbon flights', due:'Today',         today:1, pri:1 },
  { id:'menu',    type:'task',  title:'send Maya the menu',      due:'Today 5:00 PM', today:1, at:17 },
  { id:'plants',  type:'chore', title:'water the plants', sub:'Daily', streak:11, today:1 },
  { id:'cat',     type:'chore', title:'feed the cat',     sub:'Daily', streak:4,  today:1 },
  { id:'books',   type:'task',  title:'return the library books' },
  { id:'bulb',    type:'task',  title:'swap the hallway bulb' },
  { id:'jonah',   type:'task',  title:'ask Jonah about Sunday lunch' },
  { id:'gift',    type:'note',  title:'gift ideas for Sam' },
  { id:'paint',   type:'note',  title:'paint code for the hallway' }
];
let items = START(), doneToday = 1, touched = false, landed = null;

const edge = $('#edge'), panel = $('#panel'), lineBtn = $('#edgeLine'), marks = $('#lineMarks'),
      chip = $('.chip', edge), chipText = $('#chipText'), ghost = $('#ghost'), nudge = $('#nudge'), stage = $('#stage');

const I = {
  sun:   '<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="2" fill="currentColor"/><path d="M6 1v1M6 10v1M1 6h1M10 6h1M2.5 2.5l.7.7M8.8 8.8l.7.7M9.5 2.5l-.7.7M3.2 8.8l-.7.7"/></svg>',
  loop:  '<svg viewBox="0 0 12 12"><path d="M10 6a4 4 0 1 1-1.2-2.9M9.2 1v2.3H6.9"/></svg>',
  check: '<svg viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.6"/><path d="M4.2 6.2 5.5 7.5 7.9 4.7"/></svg>',
  note:  '<svg viewBox="0 0 12 12"><rect x="1.8" y="1.8" width="8.4" height="8.4" rx="1.4"/><path d="M4 4.6h4M4 6.6h4"/></svg>',
  tick:  '<svg viewBox="0 0 10 10"><path d="M2 5.4 4.2 7.6 8 2.8"/></svg>'
};

function row(it) {
  const badge = it.type === 'chore' ? (it.streak ? `<span class="d st">✓ ${it.streak}</span>` : '')
              : it.due ? `<span class="d${it.today ? '' : ' plain'}">${esc(it.due)}</span>` : '';
  const body = `<span class="t"><span>${it.pri ? '<i></i>' : ''}${esc(it.title)}</span>${it.sub ? `<small>${it.sub}</small>` : ''}</span>${badge}`;
  if (it.type === 'note') return `<div class="vr">${I.note.replace('<svg', '<svg style="width:15px;opacity:.5"')}${body}</div>`;
  return `<button type="button" class="vr${it.urgent ? ' urg' : ''}${landed === it.id ? ' land' : ''}" role="checkbox" aria-checked="false" data-id="${it.id}"><span class="o">${I.tick}</span>${body}</button>`;
}
function section(title, icon, list, detail, empty) {
  return `<div class="vs">${icon}<span>${title}</span>${detail ? `<small>${detail}</small>` : ''}</div>` +
         (list.length ? list.map(row).join('') : `<p class="vempty">${empty}</p>`);
}
function render() {
  const live = items.filter(i => !i.done), today = live.filter(i => i.today),
        tasks = live.filter(i => i.type === 'task'), chores = items.filter(i => i.type === 'chore');
  panel.innerHTML =
    '<div class="vp-head"><svg class="mark" viewBox="0 0 18 18" aria-hidden="true"><path d="M3.2 8.2 6.2 12.8 10.8 5.2"/><path d="M14.4 14.2V3.8"/></svg>verge<em aria-hidden="true"><span>⌃⌥K</span></em></div>' +
    section('TODAY', I.sun, today, doneToday + ' done', 'All clear for today.') +
    section('CHORES', I.loop, chores.filter(c => !c.done), '', 'All done until tomorrow.') +
    section('QUICK TASKS', I.check, tasks, '', 'No tasks. Add one with ⌃⌥T.') +
    section('NOTES', I.note, live.filter(i => i.type === 'note'), '', '');

  const top = today.filter(i => i.type === 'task');
  edge.classList.toggle('urgent', top.some(i => i.urgent));
  edge.classList.toggle('clear', !top.length);
  chip.classList.toggle('calm', !(top[0] && top[0].urgent));
  if (top.length) chipText.textContent = top[0].title + (top.length > 1 ? ' · +' + (top.length - 1) : '');
  marks.innerHTML = live.filter(i => i.at && i.today).map(i => `<b style="top:${(i.at - 7) / 16 * 100}%"></b>`).join('') +
    chores.sort((a, b) => (b.done ? 1 : 0) - (a.done ? 1 : 0)).map((c, k) => `<u class="${c.done ? 'done' : ''}" style="bottom:${12 + k * 9}px"></u>`).join('');
}
async function complete(id, byHand) {
  const it = items.find(i => i.id === id);
  if (!it || it.done || it.busy) return;
  it.busy = true;
  const rows = $$(`[data-id="${id}"]`, panel);
  if (it.type === 'chore') {
    rows.forEach(r => { r.classList.add('flash'); r.setAttribute('aria-checked', 'true'); const s = $('.st', r); if (s) s.textContent = '✓ ' + ((it.streak || 0) + 1); });
    await sleep(700);
  }
  if (byHand) resolve();
  rows.forEach(r => r.classList.add('go'));
  await sleep(REDUCED ? 0 : 260);
  it.busy = false; it.done = true; doneToday++; landed = null;
  const at = held() ? $$('button', panel).indexOf(document.activeElement) : -1;
  render();
  if (at > -1) { const b = $$('button', panel); (b[at] || b[b.length - 1] || lineBtn).focus({ preventScroll: true }); }
}
panel.addEventListener('click', e => {
  const r = e.target.closest('[data-id]');
  if (r) { touch(); complete(r.dataset.id, true); }
});

/* =====================  open and close  ===================== */
/* Only keyboard focus holds the panel open. A mouse click also leaves focus behind, and shouldn't. */
let keys = false;
addEventListener('keydown', () => { keys = true; }, true);
addEventListener('pointerdown', () => { keys = false; }, true);
const held = () => keys && panel.contains(document.activeElement);
let open = false, dwell = 0, leave = 0, scrolled = -1e4;
/* Fixed to the window on wide screens; on phones it belongs to the picture of a Mac. */
const home = edge.parentNode, after = edge.nextSibling;
function dock() { if (WIDE.matches) home.insertBefore(edge, after); else stage.appendChild(edge); }
dock(); WIDE.addEventListener('change', dock);
function setOpen(v) {
  clearTimeout(leave); clearTimeout(dwell); dwell = leave = 0;
  if (open === v) return;
  open = v;
  edge.classList.toggle('open', v);
  panel.inert = !v;
  lineBtn.setAttribute('aria-expanded', String(v));
}
/* A person has taken over: the demo stops driving. */
function touch() {
  if (touched) return;
  touched = true;
  ghost.classList.remove('on'); nudge.classList.remove('on');
}
lineBtn.addEventListener('click', e => { touch(); setOpen(true); if (!e.detail) { const b = $('button', panel); if (b) b.focus({ preventScroll: true }); } });
addEventListener('keydown', e => {
  if (e.key === 'Escape' && open) { const inside = panel.contains(document.activeElement); touch(); setOpen(false); if (inside) lineBtn.focus({ preventScroll: true }); }
  if (e.ctrlKey && e.altKey && e.code === 'KeyV') { e.preventDefault(); touch(); setOpen(!open); }
  if (e.ctrlKey && e.altKey && e.code === 'KeyT') { e.preventDefault(); setMode('type'); $('#qaInput').focus(); }
});
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || !WIDE.matches) return;
  const fromRight = document.documentElement.clientWidth - e.clientX, below = e.clientY > 52;
  if (!open) {
    if (fromRight < 18 && below && !e.buttons && performance.now() - scrolled > 400) { if (!dwell) dwell = setTimeout(() => { touch(); setOpen(true); }, 170); }
    else { clearTimeout(dwell); dwell = 0; }
  } else {
    if (fromRight < 330 && below) touch();
    if (fromRight > 440 && touched && !held()) { if (!leave) leave = setTimeout(() => setOpen(false), 420); }
    else if (fromRight <= 440) { clearTimeout(leave); leave = 0; }
  }
}, { passive: true });
document.addEventListener('pointerdown', e => {
  if (open && touched && !e.target.closest('#edge, #qaPane')) setOpen(false);
});

function loadImages(root) { $$('img[data-src]', root).forEach(i => { i.src = i.dataset.src; i.removeAttribute('data-src'); }); }

/* the toast gets written while the line waits */
const typed = $('#flight .typed'), OPENING = typed.textContent, ENDING = ' leak.';
let typing = 0;
function typeToast() {
  clearInterval(typing);
  if (REDUCED) { typed.textContent = OPENING + ENDING; return; }
  let n = 0; typed.textContent = OPENING.slice(0, 27);
  const full = OPENING + ENDING;
  typing = setInterval(() => { typed.textContent = full.slice(0, 27 + ++n); if (27 + n >= full.length) clearInterval(typing); }, 92);
}

/* ---------- the calendar shows the visitor's own week ---------- */
(function(){
  const now = new Date(), day = (now.getDay() + 6) % 7, mon = new Date(now); mon.setDate(now.getDate() - day);
  $$('.cal-head span').forEach((s, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); s.textContent += ' ' + d.getDate(); if (i === day) s.className = 'td'; });
  $('.cal-month').textContent = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
})();

/* =====================  the flight  =====================
   Windows sit on one line of sight that ends at the label on the edge. `cur` is the camera.
   Three things push it and they only ever add up: the landing, the visitor's scroll, and an
   autopilot that moves on a window every few seconds. One spring follows the sum, so there is
   no input that can leave the picture standing still half way. */
const flight = $('#flight'), rush = $('#rush'), wall = $('.wall', stage), hero = $('#top'), wave = $('#waveVideo');
/* class, then width, height, left and top as fractions of the front window's box */
const PLANES = [['film', 1, 1, 0, 0], ['doc', .8, 1.08, .12, -.05], ['cal', .97, .94, .02, .03], ['msg', .6, .98, .2, 0],
                ['mus', .86, .95, .06, .02], ['pho', .95, .97, .03, 0], ['web', .84, 1.06, .1, -.03]]
  .map(([n, w, h, x, y]) => ({ el: $('.f-' + n), w, h, x, y, z: 0, seen: null }));
const N = PLANES.length, BACK = 1.15, LANDING = 5, PASSES = 5;
let lookX = 0, lookY = 0, aimX = 0, aimY = 0;                     /* the pointer leans the scene a little; the edge ignores it */
let cur = REDUCED ? 0 : -LANDING, vel = 0, sum = 0, lastPush = -1e4, clear = 0, travel = 1, drop = 0, ticking = 0, prev = 0, arrived = false;
const ease01 = (a, b, v) => { const k = Math.min(Math.max((v - a) / (b - a), 0), 1); return k * k * (3 - 2 * k); };

function layout() {
  const S = stage.getBoundingClientRect(), F = flight.getBoundingClientRect(), wide = WIDE.matches;
  const nav = wide ? 52 : 0, inset = S.left - F.left, R = wide ? 44 : 30, L = wide ? 40 : 18;
  const bw = Math.min(S.width - L - R, 1000), bh = Math.min((S.height - nav) * (wide ? .69 : .66), bw * (wide ? .88 : 1.1));
  const bx = inset + S.width - R - bw, by = nav + (S.height - nav - bh) * (wide ? .62 : .58);
  const vx = F.width - 6, vy = nav + (wide ? 39 : 35);           /* the label on the edge */
  PLANES.forEach(p => {
    const w = bw * p.w, h = bh * p.h, x = bx + bw * p.x, y = by + bh * p.y, s = p.el.style;
    s.left = x + 'px'; s.top = y + 'px'; s.width = w + 'px'; s.height = h + 'px';
    s.transformOrigin = (vx - x) + 'px ' + (vy - y) + 'px';
  });
  drop = S.height * .34;
  travel = wide ? Math.max(1, hero.offsetHeight - S.height) : hero.offsetHeight;
}
function draw() {
  PLANES.forEach((p, i) => {
    const b = ((i - cur + BACK) % N + N) % N - BACK;              /* 0 is in front, 1 the next one back */
    const d = b - clear * 1.2;                                    /* at the end of the pin the front window leaves and nothing replaces it */
    const s = 1 / (1 + d * .4), past = d < 0 ? -d : 0;
    const o = ease01(-.86, -.42, d) * (1 - ease01(N - 3, N - 1.6, b)) * (1 - ease01(0, .6, clear) * ease01(.2, .8, b));
    const st = p.el.style, show = o > .004, z = 20 - Math.ceil(d), soft = past > .06 ? Math.round((past - .06) * 22) / 2 : 0;
    if (show !== p.seen) { p.seen = show; st.visibility = show ? 'visible' : 'hidden'; }
    if (!show) return;
    if (z !== p.z) { p.z = z; st.zIndex = z; }
    if (soft !== p.soft) { p.soft = soft; st.filter = soft ? `blur(${soft}px)` : ''; }
    st.opacity = o;
    const lean = 1 + past * 2 - Math.min(Math.max(d, 0), 4) * .42;  /* near things lean with the pointer, far things against it */
    st.transform = `translate3d(${lookX * lean * 13 - past * drop * .5}px,${lookY * lean * 9 + past * past * drop}px,0) scale(${s})`;
  });
  wall.style.transform = `translate3d(${lookX * -9}px,${lookY * -6}px,0) scale(1.035)`;
  rush.style.opacity = Math.min(.16 + Math.abs(vel) * .13, .95);
}
function step(now) {
  ticking = 0;
  const dt = Math.min((now - prev) / 1000, .05) || .016; prev = now;
  const pushing = now - lastPush < 140;
  if (!pushing) sum = Math.round(sum);                            /* let go between two windows and the nearest one comes forward */
  const w = pushing ? 15 : arrived ? 5.4 : 3.1, x = cur - sum, a = vel + w * x, e = Math.exp(-w * dt);
  cur = sum + (x + a * dt) * e; vel = (vel - w * a * dt) * e;
  if (!arrived && Math.abs(x) < .05) arrived = true;
  const k = 1 - Math.exp(-dt * 5.5);
  lookX += (aimX - lookX) * k; lookY += (aimY - lookY) * k;
  const still = !pushing && Math.abs(cur - sum) < .0008 && Math.abs(vel) < .002 && Math.abs(aimX - lookX) + Math.abs(aimY - lookY) < .002;
  if (still) { cur = sum; vel = 0; }
  draw();
  if (!still) fly();
}
function fly() { if (!ticking) { if (performance.now() - prev > 60) prev = performance.now(); ticking = requestAnimationFrame(step); } }

/* scroll is the throttle */
let lastY = scrollY;
function throttle() {
  const y = scrollY, p = Math.min(y / travel, 1), q = Math.min(lastY / travel, 1);
  lastY = y;
  if (p === q || REDUCED) return;
  sum += (p - q) * PASSES; clear = WIDE.matches ? ease01(.84, .99, p) : 0;
  lastPush = performance.now(); arrived = true; fly(); autopilot();
  if (p > .12 && !shown && !touched && !paused && heroOn) { shown = true; play(true); }
}
addEventListener('scroll', throttle, { passive: true });
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || REDUCED || !WIDE.matches || !heroOn || paused) return;
  aimX = 1 - 2 * e.clientX / innerWidth; aimY = 1 - 2 * e.clientY / innerHeight; fly();
}, { passive: true });

/* =====================  the hero plays itself until someone reaches for it  ===================== */
let paused = REDUCED, heroOn = true, run = 0, shown = false, auto = 0;
function autopilot() {
  clearTimeout(auto);
  auto = setTimeout(() => {
    if (!paused && heroOn && !document.hidden && !clear) { sum = Math.round(sum) + 1; fly(); if (((sum % N) + N) % N === 1) typeToast(); }
    autopilot();
  }, 4300);
}
const pauseBtn = $('#heroPause');
function roll() { if (paused || !heroOn || REDUCED) wave.pause(); else wave.play().catch(() => {}); }
wave.addEventListener('playing', () => wave.classList.add('on'), { once: true });
function setPaused(v) {
  paused = v; roll();
  pauseBtn.setAttribute('aria-pressed', String(v));
  pauseBtn.setAttribute('aria-label', v ? 'Play the demo' : 'Pause the demo');
}
pauseBtn.addEventListener('click', () => { setPaused(!paused); if (!paused) { touched = false; play(true); autopilot(); } else { run++; ghost.classList.remove('on'); } });
/* the film in the front window really is running */
let second = 12 * 60 + 4;
setInterval(() => {
  if (paused || !heroOn || document.hidden) return;
  second = second >= 47 * 60 + 30 ? 0 : second + 1;
  $('.w-time', flight).textContent = Math.floor(second / 60) + ':' + String(second % 60).padStart(2, '0');
  $('.scrub b', flight).style.width = second / 28.5 + '%';
}, 1000);

/* pointer position in px from the edge's top-right corner */
function moveGhost(x, y) { ghost.style.transform = `translate(${x}px,${y}px)`; }
function rowAt(id) {
  const r = $(`[data-id="${id}"] .o`, panel); if (!r) return null;
  const a = r.getBoundingClientRect(), b = edge.getBoundingClientRect();
  return [a.left - b.right + 6, a.top - b.top + 7];
}
async function play(now) {
  const me = ++run, live = () => me === run && !paused && !touched && heroOn && !document.hidden;
  const wait = async ms => { await sleep(ms); while (me === run && !paused && !touched && (!heroOn || document.hidden)) await sleep(250); return live(); };
  const u = WIDE.matches ? 1 : .9;
  const reach = async y => { ghost.classList.add('on'); moveGhost(-300 * u, y + 90); if (!await wait(60)) return false; moveGhost(-5, y); if (!await wait(900)) return false; shown = true; setOpen(true); return wait(640); };
  const tick = async id => { const p = rowAt(id); if (!p) return live(); moveGhost(p[0], p[1]); if (!await wait(900)) return false; complete(id, false); return wait(1500); };
  const away = async () => { moveGhost(-430 * u, 330); if (!await wait(520)) return false; setOpen(false); ghost.classList.remove('on'); return wait(700); };

  if (!await wait(now ? 0 : 1100)) return;
  for (let lap = 0; lap < 4; lap++) {
    for (const [id, y] of [['plants', 300], ['menu', 340], ['cat', 320]]) {
      if (!await reach(y)) return;
      if (!await tick(id)) return;
      if (!await away()) return;
      if (WIDE.matches) nudge.classList.add('on');
      if (!await wait(5600)) return;
    }
    items = START(); doneToday = 1; render();
  }
}
/* On a wide screen the list tucks away early, before it can cover the film below. */
new IntersectionObserver(es => {
  const was = heroOn;
  heroOn = es[es.length - 1].intersectionRatio >= (WIDE.matches ? .78 : .35);
  edge.classList.toggle('away', !heroOn); roll();
  if (!heroOn && !touched) { ghost.classList.remove('on'); if (WIDE.matches) setOpen(false); }
  if (heroOn && !was && !touched && !paused) play(true);
}, { threshold: [.35, .78] }).observe(stage);

layout(); throttle(); draw(); flight.classList.add('ready');
new ResizeObserver(() => { layout(); draw(); }).observe(stage);
render();
if (REDUCED) { setOpen(true); typeToast(); setPaused(true); } else { fly(); play(); autopilot(); }
addEventListener('load', () => setTimeout(() => { loadImages(document); roll(); }, 200));

/* =====================  menu bar: colour follows the ground under it  ===================== */
const bar = $('#bar');
/* [section, fraction where it turns dark, fraction where it turns light again] */
const darks = [['#film', .7, 1], ['#line', 0, 1], ['#capture', 0, .8], ['.close', 0, 1]].map(([s, a, b]) => [$(s), a, b]);
let raf = 0;
function onScroll() {
  raf = 0;
  bar.classList.toggle('lifted', scrollY > 30);
  bar.classList.toggle('on-dark', darks.some(([d, a, b]) => { const r = d.getBoundingClientRect(), k = (30 - r.top) / r.height; return k >= a && k < b; }));
}
addEventListener('scroll', () => { scrolled = performance.now(); if (!raf) raf = requestAnimationFrame(onScroll); }, { passive: true });
onScroll();

function once(el, amount, fn) { const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); fn(); } }, { threshold: amount }); io.observe(el); }

/* =====================  the desk: windows pile up on the other list  ===================== */
(function(){
  const desk = $('#desk'), end = $('.desk-edge', desk), clk = $('#deskClock'), cap = $('#capList');
  const pile = ['.w-web', '.w-cal', '.w-doc', '.w-film'].map((s, i) => { const w = $('#flight ' + s).cloneNode(true); $$('video', w).forEach(v => v.remove()); w.classList.add('p' + (i + 1), 'wait'); w.setAttribute('aria-hidden', 'true'); const t = $('.typed', w); if (t) t.textContent = OPENING + ENDING; desk.insertBefore(w, end); return w; });
  const times = ['9:10 AM', '9:41 AM', '10:26 AM', '11:04 AM'];
  const finish = () => { cap.textContent = 'Your list, at four minutes past eleven. That’s its corner.'; };
  once(desk, .45, async () => {
    loadImages(desk);
    if (REDUCED) { pile.forEach(p => p.classList.remove('wait')); clk.textContent = times[3]; finish(); return; }
    await sleep(1100);
    for (let i = 0; i < pile.length; i++) { pile[i].classList.remove('wait'); clk.textContent = times[i]; await sleep(780); }
    finish();
  });
})();

/* =====================  the film  ===================== */
(function(){
  const v = $('#filmVideo'), b = $('#filmPause'); let byHand = false;
  const show = () => { b.setAttribute('aria-pressed', String(v.paused)); b.setAttribute('aria-label', v.paused ? 'Play the film' : 'Pause the film'); };
  v.addEventListener('play', show); v.addEventListener('pause', show);
  b.addEventListener('click', () => { byHand = !v.paused; if (v.paused) v.play().catch(() => {}); else v.pause(); });
  if (REDUCED) return;
  new IntersectionObserver(es => { if (es[0].isIntersecting) { if (!byHand) v.play().catch(() => {}); } else v.pause(); }, { threshold: .3 }).observe(v);
})();

/* =====================  drag through a day  ===================== */
(function(){
  const range = $('#dayRange'), time = $('#dayTime'), text = $('#dayLine'), slab = $('#slab'),
        c = $('#sChip'), now = $('#sNow'), sm = $('#sMarks'), sr = $('#sRings');
  const y = m => 3 + (m - 420) / 960 * 78;            /* rings live in the last fifth */
  const M = (h, m) => h * 60 + (m || 0);
  const day = [
    { t:M(9,30),  end:M(10,15), name:'Coffee with Priya', cal:1 },
    { t:M(11),    done:M(12,10), name:'call the dentist' },
    { t:M(14),    end:M(15),    name:'Kitchen fitter', cal:1 },
    { t:M(17),    done:M(16,20), name:'send Maya the menu' },
    { t:M(19,30), end:M(21),    name:'Dinner at Sam’s', cal:1 }
  ];
  const chores = [M(8), M(18,40), M(21,45)];
  day.forEach(e => { e.el = document.createElement('b'); e.el.style.top = y(e.t) + '%'; sm.appendChild(e.el); });
  const rings = chores.map((_, i) => { const r = document.createElement('i'); r.style.bottom = `calc(${3 + i * 5.2}% + ${i * 26}px)`; sr.appendChild(r); return r; });

  function say(m, late) {
    if (late) return m < M(11,10) ? 'The dentist is due now. The line starts to glow.' : 'The dentist was due at eleven. The line glows until you deal with it.';
    if (m < M(8)) return 'Morning. Five things have a time today and three chores are open.';
    if (m < M(8,30)) return 'One chore ticked off. Its ring fills in.';
    if (m < M(9,30)) return 'Coffee is within the hour, so the label counts down to it.';
    if (m < M(10,15)) return 'You’re at coffee. The line keeps your place.';
    if (m < M(11)) return 'Next up is the dentist, with one more thing after it.';
    if (m < M(13)) return 'Done. The glow stops and the tick goes.';
    if (m < M(14)) return 'The kitchen fitter is within the hour.';
    if (m < M(15)) return 'The kitchen fitter is here.';
    if (m < M(16,20)) return 'One task left, and most of the afternoon to do it.';
    if (m < M(18)) return 'Maya has the menu, forty minutes early.';
    if (m < M(18,40)) return 'Evening. The chores you haven’t done begin to brighten.';
    if (m < M(19,30)) return 'Two rings filled. Dinner is within the hour.';
    if (m < M(21)) return 'Out at dinner. One ring is waiting, a little brighter each hour.';
    if (m < M(21,45)) return 'Home. One chore left before the day is done.';
    return 'All clear for today. The edge stays, and has nothing to say.';
  }
  function draw() {
    const m = +range.value, late = m >= M(11) && m < M(12,10);
    range.style.setProperty('--p', ((m - 420) / 960 * 100) + '%');
    range.setAttribute('aria-valuetext', clock(m) + '. ' + say(m, late));
    time.textContent = clock(m); text.textContent = say(m, late);
    now.style.top = y(m) + '%';
    slab.classList.toggle('glow', late);
    day.forEach(e => e.el.classList.toggle('gone', m >= (e.end || e.done)));
    const presence = .28 + .57 * Math.min(Math.max((m - 1080) / 300, 0), 1);
    const left = chores.filter(t => m < t).length;
    rings.forEach((r, i) => { const done = i < rings.length - left; r.classList.toggle('done', done); r.style.setProperty('--a', presence); });
    const ev = day.find(e => e.cal && e.t <= m + 60 && e.end > m), tasks = day.filter(e => !e.cal && m < e.done);
    c.className = 's-chip' + (ev ? ' cal' : late ? ' late' : tasks.length ? '' : ' none');
    if (ev) $('b', c).textContent = (ev.t > m ? (ev.t - m) + 'm' : 'Now') + ' · ' + ev.name;
    else if (tasks.length) $('b', c).textContent = tasks[0].name + (tasks.length > 1 ? ' · +' + (tasks.length - 1) : '');
  }
  let auto = false;
  range.addEventListener('input', () => { auto = false; draw(); });
  range.addEventListener('pointerdown', () => { auto = false; });
  draw();
  if (!REDUCED) once(slab, .4, () => {
    auto = true; const t0 = performance.now(), from = 430, to = 680, D = 3600;
    (function step(t) { if (!auto) return; const k = Math.min((t - t0) / D, 1), e = 1 - Math.pow(1 - k, 2.4); range.value = from + (to - from) * Math.max(e, 0); draw(); if (k < 1) requestAnimationFrame(step); else auto = false; })(t0);
  });
})();

/* =====================  three ways in  ===================== */
const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
/* A small stand-in for the app's parser: enough for what people try here. */
function parse(raw) {
  let s = ' ' + raw.trim() + ' ', it = { type:'task' }, day = null, mins = null, m;
  const cut = re => { m = s.match(re); if (m) s = s.replace(m[0], ' '); return m; };
  if (cut(/\s(?:every ?day|daily)\s/i)) { it.type = 'chore'; it.sub = 'Daily'; it.today = 1; }
  else if (cut(/\s(?:every week|weekly)\s/i)) { it.type = 'chore'; it.sub = 'Weekly'; }
  else if (cut(new RegExp('\\severy (' + DAYS.join('|') + ')\\s', 'i'))) { it.type = 'chore'; it.sub = 'Weekly'; day = DAYS.indexOf(m[1].toLowerCase()); }
  if (cut(/\s(urgent)[!,.]?\s/i)) it.urgent = 1;
  if (cut(/\sp([123])\s/i)) { it.pri = 1; it.prio = 'P' + m[1]; }
  const now = new Date(); let add = null;
  if (cut(/\s(?:by |on |due )?(today|tonight)\s/i)) { add = 0; if (/tonight/i.test(m[1])) mins = 19 * 60; }
  else if (cut(/\s(?:by |on |due )?(?:tomorrow|tmrw)\s/i)) add = 1;
  else if (cut(new RegExp('\\s(?:by |on |due |next |this )?(' + DAYS.join('|') + '|sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)\\s', 'i'))) day = DAYS.findIndex(d => d.startsWith(m[1].toLowerCase().slice(0, 3)));
  if (day !== null) add = ((day - now.getDay() + 7) % 7) || 7;
  if (cut(/\s(?:at )?(\d{1,2})(?::(\d{2}))? ?(am|pm)\s/i)) mins = ((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + +(m[2] || 0);
  else if (cut(/\sat (\d{1,2})(?::(\d{2}))?\s/i)) { const h = +m[1]; mins = (h < 8 ? h + 12 : h) * 60 + +(m[2] || 0); }
  else if (cut(/\s(?:at )?noon\s/i)) mins = 720;
  if (mins !== null && (mins >= 1440)) mins = null;
  if (mins !== null && add === null && it.type === 'task') add = mins > now.getHours() * 60 + now.getMinutes() ? 0 : 1;
  it.title = s.replace(/\s+/g, ' ').trim().replace(/^[-•*]\s*|[,.!]+$/g, '');
  if (add !== null && it.type === 'task') {
    const d = new Date(now); d.setDate(now.getDate() + add);
    it.today = add === 0 ? 1 : 0;
    it.due = (add === 0 ? 'Today' : add === 1 ? 'Tomorrow' : add < 7 ? d.toLocaleDateString('en-US', { weekday:'short' }) : d.toLocaleDateString('en-US', { month:'short', day:'numeric' })) + (mins !== null ? ' ' + clock(mins) : '');
    if (it.today && mins !== null) it.at = Math.min(Math.max(mins / 60, 7.3), 22.7);
  }
  if (it.urgent || it.pri) it.today = 1;
  return it;
}

const qa = $('#qa'), input = $('#qaInput'), pills = $('#qaPills'), filed = $('#filed'), how = $('#how'), tries = $('#tries'),
      hud = $('#hudcard'), hudText = $('#hudText'), hudState = $('#hudState'), addBtn = $('#qaAdd'), bars = $$('#wave i'), tabs = $$('.modes [role="tab"]');
let mode = 'type', session = 0, batch = null, uid = 0, ghosting = false;

const LIST = ['- [ ] renew the parking permit', '- [ ] order the birthday cake friday', '- [x] book the hall', '- [ ] change the sheets every week', '- [ ] ring the plumber tomorrow at 9'];
const HOW = {
  type:  '<kbd>⌃⌥T</kbd> from any app. Write it the way you’d say it, and verge reads the date.',
  paste: 'Copy a list from Notes, Microsoft To Do or an email. <kbd>⌃⌥T</kbd>, <kbd>⌘V</kbd>, and each line becomes a task. Lines already ticked are left out.',
  say:   'Hold <kbd>⇧⌘Space</kbd> and talk. verge sorts it on your Mac. Needs Apple silicon with Apple Intelligence.'
};
/* Vetted against the shipped parser: 10 of 10 runs file it as exactly these three items. */
const SPEECH = 'pay the rent tomorrow, buy stamps tomorrow, and stretch every day';

function showPills(it) {
  const p = [];
  if (it) {
    p.push(['', it.type === 'chore' ? 'Chore' : 'Task']);
    if (it.urgent) p.push(['red', 'Urgent']);
    if (it.prio) p.push(['hot', it.prio]);
    if (it.due) p.push([it.today ? 'hot' : '', it.due]);
    if (it.sub) p.push(['', it.sub]);
  }
  pills.innerHTML = p.map(([c, t]) => `<span class="${c}">${esc(t)}</span>`).join('');
  pills.classList.toggle('on', p.length > 0);
}
function file(list, sound, quiet) {
  filed.innerHTML = '';
  list.forEach((it, i) => {
    it.id = 'new' + (++uid);
    const at = items.findIndex(x => x.type === it.type && !x.today);
    items.splice(it.today ? 1 : (at < 0 ? items.length : at), 0, it);
    landed = it.id;
    const li = document.createElement('li');
    li.innerHTML = row(it).replace(/^<button type="button"/, '<div').replace(/<\/button>$/, '</div>').replace(/ role="checkbox"[^>]*data-id="[^"]*"/, '');
    li.firstChild.style.animationDelay = i * 90 + 'ms';
    filed.appendChild(li);
  });
  render();
  if (sound) droplet();
  /* it lands in the real edge of the window too, then the panel tucks itself away */
  if (WIDE.matches && !quiet) {
    setOpen(true);
    const r = $('.vr.land', panel); if (r) panel.scrollTo({ top: Math.max(0, r.offsetTop - 200) });
    leave = setTimeout(() => { landed = null; if (!panel.matches(':hover')) setOpen(false); }, 2600);
  }
}
const stop = () => { session++; ghosting = false; bars.forEach(b => b.style.height = ''); };
async function autotype(text) {
  const me = ++session;
  input.value = ''; ghosting = true;
  for (let i = 1; i <= text.length; i++) { if (me !== session) return false; input.value = text.slice(0, i); showPills(parse(input.value)); await sleep(REDUCED ? 0 : 34); }
  await sleep(420); if (me !== session) return false; ghosting = false; return true;
}
function setTries(list) {
  tries.innerHTML = '';
  list.forEach(([label, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); tries.appendChild(b); });
}
async function tryText(t) { filed.innerHTML = ''; if (await autotype(t)) submit(false); }
async function pasteList() {
  stop(); filed.innerHTML = '';
  batch = LIST.filter(l => !/\[x\]/i.test(l)).map(l => parse(l.replace(/^- \[ \] /, '')));
  input.value = 'Ready to add ' + batch.length + ' pasted items'; input.readOnly = true;
  pills.innerHTML = `<span>${batch.length} lines parsed</span><span>1 already done, skipped</span>`; pills.classList.add('on');
  addBtn.textContent = 'Add ' + batch.length;
}
async function speak() {
  const me = ++session, words = SPEECH.split(' ');
  filed.innerHTML = ''; hudState.textContent = 'Listening'; hudText.textContent = '';
  for (let i = 0; i < words.length; i++) {
    if (me !== session) return;
    hudText.textContent = words.slice(0, i + 1).join(' ');
    bars.forEach((b, k) => b.style.height = 5 + Math.random() * 20 * (1 - Math.abs(k - 4) / 5.5) + 'px');
    await sleep(REDUCED ? 0 : 150);
  }
  bars.forEach(b => b.style.height = ''); hudState.textContent = 'Sorting'; await sleep(700);
  if (me !== session) return;
  hudState.textContent = 'Filed 3 items';
  file([parse('pay the rent tomorrow'), parse('buy stamps tomorrow'), parse('stretch every day')], false);
}
function setMode(next) {
  stop(); mode = next; batch = null;
  tabs.forEach(t => { const on = t.dataset.mode === next; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on) $('#qaPane').setAttribute('aria-labelledby', t.id); });
  how.innerHTML = HOW[next]; filed.innerHTML = '';
  hud.hidden = next !== 'say'; qa.hidden = next === 'say';
  input.value = ''; input.readOnly = false; addBtn.textContent = 'Add'; showPills(null);
  if (next === 'type') setTries(['collect the suit friday at 3', 'take vitamins every day', 'renew my passport P1 friday'].map(t => [t, () => tryText(t)]));
  if (next === 'paste') { setTries([['paste it again', pasteList]]); pasteList(); }
  if (next === 'say') { setTries([['say it again', speak]]); speak(); }
}
function submit(byHand, quiet) {
  if (batch) { file(batch, byHand); batch = null; input.value = ''; input.readOnly = false; addBtn.textContent = 'Add'; showPills(null); return; }
  const it = parse(input.value || input.placeholder);
  if (!it.title) return;
  file([it], byHand, quiet); input.value = ''; showPills(null);
}
/* The field is the visitor's the moment they click into it. */
input.addEventListener('focus', () => { if (ghosting) { stop(); input.value = ''; showPills(null); } });
input.addEventListener('input', () => { session++; showPills(input.value.trim() ? parse(input.value) : null); });
input.addEventListener('paste', e => {
  const lines = (e.clipboardData.getData('text') || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return;
  e.preventDefault(); touch();
  const open = lines.filter(l => !/\[x\]|^[✓✔☑]/i.test(l)).slice(0, 8);
  batch = open.map(l => parse(l.replace(/^(?:[-*•–]\s*)?(?:\[\s?\]\s*|[☐○]\s*|\d+[.)]\s*)?/, '')));
  input.value = 'Ready to add ' + batch.length + ' pasted items'; input.readOnly = true; addBtn.textContent = 'Add ' + batch.length;
  pills.innerHTML = `<span>${batch.length} lines parsed</span>`; pills.classList.add('on');
});
qa.addEventListener('submit', e => { e.preventDefault(); stop(); touch(); submit(true); });
tabs.forEach((t, i) => {
  t.addEventListener('click', () => { touch(); setMode(t.dataset.mode); });
  t.addEventListener('keydown', e => { const d = { ArrowRight:1, ArrowLeft:-1 }[e.key]; if (d) { e.preventDefault(); const n = tabs[(i + d + 3) % 3]; n.focus(); setMode(n.dataset.mode); } });
});
setMode('type');
/* Runs once by itself when it comes into view, unless someone has already started. */
once(qa, .9, async () => { if (session > 1 || input.value || mode !== 'type' || document.activeElement === input) return; if (await autotype('collect the suit friday at 3')) submit(false, true); });
})();
