// "The AI" side of the dashboard: how the compressor model was built and how far it can be trusted.
// Every number comes from models/compressor/ai_metrics.json (packed by tools/pack_ai_metrics.py from the project's own
// result files). Test = 52 blade designs the model never saw in training, used once. Studies = validation set.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => Number(n).toLocaleString('en-US');
const pct = (n, d = 1) => `${Number(n).toFixed(d)}%`;

export function aiBoardHTML(m) {
  const d = m.data, t = m.test, mo = m.model, ps = m.physics_study;
  const tot = d.split.train.runs + d.split.val.runs + d.split.test.runs;
  const w = (k) => (100 * d.split[k].runs) / tot;

  // ---- spread of the error over the 282 test cases (1 % wide bins, the last one collects everything above 12 %)
  const bins = Array.from({ length: 13 }, () => 0);
  t.per_run.forEach((r) => (bins[Math.min(12, Math.floor(r.err))] += 1));
  const bmax = Math.max(...bins);
  const hist = bins.map((n, i) => {
    const h = Math.max(1.5, (n / bmax) * 100);
    const lab = i === 12 ? 'over 12%' : `${i}–${i + 1}%`;
    return `<button class="hb${i >= 10 ? ' hot' : ''}" style="--h:${h}%" data-tip="${n} of ${t.runs} cases: ${lab}"><i></i></button>`;
  }).join('');
  const medX = (Math.min(12.99, t.median) / 13) * 100;

  // ---- error per kind of air pattern
  const pats = Object.entries(t.patterns);
  const pmax = Math.max(...pats.map(([, v]) => v.err));
  const patRows = pats.map(([k, v]) => `<li class="${v.err > 2 * t.mach.whole ? 'hot' : ''}"><span>${esc(k[0].toUpperCase() + k.slice(1))}<small>${v.runs} cases</small></span>
      <div class="hbar"><i style="--w:${(v.err / pmax) * 100}%"></i></div><b>${pct(v.err)}</b></li>`).join('');

  // ---- training curve (validation error per epoch, log scale)
  const cv = mo.curve, ymax = Math.log(30), ymin = Math.log(3);
  const CW = 560, X = (e) => ((e - 1) / (mo.epochs - 1)) * CW, Y = (v) => 8 + (1 - (Math.log(v) - ymin) / (ymax - ymin)) * 104;
  const line = cv.map((p, i) => `${i ? 'L' : 'M'}${X(p.epoch).toFixed(1)} ${Y(p.val).toFixed(1)}`).join('');
  const last = cv[cv.length - 1];
  const yt = [30, 10, 5, 3].map((v) => `<line x1="0" x2="${CW}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="-6" y="${Y(v) + 3}" text-anchor="end">${v}%</text>`).join('');

  // ---- more designs, better model
  const L = m.learning, lmax = 8;
  const lx = (i) => 30 + i * 120, ly = (v) => 10 + (1 - v / lmax) * 90;
  const lpath = L.map((p, i) => `${i ? 'L' : 'M'}${lx(i)} ${ly(p.mach)}`).join('');
  const ldots = L.map((p, i) => `<circle cx="${lx(i)}" cy="${ly(p.mach)}" r="4.5"/><text x="${lx(i)}" y="${ly(p.mach) - 11}" text-anchor="middle" class="v">${pct(p.mach)}</text>
      <text x="${lx(i)}" y="118" text-anchor="middle">${Math.round(p.share * 100)}%</text>`).join('');

  const fieldBars = Object.entries(t.fields).map(([k, v]) => `<li><span>${esc(k)}</span><div class="hbar"><i style="--w:${(v / 6) * 100}%"></i></div><b>${pct(v)}</b></li>`).join('');

  const steps = m.pipeline.map((s, i) => `<li class="${s.state}"><i>${s.state === 'done' ? '✓' : ''}</i><b>${esc(s.step)}</b><span>${esc(s.detail)}</span></li>`).join('');

  return `
      <article class="banner ai-banner rise" style="--i:1">
        <span class="chip live"><i></i>Final 3D model · tested once</span>
        <p class="headline">Tested on <em>${t.blades} blade designs it never saw</em>: its air-speed maps are typically within <b>${pct(t.mach.whole)}</b> of the physics simulation it learned from.</p>
        <p class="b-sub">These blades were set aside before training and used for one final check, so the score shows how it does on new designs, not on ones it memorised.</p>
        <div class="b-stats">
          <div><b>${pct(t.median)}</b><span>error on the middle case</span></div>
          <div><b>${Math.round(t.under5)}%</b><span>of cases under 5%</span></div>
          <div><b>${t.ranking.top10}%</b><span>of the best 10% designs found</span></div>
        </div>
      </article>

      <article class="card ai-data rise" style="--i:2">
        <h3>The data it learned from</h3>
        <div class="big"><b>${fmt(d.runs)}</b><span>physics simulations of ${d.blades} blade designs</span></div>
        <div class="split" role="img" aria-label="Simulations used for learning, tuning and the final test">
          <i class="s-train" style="--w:${w('train')}%"></i><i class="s-val" style="--w:${w('val')}%"></i><i class="s-test" style="--w:${w('test')}%"></i></div>
        <ul class="legend">
          <li><i class="s-train"></i>Learning<b>${fmt(d.split.train.runs)}</b></li>
          <li><i class="s-val"></i>Tuning<b>${fmt(d.split.val.runs)}</b></li>
          <li><i class="s-test"></i>Final test, unseen blades<b>${fmt(d.split.test.runs)}</b></li>
        </ul>
        <p class="sub">Each simulation: ${d.inputs} input numbers in, ${d.fields.length} maps of the air out, ${d.heights} heights × ${d.grid[0]} × ${d.grid[1]} points. ${d.excluded_suspicious} doubtful runs were set aside.</p>
      </article>

      <article class="card ai-pipe rise" style="--i:3">
        <div class="c-top"><div><h3>From data to a model you can use</h3><p class="sub">Each step is done and saved, so the model can be rebuilt and checked again.</p></div>
          <span class="chip live"><i></i>${m.pipeline.filter((s) => s.state === 'done').length} of ${m.pipeline.length} steps done</span></div>
        <ol class="steps">${steps}</ol>
      </article>

      <article class="card ai-dist rise" style="--i:4">
        <div class="c-top"><div><h3>How close it gets, case by case</h3><p class="sub">Error of the air-speed map for each of the ${t.runs} test cases. Hover a bar.</p></div></div>
        <div class="hist-w">
          <div class="hist" id="aiHist">${hist}<span class="med" style="left:${medX}%"><em>middle case ${pct(t.median)}</em></span></div>
          <div class="hist-x"><span>0%</span><span>4%</span><span>8%</span><span>12%+</span></div>
          <p class="tip" id="aiTip">Most cases sit between 1% and 4%; the few on the right are the hard patterns.</p>
        </div>
        <h4 class="sm">Error for each map, whole blade</h4>
        <ul class="hrows">${fieldBars}</ul>
      </article>

      <article class="card ai-hard rise" style="--i:5">
        <h3>Where it struggles</h3>
        <p class="sub">The error depends on the air pattern. Knowing this tells you when to double-check with a simulation.</p>
        <ul class="hrows pat">${patRows}</ul>
        <p class="note">The shock far behind the blade is rare in the data (${t.patterns['shock far behind the blade'].runs} of ${t.runs} test cases). More simulations of it would help most.</p>
      </article>

      <article class="card ai-train rise" style="--i:6">
        <h3>Training</h3>
        <p class="sub">Error on the tuning blades after each pass through the data.</p>
        <svg class="lc" viewBox="-34 0 ${CW + 40} 132">${yt}<path d="${line}" class="ln"/><circle cx="${X(last.epoch)}" cy="${Y(last.val)}" r="4" class="dot"/>
          <text x="${X(last.epoch) - 6}" y="${Y(last.val) - 9}" text-anchor="end" class="v">${pct(last.val)}</text>
          <text x="0" y="128">pass 1</text><text x="${CW}" y="128" text-anchor="end">pass ${mo.epochs}</text></svg>
        <div class="facts3"><div><b>${mo.params_M}M</b><span>numbers it learned</span></div><div><b>${mo.train_minutes} min</b><span>on one ${esc(mo.gpu.split(' (')[0])}</span></div><div><b>${mo.ms_per_blade} ms</b><span>per whole blade</span></div></div>
      </article>

      <article class="card ai-learn rise" style="--i:7">
        <h3>More designs, better model</h3>
        <p class="sub">Trained on part of the blade designs.</p>
        <svg class="lc" viewBox="0 0 300 124"><path d="${lpath}" class="ln"/>${ldots}</svg>
        <p class="note">Error keeps falling with more designs: new simulations are the surest way to improve it.</p>
      </article>

      <article class="card ai-phys rise" style="--i:8">
        <h3>Physics rules</h3>
        <p class="sub">Four rules of physics added to the training, compared over ${ps.pairs} pairs of runs.</p>
        <ul class="pairs">
          <li><span>Map error</span><s>${pct(ps.mach.off, 2)}</s><b>${pct(ps.mach.on, 2)}</b></li>
          <li><span>Gas law, worst 1%</span><s>${pct(ps.gas_p99.off, 2)}</s><b>${pct(ps.gas_p99.on, 2)}</b></li>
          <li><span>Air speed on the blade, worst 1%</span><s>${ps.wall_p99.off} m/s</s><b>${ps.wall_p99.on} m/s</b></li>
        </ul>
        <p class="note">Better in ${esc(ps.better_in)}. Accuracy gains are small; the bigger win is answers that obey physics 2–3× better.</p>
      </article>`;
}

/** Hover on the histogram shows how many cases sit in each bar. */
export function wireAIBoard(root) {
  const tip = root.querySelector('#aiTip');
  if (!tip) return;
  const base = tip.textContent;
  root.querySelectorAll('#aiHist .hb').forEach((b) => {
    b.onmouseenter = b.onfocus = () => (tip.textContent = b.dataset.tip);
    b.onmouseleave = b.onblur = () => (tip.textContent = base);
  });
}
