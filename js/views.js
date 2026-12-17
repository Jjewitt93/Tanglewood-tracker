'use strict';
/* ---------- derived values ---------- */
const person = id => ({...DEFAULT_PEOPLE[id], ...(data.people[id] || {})});
const other = who => WHO.find(w => w !== who);
function reindex(){
  EIDX = new Map();
  for (const [id, e] of Object.entries(data.entries)) {
    const k = e.who + '|' + e.date; let a = EIDX.get(k);
    if (!a) EIDX.set(k, a = []);
    a.push({id, ...e});
  }
  for (const a of EIDX.values()) a.sort((x, y) => (x.ts || 0) - (y.ts || 0));
}
const entriesOn = (who, date) => EIDX.get(who + '|' + date) || [];
function totals(list){ const t = {}; for (const n of NUTS) t[n] = 0; for (const e of list) for (const n of NUTS) t[n] += +e[n] || 0; return t; }
const dayOf = (who, date) => data.days[who + '_' + date] || {};
function dayScore(who, date){
  const p = person(who), es = entriesOn(who, date), t = totals(es), d = dayOf(who, date);
  const meals = new Set(es.map(e => e.meal));
  const c = {
    diary: ['breakfast','lunch','dinner'].every(m => meals.has(m)),
    kcal: es.length > 0 && t.kcal >= p.kcal * 0.9 && t.kcal <= p.kcal * 1.1,
    protein: es.length > 0 && t.protein >= p.protein - 0.5,
    steps: (d.steps || 0) >= p.steps,
    fibre: es.length > 0 && t.fibre >= p.fibre - 0.5,
    water: (d.water || 0) >= p.water
  };
  let pts = 0; for (const [k, , v] of CRIT) if (c[k]) pts += v;
  return {c, pts};
}
function weekStats(who, ws){
  const t = today(), days = [...Array(7)].map((_, i) => addDays(ws, i));
  const scores = days.map(d => d <= t ? dayScore(who, d) : null);
  const counts = {}; for (const [k] of CRIT) counts[k] = 0;
  let total = 0, elapsed = 0;
  for (const s of scores) if (s) { elapsed++; total += s.pts; for (const [k] of CRIT) if (s.c[k]) counts[k]++; }
  return {days, scores, counts, total, elapsed};
}
function streak(who){
  let d = today(), n = 0;
  if (!dayScore(who, d).c.diary) d = addDays(d, -1);
  while (n < 120 && dayScore(who, d).c.diary) { n++; d = addDays(d, -1); }
  return n;
}
const weightsOf = who => Object.entries(data.weights).filter(([, w]) => w.who === who).map(([id, w]) => ({id, ...w})).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
function foodItem(key){
  if (key[0] === 'b') { const f = COMMON[+key.slice(2)]; if (!f) return null;
    return {name:f[0], per:f[1], unit:f[2], label:f[3], nut:{kcal:f[4], protein:f[5], carbs:f[6], fat:f[7], fibre:f[8], sugar:f[9], satfat:f[10], salt:f[11]}}; }
  const f = data.foods[key.slice(2)]; if (!f) return null;
  const nut = {}; for (const n of NUTS) nut[n] = +f[n] || 0;
  return {name:f.name, per:+f.per || 1, unit:f.unit || 'serving', label:f.label || '', def:+f.def || 0, nut};
}
function recipeTotals(r){ const t = totals(r.items || []); const per = {}; const p = Math.max(+r.portions || 1, 0.01); for (const n of NUTS) per[n] = t[n] / p; return {total:t, per}; }
const isWeight = u => u === 'g' || u === 'ml';
function scaled(item, qty){ const f = isWeight(item.unit) ? qty / item.per : qty; const o = {}; for (const n of NUTS) o[n] = Math.round((item.nut[n] || 0) * f * 10) / 10; return o; }
function qtyLabel(item, qty){
  if (isWeight(item.unit)) return r1(qty) + ' ' + item.unit;
  if (item.unit === 'portion') return r1(qty) + (qty === 1 ? ' portion' : ' portions');
  return item.label ? r1(qty) + ' × ' + item.label : r1(qty) + (qty === 1 ? ' serving' : ' servings');
}
const basisText = it => (isWeight(it.unit) ? 'per ' + it.per + ' ' + it.unit : (it.label || (it.unit === 'portion' ? 'per portion' : 'per serving'))) + ' · ' + r0(it.nut.kcal) + ' kcal · ' + r1(it.nut.protein) + ' g protein';
const guessMeal = () => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snacks'; };

/* ---------- views ---------- */
function bar(val, target, mode){
  const pct = target > 0 ? Math.min(100, val / target * 100) : 0;
  const cls = mode === 'max' ? (val > target ? 'over' : '') : (val >= target - 0.5 ? 'hit' : '');
  return `<div class="bar ${cls}"><i style="width:${pct.toFixed(1)}%"></i></div>`;
}
function macroRow(label, val, target){
  return `<div class="macro"><b>${label}</b><span>${r0(val)} of ${r0(target)} g</span>${bar(val, target)}</div>`;
}
function chipRow(sc){ return `<div class="chips">${CRIT.map(([k, l, v]) => `<span class="chip ${sc.c[k] ? 'on' : ''}">${l} ${v}</span>`).join('')}</div>`; }

function viewToday(){
  const who = ui.who, p = person(who), d = today(), t = totals(entriesOn(who, d)), day = dayOf(who, d), sc = dayScore(who, d);
  const left = p.kcal - t.kcal, over = left < 0, frac = Math.max(0, Math.min(1, t.kcal / p.kcal)), C = 2 * Math.PI * 86;
  const o = other(who), op = person(o), ot = totals(entriesOn(o, d)), osc = dayScore(o, d);
  return `
  <section class="hero" aria-label="Calories today">
    <p class="eyebrow">${esc(nice(d))}</p>
    <div class="ring-wrap">
      <svg class="ring" viewBox="0 0 200 200" aria-hidden="true"><circle class="ring-bg" cx="100" cy="100" r="86"/><circle class="ring-fg ${over ? 'over' : ''}" cx="100" cy="100" r="86" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(1)}" transform="rotate(-90 100 100)"/></svg>
      <div class="ring-mid"><span class="big">${r0(Math.abs(left))}</span><span class="unit">kcal ${over ? 'over' : 'left'}</span></div>
    </div>
    <p class="muted small">${r0(t.kcal)} eaten of ${r0(p.kcal)} kcal</p>
  </section>
  <section class="card" aria-label="Macros today">
    ${macroRow('Protein', t.protein, p.protein)}${macroRow('Carbohydrates', t.carbs, p.carbs)}${macroRow('Fat', t.fat, p.fat)}${macroRow('Fibre', t.fibre, p.fibre)}
  </section>
  <div class="tiles">
    <button type="button" class="tile" data-act="steps"><h3>Steps</h3><span class="n">${r0(day.steps || 0)}</span><span class="muted small">of ${r0(p.steps)} · tap to enter</span>${bar(day.steps || 0, p.steps)}</button>
    <div class="tile"><h3>Water</h3><span class="n">${r1((day.water || 0) / 1000)} L</span><span class="muted small">of ${r1(p.water / 1000)} L</span>${bar(day.water || 0, p.water)}
      <div class="row"><button type="button" class="btn ghost sm" data-act="water" data-ml="-250" aria-label="Remove 250 millilitres">−</button><button type="button" class="btn sm grow" data-act="water" data-ml="250">+250 ml</button></div></div>
  </div>
  <section class="card" aria-label="Points today">
    <div class="row"><div class="grow"><h3>Today's points</h3></div><span><span class="score-n">${sc.pts}</span> <span class="muted">/ 100</span></span></div>
    ${chipRow(sc)}
  </section>
  <section class="card" aria-label="${esc(op.name)} today">
    <div class="row"><div class="grow"><h3>${esc(op.name)} today</h3></div><span class="pill">${osc.pts} pts</span></div>
    <div class="macro"><b>Calories</b><span>${r0(ot.kcal)} of ${r0(op.kcal)} kcal</span><div class="bar"><i style="width:${Math.min(100, ot.kcal / op.kcal * 100).toFixed(1)}%;background:var(--${o})"></i></div></div>
    <div class="macro"><b>Protein</b><span>${r0(ot.protein)} of ${r0(op.protein)} g</span><div class="bar"><i style="width:${Math.min(100, ot.protein / op.protein * 100).toFixed(1)}%;background:var(--${o})"></i></div></div>
  </section>`;
}

function viewDiary(){
  const who = ui.who, p = person(who), d = ui.date, es = entriesOn(who, d), t = totals(es), td = today();
  const head = d === td ? 'Today' : d === addDays(td, -1) ? 'Yesterday' : d === addDays(td, 1) ? 'Tomorrow' : nice(d, {weekday:'long'});
  const meals = MEALS.map(([k, l]) => {
    const list = es.filter(e => e.meal === k), mt = totals(list);
    return `<section class="card meal"><div class="row"><div class="grow"><h3>${l}</h3></div><span class="muted small">${list.length ? r0(mt.kcal) + ' kcal' : ''}</span><button type="button" class="btn ghost sm" data-act="add" data-meal="${k}" aria-label="Add to ${l}">Add</button></div>
      ${list.length ? `<ul>${list.map(e => `<li><button type="button" class="entry" data-act="entry" data-id="${esc(e.id)}"><span class="grow"><span class="name">${esc(e.name)}</span><br><span class="muted small">${esc(e.qtyLabel || '')}</span></span><span class="kc">${r0(e.kcal)} kcal<br><span class="muted small">${r0(e.protein)} g protein</span></span></button></li>`).join('')}</ul>` : `<p class="muted small">Nothing logged.</p>`}
    </section>`;
  }).join('');
  const rows = NUTS.map(n => {
    const unit = n === 'kcal' ? 'kcal' : 'g', v = n === 'salt' ? r1(t[n]) : r0(t[n]);
    const isMax = n in GUIDE_MAX, target = isMax ? GUIDE_MAX[n] : p[n];
    return `<span>${NUT_LABEL[n]}</span><span class="v ${isMax && t[n] > target ? 'warn' : ''}">${v} ${unit}</span><span class="t">${isMax ? 'guide max ' : 'target '}${r0(target)}</span>`;
  }).join('');
  return `
  <div class="datenav"><button type="button" class="icon-btn" data-act="day" data-n="-1" aria-label="Previous day"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg></button>
    <div class="mid"><strong>${esc(head)}</strong><span class="muted small">${esc(nice(d, {day:'numeric', month:'long', year:'numeric'}))}</span></div>
    <button type="button" class="icon-btn" data-act="day" data-n="1" aria-label="Next day"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l6 6-6 6"/></svg></button></div>
  ${meals}
  <section class="card" aria-label="Day totals"><h3>${esc(p.name)}'s day</h3><div class="tot">${rows}</div></section>`;
}

function viewRecipes(){
  const list = Object.entries(data.recipes).map(([id, r]) => ({id, ...r})).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return `
  <div class="row"><div class="grow"><h2>Shared recipes</h2><p class="muted small">Enter a meal once. Each of you logs your own portion.</p></div></div>
  ${list.length ? list.map(r => { const {per} = recipeTotals(r); return `<section class="card"><div class="row"><div class="grow"><b>${esc(r.name)}</b><br><span class="muted small">Makes ${r1(+r.portions || 1)} portions · ${r0(per.kcal)} kcal and ${r0(per.protein)} g protein each</span></div></div>
    <div class="row"><button type="button" class="btn sm grow" data-act="log-recipe" data-id="${esc(r.id)}">Log portions</button><button type="button" class="btn ghost sm" data-act="edit-recipe" data-id="${esc(r.id)}">Edit</button></div></section>`; }).join('')
    : `<section class="card"><p class="empty">No recipes yet. Add the meals you cook together, such as a chilli or a curry, and log portions all week without re-entering the ingredients.</p></section>`}
  <button type="button" class="btn" data-act="new-recipe">New recipe</button>`;
}

function viewTogether(){
  const ws = weekStart(today()), S = {jordan:weekStats('jordan', ws), laura:weekStats('laura', ws)};
  const P = {jordan:person('jordan'), laura:person('laura')};
  const lead = S.jordan.total === S.laura.total ? null : (S.jordan.total > S.laura.total ? 'jordan' : 'laura');
  const side = w => `<div class="side" style="--c:var(--${w})"><div class="row"><div class="grow"><h3>${esc(P[w].name)}</h3></div>${lead === w ? '<span class="pill good">Leading</span>' : (lead === null && S[w].total > 0 ? '<span class="pill">Level</span>' : '')}</div><span class="pts">${S[w].total}</span><span class="muted small">points this week</span><span class="muted small">${streak(w)}-day diary streak</span></div>`;
  const cats = CRIT.map(([k, l]) => `<span class="lab">${l}</span>` + WHO.map(w => `<div class="bar" style="--c:var(--${w})"><i style="width:${S[w].elapsed ? (S[w].counts[k] / S[w].elapsed * 100).toFixed(0) : 0}%"></i></div><span class="cnt">${S[w].counts[k]}/${S[w].elapsed}</span>`).join('')).join('');
  const td = today();
  const grid = `<span></span>` + S.jordan.days.map(d => `<span class="hd">${esc(nice(d, {weekday:'short'}).slice(0, 2))}</span>`).join('') +
    WHO.map(w => `<span class="nm" style="color:var(--${w})">${esc(P[w].name[0])}</span>` + S[w].days.map((d, i) => `<span class="cell ${d === td ? 'now' : ''} ${S[w].scores[i] ? '' : 'fut'}">${S[w].scores[i] ? S[w].scores[i].pts : '–'}</span>`).join('')).join('');
  const lw = addDays(ws, -7), L = {jordan:weekStats('jordan', lw).total, laura:weekStats('laura', lw).total};
  return `
  <div><h2>This week</h2><p class="muted small">${esc(nice(ws, {day:'numeric', month:'short'}))} to ${esc(nice(addDays(ws, 6), {day:'numeric', month:'short'}))} · up to 100 points a day</p></div>
  <div class="versus">${side('jordan')}${side('laura')}</div>
  <section class="card"><h3>Days each target was hit</h3><div class="duo">${cats}</div><p class="muted small"><span style="color:var(--jordan)">●</span> ${esc(P.jordan.name)} &nbsp; <span style="color:var(--laura)">●</span> ${esc(P.laura.name)}</p></section>
  <section class="card"><h3>Points by day</h3><div class="week">${grid}</div></section>
  ${L.jordan + L.laura > 0 ? `<section class="card"><h3>Last week</h3><p>${esc(P.jordan.name)} ${L.jordan} · ${esc(P.laura.name)} ${L.laura}</p></section>` : ''}
  <section class="card"><details><summary>How points work</summary><ul>
    <li>Diary complete (breakfast, lunch and dinner logged): 20</li><li>Calories within 10% of your own target: 25</li><li>Protein target reached: 25</li><li>Step target reached: 15</li><li>Fibre target reached: 10</li><li>Water target reached: 5</li>
    <li>No points for eating less, exercising more or losing weight faster.</li></ul></details></section>`;
}

function weightChart(pts, target){
  const W = 340, H = 190, L = 38, R = 14, T = 16, B = 26;
  const xs = pts.map(p => parseKey(p.date).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 3 * 864e5; x1 += 3 * 864e5; }
  const kgs = pts.map(p => +p.kg), dmin = Math.min(...kgs), dmax = Math.max(...kgs);
  let lo = Math.min(dmin, target), hi = Math.max(dmax, target);
  const padv = (hi - lo) * 0.14 || 1; lo -= padv; hi += padv;
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = k => T + (hi - k) / (hi - lo) * (H - T - B);
  const path = pts.map((p, i) => (i ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + Y(+p.kg).toFixed(1)).join(' ');
  const last = pts.length - 1, lx = X(xs[last]), ly = Y(kgs[last]);
  const area = path + ` L${lx.toFixed(1)} ${H - B} L${X(xs[0]).toFixed(1)} ${H - B} Z`;
  const ticks = dmax - dmin > 0.05 ? [dmax, dmin] : [dmax];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight over time, latest ${r1(kgs[last])} kg, target ${r1(target)} kg">
    ${ticks.map(k => `<line x1="${L}" x2="${W - R}" y1="${Y(k).toFixed(1)}" y2="${Y(k).toFixed(1)}" stroke="var(--line)"/><text x="${L - 6}" y="${(Y(k) + 4).toFixed(1)}" text-anchor="end">${r1(k)}</text>`).join('')}
    <line x1="${L}" x2="${W - R}" y1="${Y(target).toFixed(1)}" y2="${Y(target).toFixed(1)}" stroke="var(--good)" stroke-dasharray="4 4" stroke-width="1.5"/>
    <text x="${W - R}" y="${(Y(target) - 5).toFixed(1)}" text-anchor="end" style="fill:var(--good)">Target ${r1(target)} kg</text>
    ${pts.length > 1 ? `<path d="${area}" fill="var(--me)" opacity=".12"/><path d="${path}" fill="none" stroke="var(--me)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
    <circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="5" fill="var(--me)" stroke="var(--surface)" stroke-width="2"/>
    <text x="${L}" y="${H - 7}">${esc(nice(pts[0].date, {day:'numeric', month:'short'}))}</text>
    ${pts.length > 1 ? `<text x="${W - R}" y="${H - 7}" text-anchor="end">${esc(nice(pts[last].date, {day:'numeric', month:'short'}))}</text>` : ''}
  </svg>`;
}
function viewProgress(){
  const who = ui.who, p = person(who), ws = weightsOf(who), latest = ws[ws.length - 1];
  const span = {'1M':31, '3M':92, '1Y':366, 'All':1e5}[ui.range], cut = addDays(today(), -span);
  const shown = ws.filter(w => w.date >= cut);
  const cur = latest ? +latest.kg : p.startKg, change = cur - p.startKg, togo = cur - p.targetKg;
  let avg7 = null;
  if (latest) { const c7 = addDays(latest.date, -6), l7 = ws.filter(w => w.date >= c7); avg7 = l7.reduce((s, w) => s + +w.kg, 0) / l7.length; }
  const td = today(); let n = 0, k = 0, pr = 0, st = 0;
  for (let i = 0; i < 7; i++) { const d = addDays(td, -i), es = entriesOn(who, d); if (es.length) { const t = totals(es); n++; k += t.kcal; pr += t.protein; } st += dayOf(who, d).steps || 0; }
  return `
  <div class="row"><div class="grow"><h2>${esc(p.name)}'s weight</h2></div><button type="button" class="btn sm" data-act="weight">Log weight</button></div>
  <section class="card">
    <div class="stats">
      <div class="stat"><h3>Start</h3><span class="n">${r1(p.startKg)} kg</span></div>
      <div class="stat"><h3>Latest</h3><span class="n">${latest ? r1(cur) + ' kg' : '–'}</span></div>
      <div class="stat"><h3>Change</h3><span class="n">${latest ? (change > 0 ? '+' : change < 0 ? '−' : '') + r1(Math.abs(change)) + ' kg' : '–'}</span></div>
      <div class="stat"><h3>To target</h3><span class="n">${r1(Math.abs(togo))} kg</span></div>
    </div>
    ${avg7 !== null ? `<p class="muted small">7-day average ${r1(avg7)} kg · target ${r1(p.targetKg)} kg</p>` : ''}
    <div class="ranges" role="group" aria-label="Chart period">${['1M','3M','1Y','All'].map(r => `<button type="button" data-act="range" data-r="${r}" aria-pressed="${ui.range === r}">${r}</button>`).join('')}</div>
    ${shown.length ? weightChart(shown, p.targetKg) : `<p class="empty">${ws.length ? 'No weigh-ins in this period.' : 'No weigh-ins yet. Log your first to start the chart.'}</p>`}
  </section>
  <section class="card"><h3>Last 7 days</h3>
    <div class="stats"><div class="stat"><h3>Avg calories</h3><span class="n">${n ? r0(k / n) : '–'}</span></div><div class="stat"><h3>Avg protein</h3><span class="n">${n ? r0(pr / n) + ' g' : '–'}</span></div>
    <div class="stat"><h3>Avg steps</h3><span class="n">${r0(st / 7)}</span></div><div class="stat"><h3>Days logged</h3><span class="n">${n} of 7</span></div></div></section>
  ${ws.length ? `<section class="card"><h3>History</h3><ul class="list">${ws.slice().reverse().slice(0, 40).map(w => `<li class="entry" style="cursor:default"><span class="grow"><span class="name">${r1(+w.kg)} kg</span><br><span class="muted small">${esc(nice(w.date, {day:'numeric', month:'long', year:'numeric'}))}</span></span><button type="button" class="btn ghost sm" data-act="del-weight" data-id="${esc(w.id)}">Delete</button></li>`).join('')}</ul></section>` : ''}`;
}

const VIEWS = {today:viewToday, diary:viewDiary, recipes:viewRecipes, together:viewTogether, progress:viewProgress};
function render(){
  reindex();
  document.body.dataset.who = ui.who;
  document.querySelectorAll('.who button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.who === ui.who)); b.textContent = person(b.dataset.who).name; });
  document.querySelectorAll('.tabs a').forEach(a => { if (a.dataset.tab === ui.tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#fab').hidden = !(ui.tab === 'today' || ui.tab === 'diary');
  const st = $('#status'); let msg = '', bad = false;
  if (sync.mode === 'loading') msg = 'Loading your saved data…';
  else if (sync.mode === 'error') { msg = 'Your saved data could not be loaded. Check your connection, then reopen the tracker.'; bad = true; }
  else if (sync.mode === 'shared' && sync.note === 'offline') msg = 'No connection. What you see may be out of date.';
  renderAuth();
  st.hidden = !msg; st.textContent = msg; st.classList.toggle('bad', bad);
  $('#view').innerHTML = VIEWS[ui.tab]();
}
