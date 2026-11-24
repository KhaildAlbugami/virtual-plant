// The team's compressor-blade model, run in the browser with ONNX Runtime Web.
// Model = the frozen final 3D model of the BladeNet project (slice U-Net + 4 physics rules), packed by tools/pack_compressor.py.
// It predicts 5 flow maps (pressure, temperature, density, speed, Mach) on a 256 x 64 grid around one blade, at every height
// from the bottom wall to the top wall. Inputs and scaling follow bladenet_pinn/predict.py exactly.
// On a graphics card (WebGPU) all 32 heights run at once (~0.2 s); without one it runs 9 heights on the processor and fills in between.

const ORT_VER = '1.22.0';
const ORT_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VER}/dist/`;
const BASE = 'models/compressor/';
const NK = 32, NI = 256, NJ = 64, NF = 5, PLANE = NI * NJ;
const CPU_HEIGHTS = [0, 2, 6, 10, 16, 21, 25, 29, 31];
export const FIELDS = ['pressure', 'temperature', 'density', 'velocity', 'mach'];

function loadScript(src) {
  return new Promise((ok, fail) => {
    if (window.ort) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Could not load ONNX Runtime (needs internet)'));
    document.head.appendChild(s);
  });
}

// half precision -> float32
function halfToFloat(u16) {
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) {
    const h = u16[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 0x1f, f = h & 0x3ff;
    out[i] = e === 0 ? s * f * 5.960464477539063e-8 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * Math.pow(2, e - 15);
  }
  return out;
}

function view(buf, ref) {
  if (ref.dtype === 'float16') return halfToFloat(new Uint16Array(buf, ref.off, ref.len));
  if (ref.dtype === 'float32') return new Float32Array(buf, ref.off, ref.len);
  if (ref.dtype === 'uint8') return new Uint8Array(buf, ref.off, ref.len);
  throw new Error('unknown dtype ' + ref.dtype);
}

let loading = null;
/** Load the model once (later calls get the same promise). onStep(text) reports progress. */
export function loadBladeModel(onStep = () => {}) {
  if (!loading) loading = load(onStep).catch((e) => { loading = null; throw e; });
  return loading;
}

async function load(onStep) {
  onStep('Loading the model…');
  const [meta, bin, onnx] = await Promise.all([
    fetch(BASE + 'blades.json').then((r) => r.json()),
    fetch(BASE + 'blades.bin').then((r) => r.arrayBuffer()),
    fetch(BASE + 'blade_model.onnx').then((r) => { if (!r.ok) throw new Error('model file missing'); return r.arrayBuffer(); }),
    loadScript(ORT_URL + 'ort.webgpu.min.js'),
  ]);
  const ort = window.ort;
  ort.env.wasm.wasmPaths = ORT_URL;
  ort.env.logLevel = 'error';
  let session = null, backend = 'cpu';
  if (navigator.gpu) {
    try {
      onStep('Preparing the graphics card…');
      session = await ort.InferenceSession.create(onnx, { executionProviders: ['webgpu'] });
      backend = 'gpu';
    } catch (e) { console.warn('[blade model] WebGPU not available, using the processor', e); }
  }
  if (!session) session = await ort.InferenceSession.create(onnx, { executionProviders: ['wasm'] });

  const blades = meta.blades.map((b) => ({
    ...b,
    mapsArr: view(bin, b.maps),          // (6, 256, 64), already scaled for the network
    coordsArr: view(bin, b.coords),      // (2, 256, 64): y across the passage, z along the flow
    wallArr: view(bin, b.wall),          // (256, 64): 1 on the blade surface
    perfArr: view(bin, b.perf.values),   // (angles, pressures, 5)
  }));
  const model = new BladeModel(meta, blades, session, backend);
  onStep('Warming up…');
  await model.run(blades[0], blades[0].start.angle, blades[0].start.pressure);   // the first run compiles the graph
  return model;
}

class BladeModel {
  constructor(meta, blades, session, backend) {
    this.meta = meta; this.blades = blades; this.session = session; this.backend = backend;
    this.heights = backend === 'gpu' ? [...Array(NK).keys()] : CPU_HEIGHTS;
    this.busy = null;
  }

  bladeFor(id) {
    return this.blades.find((b) => b.machine === id) || this.blades[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % this.blades.length];
  }

  /** The 10 numbers the model reads, in physical units. */
  inputs(b, angle, pressure) {
    return {
      inlet_angle_deg: angle, outlet_static_pressure_p2: pressure, incidence_deg: angle - b.bladeInletAngle, ...b.shape,
    };
  }

  /** Run the model: returns { volume: Float32Array (32, 5, 256, 64) in physical units (pressure kPa), ms, heights }. */
  async run(b, angle, pressure) {
    const x = this.inputs(b, angle, pressure);
    const st = this.meta.table;
    const cond10 = this.meta.inputs.map((k) => (x[k] - st[k].mean) / st[k].std);
    const hs = this.heights, n = hs.length;
    const maps = new Float32Array(n * b.mapsArr.length);
    const cond = new Float32Array(n * 11);
    for (let q = 0; q < n; q++) {
      maps.set(b.mapsArr, q * b.mapsArr.length);
      cond.set(cond10, q * 11);
      cond[q * 11 + 10] = -1 + (2 * hs[q]) / (NK - 1);
    }
    const ort = window.ort;
    const t0 = performance.now();
    const res = await this.session.run({
      maps: new ort.Tensor('float32', maps, [n, 6, NI, NJ]),
      cond: new ort.Tensor('float32', cond, [n, 11]),
    });
    const raw = await res.fields.getData();
    const ms = performance.now() - t0;
    // scaled -> physical units; speeds and Mach cannot be negative
    const { outMean: mu, outStd: sd } = this.meta;
    for (let q = 0; q < n; q++) for (let f = 0; f < NF; f++) {
      const o = (q * NF + f) * PLANE;
      for (let p = 0; p < PLANE; p++) {
        let v = raw[o + p] * sd[f] + mu[f];
        if (f >= 3 && v < 0) v = 0;
        raw[o + p] = v;
      }
    }
    // fill every height (in between the run heights on the processor)
    let volume = raw;
    if (n < NK) {
      volume = new Float32Array(NK * NF * PLANE);
      for (let k = 0; k < NK; k++) {
        let a = 0; while (a < n - 2 && hs[a + 1] < k) a++;
        const u = Math.min(1, Math.max(0, (k - hs[a]) / (hs[a + 1] - hs[a])));
        const oa = a * NF * PLANE, ob = (a + 1) * NF * PLANE, ok = k * NF * PLANE;
        for (let p = 0; p < NF * PLANE; p++) volume[ok + p] = raw[oa + p] * (1 - u) + raw[ob + p] * u;
      }
    }
    return { volume, ms, heights: n, x };
  }

  /** Performance numbers of the team's scalar model (precomputed on a fine grid, read here by bilinear interpolation). */
  performance(b, angle, pressure) {
    const { angles, pressures } = b.perf;
    const at = (arr, v) => {
      let i = 0;
      while (i < arr.length - 2 && arr[i + 1] < v) i++;
      return [i, Math.max(0, Math.min(1, (v - arr[i]) / (arr[i + 1] - arr[i])))];
    };
    const [ia, ua] = at(angles, angle), [ip, up] = at(pressures, pressure), np = pressures.length;
    const g = (a, p, t) => b.perfArr[(a * np + p) * 5 + t];
    const out = {};
    this.meta.targets.forEach((name, t) => {
      out[name] = (g(ia, ip, t) * (1 - up) + g(ia, ip + 1, t) * up) * (1 - ua) + (g(ia + 1, ip, t) * (1 - up) + g(ia + 1, ip + 1, t) * up) * ua;
    });
    return out;
  }

  /** When to be careful with a prediction (same rules as predict.py). */
  warnings(b, x, perf) {
    const w = [];
    const names = { inlet_angle_deg: 'Inlet flow angle', outlet_static_pressure_p2: 'Exit pressure', incidence_deg: 'Incidence' };
    for (const k of Object.keys(names)) {
      const [lo, hi] = this.meta.ranges[k];
      if (x[k] < lo || x[k] > hi) w.push(`${names[k]} is outside what the model was trained on. Expect larger errors.`);
    }
    if (Math.abs(x.outlet_static_pressure_p2 - b.simPressure) > 1000)
      w.push(`This blade was only simulated at ${(b.simPressure / 1000).toFixed(0)} kPa exit pressure. Other exit pressures were never checked for it.`);
    const a = b.simAngles;
    if (x.inlet_angle_deg < a[0] - 0.5 || x.inlet_angle_deg > a[a.length - 1] + 0.5)
      w.push(`This blade was simulated at inlet angles ${a[0].toFixed(1)}–${a[a.length - 1].toFixed(1)}°. This angle is outside them.`);
    if (perf.shock_position > this.meta.farShockLimit)
      w.push('The shock may sit far behind the blade: a rare pattern where errors are about 3 times higher.');
    else if (perf.shock_position > 0.85 && perf.shock_position < 1.15)
      w.push('The shock sits near the back edge of the blade: in about 9% of such cases the model puts it in the wrong one of its two usual places.');
    return w;
  }
}

export const GRID = { NK, NI, NJ, NF, PLANE };

/** Blade data without the network (2 MB instead of 18 MB): the showroom draws the real blades and reads the
 *  performance numbers (the team's scalar model, precomputed on a fine grid) before any map model runs.
 *  Returns { meta, blades, performance(b, angle, pressure), warnings(b, angle, pressure, perf) }. */
export async function loadBladeData() {
  const [meta, bin] = await Promise.all([
    fetch(BASE + 'blades.json').then((r) => r.json()),
    fetch(BASE + 'blades.bin').then((r) => r.arrayBuffer()),
  ]);
  const blades = meta.blades.map((b) => ({
    ...b, coordsArr: view(bin, b.coords), wallArr: view(bin, b.wall), perfArr: view(bin, b.perf.values),
  }));
  const proto = BladeModel.prototype;
  const self = { meta, blades };
  return {
    meta, blades,
    performance: (b, a, p) => proto.performance.call(self, b, a, p),
    warnings: (b, a, p, perf) => proto.warnings.call(self, b, proto.inputs.call(self, b, a, p), perf),
  };
}
