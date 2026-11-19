// The 3D plant: scene, machines, labels, camera, picking and layers.
// It reads machines from data.js and reports clicks back; it holds no data of its own.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDERS } from './builders.js';
import { buildSite, buildNetwork } from './site.js';
import { devices as DEVICES, ZONES, LINKS, isAI, hasAlarm, isEnergy } from './data.js';

const ACCENT = new THREE.Color(0x4c8dff);
const SKY = { dark: 0x0d0f12, light: 0xe8ecf0 };
const HOME = { pos: new THREE.Vector3(24, 182, 252), target: new THREE.Vector3(-14, 0, -2) };

// What each layer shows: 'full' = normal, 'dim' = faded, 'ghost' = see-through outline of a placeholder.
const LAYERS = {
  overview: () => 'full',
  ai:       (d) => (isAI(d) ? 'full' : 'ghost'),
  energy:   (d) => (isEnergy(d) ? 'full' : 'dim'),
  alarms:   (d) => (hasAlarm(d) ? 'full' : 'dim'),
};

export function createPlant3D({ stage, onSelect, onHover }) {
  // ---------------------------------------------------------------- renderer, scene, camera
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The site does not move, so shadows are drawn once (and again when something changes), not every frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  stage.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.setSize(innerWidth, innerHeight);
  labels.domElement.className = 'labels';
  stage.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY.dark);
  scene.fog = new THREE.Fog(SKY.dark, 280, 620);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xdfe6f0, 0x202226, 0.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
  sun.position.set(90, 160, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 140, bottom: -140, near: 10, far: 450 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.4;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.5, 1500);
  camera.position.copy(HOME.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.42;
  controls.minDistance = 6;
  controls.maxDistance = 420;

  const site = buildSite(scene, ZONES);

  // ---------------------------------------------------------------- machines
  const items = new Map(); // id -> { d, group, materials, pickables, box, label }
  const animators = [];
  const gltf = new GLTFLoader();

  // Merge the parts of a machine that never move into one mesh per material: far fewer draw calls.
  // Moving parts are found by running the machine's animation twice and seeing which meshes change.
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

  function prepareMeshes(it, obj) {
    const clones = new Map();
    obj.traverse((o) => {
      if (o.userData.animate) animators.push(o.userData.animate);
      if (!o.isMesh) return;
      o.castShadow = !o.userData.noShadow;
      o.receiveShadow = true;
      it.meshes.push(o);
      if (!clones.has(o.material)) {
        const c = o.material.clone();
        c.userData.e0 = c.emissive ? c.emissive.clone() : null;
        c.userData.ei0 = c.emissiveIntensity;
        c.userData.glow = !c.emissive || c.emissive.getHex() !== 0 || c.userData.skipHL;
        c.userData.look0 = { opacity: c.opacity, transparent: c.transparent, depthWrite: c.depthWrite };
        clones.set(o.material, c);
        it.materials.push(c);
      }
      o.material = clones.get(o.material);
      if (!o.userData.noPick) { o.userData.deviceId = it.d.id; it.pickables.push(o); }
    });
  }

  for (const d of DEVICES) {
    const params = { ...(d.type.params || {}), ...(d.def.params || {}) };
    const build = BUILDERS[d.type.builder] || BUILDERS.placeholder;
    const obj = build(params);
    obj.scale.setScalar(params.scale || 1);
    const group = new THREE.Group();
    group.add(obj);
    group.position.set(d.def.pos[0], 0, d.def.pos[1]);
    group.rotation.y = THREE.MathUtils.degToRad(d.def.rot || 0);
    scene.add(group);
    mergeStatic(group, obj);

    const it = { d, group, materials: [], pickables: [], meshes: [], look: 'full' };
    prepareMeshes(it, obj);
    if (d.type.gltf) {
      gltf.load(d.type.gltf, (res) => {
        group.remove(obj);
        res.scene.scale.setScalar(params.scale || 1);
        group.add(res.scene);
        it.materials = []; it.pickables = []; it.meshes = [];
        prepareMeshes(it, res.scene);
        it.box = new THREE.Box3().setFromObject(group);
        renderer.shadowMap.needsUpdate = true;
      }, undefined, () => console.warn(`[plant] ${d.id}: could not load ${d.type.gltf}`));
    }
    group.updateMatrixWorld(true);
    it.box = new THREE.Box3().setFromObject(group);
    const c = it.box.getCenter(new THREE.Vector3());

    // floating label: status dot, name, "AI" tag for machines with a model, live value chip
    const el = document.createElement('button');
    el.className = 'dlabel';
    el.dataset.status = d.model;
    if (d.alarm) el.dataset.alarm = '1';
    el.innerHTML = `<i></i><span class="n">${d.name}</span>${isAI(d) ? '<em>AI</em>' : ''}<b class="v"></b>`;
    el.addEventListener('click', (e) => { e.stopPropagation(); onSelect(d.id); });
    el.addEventListener('pointerenter', () => onHover(d.id));
    el.addEventListener('pointerleave', () => onHover(null));
    it.label = new CSS2DObject(el);
    it.label.position.set(c.x, it.box.max.y + 2, c.z);
    it.value = el.querySelector('.v');
    scene.add(it.label);
    items.set(d.id, it);
  }

  // network lines between machines
  const anchors = new Map([...items].map(([id, it]) => [id, it.box.getCenter(new THREE.Vector3())]));
  const network = buildNetwork(LINKS, anchors);
  scene.add(network.group);
  animators.push(network.animate);

  // selection ring + alarm rings
  const ringGeo = new THREE.RingGeometry(1, 1.15, 64);
  const selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x4c8dff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  selRing.rotation.x = -Math.PI / 2;
  selRing.visible = false;
  scene.add(selRing);
  const alarmMat = new THREE.MeshBasicMaterial({ color: 0xf2b84b, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const alarmRings = [];
  for (const it of items.values()) {
    if (!hasAlarm(it.d)) continue;
    const s = it.box.getSize(new THREE.Vector3()), c = it.box.getCenter(new THREE.Vector3());
    const r = new THREE.Mesh(ringGeo, alarmMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(c.x, 0.25, c.z);
    r.userData.base = Math.max(s.x, s.z) * 0.62 + 2;
    r.visible = false;
    scene.add(r);
    alarmRings.push(r);
  }

  // ---------------------------------------------------------------- highlight and layers
  let hovered = null, selected = null, layer = 'overview', showNetwork = true;
  function paint(it) {
    if (!it) return;
    const level = it.d.id === selected ? 2 : it.d.id === hovered ? 1 : 0;
    for (const m of it.materials) {
      if (m.userData.glow) continue;
      if (level) { m.emissive.copy(ACCENT); m.emissiveIntensity = level === 2 ? 0.08 : 0.12; }
      else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.ei0; }
    }
    it.label.element.classList.toggle('hover', level === 1);
    it.label.element.classList.toggle('active', level === 2);
  }

  function setLook(it, look) {
    if (it.look === look) return;
    it.look = look;
    const op = look === 'ghost' ? 0.13 : look === 'dim' ? 0.4 : null;
    for (const m of it.materials) {
      if (m.userData.skipHL) continue; // smoke and steam fade on their own
      const o = m.userData.look0;
      const transparent = op !== null || o.transparent;
      if (m.transparent !== transparent) m.needsUpdate = true;
      m.transparent = transparent;
      m.opacity = op !== null ? o.opacity * op : o.opacity;
      m.depthWrite = op !== null ? false : o.depthWrite;
    }
    for (const mesh of it.meshes) mesh.castShadow = look === 'full' && !mesh.userData.noShadow;
    it.label.element.dataset.look = look;
  }

  function setLayer(name) {
    layer = LAYERS[name] ? name : 'overview';
    for (const it of items.values()) setLook(it, LAYERS[layer](it.d));
    alarmRings.forEach((r) => (r.visible = layer === 'alarms' || layer === 'overview'));
    network.group.visible = showNetwork || layer === 'energy';
    labels.domElement.dataset.layer = layer;
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera flights
  let flight = null;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  function flyTo(pos, target, dur = 1.2) {
    flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), dur: dur * 1000 };
  }
  function flyToBox(box) {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y * 1.3, s.z), dist = r * 1.6 + 16;
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target).setY(0);
    if (dir.lengthSq() < 1) dir.set(0, 0, 1);
    dir.normalize();
    const el = 0.55;
    const target = new THREE.Vector3(c.x, Math.min(c.y, 6), c.z);
    flyTo(target.clone().addScaledVector(dir, dist * Math.cos(el)).add(new THREE.Vector3(0, dist * Math.sin(el), 0)), target);
  }

  function select(id, { fly = true } = {}) {
    const prev = selected;
    selected = id;
    paint(items.get(prev));
    const it = items.get(id);
    if (!it) { selRing.visible = false; return; }
    paint(it);
    if (fly) flyToBox(it.box);
    const s = it.box.getSize(new THREE.Vector3()), c = it.box.getCenter(new THREE.Vector3());
    selRing.scale.setScalar(Math.max(s.x, s.z) * 0.62 + 1.5);
    selRing.position.set(c.x, 0.2, c.z);
    selRing.visible = true;
  }
  function hover(id) {
    if (id === hovered) return;
    const prev = hovered;
    hovered = id;
    paint(items.get(prev));
    paint(items.get(id));
    renderer.domElement.style.cursor = id ? 'pointer' : '';
  }
  function home() { flyTo(HOME.pos.clone(), HOME.target.clone()); }
  function flyToZone(zid) {
    const z = ZONES[zid];
    flyToBox(new THREE.Box3(new THREE.Vector3(z.center[0] - z.size[0] / 2, 0, z.center[1] - z.size[1] / 2), new THREE.Vector3(z.center[0] + z.size[0] / 2, 12, z.center[1] + z.size[1] / 2)));
  }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), tmpV = new THREE.Vector3();
  let down = null, pendingMove = null;
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const near = [];
    for (const it of items.values()) { const p = ray.ray.intersectBox(it.box, tmpV); if (p) near.push([p.distanceTo(ray.ray.origin), it]); }
    near.sort((a, b) => a[0] - b[0]);
    let best = null;
    for (const [dist, it] of near) {
      if (best && dist > best.distance) break;
      const hit = ray.intersectObjects(it.pickables, false)[0];
      if (hit && (!best || hit.distance < best.distance)) best = hit;
    }
    return best ? best.object.userData.deviceId : null;
  }
  const cv = renderer.domElement;
  cv.addEventListener('pointermove', (e) => { if (!e.buttons) pendingMove = e; });
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; flight = null; api.onUserMove?.(); });
  cv.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    const id = pick(e);
    if (id) onSelect(id);
    down = null;
  });
  cv.addEventListener('pointerleave', () => onHover(null));
  controls.addEventListener('start', () => { flight = null; });

  // ---------------------------------------------------------------- view offset, resize, theme
  // Keep the plant centred in the space the side panels leave free.
  let shiftGoal = 0, shift = 0;
  function setInsets(left, right) { shiftGoal = (left - right) / 2; }
  function applyShift(force) {
    if (!force && Math.abs(shiftGoal - shift) < 0.5 && camera.view) return;
    shift += (shiftGoal - shift) * (force ? 1 : 0.12);
    camera.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    renderer.setSize(innerWidth, innerHeight);
    labels.setSize(innerWidth, innerHeight);
    applyShift(true);
  }
  addEventListener('resize', resize);

  function setTheme(name) {
    const sky = SKY[name] || SKY.dark;
    scene.background.setHex(sky);
    scene.fog.color.setHex(sky);
    site.setTheme(name);
    hemi.groundColor.setHex(name === 'light' ? 0x9aa3ad : 0x202226);
    hemi.intensity = name === 'light' ? 1.0 : 0.7;
    scene.environmentIntensity = name === 'light' ? 0.75 : 0.55;
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  let paused = false;
  function frame() {
    requestAnimationFrame(frame);
    const dt = clock.getDelta(), t = clock.elapsedTime;
    if (paused) return;
    applyShift();
    if (flight) {
      const u = Math.min(1, (performance.now() - flight.start) / flight.dur), k = ease(u);
      camera.position.lerpVectors(flight.p0, flight.p1, k);
      controls.target.lerpVectors(flight.t0, flight.t1, k);
      if (u >= 1) flight = null;
    }
    controls.update();
    for (const a of animators) a(t, dt);
    if (selRing.visible) selRing.material.opacity = 0.55 + 0.35 * Math.sin(t * 3);
    if (alarmRings.length) {
      const u = (t * 0.6) % 1;
      alarmMat.opacity = 0.85 * (1 - u);
      alarmRings.forEach((r) => r.scale.setScalar(r.userData.base * (1 + u * 0.5)));
    }
    if (pendingMove) { onHover(pick(pendingMove)); pendingMove = null; }
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }

  const api = {
    select, hover, home, flyToZone, setLayer, setTheme, setInsets,
    setLabels(on) { labels.domElement.classList.toggle('hidden', !on); },
    setNetwork(on) { showNetwork = on; network.group.visible = on || layer === 'energy'; },
    setPaused(p) { paused = p; renderer.domElement.style.visibility = labels.domElement.style.visibility = p ? 'hidden' : ''; if (!p) resize(); },
    setLabelValue(id, text) { const it = items.get(id); if (it && it.value.textContent !== text) it.value.textContent = text; },
    onUserMove: null,
    debug: { scene, camera, renderer, labels, items },
  };
  setLayer('overview');
  frame();
  return api;
}
