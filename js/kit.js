// Materials and small geometry helpers shared by the machines (equipment.js) and the site (facility.js).
// Style: clean, low-detail shapes with a few strong colours, so the plant reads at a glance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const std = (color, metalness = 0.1, roughness = 0.6, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const glow = (emissive, intensity = 1.4, color = 0x0b1118) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.4 });

export const M = {
  white:     std(0xeef1f4, 0.05, 0.55),
  light:     std(0xd3d8de, 0.1, 0.55),
  grey:      std(0x9aa3ad, 0.2, 0.5),
  dark:      std(0x3d454f, 0.3, 0.55),
  black:     std(0x22272d, 0.3, 0.6),
  steel:     std(0xaeb8c2, 0.7, 0.35),
  steelD:    std(0x5c6670, 0.6, 0.45),
  concrete:  std(0xb9bec4, 0, 0.95),
  blue:      std(0x2f6fd6, 0.25, 0.45),
  navy:      std(0x24406e, 0.3, 0.45),
  red:       std(0xd9473b, 0.2, 0.5),
  green:     std(0x3aa76d, 0.15, 0.5),
  teal:      std(0x2aa6a0, 0.2, 0.5),
  orange:    std(0xf26b3a, 0.1, 0.5),
  yellow:    std(0xf2b53a, 0.2, 0.5),
  trafo:     std(0x8d9c96, 0.35, 0.5),
  porcelain: std(0x8b5e4a, 0.05, 0.35),
  copper:    std(0xb8763e, 0.8, 0.3),
  pv:        std(0x1d3557, 0.6, 0.2),
  glass:     std(0x1c3448, 0.4, 0.12),
  cable:     std(0x2b2f35, 0.2, 0.7),
  screen:    glow(0x5fb4ff, 0.9),
  screenG:   glow(0x3fd18a, 0.9),
  flame:     glow(0xff8a2a, 2.4, 0x401000),
  lamp:      glow(0x9fe3ff, 1.2),
};
// The flame and smoke fade on their own: leave them out of the highlight and layer fading.
M.flame.userData.skipHL = true;

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const G = () => new THREE.Group();
export const add = (g, ...objs) => { objs.forEach((o) => g.add(o)); return g; };

const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

export const box = (w, h, d, mat, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
/** Box standing on y0 (bottom face at y0). */
export const block = (w, h, d, mat, x = 0, y0 = 0, z = 0) => box(w, h, d, mat, x, y0 + h / 2, z);
export const cyl = (rt, rb, h, mat, x = 0, y = 0, z = 0, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
/** Horizontal cylinder along x. */
export const cylX = (r, len, mat, x = 0, y = 0, z = 0, seg = 24) => { const m = cyl(r, r, len, mat, x, y, z, seg); m.rotation.z = Math.PI / 2; return m; };
/** Horizontal cylinder along z. */
export const cylZ = (r, len, mat, x = 0, y = 0, z = 0, seg = 24) => { const m = cyl(r, r, len, mat, x, y, z, seg); m.rotation.x = Math.PI / 2; return m; };
export const sphere = (r, mat, x = 0, y = 0, z = 0, seg = 24) => mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), mat, x, y, z);

/** Geometry of a thin bar from point a to point b (for merging). */
export function barGeo(a, b, r, seg = 6) {
  const dir = V().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
  geo.applyMatrix4(new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), q, V(1, 1, 1)));
  return geo;
}
export const bar = (a, b, r, mat, seg = 6) => new THREE.Mesh(barGeo(a, b, r, seg), mat);

/** Box geometry moved into place (for merging). */
export function boxGeo(w, h, d, x = 0, y = 0, z = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return geo;
}
export function cylGeo(r, h, x = 0, y = 0, z = 0, seg = 16, axis = 'y') {
  const geo = new THREE.CylinderGeometry(r, r, h, seg);
  if (axis === 'x') geo.rotateZ(Math.PI / 2);
  if (axis === 'z') geo.rotateX(Math.PI / 2);
  geo.translate(x, y, z);
  return geo;
}

/** Many geometries -> one mesh (one draw call). */
export const merged = (geos, mat) => new THREE.Mesh(mergeGeometries(geos, false), mat);

/** Insulator: a post with stacked sheds. */
export function insulator(geos, x, y0, z, h, r = 0.22) {
  geos.push(cylGeo(r * 0.45, h, x, y0 + h / 2, z, 10));
  for (let y = y0 + 0.15; y < y0 + h - 0.1; y += 0.24) geos.push(cylGeo(r, 0.05, x, y, z, 12));
}

/** A round profile turned around the y axis: pts = [[radius, y], ...]. */
export const lathe = (pts, mat, seg = 32) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);

/** Rising puffs (steam, exhaust or heat haze). Returns an animate(t) function. */
export function puffs(g, x, y, z, { n = 7, spread = 2, rise = 12, size = 1.4, grow = 4, color = 0xe6ecf2, opacity = 0.28, speed = 0.09 } = {}) {
  const list = [];
  const geo = new THREE.SphereGeometry(1, 12, 8);
  for (let i = 0; i < n; i++) {
    const mat = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 });
    mat.userData.skipHL = true;
    const m = new THREE.Mesh(geo, mat);
    m.userData.noPick = true;
    m.userData.noShadow = true;
    g.add(m);
    list.push({ m, o: i / n, dx: Math.sin(i * 7.3) * spread, dz: Math.cos(i * 3.1) * spread });
  }
  return (t) => {
    for (const p of list) {
      const u = (t * speed + p.o) % 1;
      p.m.position.set(x + p.dx * (0.3 + u), y + u * rise, z + p.dz * (0.3 + u) + u * 2);
      p.m.scale.setScalar(size + u * grow);
      p.m.material.opacity = opacity * Math.sin(Math.PI * Math.min(1, u * 1.4)) * (1 - u);
    }
  };
}

/** Runs several animate functions as one. */
export const chain = (...fns) => (t, dt) => fns.forEach((f) => f && f(t, dt));
