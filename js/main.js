import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TYPES, CATEGORIES, MODEL_STATUS } from './catalog.js';
import { ZONES, DEVICES, LINKS } from './layout.js';
import { BUILDERS } from './builders.js';
import { DummyFeed, format } from './dummy.js';
import { buildSite, buildNetwork } from './site.js';

const ACCENT = new THREE.Color(0x4c8dff);
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ renderer, scene, camera
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// The site does not move, so shadows are drawn once (and again when a 3D file loads), not every frame.
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
$('#stage').appendChild(renderer.domElement);

const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
labels.domElement.className = 'labels';
$('#stage').appendChild(labels.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0f12);
scene.fog = new THREE.Fog(0x0d0f12, 280, 620);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

scene.add(new THREE.HemisphereLight(0xdfe6f0, 0x202226, 0.7));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(90, 160, 70);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 140, bottom: -140, near: 10, far: 450 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.4;
scene.add(sun);

const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 1500);
const HOME = { pos: new THREE.Vector3(30, 150, 205), target: new THREE.Vector3(0, 0, -5) };
camera.position.copy(HOME.pos);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.42;
controls.minDistance = 6;
controls.maxDistance = 420;

buildSite(scene, ZONES);

// ------------------------------------------------------------------ devices
const devices = new Map();
const pickables = [];
const animators = [];
const gltf = new GLTFLoader();

function autoPlace(list) {
  const used = {};
  return list.map((d) => {
    if (d.pos) return d;
    const z = ZONES[d.zone];
    if (!z) return { ...d, pos: [0, 0] };
    const k = (used[d.zone] = (used[d.zone] || 0) + 1) - 1;
    const perRow = Math.max(1, Math.floor((z.size[0] - 10) / 12));
    return { ...d, pos: [z.center[0] - z.size[0] / 2 + 8 + (k % perRow) * 12, z.center[1] + z.size[1] / 2 - 8 - Math.floor(k / perRow) * 12] };
  });
}

// Merge the parts of a device that never move into one mesh per material: far fewer draw calls.
// Moving parts are found by running the device's animation twice and seeing which meshes change.
function mergeStatic(group, obj) {
  const anims = [];
  obj.traverse((o) => { if (o.userData.animate) anims.push(o.userData.animate); });
  const meshes = [];
  obj.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) meshes.push(o); });
  const snap = () => { group.updateMatrixWorld(true); return meshes.map((m) => [m.matrixWorld.clone(), m.visible, m.material.emissiveIntensity, m.material.opacity]); };
  const base = snap();
  const moving = new Set();
  for (const t of [0.37, 2.11]) {
    anims.forEach((a) => a(t, 0.016));
    snap().forEach((v, i) => {
      const b = base[i];
      if (!v[0].equals(b[0]) || v[1] !== b[1] || v[2] !== b[2] || v[3] !== b[3]) moving.add(meshes[i]);
    });
  }
  anims.forEach((a) => a(0, 0.016));
  group.updateMatrixWorld(true);
  const inv = obj.matrixWorld.clone().invert();
  const buckets = new Map();
  for (const m of meshes) {
    if (moving.has(m) || !m.visible) continue;
    let anc = m.parent, skip = false;
    while (anc && anc !== obj) { if (moving.has(anc)) skip = true; anc = anc.parent; }
    if (skip) continue;
    const g = m.geometry;
    const key = [m.material.uuid, !!m.userData.noPick, !!m.userData.noShadow, !!g.index, Object.keys(g.attributes).sort().join()].join('|');
    (buckets.get(key) || buckets.set(key, []).get(key)).push(m);
  }
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld)));
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, list[0].material);
    mm.userData = { noPick: list[0].userData.noPick, noShadow: list[0].userData.noShadow };
    obj.add(mm);
    list.forEach((m) => m.parent.remove(m));
  }
}

function prepareMeshes(dev, obj) {
  const clones = new Map();
  obj.traverse((o) => {
    if (o.userData.animate) animators.push(o.userData.animate);
    if (!o.isMesh) return;
    o.castShadow = !o.userData.noShadow;
    o.receiveShadow = true;
    if (!clones.has(o.material)) {
      const c = o.material.clone();
      c.userData.e0 = c.emissive ? c.emissive.clone() : null;
      c.userData.ei0 = c.emissiveIntensity;
      c.userData.glow = !c.emissive || c.emissive.getHex() !== 0 || c.userData.skipHL;
      clones.set(o.material, c);
      dev.materials.push(c);
    }
    o.material = clones.get(o.material);
    if (!o.userData.noPick) { o.userData.deviceId = dev.id; pickables.push(o); dev.pickables.push(o); }
  });
}

const seen = new Set();
for (const def of autoPlace(DEVICES)) {
  if (seen.has(def.id)) { console.warn(`[plant] duplicate id ${def.id}`); continue; }
  seen.add(def.id);
  const type = TYPES[def.type];
  if (!type) { console.warn(`[plant] ${def.id}: unknown type "${def.type}"`); continue; }
  if (!ZONES[def.zone]) console.warn(`[plant] ${def.id}: unknown zone "${def.zone}"`);
  const params = { ...(type.params || {}), ...(def.params || {}) };
  const build = BUILDERS[type.builder] || BUILDERS.placeholder;
  const obj = build(params);
  obj.scale.setScalar(params.scale || 1);

  const group = new THREE.Group();
  group.add(obj);
  group.position.set(def.pos[0], 0, def.pos[1]);
  group.rotation.y = THREE.MathUtils.degToRad(def.rot || 0);
  scene.add(group);
  mergeStatic(group, obj);

  const dev = {
    id: def.id, def, type, group, materials: [], pickables: [],
    name: def.name || `${type.name} ${def.id.toUpperCase()}`,
    feed: new DummyFeed(def.id, type.metrics, def.alarm),
  };
  prepareMeshes(dev, obj);

  if (type.gltf) {
    gltf.load(type.gltf, (res) => {
      group.remove(obj);
      res.scene.scale.setScalar(params.scale || 1);
      group.add(res.scene);
      prepareMeshes(dev, res.scene);
      renderer.shadowMap.needsUpdate = true;
      dev.box = new THREE.Box3().setFromObject(group);
    }, undefined, () => console.warn(`[plant] ${def.id}: could not load ${type.gltf}`));
  }

  group.updateMatrixWorld(true);
  dev.box = new THREE.Box3().setFromObject(group);
  const c = dev.box.getCenter(new THREE.Vector3());

  const el = document.createElement('button');
  el.className = 'dlabel';
  el.dataset.status = type.model;
  if (def.alarm) el.dataset.alarm = '1';
  el.innerHTML = `<i></i>${dev.name}`;
  el.addEventListener('click', (e) => { e.stopPropagation(); select(dev.id); });
  el.addEventListener('pointerenter', () => setHover(dev.id));
  el.addEventListener('pointerleave', () => setHover(null));
  dev.label = new CSS2DObject(el);
  dev.label.position.set(c.x, dev.box.max.y + 2, c.z);
  scene.add(dev.label);

  devices.set(def.id, dev);
}

// network
const anchors = new Map([...devices].map(([id, d]) => [id, d.box.getCenter(new THREE.Vector3())]));
const network = buildNetwork(LINKS, anchors);
scene.add(network.group);
animators.push(network.animate);

// selection ring
const selRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.15, 64), new THREE.MeshBasicMaterial({ color: 0x4c8dff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
selRing.rotation.x = -Math.PI / 2;
selRing.visible = false;
scene.add(selRing);

// ------------------------------------------------------------------ highlight
let hovered = null, selected = null;
function paint(dev) {
  if (!dev) return;
  const level = dev.id === selected ? 2 : dev.id === hovered ? 1 : 0;
  for (const m of dev.materials) {
    if (m.userData.glow) continue;
    if (level) { m.emissive.copy(ACCENT); m.emissiveIntensity = level === 2 ? 0.08 : 0.12; }
    else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.ei0; }
  }
  dev.label.element.classList.toggle('hover', level === 1);
  dev.label.element.classList.toggle('active', level === 2);
}
function setHover(id) {
  if (id === hovered) return;
  const prev = hovered;
  hovered = id;
  paint(devices.get(prev));
  paint(devices.get(id));
  renderer.domElement.style.cursor = id ? 'pointer' : '';
  document.querySelectorAll('.dev-item').forEach((n) => n.classList.toggle('hover', n.dataset.id === id));
}

// ------------------------------------------------------------------ camera flights
let flight = null;
function flyTo(pos, target, dur = 1.2) {
  flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), dur: dur * 1000 };
}
function flyToBox(box) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y * 1.3, s.z), dist = r * 1.35 + 12;
  const dir = new THREE.Vector3().subVectors(camera.position, controls.target).setY(0);
  if (dir.lengthSq() < 1) dir.set(0, 0, 1);
  dir.normalize();
  const el = 0.55;
  const target = new THREE.Vector3(c.x, Math.min(c.y, 6), c.z);
  flyTo(target.clone().addScaledVector(dir, dist * Math.cos(el)).add(new THREE.Vector3(0, dist * Math.sin(el), 0)), target);
}
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

// ------------------------------------------------------------------ panel
const panel = $('#panel');
let panelRows = [];
function select(id, { fly = true } = {}) {
  const prev = selected;
  selected = id;
  paint(devices.get(prev));
  const dev = devices.get(id);
  document.querySelectorAll('.dev-item').forEach((n) => n.classList.toggle('active', n.dataset.id === id));
  if (!dev) { panel.hidden = true; selRing.visible = false; return; }
  paint(dev);
  if (fly) flyToBox(dev.box);
  const s = dev.box.getSize(new THREE.Vector3()), c = dev.box.getCenter(new THREE.Vector3());
  selRing.scale.setScalar(Math.max(s.x, s.z) * 0.62 + 1.5);
  selRing.position.set(c.x, 0.2, c.z);
  selRing.visible = true;
  renderPanel(dev);
  document.querySelector(`.dev-item[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
}

function renderPanel(dev) {
  const st = MODEL_STATUS[dev.type.model] || MODEL_STATUS.planned;
  const zone = ZONES[dev.def.zone];
  dev.feed.warm(clock.elapsedTime);
  const metrics = dev.type.metrics || [];
  panel.innerHTML = `
    <div class="p-head">
      <div>
        <div class="p-type">${dev.type.name}</div>
        <h2>${dev.name}</h2>
        <div class="p-meta">${dev.id.toUpperCase()} · ${zone ? zone.name : dev.def.zone} · ${CATEGORIES[dev.type.category] || ''}</div>
      </div>
      <button class="icon-btn" id="pClose" aria-label="Close">✕</button>
    </div>
    <div class="badges">
      <span class="badge" data-status="${dev.type.model}"><i></i>${st.label}</span>
      ${dev.def.alarm ? `<span class="badge warn"><i></i>${dev.def.alarm.text}</span>` : '<span class="badge ok"><i></i>Normal</span>'}
    </div>
    <p class="p-desc">${dev.type.description || ''}</p>
    <div class="p-sec"><span>Live readings</span><span class="dummy">Dummy data</span></div>
    <div class="metrics">${metrics.map((m, i) => `
      <div class="metric ${dev.def.alarm && dev.def.alarm.metric === i ? 'alarm' : ''}">
        <div class="m-label">${m[0]}</div>
        <div class="m-value"><b data-i="${i}">–</b> <small>${m[1]}</small></div>
        <canvas width="200" height="44" data-i="${i}"></canvas>
      </div>`).join('')}
    </div>
    <div class="p-sec"><span>AI model</span></div>
    <div class="model-box">
      <p>${st.text}</p>
      <button class="btn primary" disabled>Open model</button>
    </div>
    <button class="btn secondary wide" id="pBack">Back to plant overview</button>`;
  panel.hidden = false;
  $('#pClose').onclick = () => select(null);
  $('#pBack').onclick = goHome;
  panelRows = metrics.map((m, i) => ({ m, val: panel.querySelector(`b[data-i="${i}"]`), cv: panel.querySelector(`canvas[data-i="${i}"]`) }));
  updatePanel(true);
}

function updatePanel(skipSample) {
  const dev = devices.get(selected);
  if (!dev || panel.hidden) return;
  const t = clock.elapsedTime;
  if (!skipSample) dev.feed.sample(t);
  const live = dev.type.builder === 'controlRoom' ? devices.size : null;
  panelRows.forEach(({ m, val, cv }, i) => {
    const h = dev.feed.history[i];
    let v = h[h.length - 1];
    if (live !== null && i === 0) v = live;
    val.textContent = format(m[3] === 0 ? m[2] : v, m[4]);
    drawSpark(cv, h, dev.def.alarm && dev.def.alarm.metric === i);
  });
}

function drawSpark(cv, h, alarm) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  if (h.length < 2) return;
  let lo = Math.min(...h), hi = Math.max(...h);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const col = alarm ? '#F2B84B' : '#4C8DFF';
  ctx.beginPath();
  h.forEach((v, i) => { const x = (i / (h.length - 1)) * W, y = H - 4 - ((v - lo) / (hi - lo)) * (H - 8); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, alarm ? 'rgba(242,184,75,.25)' : 'rgba(23,173,116,.25)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad; ctx.fill();
}

function goHome() {
  select(null);
  flyTo(HOME.pos.clone(), HOME.target.clone());
}

// ------------------------------------------------------------------ sidebar list
function buildList(filter = '') {
  const q = filter.trim().toLowerCase();
  const list = $('#list');
  list.innerHTML = '';
  let shown = 0;
  for (const [zid, z] of Object.entries(ZONES)) {
    const items = [...devices.values()].filter((d) => d.def.zone === zid && (!q || `${d.name} ${d.id} ${d.type.name}`.toLowerCase().includes(q)));
    if (!items.length) continue;
    shown += items.length;
    const sec = document.createElement('div');
    sec.className = 'zone';
    sec.innerHTML = `<button class="zone-head" style="--zc:${z.color}"><i></i>${z.name}<span>${items.length}</span></button>`;
    sec.querySelector('.zone-head').onclick = () => flyToZone(zid);
    for (const d of items) {
      const b = document.createElement('button');
      b.className = 'dev-item';
      b.dataset.id = d.id;
      b.dataset.status = d.type.model;
      if (d.def.alarm) b.dataset.alarm = '1';
      b.innerHTML = `<i></i><span class="n">${d.name}</span><span class="t">${d.type.name}</span>`;
      b.onclick = () => { stopTour(); select(d.id); closeSidebarMobile(); };
      b.onmouseenter = () => setHover(d.id);
      b.onmouseleave = () => setHover(null);
      if (d.id === selected) b.classList.add('active');
      sec.appendChild(b);
    }
    list.appendChild(sec);
  }
  if (!shown) list.innerHTML = '<p class="empty">No devices match.</p>';
}

function flyToZone(zid) {
  stopTour();
  select(null);
  const z = ZONES[zid];
  const box = new THREE.Box3(new THREE.Vector3(z.center[0] - z.size[0] / 2, 0, z.center[1] - z.size[1] / 2), new THREE.Vector3(z.center[0] + z.size[0] / 2, 12, z.center[1] + z.size[1] / 2));
  flyToBox(box);
}

const ready = [...devices.values()].filter((d) => d.type.model === 'ready').length;
$('#count').innerHTML = `<b>${devices.size}</b> devices · <b>${Object.keys(ZONES).length}</b> zones · <b>${new Set([...devices.values()].map((d) => d.def.type)).size}</b> types · <b class="ok">${ready}</b> with an AI model`;
buildList();
$('#search').addEventListener('input', (e) => buildList(e.target.value));
$('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const first = $('#list .dev-item'); if (first) { stopTour(); select(first.dataset.id); e.target.blur(); } }
  if (e.key === 'Escape') { e.target.value = ''; buildList(); e.target.blur(); }
});

// ------------------------------------------------------------------ toggles
function toggle(btn, on) { btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); }
$('#tgLabels').onclick = (e) => { const on = !e.currentTarget.classList.contains('on'); toggle(e.currentTarget, on); labels.domElement.classList.toggle('hidden', !on); };
$('#tgNetwork').onclick = (e) => { const on = !e.currentTarget.classList.contains('on'); toggle(e.currentTarget, on); network.group.visible = on; };
$('#btnHome').onclick = () => { stopTour(); goHome(); };
$('#btnMenu').onclick = () => document.body.classList.toggle('side-open');
function closeSidebarMobile() { document.body.classList.remove('side-open'); }

// auto tour: visits each device in turn
let tour = null;
function startTour() {
  const ids = [...devices.keys()];
  let i = Math.max(0, ids.indexOf(selected) + 1);
  const step = () => { select(ids[i % ids.length]); i++; };
  step();
  tour = setInterval(step, 6000);
  toggle($('#tgTour'), true);
}
function stopTour() { if (tour) { clearInterval(tour); tour = null; toggle($('#tgTour'), false); } }
$('#tgTour').onclick = () => (tour ? stopTour() : startTour());

// ------------------------------------------------------------------ picking
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), tmpV = new THREE.Vector3();
let down = null, pendingMove = null;
function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const near = [];
  for (const d of devices.values()) { const p = ray.ray.intersectBox(d.box, tmpV); if (p) near.push([p.distanceTo(ray.ray.origin), d]); }
  near.sort((a, b) => a[0] - b[0]);
  let best = null;
  for (const [dist, d] of near) {
    if (best && dist > best.distance) break;
    const hit = ray.intersectObjects(d.pickables, false)[0];
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best ? best.object.userData.deviceId : null;
}
renderer.domElement.addEventListener('pointermove', (e) => { if (!e.buttons) pendingMove = e; });
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; stopTour(); flight = null; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
  const id = pick(e);
  if (id) select(id);
  down = null;
});
renderer.domElement.addEventListener('pointerleave', () => setHover(null));
controls.addEventListener('start', () => { flight = null; });

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { stopTour(); selected ? select(null) : goHome(); }
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
  if (e.key === 'h' || e.key === 'H') { stopTour(); goHome(); }
  if (e.key === 't' || e.key === 'T') (tour ? stopTour() : startTour());
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, -viewShift, 0, innerWidth, innerHeight);
  renderer.setSize(innerWidth, innerHeight);
  labels.setSize(innerWidth, innerHeight);
});

// Keep the scene centred in the space left free by the sidebar and the details panel.
let viewShift = 0;
function updateViewOffset() {
  const wide = innerWidth > 860;
  const left = wide ? 290 : 0;
  const right = wide && !panel.hidden ? 396 : 0;
  const goal = (left - right) / 2;
  if (Math.abs(goal - viewShift) < 0.5 && camera.view) return;
  viewShift += (goal - viewShift) * 0.12;
  camera.setViewOffset(innerWidth, innerHeight, -viewShift, 0, innerWidth, innerHeight);
}

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let lastPanel = 0;
function frame() {
  const dt = clock.getDelta(), t = clock.elapsedTime;
  updateViewOffset();
  if (flight) {
    const u = Math.min(1, (performance.now() - flight.start) / flight.dur), k = ease(u);
    camera.position.lerpVectors(flight.p0, flight.p1, k);
    controls.target.lerpVectors(flight.t0, flight.t1, k);
    if (u >= 1) flight = null;
  }
  controls.update();
  for (const a of animators) a(t, dt);
  if (selRing.visible) selRing.material.opacity = 0.55 + 0.35 * Math.sin(t * 3);
  if (pendingMove) { setHover(pick(pendingMove)); pendingMove = null; }
  if (t - lastPanel > 0.5) { lastPanel = t; updatePanel(false); }
  renderer.render(scene, camera);
  labels.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
$('#loading').classList.add('done');
window.__plant = { devices, scene, camera, controls, select, renderer, labels };
