// Shared materials and small geometry helpers used by every builder.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const std = (color, metalness = 0.2, roughness = 0.6, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const glow = (emissive, intensity = 1.6) =>
  new THREE.MeshStandardMaterial({ color: 0x0a1410, emissive, emissiveIntensity: intensity, roughness: 0.4 });

export const M = {
  steel:     std(0x9aa5b1, 0.75, 0.35),
  darkSteel: std(0x4a5560, 0.6, 0.5),
  paint:     std(0xc5ccd3, 0.25, 0.55),
  paintD:    std(0xc5ccd3, 0.25, 0.55, { side: THREE.DoubleSide }),
  trafo:     std(0x7f8f88, 0.35, 0.5),
  concrete:  std(0x5d646b, 0, 0.95),
  concreteD: std(0x8a9096, 0, 0.9, { side: THREE.DoubleSide }),
  porcelain: std(0x8c6450, 0.05, 0.35),
  copper:    std(0xb8763e, 0.9, 0.3),
  alu:       std(0xd5dbe0, 0.85, 0.3),
  pv:        std(0x1d3557, 0.6, 0.18),
  white:     std(0xe8edf1, 0.1, 0.5),
  container: std(0xdde3e8, 0.3, 0.5),
  yellow:    std(0xe0a526, 0.3, 0.5),
  red:       std(0xc4473a, 0.2, 0.55),
  blue:      std(0x2b6cb0, 0.35, 0.45),
  green:     std(0x3f6f9a, 0.3, 0.45),
  black:     std(0x1e252c, 0.4, 0.6),
  window:    new THREE.MeshStandardMaterial({ color: 0x0c2230, emissive: 0x5fb7d8, emissiveIntensity: 0.55, metalness: 0.2, roughness: 0.1 }),
  glow:      glow(0x4c8dff),
  amber:     glow(0xf2b84b, 1.4),
  screen:    glow(0x7fb2ff, 0.9),
};

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const G = () => new THREE.Group();
export const add = (g, ...objs) => { objs.forEach((o) => g.add(o)); return g; };

const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

export const box = (w, h, d, mat, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const cyl = (rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
/** Horizontal cylinder along x. */
export const cylX = (r, len, mat, x = 0, y = 0, z = 0, seg = 24) => { const m = cyl(r, r, len, mat, x, y, z, seg); m.rotation.z = Math.PI / 2; return m; };
/** Horizontal cylinder along z. */
export const cylZ = (r, len, mat, x = 0, y = 0, z = 0, seg = 24) => { const m = cyl(r, r, len, mat, x, y, z, seg); m.rotation.x = Math.PI / 2; return m; };
/** Horizontal ring (lies flat). */
export const ring = (r, tube, mat, x = 0, y = 0, z = 0) => { const m = mesh(new THREE.TorusGeometry(r, tube, 8, 48), mat, x, y, z); m.rotation.x = Math.PI / 2; return m; };

/** Geometry of a thin cylinder from point a to point b (for merging). */
export function beamGeo(a, b, r, seg = 6) {
  const dir = V().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
  const mid = V().addVectors(a, b).multiplyScalar(0.5);
  geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, V(1, 1, 1)));
  return geo;
}
export const beam = (a, b, r, mat, seg = 6) => new THREE.Mesh(beamGeo(a, b, r, seg), mat);

/** Box geometry already moved into place (for merging). */
export function boxGeo(w, h, d, x = 0, y = 0, z = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return geo;
}

/** Many geometries -> one mesh (one draw call). */
export const merged = (geos, mat) => new THREE.Mesh(mergeGeometries(geos, false), mat);

/** Insulator sheds: a stack of thin discs. */
export function sheds(g, x, y0, z, n, gap, r, mat) {
  const geos = [];
  for (let k = 0; k < n; k++) {
    const d = new THREE.CylinderGeometry(r, r, 0.05, 16);
    d.translate(x, y0 + k * gap, z);
    geos.push(d);
  }
  if (geos.length) g.add(merged(geos, mat));
}

/** Rising puffs (steam or smoke). Returns an animate(t) function. */
export function puffs(g, x, y, z, { n = 8, spread = 3, rise = 14, size = 2, grow = 5, color = 0xdfe7ee, opacity = 0.3, speed = 0.08 } = {}) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const mat = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 });
    mat.userData.skipHL = true;
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);
    m.userData.noPick = true;
    m.userData.noShadow = true;
    g.add(m);
    list.push({ m, o: i / n, dx: (Math.random() - 0.5) * spread, dz: (Math.random() - 0.5) * spread });
  }
  return (t) => {
    for (const p of list) {
      const u = (t * speed + p.o) % 1;
      p.m.position.set(x + p.dx * (0.4 + u), y + u * rise, z + p.dz * (0.4 + u) + u * 2);
      p.m.scale.setScalar(size + u * grow);
      p.m.material.opacity = opacity * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u);
    }
  };
}
