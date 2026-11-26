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

  // ---- "try it": the inputs sit on the machine itself (green = your hand).
  //   a dial ring just in front of the intake: drag it round to change the angle the air arrives at;
  //   a slider rail at the outlet: drag it up or down to change the exit pressure; arrows show the incoming air.
  const tryCtl = makeTryControls(comp.group);

  let e = 0, t0 = 0;
  return {
    group, height: 3.3, openHeight: 5.6, plantScale: 0.91, plantYaw: Math.PI, tryCtl,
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
      tryCtl.update(t, dt);
      t0 = t;
    },
    enter() {},
    dispose() { comp.dispose(); halo.geometry.dispose(); halo.material.dispose(); tryCtl.dispose(); },
  };
}

/** Dial at the intake + slider rail at the outlet, in the compressor body's own coordinates
 *  (body along x: bellmouth lip at x = -1.2, radius 3; outlet flange at x = 9.2; skid top at y = -2.75, edge at z = 2.2). */
function makeTryControls(parent) {
  const HAND = 0x17ad74;
  const geos = [], mats = [];
  const G = (g) => (geos.push(g), g);
  const M = (m) => (mats.push(m), m);
  const hand = M(new THREE.MeshStandardMaterial({ color: HAND, roughness: 0.45, metalness: 0.05, emissive: HAND, emissiveIntensity: 0.3, transparent: true }));
  const soft = M(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, transparent: true }));
  const ink = M(new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6, transparent: true }));
  soft.userData.themeSkip = true; ink.userData.themeDark = 0xcfcfcf;   // dark mode: white track, light marks
  const hit = M(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false, side: THREE.DoubleSide }));
  const ctl = new THREE.Group(); ctl.visible = false; parent.add(ctl);

  // dial: ring in its own XY plane (top = +y), turned to face along the machine's axis
  const R = 3.4, SWEEP = 1.1;                               // knob travels +-63 degrees round the top
  const dial = new THREE.Group(); dial.position.x = -1.6; dial.rotation.y = Math.PI / 2; ctl.add(dial);
  dial.add(new THREE.Mesh(G(new THREE.TorusGeometry(R, 0.035, 8, 180)), soft));
  const arc = new THREE.Mesh(G(new THREE.TorusGeometry(R, 0.075, 10, 90, SWEEP * 2)), hand);
  arc.rotation.z = Math.PI / 2 - SWEEP; dial.add(arc);
  const tickG = G(new THREE.BoxGeometry(0.05, 1, 0.05));
  for (let k = -6; k <= 6; k++) {
    const a = Math.PI / 2 - (k / 6) * SWEEP, len = k === 0 ? 0.6 : k % 3 ? 0.22 : 0.36;
    const m = new THREE.Mesh(tickG, k === 0 ? ink : hand);
    m.scale.y = len; m.position.set(Math.cos(a) * (R + 0.12 + len / 2), Math.sin(a) * (R + 0.12 + len / 2), 0); m.rotation.z = a - Math.PI / 2;
    dial.add(m);
  }
  const knobD = new THREE.Group(); dial.add(knobD);
  knobD.add(new THREE.Mesh(G(new THREE.SphereGeometry(0.3, 24, 16)), hand));
  const knobRing = new THREE.Mesh(G(new THREE.TorusGeometry(0.42, 0.045, 8, 40)), soft); knobD.add(knobRing);
  const dialHit = new THREE.Mesh(G(new THREE.TorusGeometry(R, 0.6, 6, 90)), hit); dial.add(dialHit);
  const dialPlane = new THREE.Mesh(G(new THREE.PlaneGeometry(4 * R, 4 * R)), hit); dial.add(dialPlane); // for drag maths only

  // incoming air: three arrows in front of the intake, they lean with the angle (lean exaggerated 4x so you can see it)
  const arrows = new THREE.Group(); arrows.position.x = -3.3; ctl.add(arrows);
  const shaftG = G(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 10).rotateZ(-Math.PI / 2));
  const headG = G(new THREE.ConeGeometry(0.17, 0.4, 16).rotateZ(-Math.PI / 2));
  const arrowList = [[1.15, 0], [-0.6, 1.0], [-0.6, -1.0]].map(([y, z]) => {
    const a = new THREE.Group(); a.position.set(0, y, z);
    const s = new THREE.Mesh(shaftG, hand); const h = new THREE.Mesh(headG, hand); h.position.x = 0.85;
    a.add(s, h); arrows.add(a); return a;
  });

  // slider rail at the outlet, standing on the skid
  const X = 8.6, Z = 2.05, Y0 = -2.75, Y1 = 2.6, LO = -2.1, HI = 2.15;   // knob travels LO..HI
  const rail = new THREE.Group(); rail.position.set(X, 0, Z); ctl.add(rail);
  const track = new THREE.Mesh(G(new THREE.CylinderGeometry(0.055, 0.055, Y1 - Y0, 12)), soft); track.position.y = (Y0 + Y1) / 2; rail.add(track);
  const foot = new THREE.Mesh(G(new THREE.CylinderGeometry(0.32, 0.38, 0.12, 24)), soft); foot.position.y = Y0 + 0.06; rail.add(foot);
  const cap = new THREE.Mesh(G(new THREE.SphereGeometry(0.1, 12, 8)), soft); cap.position.y = Y1; rail.add(cap);
  const fill = new THREE.Mesh(G(new THREE.CylinderGeometry(0.085, 0.085, 1, 12).translate(0, 0.5, 0)), hand); fill.position.y = LO; rail.add(fill);
  for (let k = 0; k <= 6; k++) {
    const m = new THREE.Mesh(G(new THREE.BoxGeometry(k % 3 ? 0.22 : 0.36, 0.035, 0.035)), k % 3 ? soft : ink);
    m.position.set(0, LO + ((HI - LO) * k) / 6, 0); rail.add(m);
  }
  const knobR = new THREE.Group(); rail.add(knobR);
  knobR.add(new THREE.Mesh(G(new THREE.CylinderGeometry(0.3, 0.3, 0.34, 28)), hand));
  const rRing = new THREE.Mesh(G(new THREE.TorusGeometry(0.31, 0.04, 8, 40)), soft); rRing.rotation.x = Math.PI / 2; rRing.position.y = 0.18; knobR.add(rRing);
  const railHit = new THREE.Mesh(G(new THREE.CylinderGeometry(0.7, 0.7, Y1 - Y0 + 0.6, 10)), hit); railHit.position.y = (Y0 + Y1) / 2; rail.add(railHit);
  const railA = new THREE.Object3D(); railA.position.y = LO; rail.add(railA);
  const railB = new THREE.Object3D(); railB.position.y = HI; rail.add(railB);

  let show = 0, inc = 0, pf = 0.5, hot = null, t0 = 0;
  const setOpacity = (o) => { for (const m of [hand, soft, ink]) { m.opacity = o; m.depthWrite = o > 0.98; } };
  return {
    pickables: [dialHit, knobD.children[0], railHit, knobR.children[0]],
    which: (obj) => (obj === dialHit || knobD.children.includes(obj) ? 'dial' : 'rail'),
    dialPlane, dial, railA, railB, knobD, knobR,
    /** angle from a point on the dial's plane (world): -1..1 of the travel */
    dialValue(world) {
      const p = dial.worldToLocal(world.clone());
      let a = Math.atan2(p.y, p.x);
      if (a < -Math.PI / 2) a += Math.PI * 2;                 // keep the bottom of the ring continuous
      return Math.max(-1, Math.min(1, (Math.PI / 2 - a) / SWEEP));
    },
    /** inc = -1..1 (dial travel), p = 0..1 (rail travel) */
    set(i, p) { inc = i; pf = p; },
    setShow(v) { show = v; },
    setHot(h) { hot = h; },
    update(t) {
      ctl.visible = show > 0.005;
      if (!ctl.visible) return;
      setOpacity(Math.min(1, show * 1.4));
      const s = 0.85 + 0.15 * show;
      dial.scale.setScalar(s); rail.scale.setScalar(s); arrows.scale.setScalar(show);
      const a = Math.PI / 2 - inc * SWEEP;
      knobD.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
      const y = LO + (HI - LO) * pf;
      knobR.position.y = y; fill.scale.y = Math.max(0.001, y - LO);
      knobD.scale.setScalar(hot === 'dial' ? 1.22 : 1); knobR.scale.setScalar(hot === 'rail' ? 1.18 : 1);
      hand.emissiveIntensity = 0.3 + (hot ? 0.15 : 0);
      // arrows lean with the angle and drift into the intake
      const k = ((t * 0.55) % 1);
      arrowList.forEach((ar, n) => { ar.rotation.y = inc * (4 * 6 * Math.PI / 180); ar.position.x = -0.5 + ((k + n * 0.33) % 1) * 0.9; });
      t0 = t;
    },
    dispose() { ctl.removeFromParent(); geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); },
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

// ---------------------------------------------------------------- "coming soon": a model that does not exist yet
// Drawn like a not-yet-built item on a plan: dashed edges, every face filled with thin diagonal lines, and the body
// see-through so its hidden edges show faintly behind it. The lines are fixed to the machine (they turn with it).
// ink = one soft grey for the dashed edges and the side hatching (light mode), darkInk = the same in dark mode
// fill 1 = the body is solid (not see-through), so no hidden edges either; line = the dashed edges are half see-through
export const COMING = { fill: 1, line: 0.5, dash: 0.2, gap: 0.13, period: 1.2, hidden: 0, ink: 0xa4a8ad, darkInk: 0x707070 };
const linearRGB = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

/** Shared settings of one machine's hatching: the stripes are laid out in the machine's own space. */
export function hatchSpace() { return { uRootInv: { value: new THREE.Matrix4() }, uPeriod: { value: COMING.period } }; }

/** Turns a paper fill material into a hatched one: thin diagonal lines on the SIDE faces only (tops and bottoms stay plain),
 *  in the same soft grey as the dashed edges (picked from the paper colour, so it works in dark mode too). */
function hatchFill(mat, space) {
  mat.customProgramCacheKey = () => 'hatch-fill';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, space);
    sh.vertexShader = 'uniform mat4 uRootInv;\nvarying vec3 vHP;\nvarying vec3 vHN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vHP = (uRootInv * modelMatrix * vec4(transformed, 1.0)).xyz;\n vHN = mat3(uRootInv * modelMatrix) * normal;');
    sh.fragmentShader = 'uniform float uPeriod;\nvarying vec3 vHP;\nvarying vec3 vHN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 hn = normalize(vHN);
      vec3 ht = normalize(vec3(hn.z, 0.0, -hn.x) + vec3(1e-5));                  // along the wall, so every wall leans the same way
      float hs = (dot(vHP, ht) + vHP.y) / uPeriod;
      float hd = min(fract(hs), 1.0 - fract(hs));
      float hw = fwidth(hs);
      float side = 1.0 - smoothstep(0.45, 0.6, abs(hn.y));                          // walls yes, tops and bottoms no
      float hl = gl_FrontFacing ? (1.0 - smoothstep(0.0, hw * 0.9, hd)) * side : 0.0;   // faces you see only
      float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      vec3 hink = lum > 0.5 ? ${linearRGB(COMING.ink)} : ${linearRGB(COMING.darkInk)};
      diffuseColor.rgb = mix(diffuseColor.rgb, hink, hl * 0.375);
      diffuseColor.a = mix(diffuseColor.a, min(1.0, diffuseColor.a * 1.5), hl);`);
  };
}

/** Dashed ink for the edges of a coming-soon part, plus a faint copy that shows only where the edge is hidden. */
function comingLines(edges, scale = 1, opacity = 1) {
  const front = new THREE.LineDashedMaterial({ color: COMING.ink, dashSize: COMING.dash / scale, gapSize: COMING.gap / scale, transparent: true, opacity, fog: false, toneMapped: false });
  front.userData.themeDark = COMING.darkInk;
  const back = front.clone(); back.depthFunc = THREE.GreaterDepth; back.depthWrite = false; back.userData.themeDark = COMING.darkInk;
  const lines = new THREE.LineSegments(edges, front), hidden = new THREE.LineSegments(edges, back);
  lines.computeLineDistances();
  lines.renderOrder = 1; hidden.renderOrder = 2;
  return { lines, hidden, front, back };
}

/** One drawn part: paper fill (hides the lines behind it, like an illustration) + ink edges that can be drawn on.
 *  space (from hatchSpace) = coming soon: hatched see-through fill, dashed edges, faint hidden edges. */
function drawn(geos, { hatched = false, repeat = [8, 3], fill = 0.94, angle = 28, space = null } = {}) {
  if (space) { fill = COMING.fill; hatched = false; }
  const geo = geos.length === 1 ? geos[0] : mergeAll(geos);
  const fillMat = new THREE.MeshBasicMaterial({
    color: hatched ? 0xffffff : PENCIL.paper, transparent: true, opacity: fill,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide, fog: false, toneMapped: false,
  });
  if (hatched) { fillMat.map = hatch().clone(); fillMat.map.needsUpdate = true; fillMat.map.repeat.set(...repeat); }
  if (space) hatchFill(fillMat, space);
  const edges = new THREE.EdgesGeometry(geo, angle);
  const mesh = new THREE.Mesh(geo, fillMat);
  let lines, lineMat, hidden = null, hidMat = null;
  if (space) ({ lines, hidden, front: lineMat, back: hidMat } = comingLines(edges));
  else { lineMat = new THREE.LineBasicMaterial({ color: PENCIL.ink, transparent: true, opacity: 1, fog: false, toneMapped: false }); lines = new THREE.LineSegments(edges, lineMat); }
  // silhouette: the back faces pushed out a little along their normals, in ink (edges alone miss the outline of round parts)
  const outMat = new THREE.MeshBasicMaterial({ color: PENCIL.ink, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
  outMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * 0.022;'); };
  const outline = new THREE.Mesh(geo, outMat);
  const g = new THREE.Group(); g.add(outline, mesh, lines);
  if (hidden) g.add(hidden);
  const total = edges.attributes.position.count;
  return {
    g, fillMat, lineMat, outMat, total, fillBase: fill, lineBase: space ? COMING.line : 1,
    draw(u) { const n = Math.floor((total * Math.max(0, Math.min(1, u))) / 2) * 2; edges.setDrawRange(0, n); lines.visible = n > 0; if (hidden) hidden.visible = n > 0; },
    sync() {
      // coming soon: no solid outline (dashed lines only); hidden edges follow the visible ones, faintly
      outMat.opacity = (hidMat ? 0 : 1) * lineMat.opacity * Math.min(1, fillMat.opacity / fill);
      if (hidden) hidden.visible = COMING.hidden > 0 && lines.visible; outline.visible = outMat.opacity > 0.01;
      if (hidMat) hidMat.opacity = lineMat.opacity * COMING.hidden;
    },
    dispose() { geo.dispose(); edges.dispose(); fillMat.map?.dispose(); fillMat.dispose(); lineMat.dispose(); hidMat?.dispose(); outMat.dispose(); },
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

export function transformerExhibit({ coming = true } = {}) {
  const group = new THREE.Group();
  const parts = [];
  const space = coming ? hatchSpace() : null;
  const part = (name, geos, opts, layer) => { const p = drawn(geos, { ...opts, space }); p.name = name; p.layer = layer; parts.push(p); return p; };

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
      if (space) space.uRootInv.value.copy(group.matrixWorld).invert();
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
        p.lineMat.opacity = p.lineBase * (1 - 0.45 * k);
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
 *  half = true: model in development (clay-tinted paper, still no colour); otherwise coming soon (dashed, hatched, see-through). */
export function pencilExhibit(build, params = {}, { half = false, plantScale = 1 } = {}) {
  const space = half ? null : hatchSpace();
  const FILL = space ? COMING.fill : 0.94;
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
    if (space) hatchFill(fillMat, space);
    const lineMat = space
      ? new THREE.LineDashedMaterial({ color: COMING.ink, dashSize: COMING.dash / s, gapSize: COMING.gap / s, transparent: true, opacity: 0, fog: false, toneMapped: false })
      : new THREE.LineBasicMaterial({ color: PENCIL.ink, transparent: true, opacity: 0, fog: false, toneMapped: false });
    if (space) lineMat.userData.themeDark = COMING.darkInk;
    const hidMat = space ? lineMat.clone() : null;
    if (hidMat) { hidMat.depthFunc = THREE.GreaterDepth; hidMat.depthWrite = false; hidMat.userData.themeDark = COMING.darkInk; }
    const outMat = new THREE.MeshBasicMaterial({ color: PENCIL.ink, side: THREE.BackSide, transparent: true, opacity: 0, fog: false, toneMapped: false, depthWrite: false });
    outMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normal * ${outWidth.toFixed(4)};`); };
    bands.push({ fillMat, lineMat, hidMat, outMat, edges: [] });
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
    if (band.hidMat) {
      lines.computeLineDistances(); lines.renderOrder = 1;
      const hidden = new THREE.LineSegments(edges, band.hidMat); hidden.renderOrder = 2; o.add(hidden);
    }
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
      if (space) space.uRootInv.value.copy(group.matrixWorld).invert();
      bands.forEach((b, i) => {
        const u = Math.max(0, Math.min(1, (drawT - 0.1 - i * 0.14) / 0.5));
        for (const ed of b.edges) { const n = Math.floor((ed.attributes.position.count * u) / 2) * 2; ed.setDrawRange(0, n); }
        const f = Math.max(0, Math.min(1, (drawT - 0.35 - i * 0.14) / 0.5));
        b.lineMat.opacity = u > 0 ? (space ? COMING.line : 1) : 0;
        b.fillMat.opacity = FILL * f;
        b.outMat.opacity = space ? 0 : f;                     // coming soon: dashed lines only, no solid outline
        if (b.hidMat) b.hidMat.opacity = COMING.hidden * f;
      });
      const k = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
      for (const p of spread) p.o.position.copy(p.base).addScaledVector(p.off, k);
      for (const a of anims) a(t, dt);
    },
    dispose() {
      disposables.forEach((g) => g.dispose());
      bands.forEach((b) => { b.fillMat.dispose(); b.lineMat.dispose(); b.hidMat?.dispose(); b.outMat.dispose(); });
    },
  };
}
