'use strict';
/* ---------- meal plan, shopping list and store cupboard ---------- */
HAS_DAY.plan = 1;
const PLAN_SLOTS = [['breakfast','Breakfast'],['lunch','Dinner'],['dinner','Tea']];
const slotName = k => (PLAN_SLOTS.find(s => s[0] === k) || ['', ''])[1];
/* names are compared word by word, ignoring case, brackets and simple plurals */
const nameWords = s => String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => w.length > 3 ? w.replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/s$/, '') : w);
const nameKey = s => nameWords(s).join(' ');
const shopName = s => String(s || '').replace(/,\s*(cooked|raw|boiled|baked|dry|drained|canned, drained)$/i, '').trim();
function inCupboard(name){
  const a = nameWords(name); if (!a.length) return false;
  return Object.values(data.cupboard).some(c => { const b = nameWords(c.name); return b.length && (b.every(w => a.includes(w)) || a.every(w => b.includes(w))); });
}
function weekLabel(ws){
  const tw = weekStart(today());
  return ws === tw ? 'This week' : ws === addDays(tw, 7) ? 'Next week' : ws === addDays(tw, -7) ? 'Last week' : 'Week of ' + nice(ws, {day:'numeric', month:'short'});
}
const chevron = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

function planPane(){
  const ws = ui.planWeek, td = today();
  const days = [...Array(7)].map((_, i) => addDays(ws, i)).map(d => {
    const wd = parseKey(d).getDay(), weekend = wd === 0 || wd === 6;
    const rows = PLAN_SLOTS.filter(([k]) => k !== 'breakfast' || weekend || data.plan[d + '_breakfast']).map(([k, l]) => {
      const p = data.plan[d + '_' + k];
      return `<button type="button" class="slot" data-act="slot" data-date="${d}" data-slot="${k}"><span class="sl">${l}</span><span class="grow">${p ? `<span class="name">${esc(p.text)}</span>${p.who && p.who !== 'both' ? ` <span class="pill">${esc(person(p.who).name)} only</span>` : ''}${p.recipeId && data.recipes[p.recipeId] ? ' <span class="pill good">recipe</span>' : ''}` : '<span class="muted">Add</span>'}</span></button>`;
    }).join('');
    return `<section class="card day ${d === td ? 'now' : ''}"><h3>${esc(nice(d, {weekday:'long', day:'numeric', month:'short'}))}${d === td ? ' · today' : ''}</h3><div>${rows}</div></section>`;
  }).join('');
  return `
  <div class="datenav"><button type="button" class="icon-btn" data-act="plan-week" data-n="-1" aria-label="Previous week">${chevron('M14 6l-6 6 6 6')}</button>
    <div class="mid"><strong>${esc(weekLabel(ws))}</strong><span class="muted small">${esc(nice(ws, {day:'numeric', month:'short'}))} to ${esc(nice(addDays(ws, 6), {day:'numeric', month:'short'}))}</span></div>
    <button type="button" class="icon-btn" data-act="plan-week" data-n="1" aria-label="Next week">${chevron('M10 6l6 6-6 6')}</button></div>
  ${days}
  <button type="button" class="btn" data-act="shop-from-plan">Add this week's ingredients to the shopping list</button>`;
}
function shopPane(){
  const list = Object.entries(data.shop).map(([id, s]) => ({id, ...s})).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.ts || 0) - (b.ts || 0));
  const left = list.filter(s => !s.done).length;
  return `
  <div class="row"><div class="grow"><h2>Shopping list</h2><p class="muted small">${list.length ? left + ' to get' : 'Shared between both phones.'}</p></div><button type="button" class="btn sm" data-act="bulk" data-target="shop">Add items</button></div>
  ${list.length ? `<section class="card"><ul class="list">${list.map(s => `<li><button type="button" class="tick ${s.done ? 'done' : ''}" data-act="shop-toggle" data-id="${esc(s.id)}" aria-pressed="${!!s.done}"><span class="box" aria-hidden="true"></span><span class="grow"><span class="name">${esc(s.name)}</span>${s.detail || s.for ? `<br><span class="muted small">${esc([s.detail, s.for ? 'for ' + s.for : ''].filter(Boolean).join(' · '))}</span>` : ''}</span></button></li>`).join('')}</ul></section>` : `<section class="card"><p class="empty">Nothing on the list. Add items yourself, or pull in the ingredients for the meals you have planned.</p></section>`}
  <button type="button" class="btn ghost" data-act="shop-from-plan">Add ingredients from the plan for ${esc(weekLabel(ui.planWeek).toLowerCase())}</button>
  ${list.some(s => s.done) ? '<button type="button" class="btn ghost" data-act="shop-clear">Clear ticked items</button>' : ''}`;
}
function cupboardPane(){
  const list = Object.entries(data.cupboard).map(([id, c]) => ({id, ...c})).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return `
  <div class="row"><div class="grow"><h2>Store cupboard</h2><p class="muted small">Things you always have in. They are left off the shopping list.</p></div><button type="button" class="btn sm" data-act="bulk" data-target="cupboard">Add items</button></div>
  ${list.length ? `<section class="card"><ul class="list">${list.map(c => `<li class="entry" style="cursor:default"><span class="grow"><span class="name">${esc(c.name)}</span></span><button type="button" class="btn ghost sm" data-act="cup-remove" data-id="${esc(c.id)}">Remove</button></li>`).join('')}</ul></section>` : `<section class="card"><p class="empty">Nothing here yet. Add your herbs, spices, oils and other staples, several at a time.</p></section>`}`;
}
function viewMeals(){
  const t = ui.mealsTab, tabs = [['plan','Plan'],['shop','Shopping'],['cupboard','Cupboard'],['recipes','Recipes']];
  return `<div class="seg" role="group" aria-label="Meals sections">${tabs.map(([k, l]) => `<button type="button" data-act="meals-tab" data-t="${k}" aria-pressed="${t === k}">${l}</button>`).join('')}</div>` +
    (t === 'shop' ? shopPane() : t === 'cupboard' ? cupboardPane() : t === 'recipes' ? viewRecipes() : planPane());
}
VIEWS.recipes = viewMeals;

SHEETS.slot = function(){
  const d = sheet.date, k = sheet.slot, p = data.plan[d + '_' + k];
  const recs = Object.entries(data.recipes).sort((a, b) => String(a[1].name).localeCompare(String(b[1].name)));
  return sheetHead(nice(d, {weekday:'long'}) + ' ' + slotName(k).toLowerCase()) + `
    <label class="f" for="sl-text">What are you having?<input type="text" id="sl-text" autocomplete="off" placeholder="Leftover mustard chicken"></label>
    <label class="f" for="sl-who">Who is it for?<select id="sl-who"><option value="both">Both of us</option>${WHO.map(w => `<option value="${w}">${esc(person(w).name)} only</option>`).join('')}</select></label>
    <button type="button" class="btn" data-act="slot-save">Save</button>
    ${p && p.recipeId && data.recipes[p.recipeId] ? '<button type="button" class="btn ghost" data-act="slot-log">Log portions to the diary</button>' : ''}
    ${p ? '<button type="button" class="btn danger" data-act="slot-clear">Clear this meal</button>' : ''}
    ${recs.length ? `<h3>Or pick one of your recipes</h3><div>${recs.map(([id, r]) => `<button type="button" class="food" data-act="slot-pick" data-id="${esc(id)}"><span class="grow"><span class="name">${esc(r.name)}</span></span></button>`).join('')}</div>` : '<p class="muted small">Recipes you save appear here to pick from. Their ingredients can then go straight onto the shopping list.</p>'}`;
};
SHEETS.bulk = function(){
  const cup = sheet.target === 'cupboard';
  return sheetHead(cup ? 'Add to store cupboard' : 'Add to shopping list') + `
    <label class="f" for="bk-text">One item per line, or separated by commas<textarea id="bk-text" placeholder="${cup ? 'Cumin\nPaprika\nOlive oil' : 'Butter\nTeabags'}"></textarea></label>
    <button type="button" class="btn" data-act="bulk-save">Add</button>`;
};

const MEAL_ACT = {
  'meals-tab'(d){ ui.mealsTab = d.t; render(); $('#view').scrollTop = 0; },
  'plan-week'(d){ ui.planWeek = addDays(ui.planWeek, 7 * +d.n); render(); },
  slot(d){
    const p = data.plan[d.date + '_' + d.slot];
    openSheet({view:'slot', date:d.date, slot:d.slot});
    if (p) { sheet.fields['sl-text'] = p.text; sheet.fields['sl-who'] = p.who || 'both'; renderSheet(); }
  },
  'slot-pick'(d){ const r = data.recipes[d.id]; if (!r) return; sheet.fields['sl-text'] = r.name; sheet.fields['sl-who'] = fv('sl-who') || 'both'; renderSheet(); },
  'slot-save'(){
    const text = String(fv('sl-text') || '').trim().slice(0, 120); if (!text) { toast('Type what you are having, or pick a recipe.'); return; }
    const match = Object.entries(data.recipes).find(([, r]) => nameKey(r.name) === nameKey(text));
    if (put('plan', sheet.date + '_' + sheet.slot, {date:sheet.date, slot:sheet.slot, text, who:fv('sl-who') || 'both', recipeId:match ? match[0] : '', ts:Date.now()})) closeSheet();
  },
  'slot-clear'(){ const id = sheet.date + '_' + sheet.slot; closeSheet(); removeWithUndo('plan', id, 'Planned meal'); },
  'slot-log'(){
    const p = data.plan[sheet.date + '_' + sheet.slot], r = p && data.recipes[p.recipeId]; if (!r) return;
    const date = sheet.date, meal = sheet.slot;
    openSheet({view:'add', tab:'recipes', meal, date});
    toPortion({name:r.name, per:1, unit:'portion', label:'', nut:recipeTotals(r).per});
  },
  bulk(d){ openSheet({view:'bulk', target:d.target === 'cupboard' ? 'cupboard' : 'shop'}); },
  'bulk-save'(){
    const col = sheet.target === 'cupboard' ? 'cupboard' : 'shop';
    const names = String(fv('bk-text') || '').split(/[\n,;]+/).map(s => s.replace(/^[\s\-•*]+/, '').replace(/^\d+[.)]\s+/, '').trim().slice(0, 80)).filter(Boolean);
    if (!names.length) { toast('Type at least one item.'); return; }
    if (!writable()) { toast('Still loading your saved data. Try again in a moment.'); return; }
    const have = new Set(Object.values(data[col]).filter(x => col === 'cupboard' || !x.done).map(x => nameKey(x.name)));
    let added = 0, ts = Date.now();
    for (const name of names) { const key = nameKey(name); if (!key || have.has(key)) continue; have.add(key); put(col, newId(), col === 'shop' ? {name, detail:'', for:'', done:false, ts:ts++} : {name, ts:ts++}); added++; }
    closeSheet(); toast(added ? added + (added === 1 ? ' item added' : ' items added') : 'Those are already on the list');
  },
  'shop-toggle'(d){ const s = data.shop[d.id]; if (s) put('shop', d.id, {...s, done:!s.done}); },
  'shop-clear'(){
    const old = Object.entries(data.shop).filter(([, s]) => s.done); if (!old.length) { toast('Nothing is ticked yet.'); return; }
    if (!writable()) { toast('Still loading your saved data. Try again in a moment.'); return; }
    for (const [id] of old) del('shop', id);
    toast(old.length + (old.length === 1 ? ' ticked item cleared' : ' ticked items cleared'), () => { for (const [id, s] of old) put('shop', id, s); });
  },
  'shop-from-plan'(){
    const ws = ui.planWeek, want = new Map(), used = new Set(); let planned = 0;
    for (let i = 0; i < 7; i++) for (const [k] of PLAN_SLOTS) {
      const p = data.plan[addDays(ws, i) + '_' + k]; if (!p) continue; planned++;
      const r = p.recipeId && data.recipes[p.recipeId]; if (!r || used.has(p.recipeId)) continue; used.add(p.recipeId);
      const lines = [...(r.items || []).map(it => [shopName(it.name), it.qtyLabel || '']), ...(r.extras || []).map(x => [String(x), ''])];
      for (const [name, detail] of lines) { const key = nameKey(name); if (!key) continue; const w = want.get(key) || {name, details:[], for:[]}; if (detail) w.details.push(detail); if (!w.for.includes(r.name)) w.for.push(r.name); want.set(key, w); }
    }
    if (!want.size) { toast(planned ? 'None of the meals planned that week are saved recipes yet.' : 'Nothing is planned for that week yet.'); return; }
    if (!writable()) { toast('Still loading your saved data. Try again in a moment.'); return; }
    const have = new Set(Object.values(data.shop).filter(s => !s.done).map(s => nameKey(s.name)));
    let added = 0, cup = 0, dup = 0, ts = Date.now();
    for (const [key, w] of want) {
      if (inCupboard(w.name)) { cup++; continue; }
      if (have.has(key)) { dup++; continue; }
      put('shop', newId(), {name:w.name, detail:w.details.join(' + '), for:w.for.join(', '), done:false, ts:ts++}); added++;
    }
    ui.mealsTab = 'shop'; render();
    toast(added + ' added' + (cup ? ', ' + cup + ' already in your cupboard' : '') + (dup ? ', ' + dup + ' already on the list' : ''));
  },
  'cup-remove'(d){ removeWithUndo('cupboard', d.id, 'Cupboard item'); }
};
