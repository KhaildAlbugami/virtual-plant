// The platform shell: top bar, side panels, layer bar, dashboard view and settings.
// Both views (3D plant and dashboard) read the same data from data.js and share one selection.

import {
  devices, byId, ZONES, CATEGORIES, MODEL_STATUS,
  isAI, hasAlarm, isEnergy, latest, siteKpis, energyMix, kpiHistory, warmAll, tick,
} from './data.js';
import { createPlant3D } from './scene3d.js';
import { format } from './dummy.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- state (one copy, shared by both views)
const state = { view: 'plant', layer: 'overview', selected: null, hovered: null };
const settings = { theme: 'dark', labels: true, network: true, panels: true, tour: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('vp.settings') || '{}')); } catch (e) {}
try { const t = localStorage.getItem('vp.theme'); if (t) settings.theme = t; } catch (e) {}
settings.tour = false;
function saveSettings() {
  try { localStorage.setItem('vp.settings', JSON.stringify({ ...settings, tour: false })); localStorage.setItem('vp.theme', settings.theme); } catch (e) {}
}

warmAll();

// ---------------------------------------------------------------- 3D plant
const plant = createPlant3D({
  stage: $('#stage'),
  onSelect: (id) => { stopTour(); select(id); },
  onHover: (id) => hover(id),
});
plant.onUserMove = () => stopTour();

// layers: which machines stand out (3D) / which machines are listed (dashboard)
const LAYER_FILTER = { overview: () => true, ai: isAI, energy: isEnergy, alarms: hasAlarm };
const LAYER_TEXT = {
  overview: 'All machines',
  ai: 'Machines with an AI model in colour; placeholders see-through',
  energy: 'Power generation, grid and storage, with the power network',
  alarms: 'Machines with an active alarm',
};

// ---------------------------------------------------------------- selection and hover
function select(id, { fly = true } = {}) {
  state.selected = byId.has(id) ? id : null;
  plant.select(state.selected, { fly: fly && state.view === 'plant' });
  $$('.dev-item, .mcard').forEach((n) => n.classList.toggle('active', n.dataset.id === state.selected));
  renderRight();
  layout();
  if (state.selected) $(`.dev-item[data-id="${state.selected}"]`)?.scrollIntoView({ block: 'nearest' });
}
function hover(id) {
  state.hovered = id;
  plant.hover(id);
  $$('.dev-item').forEach((n) => n.classList.toggle('hover', n.dataset.id === id));
}
function goHome() { stopTour(); select(null); if (state.view === 'plant') plant.home(); }

// ---------------------------------------------------------------- view switch
function setView(v) {
  state.view = v === 'dashboard' ? 'dashboard' : 'plant';
  document.body.dataset.view = state.view;
  $$('.view-switch button').forEach((b) => b.setAttribute('aria-selected', b.dataset.view === state.view));
  const dash = state.view === 'dashboard';
  $('#dash').hidden = !dash;
  plant.setPaused(dash);
  if (dash) { stopTour(); renderDash(); }
  else if (state.selected) plant.select(state.selected, { fly: true });
  renderRight();
  layout();
}
$$('.view-switch button').forEach((b) => (b.onclick = () => setView(b.dataset.view)));

function setLayer(name) {
  state.layer = LAYER_FILTER[name] ? name : 'overview';
  $$('#layers button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.layer === state.layer));
  plant.setLayer(state.layer);
  updateLabelValues();
  buildList($('#search').value);
  if (state.view === 'dashboard') renderDash();
}
$$('#layers button').forEach((b) => (b.onclick = () => setLayer(b.dataset.layer)));

// Keep the 3D plant centred between the panels.
function layout() {
  const wide = innerWidth > 860;
  const panels = settings.panels && wide;
  document.body.classList.toggle('no-panels', !settings.panels);
  const rightOpen = state.view === 'plant' ? panels : !!state.selected;
  document.body.classList.toggle('right-open', rightOpen);
  plant.setInsets(panels ? 332 : 0, panels ? 392 : 0);
}
addEventListener('resize', layout);

// ---------------------------------------------------------------- small helpers
const STATUS_LABEL = { ready: 'AI model', dev: 'Model in progress', planned: 'Placeholder' };
const unit = (u) => (u ? ` <small>${esc(u)}</small>` : '');
function valueOf(d, i) {
  const m = d.type.metrics[i];
  return m ? format(latest(d, i), m[4]) : '–';
}
function tagHTML(d) {
  return `<span class="tag ${d.model}">${STATUS_LABEL[d.model]}</span>${d.alarm ? '<span class="tag alarm">Alarm</span>' : ''}`;
}

function spark(cv, series, colors) {
  if (!cv) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const all = series.flat();
  if (all.length < 2) return;
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
  series.forEach((h, k) => {
    if (h.length < 2) return;
    ctx.beginPath();
    h.forEach((v, i) => { const x = (i / (h.length - 1)) * W, y = H - ((v - lo) / (hi - lo)) * H; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.strokeStyle = colors[k]; ctx.lineWidth = Math.max(2, W / 200); ctx.lineJoin = 'round'; ctx.stroke();
    if (k === 0) {
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, colors[k] + '40'); g.addColorStop(1, colors[k] + '00');
      ctx.fillStyle = g; ctx.fill();
    }
  });
}
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------------------------------------------------------------- left panel
function renderKpis() {
  const k = siteKpis();
  $('#kpis').innerHTML = `
    <div class="kpi"><span>Power generated</span><b>${format(k.gen, 1)}<small> MW</small></b></div>
    <div class="kpi"><span>Site load</span><b>${format(k.load, 1)}<small> MW</small></b></div>
    <div class="kpi"><span>With AI model</span><b class="ok">${k.aiMachines}<small> of ${k.machines}</small></b></div>
    <div class="kpi"><span>Active alarms</span><b class="${k.alarms ? 'warn' : ''}">${k.alarms}</b></div>`;
  spark($('#siteChart'), [kpiHistory.gen, kpiHistory.load], [css('--gen'), css('--load')]);
}

function buildList(filter = '') {
  const q = filter.trim().toLowerCase();
  const list = $('#list');
  list.innerHTML = '';
  let shown = 0;
  for (const [zid, z] of Object.entries(ZONES)) {
    const items = devices.filter((d) => d.zone === zid && (!q || `${d.name} ${d.id} ${d.type.name}`.toLowerCase().includes(q)));
    if (!items.length) continue;
    shown += items.length;
    const sec = document.createElement('div');
    sec.className = 'zone';
    sec.innerHTML = `<button class="zone-head" style="--zc:${z.color}"><i></i>${esc(z.name)}<span>${items.length}</span></button>`;
    sec.querySelector('.zone-head').onclick = () => { stopTour(); select(null); if (state.view === 'plant') plant.flyToZone(zid); };
    for (const d of items) {
      const b = document.createElement('button');
      b.className = 'dev-item';
      b.dataset.id = d.id;
      b.dataset.status = d.model;
      if (d.alarm) b.dataset.alarm = '1';
      if (!LAYER_FILTER[state.layer](d)) b.classList.add('faded');
      b.innerHTML = `<i></i><span class="n">${esc(d.name)}</span>${isAI(d) ? '<em>AI</em>' : ''}<span class="t">${esc(d.type.name)}</span>`;
      b.onclick = () => { stopTour(); select(d.id); document.body.classList.remove('side-open'); };
      b.onmouseenter = () => hover(d.id);
      b.onmouseleave = () => hover(null);
      if (d.id === state.selected) b.classList.add('active');
      sec.appendChild(b);
    }
    list.appendChild(sec);
  }
  if (!shown) list.innerHTML = '<p class="empty">No machines match.</p>';
}
$('#count').textContent = `${devices.length} machines`;
$('#search').addEventListener('input', (e) => buildList(e.target.value));
$('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const first = $('#list .dev-item'); if (first) { stopTour(); select(first.dataset.id); e.target.blur(); } }
  if (e.key === 'Escape') { e.target.value = ''; buildList(); e.target.blur(); }
});

// ---------------------------------------------------------------- right panel
let rightRows = [];
function renderRight() {
  const right = $('#right');
  const d = byId.get(state.selected);
  rightRows = [];
  if (!d) {
    right.innerHTML = state.view === 'plant' ? highlightsHTML() : '';
    $$('[data-pick]', right).forEach((b) => (b.onclick = () => { stopTour(); select(b.dataset.pick); }));
    updateRight();
    return;
  }
  const st = MODEL_STATUS[d.model];
  const zone = ZONES[d.zone];
  const metrics = d.type.metrics || [];
  right.innerHTML = `
    <div class="p-head">
      <div>
        <div class="p-type">${esc(d.type.name)}</div>
        <h2>${esc(d.name)}</h2>
        <div class="p-meta">${d.id.toUpperCase()} · ${esc(zone ? zone.name : d.zone)}</div>
      </div>
      <button class="icon-btn" id="pClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </div>
    <div class="badges">
      <span class="badge" data-status="${d.model}"><i></i>${st.label}</span>
      ${d.alarm ? `<span class="badge warn"><i></i>${esc(d.alarm.text)}</span>` : '<span class="badge ok"><i></i>Running normally</span>'}
    </div>
    <p class="p-desc">${esc(d.type.description || '')}</p>
    <div class="p-sec"><span>Live readings</span><span class="dummy">Dummy data</span></div>
    <div class="metrics">${metrics.map((m, i) => `
      <div class="metric ${d.alarm && d.alarm.metric === i ? 'alarm' : ''}">
        <div class="m-label">${esc(m[0])}</div>
        <div class="m-value"><b data-i="${i}">–</b>${unit(m[1])}</div>
        <canvas width="240" height="48" data-i="${i}"></canvas>
      </div>`).join('')}
    </div>
    <div class="p-sec"><span>AI model</span></div>
    <div class="model-box ${d.model}">
      <p>${esc(st.text)}</p>
      <button class="btn primary" disabled>${isAI(d) ? 'Open model (next step)' : 'No model yet'}</button>
    </div>
    ${state.view === 'dashboard'
      ? '<button class="btn secondary wide" id="pShow3D">Show in 3D plant</button>'
      : '<button class="btn secondary wide" id="pBack">Back to the whole plant</button>'}`;
  $('#pClose').onclick = () => select(null);
  $('#pBack') && ($('#pBack').onclick = goHome);
  $('#pShow3D') && ($('#pShow3D').onclick = () => setView('plant'));
  rightRows = metrics.map((m, i) => ({ d, i, val: $(`b[data-i="${i}"]`, right), cv: $(`canvas[data-i="${i}"]`, right) }));
  updateRight();
}

function highlightsHTML() {
  const ai = devices.filter(isAI), alarms = devices.filter(hasAlarm);
  const groups = new Map();
  ai.forEach((d) => groups.set(d.type.name, [...(groups.get(d.type.name) || []), d]));
  return `
    <div class="card-head"><h3>Site highlights</h3><span class="dummy">Dummy data</span></div>
    <div class="p-sec"><span>AI models in this plant</span><span>${groups.size} of ${new Set(devices.map((d) => d.def.type)).size} kinds</span></div>
    ${[...groups].map(([name, list]) => `
      <div class="hl-model">
        <div class="hl-top"><b>${esc(name)}</b><span class="tag ready">AI model</span></div>
        <div class="hl-chips">${list.map((d) => `<button class="chip-btn" data-pick="${d.id}">${esc(d.name.replace(/^.* /, ''))}</button>`).join('')}</div>
      </div>`).join('')}
    <p class="note">${devices.length - ai.length} other machines are placeholders until their models are built.</p>
    <div class="p-sec"><span>Active alarms</span><span>${alarms.length}</span></div>
    ${alarms.length ? alarms.map((d) => `
      <button class="hl-alarm" data-pick="${d.id}"><i></i><span><b>${esc(d.name)}</b><small>${esc(d.alarm.text)}</small></span></button>`).join('') : '<p class="note">No active alarms.</p>'}
    <div class="p-sec"><span>Energy mix</span><span>MW</span></div>
    <div class="mix" id="mix"></div>
    <div class="assistant">
      <div class="as-head"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg>Plant assistant<small class="soon">Soon</small></div>
      <p>Ask questions like “what happens to C-201 if the inlet angle goes up 2°?”. It will answer by running the AI models.</p>
      <input disabled placeholder="Coming later">
    </div>`;
}

function updateRight() {
  if (rightRows.length) {
    const al = (d, i) => d.alarm && d.alarm.metric === i;
    rightRows.forEach(({ d, i, val, cv }) => {
      val.textContent = valueOf(d, i);
      spark(cv, [d.type.metrics[i][3] === 0 ? [] : d.feed.history[i]], [al(d, i) ? css('--warn') : css('--accent')]);
    });
    return;
  }
  const mix = $('#mix');
  if (mix) {
    const rows = energyMix(), max = Math.max(...rows.map((r) => r[1]), 1);
    mix.innerHTML = rows.map(([name, v]) => `
      <div class="mix-row"><span>${esc(name)}</span><div class="bar"><i style="width:${(100 * v) / max}%"></i></div><b>${format(v, 1)}</b></div>`).join('');
  }
}

// ---------------------------------------------------------------- 3D label values (per layer)
function updateLabelValues() {
  for (const d of devices) {
    let text = '';
    const m = d.type.metrics;
    if (state.layer === 'ai' && isAI(d) && m[0]) text = `${valueOf(d, 0)} ${m[0][1] || ''}`.trim();
    if (state.layer === 'energy' && isEnergy(d) && m[0]) text = `${valueOf(d, 0)} ${m[0][1] || ''}`.trim();
    if (state.layer === 'alarms' && d.alarm) { const i = d.alarm.metric; text = `${valueOf(d, i)} ${m[i][1] || ''}`.trim(); }
    plant.setLabelValue(d.id, text);
  }
}

// ---------------------------------------------------------------- dashboard view
function renderDash() {
  const dash = $('#dash');
  const keep = dash.scrollTop;
  const show = devices.filter(LAYER_FILTER[state.layer]);
  const ai = show.filter(isAI);
  const others = show.filter((d) => !isAI(d));
  dash.innerHTML = `
    <div class="dash-inner">
      <div class="dash-head">
        <div><h2>Plant overview</h2><p>${esc(LAYER_TEXT[state.layer])} · ${show.length} of ${devices.length} machines</p></div>
        <span class="dummy">Dummy data</span>
      </div>
      <div class="tiles" id="tiles"></div>
      ${ai.length ? `<h3 class="sec">AI models <span>${ai.length}</span></h3>
      <div class="grid big">${ai.map((d) => cardHTML(d, true)).join('')}</div>` : ''}
      ${Object.entries(ZONES).map(([zid, z]) => {
        const list = others.filter((d) => d.zone === zid);
        return list.length ? `<h3 class="sec" style="--zc:${z.color}"><i></i>${esc(z.name)} <span>${list.length}</span></h3>
          <div class="grid">${list.map((d) => cardHTML(d, false)).join('')}</div>` : '';
      }).join('')}
      ${show.length ? '' : '<p class="empty">No machines in this layer.</p>'}
    </div>`;
  $$('.mcard', dash).forEach((c) => (c.onclick = () => select(c.dataset.id)));
  dash.scrollTop = keep;
  updateDash();
}

function cardHTML(d, big) {
  const m = d.type.metrics, n = big ? 4 : 2;
  return `
    <button class="mcard ${big ? 'big' : ''} ${d.id === state.selected ? 'active' : ''}" data-id="${d.id}" data-status="${d.model}" ${d.alarm ? 'data-alarm="1"' : ''}>
      <div class="mc-top"><i></i><span class="mc-name">${esc(d.name)}</span>${tagHTML(d)}</div>
      <div class="mc-type">${esc(d.type.name)}</div>
      <div class="mc-vals">${m.slice(0, n).map((x, i) => `
        <div class="${d.alarm && d.alarm.metric === i ? 'alarm' : ''}"><span>${esc(x[0])}</span><b data-v="${d.id}:${i}">–</b>${unit(x[1])}</div>`).join('')}
      </div>
      <canvas width="${big ? 520 : 300}" height="${big ? 70 : 40}" data-c="${d.id}"></canvas>
    </button>`;
}

function updateDash() {
  if (state.view !== 'dashboard') return;
  const k = siteKpis();
  $('#tiles').innerHTML = `
    <div class="tile"><span>Machines</span><b>${k.machines}</b><small>${k.types} kinds · ${Object.keys(ZONES).length} areas</small></div>
    <div class="tile"><span>With AI model</span><b class="ok">${k.aiMachines}</b><small>${k.aiTypes} models: compressor, pump</small></div>
    <div class="tile"><span>Active alarms</span><b class="${k.alarms ? 'warn' : ''}">${k.alarms}</b><small>${k.alarms ? 'Transformer T-2' : 'All normal'}</small></div>
    <div class="tile"><span>Power generated</span><b>${format(k.gen, 1)}<small> MW</small></b><canvas width="300" height="46" id="tGen"></canvas></div>
    <div class="tile"><span>Site load</span><b>${format(k.load, 1)}<small> MW</small></b><canvas width="300" height="46" id="tLoad"></canvas></div>
    <div class="tile"><span>Availability</span><b>${format(k.availability, 1)}<small> %</small></b><small>Machines running</small></div>`;
  spark($('#tGen'), [kpiHistory.gen], [css('--gen')]);
  spark($('#tLoad'), [kpiHistory.load], [css('--load')]);
  $$('[data-v]').forEach((b) => { const [id, i] = b.dataset.v.split(':'); b.textContent = valueOf(byId.get(id), +i); });
  $$('[data-c]').forEach((cv) => {
    const d = byId.get(cv.dataset.c);
    const i = d.alarm ? d.alarm.metric : d.type.metrics.findIndex((m) => m[3] !== 0);
    if (i >= 0) spark(cv, [d.feed.history[i]], [d.alarm ? css('--warn') : isAI(d) ? css('--ok') : css('--accent')]);
  });
}

// ---------------------------------------------------------------- settings
const pop = $('#settings');
$('#btnSettings').onclick = (e) => {
  e.stopPropagation();
  pop.hidden = !pop.hidden;
  $('#btnSettings').setAttribute('aria-expanded', !pop.hidden);
};
addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) { pop.hidden = true; $('#btnSettings').setAttribute('aria-expanded', false); } });

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  plant.setTheme(settings.theme);
  $$('#themeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === settings.theme));
  plant.setLabels(settings.labels);
  plant.setNetwork(settings.network);
  $$('[data-set]').forEach((c) => (c.checked = !!settings[c.dataset.set]));
  layout();
  renderKpis();
  updateRight();
  if (state.view === 'dashboard') updateDash();
}
$$('#themeSeg button').forEach((b) => (b.onclick = () => { settings.theme = b.dataset.theme; saveSettings(); applySettings(); }));
$$('[data-set]').forEach((c) => (c.onchange = () => {
  const k = c.dataset.set;
  if (k === 'tour') { c.checked ? startTour() : stopTour(); return; }
  settings[k] = c.checked; saveSettings(); applySettings();
}));

// auto tour: visits each machine in turn (plant view)
let tour = null;
function startTour() {
  if (state.view !== 'plant') setView('plant');
  const ids = devices.map((d) => d.id);
  let i = Math.max(0, ids.indexOf(state.selected) + 1);
  const step = () => { select(ids[i % ids.length]); i++; };
  step();
  tour = setInterval(step, 6000);
  settings.tour = true; $('[data-set="tour"]').checked = true;
}
function stopTour() {
  if (!tour) return;
  clearInterval(tour); tour = null;
  settings.tour = false; $('[data-set="tour"]').checked = false;
}

// ---------------------------------------------------------------- top bar, toast, keys
let toastTimer = null;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
$('#btnAssistant').onclick = () => toast('The plant assistant is coming later: it will answer questions by running the AI models.');
$('#btnHome').onclick = goHome;
$('#btnMenu').onclick = () => document.body.classList.toggle('side-open');

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { stopTour(); if (!pop.hidden) pop.hidden = true; else if (state.selected) select(null); else goHome(); }
  if (e.key === '/') { e.preventDefault(); if (state.view !== 'plant') setView('plant'); $('#search').focus(); }
  if (e.key === 'h' || e.key === 'H') goHome();
  if (e.key === 't' || e.key === 'T') (tour ? stopTour() : startTour());
  if (e.key === '1') setView('plant');
  if (e.key === '2') setView('dashboard');
});

// ---------------------------------------------------------------- start
buildList();
applySettings();
renderRight();
updateLabelValues();
setInterval(() => {
  tick();
  renderKpis();
  updateRight();
  updateLabelValues();
  updateDash();
}, 1000);
$('#loading').classList.add('done');
window.__plant = { plant, state, settings, select, setView, setLayer };
