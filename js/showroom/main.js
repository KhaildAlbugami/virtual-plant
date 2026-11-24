// Model showroom, first scene: one machine at a time on a turntable in a grey studio.
// Next / Previous slide the turntables across the stage; "Open it up" takes the machine apart; pins tie labels to parts.
// Texts come from config/showroom.json; the portfolio bar counts the machine kinds in js/catalog.js.

import * as THREE from 'three';
import { createStage, makePlinth } from './stage.js';
import { compressorExhibit, transformerExhibit } from './exhibits.js';
import { loadBladeShapes } from '../bladeModel.js';
import { TYPES } from '../catalog.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));       // arrive
const easeIn = (t) => t * t * t;                                       // leave
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------------------------------------------------------------- tiny tween engine (runs inside the render loop)
const tweens = new Set();
function tween(dur, fn, ease = easeInOut) {
  if (reduce) dur = Math.min(dur, 0.05);
  return new Promise((done) => tweens.add({ t: 0, dur, fn, ease, done }));
}
function stepTweens(dt) {
  for (const tw of tweens) {
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    tw.fn(tw.ease(tw.t));
    if (tw.t >= 1) { tweens.delete(tw); tw.done(); }
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// ---------------------------------------------------------------- set up
const cfg = await fetch('config/showroom.json').then((r) => r.json());
document.documentElement.style.setProperty('--hand', cfg.brand.accent);
$('#brandName').textContent = cfg.brand.name;
$('#brandProduct').textContent = cfg.brand.product;

const stage = createStage($('#stage'));
const { camera } = stage;
const blades = await loadBladeShapes();

const slots = cfg.exhibits.map((ex) => ({ ex, item: null, plinth: null }));
function build(slot) {
  if (slot.item) return slot;
  const { ex } = slot;
  slot.item = ex.kind === 'airCompressor' ? compressorExhibit(blades.find((b) => b.machine === ex.id) || blades[0]) : transformerExhibit();
  slot.plinth = makePlinth();
  slot.plinth.spin.add(slot.item.group);
  slot.plinth.group.visible = false;
  stage.scene.add(slot.plinth.group);
  return slot;
}

const state = { i: 0, busy: false, open: 0, openTarget: 0, spin: 0.62, auto: true, vel: 0, drag: null };

// camera: an orbit position around a target that follows the machine's height (and the opened height)
const cam = { dist: 34, az: 0.66, el: 0.24, ty: 2.2 };
function frame(item, open) {
  const h = item.height + (item.openHeight - item.height) * open;
  return { ty: 0.2 + h * 0.4, dist: 30 + h * 1.15 };
}
function placeCamera() {
  const { dist, az, el, ty } = cam;
  camera.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(0, ty, 0);
}
// "screen left" on the floor, so machines slide off the side of the picture whatever the camera angle
const sideways = () => new THREE.Vector3(-Math.cos(cam.az), 0, Math.sin(cam.az));

// ---------------------------------------------------------------- cards
function titleHTML(ex, i) {
  const n = String(i + 1).padStart(2, '0'), of = String(cfg.exhibits.length).padStart(2, '0');
  return `
    <div class="eyebrow rise" style="--i:0"><span class="num">${n}</span><span>/ ${of}</span><span class="rule"></span><span>${esc(ex.area)} · ${esc(ex.id)}</span></div>
    <h1>${ex.title.map((t, k) => `<span class="line"><span style="--i:${k}">${esc(t)}</span></span>`).join('')}</h1>
    <p class="lead rise" style="--i:3">${esc(ex.lead)}</p>
    <div class="facts">${ex.facts.map(([v, l], k) => `<div class="rise" style="--i:${4 + k}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
    <div class="tag ${ex.status === 'live' ? 'live' : 'coming'} rise" style="--i:7"><i></i>${esc(ex.tag)}</div>`;
}

const MAP_ICON = '<svg viewBox="0 0 26 20"><path d="M3 4h20M3 8h20M3 12h20M3 16h20M7 2v16M13 2v16M19 2v16"/></svg>';

function cardHTML(ex) {
  const open = state.openTarget ? ex.close : ex.open;
  if (ex.status === 'live') {
    return `<div class="card">
      <span class="chip live rise" style="--i:1"><i></i>AI model · live</span>
      <p class="q rise" style="--i:2">${esc(ex.question)}</p>
      <h4 class="rise" style="--i:3">Goes in</h4>
      <ul class="ins rise" style="--i:3">${ex.takes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4 class="rise" style="--i:4">Comes out</h4>
      <div class="maps rise" style="--i:4">${ex.maps.map((m) => `<div>${MAP_ICON}${esc(m)}</div>`).join('')}</div>
      <ul class="nums rise" style="--i:5">${ex.numbers.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
      <p class="wait rise" style="--i:5">The colours come when the model answers: change an input and it replies in about 0.2 s.</p>
      <div class="actions rise" style="--i:6"><button class="btn hand" id="btnOpen">${esc(open)}<kbd>O</kbd></button></div>
    </div>`;
  }
  const [g, b] = ex.gives;
  const arc = 'M14 58 A42 42 0 0 1 98 58';
  const ticks = Array.from({ length: 11 }, (_, k) => {
    const a = Math.PI * (1 - k / 10), r0 = 47, r1 = k % 5 ? 50 : 53;
    return `M${56 + r0 * Math.cos(a)} ${58 - r0 * Math.sin(a)} L${56 + r1 * Math.cos(a)} ${58 - r1 * Math.sin(a)}`;
  }).join(' ');
  const segs = Array.from({ length: 14 }, (_, k) => `<rect class="dash" x="${4 + k * 7.4}" y="20" width="5" height="18" rx="1.5"/>`).join('');
  return `<div class="card pencil">
      <span class="chip coming rise" style="--i:1"><i></i>Model coming</span>
      <p class="q rise" style="--i:2">${esc(ex.question)}</p>
      <h4 class="rise" style="--i:3">Would take</h4>
      <ul class="would rise" style="--i:3">${ex.takes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4 class="rise" style="--i:4">Would show</h4>
      <div class="skel rise" style="--i:4">
        <figure>
          <svg viewBox="0 0 112 70">
            <defs><mask id="mkG"><path class="mk" d="${arc} ${ticks}" stroke="#fff" stroke-width="12" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></mask></defs>
            <g mask="url(#mkG)"><path class="dash" d="${arc}"/><path d="${ticks}" stroke-width="1"/></g>
            <text x="56" y="56" text-anchor="middle" font-size="15">—</text>
          </svg>
          <figcaption>${esc(g[1])}<span>${esc(g[2])}</span></figcaption>
        </figure>
        <figure>
          <svg viewBox="0 0 112 70">
            <defs><mask id="mkB"><path class="mk" d="M0 29 H112" stroke="#fff" stroke-width="40" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></mask></defs>
            <g mask="url(#mkB)">${segs}</g>
            <text x="4" y="56" font-size="15">—</text>
          </svg>
          <figcaption>${esc(b[1])}<span>${esc(b[2])}</span></figcaption>
        </figure>
      </div>
      <p class="fine rise" style="--i:5">No model yet. Nothing on this card is a prediction.</p>
      <div class="actions rise" style="--i:6"><button class="btn line" id="btnOpen">${esc(open)}<kbd>O</kbd></button></div>
    </div>`;
}

async function showCards(i, first = false) {
  const ex = cfg.exhibits[i];
  const title = $('#title'), card = $('#card');
  if (!first) { title.classList.replace('in', 'out'); card.classList.replace('in', 'out'); await wait(190); }
  title.className = 'title'; card.className = 'card-col';
  title.innerHTML = titleHTML(ex, i);
  card.innerHTML = cardHTML(ex);
  $('#btnOpen').onclick = () => toggleOpen();
  renderPins(slots[i].item, ex);
  renderBottom(i);
  void title.offsetWidth;
  requestAnimationFrame(() => { title.classList.add('in'); card.classList.add('in'); });
}
async function hideCards() {
  $('#title').classList.replace('in', 'out'); $('#card').classList.replace('in', 'out');
  await wait(190);
}

// ---------------------------------------------------------------- portfolio bar (one segment per machine kind) and next label
const kinds = Object.entries(TYPES).map(([key, t]) => {
  const st = cfg.portfolio.override[key] || (t.model === 'ready' ? 'live' : t.model === 'dev' ? 'dev' : 'coming');
  return { key, name: t.name, st };
}).sort((a, b) => ['live', 'dev', 'coming'].indexOf(a.st) - ['live', 'dev', 'coming'].indexOf(b.st));
const count = (s) => kinds.filter((k) => k.st === s).length;

function renderBottom(i) {
  const ex = cfg.exhibits[i];
  $('#portfolio').innerHTML = `
    <div class="pf-head"><span class="now">On stage <em>${esc(ex.title.join(' '))}</em> · highlighted below</span><b>Portfolio · ${kinds.length} kinds of machine</b>
      <span class="k"><i class="seg-live"></i>${count('live')} with a live model</span>
      <span class="k"><i class="seg-dev"></i>${count('dev')} in development</span>
      <span class="k"><i class="seg-coming"></i>${count('coming')} coming</span></div>
    <div class="bar">${kinds.map((k) => `<span class="seg-${k.st}${k.key === ex.kind ? ' here' : ''}" data-name="${esc(k.name)}" title="${esc(k.name)}"></span>`).join('')}</div>`;
  const nx = cfg.exhibits[(i + 1) % cfg.exhibits.length];
  $('#nextLabel').innerHTML = `Next<b>${esc(nx.title.join(' '))}</b>`;
}

// ---------------------------------------------------------------- pins
let pins = [];
function renderPins(item, ex) {
  $('#pins').innerHTML = '';
  pins = item.pins.map((p) => {
    const el = document.createElement('div');
    el.className = `pin ${p.kind} ${p.side}`;
    el.innerHTML = `<span class="stem"></span><span class="dot"></span><span class="lab">${esc(ex.pins[p.key] || p.key)}</span>`;
    $('#pins').appendChild(el);
    return { ...p, el };
  });
}
const v3 = new THREE.Vector3();
function updatePins(item) {
  const show = item.pinShow();
  const w = innerWidth, h = innerHeight;
  for (const p of pins) {
    p.obj.getWorldPosition(v3).project(camera);
    const vis = show > 0.01 && v3.z < 1;
    p.el.style.opacity = vis ? show : 0;
    if (vis) p.el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px)`;
  }
}

// ---------------------------------------------------------------- navigation
async function go(dir) {
  if (state.busy) return;
  state.busy = true;
  const from = slots[state.i], to = build(slots[(state.i + dir + slots.length) % slots.length]);
  const side = sideways().multiplyScalar(30);
  hideCards();
  if (state.openTarget) { state.openTarget = 0; await tween(0.7, (k) => (state.open = 1 - k)); }
  to.plinth.group.position.copy(side).multiplyScalar(-dir);
  to.plinth.group.visible = true;
  to.plinth.spin.rotation.y = state.spinAngle ?? 0;
  to.item.setOpen(0); to.item.enter();
  const c0 = { ...cam }, f1 = frame(to.item, 0);
  // the old turntable leaves, the new one arrives; the camera settles on the new machine's height
  const leave = tween(0.75, (k) => from.plinth.group.position.copy(side).multiplyScalar(dir * k), easeIn);
  await wait(320);
  state.i = (state.i + dir + slots.length) % slots.length;
  const arrive = tween(1.25, (k) => {
    to.plinth.group.position.copy(side).multiplyScalar(-dir * (1 - k));
    cam.ty = c0.ty + (f1.ty - c0.ty) * k; cam.dist = c0.dist + (f1.dist - c0.dist) * k;
  }, easeOut);
  await wait(560);
  showCards(state.i);
  await Promise.all([leave, arrive]);
  from.plinth.group.visible = false;
  state.busy = false;
}

async function toggleOpen() {
  if (state.busy) return;
  const item = slots[state.i].item, ex = cfg.exhibits[state.i];
  state.openTarget = state.openTarget ? 0 : 1;
  const btn = $('#btnOpen');
  if (btn) btn.innerHTML = `${esc(state.openTarget ? ex.close : ex.open)}<kbd>O</kbd>`;
  const a = state.open, b = state.openTarget, c0 = { ...cam }, f = frame(item, b);
  state.busy = true;
  await tween(1.3, (k) => {
    state.open = a + (b - a) * k;
    cam.ty = c0.ty + (f.ty - c0.ty) * k; cam.dist = c0.dist + (f.dist - c0.dist) * k;
    cam.el = c0.el + ((b ? 0.3 : 0.24) - c0.el) * k;
  });
  state.busy = false;
}

// ---------------------------------------------------------------- input: keys, buttons, drag to turn
$('#btnNext').onclick = () => go(1);
$('#btnPrev').onclick = () => go(-1);
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
$('#btnFull').onclick = full;
$('#btnKeys').onclick = () => { const k = $('#keys'); k.hidden = !k.hidden; $('#btnKeys').setAttribute('aria-expanded', !k.hidden); };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'pagedown') { e.preventDefault(); go(1); }
  else if (k === 'arrowleft' || k === 'pageup') { e.preventDefault(); go(-1); }
  else if (k === 'o') toggleOpen();
  else if (k === ' ') { e.preventDefault(); state.auto = !state.auto; }
  else if (k === 'f') full();
  else if (k === 'h') document.body.classList.toggle('clean');
  else if (k === 'escape') $('#keys').hidden = true;
});
const cv = $('#stage');
cv.addEventListener('pointerdown', (e) => { state.drag = { x: e.clientX, t: performance.now() }; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); });
cv.addEventListener('pointermove', (e) => {
  if (!state.drag) return;
  const now = performance.now(), dx = e.clientX - state.drag.x, dt = Math.max(1, now - state.drag.t) / 1000;
  const da = (dx / innerWidth) * Math.PI * 1.6;
  state.spinAngle += da;
  state.vel = da / dt;
  state.drag = { x: e.clientX, t: now };
});
const endDrag = () => { state.drag = null; cv.classList.remove('drag'); };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

// ---------------------------------------------------------------- layout and loop
function layout() {
  // the subject sits in the space between the title (left) and the card (right)
  stage.setShift(innerWidth > 1100 ? 0.045 : 0);
}
addEventListener('resize', layout);
layout();

state.spinAngle = -0.5;
const clock = new THREE.Clock();
let t = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  t += dt;
  stepTweens(dt);
  // turntable: drag gives it a push that settles back to the slow showroom turn
  if (!state.drag) {
    const target = state.auto ? 0.1 : 0;
    state.vel += (target - state.vel) * Math.min(1, dt * 1.6);
    state.spinAngle += state.vel * dt;
  }
  for (const s of slots) {
    if (!s.item || !s.plinth.group.visible) continue;
    s.plinth.spin.rotation.y = state.spinAngle;
    s.item.setOpen(s === slots[state.i] ? state.open : 0);
    s.item.update(t, dt);
  }
  placeCamera();
  stage.render();
  updatePins(slots[state.i].item);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- opening: lights rise, the camera glides in, the cards follow
const first = build(slots[0]);
first.plinth.group.visible = true;
first.item.enter();
const f0 = frame(first.item, 0);
cam.ty = f0.ty; cam.dist = f0.dist + 12; cam.el = 0.32;
stage.renderer.toneMappingExposure = 0.55;
loop();
$('#veil').classList.add('gone');
tween(2.4, (k) => {
  cam.dist = f0.dist + 12 * (1 - k); cam.el = 0.32 - 0.08 * k;
  stage.renderer.toneMappingExposure = 0.55 + 0.45 * k;
}, easeOut);
await wait(900);
showCards(0, true);

window.__showroom = { state, slots, cam, stage, go, toggleOpen };
