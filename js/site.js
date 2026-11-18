// Ground, roads, zone pads and the power network overlay.
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { boxGeo, merged } from './parts.js';

export const SITE = { width: 340, depth: 240 };

// Ground colours for each theme (the machines keep their own colours).
const GROUND = {
  dark:  { ground: 0x111316, site: 0x181b1f, grid: 0x24282e, road: 0x0f1113, mark: 0x4a4f56, pad: 0x1f2328, gridOpacity: 0.45 },
  light: { ground: 0xd9dee4, site: 0xe6eaee, grid: 0xc9d0d8, road: 0xc4cbd3, mark: 0xffffff, pad: 0xf3f5f7, gridOpacity: 0.7 },
};

export function buildSite(scene, zones) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(SITE.width * 2.2, SITE.depth * 2.6), new THREE.MeshStandardMaterial({ roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const site = new THREE.Mesh(new THREE.PlaneGeometry(SITE.width, SITE.depth), new THREE.MeshStandardMaterial({ roughness: 1 }));
  site.rotation.x = -Math.PI / 2;
  site.position.y = 0.01;
  site.receiveShadow = true;
  scene.add(site);

  const grid = new THREE.GridHelper(SITE.width, SITE.width / 5, 0xffffff, 0xffffff);
  grid.scale.z = SITE.depth / SITE.width;
  grid.position.y = 0.02;
  grid.material.transparent = true;
  grid.material.opacity = 0.45;
  scene.add(grid);

  // roads: east-west spine and three north-south links
  const roadMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const markMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const padMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const roads = [[0, -2.5, SITE.width - 10, 9], [-27.5, -50, 8, 95], [37.5, -50, 8, 95], [5, 45, 8, 95]];
  const marks = [];
  for (const [x, z, w, d] of roads) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), roadMat);
    r.position.set(x, 0.04, z);
    r.receiveShadow = true;
    scene.add(r);
    const along = w > d, len = along ? w : d;
    for (let s = -len / 2 + 2; s < len / 2 - 2; s += 6) marks.push(along ? boxGeo(3, 0.02, 0.25, x + s, 0.08, z) : boxGeo(0.25, 0.02, 3, x, 0.08, z + s));
  }
  scene.add(merged(marks, markMat));

  // zone pads + outlines + labels
  for (const [id, z] of Object.entries(zones)) {
    const [cx, cz] = z.center, [w, d] = z.size;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), padMat);
    pad.position.set(cx, 0.05, cz);
    pad.receiveShadow = true;
    scene.add(pad);
    const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => new THREE.Vector3(cx + x, 0.12, cz + y));
    const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: z.color, transparent: true, opacity: 0.55 }));
    scene.add(outline);
    const el = document.createElement('div');
    el.className = 'zlabel';
    el.style.setProperty('--zc', z.color);
    el.textContent = z.name;
    el.dataset.zone = id;
    const lab = new CSS2DObject(el);
    lab.position.set(cx, 0.3, cz + d / 2 + 0.5);
    scene.add(lab);
  }

  function setTheme(name) {
    const c = GROUND[name] || GROUND.dark;
    ground.material.color.setHex(c.ground);
    site.material.color.setHex(c.site);
    grid.material.color.setHex(c.grid);
    grid.material.opacity = c.gridOpacity;
    roadMat.color.setHex(c.road);
    markMat.color.setHex(c.mark);
    padMat.color.setHex(c.pad);
  }
  setTheme('dark');
  return { setTheme };
}

/** Lines between devices with moving pulses. Returns { group, animate }. */
export function buildNetwork(links, anchors) {
  const group = new THREE.Group();
  const mats = {
    power: new THREE.MeshStandardMaterial({ color: 0x2a2410, emissive: 0xf2c94c, emissiveIntensity: 0.55, roughness: 0.6 }),
    pipe:  new THREE.MeshStandardMaterial({ color: 0x0d1d2a, emissive: 0x4c8dff, emissiveIntensity: 0.55, roughness: 0.6 }),
  };
  const pulseMats = {
    power: new THREE.MeshBasicMaterial({ color: 0xffe9a3 }),
    pipe:  new THREE.MeshBasicMaterial({ color: 0x9cc8ff }),
  };
  const pulseGeo = new THREE.SphereGeometry(0.45, 10, 8);
  const flows = [];
  links.forEach(([from, to, kind = 'power'], li) => {
    const a = anchors.get(from), b = anchors.get(to);
    if (!a || !b) { console.warn(`[plant] link ${from} -> ${to}: unknown device`); return; }
    const y = kind === 'pipe' ? 0.45 : 0.3, midZ = (a.z + b.z) / 2 + (kind === 'pipe' ? 1.2 : 0);
    const pts = [new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(a.x, y, midZ), new THREE.Vector3(b.x, y, midZ), new THREE.Vector3(b.x, y, b.z)];
    const path = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) if (pts[i].distanceTo(pts[i + 1]) > 0.01) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
    if (!path.curves.length) return;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 80, kind === 'pipe' ? 0.22 : 0.16, 6, false), mats[kind] || mats.power);
    group.add(tube);
    const len = path.getLength(), n = Math.max(1, Math.round(len / 25));
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(pulseGeo, pulseMats[kind] || pulseMats.power);
      group.add(s);
      flows.push({ path, s, len, o: k / n + li * 0.07 });
    }
  });
  const animate = (t) => {
    for (const f of flows) f.s.position.copy(f.path.getPointAt((t * 9 / f.len + f.o) % 1));
  };
  return { group, animate };
}
