// Two more ways to get around, besides the 3D:
//   Search   (Ctrl+K or /): type a machine id, a kind of machine, a dashboard view or a setting, Enter goes there.
//   Machines (L): every machine on the sample sites in one sortable table, with its model status; a row opens it.
// main.js gives each of them a list of items and a function that opens an item.

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STATUS = { live: 'Live model', dev: 'In development', coming: 'Coming' };
const dot = (st) => `<i class="sdot st-${st || 'none'}"></i>`;

// ================================================================ search
/** items: [{ group, title, sub, st?, keys, hint?, run() }] (group = 'Machines' | 'Kinds of machine' | 'Dashboard' | 'Do') */
export function createSearch({ el, getItems, onOpenChange = () => {} }) {
  el.innerHTML = `
    <div class="find-c" role="dialog" aria-label="Search">
      <div class="find-in"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
        <input id="findQ" type="text" placeholder="Search machines, kinds, views…" autocomplete="off" spellcheck="false" aria-label="Search">
        <kbd>Esc</kbd></div>
      <div class="find-list" id="findList" role="listbox"></div>
      <div class="find-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Ctrl</kbd><kbd>K</kbd> or <kbd>/</kbd> search any time</span></div>
    </div>`;
  const q = el.querySelector('#findQ'), list = el.querySelector('#findList');
  let items = [], shown = [], sel = 0;

  const ORDER = ['Machines', 'Kinds of machine', 'Dashboard', 'Do'];
  function filter() {
    const words = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const score = (it) => {
      const hay = it.keys;
      if (!words.every((w) => hay.includes(w))) return -1;
      return words.reduce((s, w) => s + (it.title.toLowerCase().startsWith(w) ? 3 : hay.indexOf(w) < 12 ? 1 : 0), 0);
    };
    const hits = items.map((it) => ({ it, s: score(it) })).filter((x) => x.s >= 0);
    hits.sort((a, b) => ORDER.indexOf(a.it.group) - ORDER.indexOf(b.it.group) || b.s - a.s);
    // with nothing typed, keep the list short: a few of each group
    const cap = { Machines: words.length ? 12 : 6, 'Kinds of machine': words.length ? 12 : 5, Dashboard: 6, Do: 8 };
    const per = {};
    shown = hits.filter((x) => (per[x.it.group] = (per[x.it.group] || 0) + 1) <= cap[x.it.group]).map((x) => x.it);
    sel = 0;
    render();
  }
  function render() {
    if (!shown.length) { list.innerHTML = `<p class="find-none">Nothing found for “${esc(q.value)}”.</p>`; return; }
    let g = '', html = '';
    shown.forEach((it, i) => {
      if (it.group !== g) { g = it.group; html += `<h5>${esc(g)}</h5>`; }
      html += `<button class="find-row${i === sel ? ' on' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}">
        ${it.st !== undefined ? dot(it.st) : `<i class="sdot st-none"></i>`}<span><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>
        ${it.hint ? `<em>${esc(it.hint)}</em>` : ''}</button>`;
    });
    list.innerHTML = html;
    list.querySelectorAll('.find-row').forEach((b) => {
      b.onclick = () => pick(+b.dataset.i);
      b.onmousemove = () => { if (sel !== +b.dataset.i) { sel = +b.dataset.i; mark(); } };
    });
  }
  function mark() {
    list.querySelectorAll('.find-row').forEach((b) => { const on = +b.dataset.i === sel; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    list.querySelector('.find-row.on')?.scrollIntoView({ block: 'nearest' });
  }
  function pick(i) { const it = shown[i]; if (!it) return; close(); it.run(); }

  q.oninput = filter;
  q.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    e.stopPropagation();
  };
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });

  function open() {
    items = getItems();
    el.hidden = false; q.value = ''; filter();
    requestAnimationFrame(() => { el.classList.add('in'); q.focus(); });
    onOpenChange(true);
  }
  function close() {
    if (el.hidden) return;
    el.classList.remove('in'); el.hidden = true; onOpenChange(false);
  }
  return { open, close, get isOpen() { return !el.hidden; } };
}

// ================================================================ machine table
/** rows: [{ id, name, kind, kindName, where, site, here, st, question, err, run() }] */
export function createTable({ el, getRows, siteName, onOpenChange = () => {} }) {
  let rows = [], sort = { key: 'st', dir: 1 }, filt = { st: 'all', scope: 'here', text: '' };
  const COLS = [['id', 'Machine'], ['kindName', 'Kind'], ['where', 'Where'], ['st', 'Model'], ['question', 'What the model answers'], ['err', 'Tested error']];
  el.innerHTML = `
    <div class="tbl-c">
      <header class="tbl-head">
        <div><div class="eyebrow"><span class="num" id="tblCount"></span><span class="rule"></span><span>Machines</span></div>
          <h2>Every machine, one list</h2></div>
        <button class="icon tbl-x" id="tblClose" aria-label="Close the list"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </header>
      <div class="tbl-bar">
        <div class="seg-pick" id="tblSt" role="group" aria-label="Model status">
          <button data-st="all" aria-pressed="true">All</button><button data-st="live" aria-pressed="false">${dot('live')}Live model</button>
          <button data-st="dev" aria-pressed="false">${dot('dev')}In development</button><button data-st="coming" aria-pressed="false">${dot('coming')}Coming</button></div>
        <div class="seg-pick" id="tblScope" role="group" aria-label="Sites">
          <button data-scope="here" aria-pressed="true">${esc(siteName)}</button><button data-scope="all" aria-pressed="false">All sites</button></div>
        <label class="tbl-q"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="tblQ" type="text" placeholder="Filter by name, id or place" aria-label="Filter"></label>
      </div>
      <div class="card tbl-card"><table class="mtable">
        <thead><tr>${COLS.map(([k, l]) => `<th scope="col"><button data-sort="${k}">${esc(l)}<i></i></button></th>`).join('')}<th></th></tr></thead>
        <tbody id="tblBody"></tbody></table>
        <p class="tbl-none" id="tblNone" hidden>No machine matches.</p></div>
      <p class="tbl-foot">Tested error = how far the model's air-speed map was from the simulation on this machine's blade, which the model never saw in training. Only the compressors have a model today.</p>
    </div>`;
  const body = el.querySelector('#tblBody');
  const stRank = { live: 0, dev: 1, coming: 2 };

  function render() {
    const words = filt.text.toLowerCase().split(/\s+/).filter(Boolean);
    let list = rows.filter((r) => (filt.st === 'all' || r.st === filt.st) && (filt.scope === 'all' || r.here)
      && words.every((w) => `${r.id} ${r.name} ${r.kindName} ${r.where} ${r.site}`.toLowerCase().includes(w)));
    const val = (r) => (sort.key === 'st' ? stRank[r.st] * 1000 + (r.err ?? 99) : sort.key === 'err' ? r.err ?? 1e9 : String(r[sort.key]).toLowerCase());
    list.sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : a.id.localeCompare(b.id)) * sort.dir);
    el.querySelector('#tblCount').textContent = `${list.length} of ${rows.filter((r) => filt.scope === 'all' || r.here).length}`;
    el.querySelector('#tblNone').hidden = list.length > 0;
    body.innerHTML = list.map((r, i) => `<tr data-i="${rows.indexOf(r)}" tabindex="0">
      <td><b>${esc(r.id)}</b><small>${esc(r.name)}</small></td>
      <td>${esc(r.kindName)}</td>
      <td>${esc(r.where)}${r.here ? '' : `<small>${esc(r.site)}</small>`}</td>
      <td><span class="st-chip st-${r.st}">${dot(r.st)}${STATUS[r.st]}</span></td>
      <td class="qa">${esc(r.question)}</td>
      <td class="num">${r.err != null ? `<b>${r.err.toFixed(1)}%</b><small>tested</small>` : '<span class="dim">—</span>'}</td>
      <td class="go"><span>Open →</span></td></tr>`).join('');
    body.querySelectorAll('tr').forEach((tr) => {
      const go = () => { const r = rows[+tr.dataset.i]; close(); r.run(); };
      tr.onclick = go; tr.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    });
    el.querySelectorAll('[data-sort]').forEach((b) => { b.parentElement.setAttribute('aria-sort', b.dataset.sort === sort.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'); });
  }
  const press = (grp, attr, v) => el.querySelectorAll(`${grp} button`).forEach((b) => b.setAttribute('aria-pressed', b.dataset[attr] === v));
  el.querySelectorAll('#tblSt button').forEach((b) => (b.onclick = () => { filt.st = b.dataset.st; press('#tblSt', 'st', filt.st); render(); }));
  el.querySelectorAll('#tblScope button').forEach((b) => (b.onclick = () => { filt.scope = b.dataset.scope; press('#tblScope', 'scope', filt.scope); render(); }));
  el.querySelector('#tblQ').oninput = (e) => { filt.text = e.target.value; render(); };
  el.querySelector('#tblQ').onkeydown = (e) => { if (e.key === 'Escape') close(); e.stopPropagation(); };
  el.querySelectorAll('[data-sort]').forEach((b) => (b.onclick = () => { sort = { key: b.dataset.sort, dir: sort.key === b.dataset.sort ? -sort.dir : 1 }; render(); }));
  el.querySelector('#tblClose').onclick = () => close();

  function open() {
    rows = getRows();
    el.hidden = false; render();
    requestAnimationFrame(() => el.classList.add('in'));
    onOpenChange(true);
  }
  function close() {
    if (el.hidden) return;
    el.classList.remove('in'); el.hidden = true; onOpenChange(false);
  }
  return { open, close, get isOpen() { return !el.hidden; } };
}
