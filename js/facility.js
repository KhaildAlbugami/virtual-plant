// The site around the machines: ground, roads, fences, yards, buildings (that open up), trucks, trees,
// and the cable and pipe routes drawn along the roads.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxGeo, cylGeo } from './kit.js';
import { LINK_KINDS } from './sites.js';

// Colours for each theme (the machines keep their own colours).
const PALETTE = {
  dark: {
    ground: 0x15181c, site: 0x1b1f24, road: 0x24292f, mark: 0x59616b, curb: 0x2f353c, pad: 0x22272d, padLine: 0x3a414a,
    wall: 0xc9ced5, roof: 0x9aa2ac, plinth: 0x4a525c, floor: 0x5d656f, fence: 0x6d7680, tree: 0x2f5a46, trunk: 0x4a3f36, bund: 0x6b737c,
  },
  light: {
    ground: 0xdfe3e7, site: 0xeceef1, road: 0xd3d8dd, mark: 0xffffff, curb: 0xc4cad1, pad: 0xe3e6ea, padLine: 0xc6ccd3,
    wall: 0xf7f8fa, roof: 0xe1e5e9, plinth: 0x9ea6af, floor: 0xd2d7dd, fence: 0xa9b1ba, tree: 0x8fbf9a, trunk: 0x9b8a7a, bund: 0xc9ced4,
  },
};
const ACCENT = 0xf26b3a;

const std = (opts = {}) => new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...opts });

/** Collects geometries per material and turns each set into one mesh. */
class Bucket {
  constructor() { this.map = new Map(); }
  put(mat, geo) { (this.map.get(mat) || this.map.set(mat, []).get(mat)).push(geo); }
  flush(parent, { shadow = true, receive = true } = {}) {
    const out = [];
    for (const [mat, geos] of this.map) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = shadow; m.receiveShadow = receive;
      parent.add(m); out.push(m);
      geos.forEach((g) => g.dispose());
    }
    this.map.clear();
    return out;
  }
}

export function buildFacility(scene, SITE, groups) {
  const C = PALETTE.dark;
  const mats = {
    ground: std(), site: std(), road: std({ roughness: 0.85 }), mark: std(), curb: std(), pad: std(), padLine: std(),
    fence: std({ metalness: 0.4, roughness: 0.5 }), tree: std({ roughness: 1 }), trunk: std(), bund: std(),
    accent: std({ color: ACCENT, roughness: 0.5 }), glass: std({ color: 0x1c3448, metalness: 0.4, roughness: 0.15 }),
    door: std({ color: 0xaeb5bd, metalness: 0.3, roughness: 0.5 }), unit: std({ color: 0xb8bfc7, metalness: 0.3, roughness: 0.5 }),
    truckA: std({ color: 0xf26b3a, roughness: 0.5 }), truckB: std({ color: 0x2f6fd6, roughness: 0.5 }), trailer: std({ color: 0xf3f5f7, roughness: 0.6 }),
    tyre: std({ color: 0x22272d }),
  };
  const [W, D] = SITE.bounds;

  // ---------------------------------------------------------------- ground and roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W * 4, D * 5), mats.ground);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 16, 0.1, D + 16), mats.site);
  slab.position.y = 0.0; slab.receiveShadow = true; scene.add(slab);

  const bk = new Bucket();
  const RW = 9;
  const roadSeg = (x, z, w, d) => {
    bk.put(mats.road, boxGeo(w, 0.06, d, x, 0.08, z));
    const along = w > d, len = along ? w : d;
    for (let s = -len / 2 + 2; s < len / 2 - 2; s += 7) bk.put(mats.mark, along ? boxGeo(3.2, 0.02, 0.22, x + s, 0.12, z) : boxGeo(0.22, 0.02, 3.2, x, 0.12, z + s));
    for (const e of [-1, 1]) bk.put(mats.curb, along ? boxGeo(len, 0.14, 0.35, x, 0.07, z + e * (RW / 2 + 0.2)) : boxGeo(0.35, 0.14, len, x + e * (RW / 2 + 0.2), 0.07, z));
  };
  for (const z of SITE.roads.ew) roadSeg(0, z, W, RW);
  for (const x of SITE.roads.ns) roadSeg(x, 0, RW, D + (x === SITE.roads.gate ? 40 : 0));
  // the access road out of the gate
  bk.put(mats.road, boxGeo(W * 2, 0.06, RW, 0, 0.07, D / 2 + 24));

  // ---------------------------------------------------------------- perimeter fence, gate, gatehouse
  const fence = (x0, z0, x1, z1, h = 2.4, mat = mats.fence) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= n; i++) { const u = i / n; bk.put(mat, boxGeo(0.12, h, 0.12, x0 + (x1 - x0) * u, h / 2, z0 + (z1 - z0) * u)); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    for (const y of [0.4, h - 0.1]) bk.put(mat, horiz ? boxGeo(len, 0.08, 0.08, cx, y, cz) : boxGeo(0.08, 0.08, len, cx, y, cz));
  };
  const fx = W / 2 + 4, fz = D / 2 + 4, gx = SITE.roads.gate;
  fence(-fx, -fz, fx, -fz); fence(-fx, -fz, -fx, fz); fence(fx, -fz, fx, fz);
  fence(-fx, fz, gx - 7, fz); fence(gx + 7, fz, fx, fz);
  bk.put(mats.trailer, boxGeo(6, 3.4, 5, gx + 11, 1.7, fz - 2));
  bk.put(mats.accent, boxGeo(6.04, 0.4, 5.04, gx + 11, 3.0, fz - 2));
  bk.put(mats.glass, boxGeo(4, 1.2, 0.05, gx + 11, 2.0, fz + 0.52));
  bk.put(mats.accent, boxGeo(10, 0.18, 0.18, gx - 1, 1.1, fz));
  bk.put(mats.fence, boxGeo(0.5, 1.2, 0.5, gx - 6.5, 0.6, fz));

  // ---------------------------------------------------------------- trees around the outside
  const treeSpots = [];
  for (let x = -W / 2; x <= W / 2; x += 11) { treeSpots.push([x, -fz - 8]); if (Math.abs(x - gx) > 26) treeSpots.push([x, fz + 9]); }
  for (let z = -D / 2; z <= D / 2; z += 11) { treeSpots.push([-fx - 8, z]); treeSpots.push([fx + 8, z]); }
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 0), mats.tree, treeSpots.length);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 2.4, 6), mats.trunk, treeSpots.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3();
  treeSpots.forEach(([x, z], i) => {
    const k = 0.75 + ((i * 37) % 10) / 20;
    mtx.compose(new THREE.Vector3(x, 1.2, z), q, s3.set(1, 1, 1)); trunks.setMatrixAt(i, mtx);
    mtx.compose(new THREE.Vector3(x, 2.4 + 2 * k, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), s3.set(k, k * 1.15, k)); crowns.setMatrixAt(i, mtx);
  });
  q.identity();
  crowns.castShadow = trunks.castShadow = true;
  scene.add(crowns, trunks);

  // ---------------------------------------------------------------- parked trucks
  for (const [x, z, rot] of SITE.trucks || []) {
    const t = new THREE.Group();
    const parts = [
      [mats.trailer, boxGeo(10, 3.2, 2.5, -2.2, 2.2, 0)], [x % 2 ? mats.truckB : mats.truckA, boxGeo(2.4, 2.6, 2.5, 4.4, 1.9, 0)],
      [mats.glass, boxGeo(0.05, 1.0, 2.2, 5.62, 2.6, 0)], [mats.tyre, boxGeo(13, 0.5, 2.3, -0.6, 0.55, 0)],
    ];
    for (const wx of [-6, -4.8, 4.4]) parts.push([mats.tyre, cylGeo(0.55, 2.6, wx, 0.55, 0, 12, 'z')]);
    const b = new Bucket();
    parts.forEach(([m, g]) => b.put(m, g));
    b.flush(t);
    t.position.set(x, 0, z); t.rotation.y = THREE.MathUtils.degToRad(rot);
    scene.add(t);
  }

  // ---------------------------------------------------------------- yards (pads, fences, bund walls)
  const yardGroup = new THREE.Group();
  for (const g of groups) {
    if (g.kind === 'building') continue;
    const [x, z] = g.pos, [w, d] = g.size;
    bk.put(mats.pad, boxGeo(w, 0.14, d, x, 0.1, z));
    for (const [a, b, c, e] of [[w, 0.3, x, z - d / 2], [w, 0.3, x, z + d / 2], [0.3, d, x - w / 2, z], [0.3, d, x + w / 2, z]]) bk.put(mats.padLine, boxGeo(a, 0.16, b, c, 0.12, e));
    if (g.fence) {
      const hw = w / 2 - 0.6, hd = d / 2 - 0.6;
      fence(x - hw, z - hd, x + hw, z - hd, 2.2); fence(x - hw, z - hd, x - hw, z + hd, 2.2); fence(x + hw, z - hd, x + hw, z + hd, 2.2);
      fence(x - hw, z + hd, x - 4, z + hd, 2.2); fence(x + 4, z + hd, x + hw, z + hd, 2.2);
    }
    if (g.bund) {
      const hw = w / 2 - 0.8, hd = d / 2 - 0.8, t = 0.6, h = 1.4;
      bk.put(mats.bund, boxGeo(hw * 2, h, t, x, h / 2, z - hd)); bk.put(mats.bund, boxGeo(hw * 2, h, t, x, h / 2, z + hd));
      bk.put(mats.bund, boxGeo(t, h, hd * 2, x - hw, h / 2, z)); bk.put(mats.bund, boxGeo(t, h, hd * 2, x + hw, h / 2, z));
      bk.put(mats.bund, boxGeo(t * 0.6, h * 0.7, hd * 2, x, h * 0.35, z)); bk.put(mats.bund, boxGeo(hw * 2, h * 0.7, t * 0.6, x, h * 0.35, z));
    }
  }
  bk.flush(yardGroup);
  yardGroup.children.forEach((m) => { if (m.material === mats.road || m.material === mats.pad || m.material === mats.mark) m.castShadow = false; });
  scene.add(yardGroup);

  // ---------------------------------------------------------------- buildings
  const buildings = new Map();
  for (const g of groups) {
    if (g.kind !== 'building') continue;
    const b = buildBuilding(g, mats);
    scene.add(b.root);
    buildings.set(g.id, b);
  }

  // ---------------------------------------------------------------- cable and pipe routes
  const network = buildRoutes(SITE, groups);
  scene.add(network.group);

  function setTheme(name) {
    const c = PALETTE[name] || C;
    mats.ground.color.setHex(c.ground); mats.site.color.setHex(c.site); mats.road.color.setHex(c.road);
    mats.mark.color.setHex(c.mark); mats.curb.color.setHex(c.curb); mats.pad.color.setHex(c.pad); mats.padLine.color.setHex(c.padLine);
    mats.fence.color.setHex(c.fence); mats.tree.color.setHex(c.tree); mats.trunk.color.setHex(c.trunk); mats.bund.color.setHex(c.bund);
    for (const b of buildings.values()) b.setTheme(c);
    network.setTheme(name);
  }
  setTheme('dark');
  return { buildings, network, setTheme };
}

// ---------------------------------------------------------------- one building
// Built from its own materials so it can turn see-through on its own (walls fade, roof lifts away,
// an outline stays) and show the machines inside.
function buildBuilding(g, shared) {
  const [x, z] = g.pos, [w, d] = g.size, h = g.h || 10;
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  const own = {
    wall: std({ roughness: 0.75 }), plinth: std({ roughness: 0.8 }), roof: std({ roughness: 0.9 }), floor: std({ roughness: 0.8 }),
    accent: std({ color: ACCENT, roughness: 0.5 }), groove: std({ roughness: 0.8 }),
    parapet: std({ roughness: 0.75 }), unit: std({ color: 0xb8bfc7, metalness: 0.3, roughness: 0.5 }), fan: std({ color: 0x3d454f, roughness: 0.6 }),
  };
  const fading = [own.wall, own.plinth, own.accent, own.groove];
  fading.forEach((m) => { m.userData.base = { transparent: m.transparent, opacity: m.opacity }; });

  // floor (always there; it is what you click when the building is open)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.4, 0.3, d - 0.4), own.floor);
  floor.position.y = 0.15; floor.receiveShadow = true; root.add(floor);

  const shell = new Bucket(), skin = new Bucket(), top = new Bucket();
  const t = 0.4;
  shell.put(own.wall, boxGeo(w, h, t, 0, h / 2, -d / 2 + t / 2)); shell.put(own.wall, boxGeo(w, h, t, 0, h / 2, d / 2 - t / 2));
  shell.put(own.wall, boxGeo(t, h, d, -w / 2 + t / 2, h / 2, 0)); shell.put(own.wall, boxGeo(t, h, d, w / 2 - t / 2, h / 2, 0));
  shell.put(own.plinth, boxGeo(w + 0.1, 0.9, d + 0.1, 0, 0.45, 0));
  // orange band on the front and the right side, like a company livery
  shell.put(own.accent, boxGeo(w + 0.12, 0.7, 0.12, 0, h - 1.4, d / 2 + 0.02)); shell.put(own.accent, boxGeo(0.12, 0.7, d + 0.12, w / 2 + 0.02, h - 1.4, 0));
  // vertical panel joints
  for (let px = -w / 2 + 3; px < w / 2 - 1; px += 3) { shell.put(own.groove, boxGeo(0.08, h - 2.4, 0.06, px, h / 2 - 0.3, d / 2 + 0.02)); shell.put(own.groove, boxGeo(0.08, h - 2.4, 0.06, px, h / 2 - 0.3, -d / 2 - 0.02)); }
  // doors, windows and the badge (hidden when the building opens)
  const doorW = Math.min(5, w / 6);
  for (const dx of [-w / 4, w / 4]) skin.put(shared.door, boxGeo(doorW, Math.min(5.5, h * 0.55), 0.1, dx, Math.min(5.5, h * 0.55) / 2 + 0.05, d / 2 + 0.06));
  skin.put(shared.glass, boxGeo(w * 0.36, 1.1, 0.08, 0, h * 0.62, d / 2 + 0.05));
  skin.put(shared.glass, boxGeo(0.08, 1.1, d * 0.5, -w / 2 - 0.05, h * 0.62, 0));
  skin.put(shared.accent, boxGeo(1.4, 1.4, 0.1, -w / 2 + 2.2, h - 1.4, d / 2 + 0.1));
  // roof with parapet and a few roof units
  top.put(own.roof, boxGeo(w, 0.35, d, 0, h + 0.17, 0));
  for (const [a, b2, c, e] of [[w, 0.5, 0, -d / 2 + 0.25], [w, 0.5, 0, d / 2 - 0.25]]) top.put(own.parapet, boxGeo(a, 0.7, b2, c, h + 0.6, e));
  for (const s of [-1, 1]) top.put(own.parapet, boxGeo(0.5, 0.7, d, s * (w / 2 - 0.25), h + 0.6, 0));
  for (const [ux, uz] of [[-w / 4, -d / 5], [w / 6, -d / 5], [w / 4 + 2, d / 6]]) { top.put(own.unit, boxGeo(3, 1.4, 2.2, ux, h + 1.05, uz)); top.put(own.fan, cylGeo(0.7, 0.2, ux, h + 1.85, uz, 16)); }

  const shellMeshes = shell.flush(root);
  const skinGroup = new THREE.Group(); skin.flush(skinGroup); root.add(skinGroup);
  const roof = new THREE.Group(); top.flush(roof); root.add(roof);
  shellMeshes.forEach((m) => (m.userData.groupId = g.id));
  roof.children.forEach((m) => (m.userData.groupId = g.id));

  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)), new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0 }));
  edges.position.y = h / 2; edges.visible = false; root.add(edges);
  floor.userData.groupId = g.id;

  const b = {
    g, root, floor, roof, skin: skinGroup, edges, shellMeshes, open: 0, target: 0, h,
    box: new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, h + 2, z + d / 2)),
    pickables() { return this.open > 0.5 ? [floor] : [...shellMeshes, ...roof.children]; },
    setTheme(c) { own.wall.color.setHex(c.wall); own.roof.color.setHex(c.roof); own.plinth.color.setHex(c.plinth); own.floor.color.setHex(c.floor); own.groove.color.setHex(c.roof); own.parapet.color.setHex(c.wall); },
    /** u: 0 = closed, 1 = open. Returns true while it is still moving. */
    apply(u) {
      this.open = u;
      const see = u > 0.001;
      for (const m of fading) {
        const tr = see || m.userData.base.transparent;
        if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
        m.opacity = see ? 1 - 0.86 * u : m.userData.base.opacity;
        m.depthWrite = !see;
      }
      shellMeshes.forEach((m) => (m.castShadow = !see));
      roof.visible = u < 0.98;
      roof.position.y = u * 14;
      roof.children.forEach((m) => { m.material.transparent = see; m.material.opacity = 1 - u; m.material.depthWrite = !see; });
      skinGroup.visible = u < 0.5;
      edges.visible = see;
      edges.material.opacity = 0.85 * u;
    },
  };
  b.apply(0);
  return b;
}

// ---------------------------------------------------------------- routes along the roads
function buildRoutes(SITE, groups) {
  const group = new THREE.Group();
  const byId = new Map(groups.map((g) => [g.id, g]));
  const laneZ = SITE.roads.ew[0];
  const xs = SITE.roads.ns;
  const nearestRoad = (x) => xs.reduce((best, r) => (Math.abs(r - x) < Math.abs(best - x) ? r : best), xs[0]);
  const perKind = new Map();
  const flows = [];
  SITE.links.forEach(([from, to, kind], li) => {
    const A = byId.get(from), B = byId.get(to);
    if (!A || !B) { console.warn(`[plant] link ${from} -> ${to}: unknown group`); return; }
    const o = ((li % 7) - 3) * 0.95, lz = laneZ + ((li % 5) - 2) * 1.0;
    const ra = nearestRoad(A.pos[0]) + o, rb = nearestRoad(B.pos[0]) + o;
    const raw = [[A.pos[0], A.pos[1]], [ra, A.pos[1]], [ra, lz], [rb, lz], [rb, B.pos[1]], [B.pos[0], B.pos[1]]];
    const pts = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 0.05).map(([x, z]) => new THREE.Vector3(x, 0.2, z));
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    const geos = perKind.get(kind) || perKind.set(kind, []).get(kind);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], horiz = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
      const len = a.distanceTo(b) + 0.5;
      geos.push(boxGeo(horiz ? len : 0.5, 0.06, horiz ? 0.5 : len, (a.x + b.x) / 2, 0.19, (a.z + b.z) / 2));
    }
    const len = path.getLength();
    for (let k = 0, n = Math.max(2, Math.round(len / 22)); k < n; k++) flows.push({ path, kind, len, o: k / n });
  });
  const lineMats = {}, pulseMats = {};
  for (const [kind, geos] of perKind) {
    const col = new THREE.Color(LINK_KINDS[kind]?.color || '#ffffff');
    lineMats[kind] = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.6, transparent: true, opacity: 0.9 });
    const m = new THREE.Mesh(mergeGeometries(geos, false), lineMats[kind]);
    m.receiveShadow = true;
    group.add(m);
  }
  // moving dashes, one instanced mesh per kind
  const inst = new Map();
  const dash = new THREE.BoxGeometry(1.8, 0.14, 0.62);
  for (const kind of perKind.keys()) {
    const list = flows.filter((f) => f.kind === kind);
    pulseMats[kind] = new THREE.MeshBasicMaterial({ color: new THREE.Color(LINK_KINDS[kind]?.color || '#ffffff').lerp(new THREE.Color(0xffffff), 0.55) });
    const im = new THREE.InstancedMesh(dash, pulseMats[kind], list.length);
    im.frustumCulled = false;
    group.add(im);
    inst.set(kind, { im, list });
  }
  const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), tg = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const animate = (t) => {
    if (!group.visible) return;
    for (const { im, list } of inst.values()) {
      list.forEach((f, i) => {
        const u = (t * 7 / f.len + f.o) % 1;
        f.path.getPointAt(u, p); f.path.getTangentAt(u, tg);
        qq.setFromAxisAngle(up, Math.atan2(-tg.z, tg.x));
        m4.compose(p.setY(0.24), qq, one); im.setMatrixAt(i, m4);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  };
  function setTheme(name) {
    for (const m of Object.values(lineMats)) m.emissiveIntensity = name === 'light' ? 0.15 : 0.45;
  }
  return { group, animate, setTheme };
}
