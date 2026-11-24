// The plant as an architectural model in clay: a model base, roads, buildings shown as a section cut (low walls with a
// dark cut edge, no roof, so the machines inside are always visible) and fenced yards. Machines use the plant's shape
// builders (equipment.js), recoloured to clay. Layout and machines come from js/sites.js.
//
// The whole model can "grow" out of its base from any point (setGrow), which is how the showroom zooms out to it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDERS } from '../equipment.js';
import { M } from '../kit.js';
import { TYPES } from '../catalog.js';

export const BASE = 0.6;                         // height of the model base
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// ---------------------------------------------------------------- clay for the shared machine materials (this page only)
function clayKit() {
  for (const [k, m] of Object.entries(M)) {
    const hex = m.color.getHex();
    const L = 0.299 * (hex >> 16) + 0.587 * ((hex >> 8) & 255) + 0.114 * (hex & 255);
    if (k === 'flame') { m.color.setHex(0x6b5a4a); m.emissive.setHex(0xfff0dc); m.emissiveIntensity = 1.1; continue; }
    m.color.setHex(L > 200 ? 0xebe8e3 : L > 150 ? 0xdcd9d3 : L > 95 ? 0xc9c5be : L > 55 ? 0x9b9891 : 0x4a4d53);
    m.metalness = Math.min(m.metalness, 0.12);
    m.roughness = Math.max(m.roughness, 0.6);
    if (m.emissive) { m.emissive.setHex(0); m.emissiveIntensity = 0; }
  }
}

const std = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
const boxGeo = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Merge the still parts of a machine per material (fewer draw calls); moving parts stay as they are. */
function mergeStatic(obj) {
  obj.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const buckets = new Map(), gone = [];
  obj.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.children.length || o.material.transparent || Array.isArray(o.material)) return;
    for (let p = o; p && p !== obj; p = p.parent) if (p.userData.animate) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(o.material)) buckets.set(o.material, []);
    buckets.get(o.material).push(g);
    gone.push(o);
  });
  gone.forEach((o) => o.parent.remove(o));
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) obj.add(new THREE.Mesh(merged, mat));
  }
}

export function createPlant(SITE) {
  clayKit();
  const root = new THREE.Group();
  root.name = 'plant';
  const [W, D] = SITE.bounds;
  const mats = {
    base: std(0xeceae6), edge: std(0xd3d0ca), road: std(0xdcdad5), line: std(0xf7f6f3), pad: std(0xe3e1dc),
    floor: std(0xe6e4df), wall: std(0xf2f0ec, 0.85), cut: std(0x3d4045, 0.7), fence: std(0x9d9a93, 0.7),
  };
  const elements = [];                            // parts that grow: { obj, at: Vector3 (centre), first }
  const anims = [];

  // ---- model base (a slab with a darker edge, like an architect's model)
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 44, BASE, D + 44), [mats.edge, mats.edge, mats.base, mats.edge, mats.edge, mats.edge]);
  base.position.y = BASE / 2; base.receiveShadow = true;
  const baseHolder = new THREE.Group(); baseHolder.add(base);
  root.add(baseHolder);
  elements.push({ obj: baseHolder, at: new THREE.Vector3(), first: true });

  // ---- roads with a dashed centre line
  const roadGeos = [], lineGeos = [], RW = 9, y0 = BASE + 0.02;
  const road = (x, z, w, d) => {
    roadGeos.push(boxGeo(w, 0.04, d, x, y0, z));
    const along = w > d, len = along ? w : d;
    for (let s = -len / 2 + 3; s < len / 2 - 3; s += 8) lineGeos.push(along ? boxGeo(3.4, 0.02, 0.24, x + s, y0 + 0.03, z) : boxGeo(0.24, 0.02, 3.4, x, y0 + 0.03, z + s));
  };
  for (const z of SITE.roads.ew) road(0, z, W, RW);
  for (const x of SITE.roads.ns) road(x, 0, RW, D);
  const roads = new THREE.Group();
  const rm = new THREE.Mesh(mergeGeometries(roadGeos), mats.road); rm.receiveShadow = true;
  roads.add(rm, new THREE.Mesh(mergeGeometries(lineGeos), mats.line));
  root.add(roads);
  elements.push({ obj: roads, at: new THREE.Vector3(), first: true });

  // ---- buildings (section cut) and yards, each with its machines
  const devices = [], groups = [];
  for (const g of SITE.groups) {
    const gg = new THREE.Group();
    gg.position.set(g.pos[0], BASE, g.pos[1]);
    const [w, d] = g.size;
    const parts = [];
    let top = 3;
    if (g.kind === 'building') {
      const hw = Math.min(g.h * 0.42, 4.6), t = 0.55, door = 7;
      top = hw;
      const floor = new THREE.Mesh(boxGeo(w, 0.3, d, 0, 0.15, 0), mats.floor); floor.receiveShadow = true; parts.push(floor);
      const walls = [
        [w, d / 2 - t / 2, 'x'], [w, -d / 2 + t / 2, 'x'], [d, w / 2 - t / 2, 'z'], [d, -w / 2 + t / 2, 'z'],
      ];
      const wallGeos = [], cutGeos = [];
      walls.forEach(([len, off, axis], i) => {
        const segs = i === 0 ? [[-len / 2, -door / 2], [door / 2, len / 2]] : [[-len / 2, len / 2]];   // a doorway in the front wall
        for (const [a, b] of segs) {
          const L = b - a, c = (a + b) / 2;
          if (axis === 'x') { wallGeos.push(boxGeo(L, hw, t, c, hw / 2 + 0.3, off)); cutGeos.push(boxGeo(L, 0.1, t + 0.02, c, hw + 0.35, off)); }
          else { wallGeos.push(boxGeo(t, hw, L, off, hw / 2 + 0.3, c)); cutGeos.push(boxGeo(t + 0.02, 0.1, L, off, hw + 0.35, c)); }
        }
      });
      const wallM = new THREE.Mesh(mergeGeometries(wallGeos), mats.wall); wallM.castShadow = true; wallM.receiveShadow = true;
      parts.push(wallM, new THREE.Mesh(mergeGeometries(cutGeos), mats.cut));
    } else {
      const pad = new THREE.Mesh(boxGeo(w, 0.17, d, 0, 0.085, 0), mats.pad); pad.receiveShadow = true; parts.push(pad);
      if (g.fence || g.bund) {
        const fg = [];
        if (g.bund) {
          fg.push(boxGeo(w, 0.9, 0.5, 0, 0.45, d / 2), boxGeo(w, 0.9, 0.5, 0, 0.45, -d / 2), boxGeo(0.5, 0.9, d, w / 2, 0.45, 0), boxGeo(0.5, 0.9, d, -w / 2, 0.45, 0));
        } else {
          for (const [len, axis, off] of [[w, 'x', d / 2], [w, 'x', -d / 2], [d, 'z', w / 2], [d, 'z', -w / 2]]) {
            for (const hy of [1.0, 2.1]) fg.push(axis === 'x' ? boxGeo(len, 0.07, 0.07, 0, hy, off) : boxGeo(0.07, 0.07, len, off, hy, 0));
            const n = Math.max(2, Math.round(len / 5));
            for (let k = 0; k <= n; k++) {
              const s = -len / 2 + (k * len) / n;
              fg.push(axis === 'x' ? boxGeo(0.12, 2.2, 0.12, s, 1.1, off) : boxGeo(0.12, 2.2, 0.12, off, 1.1, s));
            }
          }
        }
        const f = new THREE.Mesh(mergeGeometries(fg), mats.fence); f.castShadow = true; parts.push(f);
      }
    }
    parts.forEach((p) => gg.add(p));

    // machines
    for (const def of g.devices) {
      const type = TYPES[def.type];
      if (!type) continue;
      const params = { ...(type.params || {}), ...(def.params || {}) };
      const obj = (BUILDERS[type.builder] || BUILDERS.placeholder)(params);
      obj.scale.setScalar(params.scale || (type.builder === 'pump' ? 1.4 : 1));
      obj.traverse((o) => { if (o.userData.animate) anims.push(o.userData.animate); });
      mergeStatic(obj);
      obj.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; } });
      const wrap = new THREE.Group();
      wrap.add(obj);
      wrap.position.set(def.at[0], g.kind === 'building' ? 0.3 : 0.17, def.at[1]);
      wrap.rotation.y = THREE.MathUtils.degToRad(def.rot || 0);
      wrap.userData.deviceId = def.id;
      gg.add(wrap);
      const box = new THREE.Box3().setFromObject(wrap);
      const h = def.type === 'overheadLine' ? 8 : Math.min(18, box.max.y - box.min.y);
      const anchor = new THREE.Object3D();
      anchor.position.set(def.at[0], (g.kind === 'building' ? 0.3 : 0.17) + h + 1.2, def.at[1]);
      gg.add(anchor);
      devices.push({
        id: def.id, def, type, kind: def.type, name: def.name || `${type.name} ${def.id}`, group: g, wrap, anchor,
        local: new THREE.Vector3(g.pos[0] + def.at[0], BASE + (g.kind === 'building' ? 0.3 : 0.17), g.pos[1] + def.at[1]),
        rot: THREE.MathUtils.degToRad(def.rot || 0),
      });
    }
    const label = new THREE.Object3D(); label.position.set(0, top + 9, -d / 2 + 2); gg.add(label);
    groups.push({ g, obj: gg, label });
    root.add(gg);
    elements.push({ obj: gg, at: new THREE.Vector3(g.pos[0], 0, g.pos[1]) });
  }

  // picking
  const ray = new THREE.Raycaster();
  const pickables = devices.map((d) => d.wrap);
  const byId = new Map(devices.map((d) => [d.id, d]));

  // footprint of each machine (for the rings on the floor)
  for (const d of devices) {
    const b = new THREE.Box3().setFromObject(d.wrap), sz = b.getSize(new THREE.Vector3());
    d.radius = d.kind === 'overheadLine' ? 6 : Math.min(14, Math.max(sz.x, sz.z) / 2 + 1.2);
  }
  // rings on the floor: colour under machines with a live model, orange under the one the pointer is on
  const ringTex = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const liveTex = ringTex((g) => {
    const grd = g.createConicGradient(0, 128, 128);
    [[0, '#34125a'], [0.25, '#3b528b'], [0.5, '#21918c'], [0.75, '#5ec962'], [0.9, '#fde725'], [1, '#34125a']].forEach(([o, c]) => grd.addColorStop(o, c));
    g.strokeStyle = grd; g.lineWidth = 14; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 0.16; g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 105, 0, Math.PI * 2); g.fill();
  });
  const hoverTex = ringTex((g) => { g.strokeStyle = '#ff6a1a'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 0.14; g.fillStyle = '#ff6a1a'; g.fill(); });
  const ringGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const liveRings = [];
  const addRing = (tex, d) => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    m.scale.setScalar(d.radius);
    m.position.set(d.def.at[0], (d.group.kind === 'building' ? 0.3 : 0.17) + 0.05, d.def.at[1]);
    m.renderOrder = 2;
    groups.find((x) => x.g === d.group).obj.add(m);
    return m;
  };
  const hoverRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: hoverTex, transparent: true, depthWrite: false, toneMapped: false }));
  hoverRing.renderOrder = 3; hoverRing.visible = false;

  let focus = new THREE.Vector3(), maxD = 1;
  return {
    root, devices, groups, byId, center: new THREE.Vector3(0, BASE, 0), size: [W, D],
    /** Colour rings under the machines that have a live model. */
    markLive(list) { list.forEach((d) => liveRings.push(addRing(liveTex, d))); },
    /** Orange ring under the machine the pointer is on (null = none). */
    setHover(d) {
      hoverRing.removeFromParent();
      hoverRing.visible = !!d;
      if (!d) return;
      hoverRing.scale.setScalar(d.radius + 0.6);
      hoverRing.position.set(d.def.at[0], (d.group.kind === 'building' ? 0.3 : 0.17) + 0.08, d.def.at[1]);
      groups.find((x) => x.g === d.group).obj.add(hoverRing);
    },
    /** Where the growth starts (local coordinates of the model). */
    setFocus(v) {
      focus = v.clone();
      maxD = Math.max(...elements.map((e) => e.at.distanceTo(focus)), 1);
    },
    /** 0 = everything flat in the base (hidden), 1 = the whole plant standing. Grows outwards from the focus. */
    setGrow(k) {
      root.visible = k > 0.001;
      for (const e of elements) {
        const u = e.first ? clamp01(k / 0.3) : clamp01((k - 0.12 - (e.at.distanceTo(focus) / maxD) * 0.5) / 0.38);
        e.obj.scale.y = Math.max(0.001, easeOut(u));
        e.obj.visible = u > 0.001;
      }
    },
    pick(ndc, camera) {
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickables, true)[0];
      if (!hit) return null;
      for (let o = hit.object; o; o = o.parent) if (o.userData.deviceId) return byId.get(o.userData.deviceId);
      return null;
    },
    update(t) {
      if (!root.visible) return;
      for (const a of anims) a(t);
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.2);
      for (const r of liveRings) r.material.opacity = pulse;
    },
  };
}
