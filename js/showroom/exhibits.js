// The machines on the showroom stage. Each exhibit = { group, height, pins, setOpen(e), update(t, dt), enter(), dispose() }.
//
// Two inks (the showroom's rule "colour is earned"):
//   clay    a machine as it really is: matte, soft shadows. The live compressor is clay until its model answers.
//   pencil  a machine whose model does not exist yet: a line drawing on paper, no shadow, drawn on stroke by stroke.

import * as THREE from 'three';
import { bladeLoop, buildCompressor } from '../machineView.js';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---------------------------------------------------------------- clay compressor (live model)
// The body comes from the machine view (illustration; its blades are the real blade outline from the data),
// recoloured in clay. Original colour -> [clay colour, roughness, metalness].
const CLAY = {
  0xb9c1ca: [0xe8e5e0, 0.7, 0.0],    // casing
  0x6c7680: [0xb8b4ad, 0.85, 0.0],   // inside of the casing
  0x5c6670: [0xd3d0ca, 0.75, 0.0],   // split-line flanges, inlet screen
  0xc9d1d9: [0xd9d7d3, 0.45, 0.25],  // blades, shaft
  0x8e98a3: [0xc6c2bb, 0.6, 0.1],    // rotor drum
  0x3d454f: [0x3a3d42, 0.6, 0.1],    // bolts, bearing, disc rims
  0x2f6fd6: [0xd6d3cd, 0.75, 0.0],   // motor
  0x4a525c: [0x45484e, 0.8, 0.0],    // skid
  0xf2b53a: [0x2e3136, 0.5, 0.2],    // coupling
};

export function compressorExhibit(blade) {
  const loop = bladeLoop(blade);
  const comp = buildCompressor(loop, blade);
  // the machine view's own text labels are not used here
  const css = []; comp.group.traverse((o) => o.isCSS2DObject && css.push(o)); css.forEach((o) => o.parent.remove(o));

  let rowMat = null;
  const seen = new Set();
  comp.group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    const m = o.material;
    if (seen.has(m)) return; seen.add(m);
    const hex = m.color.getHex();
    if (hex === 0x4fd18b) {                                   // the blade row with the model: clay, lights up when opened
      rowMat = m;
      m.color.setHex(0xdedbd6); m.emissive.setHex(0xffffff); m.emissiveIntensity = 0; m.metalness = 0.3; m.roughness = 0.4;
      return;
    }
    const c = CLAY[hex];
    if (c) { m.color.setHex(c[0]); m.roughness = c[1]; m.metalness = c[2]; }
    m.envMapIntensity = 0.8; m.transparent = false;           // always solid in the showroom
  });

  // the body is built along x from about -2 (inlet) to 15 (motor), skid bottom at y = -3.05: centre it on the plinth
  const S = 0.66;
  const group = new THREE.Group();
  comp.group.position.set(-6.4, 3.05, 0);
  const holder = new THREE.Group(); holder.scale.setScalar(S); holder.add(comp.group);
  group.add(holder);

  // a thin white ring of light around the modelled row (shows when taken apart)
  const x0 = comp.rows[0].x0 + 0.3;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.022, 8, 160), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
  halo.rotation.y = Math.PI / 2; halo.position.x = x0;
  comp.group.add(halo);

  // pins (anchors in the machine's own coordinates; they move with the parts)
  const pin = (x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); comp.group.add(o); return o; };
  const pRow = pin(x0, 2.1, 0), pCasing = pin(3.9, 2.4, 0), pRotor = pin(6.2, 1.2, 0);

  let e = 0, t0 = 0;
  return {
    group, height: 3.3, openHeight: 5.6, plantScale: 0.91, plantYaw: Math.PI,
    pins: [
      { key: 'row', obj: pRow, kind: 'model', side: 'left' },
      { key: 'casing', obj: pCasing, kind: 'plain', side: 'right' },
      { key: 'rotor', obj: pRotor, kind: 'plain', side: 'right' },
    ],
    pinShow: () => ease((e - 0.55) / 0.35),
    setOpen(v) { e = v; },
    update(t, dt) {
      comp.update(e, 1, dt, e > 0.02 ? 'open' : 'outside');
      const lift = 1.55 * e;
      pRow.position.y = 2.12 + lift; halo.position.y = lift; pRotor.position.y = 1.0 + lift; pCasing.position.y = 2.35 + 3.9 * e;
      const glow = ease((e - 0.45) / 0.45);
      rowMat.emissiveIntensity = 0.32 * glow;
      halo.material.opacity = 0.9 * glow;
      t0 = t;
    },
    enter() {},
    dispose() { comp.dispose(); halo.geometry.dispose(); halo.material.dispose(); },
  };
}

// ---------------------------------------------------------------- pencil drawing (placeholder machine)
export const PENCIL = { paper: 0xf6f5f1, ink: 0x56606c };

let hatchTex = null;
function hatch() {
  if (hatchTex) return hatchTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f5f1'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(86,96,108,0.55)'; g.lineWidth = 2;
  for (let k = -64; k < 128; k += 12) { g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 64, 0); g.stroke(); }
  hatchTex = new THREE.CanvasTexture(c);
  hatchTex.colorSpace = THREE.SRGBColorSpace; hatchTex.wrapS = hatchTex.wrapT = THREE.RepeatWrapping;
  hatchTex.anisotropy = 4;
  return hatchTex;
}

/** One drawn part: paper fill (hides the lines behind it, like an illustration) + ink edges that can be drawn on. */
function drawn(geos, { hatched = false, repeat = [8, 3], fill = 0.94, angle = 28 } = {}) {
  const geo = geos.length === 1 ? geos[0] : mergeAll(geos);
  const fillMat = new THREE.MeshBasicMaterial({
    color: hatched ? 0xffffff : PENCIL.paper, transparent: true, opacity: fill,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  if (hatched) { fillMat.map = hatch().clone(); fillMat.map.needsUpdate = true; fillMat.map.repeat.set(...repeat); }
  const lineMat = new THREE.LineBasicMaterial({ color: PENCIL.ink, transparent: true, opacity: 1, fog: false, toneMapped: false });
  const edges = new THREE.EdgesGeometry(geo, angle);
  const mesh = new THREE.Mesh(geo, fillMat), lines = new THREE.LineSegments(edges, lineMat);
  // silhouette: the back faces pushed out a little along their normals, in ink (edges alone miss the outline of round parts)
  const outMat = new THREE.MeshBasicMaterial({ color: PENCIL.ink, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
  outMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * 0.022;'); };
  const outline = new THREE.Mesh(geo, outMat);
  const g = new THREE.Group(); g.add(outline, mesh, lines);
  const total = edges.attributes.position.count;
  return {
    g, fillMat, lineMat, outMat, total, fillBase: fill,
    draw(u) { const n = Math.floor((total * Math.max(0, Math.min(1, u))) / 2) * 2; edges.setDrawRange(0, n); lines.visible = n > 0; },
    sync() { outMat.opacity = lineMat.opacity * Math.min(1, fillMat.opacity / fill); outline.visible = outMat.opacity > 0.01; },
    dispose() { geo.dispose(); edges.dispose(); fillMat.map?.dispose(); fillMat.dispose(); lineMat.dispose(); outMat.dispose(); },
  };
}

function mergeAll(geos) {
  // simple merge without the addon (all geometries are indexed or all non-indexed after toNonIndexed)
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = list.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

const boxG = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const cylG = (rt, rb, h, x = 0, y = 0, z = 0, seg = 40, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(x, y + h / 2, z);
const cylXG = (r, len, x, y, z, seg = 40) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2).translate(x, y, z);

export function transformerExhibit() {
  const group = new THREE.Group();
  const parts = [];
  const part = (name, geos, opts, layer) => { const p = drawn(geos, opts); p.name = name; p.layer = layer; parts.push(p); return p; };

  // ---- outside (the shell): base, tank, lid, radiators, conservator, bushings
  const base = part('base', [boxG(6.6, 0.28, 4.4)], {}, 'base');
  const tank = part('tank', [boxG(4.4, 3.5, 2.7, 0, 0.28)], {}, 'shell');
  const lid = part('lid', [boxG(4.62, 0.16, 2.92, 0, 3.78)], {}, 'shell');
  const fins = [];
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) fins.push(boxG(0.07, 2.7, 0.95, -1.62 + i * 0.54, 0.62, s * 1.95));
  for (const s of [-1, 1]) { fins.push(cylXG(0.07, 4.0, 0, 3.4, s * 1.62, 10)); fins.push(cylXG(0.07, 4.0, 0, 0.85, s * 1.62, 10)); }
  const rad = part('radiators', fins, { angle: 40 }, 'shell');
  const cons = part('conservator', [cylXG(0.44, 2.9, -0.5, 5.0, -0.95), boxG(0.12, 0.86, 0.12, -1.6, 3.94, -0.95), boxG(0.12, 0.86, 0.12, 0.6, 3.94, -0.95)], {}, 'shell');
  const bush = [];
  for (const x of [-1.35, 0, 1.35]) {
    bush.push(cylG(0.17, 0.24, 0.36, x, 3.94, 0.45, 20));
    bush.push(cylG(0.09, 0.15, 2.2, x, 4.3, 0.45, 20));
    for (let k = 0; k < 7; k++) bush.push(cylG(0.3, 0.3, 0.05, x, 4.45 + k * 0.27, 0.45, 20));
    bush.push(cylG(0.08, 0.08, 0.35, x, 6.5, 0.45, 12));
  }
  for (const x of [-0.85, 0, 0.85]) bush.push(cylG(0.07, 0.11, 0.8, x, 3.94, -0.3, 14));
  const bushings = part('bushings', bush, { angle: 50 }, 'shell');

  // ---- inside (the active part): steel core with three legs, and on each leg two windings
  const core = part('core', [boxG(3.6, 0.42, 0.62, 0, 0.5), boxG(3.6, 0.42, 0.62, 0, 3.0), ...[-1.3, 0, 1.3].map((x) => boxG(0.5, 2.08, 0.5, x, 0.92))], {}, 'core');
  const lv = part('lv', [-1.3, 0, 1.3].map((x) => cylG(0.43, 0.43, 1.84, x, 1.04, 0, 40, true)), { hatched: true, repeat: [10, 3] }, 'lv');
  const hv = part('hv', [-1.3, 0, 1.3].map((x) => cylG(0.6, 0.6, 1.7, x, 1.11, 0, 48, true)), { hatched: true, repeat: [14, 3] }, 'hv');
  const inside = [core, lv, hv];
  parts.forEach((p) => group.add(p.g));

  // dashed footprint on the turntable (a drawing has no shadow)
  const fp = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(7.2, 5.0).rotateX(-Math.PI / 2)),
    new THREE.LineDashedMaterial({ color: PENCIL.ink, dashSize: 0.18, gapSize: 0.14, transparent: true, opacity: 0.5, fog: false }),
  );
  fp.computeLineDistances(); fp.position.y = 0.01;
  group.add(fp);

  const S = 0.92; group.scale.setScalar(S);

  const pin = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
  const pins = [
    { key: 'hv', obj: pin(hv.g, 1.3 + 0.6, 2.2, 0), kind: 'pencil', side: 'right' },
    { key: 'lv', obj: pin(lv.g, -1.3 - 0.43, 2.0, 0), kind: 'pencil', side: 'left' },
    { key: 'core', obj: pin(core.g, -1.8, 1.3, 0), kind: 'pencil', side: 'left' },
    { key: 'tank', obj: pin(tank.g, 0.6, 2.4, 1.35), kind: 'pencil', side: 'right' },
  ];
  const shell = [base, tank, lid, rad, cons, bushings];

  let e = 0, drawT = 0;
  // drawing order and timing: the shell is drawn first, part after part
  const order = shell;
  return {
    group, height: 6.0 * S, openHeight: 6.8 * S, pencil: true, plantScale: 1.3, plantYaw: 0,
    pins,
    pinShow: () => ease((e - 0.55) / 0.35),
    setOpen(v) { e = v; },
    enter() { drawT = 0; },
    update(t, dt) {
      drawT += dt;
      // draw on: each shell part takes 0.5 s, starting 0.16 s after the previous one; fill fades in behind the lines
      order.forEach((p, i) => {
        const u = (drawT - 0.15 - i * 0.16) / 0.5;
        p.draw(u);
        p.fillMat.opacity = p.fillBase * ease((u - 0.6) / 0.6);
      });
      // opening: the tank (with everything on it) slides aside and turns lighter, the active part is drawn where it stood,
      // moves the other way, and its windings lift off the core legs (outer high-voltage winding highest)
      const k = ease(e);
      for (const p of shell) {
        p.g.position.x = 4.3 * k;
        p.lineMat.opacity = 1 - 0.45 * k;
        p.fillMat.opacity = Math.min(p.fillMat.opacity, p.fillBase * (1 - 0.45 * k));
      }
      const show = e > 0.01;
      inside.forEach((p, i) => {
        p.g.visible = show;
        const u = (e - 0.15 - i * 0.12) / 0.55;
        p.draw(u);
        p.fillMat.opacity = p.fillBase * ease((u - 0.3) / 0.7);
        p.g.position.x = -2.3 * k;
      });
      const rise = 0.6 * k;
      core.g.position.y = rise;
      lv.g.position.y = rise + 1.7 * ease((e - 0.4) / 0.6);
      hv.g.position.y = rise + 3.4 * ease((e - 0.3) / 0.7);
      parts.forEach((p) => p.sync());
    },
    dispose() { parts.forEach((p) => p.dispose()); fp.geometry.dispose(); fp.material.dispose(); },
  };
}

// ---------------------------------------------------------------- any machine, from its plant shape (placeholders)
/** Draws any machine shape from equipment.js in pencil on the turntable. Moving parts keep moving (a pumpjack runs its
 *  stroke, fans turn). "Take it apart" spreads the machine's parts outwards and upwards like an exploded drawing.
 *  half = true: model in development (clay-tinted paper, still no colour). */
export function pencilExhibit(build, params = {}, { half = false, plantScale = 1 } = {}) {
  const group = new THREE.Group();
  const obj = build(params);
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = Math.min(10.5 / Math.max(size.x, size.z, 0.1), 7.2 / Math.max(size.y, 0.1));
  const holder = new THREE.Group();
  holder.scale.setScalar(s);
  obj.position.set(-c.x, -box.min.y, -c.z);
  holder.add(obj);
  group.add(holder);
  holder.updateMatrixWorld(true);

  // moving parts
  const anims = [];
  obj.traverse((o) => { if (o.userData.animate) anims.push(o.userData.animate); });
  const animated = (o) => { for (let p = o; p && p !== obj; p = p.parent) if (p.userData.animate) return true; return false; };

  // ink: parts are drawn bottom to top in 7 bands; each band shares its materials
  const meshes = [];
  obj.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const BANDS = 7, bands = [];
  const outWidth = 0.035 / s;
  for (let b = 0; b < BANDS; b++) {
    const fillMat = new THREE.MeshBasicMaterial({ color: half ? 0xe7e3dc : PENCIL.paper, transparent: true, opacity: 0, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, fog: false, toneMapped: false });
    const lineMat = new THREE.LineBasicMaterial({ color: PENCIL.ink, transparent: true, opacity: 0, fog: false, toneMapped: false });
    const outMat = new THREE.MeshBasicMaterial({ color: PENCIL.ink, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
    outMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * ${outWidth.toFixed(4)};`); };
    bands.push({ fillMat, lineMat, outMat, edges: [] });
  }
  const wp = new THREE.Vector3();
  const disposables = [];
  for (const o of meshes) {
    if (o.material.transparent) { o.visible = false; continue; }        // smoke and steam: a drawing has none
    o.getWorldPosition(wp);
    const band = bands[Math.min(BANDS - 1, Math.floor((Math.max(0, wp.y) / (size.y * s + 1e-6)) * BANDS))];
    o.material = band.fillMat;
    const edges = new THREE.EdgesGeometry(o.geometry, 30);
    const lines = new THREE.LineSegments(edges, band.lineMat);
    const outline = new THREE.Mesh(o.geometry, band.outMat);
    o.add(lines, outline);
    band.edges.push(edges);
    disposables.push(edges, o.geometry);
  }

  // exploded view: the machine's top-level parts move away from its centre (outwards and upwards)
  const spread = [];
  const centre = new THREE.Vector3(0, size.y * s * 0.45, 0);
  const R = Math.max(size.x, size.z) * s * 0.5;
  obj.children.forEach((ch) => {
    if (animated(ch)) return;
    const cb = new THREE.Box3().setFromObject(ch);
    if (cb.isEmpty()) return;
    const cc = cb.getCenter(new THREE.Vector3());
    const d = cc.clone().sub(centre);
    const out = new THREE.Vector3(d.x, 0, d.z).multiplyScalar(0.55).add(new THREE.Vector3(0, Math.max(0, cc.y / (size.y * s)) * size.y * s * 0.55 + 0.15 * R, 0));
    // world offset -> the part's parent space
    const p0 = ch.parent.worldToLocal(cc.clone()), p1 = ch.parent.worldToLocal(cc.clone().add(out));
    spread.push({ o: ch, base: ch.position.clone(), off: p1.sub(p0) });
  });

  let e = 0, drawT = 0;
  const H = size.y * s;
  return {
    group, height: H, openHeight: H * 1.55, plantScale: plantScale / s, plantYaw: 0, pencil: true,
    pins: [],
    pinShow: () => 0,
    setOpen(v) { e = v; },
    enter() { drawT = 0; },
    update(t, dt) {
      drawT += dt;
      bands.forEach((b, i) => {
        const u = Math.max(0, Math.min(1, (drawT - 0.1 - i * 0.14) / 0.5));
        for (const ed of b.edges) { const n = Math.floor((ed.attributes.position.count * u) / 2) * 2; ed.setDrawRange(0, n); }
        const f = Math.max(0, Math.min(1, (drawT - 0.35 - i * 0.14) / 0.5));
        b.lineMat.opacity = u > 0 ? 1 : 0;
        b.fillMat.opacity = 0.94 * f;
        b.outMat.opacity = f;
      });
      const k = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
      for (const p of spread) p.o.position.copy(p.base).addScaledVector(p.off, k);
      for (const a of anims) a(t, dt);
    },
    dispose() {
      disposables.forEach((g) => g.dispose());
      bands.forEach((b) => { b.fillMat.dispose(); b.lineMat.dispose(); b.outMat.dispose(); });
    },
  };
}
