// The shared data layer ("backend") of the platform.
// The 3D plant view and the dashboard view both read from here and never keep their own copy,
// so they always show the same machines, statuses and readings.
// Today the readings are dummy waves (dummy.js). Later this file is where live plant data and model results come in.

import { TYPES, CATEGORIES, MODEL_STATUS } from './catalog.js';
import { ZONES, DEVICES, LINKS } from './layout.js';
import { DummyFeed } from './dummy.js';

export { TYPES, CATEGORIES, MODEL_STATUS, ZONES, LINKS };

// Devices without a position get a free slot in their zone.
function autoPlace(list) {
  const used = {};
  return list.map((d) => {
    if (d.pos) return d;
    const z = ZONES[d.zone];
    if (!z) return { ...d, pos: [0, 0] };
    const k = (used[d.zone] = (used[d.zone] || 0) + 1) - 1;
    const perRow = Math.max(1, Math.floor((z.size[0] - 10) / 12));
    return { ...d, pos: [z.center[0] - z.size[0] / 2 + 8 + (k % perRow) * 12, z.center[1] + z.size[1] / 2 - 8 - Math.floor(k / perRow) * 12] };
  });
}

/** One record per machine: what it is, where it is, its AI model status, alarm and readings. */
export const devices = [];
export const byId = new Map();
{
  const seen = new Set();
  for (const def of autoPlace(DEVICES)) {
    if (seen.has(def.id)) { console.warn(`[plant] duplicate id ${def.id}`); continue; }
    seen.add(def.id);
    const type = TYPES[def.type];
    if (!type) { console.warn(`[plant] ${def.id}: unknown type "${def.type}"`); continue; }
    if (!ZONES[def.zone]) console.warn(`[plant] ${def.id}: unknown zone "${def.zone}"`);
    const d = {
      id: def.id, def, type,
      name: def.name || `${type.name} ${def.id.toUpperCase()}`,
      zone: def.zone,
      category: type.category,
      model: MODEL_STATUS[type.model] ? type.model : 'planned',
      alarm: def.alarm || null,
      feed: new DummyFeed(def.id, type.metrics, def.alarm),
    };
    devices.push(d);
    byId.set(d.id, d);
  }
}

export const isAI = (d) => d.model === 'ready';
export const hasAlarm = (d) => !!d.alarm;
export const isEnergy = (d) => ['power', 'grid', 'storage'].includes(d.category);

/** Latest value of metric i (fixed metrics with zero swing keep their typical value). */
export function latest(d, i) {
  const m = d.type.metrics[i];
  if (!m) return null;
  if (d.type.builder === 'controlRoom' && i === 0) return devices.length;
  if (m[3] === 0) return m[2];
  const h = d.feed.history[i];
  return h.length ? h[h.length - 1] : d.feed.value(i, 0);
}

// ---------------------------------------------------------------- site-wide numbers
const sum = (list, i) => list.reduce((s, d) => s + (latest(d, i) || 0), 0);
const GEN = () => devices.filter((d) => d.category === 'power' && d.type.metrics[0] && /MW/.test(d.type.metrics[0][1]));
export const kpiHistory = { gen: [], load: [] };

export function siteKpis() {
  const gen = sum(GEN(), 0);
  const cr = devices.find((d) => d.type.builder === 'controlRoom');
  const load = cr ? latest(cr, 2) : gen * 0.9;
  return {
    machines: devices.length,
    aiMachines: devices.filter(isAI).length,
    aiTypes: new Set(devices.filter(isAI).map((d) => d.def.type)).size,
    types: new Set(devices.map((d) => d.def.type)).size,
    alarms: devices.filter(hasAlarm).length,
    gen, load,
    availability: 100 * (devices.length - devices.filter(hasAlarm).length * 0.5) / devices.length,
  };
}

/** Power produced by each kind of source, for the energy mix bars. */
export function energyMix() {
  const out = new Map();
  for (const d of GEN()) out.set(d.type.name, (out.get(d.type.name) || 0) + (latest(d, 0) || 0));
  return [...out].sort((a, b) => b[1] - a[1]);
}

// ---------------------------------------------------------------- clock
// Every second all readings move on one step. Both views redraw from the same numbers.
let t0 = performance.now() / 1000;
export const now = () => performance.now() / 1000 - t0;

export function warmAll() {
  const t = now();
  devices.forEach((d) => d.feed.warm(t, 1));
  kpiHistory.gen.length = kpiHistory.load.length = 0;
  // site history = sum of the device histories that warm() just filled
  const cr = devices.find((x) => x.type.builder === 'controlRoom');
  for (let k = 0; k < 60; k++) {
    let g = 0;
    for (const d of GEN()) g += d.feed.history[0][k] ?? 0;
    kpiHistory.gen.push(g);
    kpiHistory.load.push(cr ? cr.feed.history[2][k] ?? 0 : g * 0.9);
  }
}

export function tick() {
  const t = now();
  devices.forEach((d) => d.feed.sample(t));
  const k = siteKpis();
  kpiHistory.gen.push(k.gen); kpiHistory.load.push(k.load);
  if (kpiHistory.gen.length > 60) { kpiHistory.gen.shift(); kpiHistory.load.shift(); }
}
