'use strict';
/* ---------- actions ---------- */
let toastTimer = null, toastUndo = null;
function toast(msg, undo){
  const t = $('#toast'); t.textContent = ''; const s = document.createElement('span'); s.textContent = msg; t.append(s);
  toastUndo = undo || null;
  if (undo) { const b = document.createElement('button'); b.type = 'button'; b.dataset.act = 'undo'; b.textContent = 'Undo'; t.append(b); }
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; toastUndo = null; }, undo ? 6000 : 3200);
}
function setTab(t){ if (!VIEWS[t]) t = 'today'; ui.tab = t; render(); $('#view').scrollTop = 0; }
const ACT = {
  who(d){ ui.who = d.who; try { localStorage.setItem('tanglewood.who', ui.who); } catch (e) {} render(); },
  close(){ closeSheet(); },
  undo(){ const f = toastUndo; $('#toast').hidden = true; toastUndo = null; if (f) f(); },
  day(d){ ui.date = addDays(ui.date, +d.n); render(); },
  range(d){ ui.range = d.r; render(); },
  add(d){ openSheet({view:'add', tab:'foods', meal:d.meal || guessMeal(), date:ui.tab === 'diary' ? ui.date : today()}); },
  'add-tab'(d){ stopScan(); sheet.tab = d.t; if (d.t !== 'manual') { sheet.estNote = ''; sheet.barcode = ''; } renderSheet(); if (d.t === 'scan') startScan(); },
  'scan-start'(){ startScan(); },
  'scan-lookup'(){ scan.busy = true; stopScan(); lookupBarcode(fv('sc-code')); },
  signout(){ closeSheet(); if (sb) sb.auth.signOut(); },
  iam(d){ ui.who = d.who; whoSet = true; try { localStorage.setItem('tanglewood.who', ui.who); } catch (e) {} render(); },
  'pick-food'(d){ const it = foodItem(d.key); if (it) toPortion(it); },
  'pick-online'(d){ const food = sheet.online && sheet.online.items[+d.i]; if (food) toPortion(rememberFood(food)); },
  'search-online'(){ if (sheet && sheet.online) sheet.online.status = 'error'; searchOnline(); },
  'back-add'(){ sheet.view = 'add'; if (sheet.tab === 'scan') sheet.tab = 'foods'; renderSheet(); },
  'manual-next'(){
    const name = String(fv('mn-name') || '').trim(); if (!name) { toast('Give it a name first.'); return; }
    const nut = {}; for (const n of NUTS) nut[n] = Math.max(0, num(fv('mn-' + n)));
    if (!(nut.kcal > 0)) { toast('Enter the calories first.'); return; }
    const label = String(fv('mn-serving') || '').trim();
    if (fv('mn-save')) { const bc = sheet.barcode || ''; if (!put('foods', bc ? 'bc' + bc : newId(), {name, per:1, unit:'serving', label, ...nut, ...(bc ? {barcode:bc} : {}), ts:Date.now()})) return; sheet.fields['mn-save'] = false; sheet.barcode = ''; }
    toPortion({name, per:1, unit:'serving', label, nut});
  },
  'save-entry'(){
    const it = sheet.item, u = curUnit(), meal = fv('po-meal') || guessMeal(), date = fv('po-date') || today();
    const qs = WHO.map(w => [w, num(fv('po-q-' + w))]).filter(([, q]) => q > 0);
    if (!qs.length) { toast('Enter an amount for at least one of you.'); return; }
    if (!writable('entries')) { toast('Still loading your saved data. Try again in a moment.'); return; }
    const ts = Date.now();
    for (const [w, q] of qs) put('entries', newId(), {who:w, date, meal, name:it.name, qty:q, ql:u.tpl, qtyLabel:fmtQty(u.tpl, q), ts, ...scaled(it, q * u.g)});
    closeSheet(); toast(qs.length === 2 ? 'Added for both of you' : 'Added to ' + person(qs[0][0]).name + "'s diary");
  },
  entry(d){
    const e = data.entries[d.id]; openSheet({view:'entry', id:d.id}); if (!e) return;
    sheet.fields['en-meal'] = e.meal; sheet.fields['en-date'] = e.date; if (e.qty > 0) sheet.fields['en-qty'] = String(e.qty);
    renderSheet();
  },
  'save-entry-edit'(){
    const e = data.entries[sheet.id]; if (!e) { closeSheet(); return; }
    const next = {...e, meal:fv('en-meal') || e.meal, date:fv('en-date') || e.date};
    if (e.qty > 0 && e.ql) {
      const q = num(fv('en-qty')); if (!(q > 0)) { toast('Enter an amount.'); return; }
      if (q !== e.qty) { const k = q / e.qty; for (const n of NUTS) next[n] = Math.round((+e[n] || 0) * k * 10) / 10; next.qty = q; next.qtyLabel = fmtQty(e.ql, q); }
    }
    if (put('entries', sheet.id, next)) { closeSheet(); toast('Entry updated'); }
  },
  'del-entry'(){ const id = sheet.id; closeSheet(); removeWithUndo('entries', id, 'Entry'); },
  'copy-entry'(){ const e = data.entries[sheet.id]; if (!e) return; const o = other(e.who); if (put('entries', newId(), {...e, who:o, ts:Date.now()})) { closeSheet(); toast('Copied to ' + person(o).name + "'s diary"); } },
  steps(){ const v = dayOf(ui.who, today()).steps; openSheet({view:'steps'}); if (v) { sheet.fields['st-steps'] = String(v); renderSheet(); } },
  'save-steps'(){ const d = today(), id = ui.who + '_' + d; if (put('days', id, {...dayOf(ui.who, d), who:ui.who, date:d, steps:Math.max(0, Math.round(num(fv('st-steps'))))})) closeSheet(); },
  water(d){ const dt = today(), id = ui.who + '_' + dt, cur = dayOf(ui.who, dt); put('days', id, {...cur, who:ui.who, date:dt, water:Math.max(0, (cur.water || 0) + +d.ml)}); },
  weight(){ openSheet({view:'weight'}); sheet.fields['wt-date'] = today(); renderSheet(); },
  'save-weight'(){
    const kg = Math.round(num(fv('wt-kg')) * 10) / 10, date = fv('wt-date') || today();
    if (!(kg >= 20 && kg <= 400)) { toast('Enter a weight in kilograms.'); return; }
    if (put('weights', ui.who + '_' + date, {who:ui.who, date, kg})) closeSheet();
  },
  'del-weight'(d){ removeWithUndo('weights', d.id, 'Weigh-in'); },
  settings(){ const p = person(ui.who); openSheet({view:'settings'}); for (const k of ['kcal','protein','carbs','fat','fibre','steps','water','startKg','targetKg']) sheet.fields['tg-' + k] = String(p[k]); renderSheet(); },
  'save-settings'(){
    const p = person(ui.who), next = {...p};
    for (const k of ['kcal','protein','carbs','fat','fibre','steps','water','startKg','targetKg']) { const v = num(fv('tg-' + k)); if (v > 0) next[k] = v; }
    if (put('people', ui.who, next)) { closeSheet(); toast('Targets saved'); }
  },
  'new-recipe'(){ openSheet({view:'recipe', id:null, draft:{items:[]}}); },
  'edit-recipe'(d){ const r = data.recipes[d.id]; if (!r) return; openSheet({view:'recipe', id:d.id, draft:{items:(r.items || []).map(i => ({...i}))}}); sheet.fields['rc-name'] = r.name; sheet.fields['rc-portions'] = String(r.portions); sheet.fields['rc-extras'] = (r.extras || []).join(', '); renderSheet(); },
  'rc-add'(){ sheet.view = 'add'; sheet.tab = 'foods'; sheet.pickFor = 'recipe'; renderSheet(); },
  'back-recipe'(){ stopScan(); sheet.view = 'recipe'; sheet.pickFor = null; renderSheet(); },
  'save-ingredient'(){ const it = sheet.item, u = curUnit(), q = num(fv('po-q-one')); if (!(q > 0)) { toast('Enter an amount.'); return; }
    sheet.draft.items.push({name:it.name, qtyLabel:fmtQty(u.tpl, q), ...scaled(it, q * u.g)}); sheet.view = 'recipe'; sheet.pickFor = null; renderSheet(); },
  'rc-remove'(d){ sheet.draft.items.splice(+d.i, 1); renderSheet(); },
  'rc-save'(){
    const name = String(fv('rc-name') || '').trim(), portions = num(fv('rc-portions'));
    const extras = String(fv('rc-extras') || '').split(/[\n,;]+/).map(s => s.trim().slice(0, 60)).filter(Boolean);
    if (!name) { toast('Give the recipe a name.'); return; }
    if (!(portions > 0)) { toast('Enter how many portions it makes.'); return; }
    if (!sheet.draft.items.length && !extras.length) { toast('Add at least one ingredient.'); return; }
    if (put('recipes', sheet.id || newId(), {name, portions, items:sheet.draft.items, extras, ts:Date.now()})) { closeSheet(); toast('Recipe saved'); }
  },
  'rc-delete'(){ const id = sheet.id; closeSheet(); removeWithUndo('recipes', id, 'Recipe'); },
  'log-recipe'(d){
    const r = data.recipes[d.id]; if (!r) return;
    const item = {name:r.name, per:1, unit:'portion', label:'', nut:recipeTotals(r).per};
    if (!sheet || sheet.view !== 'add') openSheet({view:'add', tab:'recipes', meal:guessMeal(), date:ui.tab === 'diary' ? ui.date : today()});
    toPortion(item);
  }
};
if (typeof MEAL_ACT !== 'undefined') Object.assign(ACT, MEAL_ACT);
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el) return; const f = ACT[el.dataset.act]; if (f) f(el.dataset, el); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'auth-form') signIn(); });
document.addEventListener('change', e => { if (e.target.id === 'sc-photo') scanPhoto(e.target.files[0]); });
document.addEventListener('input', e => {
  const t = e.target; if (!sheet || !t.id || !t.closest('#sheet') || t.type === 'file') return;
  sheet.fields[t.id] = t.type === 'checkbox' ? t.checked : t.value;
  if (t.id === 'fd-q') { const l = $('#fd-list'); if (l) l.innerHTML = foodListHTML(); queueOnline(); }
  else if (t.id === 'po-unit') unitChanged();
  else if (t.id.startsWith('po-q-')) updatePreviews();
  else if (t.id === 'rc-portions') recalcRecipeSum();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && sheet) closeSheet();
  else if (e.key === 'Enter' && e.target.id === 'fd-q') { e.preventDefault(); searchOnline(); e.target.blur(); }
});
/* keep sheets inside the part of the screen the iPhone keyboard leaves visible */
if (window.visualViewport) {
  const vv = window.visualViewport, root = document.documentElement;
  const fit = () => { root.style.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px'); root.style.setProperty('--vvh', vv.height + 'px'); };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}
addEventListener('hashchange', () => setTab(location.hash.slice(1)));

/* ---------- start ---------- */
/* iPhone home-screen icon: iOS wants a PNG, so draw icon.svg into one */
(function(){
  const img = new Image();
  img.onload = () => { try { const c = document.createElement('canvas'); c.width = c.height = 180; c.getContext('2d').drawImage(img, 0, 0, 180, 180); const l = document.createElement('link'); l.rel = 'apple-touch-icon'; l.href = c.toDataURL('image/png'); document.head.append(l); } catch (e) {} };
  img.src = 'icon.svg';
})();
try { const w = localStorage.getItem('tanglewood.who'); if (WHO.includes(w)) { ui.who = w; whoSet = true; } } catch (e) {}
if (VIEWS[location.hash.slice(1)]) ui.tab = location.hash.slice(1);
render();
connect();
