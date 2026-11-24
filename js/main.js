// The platform shell: top bar, side panels, layer bar, legend, dashboard view and settings.
// Both views (3D plant and dashboard) read the same data from data.js and share one selection.
// Selection ids: a machine is its own id ('C-101'); a building or yard is '@' + its id ('@comp').

import {
  SITE, siteId, SITES, SITE_ORDER, switchSite, LINK_KINDS, devices, byId, groups, groupById, MODEL_STATUS, STATES,
  isAI, isEnergy, latest, siteKpis, siteValue, siteFeed, recentBars, events, worstState, warmAll, tick,
} from './data.js';
import { createPlant3D } from './scene3d.js';
import { createMachineView, hasMachineView } from './machineView.js';
import { format } from './dummy.js';
import { ICONS } from './icons.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------------------------------------------------------------- state (one copy, shared by both views)
const state = { view: 'plant', layer: 'overview', selected: null, hovered: null, open: new Set() };
const settings = { theme: 'dark', panels: true, tour: false, names: true, markers: true, network: true, xray: false };
try { Object.assign(settings, JSON.parse(localStorage.getItem('vp.settings') || '{}')); } catch (e) {}
try { const t = localStorage.getItem('vp.theme'); if (t) settings.theme = t; } catch (e) {}
settings.tour = false;
function saveSettings() {
  try { localStorage.setItem('vp.settings', JSON.stringify({ ...settings, tour: false })); localStorage.setItem('vp.theme', settings.theme); } catch (e) {}
}

warmAll();
document.title = `Virtual Plant · ${SITE.name}`;
$('#siteName').textContent = SITE.place;
$('#siteSub').textContent = `${SITE.name} · prototype · dummy data`;

// ---------------------------------------------------------------- 3D plant
const plant = createPlant3D({
  stage: $('#stage'),
  onSelect: (id) => { stopTour(); select(id); },
  onHover: (id) => hover(id),
});
plant.onUserMove = () => stopTour();

// machine view: a compressor opens with its AI model running in the browser
const mv = createMachineView({ onClose: () => { plant.setPaused(state.view !== 'plant'); renderRight(); } });
function openMachine(d) {
  if (!hasMachineView(d)) return;
  stopTour();
  plant.setPaused(true);
  mv.open(d);
  layout();
}

// layers: which machines stand out (3D) / which machines are listed (dashboard)
const LAYER_FILTER = { overview: () => true, ai: isAI, energy: isEnergy, alarms: (d) => d.state !== 'normal' };
const LAYER_TEXT = {
  overview: 'All machines',
  ai: 'Machines with an AI model; placeholders see-through',
  energy: 'Power, electrical and storage machines, with the cables',
  alarms: 'Machines with a warning, an alarm or offline',
};
const STATE_LABEL = { normal: 'Normal', warning: 'Warning', alarm: 'Alarm', offline: 'Offline' };
const STATUS_LABEL = { ready: 'AI model', dev: 'Model in progress', planned: 'Placeholder' };
const isGroupId = (id) => !!id && id[0] === '@';

// ---------------------------------------------------------------- selection and hover
function select(id, { fly = true } = {}) {
  const ok = id && (isGroupId(id) ? groupById.has(id.slice(1)) : byId.has(id));
  state.selected = ok ? id : null;
  plant.select(state.selected, { fly: fly && state.view === 'plant' });
  const gid = isGroupId(state.selected) ? state.selected.slice(1) : byId.get(state.selected)?.groupId;
  if (gid) state.open.add(gid);
  buildList($('#search').value);
  $$('.mcard').forEach((n) => n.classList.toggle('active', n.dataset.id === state.selected));
  renderRight();
  layout();
  if (state.selected) $(`#list [data-id="${CSS.escape(state.selected)}"]`)?.scrollIntoView({ block: 'nearest' });
}
function hover(id) {
  state.hovered = id;
  plant.hover(id);
  $$('#list [data-id]').forEach((n) => n.classList.toggle('hover', n.dataset.id === id));
}
function goHome() { stopTour(); select(null); if (state.view === 'plant') plant.home(); }

// ---------------------------------------------------------------- view switch
function setView(v) {
  if (mv.isOpen()) mv.close();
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
  const narrow = innerWidth <= 1280;
  plant.setInsets(panels ? (narrow ? 312 : 348) : 0, panels ? (narrow ? 352 : 388) : 0);
  mv.setInsets(wide ? (narrow ? 312 : 348) : 0, wide ? (narrow ? 352 : 388) : 0);
}
addEventListener('resize', layout);

// ---------------------------------------------------------------- small helpers
const unit = (u) => (u ? ` <small>${esc(u)}</small>` : '');
function valueOf(d, i) {
  const m = d.type.metrics[i];
  return m ? format(latest(d, i), m[4]) : '–';
}
const tagHTML = (d) => `<span class="tag ${d.model}">${STATUS_LABEL[d.model]}</span>`;
const stateTag = (s) => `<span class="st ${s}">${STATE_LABEL[s]}</span>`;
const icon = (name) => ICONS[name] || ICONS.box;
const fmtTime = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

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

/** Bar chart in the reference's style: rounded bars with values on top and hours underneath. */
function bars(cv, values, color, decimals) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const max = Math.max(...values.map((b) => b.v)) * 1.18;
  const gap = W / values.length, bw = gap * 0.4, top = 30, bottom = 30;
  const muted = css('--muted'), track = css('--panel-3');
  ctx.font = `400 ${Math.round(H / 8.5)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  values.forEach(({ h: hour, v }, i) => {
    const x = gap * i + gap / 2;
    ctx.fillStyle = track;
    roundRect(ctx, x - bw / 2, top, bw, H - top - bottom, bw / 2); ctx.fill();
    {
      const h = ((H - top - bottom) * v) / max;
      ctx.fillStyle = i === values.length - 1 ? color : color + 'b3';
      roundRect(ctx, x - bw / 2, H - bottom - h, bw, h, bw / 2); ctx.fill();
      ctx.fillStyle = muted;
      ctx.fillText(format(v, decimals), x, H - bottom - h - 9);
    }
    ctx.fillStyle = muted;
    ctx.fillStyle = i === values.length - 1 ? css('--text') : muted;
    ctx.fillText(i === values.length - 1 ? 'Now' : `${String(hour).padStart(2, '0')}:00`, x, H - 8);
  });
}
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Status ring like the reference's equipment gauge. */
function donut(cv, parts) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, r = Math.min(W, H) / 2 - 10, cx = W / 2, cy = H / 2;
  ctx.clearRect(0, 0, W, H);
  const total = parts.reduce((s, p) => s + p[0], 0) || 1;
  let a = -Math.PI / 2;
  ctx.lineWidth = r * 0.22; ctx.lineCap = 'butt';
  ctx.strokeStyle = css('--panel-3'); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  for (const [v, col] of parts) {
    if (!v) continue;
    const da = (v / total) * Math.PI * 2;
    ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r, a + 0.03, a + da - 0.03); ctx.stroke();
    a += da;
  }
  ctx.strokeStyle = css('--line-2'); ctx.lineWidth = 2; ctx.setLineDash([3, 5]);
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.7, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
}

// ---------------------------------------------------------------- left panel
function renderLeftStatic() {
  const k = siteKpis();
  $('#area').innerHTML = `${format(SITE.area, 0)}<small> m²</small>`;
  $('#tiles3').innerHTML = `
    <div class="t3 b"><span>${icon('layers')}Areas</span><b>${k.buildings}</b></div>
    <div class="t3 o"><span>${icon('box')}Machines</span><b>${k.machines}</b></div>
    <div class="t3 g"><span>${icon('fan')}AI models</span><b>${k.aiMachines}</b></div>`;
  $('#energyTitle').textContent = siteId === 'oilgas' ? 'Production' : 'Site energy';
  $('#charts').innerHTML = SITE.charts.map((c, n) => {
    const m = SITE.metrics[c.metric];
    return `<div class="chart">
      <div class="ch-head"><span class="ch-ico ${c.color}">${icon(c.color === 'gen' ? 'bolt' : c.color === 'oil' ? 'drop' : 'fan')}</span><span>${esc(c.title)}</span><b id="chv${n}">–</b><small>${esc(m[1])}</small></div>
      <div class="ch-sub"><span>vs. same time yesterday</span><span class="delta" id="chd${n}"></span></div>
      <canvas id="chc${n}" width="600" height="190"></canvas>
    </div>`;
  }).join('');
}
function renderCharts() {
  SITE.charts.forEach((c, n) => {
    const m = SITE.metrics[c.metric];
    $(`#chv${n}`).textContent = format(siteValue(c.metric), m[4]);
    const delta = ((siteValue(c.metric) - m[2]) / m[2]) * 100 + 3.1;
    const el = $(`#chd${n}`);
    el.textContent = `${delta >= 0 ? '+' : '−'} ${format(Math.abs(delta), 1)}%`;
    el.className = `delta ${delta >= 0 ? 'up' : 'down'}`;
    bars($(`#chc${n}`), recentBars(c.metric), css(`--${c.color}`), m[2] >= 1000 ? 0 : m[4]);
  });
}

function buildList(filter = '') {
  const q = filter.trim().toLowerCase();
  const list = $('#list');
  const keep = list.scrollTop;
  list.innerHTML = '';
  let shown = 0;
  for (const g of groups) {
    const items = g.devices.filter((d) => !q || `${d.name} ${d.id} ${d.type.name} ${g.name}`.toLowerCase().includes(q));
    if (!items.length) continue;
    shown += items.length;
    const open = q || state.open.has(g.id);
    const ai = g.devices.filter(isAI).length;
    const sec = document.createElement('div');
    sec.className = 'grp' + (open ? ' open' : '');
    sec.innerHTML = `<div class="grp-head ${state.selected === '@' + g.id ? 'active' : ''}" data-id="@${g.id}">
        <button class="caret-btn" aria-label="Show machines"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button>
        <button class="grp-name"><span class="gi">${icon(g.icon)}</span><span class="n">${esc(g.name)}</span>${ai ? `<em>AI ${ai}</em>` : ''}<i class="sd" data-state="${worstState(g.devices)}"></i></button>
      </div>`;
    $('.caret-btn', sec).onclick = () => { state.open.has(g.id) ? state.open.delete(g.id) : state.open.add(g.id); buildList($('#search').value); };
    $('.grp-name', sec).onclick = () => { stopTour(); select('@' + g.id); };
    $('.grp-head', sec).onmouseenter = () => hover('@' + g.id);
    $('.grp-head', sec).onmouseleave = () => hover(null);
    if (open) {
      for (const d of items) {
        const b = document.createElement('button');
        b.className = 'dev-item';
        b.dataset.id = d.id;
        b.dataset.status = d.model;
        b.dataset.state = d.state;
        if (!LAYER_FILTER[state.layer](d)) b.classList.add('faded');
        b.innerHTML = `<i></i><span class="n">${esc(d.name)}</span>${isAI(d) ? '<em>AI</em>' : ''}<span class="t">${esc(d.type.name)}</span>`;
        b.onclick = () => { stopTour(); select(d.id); document.body.classList.remove('side-open'); };
        b.onmouseenter = () => hover(d.id);
        b.onmouseleave = () => hover(null);
        if (d.id === state.selected) b.classList.add('active');
        sec.appendChild(b);
      }
    }
    list.appendChild(sec);
  }
  if (!shown) list.innerHTML = '<p class="empty">Nothing matches.</p>';
  list.scrollTop = keep;
}
$('#count').textContent = `${groups.length} areas · ${devices.length} machines`;
$('#search').addEventListener('input', (e) => buildList(e.target.value));
$('#search').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const first = $('#list .dev-item, #list .grp-head'); if (first) { stopTour(); select(first.dataset.id); e.target.blur(); } }
  if (e.key === 'Escape') { e.target.value = ''; buildList(); e.target.blur(); }
});

// ---------------------------------------------------------------- right panel
let rightRows = [];
function renderRight() {
  const right = $('#right');
  rightRows = [];
  const sel = state.selected;
  if (isGroupId(sel)) right.innerHTML = groupHTML(groupById.get(sel.slice(1)));
  else if (byId.get(sel)) right.innerHTML = machineHTML(byId.get(sel));
  else right.innerHTML = state.view === 'plant' ? overviewHTML() : '';
  right.dataset.mode = isGroupId(sel) ? 'group' : sel ? 'machine' : 'site';
  $$('[data-pick]', right).forEach((b) => (b.onclick = () => { stopTour(); select(b.dataset.pick); }));
  $('#pClose', right) && ($('#pClose', right).onclick = () => select(null));
  $('#pOpen', right) && ($('#pOpen', right).onclick = () => openMachine(byId.get(state.selected)));
  $('#pBack', right) && ($('#pBack', right).onclick = goHome);
  $('#pShow3D', right) && ($('#pShow3D', right).onclick = () => setView('plant'));
  $('#pAsk', right) && ($('#pAsk', right).onclick = () => toast('The plant assistant is coming later: it will answer questions by running the AI models.'));
  const d = byId.get(sel);
  if (d) rightRows = d.type.metrics.map((m, i) => ({ d, i, val: $(`b[data-i="${i}"]`, right), cv: $(`canvas[data-i="${i}"]`, right) }));
  updateRight();
}

function overviewHTML() {
  const ai = devices.filter(isAI);
  const kinds = new Map();
  ai.forEach((d) => kinds.set(d.type.name, [...(kinds.get(d.type.name) || []), d]));
  return `
    <section class="card">
      <div class="card-head"><h3>Machine status</h3><span class="sub">all machines</span></div>
      <div class="status">
        <div class="donut"><canvas id="donut" width="260" height="260"></canvas><div class="dn-c"><b id="dnTotal"></b><span>machines</span></div></div>
        <div class="st-grid" id="stGrid"></div>
      </div>
    </section>
    <section class="card">
      <div class="card-head"><h3>AI models</h3><span class="sub">${ai.length} machines · ${kinds.size} models</span></div>
      ${[...kinds].map(([name, list]) => `
        <div class="ai-row">
          <div class="ai-top"><span class="ai-badge">${icon(list[0].type.builder === 'pump' ? 'drop' : 'fan')}</span><div><b>${esc(name)}</b><small>${list.length} machines · ${list.filter((d) => d.state !== 'normal').length ? `${list.filter((d) => d.state !== 'normal').length} need attention` : 'all normal'}</small></div><span class="tag ready">Ready</span></div>
          <div class="chips">${list.map((d) => `<button class="chip-btn" data-pick="${d.id}" data-state="${d.state}"><i></i>${esc(d.id)}</button>`).join('')}</div>
        </div>`).join('')}
      <p class="note">${devices.length - ai.length} other machines are placeholders until their models are built.</p>
    </section>
    <section class="card grow">
      <div class="card-head"><h3>Recent events</h3><span class="sub">dummy data</span></div>
      <div class="events">
        <div class="ev-row head"><span>Time</span><span>Machine</span><span>Event</span><span>State</span></div>
        ${events().slice(0, 9).map((e) => `
          <button class="ev-row" data-pick="${e.d.id}"><span>${fmtTime(e.t)}</span><span class="n">${esc(e.d.id)}</span><span class="e">${esc(e.text)}</span>${stateTag(e.state)}</button>`).join('')}
      </div>
      <button class="ask" id="pAsk"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/></svg><span>Ask the plant assistant</span><small class="soon">Soon</small></button>
    </section>`;
}

function groupHTML(g) {
  const ai = g.devices.filter(isAI).length, st = worstState(g.devices);
  return `
    <section class="card grow detail">
      <div class="p-head">
        <span class="g-ico">${icon(g.icon)}</span>
        <div><div class="p-type">${g.kind === 'building' ? 'Building' : 'Outdoor yard'}</div><h2>${esc(g.name)}</h2></div>
        <button class="icon-btn" id="pClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="badges">
        <span class="badge">${g.devices.length} machines</span>
        ${ai ? `<span class="badge ai"><i></i>${ai} with AI model</span>` : ''}
        <span class="badge st-${st}"><i></i>${st === 'normal' ? 'All normal' : STATE_LABEL[st]}</span>
      </div>
      <p class="p-desc">${esc(g.description || '')}</p>
      ${g.kind === 'building' ? '<p class="note open-note">The building is shown open so you can see the machines inside.</p>' : ''}
      <div class="p-sec"><span>Machines here</span><span>first reading</span></div>
      <div class="g-list">
        ${g.devices.map((d) => `
          <button class="g-row" data-pick="${d.id}" data-state="${d.state}" data-status="${d.model}">
            <i></i><span class="n">${esc(d.name)}<small>${esc(d.type.name)}</small></span>${isAI(d) ? '<em>AI</em>' : ''}
            <b data-gv="${d.id}">–</b>
          </button>`).join('')}
      </div>
      <button class="btn secondary wide" id="pBack">Back to the whole site</button>
    </section>`;
}

function machineHTML(d) {
  const st = MODEL_STATUS[d.model];
  const metrics = d.type.metrics || [];
  return `
    <section class="card grow detail">
      <div class="p-head">
        <span class="g-ico" data-status="${d.model}">${icon(d.group.icon)}</span>
        <div><div class="p-type">${esc(d.type.name)}</div><h2>${esc(d.name)}</h2>
          <button class="p-meta" data-pick="@${d.groupId}">${esc(d.id)} · in ${esc(d.group.name)} ›</button></div>
        <button class="icon-btn" id="pClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="badges">
        <span class="badge ${d.model === 'ready' ? 'ai' : ''}" data-status="${d.model}"><i></i>${st.label}</span>
        <span class="badge st-${d.state}"><i></i>${esc(d.stateText)}</span>
      </div>
      <p class="p-desc">${esc(d.type.description || '')}</p>
      <div class="p-sec"><span>Live readings</span><span class="dummy">Dummy data</span></div>
      <div class="metrics">${metrics.map((m, i) => `
        <div class="metric ${d.alarm && d.alarm.metric === i && d.state !== 'offline' ? d.state : ''}">
          <div class="m-label">${esc(m[0])}</div>
          <div class="m-value"><b data-i="${i}">–</b>${unit(m[1])}</div>
          <canvas width="240" height="48" data-i="${i}"></canvas>
        </div>`).join('')}
      </div>
      <div class="p-sec"><span>AI model</span></div>
      <div class="model-box ${d.model}">
        <p>${hasMachineView(d) ? 'Physics-based AI model built by the team. Open it to change the operating conditions and see the predicted airflow; it runs in your browser.' : esc(st.text)}</p>
        ${hasMachineView(d)
          ? '<button class="btn primary" id="pOpen">Open model</button>'
          : `<button class="btn primary" disabled>${isAI(d) ? 'Model view comes next' : 'No model yet'}</button>`}
      </div>
      ${state.view === 'dashboard'
        ? '<button class="btn secondary wide" id="pShow3D">Show in 3D plant</button>'
        : '<button class="btn secondary wide" id="pBack">Back to the whole site</button>'}
    </section>`;
}

function updateRight() {
  if (rightRows.length) {
    rightRows.forEach(({ d, i, val, cv }) => {
      val.textContent = valueOf(d, i);
      const al = d.alarm && d.alarm.metric === i && d.state !== 'offline';
      spark(cv, [d.type.metrics[i][3] === 0 || d.state === 'offline' ? [] : d.feed.history[i]], [al ? css(d.state === 'alarm' ? '--alarm' : '--warn') : css('--accent')]);
    });
    return;
  }
  $$('[data-gv]').forEach((b) => { const d = byId.get(b.dataset.gv); const m = d.type.metrics[0]; b.innerHTML = d.state === 'offline' ? '<span class="off">off</span>' : `${valueOf(d, 0)}${unit(m[1])}`; });
  const dn = $('#donut');
  if (dn) {
    const k = siteKpis();
    donut(dn, [[k.normal, css('--ok')], [k.warning, css('--warn')], [k.alarm, css('--alarm')], [k.offline, css('--offline')]]);
    $('#dnTotal').textContent = k.machines;
    $('#stGrid').innerHTML = ['normal', 'warning', 'alarm', 'offline'].map((s) => `
      <div class="sg ${s}"><span><i></i>${STATE_LABEL[s]}</span><b>${k[s]}</b></div>`).join('');
  }
}

// ---------------------------------------------------------------- 3D label values (per layer)
function updateLabelValues() {
  for (const d of devices) {
    let text = '';
    const m = d.type.metrics;
    if (d.state !== 'offline') {
      if (state.layer === 'ai' && isAI(d) && m[0]) text = `${valueOf(d, 0)} ${m[0][1] || ''}`.trim();
      if (state.layer === 'energy' && isEnergy(d) && m[0] && m[0][3] !== 0) text = `${valueOf(d, 0)} ${m[0][1] || ''}`.trim();
      if (state.layer === 'alarms' && d.alarm) { const i = d.alarm.metric; text = `${valueOf(d, i)} ${m[i][1] || ''}`.trim(); }
    }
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
        <div><h2>${esc(SITE.name)}</h2><p>${esc(LAYER_TEXT[state.layer])} · ${show.length} of ${devices.length} machines</p></div>
        <span class="dummy">Dummy data</span>
      </div>
      <div class="tiles" id="tiles"></div>
      ${ai.length ? `<h3 class="sec">AI models <span>${ai.length}</span></h3>
      <div class="grid big">${ai.map((d) => cardHTML(d, true)).join('')}</div>` : ''}
      ${groups.map((g) => {
        const list = others.filter((d) => d.groupId === g.id);
        return list.length ? `<h3 class="sec"><span class="gi">${icon(g.icon)}</span>${esc(g.name)} <span>${list.length}</span></h3>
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
    <button class="mcard ${big ? 'big' : ''} ${d.id === state.selected ? 'active' : ''}" data-id="${d.id}" data-status="${d.model}" data-state="${d.state}">
      <div class="mc-top"><i></i><span class="mc-name">${esc(d.name)}</span>${tagHTML(d)}${d.state !== 'normal' ? stateTag(d.state) : ''}</div>
      <div class="mc-type">${esc(d.type.name)} · ${esc(d.group.name)}</div>
      <div class="mc-vals">${m.slice(0, n).map((x, i) => `
        <div class="${d.alarm && d.alarm.metric === i && d.state !== 'offline' ? d.state : ''}"><span>${esc(x[0])}</span><b data-v="${d.id}:${i}">–</b>${unit(x[1])}</div>`).join('')}
      </div>
      <canvas width="${big ? 520 : 300}" height="${big ? 70 : 40}" data-c="${d.id}"></canvas>
    </button>`;
}

function updateDash() {
  if (state.view !== 'dashboard') return;
  const k = siteKpis();
  const [m0, m1] = SITE.metrics;
  $('#tiles').innerHTML = `
    <div class="tile"><span>Machines</span><b>${k.machines}</b><small>${k.types} kinds · ${k.buildings} buildings and yards</small></div>
    <div class="tile"><span>With AI model</span><b class="ok">${k.aiMachines}</b><small>${k.aiTypes} models ready</small></div>
    <div class="tile"><span>Need attention</span><b class="${k.alarm ? 'bad' : k.warning ? 'warn' : ''}">${k.alarm + k.warning}</b><small>${k.alarm} alarm · ${k.warning} warning · ${k.offline} offline</small></div>
    <div class="tile"><span>${esc(m0[0])}</span><b>${format(siteValue(0), m0[4])}<small> ${esc(m0[1])}</small></b><canvas width="300" height="46" id="tA"></canvas></div>
    <div class="tile"><span>${esc(m1[0])}</span><b>${format(siteValue(1), m1[4])}<small> ${esc(m1[1])}</small></b><canvas width="300" height="46" id="tB"></canvas></div>
    <div class="tile"><span>Availability</span><b>${format(k.availability, 1)}<small> %</small></b><small>Machines running</small></div>`;
  const colOf = (i) => css(`--${SITE.charts.find((c) => c.metric === i)?.color || 'accent'}`);
  spark($('#tA'), [siteFeedHistory(0)], [colOf(0)]);
  spark($('#tB'), [siteFeedHistory(1)], [colOf(1)]);
  $$('[data-v]').forEach((b) => { const [id, i] = b.dataset.v.split(':'); b.textContent = valueOf(byId.get(id), +i); });
  $$('[data-c]').forEach((cv) => {
    const d = byId.get(cv.dataset.c);
    if (d.state === 'offline') return spark(cv, [[]], ['#000']);
    const i = d.alarm ? d.alarm.metric : d.type.metrics.findIndex((m) => m[3] !== 0);
    if (i >= 0) spark(cv, [d.feed.history[i]], [d.state === 'alarm' ? css('--alarm') : d.alarm ? css('--warn') : isAI(d) ? css('--ok') : css('--accent')]);
  });
}
const siteFeedHistory = (i) => siteFeed.history[i];

// ---------------------------------------------------------------- legend toggles (bottom right)
$('#kinds').innerHTML = [...new Set(SITE.links.map((l) => l[2]))].map((k) => `<span><i style="background:${LINK_KINDS[k].color}"></i>${LINK_KINDS[k].name}</span>`).join('');
$$('[data-tog]').forEach((c) => (c.onchange = () => { settings[c.dataset.tog] = c.checked; saveSettings(); applyToggles(); }));
function applyToggles() {
  $$('[data-tog]').forEach((c) => (c.checked = !!settings[c.dataset.tog]));
  plant.setToggles({ names: settings.names, markers: settings.markers, network: settings.network, xray: settings.xray });
  $('#kinds').hidden = !settings.network;
}

// ---------------------------------------------------------------- site switch
function siteButtons(el, cls) {
  el.innerHTML = SITE_ORDER.map((id) => `<button class="${cls}" data-site="${id}" aria-pressed="${id === siteId}">${esc(SITES[id].name)}</button>`).join('');
  $$('[data-site]', el).forEach((b) => (b.onclick = () => { if (b.dataset.site !== siteId) { $('#loading').classList.remove('done'); $('#loading').textContent = 'Switching site…'; switchSite(b.dataset.site); } }));
}
siteButtons($('#siteSeg'), '');
$('#siteMenu').innerHTML = `<div class="mp-title">Switch site</div>` + SITE_ORDER.map((id) => `
  <button class="mp-item" data-site="${id}" aria-pressed="${id === siteId}"><b>${esc(SITES[id].name)}</b><small>${esc(SITES[id].place)} · ${esc(SITES[id].subtitle)}</small></button>`).join('');
$$('#siteMenu [data-site]').forEach((b) => (b.onclick = () => { if (b.dataset.site !== siteId) { $('#loading').classList.remove('done'); $('#loading').textContent = 'Switching site…'; switchSite(b.dataset.site); } }));
$('#btnView').onclick = (e) => { e.stopPropagation(); const m = $('#legendBox'); m.hidden = !m.hidden; $('#btnView').setAttribute('aria-expanded', !m.hidden); };
$('#btnSite').onclick = (e) => { e.stopPropagation(); const m = $('#siteMenu'); m.hidden = !m.hidden; $('#btnSite').setAttribute('aria-expanded', !m.hidden); };

// ---------------------------------------------------------------- settings
const pop = $('#settings');
$('#btnSettings').onclick = (e) => {
  e.stopPropagation();
  pop.hidden = !pop.hidden;
  $('#btnSettings').setAttribute('aria-expanded', !pop.hidden);
};
addEventListener('click', (e) => {
  if (!pop.hidden && !pop.contains(e.target)) { pop.hidden = true; $('#btnSettings').setAttribute('aria-expanded', false); }
  if (!$('#legendBox').hidden && !$('#legendBox').contains(e.target)) { $('#legendBox').hidden = true; $('#btnView').setAttribute('aria-expanded', false); }
  if (!$('#siteMenu').hidden && !$('#siteMenu').contains(e.target)) { $('#siteMenu').hidden = true; $('#btnSite').setAttribute('aria-expanded', false); }
});

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  plant.setTheme(settings.theme);
  mv.setTheme();
  $$('#themeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === settings.theme));
  $$('[data-set]').forEach((c) => (c.checked = !!settings[c.dataset.set]));
  applyToggles();
  layout();
  renderCharts();
  updateRight();
  if (state.view === 'dashboard') updateDash();
}
$$('#themeSeg button').forEach((b) => (b.onclick = () => { settings.theme = b.dataset.theme; saveSettings(); applySettings(); }));
$$('[data-set]').forEach((c) => (c.onchange = () => {
  const k = c.dataset.set;
  if (k === 'tour') { c.checked ? startTour() : stopTour(); return; }
  settings[k] = c.checked; saveSettings(); applySettings();
}));

// auto tour: visits each building, then the AI machines
let tour = null;
function startTour() {
  if (state.view !== 'plant') setView('plant');
  const ids = [...groups.map((g) => '@' + g.id), ...devices.filter(isAI).map((d) => d.id)];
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

// ---------------------------------------------------------------- top bar, toast, clock, keys
let toastTimer = null;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
$('#btnAssistant').onclick = () => toast('The plant assistant is coming later: it will answer questions by running the AI models.');
$('#btnHome').onclick = goHome;
$('#btnMenu').onclick = () => document.body.classList.toggle('side-open');
function clock() {
  const n = new Date();
  $('#clock').textContent = n.toLocaleTimeString('en-GB');
  $('#date').textContent = n.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (mv.isOpen()) { if (e.key === 'Escape') mv.close(); if (e.key === '1' || e.key === '2') setView(e.key === '1' ? 'plant' : 'dashboard'); return; }
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'Escape') { stopTour(); if (!pop.hidden) pop.hidden = true; else if (state.selected) select(byId.get(state.selected) ? '@' + byId.get(state.selected).groupId : null); else goHome(); }
  if (e.key === '/') { e.preventDefault(); if (state.view !== 'plant') setView('plant'); $('#search').focus(); }
  if (e.key === 'h' || e.key === 'H') goHome();
  if (e.key === 'x' || e.key === 'X') { settings.xray = !settings.xray; saveSettings(); applyToggles(); }
  if (e.key === 't' || e.key === 'T') (tour ? stopTour() : startTour());
  if (e.key === '1') setView('plant');
  if (e.key === '2') setView('dashboard');
});

// ---------------------------------------------------------------- start
renderLeftStatic();
buildList();
applySettings();
renderRight();
updateLabelValues();
clock();
let n = 0;
setInterval(() => {
  tick();
  clock();
  renderCharts();
  updateRight();
  updateLabelValues();
  updateDash();
  if (++n % 20 === 0 && !state.selected && state.view === 'plant') renderRight(); // refresh the event times now and then
}, 1000);
$('#loading').classList.add('done');
window.__plant = { plant, state, settings, select, setView, setLayer, mv, openMachine };
// the showroom links here with ?view=dashboard
if (new URLSearchParams(location.search).get('view') === 'dashboard') setView('dashboard');
