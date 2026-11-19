// 3D shapes of the machines, one builder per kind. All made in code (no model files needed).
//
// A builder is  (params) => THREE.Group  with its base on y = 0, centred on the origin, front facing +z.
// Moving parts: set  object.userData.animate = (t, dt) => { ... }.  Parts that never move are merged
// by the scene afterwards, so builders can add many small meshes freely.
// To add a kind: write a function here and register it in BUILDERS at the bottom.
import * as THREE from 'three';
import { M, V, G, add, box, block, cyl, cylX, cylZ, sphere, bar, lathe, puffs, chain } from './kit.js';

const TAU = Math.PI * 2;
const mat = (name, fallback = M.white) => M[name] || fallback;

// ---------------------------------------------------------------- shared small parts
function fan(r, mat0 = M.dark, blades = 5) {
  const f = G();
  for (let i = 0; i < blades; i++) {
    const b = box(r * 0.9, 0.06, r * 0.32, mat0, r * 0.47, 0, 0);
    b.rotation.x = 0.35;
    const arm = G(); arm.rotation.y = (i / blades) * TAU; arm.add(b); f.add(arm);
  }
  f.add(cyl(r * 0.16, r * 0.16, 0.25, M.steelD));
  return f;
}
const spin = (obj, speed) => (t) => { obj.rotation.y = t * speed; };
function ladder(g, x, z, h, along = 'x') {
  for (const s of [-0.25, 0.25]) g.add(block(0.06, h, 0.06, M.yellow, along === 'x' ? x + s : x, 0, along === 'x' ? z : z + s));
  for (let y = 0.3; y < h; y += 0.4) g.add(box(along === 'x' ? 0.5 : 0.05, 0.05, along === 'x' ? 0.05 : 0.5, M.yellow, x, y, z));
}
function handrail(g, w, d, y, x = 0, z = 0) {
  const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4];
    g.add(bar(V(x + ax, y + 1, z + az), V(x + bx, y + 1, z + bz), 0.04, M.yellow));
    g.add(block(0.05, 1, 0.05, M.yellow, x + ax, y, z + az));
  }
}

// ---------------------------------------------------------------- placeholder (unknown kind)
function placeholder() {
  const g = G();
  add(g, block(5, 0.3, 5, M.concrete), block(3.6, 2.8, 3.6, M.light, 0, 0.3), block(3.7, 0.25, 3.7, M.orange, 0, 3.1));
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), M.lamp);
  g.add(gem);
  gem.userData.animate = (t) => { gem.rotation.y = t; gem.position.y = 4.6 + Math.sin(t * 2) * 0.25; };
  return g;
}

// ---------------------------------------------------------------- power and electrical
/** Overhead line: lattice towers (or light poles) and sagging conductors.
 *  params.towers = [[x, z], ...] in the machine's own frame; params.end = [x, z, h] where the conductors land. */
function overheadLine(p) {
  const g = G();
  const towers = p.towers || [[0, 0], [40, 0]];
  const H = p.height || (p.light ? 12 : 30);
  const spread = p.light ? 1.7 : 5;
  const dirs = towers.map((t, i) => {
    const a = towers[Math.max(0, i - 1)], b = towers[Math.min(towers.length - 1, i + 1)];
    const end = p.end && i === towers.length - 1 ? p.end : null;
    const bx = end ? end[0] : b[0], bz = end ? end[1] : b[1];
    const d = V(bx - a[0], 0, bz - a[1]);
    return d.lengthSq() ? d.normalize() : V(1, 0, 0);
  });
  const attach = [];
  towers.forEach(([x, z], i) => {
    const tw = G();
    tw.position.set(x, 0, z);
    tw.rotation.y = Math.atan2(-dirs[i].z, dirs[i].x);
    if (p.light) {
      add(tw, cyl(0.22, 0.32, H, M.grey, 0, H / 2, 0, 10), box(0.25, 0.25, 4.2, M.steelD, 0, H - 0.6, 0));
      for (const s of [-1, 0, 1]) add(tw, cyl(0.1, 0.12, 0.6, M.light, 0, H - 0.15, s * spread, 8));
    } else {
      const a = 3, b = 0.8, top = H - 2;
      const leg = (sx, sz) => [V(sx * a, 0, sz * a), V(sx * b, top, sz * b)];
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const at = (sx, sz, y) => { const [p0, p1] = leg(sx, sz); return p0.clone().lerp(p1, y / top); };
      corners.forEach(([sx, sz]) => tw.add(bar(...leg(sx, sz), 0.12, M.steel, 5)));
      const levels = [0, 6, 12, 18, top - 4, top];
      for (let k = 0; k < levels.length; k++) {
        for (let c = 0; c < 4; c++) {
          const [sx, sz] = corners[c], [tx, tz] = corners[(c + 1) % 4];
          tw.add(bar(at(sx, sz, levels[k]), at(tx, tz, levels[k]), 0.06, M.steel, 4));
          if (k) tw.add(bar(at(sx, sz, levels[k - 1]), at(tx, tz, levels[k]), 0.05, M.steel, 4));
        }
      }
      add(tw, box(0.5, 0.5, spread * 2 + 2, M.steel, 0, H - 4, 0), box(0.4, 0.4, 3, M.steel, 0, H, 0));
      for (const s of [-1, 0, 1]) add(tw, cyl(0.16, 0.16, 2, M.light, 0, H - 5, s * spread, 8));
    }
    g.add(tw);
    const yA = p.light ? H + 0.15 : H - 6;
    const perp = V(Math.sin(tw.rotation.y), 0, Math.cos(tw.rotation.y));
    attach.push([-1, 0, 1].map((s) => V(x, yA, z).addScaledVector(perp, s * spread)));
  });
  if (p.end) {
    const [ex, ez, eh] = p.end;
    const d = dirs[dirs.length - 1], perp = V(-d.z, 0, d.x);
    attach.push([-1, 0, 1].map((s) => V(ex, eh, ez).addScaledVector(perp, s * 1.3)));
  }
  // conductors: a gentle sag between each pair of attachment points
  const geos = [];
  for (let i = 0; i < attach.length - 1; i++) {
    for (let k = 0; k < 3; k++) {
      const A = attach[i][k], B = attach[i + 1][k];
      const sag = A.distanceTo(B) * 0.035;
      const pts = [];
      for (let s = 0; s <= 16; s++) { const u = s / 16; pts.push(A.clone().lerp(B, u).add(V(0, -sag * 4 * u * (1 - u), 0))); }
      geos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, p.light ? 0.05 : 0.08, 4, false));
    }
  }
  for (const geo of geos) g.add(new THREE.Mesh(geo, M.cable));
  return g;
}

/** Outdoor switch bays: steel gantry, disconnectors, breakers and instrument transformers. */
function switchBay(p) {
  const g = G(), n = p.bays || 3, W = 8, total = n * W;
  for (let b = 0; b <= n; b++) {
    const x = -total / 2 + b * W;
    add(g, block(0.6, 12, 0.6, M.steel, x, 0, -7), block(0.6, 0.3, 1.4, M.concrete, x, 0, -7));
  }
  add(g, box(total + 0.6, 0.7, 0.7, M.steel, 0, 12, -7), box(total, 0.18, 0.18, M.steel, 0, 9.2, -7));
  const post = (x, z, stand, ins, cap = M.steel) => {
    add(g, block(0.35, stand, 0.35, M.steelD, x, 0, z), cyl(0.13, 0.17, ins, M.porcelain, x, stand + ins / 2, z, 10));
    for (let y = stand + 0.2; y < stand + ins; y += 0.28) g.add(cyl(0.26, 0.26, 0.06, M.porcelain, x, y, z, 12));
    g.add(cyl(0.16, 0.16, 0.3, cap, x, stand + ins + 0.1, z, 10));
  };
  for (let b = 0; b < n; b++) {
    const cx = -total / 2 + W / 2 + b * W;
    for (const dx of [-2.2, 0, 2.2]) {
      const x = cx + dx;
      post(x, -3.5, 2.6, 2.2); post(x, -2.3, 2.6, 2.2);                 // disconnector
      add(g, box(0.12, 0.12, 1.3, M.steel, x, 5.0, -2.9));
      post(x, 1, 2.4, 3.2, M.steelD);                                   // breaker pole
      add(g, cyl(0.3, 0.3, 0.6, M.steelD, x, 5.9, 1, 12));
      post(x, 4.5, 2.4, 2.4, M.grey);                                   // current transformer
      add(g, cyl(0.35, 0.3, 0.7, M.grey, x, 5.2, 4.5, 12));
      add(g, bar(V(x, 9.2, -7), V(x, 5.1, -3.5), 0.06, M.cable), bar(V(x, 5.1, -2.3), V(x, 5.9, 1), 0.06, M.cable), bar(V(x, 5.9, 1), V(x, 5.4, 4.5), 0.06, M.cable));
    }
    add(g, block(1.2, 1.6, 0.8, M.light, cx + 3.4, 0, 1.2));             // breaker drive cabinet
  }
  // busbars across all bays at the front
  for (const dz of [-0.6, 0, 0.6]) add(g, cylX(0.09, total, M.steel, 0, 6.6, 6.5 + dz, 8));
  for (let b = 0; b <= n; b++) post(-total / 2 + b * W, 6.5, 3.3, 2.8);
  return g;
}

function powerTransformer() {
  const g = G();
  add(g, block(8, 0.4, 6, M.concrete));
  add(g, block(4.6, 3.3, 2.9, M.trafo, 0, 0.4), block(4.8, 0.15, 3.1, M.trafo, 0, 3.7));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) g.add(block(0.1, 2.6, 1.0, M.trafo, -1.75 + i * 0.5, 0.75, s * 2.05));
    add(g, cylX(0.08, 4, M.trafo, 0, 3.2, s * 1.6), cylX(0.08, 4, M.trafo, 0, 0.9, s * 1.6));
  }
  add(g, cylX(0.45, 3, M.trafo, -0.6, 5.0, -1), bar(V(-1.6, 3.8, -1), V(-1.6, 4.6, -1), 0.07, M.steelD), bar(V(0.4, 3.8, -1), V(0.4, 4.6, -1), 0.07, M.steelD));
  for (const x of [-1.3, 0, 1.3]) {
    add(g, cyl(0.16, 0.22, 0.4, M.steelD, x, 4.0, 0.5), cyl(0.1, 0.16, 2.4, M.porcelain, x, 5.3, 0.5), cyl(0.09, 0.09, 0.35, M.steel, x, 6.7, 0.5));
    for (let k = 0; k < 8; k++) g.add(cyl(0.3, 0.3, 0.05, M.porcelain, x, 4.3 + k * 0.26, 0.5, 14));
  }
  for (const x of [-0.8, 0, 0.8]) g.add(cyl(0.07, 0.1, 0.9, M.porcelain, x, 4.3, -0.3));
  add(g, block(0.9, 1.5, 0.5, M.light, 3.0, 0.4, 1.8), box(0.92, 0.12, 0.52, M.orange, 3.0, 1.95, 1.8));
  return g;
}

/** A line of electrical cabinets (switchgear, MCC, UPS). */
function cabinets(p) {
  const g = G(), n = p.n || 6, w = 1.1, L = n * w, body = mat(p.color, M.light);
  add(g, block(L + 0.2, 0.15, 1.1, M.black));
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + w / 2 + i * w;
    add(g, block(w - 0.04, 2.5, 1.0, body, x, 0.15), box(w - 0.24, 2.2, 0.03, i % 2 ? M.grey : M.steel, x, 1.4, 0.51));
    if (p.screen && i % 2 === 0) g.add(box(0.42, 0.28, 0.04, M.screen, x, 2.05, 0.53));
    g.add(box(0.1, 0.06, 0.04, i === 2 && p.color === 'dark' ? M.screen : M.screenG, x + 0.3, 2.4, 0.53));
  }
  // cable tray above the line-up
  add(g, box(L, 0.12, 0.6, M.steel, 0, 3.4, -0.1));
  for (const x of [-L / 2 + 0.3, 0, L / 2 - 0.3]) g.add(block(0.06, 0.8, 0.06, M.steel, x, 2.65, -0.1));
  return g;
}

function dryTransformer() {
  const g = G();
  add(g, block(2.8, 0.15, 2.2, M.black), block(2.6, 2.7, 2.0, M.light, 0, 0.15));
  for (let i = 0; i < 6; i++) g.add(box(2.0, 0.08, 0.02, M.dark, 0, 0.6 + i * 0.3, 1.01));
  add(g, box(2.62, 0.18, 2.02, M.orange, 0, 2.75, 0), box(0.5, 0.3, 0.03, M.screenG, 0.8, 2.3, 1.02));
  return g;
}

function batteryRack(p) {
  const g = G(), n = p.n || 5, w = 1.2, L = n * w;
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + w / 2 + i * w;
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.35, 0.35]) g.add(block(0.06, 2.3, 0.06, M.steelD, x + sx, 0, sz));
    for (let s = 0; s < 5; s++) {
      const y = 0.15 + s * 0.44;
      g.add(box(1.14, 0.04, 0.76, M.steelD, x, y, 0));
      for (const bx of [-0.36, 0, 0.36]) g.add(block(0.32, 0.3, 0.6, s % 2 ? M.navy : M.black, x + bx, y + 0.02, 0));
    }
  }
  return g;
}

/** 40-foot battery container. */
function bess() {
  const g = G(), L = 12.2, H = 2.9, D = 2.5;
  for (const x of [-5, 0, 5]) g.add(block(0.5, 0.3, D + 0.4, M.concrete, x, 0, 0));
  add(g, block(L, H, D, M.white, 0, 0.3));
  for (let x = -L / 2 + 0.4; x < L / 2; x += 0.6) for (const s of [-1, 1]) g.add(box(0.08, H - 0.3, 0.06, M.light, x, 0.3 + H / 2, s * (D / 2 + 0.02)));
  add(g, box(L + 0.02, 0.22, D + 0.02, M.orange, 0, 0.3 + H - 0.35, 0));
  for (const x of [-3, 1, 4.5]) add(g, box(0.9, 2.1, 0.05, M.light, x, 1.4, D / 2 + 0.05), box(0.12, 0.05, 0.05, M.screenG, x + 0.3, 2.35, D / 2 + 0.08));
  // air conditioning units on the end wall
  for (const y of [1.0, 2.2]) add(g, box(0.25, 0.9, 1.6, M.light, L / 2 + 0.12, y, 0), box(0.04, 0.6, 1.2, M.dark, L / 2 + 0.26, y, 0));
  return g;
}

function pcs() {
  const g = G();
  add(g, block(6.4, 0.3, 2.8, M.steelD));
  for (const x of [-2.2, -0.9, 0.4]) add(g, block(1.2, 2.4, 1.3, M.dark, x, 0.3, 0.2), box(0.5, 0.3, 0.03, M.screen, x, 2.2, 0.87));
  add(g, block(2.0, 1.8, 1.6, M.trafo, 2.1, 0.3, 0));
  for (let i = 0; i < 5; i++) g.add(block(0.08, 1.3, 0.5, M.trafo, 1.4 + i * 0.35, 0.5, 1.05));
  add(g, box(6.6, 0.12, 3.0, M.light, 0, 3.0, 0));
  for (const x of [-3.1, 3.1]) for (const z of [-1.3, 1.3]) g.add(block(0.1, 2.7, 0.1, M.steel, x, 0.3, z));
  return g;
}

function dieselGen() {
  const g = G(), L = 12, H = 3.2, D = 3;
  add(g, block(L + 0.6, 0.3, D + 0.6, M.concrete), block(L, H, D, M.light, 0, 0.3));
  add(g, box(L + 0.02, 0.3, D + 0.02, M.blue, 0, 0.3 + H - 0.5, 0));
  for (let i = 0; i < 8; i++) g.add(box(0.05, 1.8, 2.4, M.dark, L / 2 + 0.02, 0.6 + 0.2 * i + 0.4, 0)); // radiator grille
  for (const x of [-3.5, 0.5]) g.add(box(1.0, 2.2, 0.05, M.white, x, 1.5, D / 2 + 0.03));
  add(g, cyl(0.35, 0.35, 2.4, M.steel, -L / 2 + 1.5, 0.3 + H + 1.2, 0, 12), cyl(0.45, 0.45, 0.3, M.steelD, -L / 2 + 1.5, 0.3 + H + 2.4, 0, 12));
  return g;
}

/** Horizontal vessel on saddles (separator, knock-out drum, fuel tank). */
function hVessel(p) {
  const g = G(), L = p.L || 10, r = p.r || 1.6, body = mat(p.color), y = r + 0.9;
  for (const x of [-L * 0.3, L * 0.3]) add(g, block(0.8, y - r * 0.4, r * 1.6, M.concrete, x, 0, 0));
  add(g, cylX(r, L, body, 0, y, 0, 28));
  for (const s of [-1, 1]) { const e = sphere(r, body, s * L / 2, y, 0, 28); e.scale.x = 0.45; g.add(e); }
  if (p.band) for (const x of [-L * 0.42, L * 0.42]) g.add(cylX(r + 0.03, 0.35, mat(p.band), x, y, 0, 28));
  if (p.nozzles) {
    for (const x of [-L * 0.3, 0, L * 0.25]) add(g, cyl(0.25, 0.25, 0.9, M.steel, x, y + r + 0.3, 0, 12), cyl(0.38, 0.38, 0.12, M.steel, x, y + r + 0.75, 0, 12));
    add(g, box(3, 0.1, 1.6, M.steel, L * 0.1, y + r + 0.2, -r - 0.6));
    handrail(g, 3, 1.6, y + r + 0.25, L * 0.1, -r - 0.6);
    ladder(g, L * 0.1 + 1.6, -r - 0.6, y + r + 0.2, 'z');
  }
  return g;
}

/** Vertical vessel on a skirt (scrubber, air receiver). */
function vVessel(p) {
  const g = G(), r = p.r || 1.2, h = p.h || 6, body = mat(p.color);
  add(g, block(r * 2.4, 0.3, r * 2.4, M.concrete), cyl(r * 0.95, r * 1.05, 0.9, M.steelD, 0, 0.75, 0), cyl(r, r, h - r, body, 0, 1.2 + (h - r) / 2, 0, 28));
  const top = sphere(r, body, 0, 1.2 + h - r, 0, 28); top.scale.y = 0.5; g.add(top);
  const bot = sphere(r, body, 0, 1.2, 0, 28); bot.scale.y = 0.35; g.add(bot);
  if (p.band) g.add(cyl(r + 0.03, r + 0.03, 0.3, mat(p.band), 0, 1.2 + (h - r) * 0.85, 0, 28));
  add(g, cylX(0.2, r + 0.8, M.steel, r * 0.6, 1.2 + h * 0.6, 0, 10), cyl(0.12, 0.12, 0.6, M.steel, 0, 1.2 + h - r * 0.4 + 0.3, 0, 8));
  ladder(g, 0, r + 0.25, h, 'x');
  return g;
}

function solarCarport(p) {
  const g = G(), cols = p.cols || 6, rows = p.rows || 2, B = 5;
  const W = cols * B, D = rows * B;
  for (let r = 0; r < rows; r++) {
    const z = -D / 2 + B / 2 + r * B;
    for (let c = 0; c <= cols; c += 2) g.add(block(0.25, 3.4, 0.25, M.steel, -W / 2 + c * B, 0, z));
    const panel = box(W, 0.12, B - 0.4, M.pv, 0, 3.75, z); panel.rotation.x = 0.12; g.add(panel);
    const frame = box(W + 0.2, 0.18, 0.2, M.steel, 0, 3.55, z + B / 2 - 0.3); g.add(frame);
    for (let c = 0; c < cols; c++) {                                          // parked cars
      if ((c * 7 + r * 3) % 5 === 1) continue;
      const cx = -W / 2 + B / 2 + c * B, col = [M.white, M.grey, M.navy, M.red, M.dark][(c + r * 2) % 5];
      add(g, block(1.8, 0.7, 4.0, col, cx, 0.3, z), block(1.6, 0.5, 2.0, col, cx, 1.0, z - 0.2), box(1.62, 0.36, 1.6, M.glass, cx, 1.25, z - 0.2));
    }
  }
  return g;
}

function gasTurbine() {
  const g = G();
  add(g, block(26, 0.4, 7, M.concrete));
  add(g, block(6, 4.4, 5, M.light, -9, 0.4), box(6.02, 0.3, 5.02, M.blue, -9, 4.3, 0));                // generator
  add(g, block(13, 5, 6, M.white, 0.5, 0.4), box(13.02, 0.35, 6.02, M.blue, 0.5, 4.9, 0));            // turbine enclosure
  for (const x of [-3, 2, 5]) g.add(box(1.4, 2.4, 0.05, M.light, x, 1.8, 3.03));
  add(g, block(6, 5, 6.4, M.light, -3, 5.4), box(6.1, 0.3, 6.5, M.orange, -3, 10.2, 0));                // inlet filter house
  for (let i = 0; i < 5; i++) g.add(box(0.05, 0.4, 5.6, M.grey, -6.03, 6.2 + i * 0.85, 0));
  g.add(block(2.4, 2, 2.4, M.grey, 1.5, 5.4));                                                          // inlet duct
  add(g, block(4, 4, 4.4, M.grey, 9, 0.4), cyl(1.8, 2.0, 16, M.steel, 10, 4.4 + 8, 0, 20));             // exhaust + stack
  add(g, cyl(2.05, 2.05, 0.5, M.steelD, 10, 20.2, 0, 20));
  g.userData.animate = puffs(g, 10, 21, 0, { n: 6, rise: 14, size: 1.4, grow: 4, opacity: 0.16, color: 0xd8dde3, speed: 0.12 });
  return g;
}

// ---------------------------------------------------------------- process machines
/** Axial compressor on a skid: motor, coupling, casing that narrows towards the outlet, inlet duct. */
function axialCompressor(p) {
  const g = G(), body = mat(p.color, M.light);
  add(g, block(9.4, 0.35, 3.4, M.steelD));
  // motor
  add(g, cylX(0.95, 3.0, M.blue, -2.9, 1.55, 0, 24), block(2.6, 0.5, 2.0, M.blue, -2.9, 0.35));
  for (let i = 0; i < 9; i++) g.add(cylX(1.0, 0.06, M.navy, -4.1 + i * 0.3, 1.55, 0, 24));
  add(g, cylX(0.6, 0.5, M.dark, -4.7, 1.55, 0, 16), cylX(0.32, 0.9, M.yellow, -1.0, 1.55, 0, 12));
  // casing (a turned profile: wide inlet, narrow outlet)
  const prof = [[0, 0], [1.25, 0], [1.3, 0.3], [1.15, 0.6], [1.05, 2.0], [0.92, 3.6], [0.95, 3.9], [0, 3.9]];
  const casing = lathe(prof, body, 32);
  casing.rotation.z = -Math.PI / 2;
  casing.position.set(-0.6, 1.6, 0);
  g.add(casing);
  g.add(box(3.9, 0.08, 2.5, M.steelD, 1.35, 1.6, 0));                                                    // split line
  for (const x of [-0.2, 2.8]) g.add(block(0.5, 1.1, 2.0, M.steelD, x, 0.35));
  // inlet duct up to a filter box, outlet pipe down to the floor
  add(g, block(1.2, 2.3, 1.6, body, -0.2, 2.4), block(2.4, 1.2, 2.0, M.grey, -0.2, 4.7));
  add(g, cylX(0.5, 1.4, M.steel, 4.0, 1.6, 0, 16), cyl(0.5, 0.5, 1.6, M.steel, 4.6, 0.8 + 0.35, 0, 16), cyl(0.68, 0.68, 0.15, M.steelD, 4.6, 1.9, 0, 16));
  add(g, block(0.9, 1.4, 0.6, M.light, -4.2, 0.35, 1.3), box(0.4, 0.25, 0.03, M.screen, -4.2, 1.45, 1.61));
  return g;
}

function pump() {
  const g = G();
  add(g, block(4.4, 0.25, 1.5, M.steelD));
  add(g, cylX(0.55, 1.8, M.blue, -1.2, 0.95, 0, 20), block(1.4, 0.35, 0.9, M.blue, -1.2, 0.25));
  for (let i = 0; i < 6; i++) g.add(cylX(0.6, 0.05, M.navy, -1.95 + i * 0.3, 0.95, 0, 20));
  add(g, cylX(0.42, 0.4, M.dark, -2.3, 0.95, 0, 16), cylX(0.22, 0.5, M.yellow, 0.0, 0.95, 0, 10));
  add(g, cylZ(0.75, 0.6, M.red, 0.9, 0.95, 0, 24), block(0.8, 0.5, 0.8, M.red, 0.9, 0.25));
  add(g, cylX(0.34, 1.0, M.red, 1.7, 0.95, 0, 16), cylX(0.46, 0.1, M.steelD, 2.2, 0.95, 0, 16));        // suction
  add(g, cyl(0.28, 0.28, 1.1, M.red, 0.9, 2.1, 0, 14), cyl(0.42, 0.42, 0.1, M.steelD, 0.9, 2.65, 0, 16)); // discharge
  return g;
}

function airDryer() {
  const g = G();
  add(g, block(2.6, 0.2, 1.6, M.steelD));
  for (const x of [-0.6, 0.6]) {
    add(g, cyl(0.45, 0.45, 2.6, M.white, x, 1.6, 0, 20));
    const cap = sphere(0.45, M.white, x, 2.9, 0, 20); cap.scale.y = 0.4; g.add(cap);
  }
  add(g, cylX(0.12, 1.6, M.steel, 0, 0.6, 0.5, 8), cylX(0.12, 1.6, M.steel, 0, 3.0, 0.5, 8), block(0.7, 1.1, 0.4, M.light, 0, 0.2, 0.6), box(0.3, 0.2, 0.03, M.screenG, 0, 1.0, 0.81));
  return g;
}

/** Vertical tank: cone roof or floating roof with a wind girder. */
function tank(p) {
  const g = G(), r = p.r || 6, h = p.h || 9, body = mat(p.color, M.white);
  add(g, cyl(r + 0.6, r + 0.8, 0.4, M.concrete, 0, 0.2, 0, 40), cyl(r, r, h, body, 0, 0.4 + h / 2, 0, 40));
  for (let y = h / 5; y < h; y += h / 5) g.add(cyl(r + 0.02, r + 0.02, 0.06, M.light, 0, 0.4 + y, 0, 40));
  if (p.roof === 'floating') {
    add(g, cyl(r - 0.2, r - 0.2, 0.25, M.grey, 0, 0.4 + h - 1.4, 0, 40), cyl(r + 0.35, r + 0.35, 0.2, M.steel, 0, 0.4 + h - 0.8, 0, 40));
    g.add(bar(V(0, 0.4 + h - 1.3, 0), V(r - 0.5, 0.4 + h, 0), 0.12, M.steel));
  } else {
    add(g, cyl(0.6, r + 0.15, r * 0.22, M.light, 0, 0.4 + h + r * 0.11, 0, 40));
  }
  // stair winding up the outside
  const steps = Math.round(h / 0.45);
  for (let i = 0; i < steps; i++) {
    const a = 0.6 + (i / steps) * 1.2, y = 0.4 + (i + 1) * (h / steps);
    const s = box(1.0, 0.08, 0.35, M.steel, Math.cos(a) * (r + 0.6), y, Math.sin(a) * (r + 0.6));
    s.rotation.y = -a; g.add(s);
  }
  return g;
}

function coolingTower(p) {
  const g = G(), n = p.cells || 3, C = 8, H = 6, L = n * C;
  add(g, block(L + 1, 0.8, C + 1, M.concrete), block(L, H, C, M.light, 0, 0.8));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.add(box(L - 0.4, 0.22, 0.04, M.dark, 0, 1.4 + i * 0.5, s * (C / 2 + 0.02)));
  const anims = [];
  for (let c = 0; c < n; c++) {
    const x = -L / 2 + C / 2 + c * C;
    const stack = lathe([[3.0, 0], [2.7, 1.2], [3.2, 2.2], [3.3, 2.2], [2.8, 1.2], [3.1, 0]], M.white, 32);
    stack.position.set(x, 0.8 + H, 0); g.add(stack);
    const f = fan(2.6, M.dark, 6); f.position.set(x, 0.8 + H + 1.0, 0); g.add(f);
    anims.push(spin(f, 3 + c * 0.4));
    anims.push(puffs(g, x, 0.8 + H + 2.4, 0, { n: 5, spread: 1.4, rise: 8, size: 2, grow: 3, opacity: 0.22, speed: 0.1 }));
  }
  g.userData.animate = chain(...anims);
  return g;
}

function chiller() {
  const g = G(), L = 10, D = 2.4, H = 2.4;
  add(g, block(L + 0.4, 0.3, D + 0.4, M.concrete), block(L, 0.5, D, M.light, 0, 0.3));
  for (const s of [-1, 1]) { const coil = box(L - 0.2, H - 0.4, 0.08, M.dark, 0, 0.8 + (H - 0.4) / 2, s * (D / 2 - 0.4)); coil.rotation.x = s * 0.25; g.add(coil); }
  add(g, box(L, 0.15, D, M.white, 0, 0.8 + H, 0), box(1.2, H, D, M.white, -L / 2 + 0.6, 0.8 + H / 2, 0));
  const anims = [];
  for (let i = 0; i < 4; i++) {
    const x = -L / 2 + 2.4 + i * 2.1;
    g.add(cyl(0.9, 0.9, 0.35, M.dark, x, 0.8 + H + 0.25, 0, 20));
    const f = fan(0.8, M.steel, 5); f.position.set(x, 0.8 + H + 0.45, 0); g.add(f);
    anims.push(spin(f, 6 + i));
  }
  g.userData.animate = chain(...anims);
  return g;
}

function controlRoom() {
  const g = G();
  add(g, block(15, 0.2, 9, M.dark));
  // video wall
  add(g, block(13, 4.2, 0.4, M.black, 0, 0.2, -3.9));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) g.add(box(2.4, 1.7, 0.05, j === 1 && i === 2 ? M.screenG : M.screen, -5.2 + i * 2.6, 1.4 + j * 1.85, -3.68));
  // two rows of operator desks with screens
  for (const [z, n] of [[-0.4, 4], [2.6, 3]]) {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 3.0;
      add(g, block(2.8, 0.8, 1.1, M.light, x, 0.2, z), box(2.82, 0.06, 1.12, M.white, x, 1.03, z));
      for (const dx of [-0.8, 0, 0.8]) { const s = box(0.75, 0.45, 0.05, M.screen, x + dx, 1.45, z - 0.35); s.rotation.y = -dx * 0.25; g.add(s); }
      add(g, cyl(0.3, 0.3, 0.5, M.dark, x, 0.65, z + 1.0, 10), box(0.6, 0.6, 0.08, M.dark, x, 1.2, z + 1.3));
    }
  }
  return g;
}

function crane(p) {
  const g = G(), S = p.span || 18, L = p.length || 40, H = 8;
  for (const s of [-1, 1]) {
    g.add(box(L, 0.5, 0.5, M.yellow, 0, H, s * S / 2));
    for (let x = -L / 2 + 1; x <= L / 2 - 1; x += 8) g.add(block(0.5, H, 0.5, M.steelD, x, 0, s * S / 2));
  }
  const bridge = G();
  add(bridge, box(0.9, 1.0, S + 0.6, M.yellow, 0, H + 0.6, 0), box(0.9, 1.0, S + 0.6, M.yellow, 1.6, H + 0.6, 0), block(2.6, 1.0, 1.6, M.orange, 0.8, H + 1.1, -2));
  add(bridge, cyl(0.03, 0.03, 4, M.black, 0.8, H - 1, -2, 6), box(0.5, 0.4, 0.5, M.dark, 0.8, H - 3.1, -2));
  g.add(bridge);
  bridge.userData.animate = (t) => { bridge.position.x = Math.sin(t * 0.18) * (L / 2 - 4); };
  return g;
}

function machineTool() {
  const g = G();
  add(g, block(4.2, 2.6, 2.4, M.white), box(4.22, 0.3, 2.42, M.orange, 0, 2.45, 0), box(1.8, 1.3, 0.05, M.glass, -0.4, 1.4, 1.22));
  add(g, block(0.7, 1.2, 0.3, M.dark, 2.4, 0.8, 1.0), box(0.5, 0.35, 0.04, M.screen, 2.4, 1.7, 1.17), block(1.2, 0.6, 3.0, M.grey, -2.6, 0, -0.3));
  return g;
}

// ---------------------------------------------------------------- oil and gas
function wellhead() {
  const g = G();
  add(g, block(3, 0.3, 3, M.concrete), box(1.8, 0.05, 1.8, M.black, 0, 0.32, 0));
  add(g, cyl(0.45, 0.5, 0.6, M.steelD, 0, 0.6, 0, 16));
  for (let i = 0; i < 4; i++) add(g, cyl(0.34, 0.34, 0.45, i % 2 ? M.red : M.steel, 0, 1.15 + i * 0.5, 0, 16), cyl(0.42, 0.42, 0.08, M.steelD, 0, 1.4 + i * 0.5, 0, 16));
  for (const y of [1.35, 2.35]) { const w = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16), M.yellow); w.position.set(0.55, y, 0); w.rotation.y = Math.PI / 2; g.add(w); g.add(cylX(0.06, 0.5, M.steel, 0.3, y, 0, 6)); }
  add(g, cylZ(0.18, 1.2, M.red, 0, 2.0, 0.6, 12), cylZ(0.15, 0.6, M.steel, 0, 2.0, 1.3, 10), cyl(0.15, 0.15, 1.6, M.steel, 0, 1.2, 1.6, 10));
  add(g, cyl(0.12, 0.12, 0.3, M.steelD, 0, 3.15, 0, 10));
  return g;
}

function pumpjack() {
  const g = G();
  add(g, block(10, 0.4, 2.4, M.concrete), block(8.6, 0.3, 1.6, M.steelD, -0.6, 0.4));
  // samson post
  for (const s of [-1, 1]) { g.add(bar(V(-1.2, 0.7, s * 0.7), V(0, 5.4, 0), 0.12, M.grey)); g.add(bar(V(1.0, 0.7, s * 0.7), V(0, 5.4, 0), 0.12, M.grey)); }
  // walking beam with horsehead (tilts)
  const beam = G(); beam.position.set(0, 5.6, 0);
  add(beam, box(8, 0.5, 0.45, M.orange, 0.5, 0, 0));
  const head = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.6, 20, 1, false, -0.2, 1.5), M.orange);
  head.rotation.x = Math.PI / 2; head.rotation.z = Math.PI; head.position.set(4.6, 0.2, 0); beam.add(head);
  beam.add(box(0.06, 4.4, 0.06, M.black, 5.9, -2.4, 0));                                               // bridle and rod
  g.add(beam);
  // gearbox, crank and counterweights (turn)
  add(g, block(1.6, 1.3, 1.3, M.dark, -3.6, 0.7), block(1.4, 1.0, 1.0, M.blue, -4.9, 0.7));
  const crank = G(); crank.position.set(-3.6, 1.6, 0);
  for (const s of [-1, 1]) { const cw = box(2.4, 0.9, 0.3, M.red, 0.6, 0, s * 0.85); crank.add(cw); }
  g.add(crank);
  const pitman = G(); g.add(pitman);
  for (const s of [-1, 1]) pitman.add(box(0.12, 4, 0.12, M.grey, 0, 0, s * 0.85));
  // the cellar and wellhead the rod goes into
  add(g, cyl(0.25, 0.3, 1.2, M.steel, 5.4, 0.9, 0, 12), cyl(0.35, 0.35, 0.2, M.red, 5.4, 1.4, 0, 12));
  g.userData.animate = (t) => {
    const a = t * 1.4;
    crank.rotation.z = a;
    beam.rotation.z = 0.22 * Math.sin(a);
    const cx = -3.6 + Math.cos(a) * 1.2, cy = 1.6 + Math.sin(a) * 1.2;
    const bx = -3.4 * Math.cos(beam.rotation.z), by = 5.6 - 3.4 * Math.sin(beam.rotation.z);
    pitman.position.set((cx + bx) / 2, (cy + by) / 2, 0);
    pitman.rotation.z = Math.atan2(bx - cx, by - cy) * -1;
    pitman.scale.y = Math.hypot(bx - cx, by - cy) / 4;
  };
  return g;
}

function finFan() {
  const g = G(), L = 12, D = 6, H = 4;
  for (const x of [-L / 2 + 0.3, 0, L / 2 - 0.3]) for (const z of [-D / 2 + 0.3, D / 2 - 0.3]) g.add(block(0.3, H, 0.3, M.steelD, x, 0, z));
  add(g, box(L, 0.7, D, M.steelD, 0, H + 0.35, 0), box(L - 0.4, 0.1, D - 0.4, M.copper, 0, H + 0.75, 0));
  for (const s of [-1, 1]) g.add(box(0.8, 1.2, D, M.grey, s * (L / 2 + 0.4), H + 0.4, 0));
  const anims = [];
  for (const x of [-3, 3]) {
    add(g, cyl(2.4, 2.4, 0.5, M.light, x, H + 1.1, 0, 28), cyl(2.2, 2.2, 0.52, M.dark, x, H + 1.1, 0, 28));
    const f = fan(2.1, M.steel, 4); f.position.set(x, H + 1.4, 0); g.add(f);
    anims.push(spin(f, 4));
  }
  add(g, cylX(0.35, L + 2, M.steel, 0, H + 0.4, -D / 2 - 0.6, 12));
  g.userData.animate = chain(...anims);
  return g;
}

function sphereTank() {
  const g = G(), r = 7, cy = 10;
  add(g, cyl(r + 1, r + 1, 0.3, M.concrete, 0, 0.15, 0, 32), sphere(r, M.white, 0, cy, 0, 36));
  g.add(cyl(r + 0.02, r + 0.02, 0.3, M.light, 0, cy, 0, 36));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, x = Math.cos(a) * r * 0.95, z = Math.sin(a) * r * 0.95;
    g.add(block(0.5, cy, 0.5, M.steelD, x, 0, z));
    const a2 = ((i + 1) / 8) * TAU;
    g.add(bar(V(x, 0.5, z), V(Math.cos(a2) * r * 0.95, cy - 1.5, Math.sin(a2) * r * 0.95), 0.07, M.steelD, 4));
  }
  add(g, cyl(1.2, 1.2, 0.2, M.steel, 0, cy + r + 0.1, 0, 16));
  handrail(g, 2.4, 2.4, cy + r + 0.2);
  for (let i = 0; i < 30; i++) {
    const u = i / 30, a = -0.4 + u * 1.6, rr = r + 0.8, y = 0.6 + u * (cy + r - 1.5);
    const k = Math.min(1, Math.sqrt(Math.max(0, 1 - ((y - cy) / (r + 0.8)) ** 2)) + 0.12);
    const s = box(0.9, 0.08, 0.35, M.steel, Math.cos(a) * rr * k, y, Math.sin(a) * rr * k); s.rotation.y = -a; g.add(s);
  }
  return g;
}

function flare() {
  const g = G(), H = 45;
  add(g, block(4, 0.5, 4, M.concrete), cyl(0.7, 1.0, H, M.steel, 0, H / 2 + 0.5, 0, 14));
  for (let i = 0; i < 5; i++) g.add(cyl(0.75, 0.75, 1.6, i % 2 ? M.white : M.red, 0, H - 7 + i * 1.6, 0, 14));
  add(g, cyl(0.9, 0.8, 1.2, M.steelD, 0, H + 1.1, 0, 14));
  for (let i = 0; i < 3; i++) {                                                                        // guy wires
    const a = (i / 3) * TAU + 0.5;
    add(g, bar(V(0, H * 0.7, 0), V(Math.cos(a) * 14, 0.3, Math.sin(a) * 14), 0.04, M.cable, 4), block(1, 0.6, 1, M.concrete, Math.cos(a) * 14, 0, Math.sin(a) * 14));
  }
  const flame = G(); flame.position.set(0, H + 1.7, 0);
  const outer = new THREE.Mesh(new THREE.ConeGeometry(1.4, 6, 12), M.flame);
  outer.position.y = 3; flame.add(outer);
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.5, 10), M.yellow); inner.material = inner.material.clone(); inner.material.emissive = new THREE.Color(0xffd27a); inner.material.emissiveIntensity = 2; inner.material.userData.skipHL = true;
  inner.position.y = 1.8; flame.add(inner);
  outer.userData.noShadow = inner.userData.noShadow = outer.userData.noPick = inner.userData.noPick = true;
  g.add(flame);
  const smoke = puffs(g, 0, H + 7, 0, { n: 6, rise: 12, size: 1.5, grow: 4, color: 0x8c949c, opacity: 0.18, speed: 0.1 });
  g.userData.animate = (t) => {
    const k = 1 + 0.12 * Math.sin(t * 9) + 0.08 * Math.sin(t * 23);
    flame.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
    flame.rotation.z = 0.12 + 0.05 * Math.sin(t * 3);
    smoke(t);
  };
  return g;
}

function pipeRack(p) {
  const g = G(), L = p.length || 40, W = 6;
  for (let x = -L / 2; x <= L / 2 + 0.01; x += 6) {
    for (const s of [-1, 1]) add(g, block(0.4, 7.4, 0.4, M.steelD, x, 0, s * W / 2), block(0.9, 0.3, 0.9, M.concrete, x, 0, s * W / 2));
    add(g, box(0.4, 0.4, W + 0.4, M.steelD, x, 5, 0), box(0.4, 0.4, W + 0.4, M.steelD, x, 7.2, 0));
  }
  const pipes = [[0.45, M.grey], [0.35, M.yellow], [0.35, M.blue], [0.3, M.light], [0.4, M.steel], [0.25, M.red]];
  pipes.forEach(([r, m], i) => g.add(cylX(r, L + 1, m, 0, 5.2 + r, -W / 2 + 0.6 + i * 0.95, 12)));
  add(g, box(L + 1, 0.12, 1.6, M.steel, 0, 7.5, -1.6), box(L + 1, 0.12, 1.6, M.steel, 0, 7.5, 1.6));
  return g;
}

function loadingBay() {
  const g = G(), L = 18, D = 11, H = 7.5;
  add(g, block(L + 2, 0.15, D + 2, M.concrete));
  for (const x of [-L / 2 + 0.5, L / 2 - 0.5]) for (const z of [-D / 2 + 0.5, D / 2 - 0.5]) g.add(block(0.5, H, 0.5, M.light, x, 0, z));
  add(g, box(L + 1, 0.5, D + 1, M.white, 0, H + 0.25, 0), box(L + 1.02, 0.3, D + 1.02, M.orange, 0, H + 0.35, 0));
  // loading gantry in the middle
  add(g, block(L - 2, 0.2, 1.6, M.steel, 0, 4.2, 0));
  for (const x of [-6, 0, 6]) g.add(block(0.3, 4.2, 0.3, M.steelD, x, 0, 0));
  handrail(g, L - 2, 1.6, 4.4);
  for (const x of [-4, 4]) for (const s of [-1, 1]) { g.add(bar(V(x, 4.6, s * 0.8), V(x + 1.2, 4.0, s * 2.8), 0.12, M.yellow)); g.add(bar(V(x + 1.2, 4.0, s * 2.8), V(x + 1.2, 3.4, s * 3.0), 0.1, M.yellow)); }
  // a road tanker on one side
  const z = 3.6;
  add(g, block(2.4, 2.6, 2.4, M.red, -7.5, 0.6, z), box(2.42, 0.9, 2.0, M.glass, -6.9, 2.4, z));
  g.add(cylX(1.15, 9.5, M.steel, -0.8, 2.3, z, 20));
  for (const s of [-1, 1]) { const e = sphere(1.15, M.steel, -0.8 + s * 4.75, 2.3, z, 20); e.scale.x = 0.35; g.add(e); }
  add(g, block(10, 0.3, 2.0, M.dark, -1.2, 0.9, z));
  for (const x of [-7.2, -2.5, 1.8, 3.2]) g.add(cylZ(0.55, 2.3, M.black, x, 0.55, z, 14));
  return g;
}

export const BUILDERS = {
  placeholder, overheadLine, switchBay, powerTransformer, cabinets, dryTransformer, batteryRack, bess, pcs, dieselGen,
  hVessel, vVessel, solarCarport, gasTurbine, axialCompressor, pump, airDryer, tank, coolingTower, chiller,
  controlRoom, crane, machineTool, wellhead, pumpjack, finFan, sphereTank, flare, pipeRack, loadingBay,
};
