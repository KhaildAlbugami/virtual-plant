// The dashboard: a portfolio board, not a monitoring screen. Every coloured number is a model answer
// (the compressor's performance numbers: the team's scalar model, precomputed on a fine grid per blade).
// Nothing here is a sensor reading, and placeholders show only the question their future model will answer.

import { aiBoardHTML, wireAIBoard } from './aiboard.js';
import { compareHTML, wireCompare, costHTML, wireCost } from './business.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STOPS = [[0, [52, 18, 90]], [0.25, [59, 82, 139]], [0.5, [33, 145, 140]], [0.72, [94, 201, 98]], [1, [253, 231, 37]]];
function colour(t) {
  t = Math.max(0, Math.min(1, t));
  let i = 0; while (i < STOPS.length - 2 && STOPS[i + 1][0] < t) i++;
  const [a, ca] = STOPS[i], [b, cb] = STOPS[i + 1], u = (t - a) / (b - a);
  return ca.map((v, k) => Math.round(v + (cb[k] - v) * u));
}
const LOSS_MAX = 0.12;                                   // gauge scale: 0-12 % energy lost

export function createDashboard({ el, cfg, site, data, devices, metrics = null, business = null, onOpen = () => {} }) {
  const comps = devices
    .filter((d) => data.blades.some((b) => b.machine === d.id))
    .map((d) => ({ d, b: data.blades.find((b) => b.machine === d.id), shown: { loss: 0, mach: 0, angle: 0, shock: 0 } }));
  const state = { inc: 0, pressure: 135, usual: true, sel: comps[0]?.d.id };

  const kindsHere = [...new Set(site.groups.flatMap((g) => g.devices.map((x) => x.type)))];
  const st = (k) => cfg.portfolio.override[k] || (cfg.kinds[k]?.model === 'ready' ? 'live' : 'coming');

  // ---------------------------------------------------------------- markup
  el.innerHTML = `
  <div class="dash-inner">
    <header class="dash-head rise" style="--i:0">
      <div><div class="eyebrow"><span class="num">${esc(site.name)}</span><span class="rule"></span><span>Dashboard</span></div>
      <h2 id="dashTitle">What the models can tell you now</h2></div>
      <div class="head-r">
        <div class="seg-pick view-pick" id="viewPick" role="group" aria-label="Dashboard view">
          <button data-view="machines" aria-pressed="true">The machines</button>
          ${metrics ? '<button data-view="ai" aria-pressed="false">The AI</button>' : ''}
          ${business ? '<button data-view="compare" aria-pressed="false">Competitors</button><button data-view="cost" aria-pressed="false">Cost</button>' : ''}
        </div>
        <p class="honest" id="dashHonest"><i></i>Every coloured number on this page is a model answer. Nothing here is a sensor reading.</p>
      </div>
    </header>
    ${metrics ? `<div class="grid ai-grid" id="aiGrid" hidden>${aiBoardHTML(metrics)}</div>` : ''}
    ${business ? `<div class="grid biz-grid" id="cmpGrid" hidden>${compareHTML(business)}</div><div class="grid biz-grid cost-grid" id="costGrid" hidden>${costHTML(business)}</div>` : ''}
    <div class="grid" id="machGrid">
      <article class="banner rise" style="--i:1">
        <span class="chip live"><i></i>Answered by the compressor model</span>
        <p class="headline" id="headline"></p>
        <p class="b-sub" id="headSub"></p>
        <div class="b-stats" id="headStats"></div>
      </article>
      <article class="card c-fleet rise" style="--i:2">
        <div class="c-top"><div><h3>Same air, ${comps.length} blade designs</h3>
          <p class="sub">${esc(comps.map((c) => c.d.id).join(', '))} · each has a real blade the model never saw in training</p></div>
          <span class="chip live"><i></i>AI model · live</span></div>
        <div class="controls">
          <label class="ctl"><span class="ctl-h">How the air arrives <b id="vInc"></b></span>
            <input type="range" id="inInc" min="-6" max="6" step="0.25" value="0">
            <span class="ctl-s"><span>Steeper</span><span>Each blade's design angle</span><span>Flatter</span></span></label>
          <label class="ctl"><span class="ctl-h">Exit pressure <b id="vP"></b></span>
            <input type="range" id="inP" min="117" max="151" step="0.5" value="135">
            <span class="ctl-s"><button type="button" class="mini" id="btnUsual" aria-pressed="true">Each machine's usual pressure</button></span></label>
        </div>
        <div class="tiles" id="tiles">${comps.map((c) => tileHTML(c)).join('')}</div>
      </article>

      <article class="card c-port rise" style="--i:1">
        <h3>Portfolio</h3>
        <div class="big"><b>${cfg.kindsList.filter((k) => k.st === 'live').length}</b><span>kinds of machine already have a live model</span></div>
        <div class="bar">${cfg.kindsList.map((k) => `<button class="seg-${k.st}" data-kind="${k.key}" title="${esc(k.name)}" aria-label="${esc(k.name)}"></button>`).join('')}</div>
        <p class="hint">Click a segment to open that machine in the showroom.</p>
        <ul class="legend">
          <li><i class="seg-live"></i>Live model<b>${cfg.kindsList.filter((k) => k.st === 'live').length}</b></li>
          <li><i class="seg-dev"></i>In development<b>${cfg.kindsList.filter((k) => k.st === 'dev').length}</b></li>
          <li><i class="seg-coming"></i>Coming<b>${cfg.kindsList.filter((k) => k.st === 'coming').length}</b></li>
        </ul>
        <p class="sub">One compressor-blade model covers the axial air and gas compressors: ${data.blades.length} machines across both sample sites. The centrifugal pump model is next.</p>
      </article>

      <article class="card c-map rise" style="--i:3">
        <div class="c-top"><div><h3>Where it loses least</h3><p class="sub">Energy lost for every inlet angle and exit pressure. Drag the ring to move the operating point.</p></div>
          <div class="seg-pick" id="mapPick">${comps.map((c) => `<button data-id="${c.d.id}" aria-pressed="${c.d.id === state.sel}">${esc(c.d.id)}</button>`).join('')}</div></div>
        <div class="map-wrap"><canvas id="opMap"></canvas><div class="map-ui" id="mapUi"></div></div>
        <div class="map-key"><span>Less lost</span><i></i><span>More lost</span><span class="star">★ lowest on this map</span><span class="dashk">— usual pressure</span></div>
      </article>

      <article class="card c-trust rise" style="--i:4">
        <h3>Can you trust these answers?</h3>
        <p class="sub">The model says when it is on less certain ground.</p>
        <ul class="trust" id="trust"></ul>
      </article>

      <article class="card pencil c-next rise" style="--i:5">
        <div class="c-top"><div><h3>Models coming to this site</h3><p class="sub">Drawn, not computed: the question each future model will answer.</p></div>
          <span class="chip coming"><i></i>Model coming</span></div>
        <div class="next-grid">${kindsHere.filter((k) => st(k) !== 'live').map((k) => {
          const sig = cfg.signatures[k] || {};
          return `<button class="nx ${st(k)}" data-kind="${k}"><span class="nx-k">${st(k) === 'dev' ? 'In development' : 'Coming'}</span><b>${esc(cfg.kinds[k]?.name || k)}</b>${sig.question ? `<p>${esc(sig.question)}</p>` : ''}<span class="nx-go">See it in the showroom →</span></button>`;
        }).join('')}</div>
      </article>
    </div>
  </div>`;

  function tileHTML(c) {
    const ticks = Array.from({ length: 13 }, (_, k) => {
      const a = Math.PI * (1 - k / 12), r0 = 50, r1 = k % 3 ? 53 : 57;
      return `M${60 + r0 * Math.cos(a)} ${62 - r0 * Math.sin(a)}L${60 + r1 * Math.cos(a)} ${62 - r1 * Math.sin(a)}`;
    }).join('');
    const segs = Array.from({ length: 24 }, (_, k) => `<i style="--k:${k}"></i>`).join('');
    return `<div class="tile" data-id="${c.d.id}">
      <div class="t-h"><b>${esc(c.d.id)}</b><span>Blade ${c.b.blade}</span><em class="rank"></em></div>
      <svg class="gauge" viewBox="0 0 120 72">
        <defs><linearGradient id="gg-${c.d.id}" x1="0" x2="1">${STOPS.map(([t, cc]) => `<stop offset="${t}" stop-color="rgb(${cc})"/>`).join('')}</linearGradient></defs>
        <path d="M14 62 A46 46 0 0 1 106 62" class="g-track"/>
        <path d="M14 62 A46 46 0 0 1 106 62" class="g-val" stroke="url(#gg-${c.d.id})" pathLength="1"/>
        <path d="${ticks}" class="g-ticks"/>
        <line class="g-needle" x1="60" y1="62" x2="60" y2="22"/><circle cx="60" cy="62" r="3.2" class="g-hub"/>
      </svg>
      <div class="t-big"><b class="v-loss">–</b><span>of the energy is lost</span></div>
      <div class="t-row"><span>Air leaves at</span><b class="v-angle">–</b><svg class="arrow" viewBox="0 0 24 24"><path d="M3 12h16M14 7l5 5-5 5"/></svg></div>
      <div class="t-row"><span>Speed leaving</span><b class="v-mach">–</b></div>
      <div class="mach"><div class="segs">${segs}</div><span class="sound" title="Speed of sound"></span></div>
      <div class="mach-l"><span>0</span><span>speed of sound</span></div>
      <div class="t-row"><span>Shock sits at</span><b class="v-shock">–</b></div>
      <div class="chord"><span class="blade"></span><span class="mark"></span></div>
      <div class="curve-h"><span>Energy lost if the air arrives differently</span></div>
      <div class="curve-w"><svg class="curve" viewBox="0 0 200 56" preserveAspectRatio="none"><line class="c-mid" x1="100" y1="2" x2="100" y2="54"/><path class="c-area"/><path class="c-line"/></svg><i class="c-dot"></i></div>
      <div class="curve-l"><span>Steeper</span><span>design</span><span>Flatter</span></div>
      <div class="t-trust"></div>
    </div>`;
  }

  // ---------------------------------------------------------------- inputs
  const inInc = $('#inInc', el), inP = $('#inP', el), btnUsual = $('#btnUsual', el);
  const angleOf = (c) => c.b.bladeInletAngle + state.inc;
  const pressOf = (c) => (state.usual ? c.b.simPressure : state.pressure * 1000);
  inInc.oninput = () => { state.inc = +inInc.value; refresh(); };
  inP.oninput = () => { state.pressure = +inP.value; state.usual = false; refresh(); };
  btnUsual.onclick = () => { state.usual = !state.usual; refresh(); };
  el.querySelectorAll('#mapPick button').forEach((b) => (b.onclick = () => { state.sel = b.dataset.id; refresh(); drawMap(); }));

  // ---------------------------------------------------------------- operating map (canvas) with a draggable ring
  const cv = $('#opMap', el), ui = $('#mapUi', el);
  let mapGeom = null;
  function drawMap() {
    const c = comps.find((x) => x.d.id === state.sel);
    if (!c) return;
    const { angles, pressures } = c.b.perf;
    const rect = cv.parentElement.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    cv.width = Math.round(rect.width * dpr); cv.height = Math.round(rect.height * dpr);
    const g = cv.getContext('2d');
    const pad = { l: 46 * dpr, r: 12 * dpr, t: 10 * dpr, b: 34 * dpr };
    const W = cv.width - pad.l - pad.r, H = cv.height - pad.t - pad.b;
    const na = angles.length, np = pressures.length;
    // shade by energy lost (the scale of this machine's map)
    let lo = Infinity, hi = -Infinity, best = null;
    for (let a = 0; a < na; a++) for (let p = 0; p < np; p++) {
      const v = c.b.perfArr[(a * np + p) * 5];
      if (v < lo) lo = v; if (v > hi) hi = v;
      if (!best || v < best.v) best = { a, p, v };
    }
    const img = g.createImageData(na, np);
    for (let a = 0; a < na; a++) for (let p = 0; p < np; p++) {
      const v = c.b.perfArr[(a * np + p) * 5], col = colour((v - lo) / (hi - lo || 1));
      const o = ((np - 1 - p) * na + a) * 4;
      img.data.set([...col, 255], o);
    }
    const tmp = document.createElement('canvas'); tmp.width = na; tmp.height = np;
    tmp.getContext('2d').putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.clearRect(0, 0, cv.width, cv.height);
    g.save(); roundRect(g, pad.l, pad.t, W, H, 8 * dpr); g.clip();
    g.drawImage(tmp, pad.l, pad.t, W, H);
    // outside what the model learned: hatched
    const [plo, phi] = data.meta.ranges.outlet_static_pressure_p2, [alo, ahi] = data.meta.ranges.inlet_angle_deg;
    const X = (ang) => pad.l + ((ang - angles[0]) / (angles[na - 1] - angles[0])) * W;
    const Y = (pr) => pad.t + H - ((pr - pressures[0]) / (pressures[np - 1] - pressures[0])) * H;
    g.fillStyle = hatchPattern(g, dpr);
    g.beginPath(); g.rect(pad.l, pad.t, W, H); g.rect(X(Math.max(alo, angles[0])), Y(Math.min(phi, pressures[np - 1])), X(Math.min(ahi, angles[na - 1])) - X(Math.max(alo, angles[0])), Y(Math.max(plo, pressures[0])) - Y(Math.min(phi, pressures[np - 1]))); g.fill('evenodd');
    // usual pressure
    g.setLineDash([5 * dpr, 5 * dpr]); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.4 * dpr;
    g.beginPath(); g.moveTo(pad.l, Y(c.b.simPressure)); g.lineTo(pad.l + W, Y(c.b.simPressure)); g.stroke(); g.setLineDash([]);
    g.restore();
    // axes
    g.fillStyle = '#5a6068'; g.font = `${11 * dpr}px Funnel Display, sans-serif`;
    g.textAlign = 'center';
    for (let ang = Math.ceil(angles[0] / 4) * 4; ang <= angles[na - 1]; ang += 4) g.fillText(`${ang}°`, X(ang), pad.t + H + 16 * dpr);
    g.fillText('Inlet flow angle', pad.l + W / 2, pad.t + H + 30 * dpr);
    g.textAlign = 'right';
    for (let pr = 120000; pr <= 150000; pr += 10000) g.fillText(`${pr / 1000}`, pad.l - 8 * dpr, Y(pr) + 4 * dpr);
    g.save(); g.translate(12 * dpr, pad.t + H / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText('Exit pressure, kPa', 0, 0); g.restore();
    mapGeom = { c, X, Y, pad, W, H, dpr, angles, pressures, best: { ang: angles[best.a], pr: pressures[best.p] } };
    placeMapUi();
  }
  function placeMapUi() {
    if (!mapGeom) return;
    const { c, X, Y, dpr, best } = mapGeom;
    const a = angleOf(c), p = pressOf(c);
    const sx = Math.min(Math.max(X(best.ang) / dpr, mapGeom.pad.l / dpr + 9), (mapGeom.pad.l + mapGeom.W) / dpr - 9);
    const sy = Math.min(Math.max(Y(best.pr) / dpr, mapGeom.pad.t / dpr + 9), (mapGeom.pad.t + mapGeom.H) / dpr - 9);
    ui.innerHTML = `<span class="star" style="left:${sx}px;top:${sy}px">★</span>
      <span class="ring" style="left:${X(a) / dpr}px;top:${Y(p) / dpr}px"><em>${a.toFixed(1)}° · ${(p / 1000).toFixed(0)} kPa</em></span>`;
  }
  let dragging = false;
  const mapTo = (e) => {
    if (!mapGeom) return;
    const r = cv.getBoundingClientRect(), { pad, W, H, dpr, angles, pressures, c } = mapGeom;
    const u = Math.max(0, Math.min(1, ((e.clientX - r.left) * dpr - pad.l) / W)), v = Math.max(0, Math.min(1, 1 - ((e.clientY - r.top) * dpr - pad.t) / H));
    const ang = angles[0] + u * (angles[angles.length - 1] - angles[0]), pr = pressures[0] + v * (pressures[pressures.length - 1] - pressures[0]);
    state.inc = Math.max(-6, Math.min(6, Math.round((ang - c.b.bladeInletAngle) * 4) / 4));
    state.pressure = Math.max(117, Math.min(151, Math.round(pr / 500) / 2));
    state.usual = false;
    refresh();
  };
  cv.addEventListener('pointerdown', (e) => { dragging = true; cv.setPointerCapture(e.pointerId); mapTo(e); });
  cv.addEventListener('pointermove', (e) => dragging && mapTo(e));
  cv.addEventListener('pointerup', () => (dragging = false));
  el.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => onOpen(b.dataset.kind)));

  // two views: the machines (what the models say about the plant) and the AI (how the model was built and tested)
  const VIEWS = {
    machines: { title: 'What the models can tell you now', honest: 'Every coloured number on this page is a model answer. Nothing here is a sensor reading.' },
    ai: { title: 'How the AI was built and tested', honest: 'Real numbers from training and testing the compressor model. Test = blades it never saw, checked once.' },
    compare: { title: 'How we compare', honest: 'Competitor names and numbers are placeholders until real figures are collected. Our own numbers are tested.' },
    cost: { title: 'What it could save', honest: 'An estimate from the numbers you enter. Prices and hours are placeholders until we have the company’s own figures.' },
  };
  const GRIDS = { machines: '#machGrid', ai: '#aiGrid', compare: '#cmpGrid', cost: '#costGrid' };
  let view = 'machines';
  function setView(v) {
    if (v === view || !VIEWS[v]) return;
    view = v;
    for (const [k, sel] of Object.entries(GRIDS)) { const g = $(sel, el); if (g) g.hidden = k !== v; }
    $('#dashTitle', el).textContent = VIEWS[v].title;
    $('#dashHonest', el).innerHTML = `<i></i>${esc(VIEWS[v].honest)}`;
    el.querySelectorAll('#viewPick button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v));
    el.scrollTop = 0;
    // cards come in one after another, like the first opening
    const shown = $(GRIDS[v], el);
    [...shown.children].forEach((c, i) => c.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
      { duration: 480, delay: 40 * i, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
    if (v === 'machines') requestAnimationFrame(drawMap);
  }
  el.querySelectorAll('#viewPick button').forEach((b) => (b.onclick = () => setView(b.dataset.view)));
  wireAIBoard(el);
  if (business) { wireCompare(el); wireCost(el, business); }

  // loss across the arrival angle (-6..+6 degrees from the blade's design angle) at the current pressure: real answers
  function drawCurve(c, t) {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const inc = -6 + k * 0.5;
      const v = Math.max(0, data.performance(c.b, c.b.bladeInletAngle + inc, pressOf(c)).pressure_loss);
      pts.push([(k / 24) * 200, 52 - Math.min(1, v / LOSS_MAX) * 48]);
    }
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    t.querySelector('.c-line').setAttribute('d', line);
    t.querySelector('.c-area').setAttribute('d', `${line}L200 56L0 56Z`);
    const x = ((state.inc + 6) / 12) * 200, y = 52 - Math.min(1, Math.max(0, c.perf.pressure_loss) / LOSS_MAX) * 48;
    t.querySelector('.c-mid').setAttribute('x1', x); t.querySelector('.c-mid').setAttribute('x2', x);
    t.style.setProperty('--cx', `${(x / 200) * 100}%`); t.style.setProperty('--cy', `${(y / 56) * 100}%`);
  }

  // ---------------------------------------------------------------- answers
  let order = comps.map((c) => c.d.id);
  function refresh() {
    inInc.value = state.inc; inP.value = state.pressure;
    $('#vInc', el).textContent = state.inc === 0 ? 'at design angle' : `${state.inc > 0 ? '+' : '−'}${Math.abs(state.inc).toFixed(2).replace(/0$/, '')}° from design`;
    $('#vP', el).textContent = state.usual ? 'usual' : `${state.pressure.toFixed(1)} kPa`;
    btnUsual.setAttribute('aria-pressed', state.usual);
    el.querySelectorAll('#mapPick button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === state.sel));
    const trust = [];
    for (const c of comps) {
      const a = angleOf(c), p = pressOf(c);
      c.perf = data.performance(c.b, a, p);
      c.warn = data.warnings(c.b, a, p, c.perf);
      trust.push(`<li><b>${esc(c.d.id)}</b>${c.warn.length ? c.warn.map((w) => `<span class="w">${esc(w)}</span>`).join('') : '<span class="ok">No warnings at these settings.</span>'}</li>`);
      const t = el.querySelector(`.tile[data-id="${c.d.id}"]`);
      t.querySelector('.t-trust').innerHTML = c.warn.length ? `<span class="tw">${c.warn.length} note${c.warn.length > 1 ? 's' : ''} · see trust card</span>` : '<span class="tok">Inside what it learned</span>';
      t.querySelector('.v-angle').textContent = `${c.perf.outlet_flow_angle_deg.toFixed(1)}°`;
      drawCurve(c, t);
      t.querySelector('.arrow').style.transform = `rotate(${(-c.perf.outlet_flow_angle_deg).toFixed(1)}deg)`;
    }
    $('#trust', el).innerHTML = trust.join('');
    // the headline: one sentence a manager can repeat, built from the answers above
    const best = comps.slice().sort((x, y) => x.perf.pressure_loss - y.perf.pressure_loss);
    const b0 = best[0], bN = best[best.length - 1];
    const pct = (c) => `${(Math.max(0, c.perf.pressure_loss) * 100).toFixed(1)}%`;
    $('#headline', el).innerHTML = `<em>${esc(b0.d.id)}</em> loses the least energy at these settings: <b>${pct(b0)}</b>${best.length > 1 ? `, against ${pct(bN)} for ${esc(bN.d.id)}.` : '.'}`;
    $('#headSub', el).textContent = `Air arriving ${state.inc === 0 ? "at each blade's design angle" : `${Math.abs(state.inc)}° ${state.inc > 0 ? 'flatter' : 'steeper'} than each blade's design angle`}, ${state.usual ? 'each machine at its usual exit pressure' : `exit pressure ${state.pressure.toFixed(1)} kPa`}. Move the controls below and every number on this page is answered again.`;
    const nWarn = comps.reduce((s, c) => s + c.warn.length, 0);
    $('#headStats', el).innerHTML = `<div><b>${comps.length}</b><span>compressors answered</span></div><div><b>${nWarn}</b><span>reliability note${nWarn === 1 ? '' : 's'}</span></div><div><b>${((Math.max(0, bN.perf.pressure_loss) - Math.max(0, b0.perf.pressure_loss)) * 100).toFixed(1)} pts</b><span>between the best and the worst blade</span></div>`;
    // rank by energy lost; tiles slide to their new places (FLIP)
    const sorted = comps.slice().sort((x, y) => x.perf.pressure_loss - y.perf.pressure_loss).map((c) => c.d.id);
    const box = $('#tiles', el);
    if (sorted.join() !== order.join()) {
      const first = new Map([...box.children].map((n) => [n.dataset.id, n.getBoundingClientRect()]));
      sorted.forEach((id) => box.appendChild(box.querySelector(`.tile[data-id="${id}"]`)));
      for (const n of box.children) {
        const f = first.get(n.dataset.id), l = n.getBoundingClientRect();
        n.animate([{ transform: `translate(${f.left - l.left}px, ${f.top - l.top}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
      order = sorted;
    }
    [...box.children].forEach((n, i) => (n.querySelector('.rank').textContent = i === 0 ? 'Lowest loss' : ''));
    placeMapUi();
  }

  // springs: needles and bars move like instruments, with one small overshoot
  const springs = new Map();
  function spring(key, target, dt) {
    const s = springs.get(key) || { x: target * 0.0, v: 0 };
    const k = 170, d = 17;
    s.v += (k * (target - s.x) - d * s.v) * dt; s.x += s.v * dt;
    springs.set(key, s);
    return s.x;
  }
  function update(dt) {
    if (el.hidden) return;
    dt = Math.min(dt, 1 / 30);
    for (const c of comps) {
      if (!c.perf) continue;
      const t = el.querySelector(`.tile[data-id="${c.d.id}"]`);
      const loss = spring(c.d.id + 'l', Math.max(0, c.perf.pressure_loss), dt);
      const mach = spring(c.d.id + 'm', c.perf.outlet_mach_number, dt);
      const shock = spring(c.d.id + 's', c.perf.shock_position, dt);
      const u = Math.max(0, Math.min(1, loss / LOSS_MAX));
      t.querySelector('.g-needle').setAttribute('transform', `rotate(${(-90 + 180 * u).toFixed(2)} 60 62)`);
      t.querySelector('.g-val').style.strokeDashoffset = (1 - u).toFixed(4);
      t.querySelector('.v-loss').textContent = `${(Math.max(0, c.perf.pressure_loss) * 100).toFixed(1)}%`;
      t.querySelector('.v-mach').textContent = `${c.perf.outlet_mach_number.toFixed(2)} × sound`;
      t.querySelector('.segs').style.setProperty('--fill', Math.min(1, mach / 1.2).toFixed(4));
      t.querySelector('.v-shock').textContent = shock > 1 ? `${((shock - 1) * 100).toFixed(0)}% of a blade length behind it` : `${(shock * 100).toFixed(0)}% along the blade`;
      t.querySelector('.chord .mark').style.left = `${(Math.min(1.4, shock) / 1.4) * 100}%`;
    }
  }

  let shown = false;
  return {
    comps,
    /** Show it. `from` = screen points of the compressors in the plant: their tiles fly out of the machines. */
    open(from = {}) {
      el.hidden = false;
      el.classList.remove('in', 'out');
      void el.offsetWidth;
      el.classList.add('in');
      refresh();
      requestAnimationFrame(() => {
        drawMap();
        for (const n of $('#tiles', el).children) {
          const p = from[n.dataset.id];
          if (!p) continue;
          const r = n.getBoundingClientRect();
          n.animate([
            { transform: `translate(${p.x - (r.left + r.width / 2)}px, ${p.y - (r.top + r.height / 2)}px) scale(.12)`, opacity: 0 },
            { opacity: 1, offset: 0.25 },
            { transform: 'none', opacity: 1 },
          ], { duration: 1050, delay: 120 + 90 * [...n.parentElement.children].indexOf(n), easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
        }
      });
      shown = true;
    },
    async close() {
      if (!shown) return;
      el.classList.replace('in', 'out');
      await new Promise((r) => setTimeout(r, 260));
      el.hidden = true; shown = false;
    },
    resize() { if (!el.hidden) drawMap(); },
    setView,
    get view() { return view; },
    update,
  };
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function hatchPattern(g, dpr) {
  const c = document.createElement('canvas'); c.width = c.height = Math.round(8 * dpr);
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(246,245,241,.55)'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = 'rgba(86,96,108,.6)'; x.lineWidth = dpr;
  x.beginPath(); x.moveTo(0, c.height); x.lineTo(c.width, 0); x.stroke();
  return g.createPattern(c, 'repeat');
}
