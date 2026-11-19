// The shared data layer ("backend") of the platform.
// The 3D plant view and the dashboard view both read from here and never keep their own copy,
// so they always show the same buildings, machines, states and readings.
// Today the readings are dummy waves (dummy.js). Later this file is where live plant data and model results come in.

import { TYPES, CATEGORIES, MODEL_STATUS, STATES } from './catalog.js';
import { SITES, SITE_ORDER, LINK_KINDS } from './sites.js';
import { DummyFeed } from './dummy.js';

export { TYPES, CATEGORIES, MODEL_STATUS, STATES, SITES, SITE_ORDER, LINK_KINDS };

// ---------------------------------------------------------------- which site
function pickSite() {
  try {
    const q = new URLSearchParams(location.search).get('site');
    if (q && SITES[q]) return q;
    const s = localStorage.getItem('vp.site');
    if (s && SITES[s]) return s;
  } catch (e) {}
  return 'industrial';
}
export const siteId = pickSite();
export const SITE = SITES[siteId];
export function switchSite(id) {
  if (!SITES[id] || id === siteId) return;
  try { localStorage.setItem('vp.site', id); } catch (e) {}
  const u = new URL(location.href);
  u.searchParams.delete('site');
  location.href = u.toString();
}

// ---------------------------------------------------------------- groups and machines
/** Buildings and yards. */
export const groups = SITE.groups.map((g) => ({ ...g, devices: [] }));
export const groupById = new Map(groups.map((g) => [g.id, g]));

/** One record per machine: what it is, where it is, its AI model status, state and readings. */
export const devices = [];
export const byId = new Map();
for (const g of groups) {
  for (const def of SITE.groups.find((x) => x.id === g.id).devices) {
    if (byId.has(def.id)) { console.warn(`[plant] duplicate id ${def.id}`); continue; }
    const type = TYPES[def.type];
    if (!type) { console.warn(`[plant] ${def.id}: unknown type "${def.type}"`); continue; }
    const alarm = def.alarm || null;
    const d = {
      id: def.id, def, type,
      name: def.name || `${type.name} ${def.id}`,
      group: g, groupId: g.id,
      pos: [g.pos[0] + def.at[0], g.pos[1] + def.at[1]],
      category: type.category,
      model: MODEL_STATUS[type.model] ? type.model : 'planned',
      alarm,
      state: def.offline ? 'offline' : alarm ? alarm.level : 'normal',
      stateText: def.offline || (alarm ? alarm.text : STATES.normal),
      feed: new DummyFeed(def.id, type.metrics, def.offline ? null : alarm),
    };
    devices.push(d);
    byId.set(d.id, d);
    g.devices.push(d);
  }
}

export const isAI = (d) => d.model === 'ready';
export const hasAlarm = (d) => d.state === 'alarm' || d.state === 'warning';
export const isEnergy = (d) => ['electrical', 'storage'].includes(d.category);
export const isBuilding = (g) => g.kind === 'building';

/** Latest value of metric i (offline machines read 0 on moving metrics; fixed metrics keep their value). */
export function latest(d, i) {
  const m = d.type.metrics[i];
  if (!m) return null;
  if (d.type.builder === 'controlRoom' && i === 0) return devices.filter((x) => x.state !== 'offline').length;
  if (m[3] === 0) return m[2];
  if (d.state === 'offline') return 0;
  const h = d.feed.history[i];
  return h.length ? h[h.length - 1] : d.feed.value(i, 0);
}

/** Worst state in a list of machines (for building markers). */
const RANK = { normal: 0, offline: 1, warning: 2, alarm: 3 };
export function worstState(list) {
  return list.reduce((w, d) => (RANK[d.state] > RANK[w] ? d.state : w), 'normal');
}

// ---------------------------------------------------------------- site-wide numbers
export const siteFeed = new DummyFeed(`site-${siteId}`, SITE.metrics, null);
export function siteValue(i) {
  const h = siteFeed.history[i];
  return h && h.length ? h[h.length - 1] : SITE.metrics[i][2];
}

export function siteKpis() {
  const count = (s) => devices.filter((d) => d.state === s).length;
  return {
    machines: devices.length,
    buildings: groups.length,
    aiMachines: devices.filter(isAI).length,
    aiTypes: new Set(devices.filter(isAI).map((d) => d.def.type)).size,
    types: new Set(devices.map((d) => d.def.type)).size,
    normal: count('normal'), warning: count('warning'), alarm: count('alarm'), offline: count('offline'),
    availability: (100 * (devices.length - count('offline') - 0.5 * count('alarm'))) / devices.length,
  };
}

/** A site metric over the last 14 hours in 2-hour steps (dummy, repeatable); the last bar is live. */
export function recentBars(i) {
  const [, , base, swing] = SITE.metrics[i];
  const hour = new Date().getHours();
  const out = [];
  for (let k = 7; k >= 0; k--) {
    const h = (hour - 2 * k + 48) % 24;
    const day = 0.84 + 0.16 * Math.sin(((h - 6) / 24) * Math.PI * 2);
    out.push({ h, v: k ? base * day + swing * Math.sin(h * 2.7 + i) : siteValue(i) });
  }
  return out;
}

/** Recent events: alarms and warnings first, then routine events (dummy, repeatable). */
export function events() {
  const out = [];
  const now = Date.now();
  const flagged = devices.filter((d) => d.state !== 'normal');
  flagged.forEach((d, k) => out.push({ t: now - (8 + k * 23) * 60000, d, text: d.stateText, state: d.state }));
  const routine = ['Started', 'Inspection done', 'Back to normal', 'Filter changed', 'Load changed'];
  devices.filter((d) => d.state === 'normal').filter((_, k) => k % 5 === 2).slice(0, 6)
    .forEach((d, k) => out.push({ t: now - (40 + k * 37) * 60000, d, text: routine[k % routine.length], state: 'normal' }));
  return out.sort((a, b) => b.t - a.t);
}

// ---------------------------------------------------------------- clock
// Every second all readings move on one step. Both views redraw from the same numbers.
const t0 = performance.now() / 1000;
export const now = () => performance.now() / 1000 - t0;

export function warmAll() {
  const t = now();
  devices.forEach((d) => d.feed.warm(t, 1));
  siteFeed.warm(t, 1);
}

export function tick() {
  const t = now();
  devices.forEach((d) => d.feed.sample(t));
  siteFeed.sample(t);
}
