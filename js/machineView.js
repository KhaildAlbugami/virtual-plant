// Machine view of an axial compressor: the compressor comes apart and the team's blade model runs in the browser.
// Steps (bottom bar): Outside -> Taken apart (upper casing and rotor lift out, the AI blade row glows) -> Airflow
// (one blade passage of that row, unrolled flat and shown 3 times side by side, coloured by the model's prediction, wall to wall).
// The compressor body is an illustration; its blades use the real blade shape. The airflow is the real model output.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadBladeModel, GRID } from './bladeModel.js';

const { NK, NI, NJ, NF, PLANE } = GRID;
const I0 = 10;                       // the first 10 inlet columns are a boundary artefact of the simulations: never shown
const H = 1.6;                       // drawn height of the passage (bottom wall to top wall)
const NC = 3;                        // copies of the passage side by side

/** Machines that open in this view: the axial compressors with the team's model. */
export const hasMachineView = (d) => d.type.builder === 'axialCompressor' && d.model === 'ready';

// colour scales: fixed ranges, so a change of the inputs shows as a change of colour
const SCALES = {
  mach:        { label: 'Mach number', short: 'Mach',        unit: '',    lo: 0,   hi: 1.6, dec: 2, f: 4 },
  velocity:    { label: 'Air speed',   short: 'Speed',       unit: 'm/s', lo: 0,   hi: 520, dec: 0, f: 3 },
  pressure:    { label: 'Pressure',    short: 'Pressure',    unit: 'kPa', lo: 50,  hi: 170, dec: 0, f: 0 },
  temperature: { label: 'Temperature', short: 'Temperature', unit: 'K',   lo: 260, hi: 400, dec: 0, f: 1 },
};
// purple - blue - teal - green - yellow (the colours of the project's demos)
const STOPS = [[0, [52, 18, 90]], [0.25, [59, 82, 139]], [0.5, [33, 145, 140]], [0.72, [94, 201, 98]], [1, [253, 231, 37]]];
const LUT = new Float32Array(256 * 3);
{
  const c = new THREE.Color();
  for (let n = 0; n < 256; n++) {
    const t = n / 255; let k = 0;
    while (k < STOPS.length - 2 && t > STOPS[k + 1][0]) k++;
    const [a, A] = STOPS[k], [b, B] = STOPS[k + 1], u = (t - a) / (b - a);
    c.setRGB(...A.map((x, i) => (x + (B[i] - x) * u) / 255), THREE.SRGBColorSpace);
    LUT.set([c.r, c.g, c.b], n * 3);
  }
}
const GRADIENT = `linear-gradient(90deg, ${STOPS.map(([t, c]) => `rgb(${c.join(',')}) ${t * 100}%`).join(', ')})`;

const $ = (s, root = document) => root.querySelector(s);
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const ease = (t) => t * t * (3 - 2 * t);

// ---------------------------------------------------------------- the panel and bar around the 3D
const HTML = `
  <div class="mv-stage" id="mvStage"></div>
  <div class="mv-panels">
    <aside class="side left mv-side">
      <section class="card">
        <div class="p-head">
          <span class="g-ico" data-status="ready"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 0 3-1 6-4 7zM14 12c4 0 7 1 7 4-3 0-6-1-7-4zM12 14c0 4-1 7-4 7 0-3 1-6 4-7zM10 12c-4 0-7-1-7-4 3 0 6 1 7 4z"/></svg></span>
          <div><div class="p-type" id="mvType"></div><h2 id="mvName"></h2><div class="mv-meta" id="mvMeta"></div></div>
          <button class="icon-btn" id="mvClose" aria-label="Back to the plant" title="Back to the plant (Esc)"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
        </div>
        <div class="badges"><span class="badge ai"><i></i>AI model</span><span class="badge" id="mvBackend"><i></i>Loading</span></div>
        <p class="p-desc">The model predicts the air around one row of blades: pressure, temperature, density, speed and Mach number,
          from the bottom wall to the top wall. It runs here in your browser.</p>
      </section>
      <section class="card">
        <div class="card-head"><h3>Operating conditions</h3><span class="sub">move to run the model</span></div>
        <div class="mv-slider">
          <label for="mvAngle"><span>Inlet flow angle</span><b id="mvAngleV">–</b></label>
          <input type="range" id="mvAngle" step="0.25">
          <div class="ticks" id="mvAngleT"></div>
        </div>
        <div class="mv-slider">
          <label for="mvP"><span>Exit pressure</span><b id="mvPV">–</b></label>
          <input type="range" id="mvP" step="0.5">
          <div class="ticks" id="mvPT"></div>
        </div>
        <p class="note">Dots mark the conditions this blade was simulated at.</p>
        <button class="btn primary wide" id="mvRun">Run model</button>
        <label class="mv-check"><input type="checkbox" id="mvAuto" checked><span>Run as I move the sliders</span></label>
        <p class="mv-status" id="mvStatus" role="status"></p>
      </section>
      <section class="card">
        <div class="card-head"><h3>Blade design</h3><span class="sub" id="mvBlade"></span></div>
        <div class="kv" id="mvShape"></div>
      </section>
    </aside>
    <aside class="side right mv-side">
      <section class="card">
        <div class="card-head"><h3>Prediction</h3><span class="sub" id="mvWhen"></span></div>
        <div class="metrics" id="mvPerf"></div>
        <div class="mv-warn" id="mvWarn"></div>
      </section>
      <section class="card">
        <div class="card-head"><h3>How reliable</h3><span class="sub">model card</span></div>
        <ul class="facts" id="mvFacts"></ul>
      </section>
    </aside>
  </div>
  <div class="mv-key" id="mvKey">
    <nav class="seg small" id="mvFields" aria-label="Colour by"></nav>
    <div class="bar"><span class="lo" id="mvLo"></span><i id="mvGrad"></i><span class="hi" id="mvHi"></span></div>
    <p class="cap">One passage between two blades of the AI row, unrolled flat and shown 3 times side by side. Point at it to read values.</p>
  </div>
  <div class="mv-tip" id="mvTip" hidden></div>
  <div class="bottombar mv-bar">
    <button class="round" id="mvBack" title="Back to the plant (Esc)"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
    <nav class="layerbar" id="mvSteps" aria-label="View">
      <button data-step="outside" aria-pressed="true">Outside</button>
      <button data-step="apart" aria-pressed="false">Taken apart</button>
      <button data-step="flow" aria-pressed="false"><i class="ld ai"></i>Airflow</button>
    </nav>
    <button class="btn secondary" id="mvMid" aria-pressed="false" hidden>Middle height</button>
  </div>
  <div class="mv-loading" id="mvLoading"><div><b>Opening the compressor model</b><span id="mvLoadText">Loading…</span></div></div>`;

export function createMachineView({ onClose }) {
  let root = null, built = false, isOpen = false;
  let renderer, labels, scene, camera, controls, raf = 0, clock;
  let model = null, blade = null, device = null;
  let comp = null, casc = null;                  // compressor (illustration) and the airflow passage (model output)
  let step = 'outside', field = 'mach', mid = false;
  let explode = 0, ghost = 1, flowA = 0;         // animated: 0..1
  let camAnim = null, last = null;               // last prediction
  let running = false, pending = false;
  const insets = { l: 0, r: 0 };

  // ---------------------------------------------------------------- set up (once)
  function build() {
    root = document.createElement('div');
    root.className = 'mv'; root.id = 'mv'; root.hidden = true;
    root.innerHTML = HTML;
    document.body.appendChild(root);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    $('#mvStage', root).appendChild(renderer.domElement);
    labels = new CSS2DRenderer();
    labels.domElement.className = 'mv-labels';
    $('#mvStage', root).appendChild(labels.domElement);

    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x404850, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-6, 12, 9); scene.add(sun);
    camera = new THREE.PerspectiveCamera(36, 1, 0.05, 300);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.minDistance = 2.5; controls.maxDistance = 60; controls.maxPolarAngle = Math.PI * 0.49;
    controls.addEventListener('start', () => (camAnim = null));

    // floor
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -3.05; floor.name = 'floor'; scene.add(floor);
    const grid = new THREE.GridHelper(60, 60, 0x2a2f36, 0x22262c); grid.position.y = -3.04; grid.name = 'grid'; scene.add(grid);
    grid.material.transparent = true; grid.material.opacity = 0.6;

    // controls
    $('#mvClose', root).onclick = $('#mvBack', root).onclick = () => close();
    root.querySelectorAll('#mvSteps button').forEach((b) => (b.onclick = () => setStep(b.dataset.step)));
    $('#mvFields', root).innerHTML = Object.entries(SCALES).map(([k, s]) => `<button data-field="${k}" aria-pressed="${k === field}">${s.short}</button>`).join('');
    root.querySelectorAll('#mvFields button').forEach((b) => (b.onclick = () => setField(b.dataset.field)));
    $('#mvMid', root).onclick = () => { mid = !mid; $('#mvMid', root).setAttribute('aria-pressed', mid); applyMid(); };
    const ang = $('#mvAngle', root), pr = $('#mvP', root);
    const onMove = (live) => () => { showInputs(); if ($('#mvAuto', root).checked && (live ? model?.backend === 'gpu' : true)) request(); else markStale(); };
    ang.addEventListener('input', onMove(true)); pr.addEventListener('input', onMove(true));
    ang.addEventListener('change', onMove(false)); pr.addEventListener('change', onMove(false));
    $('#mvRun', root).onclick = () => request();
    renderer.domElement.addEventListener('pointermove', hoverTip);
    renderer.domElement.addEventListener('pointerleave', () => ($('#mvTip', root).hidden = true));
    addEventListener('resize', () => isOpen && resize());
    clock = new THREE.Clock();
    built = true;
  }

  // ---------------------------------------------------------------- open / close
  async function open(d) {
    if (!built) build();
    device = d; isOpen = true; root.hidden = false;
    document.body.classList.add('machine-open');
    $('#mvType', root).textContent = d.type.name;
    $('#mvName', root).textContent = d.name;
    $('#mvMeta', root).textContent = `${d.id} · ${d.group.name}`;
    setTheme(); resize();
    step = 'outside'; explode = 0; ghost = 1; flowA = 0; setStep('outside', { instant: true });
    loop();
    if (!model) {
      $('#mvLoading', root).classList.remove('done');
      try {
        model = await loadBladeModel((t) => ($('#mvLoadText', root).textContent = t));
      } catch (e) {
        $('#mvLoadText', root).textContent = `Could not load the model: ${e.message}`;
        return;
      }
    }
    if (!isOpen || device !== d) return;
    $('#mvLoading', root).classList.add('done');
    const gpu = model.backend === 'gpu';
    $('#mvBackend', root).innerHTML = `<i></i>${gpu ? 'Runs on your graphics card' : 'Runs on the processor'}`;
    $('#mvBackend', root).dataset.ok = gpu;
    setBlade(model.bladeFor(d.id));
  }

  function close() {
    if (!isOpen) return;
    isOpen = false; root.hidden = true;
    document.body.classList.remove('machine-open');
    cancelAnimationFrame(raf);
    onClose && onClose();
  }

  // ---------------------------------------------------------------- blade, inputs, running the model
  function setBlade(b) {
    blade = b;
    const ang = $('#mvAngle', root), pr = $('#mvP', root);
    const A = b.perf.angles, P = b.perf.pressures;
    ang.min = A[0]; ang.max = A[A.length - 1]; ang.value = b.start.angle;
    pr.min = P[0] / 1000; pr.max = P[P.length - 1] / 1000; pr.value = (b.start.pressure / 1000).toFixed(1);
    const tick = (el, vals, lo, hi) => (el.innerHTML = vals.map((v) => `<i style="left:${(100 * (v - lo)) / (hi - lo)}%"></i>`).join(''));
    tick($('#mvAngleT', root), b.simAngles, A[0], A[A.length - 1]);
    tick($('#mvPT', root), [b.simPressure / 1000], P[0] / 1000, P[P.length - 1] / 1000);
    const s = b.shape;
    $('#mvBlade', root).textContent = `Test blade ${b.blade} · not used in training`;
    $('#mvShape', root).innerHTML = [
      ['Stagger (tilt)', `${s.stagger_deg.toFixed(1)}°`], ['Max thickness', `${(100 * s.max_thickness).toFixed(1)}% of chord`],
      ['Max camber (bend)', `${(100 * s.max_camber).toFixed(1)}% of chord`], ['Solidity', s.solidity.toFixed(2)],
      ['Pitch (gap)', s.pitch.toFixed(2)], ['Blade inlet angle', `${b.bladeInletAngle.toFixed(1)}°`],
    ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    const m = model.meta;
    $('#mvFacts', root).innerHTML = [
      `Typical error on blades it never saw: <b>${m.testError}%</b> (Mach number, whole blade, 282 test simulations).`,
      'Weak spots: a shock far behind the blade (rare), and a shock that can sit in one of two places near the back edge.',
      `Trained on ${m.nTrainRuns.toLocaleString('en')} simulations of other blades. Every blade in this plant is a test blade the model never saw.`,
      'The performance numbers come from the team\'s second model (one number each, not a map).',
      'The data is one passage of a straight row of blades. The compressor around it is an illustration; its blades use the real shape.',
    ].map((t) => `<li>${t}</li>`).join('');
    buildScene(b);
    showInputs();
    request();
  }

  function inputsNow() { return { angle: +$('#mvAngle', root).value, pressure: +$('#mvP', root).value * 1000 }; }
  function showInputs() {
    const { angle, pressure } = inputsNow();
    $('#mvAngleV', root).textContent = `${angle.toFixed(2)}°`;
    $('#mvPV', root).textContent = `${(pressure / 1000).toFixed(1)} kPa`;
  }
  function markStale() { $('#mvStatus', root).textContent = 'Inputs changed. Press Run model.'; $('#mvStatus', root).dataset.stale = 'true'; }

  async function request() {
    if (!model || !blade) return;
    if (running) { pending = true; return; }
    running = true;
    $('#mvRun', root).disabled = true;
    $('#mvStatus', root).dataset.stale = 'false';
    $('#mvStatus', root).textContent = model.backend === 'gpu' ? 'Running…' : 'Running on the processor (about 2 s)…';
    try {
      const b = blade, { angle, pressure } = inputsNow();
      const r = await model.run(b, angle, pressure);
      if (b !== blade) return;
      const perf = model.performance(b, angle, pressure);
      last = { ...r, perf, angle, pressure, warn: model.warnings(b, r.x, perf) };
      colorize(); showResult();
      const t = r.ms < 1000 ? `${Math.round(r.ms)} ms` : `${(r.ms / 1000).toFixed(1)} s`;
      $('#mvStatus', root).textContent = model.backend === 'gpu'
        ? `Ran in ${t} on your graphics card, all 32 heights.`
        : `Ran in ${t} on the processor: ${r.heights} heights, the ones in between filled in.`;
    } catch (e) {
      console.error(e);
      $('#mvStatus', root).textContent = `The model did not run: ${e.message}`;
    } finally {
      running = false;
      $('#mvRun', root).disabled = false;
      if (pending) { pending = false; request(); }
    }
  }

  function showResult() {
    const { perf, volume, warn } = last;
    // numbers from the map (middle height): highest Mach in the passage, and the pressure rise across the row
    const k = 16, mOff = (k * NF + 4) * PLANE, pOff = (k * NF) * PLANE;
    let mx = 0, pin = 0, pout = 0;
    for (let i = I0; i < NI; i++) for (let j = 0; j < NJ; j++) mx = Math.max(mx, volume[mOff + i * NJ + j]);
    for (let j = 0; j < NJ; j++) { pin += volume[pOff + 14 * NJ + j]; pout += volume[pOff + 250 * NJ + j]; }
    const shock = perf.shock_position;
    const tiles = [
      ['Air leaving at', `${perf.outlet_flow_angle_deg.toFixed(1)}`, '°', 'exit flow angle'],
      ['Exit Mach', perf.outlet_mach_number.toFixed(2), '', 'average at the exit'],
      ['Pressure loss', (100 * perf.pressure_loss).toFixed(1), '%', 'of the total pressure'],
      ['Shock', shock > 1.02 ? 'behind' : `${Math.round(100 * Math.max(0, shock))}`, shock > 1.02 ? '' : '%', shock > 1.02 ? 'the back edge' : 'along the blade'],
      ['Highest Mach', mx.toFixed(2), '', 'map, middle height'],
      ['Pressure rise', (pout / pin).toFixed(2), '×', 'map, in to out'],
    ];
    $('#mvPerf', root).innerHTML = tiles.map(([l, v, u, s]) => `
      <div class="metric"><div class="m-label">${l}</div><div class="m-value"><b>${v}</b><span class="u">${u}</span></div><div class="m-src">${s}</div></div>`).join('');
    $('#mvWhen', root).textContent = `at ${last.angle.toFixed(2)}°, ${(last.pressure / 1000).toFixed(1)} kPa`;
    $('#mvWarn', root).innerHTML = warn.length
      ? warn.map((w) => `<p><svg viewBox="0 0 24 24"><path d="M12 3 2 21h20L12 3zM12 10v5M12 18h.01"/></svg>${w}</p>`).join('')
      : '<p class="ok"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-10"/></svg>Inside what the model was trained and checked on.</p>';
    if (casc) casc.setArrows(last.angle, perf.outlet_flow_angle_deg);
  }

  // ---------------------------------------------------------------- 3D: compressor + passage
  function buildScene(b) {
    for (const o of [comp, casc]) if (o) { scene.remove(o.group); o.dispose(); }
    const loop = bladeLoop(b);
    comp = buildCompressor(loop, b);
    casc = buildCascade(b, loop);
    scene.add(comp.group, casc.group);
    applyMid(); setField(field);
  }

  function setStep(s, { instant = false } = {}) {
    step = s;
    root.querySelectorAll('#mvSteps button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.step === s));
    $('#mvMid', root).hidden = s !== 'flow';
    $('#mvKey', root).classList.toggle('show', s === 'flow');
    const views = {
      outside: { p: [-10.5, 7.2, 19.5], t: [5.6, -0.6, 0] },
      apart:   { p: [-9.5, 11, 18.5], t: [4.6, 1.2, 0] },
      flow:    { p: [-1.6, 6.4, 11.4], t: [1.9, 0.6, 5.6] },
    };
    const v = views[s];
    // the presets are set for a 1440 px screen (about 700 px between the panels); step back when the space is narrower
    const free = innerWidth > 860 ? Math.max(300, innerWidth - insets.l - insets.r) : innerWidth;
    const rel = Math.max(1, innerWidth / free / 2.05);
    v.p = v.p.map((x, n) => v.t[n] + (x - v.t[n]) * rel);
    if (s === 'flow' && casc) {
      // frame the whole passage block: look down at it from the front left
      const box = new THREE.Box3();
      casc.group.updateMatrixWorld(true);
      casc.colored.forEach((m) => { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)); });
      const c = box.getCenter(new THREE.Vector3()), rad = box.getSize(new THREE.Vector3()).length() / 2;
      const dist = (rad / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * (innerWidth > 860 ? Math.max(1.5, 0.85 * innerWidth / Math.max(300, innerWidth - insets.l - insets.r)) : 2.1);
      const dir = new THREE.Vector3(-0.32, 0.78, 0.54).normalize();
      v.t = c.toArray(); v.p = c.clone().addScaledVector(dir, dist).toArray();
    }
    if (instant) { camera.position.set(...v.p); controls.target.set(...v.t); camAnim = null; }
    else camAnim = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...v.p), t1: new THREE.Vector3(...v.t) };
  }

  function setField(f) {
    field = f;
    root.querySelectorAll('#mvFields button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.field === f));
    const s = SCALES[f];
    $('#mvGrad', root).style.background = GRADIENT;
    $('#mvLo', root).textContent = `${s.lo}`;
    $('#mvHi', root).textContent = `${s.hi}${s.unit ? ' ' + s.unit : ''}`;
    colorize();
  }

  function applyMid() { if (casc) casc.setMid(mid); }

  function colorize() {
    if (!casc || !last) return;
    const s = SCALES[field], off = s.f * PLANE, vol = last.volume, k = 255 / (s.hi - s.lo);
    for (const m of casc.colored) {
      const src = m.geometry.userData.src, col = m.geometry.attributes.color.array;
      for (let v = 0; v < src.length; v++) {
        const n = Math.max(0, Math.min(255, ((vol[src[v] + off] - s.lo) * k) | 0)) * 3;
        col[v * 3] = LUT[n]; col[v * 3 + 1] = LUT[n + 1]; col[v * 3 + 2] = LUT[n + 2];
      }
      m.geometry.attributes.color.needsUpdate = true;
    }
  }

  // value under the pointer (airflow step)
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hoverTip(e) {
    const tip = $('#mvTip', root);
    if (step !== 'flow' || !casc || !last || flowA < 0.9) { tip.hidden = true; return; }
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(casc.colored.filter((m) => m.visible), false)[0];
    if (!hit) { tip.hidden = true; return; }
    const src = hit.object.geometry.userData.src, pos = hit.object.geometry.attributes.position;
    const local = hit.object.worldToLocal(hit.point.clone());
    let best = hit.face.a, bd = Infinity;
    for (const v of [hit.face.a, hit.face.b, hit.face.c]) {
      const d = local.distanceToSquared(new THREE.Vector3().fromBufferAttribute(pos, v));
      if (d < bd) { bd = d; best = v; }
    }
    const base = src[best], kk = Math.floor(base / (NF * PLANE));
    const val = (f) => last.volume[base + SCALES[f].f * PLANE];
    const fmt = (f) => `${val(f).toFixed(SCALES[f].dec)}${SCALES[f].unit ? ' ' + SCALES[f].unit : ''}`;
    tip.innerHTML = `<b>${SCALES[field].label} ${fmt(field)}</b><span>Mach ${fmt('mach')} · ${fmt('velocity')} · ${fmt('pressure')} · ${fmt('temperature')}</span><span>Height ${Math.round((100 * kk) / (NK - 1))}% (0 = bottom wall)</span>`;
    tip.hidden = false;
    tip.style.left = `${e.clientX + 14}px`; tip.style.top = `${e.clientY + 14}px`;
  }

  // ---------------------------------------------------------------- frame loop
  function loop() {
    cancelAnimationFrame(raf);
    const frame = () => {
      if (!isOpen) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(clock.getDelta(), 0.05);
      const goE = step === 'outside' ? 0 : 1, goG = step === 'flow' ? 0 : 1, goF = step === 'flow' ? 1 : 0;
      explode += (goE - explode) * Math.min(1, dt * 2.6);
      ghost += (goG - ghost) * Math.min(1, dt * 3);
      flowA += (goF - flowA) * Math.min(1, dt * 3);
      if (comp) comp.update(ease(explode), ghost, dt, step);
      if (casc) casc.update(flowA);
      if (camAnim) {
        camAnim.t = Math.min(1, camAnim.t + dt / 1.3);
        const u = ease(camAnim.t);
        camera.position.lerpVectors(camAnim.p0, camAnim.p1, u);
        controls.target.lerpVectors(camAnim.t0, camAnim.t1, u);
        if (camAnim.t >= 1) camAnim = null;
      }
      controls.update();
      renderer.render(scene, camera);
      labels.render(scene, camera);
    };
    frame();
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h); labels.setSize(w, h);
    camera.aspect = w / h;
    // keep the machine in the open space: between the side panels, or above the bottom sheet on a phone
    const shift = (insets.l - insets.r) / 2, up = w <= 860 ? Math.round(h * 0.2) : 0;
    if (shift || up) camera.setViewOffset(w, h, -shift, up, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  function setTheme() {
    if (!built) return;
    const light = document.documentElement.dataset.theme === 'light';
    scene.background = new THREE.Color(light ? 0xe9ecef : 0x101317);
    scene.fog = new THREE.Fog(scene.background, 40, 90);
    scene.getObjectByName('floor').material.color.set(light ? 0xd9dde1 : 0x1a1d22);
    const g = scene.getObjectByName('grid');
    g.material.color?.set?.(light ? 0xc3c8ce : 0x262a30);
    renderer.toneMappingExposure = light ? 0.95 : 1.0;
  }

  function setInsets(l, r) { insets.l = l; insets.r = r; if (isOpen) resize(); }

  return { open, close, setTheme, setInsets, isOpen: () => isOpen, debug: () => ({ camera, controls, scene, casc, comp, last }) };
}

// ---------------------------------------------------------------- blade shape from the data
// The blade sits between grid lines 31 and 32 of the passage grid, over the columns marked as wall.
export function bladeLoop(b) {
  const C = b.coordsArr, W = b.wallArr;
  const cols = [];
  for (let i = 0; i < NI; i++) if (W[i * NJ + 31]) cols.push(i);
  const pts = [...cols.map((i) => [i, 31]), ...cols.slice().reverse().map((i) => [i, 32])];
  const zy = pts.map(([i, j]) => [C[PLANE + i * NJ + j], C[i * NJ + j]]);
  // leading edge (front) and trailing edge (back) = the two ends along the flow
  let le = 0, te = 0;
  zy.forEach((p, n) => { if (p[0] < zy[le][0]) le = n; if (p[0] > zy[te][0]) te = n; });
  const chord = Math.hypot(zy[te][0] - zy[le][0], zy[te][1] - zy[le][1]);
  const turn = Math.sign(zy[te][1] - zy[le][1]) || 1;            // which way the blade leans across the passage
  return { pts, zy, le: zy[le], te: zy[te], chord, turn };
}

// ---------------------------------------------------------------- the compressor (illustration)
export function buildCompressor(loop, b) {
  const group = new THREE.Group();
  const mats = [];
  const mk = (color, metalness, roughness, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, transparent: true, ...extra });
    m.userData.base = m.opacity; mats.push(m); return m;
  };
  const casingM = mk(0xb9c1ca, 0.55, 0.42, { side: THREE.DoubleSide });
  const casingIn = mk(0x6c7680, 0.5, 0.5, { side: THREE.DoubleSide });
  const flangeM = mk(0x5c6670, 0.6, 0.45);
  const steel = mk(0xc9d1d9, 0.85, 0.28, { side: THREE.DoubleSide });
  const drumM = mk(0x8e98a3, 0.8, 0.35);
  const darkM = mk(0x3d454f, 0.4, 0.55);
  const blueM = mk(0x2f6fd6, 0.3, 0.45);
  const baseM = mk(0x4a525c, 0.4, 0.6);
  const aiM = new THREE.MeshStandardMaterial({ color: 0x4fd18b, metalness: 0.55, roughness: 0.3, emissive: 0x1d8a4c, emissiveIntensity: 0.45, side: THREE.DoubleSide });
  const geos = [];
  const keep = (g) => (geos.push(g), g);

  const L = 7.8, rt = (x) => 2.0 - 0.055 * x, rh = (x) => 1.0 + 0.04 * x;
  const lathe = (pts, mat, phiStart = 0, phiLength = Math.PI * 2, seg = 64) => {
    const g = keep(new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg, phiStart, phiLength));
    g.rotateZ(-Math.PI / 2);                  // lathe axis (y) -> compressor axis (x)
    return new THREE.Mesh(g, mat);
  };

  // --- casing halves (upper lifts off), with the stator vanes fixed inside them
  const halfProf = [];
  for (let x = -0.2; x <= L + 0.2001; x += 0.2) halfProf.push([rt(Math.max(0, Math.min(L, x))), x]);
  const outer = halfProf.slice().reverse().map(([r, x]) => [r + 0.16, x]);
  const prof = [...halfProf, [halfProf[halfProf.length - 1][0] + 0.42, L + 0.2], [outer[0][0] + 0.26, L + 0.2], ...outer, [outer[outer.length - 1][0] + 0.26, -0.2], [halfProf[0][0] + 0.42, -0.2]];
  // ring flanges at both ends are part of the profile: close the loop back to the start
  prof.push(halfProf[0]);
  const upper = new THREE.Group(), lower = new THREE.Group(), rotor = new THREE.Group();
  upper.add(lathe(prof, casingM, Math.PI, Math.PI));
  lower.add(lathe(prof, casingM, 0, Math.PI));
  // split-line flanges (follow the taper)
  for (const [grp, sgn] of [[upper, 1], [lower, -1]]) {
    for (const side of [1, -1]) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.2, side * rt(0)); sh.lineTo(L + 0.2, side * rt(L));
      sh.lineTo(L + 0.2, side * (rt(L) + 0.5)); sh.lineTo(-0.2, side * (rt(0) + 0.5)); sh.closePath();
      const g = keep(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }));
      g.rotateX(Math.PI / 2);                     // shape plane -> horizontal; extrusion -> down
      const m = new THREE.Mesh(g, flangeM);
      m.position.y = sgn > 0 ? 0.12 : 0;
      grp.add(m);
      // bolts
      const bolts = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8)), darkM, 12);
      const mtx = new THREE.Matrix4();
      for (let n = 0; n < 12; n++) {
        const x = 0.2 + (n * (L - 0.4)) / 11;
        mtx.makeTranslation(x, sgn > 0 ? 0.12 : -0.06, side * (rt(x) + 0.32));
        bolts.setMatrixAt(n, mtx);
      }
      grp.add(bolts);
    }
  }
  // inner liner (darker, so the inside reads when the top is off)
  const liner = halfProf.map(([r, x]) => [r - 0.005, x]);
  lower.add(lathe(liner, casingIn, 0, Math.PI));
  upper.add(lathe(liner, casingIn, Math.PI, Math.PI));

  // --- blades: the real blade section from the data, extruded along the span
  const sh = new THREE.Shape();
  const prof2 = loop.zy.map(([z, y]) => [(z - loop.le[0]) / loop.chord, (y - loop.le[1]) / loop.chord]);
  const clean = prof2.filter((p, n) => n === 0 || Math.hypot(p[0] - prof2[n - 1][0], p[1] - prof2[n - 1][1]) > 1e-4);
  clean.forEach(([u, v], n) => (n ? sh.lineTo(u, v) : sh.moveTo(u, v)));
  const bladeG = keep(new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false, curveSegments: 1 }));
  const axial = Math.max(...clean.map((p) => p[0]));                 // axial length of the section, in chords
  const spacing = b.pitch / (loop.chord || 1);                        // blade gap / chord in the data
  const rows = [];
  const N_STAGE = 6;
  const mtx = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3();
  for (let s = 0; s < N_STAGE; s++) {
    for (const kind of ['rotor', 'stator']) {
      const c = (0.62 - 0.045 * s) / Math.max(0.6, axial);              // chord so that the row is ~0.6 long axially
      const x0 = 0.25 + s * 1.27 + (kind === 'stator' ? 0.66 : 0);
      const xm = x0 + 0.3, r0 = rh(xm), r1 = rt(xm) - 0.03, rmid = (r0 + r1) / 2;
      const n = Math.max(18, Math.min(64, Math.round((2 * Math.PI * rmid) / (c * spacing * 0.85))));
      const isAI = kind === 'rotor' && s === 0;
      const inst = new THREE.InstancedMesh(bladeG, isAI ? aiM : steel, n);
      for (let q = 0; q < n; q++) {
        const th = (q / n) * Math.PI * 2 + (kind === 'stator' ? 0.07 : 0);
        const rad = new THREE.Vector3(0, Math.cos(th), Math.sin(th)), tan = new THREE.Vector3(0, -Math.sin(th), Math.cos(th));
        if (kind === 'rotor') { X.set(c, 0, 0); Y.copy(tan).multiplyScalar(c); Z.copy(rad).multiplyScalar(-(r1 - r0)); P.set(x0, 0, 0).addScaledVector(rad, r1); }
        else { X.set(c, 0, 0); Y.copy(tan).multiplyScalar(-c); Z.copy(rad).multiplyScalar(r1 - r0); P.set(x0, 0, 0).addScaledVector(rad, r0); }
        mtx.makeBasis(X, Y, Z).setPosition(P);
        inst.setMatrixAt(q, mtx);
      }
      if (kind === 'rotor') rotor.add(inst);
      else {
        // stators belong to the casing: split them between the two halves
        const up = new THREE.InstancedMesh(bladeG, steel, n), dn = new THREE.InstancedMesh(bladeG, steel, n);
        let nu = 0, nd = 0;
        for (let q = 0; q < n; q++) {
          inst.getMatrixAt(q, mtx);
          const th = (q / n) * Math.PI * 2 + 0.07;
          if (Math.cos(th) > 0) up.setMatrixAt(nu++, mtx); else dn.setMatrixAt(nd++, mtx);
        }
        up.count = nu; dn.count = nd;
        upper.add(up); lower.add(dn);
      }
      rows.push({ s, kind, x0, isAI, r1 });
    }
  }
  // rotor drum, nose cone and shaft
  const drum = [[0.02, -1.25], [0.35, -1.1], [0.7, -0.75], [0.95, -0.3], [rh(0), 0]];
  for (let x = 0.2; x <= L; x += 0.2) drum.push([rh(x), x]);
  drum.push([rh(L) * 0.75, L + 0.25], [0.38, L + 0.35], [0.02, L + 0.35]);
  rotor.add(lathe(drum, drumM));
  const shaft = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.3, 0.3, 4.2, 24)), steel);
  shaft.rotation.z = Math.PI / 2; shaft.position.x = L + 2.2; rotor.add(shaft);
  for (let s = 0; s < N_STAGE; s++) {                                 // disc rims between the rows
    const rim = new THREE.Mesh(keep(new THREE.CylinderGeometry(rh(0.95 + s * 1.27) + 0.012, rh(0.95 + s * 1.27) + 0.012, 0.1, 48, 1, true)), darkM);
    rim.rotation.z = Math.PI / 2; rim.position.x = 0.95 + s * 1.27; rotor.add(rim);
  }

  // --- inlet bellmouth, outlet diffuser, bearing, motor, skid
  const bell = new THREE.Group();
  const bp = [];
  for (let a = 0; a <= 1.0001; a += 0.1) bp.push([rt(0) + 0.15 + 0.85 * (1 - Math.cos((a * Math.PI) / 2)), -0.2 - 1.0 * Math.sin((a * Math.PI) / 2)]);
  const bpOut = bp.slice().reverse().map(([r, x]) => [r + 0.12, x + 0.04]);
  bell.add(lathe([...bp, ...bpOut, bp[0]], casingM));
  const screen = new THREE.Mesh(keep(new THREE.TorusGeometry(rt(0) + 1.05, 0.06, 8, 64)), flangeM);
  screen.rotation.y = Math.PI / 2; screen.position.x = -1.2; bell.add(screen);
  const outlet = new THREE.Group();
  const dp = [[rt(L) + 0.02, L + 0.2], [rt(L) + 0.18, L + 1.2], [rt(L) + 0.3, L + 1.4], [rt(L) + 0.6, L + 1.4], [rt(L) + 0.6, L + 1.55], [rt(L) + 0.28, L + 1.55], [rt(L) + 0.16, L + 1.4], [rt(L) + 0.0, L + 0.2]];
  outlet.add(lathe(dp, casingM));
  const motor = new THREE.Group();
  const mBody = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.15, 1.15, 3.0, 40)), blueM);
  mBody.rotation.z = Math.PI / 2; mBody.position.set(L + 4.9, 0, 0); motor.add(mBody);
  for (let n = 0; n < 10; n++) {
    const fin = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.24, 1.24, 0.07, 40)), blueM);
    fin.rotation.z = Math.PI / 2; fin.position.set(L + 3.6 + n * 0.29, 0, 0); motor.add(fin);
  }
  const mBase = new THREE.Mesh(keep(new THREE.BoxGeometry(3.2, 1.75, 2.0)), blueM); mBase.position.set(L + 4.9, -2.0, 0); motor.add(mBase);
  const brg = new THREE.Mesh(keep(new THREE.BoxGeometry(0.8, 2.5, 1.4)), darkM); brg.position.set(L + 1.9, -1.55, 0); motor.add(brg);
  const cpl = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.5, 0.5, 24)), mk(0xf2b53a, 0.3, 0.45)); cpl.rotation.z = Math.PI / 2; cpl.position.set(L + 3.0, 0, 0); motor.add(cpl);
  const fixed = new THREE.Group();
  const skid = new THREE.Mesh(keep(new THREE.BoxGeometry(L + 9.2, 0.3, 4.4)), baseM); skid.position.set(L / 2 + 2.6, -2.9, 0); fixed.add(skid);
  for (const x of [0.6, L - 0.6]) {
    const ped = new THREE.Mesh(keep(new THREE.BoxGeometry(0.7, 1.0, 3.6)), baseM); ped.position.set(x, -2.25, 0); fixed.add(ped);
  }
  group.add(upper, lower, rotor, bell, outlet, motor, fixed);

  // labels
  const tag = (html, cls = '') => { const el = document.createElement('div'); el.className = `mv-tag ${cls}`; el.innerHTML = html; return new CSS2DObject(el); };
  const aiTag = tag('<i></i>This blade row has the AI model', 'ai');
  aiTag.position.set(rows[0].x0 + 0.3, 0, 0);
  rotor.add(aiTag);
  const notes = [tag('Upper casing'), tag('Rotor'), tag('Inlet'), tag('Lower casing')];
  notes[0].position.set(L / 2, rt(L / 2) + 0.4, 0); upper.add(notes[0]);
  notes[1].position.set(L * 0.72, -rh(L) - 0.15, 0); rotor.add(notes[1]);
  notes[2].position.set(-1.25, rt(0) + 1.1, 0); bell.add(notes[2]);
  notes[3].position.set(L / 2, -rt(L / 2) - 0.25, rt(L / 2) + 0.6); lower.add(notes[3]);

  let spin = 0;
  return {
    group, rows,
    update(e, g, dt, step) {
      upper.position.y = 3.9 * e;
      rotor.position.y = 1.55 * e;
      bell.position.x = -1.7 * e;
      outlet.position.x = 1.1 * e;
      spin += dt * (step === 'outside' ? 0.9 : 0.25);
      rotor.rotation.x = spin;
      aiTag.position.y = rt(0.5) + 0.15;
      aiTag.element.style.opacity = e > 0.6 && g > 0.5 ? 1 : 0;
      notes.forEach((n) => (n.element.style.opacity = e > 0.6 && g > 0.5 ? 1 : 0));
      // the airflow step makes the body see-through; the AI blade row stays solid
      for (const m of mats) { m.opacity = 0.07 + 0.93 * g; m.depthWrite = g > 0.6; }
    },
    dispose() { geos.forEach((x) => x.dispose()); mats.forEach((m) => m.dispose()); aiM.dispose(); },
  };
}

// ---------------------------------------------------------------- the airflow passage (model output)
// Grid coordinates from the data: z = along the flow (drawn as x), y = across the passage (drawn as z), height drawn as y.
function buildCascade(b, loop) {
  const group = new THREE.Group();
  group.position.set(1.2, -0.4, 6.4);
  const C = b.coordsArr, W = b.wallArr;
  const Yc = (i, j) => C[i * NJ + j], Zc = (i, j) => C[PLANE + i * NJ + j];
  const period = Yc(I0, NJ - 1) - Yc(I0, 0);
  const zc = (Zc(I0, 32) + Zc(NI - 1, 32)) / 2;
  const yc = (Yc(I0, 0) + Yc(NI - 1, NJ - 1)) / 2 + ((NC - 1) * period) / 2 - period / 2;
  const hk = (k) => (H * k) / (NK - 1);
  const vb = (k, i, j) => k * NF * PLANE + i * NJ + j;                  // where a point's values sit in the predicted volume
  const isBladeCell = (i) => W[i * NJ + 31] && W[(i + 1) * NJ + 31];
  const geos = [], colored = [];
  const faceM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const midM = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true });
  const bladeM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true });
  const capM = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide, transparent: true });

  // a grid of nu x nv points -> one mesh; pos(u, v) and src(u, v) give each point's place and where its value comes from
  function surface(nu, nv, pos, src, mat, skip = () => false, wrapU = false) {
    const P = new Float32Array(nu * nv * 3), S = new Int32Array(nu * nv), idx = [];
    for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
      const n = u * nv + v, p = pos(u, v);
      P[n * 3] = p[0]; P[n * 3 + 1] = p[1]; P[n * 3 + 2] = p[2]; S[n] = src(u, v);
    }
    const nU = wrapU ? nu : nu - 1;
    for (let u = 0; u < nU; u++) for (let v = 0; v < nv - 1; v++) {
      if (skip(u, v)) continue;
      const u2 = (u + 1) % nu, a = u * nv + v, bb = u2 * nv + v, c = u2 * nv + v + 1, d = u * nv + v + 1;
      idx.push(a, bb, c, a, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nu * nv * 3).fill(0.5), 3));
    g.setIndex(idx); g.computeVertexNormals(); g.userData.src = S;
    geos.push(g);
    const m = new THREE.Mesh(g, mat); colored.push(m); group.add(m);
    return m;
  }
  const at = (i, j, c, y) => [Zc(i, j) - zc, y, Yc(i, j) + c * period - yc];
  const ni = NI - I0, mids = [];
  for (let c = 0; c < NC; c++) {
    // bottom and top: the air just off the end walls (layers 2 and 29)
    for (const k of [2, NK - 3]) {
      const y = k < 16 ? 0.004 : H - 0.004;
      surface(ni, NJ, (u, j) => at(u + I0, j, c, y), (u, j) => vb(k, u + I0, j), faceM, (u, j) => j === 31 && isBladeCell(u + I0));
    }
    // inlet and outlet faces
    for (const i of [I0, NI - 1]) surface(NJ, NK, (j, k) => at(i, j, c, hk(k)), (j, k) => vb(k, i, j), faceM);
    // middle height (on request)
    mids.push(surface(ni, NJ, (u, j) => at(u + I0, j, c, hk(16)), (u, j) => vb(16, u + I0, j), midM, (u, j) => j === 31 && isBladeCell(u + I0)));
    // blade surface, coloured by the air touching it
    const pts = loop.pts;
    surface(pts.length, NK, (u, k) => at(pts[u][0], pts[u][1], c, hk(k)), (u, k) => vb(k, pts[u][0], pts[u][1]), bladeM, () => false, true);
    // blade caps
    const sh = new THREE.Shape();
    pts.forEach(([i, j], n) => { const p = at(i, j, c, 0); n ? sh.lineTo(p[0], -p[2]) : sh.moveTo(p[0], -p[2]); });
    const capG = new THREE.ShapeGeometry(sh); geos.push(capG);
    for (const y of [0, H]) { const cap = new THREE.Mesh(capG, capM); cap.rotation.x = -Math.PI / 2; cap.position.y = y + (y ? 0.002 : -0.002); group.add(cap); }
  }
  // the two outer side faces
  surface(ni, NK, (u, k) => at(u + I0, 0, 0, hk(k)), (u, k) => vb(k, u + I0, 0), faceM);
  surface(ni, NK, (u, k) => at(u + I0, NJ - 1, NC - 1, hk(k)), (u, k) => vb(k, u + I0, NJ - 1), faceM);

  // arrows: air in (inlet flow angle) and air out (exit flow angle of the scalar model)
  const arrowG = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.55, -0.045); s.lineTo(0.3, -0.045); s.lineTo(0.3, -0.13); s.lineTo(0.55, 0); s.lineTo(0.3, 0.13); s.lineTo(0.3, 0.045); s.lineTo(-0.55, 0.045); s.closePath();
    const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); geos.push(g); return g;
  })();
  const arrowM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false, side: THREE.DoubleSide });
  const zIn = Zc(I0 + 8, 0) - zc - 0.7, zOut = Zc(NI - 1, 0) - zc + 0.75;
  const aIn = new THREE.Mesh(arrowG, arrowM), aOut = new THREE.Mesh(arrowG, arrowM);
  aIn.position.set(zIn, H * 0.5, Yc(I0, 32) + period - yc); aOut.position.set(zOut, H * 0.5, Yc(NI - 1, 32) + period - yc);
  group.add(aIn, aOut);
  const tag = (cls) => { const el = document.createElement('div'); el.className = `mv-tag ${cls}`; const o = new CSS2DObject(el); group.add(o); return o; };
  const tIn = tag('flow'), tOut = tag('flow');

  // leader line from the AI blade row to the passage
  const lineG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)]); geos.push(lineG);
  const line = new THREE.Line(lineG, new THREE.LineDashedMaterial({ color: 0x4fd18b, dashSize: 0.18, gapSize: 0.12, transparent: true }));
  group.add(line);

  const fadeable = [faceM, midM, bladeM, capM, arrowM, line.material];
  const base = new Map(fadeable.map((m) => [m, m === faceM ? 0.6 : 1]));
  return {
    group, colored,
    setMid(on) { mids.forEach((m) => (m.visible = on)); base.set(faceM, on ? 0.28 : 0.6); },
    setArrows(inDeg, outDeg) {
      const dir = (deg) => -Math.atan2(loop.turn * Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180));
      aIn.rotation.y = dir(inDeg); aOut.rotation.y = dir(outDeg);
      tIn.element.innerHTML = `Air in · ${inDeg.toFixed(1)}°`; tOut.element.innerHTML = `Air out · ${outDeg.toFixed(1)}°`;
      tIn.position.set(aIn.position.x, H + 0.25, aIn.position.z); tOut.position.set(aOut.position.x, H + 0.25, aOut.position.z);
    },
    update(a) {
      group.visible = a > 0.01;
      for (const m of fadeable) m.opacity = base.get(m) * a;
      for (const o of [tIn, tOut]) o.element.style.opacity = a > 0.8 ? 1 : 0;
      // leader: from the AI row's tip (world, at the front of the rotor) to the bottom front of the passage
      const p0 = new THREE.Vector3(0.55, 1.55 + 0.9, 1.6).sub(group.position), p1 = new THREE.Vector3(Zc(I0, 0) - zc + 1.2, 0, -yc + Yc(I0, 0) - 0.1);
      lineG.setFromPoints([p0, p1]); line.computeLineDistances();
    },
    dispose() { geos.forEach((g) => g.dispose()); fadeable.forEach((m) => m.dispose()); },
  };
}
