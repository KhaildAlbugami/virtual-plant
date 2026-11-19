// The 3D plant: scene, buildings, machines, pins, camera, picking and layers.
// It reads everything from data.js and reports clicks back; it holds no data of its own.
// Ids: a machine is its own id ('C-101'); a building or yard is '@' + its id ('@comp').

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDERS } from './equipment.js';
import { buildFacility } from './facility.js';
import { SITE, devices as DEVICES, groups as GROUPS, groupById, isAI, hasAlarm, isEnergy, worstState } from './data.js';
import { ICONS } from './icons.js';

const ACCENT = new THREE.Color(0xf26b3a);
const SKY = { dark: 0x101317, light: 0xe9ecef };
const HOME = { pos: new THREE.Vector3(-178, 282, 292), target: new THREE.Vector3(-16, 0, 8) };

// What each layer shows: 'full' = normal, 'dim' = faded, 'ghost' = see-through outline of a placeholder.
const LAYERS = {
  overview: () => 'full',
  ai:       (d) => (isAI(d) ? 'full' : 'ghost'),
  energy:   (d) => (isEnergy(d) ? 'full' : 'dim'),
  alarms:   (d) => (d.state !== 'normal' ? 'full' : 'dim'),
};
// Which buildings open up by themselves in each layer.
const LAYER_OPENS = {
  overview: () => false,
  ai:       (g) => g.devices.some(isAI),
  energy:   (g) => g.devices.some(isEnergy),
  alarms:   (g) => g.devices.some((d) => d.state !== 'normal'),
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
  scene.fog = new THREE.Fog(SKY.dark, 620, 1400);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const hemi = new THREE.HemisphereLight(0xe6ecf2, 0x23262b, 0.75);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3e2, 2.3);
  sun.position.set(-110, 190, 120);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 150, bottom: -150, near: 10, far: 520 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 2000);
  camera.position.copy(HOME.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.38;
  controls.minDistance = 8;
  controls.maxDistance = 560;

  const facility = buildFacility(scene, SITE, GROUPS);
  const buildings = facility.buildings;

  // ---------------------------------------------------------------- machines
  const items = new Map(); // id -> { d, group, materials, pickables, meshes, box, label, building }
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
      if (o.userData.animate) it.anims.push(o.userData.animate);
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

  const icon = (name) => ICONS[name] || ICONS.box;

  for (const d of DEVICES) {
    const params = { ...(d.type.params || {}), ...(d.def.params || {}) };
    const build = BUILDERS[d.type.builder] || BUILDERS.placeholder;
    const obj = build(params);
    obj.scale.setScalar(params.scale || (d.type.builder === 'pump' ? 1.4 : 1));
    const group = new THREE.Group();
    group.add(obj);
    group.position.set(d.pos[0], d.group.kind === 'building' ? 0.3 : 0.17, d.pos[1]);
    group.rotation.y = THREE.MathUtils.degToRad(d.def.rot || 0);
    scene.add(group);
    mergeStatic(group, obj);

    const it = { d, group, materials: [], pickables: [], meshes: [], anims: [], look: 'full', building: buildings.get(d.groupId) || null };
    prepareMeshes(it, obj);
    if (d.type.gltf) {
      gltf.load(d.type.gltf, (res) => {
        group.remove(obj);
        res.scene.scale.setScalar(params.scale || 1);
        group.add(res.scene);
        it.materials = []; it.pickables = []; it.meshes = []; it.anims = [];
        prepareMeshes(it, res.scene);
        it.box = new THREE.Box3().setFromObject(group);
        renderer.shadowMap.needsUpdate = true;
      }, undefined, () => console.warn(`[plant] ${d.id}: could not load ${d.type.gltf}`));
    }
    group.updateMatrixWorld(true);
    it.box = new THREE.Box3().setFromObject(group);
    const c = it.box.getCenter(new THREE.Vector3());

    // marker: state dot, name (shown when it matters), "AI" tag, live value chip
    const el = document.createElement('button');
    el.className = 'mk';
    el.dataset.status = d.model;
    el.dataset.state = d.state;
    el.innerHTML = `<i></i><span class="n">${d.name}</span><span class="s">${d.id}</span>${isAI(d) ? '<em>AI</em>' : ''}<b class="v"></b>`;
    el.addEventListener('click', (e) => { e.stopPropagation(); onSelect(d.id); });
    el.addEventListener('pointerenter', () => onHover(d.id));
    el.addEventListener('pointerleave', () => onHover(null));
    it.label = new CSS2DObject(el);
    if (d.def.label) it.label.position.set(d.group.pos[0] + d.def.label[0], d.def.label[1], d.group.pos[1] + d.def.label[2]);
    else it.label.position.set(c.x, it.box.max.y + 1.2, c.z);
    it.value = el.querySelector('.v');
    scene.add(it.label);
    items.set(d.id, it);
  }

  // ---------------------------------------------------------------- pins over buildings and yards
  const pins = new Map();
  for (const g of GROUPS) {
    const b = buildings.get(g.id);
    const ai = g.devices.filter(isAI).length;
    const st = worstState(g.devices);
    const el = document.createElement('button');
    el.className = 'pin';
    el.dataset.state = st;
    el.innerHTML = `<span class="ico">${icon(g.icon)}</span><span class="n">${g.name}</span>${ai ? `<em>AI ${ai}</em>` : ''}<span class="dot"></span>`;
    el.addEventListener('click', (e) => { e.stopPropagation(); onSelect('@' + g.id); });
    el.addEventListener('pointerenter', () => onHover('@' + g.id));
    el.addEventListener('pointerleave', () => onHover(null));
    const lab = new CSS2DObject(el);
    let top = b ? b.h + 3 : 0;
    if (!b) for (const d of g.devices) { const it = items.get(d.id); if (it && it.d.type.builder !== 'overheadLine' && it.d.type.builder !== 'flare') top = Math.max(top, it.box.max.y); }
    if (!b) top = Math.min(top, 24) + 4;
    lab.position.set(g.pos[0], top, g.pos[1]);
    scene.add(lab);
    pins.set(g.id, { el, lab, g });
  }

  // ---------------------------------------------------------------- selection markers
  const ringGeo = new THREE.RingGeometry(1, 1.12, 64);
  const selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  selRing.rotation.x = -Math.PI / 2;
  selRing.visible = false;
  scene.add(selRing);
  const frameMat = new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.95 });
  const selFrame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => new THREE.Vector3(x, 0, z))), frameMat);
  selFrame.visible = false;
  scene.add(selFrame);
  const alarmMat = new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const warnMat = new THREE.MeshBasicMaterial({ color: 0xf2b53a, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const alarmRings = [];
  for (const it of items.values()) {
    if (!hasAlarm(it.d)) continue;
    const s = it.box.getSize(new THREE.Vector3()), c = it.box.getCenter(new THREE.Vector3());
    const r = new THREE.Mesh(ringGeo, it.d.state === 'alarm' ? alarmMat : warnMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(c.x, 0.45, c.z);
    r.userData.base = Math.max(s.x, s.z) * 0.6 + 1.5;
    r.userData.it = it;
    scene.add(r);
    alarmRings.push(r);
  }

  // ---------------------------------------------------------------- state: hover, selection, layers, toggles
  let hovered = null, selected = null, layer = 'overview';
  const toggles = { names: true, markers: true, network: true, xray: false };

  const groupOf = (id) => (id && id[0] === '@' ? id.slice(1) : items.get(id)?.d.groupId || null);

  function paint(it) {
    if (!it) return;
    const level = it.d.id === selected ? 2 : it.d.id === hovered ? 1 : 0;
    for (const m of it.materials) {
      if (m.userData.glow) continue;
      if (level) { m.emissive.copy(ACCENT); m.emissiveIntensity = level === 2 ? 0.1 : 0.16; }
      else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.ei0; }
    }
    it.label.element.classList.toggle('hover', level === 1);
    it.label.element.classList.toggle('active', level === 2);
  }
  function paintPin(gid) {
    const p = pins.get(gid);
    if (!p) return;
    p.el.classList.toggle('hover', hovered === '@' + gid);
    p.el.classList.toggle('active', selected === '@' + gid);
    p.el.classList.toggle('focus', groupOf(selected) === gid && selected !== '@' + gid);
  }

  function setLook(it, look) {
    if (it.look === look) return;
    it.look = look;
    const op = look === 'ghost' ? 0.14 : look === 'dim' ? 0.4 : null;
    for (const m of it.materials) {
      if (m.userData.skipHL) continue;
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

  /** Which buildings should be open right now. */
  function updateOpenTargets() {
    const focus = groupOf(selected);
    for (const [gid, b] of buildings) b.target = toggles.xray || focus === gid || LAYER_OPENS[layer](b.g) ? 1 : 0;
  }

  /** Which markers show, and which show their names. */
  function updateMarkers() {
    const focus = groupOf(selected);
    for (const it of items.values()) {
      const inside = it.building ? it.building.open > 0.5 : true;
      const d = it.d;
      const show = toggles.markers && inside && it.look !== 'ghost' && (it.group.visible);
      const named = d.id === selected || d.id === hovered || focus === d.groupId;
      const tagged = !named && ((layer === 'ai' && isAI(d)) || (layer === 'alarms' && d.state !== 'normal') || (layer === 'energy' && isEnergy(d)));
      const el = it.label.element;
      el.hidden = !show;
      el.classList.toggle('named', named);
      el.classList.toggle('tagged', tagged);
    }
    for (const [gid, p] of pins) {
      p.el.hidden = !toggles.names;
      const b = buildings.get(gid);
      p.lab.position.y = b ? b.h + 3 + (b.open > 0.5 ? 2 : 0) : p.lab.position.y;
    }
  }

  function setLayer(name) {
    layer = LAYERS[name] ? name : 'overview';
    for (const it of items.values()) setLook(it, LAYERS[layer](it.d));
    for (const [gid, p] of pins) p.el.dataset.look = GROUPS.find((g) => g.id === gid).devices.some((d) => LAYERS[layer](d) === 'full') ? 'full' : 'dim';
    facility.network.group.visible = toggles.network || layer === 'energy';
    labels.domElement.dataset.layer = layer;
    updateOpenTargets();
    updateMarkers();
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera flights
  let flight = null;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  function flyTo(pos, target, dur = 1.2) {
    flight = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), dur: dur * 1000 };
  }
  function flyToBox(box, { el = 0.62, k = 1.5 } = {}) {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y * 1.2, s.z), dist = r * k + 14;
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target).setY(0);
    if (dir.lengthSq() < 1) dir.set(-0.4, 0, 1);
    dir.normalize();
    const target = new THREE.Vector3(c.x, Math.min(c.y, 4), c.z);
    flyTo(target.clone().addScaledVector(dir, dist * Math.cos(el)).add(new THREE.Vector3(0, dist * Math.sin(el), 0)), target);
  }
  function groupBox(g) {
    const b = buildings.get(g.id);
    if (b) return b.box.clone();
    const [x, z] = g.pos, [w, d] = g.size;
    return new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, 10, z + d / 2));
  }

  function select(id, { fly = true } = {}) {
    const prev = selected;
    selected = id || null;
    paint(items.get(prev));
    if (prev && prev[0] === '@') paintPin(prev.slice(1));
    for (const gid of pins.keys()) paintPin(gid);
    selRing.visible = selFrame.visible = false;
    updateOpenTargets();
    updateMarkers();
    if (!selected) return;
    if (selected[0] === '@') {
      const g = groupById.get(selected.slice(1));
      if (!g) return;
      if (fly) flyToBox(groupBox(g), { el: 0.78, k: 1.25 });
      const [x, z] = g.pos, [w, d] = g.size;
      selFrame.scale.set(w + 3, 1, d + 3);
      selFrame.position.set(x, 0.35, z);
      selFrame.visible = true;
      return;
    }
    const it = items.get(selected);
    if (!it) return;
    paint(it);
    if (fly) flyToBox(it.box, { el: 0.6, k: 1.7 });
    const s = it.box.getSize(new THREE.Vector3()), c = it.box.getCenter(new THREE.Vector3());
    selRing.scale.setScalar(Math.max(s.x, s.z) * 0.6 + 1.2);
    selRing.position.set(c.x, it.group.position.y + 0.12, c.z);
    selRing.visible = it.d.type.builder !== 'overheadLine';
  }
  function hover(id) {
    if (id === hovered) return;
    const prev = hovered;
    hovered = id;
    paint(items.get(prev));
    paint(items.get(id));
    if (prev && prev[0] === '@') paintPin(prev.slice(1));
    if (id && id[0] === '@') paintPin(id.slice(1));
    for (const [gid, b] of buildings) {
      const on = id === '@' + gid;
      b.shellMeshes.forEach((m) => { m.material.emissive.copy(ACCENT); m.material.emissiveIntensity = on ? 0.08 : 0; });
    }
    updateMarkers();
    renderer.domElement.style.cursor = id ? 'pointer' : '';
  }
  function home() { flyTo(HOME.pos.clone(), HOME.target.clone(), 1.4); }
  function flyToGroup(gid) { const g = groupById.get(gid); if (g) flyToBox(groupBox(g), { el: 0.78, k: 1.25 }); }

  // ---------------------------------------------------------------- picking
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), tmpV = new THREE.Vector3();
  const yardBoxes = GROUPS.filter((g) => g.kind !== 'building').map((g) => ({ g, box: new THREE.Box3(new THREE.Vector3(g.pos[0] - g.size[0] / 2, 0, g.pos[1] - g.size[1] / 2), new THREE.Vector3(g.pos[0] + g.size[0] / 2, 0.4, g.pos[1] + g.size[1] / 2)) }));
  let down = null, pendingMove = null;
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const near = [];
    for (const it of items.values()) {
      if (!it.group.visible || it.look === 'ghost') continue;
      const p = ray.ray.intersectBox(it.box, tmpV);
      if (p) near.push([p.distanceTo(ray.ray.origin), it.pickables]);
    }
    for (const b of buildings.values()) { const p = ray.ray.intersectBox(b.box, tmpV); if (p) near.push([p.distanceTo(ray.ray.origin), b.pickables()]); }
    near.sort((a, b) => a[0] - b[0]);
    let best = null;
    for (const [dist, list] of near) {
      if (best && dist > best.distance) break;
      const hit = ray.intersectObjects(list, false)[0];
      if (hit && (!best || hit.distance < best.distance)) best = hit;
    }
    if (best) return best.object.userData.deviceId || (best.object.userData.groupId ? '@' + best.object.userData.groupId : null);
    for (const y of yardBoxes) if (ray.ray.intersectBox(y.box, tmpV)) return '@' + y.g.id;
    return null;
  }
  const cv = renderer.domElement;
  cv.addEventListener('pointermove', (e) => { if (!e.buttons) pendingMove = e; });
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; flight = null; api.onUserMove?.(); });
  cv.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
    down = null;
    onSelect(pick(e));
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
    facility.setTheme(name);
    hemi.groundColor.setHex(name === 'light' ? 0xaab2bb : 0x23262b);
    hemi.intensity = name === 'light' ? 1.05 : 0.75;
    sun.intensity = name === 'light' ? 2.1 : 2.3;
    scene.environmentIntensity = name === 'light' ? 0.8 : 0.55;
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- loop
  const clock = new THREE.Clock();
  let paused = false;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    if (paused) return;
    applyShift();
    if (flight) {
      const u = Math.min(1, (performance.now() - flight.start) / flight.dur), k = ease(u);
      camera.position.lerpVectors(flight.p0, flight.p1, k);
      controls.target.lerpVectors(flight.t0, flight.t1, k);
      if (u >= 1) flight = null;
    }
    controls.update();
    // buildings opening and closing
    let moved = false;
    for (const b of buildings.values()) {
      if (Math.abs(b.target - b.open) < 0.002) continue;
      const u = b.open + Math.sign(b.target - b.open) * Math.min(Math.abs(b.target - b.open), dt * 2.6);
      b.apply(Math.abs(b.target - u) < 0.002 ? b.target : u);
      moved = true;
    }
    if (moved) {
      for (const it of items.values()) if (it.building) it.group.visible = it.building.open > 0.02;
      updateMarkers();
      renderer.shadowMap.needsUpdate = true;
    }
    for (const it of items.values()) if (it.group.visible) for (const a of it.anims) a(t, dt);
    facility.network.animate(t);
    if (selRing.visible) selRing.material.opacity = 0.55 + 0.35 * Math.sin(t * 3);
    if (selFrame.visible) frameMat.opacity = 0.6 + 0.35 * Math.sin(t * 3);
    const u = (t * 0.6) % 1;
    alarmMat.opacity = warnMat.opacity = 0.85 * (1 - u);
    for (const r of alarmRings) {
      r.visible = r.userData.it.group.visible && (layer === 'alarms' || layer === 'overview');
      r.scale.setScalar(r.userData.base * (1 + u * 0.5));
    }
    if (pendingMove) { onHover(pick(pendingMove)); pendingMove = null; }
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }

  const api = {
    select, hover, home, flyToGroup, setLayer, setTheme, setInsets,
    setToggles(t) {
      Object.assign(toggles, t);
      facility.network.group.visible = toggles.network || layer === 'energy';
      updateOpenTargets();
      updateMarkers();
    },
    setPaused(p) { paused = p; renderer.domElement.style.visibility = labels.domElement.style.visibility = p ? 'hidden' : ''; if (!p) resize(); },
    setLabelValue(id, text) { const it = items.get(id); if (it && it.value.textContent !== text) it.value.textContent = text; },
    onUserMove: null,
    debug: { scene, camera, controls, renderer, labels, items, buildings },
  };
  // machines inside closed buildings are hidden until the building opens
  for (const it of items.values()) if (it.building) it.group.visible = false;
  setLayer('overview');
  frame();
  return api;
}
