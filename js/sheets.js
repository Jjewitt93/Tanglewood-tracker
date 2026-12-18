'use strict';
/* ---------- sheets ---------- */
const SHEETS = {};  /* extra sheets registered by other files */
const fv = id => { const el = document.getElementById(id); if (el) return el.type === 'checkbox' ? el.checked : el.value; return sheet && sheet.fields ? sheet.fields[id] : undefined; };
function openSheet(o){ sheet = {fields:{}, ...o}; renderSheet(); }
function closeSheet(){ stopScan(); sheet = null; $('#sheet').hidden = true; $('#scrim').hidden = true; }
const sheetHead = (title, back) => `<div class="sheet-head">${back ? `<button type="button" class="icon-btn" data-act="${back}" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg></button>` : ''}<h2 id="sheet-title">${esc(title)}</h2><button type="button" class="icon-btn" data-act="close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
const numField = (id, label, ph) => `<label class="f" for="${id}">${label}<input type="text" inputmode="decimal" id="${id}" autocomplete="off" placeholder="${ph || '0'}"></label>`;

function foodListHTML(){
  const q = String(fv('fd-q') || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const match = n => q.every(t => String(n).toLowerCase().includes(t));
  const mine = Object.entries(data.foods).filter(([, f]) => match(f.name)).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name))).map(([id]) => 'c:' + id);
  const built = COMMON.map((f, i) => match(f[0]) ? 'b:' + i : null).filter(Boolean);
  const row = key => { const it = foodItem(key); return `<button type="button" class="food" data-act="pick-food" data-key="${esc(key)}"><span class="grow"><span class="name">${esc(it.name)}</span><br><span class="muted small">${esc(basisText(it))}</span></span></button>`; };
  if (!mine.length && !built.length) return `<p class="muted small">None of your saved foods match.</p>`;
  return (mine.length ? `<h3>Your foods</h3><div>${mine.map(row).join('')}</div>` : '') + (built.length ? `<h3>Common foods, typical values</h3><div>${built.map(row).join('')}</div>` : '');
}
function sheetAdd(){
  const forRecipe = sheet.pickFor === 'recipe';
  const tabs = [['foods','Foods'], ...(forRecipe ? [] : [['recipes','Recipes']]), ['scan','Scan'], ['manual','Manual']];
  let body = '';
  if (sheet.tab === 'foods') body = `<label class="f" for="fd-q">Search foods<input type="text" id="fd-q" autocomplete="off" placeholder="bagels, Greek yoghurt, chicken…" enterkeyhint="search"></label><div id="fd-list">${foodListHTML()}</div><div id="fd-online">${onlineHTML()}</div>`;
  else if (sheet.tab === 'recipes') {
    const list = Object.entries(data.recipes).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
    body = (list.length ? `<div>${list.map(([id, r]) => { const {per} = recipeTotals(r); return `<button type="button" class="food" data-act="log-recipe" data-id="${esc(id)}"><span class="grow"><span class="name">${esc(r.name)}</span><br><span class="muted small">per portion · ${r0(per.kcal)} kcal · ${r0(per.protein)} g protein</span></span></button>`; }).join('')}</div>` : `<p class="empty">No shared recipes yet.</p>`) + `<button type="button" class="btn ghost" data-act="new-recipe">New recipe</button>`;
  } else if (sheet.tab === 'scan') {
    body = `<p class="muted small">Scan the barcode on the pack. Products come from Open Food Facts, a free public database, so check the numbers against the pack the first time.</p>
      <video id="sc-video" playsinline muted hidden></video>
      <p class="small" id="sc-status" role="status"></p>
      <button type="button" class="btn" id="sc-go" data-act="scan-start">Open camera</button>
      <label class="f" for="sc-photo">Or take a photo of the barcode<input type="file" id="sc-photo" accept="image/*" capture="environment"></label>
      <div class="row" style="align-items:flex-end"><label class="f grow" for="sc-code">Or type the number under it<input type="text" inputmode="numeric" id="sc-code" autocomplete="off" placeholder="5000159407236"></label><button type="button" class="btn ghost" data-act="scan-lookup">Look up</button></div>`;
  } else {
    body = `${sheet.estNote ? `<p class="note">${esc(sheet.estNote)}</p>` : ''}
      <label class="f" for="mn-name">Name<input type="text" id="mn-name" autocomplete="off" placeholder="Protein bar"></label>
      <label class="f" for="mn-serving">What the numbers cover<input type="text" id="mn-serving" autocomplete="off" placeholder="1 bar (60 g)"></label>
      <div class="grid2">${numField('mn-kcal', 'Calories (kcal)')}${numField('mn-protein', 'Protein (g)')}${numField('mn-carbs', 'Carbohydrates (g)')}${numField('mn-fat', 'Fat (g)')}${numField('mn-fibre', 'Fibre (g)')}${numField('mn-sugar', 'Sugar (g)')}${numField('mn-satfat', 'Saturated fat (g)')}${numField('mn-salt', 'Salt (g)')}</div>
      <label class="check" for="mn-save"><input type="checkbox" id="mn-save">Save to our foods for next time</label>
      <button type="button" class="btn" data-act="manual-next">Continue</button>`;
  }
  return sheetHead(forRecipe ? 'Add ingredient' : 'Log food', forRecipe ? 'back-recipe' : '') +
    `<div class="seg" role="group" aria-label="Ways to add">${tabs.map(([k, l]) => `<button type="button" data-act="add-tab" data-t="${k}" aria-pressed="${sheet.tab === k}">${l}</button>`).join('')}</div>${body}`;
}
/* The ways an amount can be given. g is how many grams (or ml) one unit is; tpl is how the amount reads in the diary. */
function unitsFor(it){
  if (it.unit === 'portion') return [{k:'portion', g:1, name:'portions', tpl:'{q} portion{s}'}];
  if (!isWeight(it.unit)) return [{k:'each', g:1, name:'servings', tpl:it.label ? '{q} × ' + it.label : '{q} serving{s}'}];
  const b = it.unit, us = [];
  if (it.def > 0) { const sl = /\d/.test(it.servingLabel || '') ? it.servingLabel : (it.servingLabel ? it.servingLabel + ' (' + it.def + ' ' + b + ')' : it.def + ' ' + b + ' serving'); us.push({k:'serving', g:it.def, name:sl, tpl:'{q} × ' + sl}); }
  us.push({k:b, g:1, name:b === 'ml' ? 'Millilitres' : 'Grams', tpl:'{q} ' + b});
  us.push({k:'tbsp', g:15, name:'Tablespoons (about 15 ' + b + ' each)', tpl:'{q} tbsp'});
  us.push({k:'tsp', g:5, name:'Teaspoons (about 5 ' + b + ' each)', tpl:'{q} tsp'});
  return us;
}
const fmtQty = (tpl, q) => String(tpl).replace('{q}', r1(q)).replace('{s}', q === 1 ? '' : 's');
function curUnit(){ const us = unitsFor(sheet.item), k = fv('po-unit'); return us.find(u => u.k === k) || us[0]; }
const unitWord = u => u.k === 'serving' || u.k === 'each' ? 'servings' : u.k === 'portion' ? 'portions' : u.k;
const unitDefault = (it, u) => u.k === 'g' || u.k === 'ml' ? it.per : 1;
function previewText(item, amount){ if (!(amount > 0)) return 'Leave empty to skip'; const s = scaled(item, amount); return r0(s.kcal) + ' kcal · ' + r1(s.protein) + ' g protein'; }
function sheetPortion(){
  const it = sheet.item, us = unitsFor(it), u = us.find(x => x.k === sheet.fields['po-unit']) || us[0], word = unitWord(u);
  const pick = us.length > 1 ? `<label class="f" for="po-unit">Measure in<select id="po-unit">${us.map(x => `<option value="${esc(x.k)}">${esc(x.name)}</option>`).join('')}</select></label>` : '';
  if (sheet.pickFor === 'recipe') return sheetHead(it.name, 'back-add') + `<p class="muted small">${esc(basisText(it))}</p>${pick}
    <label class="f" for="po-q-one">Amount in the whole recipe (${esc(word)})<input type="text" inputmode="decimal" id="po-q-one" autocomplete="off"></label><p class="small muted" id="po-p-one"></p>
    <button type="button" class="btn" data-act="save-ingredient">Add to recipe</button>`;
  return sheetHead(it.name, 'back-add') + `<p class="muted small">${esc(basisText(it))}</p>
    <div class="grid2"><label class="f" for="po-meal">Meal<select id="po-meal">${MEALS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="f" for="po-date">Day<input type="date" id="po-date"></label></div>${pick}
    <div class="grid2">${WHO.map(w => `<div><label class="f" for="po-q-${w}">${esc(person(w).name)} (${esc(word)})<input type="text" inputmode="decimal" id="po-q-${w}" autocomplete="off" placeholder="–"></label><p class="small muted" id="po-p-${w}"></p></div>`).join('')}</div>
    <button type="button" class="btn" data-act="save-entry">Add to diary</button>`;
}
function updatePreviews(){
  if (!sheet || sheet.view !== 'portion') return;
  const u = curUnit();
  for (const k of ['one', ...WHO]) { const el = document.getElementById('po-p-' + k); if (el) el.textContent = previewText(sheet.item, num(fv('po-q-' + k)) * u.g); }
}
/* switching between grams, servings and spoons starts the amount again in the new measure */
function unitChanged(){
  if (!sheet || sheet.view !== 'portion') return;
  const u = curUnit(), d = String(unitDefault(sheet.item, u));
  for (const k of ['po-q-one', 'po-q-jordan', 'po-q-laura']) delete sheet.fields[k];
  sheet.fields['po-unit'] = u.k; sheet.fields[sheet.pickFor === 'recipe' ? 'po-q-one' : 'po-q-' + ui.who] = d;
  renderSheet();
}
function sheetRecipe(){
  const d = sheet.draft, t = totals(d.items), p = Math.max(num(fv('rc-portions')) || 1, 0.01);
  return sheetHead(sheet.id ? 'Edit recipe' : 'New recipe') + `
    <label class="f" for="rc-name">Recipe name<input type="text" id="rc-name" autocomplete="off" placeholder="Turkey chilli"></label>
    <label class="f" for="rc-portions">Portions it makes<input type="text" inputmode="decimal" id="rc-portions" autocomplete="off" placeholder="4"></label>
    <label class="f" for="rc-extras">Other things to buy for it (herbs, spices, tins), separated by commas<textarea id="rc-extras" placeholder="Cumin, paprika, chopped tomatoes"></textarea></label>
    <section class="card"><h3>Ingredients</h3>
      ${d.items.length ? `<ul class="list">${d.items.map((it, i) => `<li class="entry" style="cursor:default"><span class="grow"><span class="name">${esc(it.name)}</span><br><span class="muted small">${esc(it.qtyLabel)} · ${r0(it.kcal)} kcal</span></span><button type="button" class="btn ghost sm" data-act="rc-remove" data-i="${i}">Remove</button></li>`).join('')}</ul>` : `<p class="muted small">No ingredients yet.</p>`}
      <button type="button" class="btn ghost" data-act="rc-add">Add ingredient</button></section>
    <p class="note" id="rc-sum">Whole recipe ${r0(t.kcal)} kcal · each portion ${r0(t.kcal / p)} kcal and ${r0(t.protein / p)} g protein</p>
    <button type="button" class="btn" data-act="rc-save">Save recipe</button>
    ${sheet.id ? `<button type="button" class="btn danger" data-act="rc-delete">Delete recipe</button>` : ''}`;
}
function sheetEntry(){
  const e = data.entries[sheet.id]; if (!e) return sheetHead('Entry') + `<p class="empty">This entry has been removed.</p>`;
  const o = other(e.who), canQty = e.qty > 0 && !!e.ql;
  const hint = canQty ? String(e.ql).replace('{q}', '').replace('{s}', 's').trim() : '';
  return sheetHead(e.name) + `<p class="muted small">${esc(person(e.who).name)}'s diary · ${esc(e.qtyLabel || '')}</p>
    <div class="grid2"><label class="f" for="en-meal">Meal<select id="en-meal">${MEALS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <label class="f" for="en-date">Day<input type="date" id="en-date"></label></div>
    ${canQty ? `<label class="f" for="en-qty">Amount (${esc(hint)})<input type="text" inputmode="decimal" id="en-qty" autocomplete="off"></label>` : '<p class="muted small">To change the amount of this one, delete it and log it again.</p>'}
    <button type="button" class="btn" data-act="save-entry-edit">Save changes</button>
    <section class="card"><div class="tot">${NUTS.map(n => `<span>${NUT_LABEL[n]}</span><span class="v">${n === 'kcal' ? r0(e[n] || 0) + ' kcal' : r1(e[n] || 0) + ' g'}</span><span></span>`).join('')}</div></section>
    <button type="button" class="btn ghost" data-act="copy-entry">Copy to ${esc(person(o).name)}'s diary</button>
    <button type="button" class="btn danger" data-act="del-entry">Delete entry</button>`;
}
function sheetSettings(){
  const p = person(ui.who);
  return sheetHead(p.name + "'s targets") + `
    <div class="grid2">${numField('tg-kcal', 'Calories (kcal)')}${numField('tg-protein', 'Protein (g)')}${numField('tg-carbs', 'Carbohydrates (g)')}${numField('tg-fat', 'Fat (g)')}${numField('tg-fibre', 'Fibre (g)')}${numField('tg-steps', 'Steps')}${numField('tg-water', 'Water (ml)')}<span></span>${numField('tg-startKg', 'Start weight (kg)')}${numField('tg-targetKg', 'Target weight (kg)')}</div>
    <button type="button" class="btn" data-act="save-settings">Save targets</button>
    <p class="note">Everything you log appears on both phones. Switch between Jordan and Laura at the top to change the other set of targets.</p>
    <p class="muted small">Signed in as ${esc(sync.email)}</p>
    <button type="button" class="btn ghost" data-act="signout">Sign out</button>`;
}
function renderSheet(){
  if (!sheet) return;
  const el = $('#sheet');
  if (sheet.view === 'add') el.innerHTML = sheetAdd();
  else if (sheet.view === 'portion') el.innerHTML = sheetPortion();
  else if (sheet.view === 'recipe') el.innerHTML = sheetRecipe();
  else if (sheet.view === 'entry') el.innerHTML = sheetEntry();
  else if (sheet.view === 'settings') el.innerHTML = sheetSettings();
  else if (sheet.view === 'weight') el.innerHTML = sheetHead('Log weight') + `<div class="grid2">${numField('wt-kg', ui.who === 'jordan' ? "Jordan's weight (kg)" : "Laura's weight (kg)", '0.0')}<label class="f" for="wt-date">Day<input type="date" id="wt-date"></label></div><button type="button" class="btn" data-act="save-weight">Save weight</button>`;
  else if (sheet.view === 'steps') el.innerHTML = sheetHead('Steps today') + numField('st-steps', 'Steps so far today', '0') + `<button type="button" class="btn" data-act="save-steps">Save steps</button>`;
  else if (SHEETS[sheet.view]) el.innerHTML = SHEETS[sheet.view]();
  el.classList.toggle('tall', sheet.view === 'add');
  for (const [id, v] of Object.entries(sheet.fields)) { const f = document.getElementById(id); if (f && f.type !== 'file') { if (f.type === 'checkbox') f.checked = !!v; else f.value = v; } }
  el.hidden = false; $('#scrim').hidden = false; el.scrollTop = 0;
  updatePreviews();
}
function toPortion(item, extra){
  stopScan(); sheet.view = 'portion'; sheet.item = item; Object.assign(sheet, extra || {});
  const u = unitsFor(item)[0], d = String(unitDefault(item, u));
  for (const k of ['po-q-one', 'po-q-jordan', 'po-q-laura']) delete sheet.fields[k];
  sheet.fields['po-unit'] = u.k;
  if (sheet.pickFor === 'recipe') sheet.fields['po-q-one'] = d;
  else { sheet.fields['po-q-' + ui.who] = d; sheet.fields['po-meal'] = sheet.meal || guessMeal(); sheet.fields['po-date'] = sheet.date || today(); }
  renderSheet();
}
function recalcRecipeSum(){
  const el = $('#rc-sum'); if (!el || !sheet || sheet.view !== 'recipe') return;
  const t = totals(sheet.draft.items), p = Math.max(num(fv('rc-portions')) || 1, 0.01);
  el.textContent = `Whole recipe ${r0(t.kcal)} kcal · each portion ${r0(t.kcal / p)} kcal and ${r0(t.protein / p)} g protein`;
}
