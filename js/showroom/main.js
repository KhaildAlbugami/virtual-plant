// The platform in one continuous 3D scene, three modes:
//   Showroom   one machine at a time on a turntable; Next / Previous slide turntables across the stage; O takes it apart.
//   Plant      the camera zooms out and the whole site grows out of a clay model base around the machine;
//              hover a machine for its card, click it to fly back into the showroom with it.
//   Dashboard  the camera tips over the plant, the plant blurs, and the compressor cards fly out of their machines.
// Texts come from config/showroom.json, the site layout from js/sites.js, the machine kinds from js/catalog.js.

import * as THREE from 'three';
import { createStage, makePlinth } from './stage.js';
import { compressorExhibit, transformerExhibit, pencilExhibit } from './exhibits.js';
import { BUILDERS } from '../equipment.js';
import { createPlant, BASE } from './plant.js';
import { createDashboard } from './dashboard.js';
import { loadBladeData } from '../bladeModel.js';
import { TYPES } from '../catalog.js';
import { SITES } from '../sites.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const easeIn = (t) => t * t * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, k) => a + (b - a) * k;
const logLerp = (a, b, k) => Math.exp(lerp(Math.log(a), Math.log(b), k));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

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

// ---------------------------------------------------------------- data
const cfg = await fetch('config/showroom.json').then((r) => r.json());
document.documentElement.style.setProperty('--hand', cfg.brand.accent);
$('#brandName').textContent = cfg.brand.name;
$('#brandProduct').textContent = cfg.brand.product;
const SITE = SITES[cfg.site] || SITES.industrial;
const data = await loadBladeData();

const statusOf = (key) => cfg.portfolio.override[key] || (TYPES[key]?.model === 'ready' ? 'live' : TYPES[key]?.model === 'dev' ? 'dev' : 'coming');
// order of the portfolio (and of the showroom): live, in development, coming; machines on this site first
const onSite = [...new Set(SITE.groups.flatMap((g) => g.devices.map((d) => d.type)))];
const rank = (key) => ['live', 'dev', 'coming'].indexOf(statusOf(key)) * 1000 + (onSite.includes(key) ? onSite.indexOf(key) : 500 + Object.keys(TYPES).indexOf(key));
const kinds = Object.entries(TYPES).map(([key, t]) => ({ key, name: t.name, st: statusOf(key) })).sort((a, b) => rank(a.key) - rank(b.key));
cfg.kinds = TYPES; cfg.kindsList = kinds;
const count = (s) => kinds.filter((k) => k.st === s).length;

/** A machine of this kind: on this site if there is one, otherwise on another sample site (shown, but not in this plant). */
function findDevice(kind) {
  const here = SITE.groups.flatMap((g) => g.devices.map((d) => ({ d, g }))).find((x) => x.d.type === kind);
  if (here) return null;                                        // resolved from the plant model once it exists
  for (const s of Object.values(SITES)) {
    if (s === SITE) continue;
    for (const g of s.groups) for (const d of g.devices) if (d.type === kind) {
      return { id: d.id, kind, name: d.name, type: TYPES[kind], group: { name: `${s.name} · ${g.name}` }, local: null, rot: 0, elsewhere: s.name };
    }
  }
  return { id: '', kind, name: TYPES[kind].name, type: TYPES[kind], group: { name: 'Not on the sample sites yet' }, local: null, rot: 0, elsewhere: true };
}
const splitName = (n) => { const w = n.split(' '); const h = Math.ceil(w.length / 2); return [w.slice(0, h).join(' '), w.slice(h).join(' ')].filter(Boolean); };

// ---------------------------------------------------------------- scene
const stage = createStage($('#stage'));
const { camera } = stage;
const plant = createPlant(SITE);
stage.scene.add(plant.root);
plant.setFocus(new THREE.Vector3()); plant.setGrow(0);
plant.markLive(plant.devices.filter((d) => statusOf(d.kind) === 'live'));
const dash = createDashboard({ el: $('#dash'), cfg, site: SITE, data, devices: plant.devices, onOpen: (kind) => openKind(kind) });

// exhibits: one slot per KIND of machine (the whole portfolio). The compressor and the transformer have their own
// exhibits (config "exhibits"); every other kind is drawn in pencil from its plant shape, with its plan from "signatures".
function genericTemplate(kind) {
  const t = TYPES[kind], st = statusOf(kind), sig = cfg.signatures[kind] || {};
  const takes = sig.takes || ['To be agreed with the team'];
  const gives = (sig.gives || (t.metrics || []).slice(0, 2).map(([l, u]) => [l, u])).map(([l, u]) => ['', l, u]);
  while (gives.length < 2) gives.push(['', 'To be agreed', '']);
  return {
    kind, kinds: [kind], status: st === 'dev' ? 'dev' : 'coming', generic: true,
    title: splitName(t.name), area: '{area}',
    lead: `${t.description} ${st === 'dev' ? 'Its model is being built by the team.' : 'The machine can be explored; its model is not built yet.'}`,
    facts: [[String(takes.length), 'inputs it would take'], [String(gives.length), 'answers it would give'], ['0', 'predictions so far']],
    tag: st === 'dev' ? 'In development · no answers shown until it is ready' : 'Placeholder · drawn, not computed',
    question: sig.question || `What will the ${t.name.toLowerCase()} do when conditions change?`,
    takes, gives, open: 'Take it apart', close: 'Put it back', pins: {},
  };
}
const slots = kinds.map((k) => {
  const tpl = cfg.exhibits.find((e) => (e.kinds || [e.kind]).includes(k.key)) || genericTemplate(k.key);
  return { kind: k.key, tpl, ex: null, dev: null, item: null, plinth: null };
});
const slotForKind = (kind) => slots.find((s) => s.kind === kind);
const deviceFor = (kind) => plant.devices.find((d) => d.kind === kind) || findDevice(kind);
function fill(slot, dev) {
  const tpl = slot.tpl;
  const b = data.blades.find((x) => x.machine === dev?.id);
  const sub = (s) => String(s).replace('{area}', dev?.group.name || '').replace('{blade}', b?.blade ?? '');
  return { ...tpl, id: dev?.id || '', area: sub(tpl.area), tag: sub(tpl.tag), kind: slot.kind,
    title: tpl.kind === slot.kind ? tpl.title : splitName(TYPES[slot.kind].name) };
}
function build(slot, dev = slot.dev || deviceFor(slot.kind)) {
  if (slot.item && slot.dev === dev) return slot;
  if (slot.item) { slot.plinth.group.removeFromParent(); slot.item.dispose(); }
  slot.dev = dev;
  slot.ex = fill(slot, dev);
  const t = TYPES[slot.kind];
  if (slot.tpl.kind === 'airCompressor') slot.item = compressorExhibit(data.blades.find((b) => b.machine === slot.ex.id) || data.blades[0]);
  else if (slot.tpl.kind === 'powerTransformer') slot.item = transformerExhibit();
  else {
    const params = { ...(t.params || {}), ...(dev?.def?.params && slot.kind !== 'overheadLine' ? dev.def.params : {}), ...(cfg.showParams?.[slot.kind] || {}) };
    slot.item = pencilExhibit(BUILDERS[t.builder] || BUILDERS.placeholder, params,
      { half: statusOf(slot.kind) === 'dev', plantScale: params.scale || (t.builder === 'pump' ? 1.4 : 1) });
  }
  slot.plinth = makePlinth();
  slot.plinth.spin.add(slot.item.group);
  slot.plinth.group.visible = false;
  stage.scene.add(slot.plinth.group);
  return slot;
}

const state = { mode: 'showroom', i: 0, busy: false, open: 0, openTarget: 0, auto: true, vel: 0, drag: null, spinAngle: -0.5, hover: null, selected: null };

// camera = orbit around a target; the plant view is far away and higher up
const cam = { tx: 0, ty: 2.2, tz: 0, dist: 34, az: 0.66, el: 0.24 };
const PLANT_VIEW = { dist: 520, el: 0.78 };
function frame(item, open) {
  const h = item.height + (item.openHeight - item.height) * open;
  return { ty: 0.2 + h * 0.4, dist: 30 + h * 1.15 };
}
const tgt = new THREE.Vector3();
function placeCamera() {
  const { dist, az, el } = cam;
  tgt.set(cam.tx, cam.ty, cam.tz);
  camera.position.set(cam.tx + Math.sin(az) * Math.cos(el) * dist, cam.ty + Math.sin(el) * dist, cam.tz + Math.cos(az) * Math.cos(el) * dist);
  camera.lookAt(tgt);
  stage.setTarget(tgt);
}
const sideways = () => new THREE.Vector3(-Math.cos(cam.az), 0, Math.sin(cam.az));
const nearestAngle = (to, from) => to + Math.round((from - to) / (Math.PI * 2)) * Math.PI * 2;

// the compressor's performance at its usual settings (a real answer of the team's scalar model)
function usualAnswer(dev) {
  const b = data.blades.find((x) => x.machine === dev.id);
  if (!b) return null;
  return data.performance(b, b.bladeInletAngle, b.simPressure);
}

// ---------------------------------------------------------------- showroom cards
function titleHTML(ex, i) {
  const n = String(i + 1).padStart(2, '0'), of = String(slots.length).padStart(2, '0');
  return `
    <div class="eyebrow rise" style="--i:0"><span class="num">${n}</span><span>/ ${of}</span><span class="rule"></span><span>${esc(ex.area)} · ${esc(ex.id)}</span></div>
    <h1>${ex.title.map((t, k) => `<span class="line"><span style="--i:${k}">${esc(t)}</span></span>`).join('')}</h1>
    <p class="lead rise" style="--i:3">${esc(ex.lead)}</p>
    <div class="facts">${ex.facts.map(([v, l], k) => `<div class="rise" style="--i:${4 + k}"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
    <div class="tag ${ex.status === 'live' ? 'live' : 'coming'} rise" style="--i:7"><i></i>${esc(ex.tag)}</div>`;
}
const MAP_ICON = '<svg viewBox="0 0 26 20"><path d="M3 4h20M3 8h20M3 12h20M3 16h20M7 2v16M13 2v16M19 2v16"/></svg>';
function skeletons(gives) {
  const [g, b] = gives;
  const arc = 'M14 58 A42 42 0 0 1 98 58';
  const ticks = Array.from({ length: 11 }, (_, k) => {
    const a = Math.PI * (1 - k / 10), r0 = 47, r1 = k % 5 ? 50 : 53;
    return `M${56 + r0 * Math.cos(a)} ${58 - r0 * Math.sin(a)} L${56 + r1 * Math.cos(a)} ${58 - r1 * Math.sin(a)}`;
  }).join(' ');
  const segs = Array.from({ length: 14 }, (_, k) => `<rect class="dash" x="${4 + k * 7.4}" y="20" width="5" height="18" rx="1.5"/>`).join('');
  return `<div class="skel rise" style="--i:4">
    <figure><svg viewBox="0 0 112 70">
      <defs><mask id="mkG"><path class="mk" d="${arc} ${ticks}" stroke="#fff" stroke-width="12" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></mask></defs>
      <g mask="url(#mkG)"><path class="dash" d="${arc}"/><path d="${ticks}" stroke-width="1"/></g>
      <text x="56" y="56" text-anchor="middle" font-size="15">—</text></svg>
      <figcaption>${esc(g[1])}<span>${esc(g[2])}</span></figcaption></figure>
    <figure><svg viewBox="0 0 112 70">
      <defs><mask id="mkB"><path class="mk" d="M0 29 H112" stroke="#fff" stroke-width="40" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></mask></defs>
      <g mask="url(#mkB)">${segs}</g><text x="4" y="56" font-size="15">—</text></svg>
      <figcaption>${esc(b[1])}<span>${esc(b[2])}</span></figcaption></figure>
  </div>`;
}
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
  return `<div class="card pencil">
      <span class="chip coming rise" style="--i:1"><i></i>${ex.status === 'dev' ? 'Model in development' : 'Model coming'}</span>
      <p class="q rise" style="--i:2">${esc(ex.question)}</p>
      <h4 class="rise" style="--i:3">Would take</h4>
      <ul class="would rise" style="--i:3">${ex.takes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <h4 class="rise" style="--i:4">Would show</h4>
      ${skeletons(ex.gives)}
      <p class="fine rise" style="--i:5">No model yet. Nothing on this card is a prediction.</p>
      <div class="actions rise" style="--i:6"><button class="btn line" id="btnOpen">${esc(open)}<kbd>O</kbd></button></div>
    </div>`;
}

// ---------------------------------------------------------------- plant cards
function plantTitleHTML() {
  const live = plant.devices.filter((d) => statusOf(d.kind) === 'live').length;
  const words = SITE.name.split(' '), half = Math.ceil(words.length / 2);
  const lines = [words.slice(0, half).join(' '), words.slice(half).join(' ')].filter(Boolean);
  return `
    <div class="eyebrow rise" style="--i:0"><span class="num">Plant</span><span class="rule"></span><span>${esc(SITE.place || '')}</span></div>
    <h1>${lines.map((t, k) => `<span class="line"><span style="--i:${k}">${esc(t)}</span></span>`).join('')}</h1>
    <p class="lead rise" style="--i:3">Every machine is a seat for a model. Point at one to see what it can answer; click to bring it into the showroom.</p>
    <div class="facts">
      <div class="rise" style="--i:4"><b>${plant.devices.length}</b><span>machines</span></div>
      <div class="rise" style="--i:5"><b>${SITE.groups.length}</b><span>buildings and yards</span></div>
      <div class="rise" style="--i:6"><b>${live}</b><span>with a live AI model</span></div>
    </div>`;
}
function plantCardHTML(dev) {
  if (!dev) {
    const live = plant.devices.filter((d) => statusOf(d.kind) === 'live');
    return `<div class="card">
      <h4 class="rise first" style="--i:1">How to read the model</h4>
      <ul class="inks rise" style="--i:2">
        <li><i class="ink-clay"></i><span><b>Clay</b>The machine as it is</span></li>
        <li><i class="ink-live"></i><span><b>Colour</b>A live AI model answers here</span></li>
        <li><i class="ink-dev"></i><span><b>Half colour</b>Model in development</span></li>
        <li><i class="ink-coming"></i><span><b>Pencil</b>Model coming</span></li>
      </ul>
      <h4 class="rise" style="--i:3">Live here</h4>
      <div class="live-list rise" style="--i:4">${live.map((d) => {
        const p = usualAnswer(d);
        return `<button data-dev="${esc(d.id)}"><i class="ink-live"></i><span><b>${esc(d.id)}</b>${esc(d.group.name)}</span>${p ? `<em>${(Math.max(0, p.pressure_loss) * 100).toFixed(1)}%<small>energy lost</small></em>` : ''}<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`;
      }).join('')}</div>
      <p class="wait rise" style="--i:5">Energy lost at each machine's usual settings, answered by the compressor model.</p>
    </div>`;
  }
  const st = statusOf(dev.kind), sig = cfg.signatures[dev.kind] || {}, canOpen = !!slotForKind(dev.kind);
  const chip = st === 'live' ? '<span class="chip live rise" style="--i:1"><i></i>AI model · live</span>'
    : st === 'dev' ? '<span class="chip coming rise" style="--i:1"><i></i>Model in development</span>'
    : '<span class="chip coming rise" style="--i:1"><i></i>Model coming</span>';
  const p = st === 'live' ? usualAnswer(dev) : null;
  return `<div class="card ${st === 'live' ? '' : 'pencil'}">
    ${chip}
    <p class="q rise" style="--i:2">${esc(dev.name)}</p>
    <p class="sub rise" style="--i:3">${esc(dev.group.name)} · ${esc(dev.type.name)}</p>
    ${p ? `<div class="answer rise" style="--i:3"><b>${(Math.max(0, p.pressure_loss) * 100).toFixed(1)}%</b><span>of the energy is lost at its usual settings. Air leaves at ${p.outlet_flow_angle_deg.toFixed(1)}°.</span></div>` : ''}
    ${sig.question ? `<h4 class="rise" style="--i:4">Its model will answer</h4><p class="ask rise" style="--i:4">${esc(sig.question)}</p>` : ''}
    ${st !== 'live' ? '<p class="fine rise" style="--i:5">No model yet. Nothing here is a prediction.</p>' : ''}
    <div class="actions rise" style="--i:6">${canOpen ? `<button class="btn ${st === 'live' ? 'hand' : 'line'}" data-dev="${esc(dev.id)}">Open in the showroom</button>` : ''}
      <button class="btn ghost" id="btnDeselect">Back</button></div>
  </div>`;
}

// ---------------------------------------------------------------- showing and hiding the side cards
async function swapCards(titleHtml, cardHtml, first = false) {
  const title = $('#title'), card = $('#card');
  if (!first && (title.classList.contains('in') || card.classList.contains('in'))) {
    if (titleHtml != null) title.classList.replace('in', 'out');
    card.classList.replace('in', 'out');
    await wait(190);
  }
  if (titleHtml != null) { title.className = 'title'; title.innerHTML = titleHtml; }
  card.className = 'card-col';
  card.innerHTML = cardHtml;
  wireCard();
  void card.offsetWidth;
  requestAnimationFrame(() => { title.classList.add('in'); card.classList.add('in'); });
}
async function hideCards() {
  $('#title').classList.replace('in', 'out'); $('#card').classList.replace('in', 'out');
  await wait(190);
}
function wireCard() {
  const o = $('#btnOpen'); if (o) o.onclick = () => toggleOpen();
  document.querySelectorAll('#card [data-dev]').forEach((b) => (b.onclick = () => toShowroom(plant.byId.get(b.dataset.dev))));
  const d = $('#btnDeselect'); if (d) d.onclick = () => selectDevice(null);
}
const showShowroomCards = (first) => { const s = slots[state.i]; renderPins(); renderBottom(); return swapCards(titleHTML(s.ex, state.i), cardHTML(s.ex), first); };
const showPlantCards = () => { renderPins(); renderBottom(); return swapCards(plantTitleHTML(), plantCardHTML(state.selected)); };

// ---------------------------------------------------------------- portfolio bar (one segment per machine kind) and next label
function renderBottom() {
  const here = state.mode === 'showroom' ? slots[state.i].ex?.kind : state.selected?.kind;
  const name = state.mode === 'showroom' ? slots[state.i].ex?.title.join(' ') : state.selected?.type.name;
  $('#portfolio').innerHTML = `
    <div class="pf-head">${here ? `<span class="now">${state.mode === 'showroom' ? 'On stage' : 'Selected'} <em>${esc(name)}</em> · highlighted below</span>` : ''}<b>Portfolio · ${kinds.length} kinds of machine</b>
      <span class="k"><i class="seg-live"></i>${count('live')} with a live model</span>
      <span class="k"><i class="seg-dev"></i>${count('dev')} in development</span>
      <span class="k"><i class="seg-coming"></i>${count('coming')} coming</span></div>
    <div class="bar">${kinds.map((k) => `<button class="seg-${k.st}${k.key === here ? ' here' : ''}" data-kind="${k.key}" title="${esc(k.name)}" aria-label="${esc(k.name)}"></button>`).join('')}</div>`;
  document.querySelectorAll('#portfolio [data-kind]').forEach((b) => (b.onclick = () => openKind(b.dataset.kind)));
  const nx = slots[(state.i + 1) % slots.length];
  $('#nextLabel').innerHTML = `Next<b>${esc((nx.ex || nx.tpl).title.join(' '))}</b>`;
}

// ---------------------------------------------------------------- pins: parts of the machine (showroom), buildings and machines (plant)
let pins = [];
function renderPins() {
  const layer = $('#pins');
  layer.innerHTML = '';
  if (state.mode === 'showroom') {
    const s = slots[state.i];
    pins = s.item.pins.map((p) => {
      const el = document.createElement('div');
      el.className = `pin ${p.kind} ${p.side}`;
      el.innerHTML = `<span class="stem"></span><span class="dot"></span><span class="lab">${esc(s.ex.pins[p.key] || p.key)}</span>`;
      layer.appendChild(el);
      return { obj: p.obj, el, show: () => s.item.pinShow() };
    });
  } else if (state.mode === 'plant') {
    const groupPins = plant.groups.map(({ g, label }, k) => {
      const el = document.createElement('div');
      el.className = 'gpin';
      el.style.setProperty('--k', k);
      el.innerHTML = `<span>${esc(g.name)}</span>`;
      layer.appendChild(el);
      return { obj: label, el, show: () => 1 };
    });
    const devPins = plant.devices.map((d) => {
      const el = document.createElement('button');
      el.className = `dpin st-${statusOf(d.kind)}`;
      el.setAttribute('aria-label', d.name);
      el.innerHTML = '<i></i>';
      el.onclick = () => clickDevice(d);
      el.onmouseenter = () => setHover(d); el.onmouseleave = () => setHover(null);
      layer.appendChild(el);
      return { obj: d.anchor, el, dev: d, show: () => 1 };
    });
    pins = [...groupPins, ...devPins];
  } else pins = [];
}
const v3 = new THREE.Vector3();
function updatePins() {
  const w = innerWidth, h = innerHeight;
  for (const p of pins) {
    const s = p.show();
    p.obj.getWorldPosition(v3).project(camera);
    const vis = s > 0.01 && v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05;
    p.el.style.opacity = vis ? s : 0;
    p.el.style.pointerEvents = vis ? '' : 'none';
    if (vis) p.el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px)`;
    if (p.dev) p.el.classList.toggle('on', state.hover === p.dev || state.selected === p.dev);
  }
  // the pop-over card follows the machine the pointer is on
  const pop = $('#pop');
  if (state.mode === 'plant' && state.hover && !state.busy) {
    state.hover.anchor.getWorldPosition(v3).project(camera);
    pop.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px)`;
  }
}
const screenOf = (obj) => { obj.getWorldPosition(v3).project(camera); return { x: ((v3.x + 1) / 2) * innerWidth, y: ((1 - v3.y) / 2) * innerHeight }; };

// ---------------------------------------------------------------- showroom: next / previous, take apart
const go = (dir) => goTo((state.i + dir + slots.length) % slots.length, dir);
/** Slide to any machine kind: the turntables move left or right, the closer way round. */
async function goTo(index, dir) {
  if (state.busy || state.mode !== 'showroom' || index === state.i) return;
  if (!dir) { const d = (index - state.i + slots.length) % slots.length; dir = d <= slots.length / 2 ? 1 : -1; }
  state.busy = true;
  const from = slots[state.i], to = build(slots[index]);
  const side = sideways().multiplyScalar(30);
  hideCards();
  if (state.openTarget) { state.openTarget = 0; await tween(0.7, (k) => (state.open = 1 - k)); }
  resetExhibit(to);
  to.plinth.group.position.copy(side).multiplyScalar(-dir);
  to.plinth.group.visible = true;
  to.item.setOpen(0); to.item.enter();
  const c0 = { ...cam }, f1 = frame(to.item, 0);
  const leave = tween(0.75, (k) => from.plinth.group.position.copy(side).multiplyScalar(dir * k), easeIn);
  await wait(320);
  state.i = index;
  const arrive = tween(1.25, (k) => {
    to.plinth.group.position.copy(side).multiplyScalar(-dir * (1 - k));
    cam.ty = lerp(c0.ty, f1.ty, k); cam.dist = lerp(c0.dist, f1.dist, k);
  }, easeOut);
  await wait(560);
  showShowroomCards();
  await Promise.all([leave, arrive]);
  from.plinth.group.visible = false;
  state.busy = false;
}
async function toggleOpen() {
  if (state.busy || state.mode !== 'showroom') return;
  const item = slots[state.i].item, ex = slots[state.i].ex;
  state.openTarget = state.openTarget ? 0 : 1;
  const btn = $('#btnOpen');
  if (btn) btn.innerHTML = `${esc(state.openTarget ? ex.close : ex.open)}<kbd>O</kbd>`;
  const a = state.open, b = state.openTarget, c0 = { ...cam }, f = frame(item, b);
  state.busy = true;
  await tween(1.3, (k) => {
    state.open = lerp(a, b, k);
    cam.ty = lerp(c0.ty, f.ty, k); cam.dist = lerp(c0.dist, f.dist, k); cam.el = lerp(c0.el, b ? 0.3 : 0.24, k);
  });
  state.busy = false;
}
function resetExhibit(s) {
  s.item.group.scale.setScalar(1); s.item.group.position.set(0, 0, 0); s.item.group.rotation.y = 0;
  s.plinth.setFade(1); s.plinth.group.position.set(0, 0, 0);
}

// ---------------------------------------------------------------- mode changes (one continuous camera)
function setModeUI(mode) {
  state.mode = mode;
  document.body.dataset.mode = mode;
  document.querySelectorAll('.modes button').forEach((b) => (b.dataset.mode === mode ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
}

/** Showroom -> plant: the camera pulls back and up, the turntable melts away, and the plant grows out of its base
 *  around the machine, which settles into its real place. */
async function showroomToPlant(stay = true) {
  const s = slots[state.i], dev = s.dev;
  hideCards(); $('#pins').innerHTML = ''; pins = [];
  if (state.openTarget) { state.openTarget = 0; await tween(0.6, (k) => (state.open = 1 - k)); }
  // the plant is placed so this machine stands on the turntable; a machine that is not on this site just fades away
  const here = !!dev?.local;
  const at = here ? dev.local : new THREE.Vector3(0, BASE, 0);
  plant.root.position.set(-at.x, 0, -at.z);
  plant.setFocus(at);
  if (here) dev.wrap.visible = false;
  const spin0 = state.spinAngle, spin1 = here ? nearestAngle(dev.rot + s.item.plantYaw, spin0) : spin0;
  const c0 = { ...cam }, yLand = at.y - s.plinth.top;
  const endScale = here ? s.item.plantScale : 0.001;
  state.vel = 0;
  setModeUI('plant');
  let wide = false;
  await tween(3.0, (k) => {
    const a = smooth(k / 0.45), b = smooth((k - 0.15) / 0.85);
    state.spinAngle = lerp(spin0, spin1, a);
    s.item.group.scale.setScalar(lerp(1, endScale, a));
    s.item.group.position.y = lerp(0, yLand, a);
    s.plinth.setFade(1 - smooth(k / 0.35));
    plant.setGrow(smooth((k - 0.12) / 0.8));
    cam.tx = lerp(c0.tx, plant.root.position.x, b); cam.tz = lerp(c0.tz, plant.root.position.z, b);
    cam.ty = lerp(c0.ty, BASE, b);
    cam.dist = logLerp(c0.dist, PLANT_VIEW.dist, b);
    cam.el = lerp(c0.el, PLANT_VIEW.el, b);
    stage.setFog(logLerp(46, 700, b), logLerp(120, 2200, b));
    if (!wide && k > 0.3) { stage.setShadowSpan(190); wide = true; }
  }, (x) => x);
  if (here) dev.wrap.visible = true;
  s.plinth.group.visible = false;
  resetExhibit(s);
  state.selected = null;
  if (stay) { document.body.classList.add('guides'); showPlantCards(); }
}

/** Plant -> showroom with a machine: the camera flies down to it, the plant sinks back into its base around it,
 *  and a turntable rises under it. */
async function plantToShowroom(dev) {
  const slot = slotForKind(dev.kind);
  if (!slot) return;
  hideCards(); $('#pins').innerHTML = ''; pins = []; setHover(null);
  document.body.classList.remove('guides');
  // move everything so the machine sits at the centre of the studio (invisible: camera and plant move together).
  // A machine that is not on this site rises at the centre of the plant instead.
  const here = !!dev.local;
  const at = here ? dev.local : new THREE.Vector3(-plant.root.position.x, BASE, -plant.root.position.z);
  const wx = plant.root.position.x + at.x, wz = plant.root.position.z + at.z;
  plant.root.position.x -= wx; plant.root.position.z -= wz; cam.tx -= wx; cam.tz -= wz;
  plant.setFocus(at);
  // the exhibit takes the machine's place at plant size, then grows into the showroom
  slots.forEach((s) => s.plinth && (s.plinth.group.visible = false));
  build(slot, dev);
  state.i = slots.indexOf(slot);
  resetExhibit(slot);
  const yLand = at.y - slot.plinth.top;
  state.spinAngle = dev.rot + slot.item.plantYaw;
  const startScale = here ? slot.item.plantScale : 0.001;
  slot.item.group.scale.setScalar(startScale); slot.item.group.position.y = yLand;
  slot.plinth.setFade(0); slot.plinth.group.visible = true;
  slot.item.setOpen(0); slot.item.enter();
  if (here) dev.wrap.visible = false;
  state.open = 0; state.openTarget = 0;
  const c0 = { ...cam }, f = frame(slot.item, 0);
  let near = false;
  setModeUI('showroom');
  await tween(3.0, (k) => {
    const a = smooth((k - 0.45) / 0.5), b = smooth(k / 0.9);
    plant.setGrow(1 - smooth(k / 0.75));
    cam.tx = lerp(c0.tx, 0, b); cam.tz = lerp(c0.tz, 0, b); cam.ty = lerp(c0.ty, f.ty, b);
    cam.dist = logLerp(c0.dist, f.dist, b); cam.el = lerp(c0.el, 0.24, b);
    stage.setFog(logLerp(700, 46, b), logLerp(2200, 120, b));
    slot.item.group.scale.setScalar(lerp(startScale, 1, a));
    slot.item.group.position.y = lerp(yLand, 0, a);
    slot.plinth.setFade(smooth((k - 0.55) / 0.4));
    if (!near && k > 0.6) { stage.setShadowSpan(12); near = true; }
  }, (x) => x);
  if (here) dev.wrap.visible = true;
  plant.setGrow(0);
  resetExhibit(slot);
  showShowroomCards();
}

/** Plant -> dashboard: the camera tips over the plant, the plant blurs, the compressor cards fly out of their machines. */
async function plantToDashboard() {
  hideCards(); setHover(null);
  const from = {};
  for (const c of dash.comps) from[c.d.id] = screenOf(c.d.anchor);
  $('#pins').innerHTML = ''; pins = [];
  document.body.classList.remove('guides');
  setModeUI('dashboard');
  const c0 = { ...cam };
  document.body.classList.add('blurred');
  const t = tween(1.4, (k) => { cam.el = lerp(c0.el, 1.3, k); cam.dist = lerp(c0.dist, PLANT_VIEW.dist * 1.08, k); });
  await wait(250);
  dash.open(from);
  await t;
}
async function dashboardToPlant(stay = true) {
  await dash.close();
  document.body.classList.remove('blurred');
  setModeUI('plant');
  const c0 = { ...cam };
  await tween(1.2, (k) => { cam.el = lerp(c0.el, PLANT_VIEW.el, k); cam.dist = lerp(c0.dist, PLANT_VIEW.dist, k); });
  if (stay) { document.body.classList.add('guides'); showPlantCards(); }
}

async function setMode(mode, dev) {
  if (state.busy || (mode === state.mode && !dev)) return;
  state.busy = true;
  try {
    // every change goes through the plant; the plant's own cards show only when the plant is where we stop
    if (state.mode === 'showroom' && mode !== 'showroom') await showroomToPlant(mode === 'plant');
    if (state.mode === 'dashboard' && mode !== 'dashboard') await dashboardToPlant(mode === 'plant');
    if (mode === 'dashboard' && state.mode === 'plant') await plantToDashboard();
    if (mode === 'showroom' && state.mode === 'plant') await plantToShowroom(dev || slots[state.i].dev);
  } finally { state.busy = false; }
}
const toShowroom = (dev) => setMode('showroom', dev);

// ---------------------------------------------------------------- plant: hover card, click, select
function setHover(d) {
  if (state.hover === d) return;
  state.hover = d;
  plant.setHover(state.mode === 'plant' ? d : null);
  document.body.classList.toggle('pointing', !!d);
  const pop = $('#pop');
  if (!d || state.mode !== 'plant') { pop.classList.remove('show'); return; }
  const st = statusOf(d.kind), sig = cfg.signatures[d.kind] || {}, p = st === 'live' ? usualAnswer(d) : null;
  pop.className = `pop st-${st}`;
  pop.innerHTML = `<div class="pop-c">
    <span class="pop-s"><i></i>${st === 'live' ? 'AI model · live' : st === 'dev' ? 'Model in development' : 'Model coming'}</span>
    <b>${esc(d.name)}</b><span class="pop-g">${esc(d.group.name)}</span>
    ${p ? `<div class="pop-a"><em>${(Math.max(0, p.pressure_loss) * 100).toFixed(1)}%</em><span>energy lost at usual settings</span></div>`
      : sig.question ? `<p>${esc(sig.question)}</p>` : ''}
    ${slotForKind(d.kind) ? '<span class="pop-go">Click to open in the showroom →</span>' : '<span class="pop-go">Click for details</span>'}
  </div>`;
  requestAnimationFrame(() => pop.classList.add('show'));
}
function selectDevice(d) {
  state.selected = d;
  renderBottom();
  swapCards(null, plantCardHTML(d));
}
function clickDevice(d) {
  if (state.mode !== 'plant' || state.busy) return;
  if (slotForKind(d.kind)) toShowroom(d);
  else selectDevice(d);
}
/** Open a kind of machine in the showroom from anywhere (portfolio bar, dashboard tiles). */
function openKind(kind) {
  const slot = slotForKind(kind);
  if (!slot || state.busy) return;
  if (state.mode === 'showroom') goTo(slots.indexOf(slot));
  else setMode('showroom', slot.dev && slot.dev.kind === kind ? slot.dev : deviceFor(kind));
}

// ---------------------------------------------------------------- input
$('#btnNext').onclick = () => go(1);
$('#btnPrev').onclick = () => go(-1);
document.querySelectorAll('.modes button').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
$('#btnFull').onclick = full;
$('#btnKeys').onclick = () => { const k = $('#keys'); k.hidden = !k.hidden; $('#btnKeys').setAttribute('aria-expanded', !k.hidden); };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowright' || k === 'pagedown') { e.preventDefault(); go(1); }
  else if (k === 'arrowleft' || k === 'pageup') { e.preventDefault(); go(-1); }
  else if (k === '1') setMode('plant');
  else if (k === '2') setMode('showroom');
  else if (k === '3') setMode('dashboard');
  else if (k === 'o') toggleOpen();
  else if (k === ' ') { e.preventDefault(); state.auto = !state.auto; }
  else if (k === 'f') full();
  else if (k === 'h') document.body.classList.toggle('clean');
  else if (k === 'escape') { $('#keys').hidden = true; if (state.mode === 'plant' && state.selected) selectDevice(null); }
});

const cv = $('#stage');
const ndc = new THREE.Vector2();
cv.addEventListener('pointerdown', (e) => {
  state.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() };
  cv.setPointerCapture(e.pointerId); cv.classList.add('drag');
});
cv.addEventListener('pointermove', (e) => {
  if (!state.drag) {
    if (state.mode === 'plant' && !state.busy) {
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      setHover(plant.pick(ndc, camera));
    }
    return;
  }
  const now = performance.now(), dx = e.clientX - state.drag.x, dy = e.clientY - state.drag.y, dt = Math.max(1, now - state.drag.t) / 1000;
  if (state.mode === 'showroom' && !state.busy) {
    const da = (dx / innerWidth) * Math.PI * 1.6;
    state.spinAngle += da; state.vel = da / dt;
  } else if (state.mode === 'plant' && !state.busy) {
    cam.az -= (dx / innerWidth) * Math.PI;
    cam.el = clamp(cam.el + (dy / innerHeight) * 1.2, 0.35, 1.25);
  }
  state.drag.x = e.clientX; state.drag.y = e.clientY; state.drag.t = now;
});
const endDrag = (e) => {
  const d = state.drag; state.drag = null; cv.classList.remove('drag');
  if (d && e.type === 'pointerup' && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5 && state.mode === 'plant') {
    if (state.hover) clickDevice(state.hover); else if (state.selected) selectDevice(null);
  }
};
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('wheel', (e) => {
  if (state.mode !== 'plant' || state.busy) return;
  e.preventDefault();
  cam.dist = clamp(cam.dist * Math.exp(e.deltaY * 0.0012), 140, 800);
}, { passive: false });

// ---------------------------------------------------------------- layout and loop
function layout() { stage.setShift(innerWidth > 1100 ? 0.045 : 0); dash.resize(); }
addEventListener('resize', layout);
layout();

const clock = new THREE.Clock();
let t = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  t += dt;
  stepTweens(dt);
  if (state.mode === 'showroom' && !state.drag && !state.busy) {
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
  plant.update(t, dt);
  dash.update(dt);
  placeCamera();
  stage.render();
  updatePins();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- opening: lights rise, the camera glides in, the cards follow
const first = build(slots[0]);
first.plinth.group.visible = true;
first.item.enter();
const f0 = frame(first.item, 0);
cam.ty = f0.ty; cam.dist = f0.dist + 12; cam.el = 0.32;
stage.renderer.toneMappingExposure = 0.55;
setModeUI('showroom');
loop();
$('#veil').classList.add('gone');
tween(2.4, (k) => {
  cam.dist = f0.dist + 12 * (1 - k); cam.el = 0.32 - 0.08 * k;
  stage.renderer.toneMappingExposure = 0.55 + 0.45 * k;
}, easeOut);
await wait(900);
showShowroomCards(true);

window.__showroom = { state, slots, cam, stage, plant, dash, go, goTo, openKind, toggleOpen, setMode };
