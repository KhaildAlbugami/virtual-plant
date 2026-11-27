// Two business views of the dashboard, for presenting the platform: Competitors and Cost.
// All numbers come from config/business.json. Anything marked sample there is a placeholder and the cards say so.
// Our own tested numbers (answer time, error, what the model can do) are marked as real.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SAMPLE = '<span class="chip coming sample"><i></i>Sample data</span>';

// ================================================================ competitors
export function compareHTML(cfg) {
  const C = cfg.competitors, P = C.players;
  const mark = (c) => {
    if (!c) return '<td></td>';
    const real = c.real ? '<small class="tested">tested</small>' : '';
    if (c.mark) {
      const sym = { yes: '<span class="mk yes" aria-label="Yes">●</span>', part: '<span class="mk part" aria-label="Partly">◐</span>', no: '<span class="mk no" aria-label="No">○</span>' }[c.mark];
      return `<td>${sym}${c.note ? `<small>${esc(c.note)}</small>` : ''}${real}</td>`;
    }
    return `<td><span class="tv">${esc(c.text)}</span>${real}</td>`;
  };
  const rows = C.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th>${P.map((p) => mark(r[p.key])).join('')}</tr>`).join('');

  // radar: one polygon per player (ours filled), rings at 2, 4, 6, 8, 10
  const n = C.axes.length, R = 108, cx = 150, cy = 132;
  const pt = (i, v) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * R * (v / 10), cy + Math.sin(a) * R * (v / 10)]; };
  const rings = [2, 4, 6, 8, 10].map((v) => `<polygon points="${C.axes.map((_, i) => pt(i, v).join(',')).join(' ')}" class="ring"/>`).join('');
  const spokes = C.axes.map((a, i) => {
    const [x, y] = pt(i, 10), [lx, ly] = pt(i, 12.2);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" class="spoke"/><text x="${lx}" y="${ly + 3}" text-anchor="${Math.abs(lx - cx) < 4 ? 'middle' : lx > cx ? 'start' : 'end'}">${esc(a)}</text>`;
  }).join('');
  const polys = P.map((p) => `<polygon data-p="${p.key}" class="poly p-${p.key}" points="${C.scores[p.key].map((v, i) => pt(i, v).join(',')).join(' ')}"/>`).join('');
  const legend = P.map((p) => `<button class="lg p-${p.key}" data-p="${p.key}" aria-pressed="true"><i></i>${esc(p.name)}</button>`).join('');
  const players = P.filter((p) => !p.us).map((p) => `<li><b>${esc(p.name)}</b><span>${esc(p.kind)}</span></li>`).join('');

  return `
      <article class="banner biz-banner rise" style="--i:1">
        <span class="chip live"><i></i>Where we stand</span>
        <p class="headline">Answers in <b>milliseconds</b>, physics built in, and <em>a whole plant in one place</em>, not one machine.</p>
        <p class="b-sub">How our platform compares with the usual alternatives. Our own numbers come from testing; the competitors' are placeholders until real figures are collected.</p>
        <div class="b-stats">
          <div><b>41 ms</b><span>per whole blade, tested</span></div>
          <div><b>4.3%</b><span>typical error on new designs</span></div>
          <div><b>4</b><span>physics rules in the model</span></div>
        </div>
      </article>

      <article class="card biz-players rise" style="--i:2">
        <div class="c-top"><h3>Who we compared</h3>${SAMPLE}</div>
        <ul class="players">${players}</ul>
        <p class="sub">${esc(C.note)}</p>
      </article>

      <article class="card biz-radar rise" style="--i:3">
        <div class="c-top"><div><h3>At a glance</h3><p class="sub">Score out of 10 on each point. Tap a name to hide or show it.</p></div>${SAMPLE}</div>
        <svg class="radar" viewBox="0 0 300 268" role="img" aria-label="Scores of each player on six points">${rings}${spokes}${polys}</svg>
        <div class="legend-row">${legend}</div>
      </article>

      <article class="card biz-table rise" style="--i:4">
        <div class="c-top"><div><h3>Side by side</h3><p class="sub">“Tested” marks our own measured results. Everything else is a placeholder.</p></div>${SAMPLE}</div>
        <div class="tbl-w"><table class="cmp">
          <thead><tr><th></th>${P.map((p) => `<th scope="col" class="${p.us ? 'us' : ''}">${esc(p.short === 'Us' ? 'Us' : p.name)}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody></table></div>
        <p class="sub keyl"><span class="mk yes">●</span> yes <span class="mk part">◐</span> partly <span class="mk no">○</span> no</p>
      </article>

      <article class="card biz-lead rise" style="--i:5">
        <h3>Where we lead</h3>
        <ul class="points good">${C.lead.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </article>
      <article class="card biz-behind rise" style="--i:6">
        <h3>Where they lead today</h3>
        <ul class="points">${C.behind.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      </article>`;
}

export function wireCompare(root) {
  root.querySelectorAll('.biz-radar .lg').forEach((b) => (b.onclick = () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    root.querySelector(`.radar .poly[data-p="${b.dataset.p}"]`)?.classList.toggle('off', !on);
  }));
}

// ================================================================ cost
const money = (cur, v) => {
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  if (a >= 1e6) return `${s}${cur}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `${s}${cur}${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}k`;
  return `${s}${cur}${Math.round(a)}`;
};
const span = (h) => (h >= 48 ? `${Math.round(h / 24)} days` : h >= 1 ? `${h.toFixed(h >= 10 ? 0 : 1)} hours` : `${Math.max(1, Math.round(h * 60))} min`);

export function costHTML(cfg) {
  const K = cfg.cost, cur = cfg.currency;
  const inputs = Object.entries(K.inputs).map(([k, v]) => `
        <label class="ctl"><span class="ctl-h">${esc(v.label)} <b data-out="${k}"></b></span>
          <input type="range" data-in="${k}" min="${v.min}" max="${v.max}" step="${v.step}" value="${v.value}">
          ${v.source ? `<span class="ctl-s"><span>from a ${esc(v.source)}</span></span>` : ''}</label>`).join('');
  return `
      <article class="banner biz-banner cost-banner rise" style="--i:1">
        <span class="chip live"><i></i>Cost estimate</span>
        <p class="headline" id="costHead"></p>
        <p class="b-sub">Move the numbers on the right to match your plant. The estimate updates as you go.</p>
        <div class="b-stats" id="costStats"></div>
      </article>

      <article class="card cost-in rise" style="--i:2">
        <div class="c-top"><h3>Your numbers</h3>${SAMPLE}</div>
        <div class="cost-ctl">${inputs}</div>
        <p class="sub">${esc(K.note)}</p>
      </article>

      <article class="card cost-split rise" style="--i:3">
        <div class="c-top"><div><h3>One year, two ways</h3><p class="sub">Where the money goes when every design gets a full simulation, and when our models check them first.</p></div>${SAMPLE}</div>
        <div class="ways" id="costWays"></div>
        <div class="legend-row static"><span><i class="w-comp"></i>Computer time</span><span><i class="w-eng"></i>Engineer time</span><span><i class="w-plat"></i>Our platform</span></div>
      </article>

      <article class="card cost-time rise" style="--i:4">
        <div class="c-top"><div><h3>Over ${K.years} years</h3><p class="sub">Money spent, month by month. The dot marks when the platform has paid for itself.</p></div>${SAMPLE}</div>
        <svg class="lc cost-lc" id="costChart" viewBox="-44 0 600 170"></svg>
        <div class="legend-row static"><span><i class="l-sim"></i>Full simulation for every design</span><span><i class="l-ai"></i>With our models</span></div>
      </article>`;
}

export function wireCost(root, cfg) {
  const K = cfg.cost, cur = cfg.currency;
  const ins = {}; root.querySelectorAll('[data-in]').forEach((n) => (ins[n.dataset.in] = n));
  if (!Object.keys(ins).length) return;
  const fmtIn = (k, v) => {
    const d = K.inputs[k];
    if (d.unit === '%') return `${v}%`;
    if (d.unit === '$') return money(cur, v);
    return Number(v).toLocaleString('en-US');
  };

  function calc() {
    const v = Object.fromEntries(Object.entries(ins).map(([k, n]) => [k, +n.value]));
    const simH = (v.designs * v.simMinutes) / 60;
    const sim = { comp: simH * v.computePerHour, eng: ((v.designs * v.engineerMinutes) / 60) * v.engineerRate, plat: 0 };
    const checks = (v.designs * v.checkShare) / 100;
    const ai = {
      comp: ((checks * v.simMinutes) / 60) * v.computePerHour,
      eng: ((v.designs * K.aiEngineerMinutes) / 60 + (checks * v.engineerMinutes) / 60) * v.engineerRate,
      plat: v.platformPerYear,
    };
    const tot = (o) => o.comp + o.eng + o.plat;
    const aiH = (v.designs * K.aiSecondsPerDesign) / 3600 + (checks * v.simMinutes) / 60;
    return { v, sim, ai, simT: tot(sim), aiT: tot(ai), simH, aiH };
  }

  function render() {
    const r = calc();
    Object.entries(ins).forEach(([k, n]) => { const o = root.querySelector(`[data-out="${k}"]`); if (o) o.textContent = fmtIn(k, n.value); });
    const save = r.simT - r.aiT;
    const monthlyGross = (r.simT - (r.aiT - r.ai.plat)) / 12;
    const payback = r.ai.plat <= 0 ? 0 : monthlyGross > 0 ? r.ai.plat / monthlyGross : Infinity;
    root.querySelector('#costHead').innerHTML = save > 0
      ? `Checking ${r.v.designs.toLocaleString('en-US')} designs a year: <b>${money(cur, save)} saved</b>, and the work takes <em>${span(r.aiH)} instead of ${span(r.simH)}</em> of computer time.`
      : `At these numbers the platform costs <b>${money(cur, -save)} more</b> than it saves. Try more designs per year or a lower price.`;
    root.querySelector('#costStats').innerHTML = `
      <div><b>${money(cur, r.simT)}</b><span>a year, full simulation for all</span></div>
      <div><b>${money(cur, r.aiT)}</b><span>a year with our models</span></div>
      <div><b>${payback === Infinity ? '—' : payback < 1 ? '< 1 month' : `${payback.toFixed(payback < 10 ? 1 : 0)} months`}</b><span>to pay back the platform</span></div>`;

    // one year, two ways: stacked bars on the same scale
    const max = Math.max(r.simT, r.aiT) || 1;
    const bar = (lab, o, t) => `<div class="way"><span class="wl">${lab}</span>
        <div class="wbar">${['comp', 'eng', 'plat'].map((k) => o[k] > 0 ? `<i class="w-${k}" style="--w:${(o[k] / max) * 100}%" title="${money(cur, o[k])}"></i>` : '').join('')}</div>
        <b>${money(cur, t)}</b></div>`;
    root.querySelector('#costWays').innerHTML = bar('Full simulation for every design', r.sim, r.simT) + bar('Our models first, simulation for the top ' + r.v.checkShare + '%', r.ai, r.aiT);

    // over the years: month by month, platform paid at the start of each year
    const M = K.years * 12, W = 540, H = 140;
    const simAt = (m) => (r.simT * m) / 12;
    const aiAt = (m) => r.ai.plat * Math.ceil(Math.max(m, 0.001) / 12) + ((r.aiT - r.ai.plat) * m) / 12;
    const top = Math.max(simAt(M), aiAt(M)) * 1.05 || 1;
    const X = (m) => (m / M) * W, Y = (v) => 8 + (1 - v / top) * (H - 8);
    const path = (f) => Array.from({ length: M + 1 }, (_, m) => `${m ? 'L' : 'M'}${X(m).toFixed(1)} ${Y(f(m)).toFixed(1)}`).join('');
    let cross = null;
    for (let m = 1; m <= M; m++) if (aiAt(m) <= simAt(m) && aiAt(m - 1) > simAt(m - 1) - 1e-6 && cross === null) cross = m;
    if (cross === null && aiAt(1) <= simAt(1)) cross = 1;
    const grid = [0, 0.5, 1].map((f) => `<line x1="0" x2="${W}" y1="${Y(top * f)}" y2="${Y(top * f)}" class="gl"/><text x="-8" y="${Y(top * f) + 3}" text-anchor="end">${money(cur, top * f)}</text>`).join('');
    const years = Array.from({ length: K.years + 1 }, (_, y) => `<text x="${X(y * 12)}" y="${H + 18}" text-anchor="${y === 0 ? 'start' : y === K.years ? 'end' : 'middle'}">${y === 0 ? 'now' : `year ${y}`}</text>`).join('');
    root.querySelector('#costChart').innerHTML = `${grid}${years}<path d="${path(simAt)}" class="ln l-sim"/><path d="${path(aiAt)}" class="ln l-ai"/>
      ${cross !== null ? `<circle cx="${X(cross)}" cy="${Y(aiAt(cross))}" r="5" class="pay"/><text x="${X(cross) + 9}" y="${Y(aiAt(cross)) + 14}" class="v">paid back</text>` : ''}`;
  }
  Object.values(ins).forEach((n) => (n.oninput = render));
  render();
}
