// 3D shapes, one builder per device type. Placeholder geometry made in code (no files needed).
//
// A builder is  (params) => THREE.Group  with its base on y = 0, centred on the origin.
// Optional: set group.userData.animate = (t, dt) => { ... } for moving parts.
// To add a type: write a function here and register it in BUILDERS at the bottom.
import * as THREE from 'three';
import { M, V, G, add, box, cyl, cylX, cylZ, ring, beam, beamGeo, boxGeo, merged, sheds, puffs } from './parts.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- placeholder
function placeholder() {
  const g = G();
  add(g, box(6, 0.4, 6, M.concrete, 0, 0.2, 0), box(4, 3, 4, M.paint, 0, 1.9, 0), box(4.05, 0.25, 4.05, M.green, 0, 3.3, 0));
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), M.glow);
  g.add(gem);
  g.userData.animate = (t) => { gem.rotation.y = t; gem.position.y = 5 + Math.sin(t * 2) * 0.25; };
  return g;
}

// ---------------------------------------------------------------- power transformer
function powerTransformer() {
  const g = G();
  add(g, box(8, 0.5, 6, M.concrete, 0, 0.25, 0));
  add(g, box(4.4, 3.2, 2.8, M.trafo, 0, 2.1, 0), box(4.6, 0.15, 3.0, M.trafo, 0, 3.75, 0));
  const fins = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) fins.push(boxGeo(0.1, 2.6, 1.0, -1.75 + i * 0.5, 2.0, s * 2.0));
    add(g, cylX(0.08, 4, M.trafo, 0, 3.2, s * 1.55), cylX(0.08, 4, M.trafo, 0, 0.9, s * 1.55));
  }
  g.add(merged(fins, M.trafo));
  // conservator (oil expansion tank)
  add(g, cylX(0.45, 3.0, M.trafo, -0.6, 5.0, -1.0),
    beam(V(-1.6, 3.8, -1), V(-1.6, 4.6, -1), 0.07, M.darkSteel), beam(V(0.4, 3.8, -1), V(0.4, 4.6, -1), 0.07, M.darkSteel));
  // high-voltage bushings
  for (const x of [-1.3, 0, 1.3]) {
    add(g, cyl(0.16, 0.22, 0.4, M.darkSteel, x, 3.95, 0.5), cyl(0.1, 0.16, 2.4, M.porcelain, x, 5.3, 0.5), cyl(0.09, 0.09, 0.35, M.alu, x, 6.7, 0.5));
    sheds(g, x, 4.3, 0.5, 8, 0.26, 0.3, M.porcelain);
  }
  // low-voltage bushings
  for (const x of [-0.8, 0, 0.8]) add(g, cyl(0.07, 0.1, 0.9, M.porcelain, x, 4.25, -0.25));
  add(g, box(0.9, 1.4, 0.5, M.paint, 2.9, 1.2, 1.6), box(0.9, 0.35, 0.02, M.green, 0, 2.7, 1.41));
  return g;
}

// ---------------------------------------------------------------- substation switchyard
function switchyard(p) {
  const bays = p.bays || 3, W = 7, total = bays * W, g = G();
  add(g, box(total + 4, 0.2, 16, M.concrete, 0, 0.1, 0));
  const steel = [];
  for (let b = 0; b <= bays; b++) {
    const x = -total / 2 + b * W;
    steel.push(boxGeo(0.5, 10, 0.5, x, 5, -6));
  }
  steel.push(boxGeo(total, 0.6, 0.6, 0, 10, -6));
  const conductors = [];
  const post = (px, z, standH, insH) => {
    steel.push(boxGeo(0.35, standH, 0.35, px, 0.2 + standH / 2, z));
    g.add(cyl(0.12, 0.16, insH, M.porcelain, px, 0.2 + standH + insH / 2, z, 12));
    sheds(g, px, 0.35 + standH, z, Math.floor(insH / 0.26), 0.26, 0.28, M.porcelain);
    return 0.2 + standH + insH;
  };
  for (let b = 0; b < bays; b++) {
    const x = -total / 2 + W / 2 + b * W;
    for (const ph of [-1.6, 0, 1.6]) {
      const px = x + ph;
      g.add(cyl(0.1, 0.1, 1.4, M.porcelain, px, 9.0, -6, 10));
      sheds(g, px, 8.4, -6, 5, 0.26, 0.26, M.porcelain);
      const t1 = post(px, -2, 2.2, 1.8);
      const t2 = post(px, 1.5, 2.4, 2.6);
      g.add(box(0.7, 0.8, 0.7, M.darkSteel, px, 2.4, 1.5));
      const t3 = post(px, 5, 2.2, 2.0);
      g.add(cyl(0.35, 0.3, 0.6, M.darkSteel, px, t3 + 0.3, 5, 16));
      conductors.push(beamGeo(V(px, 8.3, -6), V(px, t1, -2), 0.05), beamGeo(V(px, t1, -2), V(px, t2, 1.5), 0.05), beamGeo(V(px, t2, 1.5), V(px, t3, 5), 0.05));
    }
  }
  g.add(merged(steel, M.steel), merged(conductors, M.alu));
  return g;
}

// ---------------------------------------------------------------- lattice tower + overhead line
function tower(H) {
  const g = G(), r = 0.07, geos = [];
  const levels = [0, 0.3 * H, 0.55 * H, 0.72 * H, H];
  const half = [2.4, 1.5, 0.95, 0.7, 0.35];
  const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const corner = (lv, sx, sz) => V(sx * half[lv], levels[lv], sz * half[lv]);
  for (let lv = 0; lv < levels.length - 1; lv++) {
    for (let c = 0; c < 4; c++) {
      const [sx, sz] = C[c], [nx, nz] = C[(c + 1) % 4];
      geos.push(beamGeo(corner(lv, sx, sz), corner(lv + 1, sx, sz), r * 1.5));
      geos.push(beamGeo(corner(lv, sx, sz), corner(lv + 1, nx, nz), r));
      geos.push(beamGeo(corner(lv, nx, nz), corner(lv + 1, sx, sz), r));
      geos.push(beamGeo(corner(lv + 1, sx, sz), corner(lv + 1, nx, nz), r));
    }
  }
  const attach = [];
  for (const [y, len, w] of [[0.72 * H, 4.4, 0.7], [0.86 * H, 3.4, 0.525]]) {
    for (const s of [-1, 1]) {
      const tip = V(s * len, y, 0);
      geos.push(beamGeo(V(s * w, y, w), tip, r), beamGeo(V(s * w, y, -w), tip, r), beamGeo(V(s * w, y - 1.4, 0), tip, r));
      g.add(cyl(0.11, 0.11, 1.5, M.porcelain, s * len, y - 0.75, 0, 10));
      sheds(g, s * len, y - 1.35, 0, 5, 0.26, 0.22, M.porcelain);
      attach.push(V(s * len, y - 1.5, 0));
    }
  }
  attach.push(V(0, H, 0)); // earth wire at the peak
  g.add(merged(geos, M.steel));
  for (const [sx, sz] of C) g.add(box(1, 0.5, 1, M.concrete, sx * 2.4, 0.25, sz * 2.4));
  return { g, attach };
}

function overheadLine(p) {
  const H = p.height || 20, g = G();
  const pts = (p.points || [[0, 0], [0, -34]]).map(([x, z]) => V(x, 0, z));
  const towers = pts.map((pt, i) => {
    const dir = V().subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]);
    const th = Math.atan2(dir.x, dir.z);
    const t = tower(H);
    t.g.position.copy(pt);
    t.g.rotation.y = th;
    g.add(t.g);
    return t.attach.map((a) => a.clone().applyAxisAngle(V(0, 1, 0), th).add(pt));
  });
  const wires = [], tubes = [];
  for (let i = 0; i < towers.length - 1; i++) {
    for (let k = 0; k < towers[i].length; k++) {
      const a = towers[i][k], b = towers[i + 1][k], sag = k === towers[i].length - 1 ? 0.9 : 1.7;
      const cp = [];
      for (let s = 0; s <= 20; s++) { const u = s / 20; const v = a.clone().lerp(b, u); v.y -= 4 * sag * u * (1 - u); cp.push(v); }
      const curve = new THREE.CatmullRomCurve3(cp);
      tubes.push(new THREE.TubeGeometry(curve, 40, 0.06, 5, false));
      if (k === 0 || k === 3) wires.push(curve);
    }
  }
  g.add(merged(tubes, M.darkSteel));
  const pulses = [];
  const pg = new THREE.SphereGeometry(0.28, 10, 8);
  wires.forEach((c, wi) => { for (let n = 0; n < 2; n++) { const s = new THREE.Mesh(pg, M.glow); s.userData.noPick = true; s.userData.noShadow = true; g.add(s); pulses.push({ c, s, o: n / 2 + wi * 0.13 }); } });
  g.userData.animate = (t) => { for (const q of pulses) q.s.position.copy(q.c.getPointAt((t * 0.25 + q.o) % 1)); };
  return g;
}

// ---------------------------------------------------------------- MV switchboard
function switchboard(p) {
  const n = p.panels || 8, g = G();
  add(g, box(n + 3, 0.3, 5, M.concrete, 0, 0.15, 0), box(n + 2, 0.25, 4, M.paint, 0, 3.7, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.2, 3.4, 0.2, M.steel, sx * (n / 2 + 0.8), 2.0, sz * 1.8));
  for (let i = 0; i < n; i++) {
    const x = -(n - 1) / 2 + i;
    add(g, box(0.94, 2.3, 1.2, M.paint, x, 1.45, -0.6), box(0.9, 0.06, 0.02, M.green, x, 1.9, 0.01),
      box(0.12, 0.12, 0.02, i % 5 === 3 ? M.amber : M.glow, x - 0.25, 2.3, 0.01), box(0.4, 0.25, 0.02, M.screen, x + 0.15, 2.3, 0.01));
  }
  return g;
}

// ---------------------------------------------------------------- UPS room (cut-away)
function upsSystem() {
  const W = 12, D = 7, H = 3.6, g = G();
  add(g, box(W, 0.3, D, M.concrete, 0, 0.15, 0), box(W - 0.6, 0.02, D - 0.4, M.darkSteel, 0, 0.31, 0));
  add(g, box(W, H, 0.25, M.white, 0, 0.3 + H / 2, -D / 2), box(0.25, H, D, M.white, -W / 2, 0.3 + H / 2, 0), box(0.25, H, D, M.white, W / 2, 0.3 + H / 2, 0));
  const cab = (x, z, w, h, d, body, screen) => {
    g.add(box(w - 0.05, h, d, body, x, 0.3 + h / 2, z));
    if (screen) g.add(box(w * 0.45, 0.25, 0.02, screen, x, 0.3 + h * 0.78, z + d / 2 + 0.01));
  };
  for (let i = 0; i < 4; i++) cab(-4.6 + i * 1.0, -2.7, 1.0, 2.0, 1.0, M.black, M.screen); // UPS modules
  for (let i = 0; i < 6; i++) cab(-0.4 + i * 0.85, -2.7, 0.85, 2.0, 0.9, M.paint, M.glow);  // battery cabinets
  for (let i = 0; i < 3; i++) cab(-3.2 + i * 1.0, 1.5, 1.0, 1.8, 0.8, M.paint, M.amber);    // distribution units
  g.add(box(W - 1, 0.1, 0.5, M.steel, 0, 3.4, -2.7));
  return g;
}

// ---------------------------------------------------------------- battery energy storage
function batteryStorage(p) {
  const n = p.units || 4, L = 12.2, H = 2.6, Wd = 2.44, gap = 1.6, g = G();
  const D = n * Wd + (n - 1) * gap;
  g.add(box(L + 8, 0.3, D + 3, M.concrete, 1.8, 0.15, 0));
  const ribs = [], leds = [];
  for (let i = 0; i < n; i++) {
    const z = -D / 2 + Wd / 2 + i * (Wd + gap);
    g.add(box(L, H, Wd, M.container, 0, 0.3 + H / 2, z));
    for (let k = 0; k < 24; k++) for (const s of [-1, 1]) ribs.push(boxGeo(0.08, H - 0.3, 0.06, -L / 2 + 0.4 + k * 0.48, 0.3 + H / 2, z + s * (Wd / 2 + 0.02)));
    add(g, box(0.5, 1.4, 1.6, M.paint, L / 2 + 0.25, 1.6, z), box(0.02, 0.9, 0.9, M.darkSteel, L / 2 + 0.51, 1.6, z),
      box(3, 0.35, 0.02, M.green, -3, 2.3, z + Wd / 2 + 0.06));
    const led = box(0.3, 0.14, 0.03, M.glow.clone(), 2.5, 2.4, z + Wd / 2 + 0.07);
    leds.push(led); g.add(led);
  }
  g.add(merged(ribs, M.container));
  add(g, box(3, 2.4, 2, M.paint, L / 2 + 3.4, 1.5, -1.6), box(2, 2, 2, M.trafo, L / 2 + 3.4, 1.3, 1.8));
  g.userData.animate = (t) => leds.forEach((l, i) => { l.material.emissiveIntensity = 1.1 + 0.9 * Math.sin(t * 3 + i * 1.7); });
  return g;
}

// ---------------------------------------------------------------- EV chargers
function evCharger(p) {
  const n = p.count || 4, g = G(), span = n * 3;
  add(g, box(span + 2, 0.2, 7, M.concrete, 0, 0.1, 0.5), box(span + 1, 0.25, 4.5, M.white, 0, 4, -0.8), box(span, 0.06, 4, M.pv, 0, 4.15, -0.8));
  for (const sx of [-1, 1]) g.add(box(0.3, 3.9, 0.3, M.steel, sx * span / 2, 2.05, -2.6));
  for (let i = 0; i < n; i++) {
    const x = -(n - 1) * 1.5 + i * 3;
    add(g, box(0.6, 1.8, 0.4, M.white, x, 1.1, -2.2), box(0.35, 0.25, 0.02, M.screen, x, 1.55, -1.99), box(0.62, 0.12, 0.42, M.green, x, 2.0, -2.2));
    for (const s of [-1, 1]) g.add(box(0.1, 0.02, 4.5, M.white, x + s * 1.5, 0.21, 0.8));
  }
  return g;
}

// ---------------------------------------------------------------- generation
function gasTurbine() {
  const g = G();
  g.add(box(28, 0.4, 9, M.concrete, 0, 0.2, 0));
  add(g, box(6, 3.6, 4.2, M.paint, -10, 2.2, 0)); // generator (cold end)
  add(g, box(12, 4.5, 4.6, M.paint, -1, 2.65, 0), box(12.05, 0.3, 4.65, M.green, -1, 4.3, 0)); // turbine enclosure
  for (let i = 0; i < 5; i++) g.add(box(1.2, 0.8, 0.05, M.darkSteel, -5.4 + i * 2.2, 3.1, 2.33));
  add(g, box(2, 1.8, 2, M.paint, -4.5, 5.6, 0), box(5, 4.2, 6.6, M.paint, -4.5, 8.6, 0)); // inlet duct + filter house
  for (let k = 0; k < 6; k++) g.add(box(0.05, 0.4, 6.2, M.darkSteel, -7.05, 7.0 + k * 0.6, 0));
  add(g, box(4, 4, 4.4, M.steel, 7, 2.4, 0), cyl(1.4, 1.6, 16, M.steel, 10, 8.4, 0, 32), cyl(1.45, 1.45, 0.6, M.darkSteel, 10, 16.2, 0, 32));
  g.userData.animate = puffs(g, 10, 17, 0, { n: 6, spread: 1.5, rise: 10, size: 1.2, grow: 3, color: 0xb8c2cc, opacity: 0.18, speed: 0.12 });
  return g;
}

function dieselGenerator() {
  const g = G();
  add(g, box(8, 0.3, 3.6, M.concrete, 0, 0.15, 0), box(6.5, 2.6, 2.5, M.yellow, 0, 1.6, 0), box(0.06, 2.0, 2.1, M.darkSteel, 3.27, 1.6, 0));
  for (const x of [-1.6, 0, 1.6]) g.add(box(0.03, 2.2, 0.02, M.darkSteel, x, 1.6, 1.26));
  add(g, cyl(0.18, 0.18, 1.6, M.steel, -2.2, 3.7, 0.6, 12), cyl(0.26, 0.26, 0.1, M.steel, -2.2, 4.55, 0.6, 12), box(0.2, 0.12, 0.02, M.glow, 2.4, 2.4, 1.26));
  return g;
}

function solarArray(p) {
  const rows = p.rows || 6, cols = p.cols || 12, pw = 2.0, ph = 1.2, gap = 0.15, rowGap = 4, g = G();
  const W = cols * (pw + gap), D = rows * rowGap;
  g.add(box(W + 4, 0.1, D + 3, M.concrete, 0, 0.05, 0));
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(pw, 0.06, ph), M.pv, rows * cols);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), M.steel, rows * cols);
  const m = new THREE.Matrix4(), tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.45, 0, 0)), none = new THREE.Quaternion(), one = V(1, 1, 1);
  let i = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    const x = -W / 2 + (c + 0.5) * (pw + gap), z = -D / 2 + (r + 0.5) * rowGap;
    panels.setMatrixAt(i, m.compose(V(x, 1.5, z), tilt, one));
    posts.setMatrixAt(i, m.compose(V(x, 0.75, z), none, one));
  }
  add(g, panels, posts, box(1.6, 2, 1.2, M.paint, W / 2 + 1.5, 1.1, 0), box(0.5, 0.15, 0.02, M.glow, W / 2 + 1.5, 1.6, 0.61));
  return g;
}

function windTurbine(p) {
  const H = p.height || 30, R = 13, g = G();
  add(g, cyl(3, 3, 0.6, M.concrete, 0, 0.3, 0), cyl(0.7, 1.4, H, M.white, 0, 0.6 + H / 2, 0));
  const nacelle = G();
  nacelle.position.y = H + 1.4;
  g.add(nacelle);
  add(nacelle, box(1.7, 1.7, 4.4, M.white, 0, 0, -0.6), box(1.72, 0.2, 2, M.green, 0, 0.5, -1.2));
  const rotor = G();
  rotor.position.set(0, 0, 1.9);
  nacelle.add(rotor);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), M.white);
  hub.scale.z = 1.4;
  rotor.add(hub);
  const bladeGeo = new THREE.CylinderGeometry(0.12, 0.6, R, 8);
  bladeGeo.translate(0, R / 2 + 0.5, 0);
  for (let i = 0; i < 3; i++) {
    const pivot = G(), b = new THREE.Mesh(bladeGeo, M.white);
    b.scale.z = 0.28;
    pivot.rotation.z = (i * TAU) / 3;
    pivot.add(b);
    rotor.add(pivot);
  }
  const rpm = p.rpm || 0.9;
  g.userData.animate = (t) => { rotor.rotation.z = t * rpm; };
  return g;
}

// ---------------------------------------------------------------- process
function centrifugalPump() {
  const g = G();
  add(g, box(4.6, 0.5, 1.8, M.concrete, 0, 0.25, 0), box(4.2, 0.25, 1.3, M.darkSteel, 0, 0.62, 0));
  // motor with cooling fins
  add(g, cylX(0.5, 1.8, M.blue, -1.0, 1.3, 0), cylX(0.36, 0.25, M.darkSteel, -2.0, 1.3, 0), box(0.5, 0.4, 0.5, M.blue, -1.0, 1.95, 0), box(1.4, 0.35, 0.9, M.blue, -1.0, 0.9, 0));
  for (let k = 0; k < 9; k++) g.add(cylX(0.54, 0.05, M.blue, -1.75 + k * 0.19, 1.3, 0));
  // coupling guard + bearing housing
  add(g, box(0.6, 0.5, 0.6, M.yellow, 0.25, 1.3, 0), cylX(0.22, 0.6, M.blue, 0.85, 1.3, 0), box(0.5, 0.45, 0.6, M.blue, 0.85, 0.95, 0));
  // volute casing, discharge (up) and suction (end) nozzles
  add(g, cylX(0.78, 0.6, M.blue, 1.5, 1.38, 0, 32), cyl(0.2, 0.2, 1.2, M.blue, 1.5, 2.4, 0.45), cyl(0.3, 0.3, 0.08, M.blue, 1.5, 3.0, 0.45));
  add(g, cylX(0.28, 0.6, M.blue, 2.08, 1.38, 0), cylX(0.38, 0.08, M.blue, 2.4, 1.38, 0));
  add(g, cyl(0.2, 0.2, 1.6, M.steel, 1.5, 3.8, 0.45), cylX(0.24, 0.8, M.steel, 2.8, 1.38, 0));
  return g;
}

function airCompressor() {
  const g = G(), y0 = 1.9;
  add(g, box(13, 0.5, 4, M.concrete, 0.5, 0.25, 0), box(12, 0.3, 3, M.darkSteel, 0.5, 0.65, 0));
  // casing: radius shrinks from inlet to outlet (lathe around x)
  const prof = [[1.45, 0], [1.45, 0.4], [1.32, 1.0], [1.22, 2.4], [1.08, 4.0], [0.96, 5.6], [0.96, 6.4]];
  const casing = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 48), M.paintD);
  casing.rotation.z = -Math.PI / 2;
  casing.position.set(-3.2, y0, 0);
  g.add(casing);
  for (const [x, r] of [[-3.2, 1.47], [-1.6, 1.36], [0.8, 1.13], [3.2, 0.98]]) {
    const f = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 48), M.darkSteel);
    f.rotation.y = Math.PI / 2; f.position.set(x, y0, 0); g.add(f);
  }
  g.add(box(6.3, 0.08, 0.1, M.darkSteel, 0, y0, 1.25)); // horizontal split line
  // inlet bellmouth
  const bell = new THREE.Mesh(new THREE.LatheGeometry([[2.2, 0], [1.9, 0.15], [1.6, 0.4], [1.47, 0.7]].map(([r, y]) => new THREE.Vector2(r, y)), 48), M.paintD);
  bell.rotation.z = -Math.PI / 2; bell.position.set(-3.9, y0, 0); g.add(bell);
  // first rotor row, visible through the inlet
  const rotor = G();
  rotor.position.set(-2.9, y0, 0);
  g.add(rotor);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 24), M.alu);
  nose.rotation.z = Math.PI / 2; nose.position.x = -0.45; rotor.add(nose);
  rotor.add(cylX(0.45, 0.3, M.alu));
  const bg = new THREE.BoxGeometry(0.04, 0.95, 0.34);
  bg.translate(0, 0.92, 0);
  for (let i = 0; i < 22; i++) {
    const piv = G(), b = new THREE.Mesh(bg, M.alu);
    b.rotation.y = 0.55;
    piv.rotation.x = (i * TAU) / 22;
    piv.add(b); rotor.add(piv);
  }
  // outlet collector, discharge pipe, drive motor
  add(g, cylX(1.3, 0.9, M.paint, 3.7, y0, 0), cyl(0.55, 0.55, 2.6, M.steel, 3.7, y0 + 2.2, 0), cyl(0.7, 0.7, 0.12, M.darkSteel, 3.7, y0 + 3.5, 0));
  add(g, cylX(0.2, 0.9, M.darkSteel, 4.6, y0, 0), cylX(1.0, 2.6, M.green, 6.3, y0, 0), box(1.6, 1.0, 1.8, M.green, 6.3, 1.1, 0), box(0.6, 0.5, 0.6, M.green, 6.3, y0 + 1.15, 0));
  g.userData.animate = (t) => { rotor.rotation.x = t * 5; };
  return g;
}

function heatExchanger() {
  const g = G(), y = 2.1;
  add(g, box(10, 0.4, 3, M.concrete, 0, 0.2, 0), cylX(1.0, 7, M.steel, 0, y, 0, 32));
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 24, 12, 0, TAU, 0, Math.PI / 2), M.steel);
  dome.rotation.z = -Math.PI / 2; dome.scale.y = 0.5; dome.position.set(3.5, y, 0); g.add(dome);
  add(g, cylX(1.05, 1.0, M.darkSteel, -4.0, y, 0, 32), cylX(1.15, 0.12, M.darkSteel, -3.5, y, 0, 32), cylX(1.15, 0.12, M.darkSteel, -4.5, y, 0, 32));
  for (const x of [-2.3, 2.3]) g.add(box(0.4, 1.2, 1.6, M.darkSteel, x, 1.0, 0));
  add(g, cyl(0.25, 0.25, 1.0, M.steel, -2, y + 1.3, 0, 16), cyl(0.25, 0.25, 1.0, M.steel, 2, y + 1.3, 0, 16),
    cylZ(0.22, 1.0, M.steel, -4.0, y + 0.4, 1.3, 16), cylZ(0.22, 1.0, M.steel, -4.0, y - 0.4, -1.3, 16));
  return g;
}

function storageTank(p) {
  const r = p.radius || 5, h = p.height || 8, g = G();
  add(g, cyl(r + 0.6, r + 0.6, 0.4, M.concrete, 0, 0.2, 0, 40), cyl(r, r, h, M.white, 0, 0.4 + h / 2, 0, 40));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.02, r * 0.25, 40), M.white);
  roof.position.y = 0.4 + h + r * 0.125; g.add(roof);
  for (let k = 1; k < 4; k++) g.add(ring(r + 0.02, 0.03, M.paint, 0, 0.4 + (k * h) / 4, 0));
  add(g, cyl(r + 0.03, r + 0.03, 0.45, M.green, 0, 0.4 + h * 0.72, 0, 40), ring(r * 0.92, 0.04, M.steel, 0, 0.4 + h + r * 0.1 + 0.9, 0));
  const lad = [beamGeo(V(-0.3, 0.4, r + 0.35), V(-0.3, 0.4 + h + 1, r + 0.35), 0.04), beamGeo(V(0.3, 0.4, r + 0.35), V(0.3, 0.4 + h + 1, r + 0.35), 0.04)];
  for (let y = 0.8; y < h; y += 0.4) lad.push(beamGeo(V(-0.3, y, r + 0.35), V(0.3, y, r + 0.35), 0.03));
  g.add(merged(lad, M.steel));
  return g;
}

function pipeRack(p) {
  const L = p.length || 40, n = Math.round(L / 6), g = G(), steel = [];
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i * L) / n;
    for (const z of [-2.5, 2.5]) steel.push(boxGeo(0.35, 6.2, 0.35, x, 3.1, z));
    steel.push(boxGeo(0.3, 0.3, 5.4, x, 4, 0), boxGeo(0.3, 0.3, 5.4, x, 6, 0));
  }
  for (const z of [-2.5, 2.5]) steel.push(boxGeo(L, 0.25, 0.25, 0, 6.2, z));
  g.add(merged(steel, M.steel));
  const lower = [[-2, 0.35, M.steel], [-1.1, 0.3, M.blue], [-0.2, 0.4, M.steel], [0.8, 0.25, M.yellow], [1.7, 0.3, M.green]];
  for (const [z, r, mat] of lower) g.add(cylX(r, L, mat, 0, 4.15 + r, z, 16));
  for (const [z, r, mat] of [[-1.8, 0.3, M.red], [-0.9, 0.22, M.steel]]) g.add(cylX(r, L, mat, 0, 6.15 + r, z, 16));
  g.add(box(L, 0.15, 1.4, M.darkSteel, 0, 6.3, 1.4));
  return g;
}

// ---------------------------------------------------------------- utilities
function coolingTower(p) {
  const R = p.radius || 9, H = R * 2.6, g = G();
  const y0 = 0.78 * H, a = 0.62 * R, b = y0 / Math.sqrt((R / a) ** 2 - 1);
  const prof = [];
  for (let i = 0; i <= 24; i++) { const y = 2.2 + ((H - 2.2) * i) / 24; prof.push(new THREE.Vector2(a * Math.sqrt(1 + ((y - y0) / b) ** 2), y)); }
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 72), M.concreteD));
  g.add(cyl(R + 1.6, R + 1.6, 0.8, M.concrete, 0, 0.4, 0, 64));
  const legs = [];
  const r0 = prof[0].x;
  for (let i = 0; i < 28; i++) {
    const t0 = (i * TAU) / 28, t1 = t0 + 0.12;
    legs.push(beamGeo(V(r0 * Math.cos(t0), 0.8, r0 * Math.sin(t0)), V(r0 * Math.cos(t1), 2.3, r0 * Math.sin(t1)), 0.18));
  }
  g.add(merged(legs, M.concrete));
  g.add(ring(prof[24].x, 0.25, M.concrete, 0, H, 0));
  g.userData.animate = puffs(g, 0, H + 1, 0, { n: 10, spread: R, rise: 16, size: 3, grow: 6, opacity: 0.28 });
  return g;
}

function chiller() {
  const g = G(), fans = [];
  add(g, box(8, 0.3, 3.2, M.concrete, 0, 0.15, 0), box(7, 2.2, 2.4, M.paint, 0, 1.4, 0));
  for (const s of [-1, 1]) g.add(box(6.6, 1.6, 0.04, M.darkSteel, 0, 1.5, s * 1.22));
  for (const x of [-2.2, 0, 2.2]) {
    g.add(ring(0.9, 0.08, M.darkSteel, x, 2.6, 0));
    const fan = G(); fan.position.set(x, 2.58, 0);
    fan.add(cyl(0.15, 0.15, 0.12, M.black, 0, 0, 0, 12));
    for (let k = 0; k < 5; k++) { const piv = G(), bl = box(0.75, 0.03, 0.24, M.black, 0.45, 0, 0); bl.rotation.x = 0.3; piv.rotation.y = (k * TAU) / 5; piv.add(bl); fan.add(piv); }
    fans.push(fan); g.add(fan);
  }
  g.userData.animate = (t) => fans.forEach((f, i) => { f.rotation.y = t * (6 + i); });
  return g;
}

function boiler() {
  const g = G();
  add(g, box(13, 0.4, 8, M.concrete, 0, 0.2, 0), box(7, 6, 5, M.paint, -1.5, 3.4, 0), box(7.05, 0.35, 5.05, M.green, -1.5, 5.6, 0));
  add(g, cylX(0.8, 1.0, M.darkSteel, -5.5, 2.2, 0), cylX(0.7, 5, M.steel, -1.5, 7.1, 0), box(3, 1.2, 1.2, M.steel, 2.6, 4, 0));
  add(g, cyl(0.7, 0.9, 20, M.white, 4.5, 10.4, 0, 24), cyl(0.72, 0.72, 1.2, M.red, 4.5, 19.6, 0, 24), cyl(0.75, 0.75, 1.2, M.red, 4.5, 17.2, 0, 24));
  g.userData.animate = puffs(g, 4.5, 20.6, 0, { n: 6, spread: 1, rise: 9, size: 0.8, grow: 2.5, color: 0x9aa4ad, opacity: 0.22, speed: 0.15 });
  return g;
}

function controlRoom() {
  const g = G();
  add(g, box(17, 0.3, 12, M.concrete, 0, 0.15, 0), box(14, 4.6, 9, M.white, 0, 2.6, 0), box(14.2, 0.3, 9.2, M.paint, 0, 5.05, 0));
  add(g, box(12.5, 1.2, 0.05, M.window, 0, 3.3, 4.53), box(0.05, 1.2, 7.5, M.window, 7.03, 3.3, 0), box(0.05, 1.2, 7.5, M.window, -7.03, 3.3, 0));
  add(g, box(3, 0.2, 1.8, M.paint, 0, 2.7, 5.4), box(1.6, 2.2, 0.05, M.window, 0, 1.4, 4.53), box(3, 0.5, 0.05, M.green, -4.5, 4.4, 4.53));
  add(g, box(2, 1, 1.5, M.paint, -4, 5.7, -1.5), box(2, 1, 1.5, M.paint, -1, 5.7, -1.5), cyl(0.06, 0.06, 5, M.steel, 5, 7.7, -2, 8));
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 8, 0, TAU, 0, Math.PI / 3), M.white);
  dish.rotation.x = -1.1; dish.position.set(3, 6.2, 2); g.add(dish);
  return g;
}

export const BUILDERS = {
  placeholder, powerTransformer, switchyard, overheadLine, switchboard, upsSystem, batteryStorage, evCharger,
  gasTurbine, dieselGenerator, solarArray, windTurbine, centrifugalPump, airCompressor, heatExchanger,
  storageTank, pipeRack, coolingTower, chiller, boiler, controlRoom,
};
