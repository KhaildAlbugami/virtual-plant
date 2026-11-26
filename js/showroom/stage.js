// The showroom stage: a seamless grey studio (backdrop + floor that melt into each other), soft studio light,
// and a turntable ("plinth") per machine. Real machines cast soft shadows; drawn placeholders do not.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Studio colours (sRGB hex). The floor and the backdrop's horizon are the same colour, so the edge disappears.
export const STUDIO = {
  top: 0xf7f8f9,
  horizon: 0xe4e7ea,
  floor: 0xe4e7ea,
  plinth: 0xdcd9d4,
  plinthEdge: 0xcfccc6,
  tick: 0x8c8a85,
};

// Dark mode: a near-black studio (like a night road), floor and horizon the same colour again.
export const STUDIO_DARK = { top: 0x2b2b2b, horizon: 0x1d1d1d, floor: 0x1d1d1d };

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;           // soft, wide studio shadows
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(STUDIO.horizon, 46, 120);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  // ---- backdrop: a big sphere, lighter above, horizon colour at eye level and below
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(STUDIO.top) }, horizon: { value: new THREE.Color(STUDIO.horizon) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vP;
        void main(){ float h = clamp(normalize(vP).y * 2.2, 0., 1.); gl_FragColor = vec4(mix(horizon, top, smoothstep(0., 1., h)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // ---- floor: an unlit plane in the horizon colour (fog melts it into the backdrop) + a shadow catcher on top
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: STUDIO.floor }));
  floor.rotation.x = -Math.PI / 2;
  floor.material.userData.themeSkip = true;              // the studio sets its own dark colours (setDark)
  scene.add(floor);
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.16 }));
  catcher.rotation.x = -Math.PI / 2; catcher.position.y = 0.002; catcher.receiveShadow = true;
  scene.add(catcher);

  // ---- light: soft sky fill, one key light that casts the shadow, a rim light from behind
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd4d8de, 0.95);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(-9, 18, 11);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  key.shadow.radius = 14; key.shadow.blurSamples = 20; key.shadow.bias = -0.0006;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7);
  rim.position.set(8, 9, -14);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 4000);
  scene.add(key.target);
  let span = 12;
  const target = new THREE.Vector3();
  let shiftX = 0;                                          // move the subject right/left on screen (fraction of width)

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (shiftX) camera.setViewOffset(w, h, -shiftX * w, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  return {
    renderer, scene, camera, key,
    resize,
    setShift(s) { shiftX = s; resize(); },
    /** Where the camera looks: the floor, the shadow catcher and the key light follow it (the studio has no edge). */
    setTarget(v) { target.copy(v); },
    /** Size of the area that gets sharp shadows: about 12 for one machine, about 200 for the whole plant. */
    setShadowSpan(s) {
      if (s === span) return;
      span = s;
      Object.assign(key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: s * 6 });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.radius = s > 40 ? 6 : 14;
      catcher.scale.setScalar(Math.max(1, s / 12) * 1.4);
    },
    setFog(near, far) { scene.fog.near = near; scene.fog.far = far; },
    /** Light grey studio or near-black studio. */
    setDark(dark) {
      const s = dark ? STUDIO_DARK : STUDIO;
      sky.material.uniforms.top.value.setHex(s.top); sky.material.uniforms.horizon.value.setHex(s.horizon);
      floor.material.color.setHex(s.floor); scene.fog.color.setHex(s.horizon);
      hemi.groundColor.setHex(dark ? 0x262626 : 0xd4d8de); hemi.intensity = dark ? 0.75 : 0.95;
      rim.intensity = dark ? 1.3 : 0.7;
      key.intensity = dark ? 1.35 : 1.9;
    },
    render() {
      sky.position.copy(camera.position);
      floor.position.set(camera.position.x, 0, camera.position.z);
      catcher.position.set(target.x, 0.002, target.z);
      const k = span / 12;
      key.position.set(target.x - 9 * k, 18 * k, target.z + 11 * k);
      key.target.position.set(target.x, 0, target.z);
      renderer.render(scene, camera);
    },
  };
}

// ---- soft round contact shadow (a radial gradient texture), sits on the floor under each plinth
let blobTex = null;
function contactBlob(r) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'), grd = g.createRadialGradient(128, 128, 40, 128, 128, 128);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.55, 'rgba(0,0,0,0.18)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    blobTex = new THREE.CanvasTexture(c); blobTex.colorSpace = THREE.SRGBColorSpace;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.7, r * 2.7), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.22 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004;
  return m;
}

/** A turntable: low clay disc with a fine degree scale on its top edge. `spin` turns; put the machine in it. */
export function makePlinth(R = 6.4) {
  const group = new THREE.Group(), spin = new THREE.Group();
  const H = 0.34;
  const clay = new THREE.MeshStandardMaterial({ color: STUDIO.plinth, roughness: 0.9, metalness: 0 });
  const edge = new THREE.MeshStandardMaterial({ color: STUDIO.plinthEdge, roughness: 0.95, metalness: 0 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 160, 1), [edge, clay, clay]);
  disc.position.y = H / 2; disc.receiveShadow = true;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.25, R - 0.15, 0.08, 160, 1), edge);
  foot.position.y = 0.04;
  group.add(contactBlob(R), foot, disc, spin);
  spin.position.y = H;

  // degree scale: 180 ticks, every 15th long (like the arc scales in the references)
  const ink = new THREE.MeshBasicMaterial({ color: STUDIO.tick });
  clay.userData.themeDark = 0x2b2b2b; edge.userData.themeDark = 0x222222; ink.userData.themeDark = 0x9a9a9a; // dark mode: road and its markings
  const n = 180, tick = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 1), ink, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, len = i % 15 === 0 ? 0.34 : 0.13;
    const r = R - 0.12 - len / 2;
    p.set(Math.cos(a) * r, 0.003, Math.sin(a) * r);
    q.setFromAxisAngle(up, -a + Math.PI / 2).multiply(flat);
    s.set(1, len, 1);
    tick.setMatrixAt(i, m.compose(p, q, s));
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(R - 0.62, R - 0.6, 160), ink);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.003;
  spin.add(tick, ring);
  // the turntable can fade away (when its machine goes back into the plant) while the machine stays
  const furniture = [disc, foot, tick, ring, group.children[0]];
  const fmats = [clay, edge, ink, group.children[0].material];
  fmats.forEach((m) => { m.transparent = true; m.userData.base = m.opacity; });
  return {
    group, spin, top: H, radius: R,
    setFade(f) {
      fmats.forEach((m) => { m.opacity = m.userData.base * f; m.depthWrite = f > 0.98; });
      furniture.forEach((o) => (o.visible = f > 0.01));
      disc.receiveShadow = f > 0.98;
    },
  };
}
