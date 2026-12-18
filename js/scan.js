'use strict';
/* ---------- barcode scanning and product lookup ---------- */
const scan = {stream:null, timer:null, busy:false, turn:0};
/* each camera frame is tried level, on its side and on both diagonals, so the pack can be held any way round */
const SCAN_ANGLES = [0, 90, 45, 135];
function stopScan(){
  if (scan.timer) { clearInterval(scan.timer); scan.timer = null; }
  if (scan.stream) { scan.stream.getTracks().forEach(t => t.stop()); scan.stream = null; }
  const v = $('#sc-video'); if (v) { v.srcObject = null; v.hidden = true; }
  const go = $('#sc-go'); if (go) go.hidden = false;
}
const scanStatus = (m, bad) => { const st = $('#sc-status'); if (st) { st.textContent = m; st.style.color = bad ? 'var(--bad)' : ''; } };
const onScanTab = () => !!(sheet && sheet.view === 'add' && sheet.tab === 'scan');
function zxingDecoder(harder){
  const Z = window.ZXing; if (!Z) return null;
  const hints = new Map(); hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  if (harder) hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader();
  return cv => { try { return reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(cv))), hints).getText(); } catch (e) { return ''; } };
}
/* Draw a frame turned by `deg` degrees, so a barcode at that angle ends up level for the reader. */
function turned(src, sw, sh, deg, max){
  const k = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k), a = deg * Math.PI / 180;
  const cw = Math.ceil(Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))), ch = Math.ceil(Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)));
  const cv = turned.cv || (turned.cv = document.createElement('canvas')); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d', {willReadFrequently:true}); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
  g.translate(cw / 2, ch / 2); g.rotate(a); g.drawImage(src, -w / 2, -h / 2, w, h); g.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}
async function nativeDetector(){
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) return new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']}); } catch (e) {}
  return null;
}
async function startScan(){
  stopScan(); scan.busy = false; scan.turn = 0;
  const v = $('#sc-video'); if (!v) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanStatus('The camera cannot be opened from here. Take a photo or type the number instead.', true); return; }
  scanStatus('Opening the camera…');
  try {
    const det = await nativeDetector(), decode = det ? null : zxingDecoder(false);
    if (!det && !decode) { scanStatus('The scanner did not load. Take a photo or type the number instead.', true); return; }
    scan.stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}}});
    if (!onScanTab() || !v.isConnected) { stopScan(); return; }
    v.srcObject = scan.stream; v.hidden = false; await v.play().catch(() => {});
    scan.timer = setInterval(async () => {
      if (scan.busy || v.readyState < 2 || !v.videoWidth) return;
      let code = '';
      if (det) { try { const c = await det.detect(v); if (c.length) code = c[0].rawValue; } catch (e) {} }
      else code = decode(turned(v, v.videoWidth, v.videoHeight, SCAN_ANGLES[scan.turn++ % SCAN_ANGLES.length], 900));
      if (code) foundCode(code);
    }, 130);
    $('#sc-go').hidden = true; scanStatus('Point the camera at the barcode. Any angle works.');
  } catch (e) {
    stopScan();
    scanStatus(e && e.name === 'NotAllowedError' ? 'Camera access was not allowed. Allow the camera for this site in your iPhone settings, or take a photo or type the number.' : 'The camera could not be opened. Take a photo or type the number instead.', true);
  }
}
function foundCode(raw){ if (scan.busy) return; scan.busy = true; stopScan(); lookupBarcode(raw); }
async function scanPhoto(file){
  if (!file) return; scanStatus('Reading the photo…');
  try {
    const bmp = await createImageBitmap(file); let code = '';
    const det = await nativeDetector();
    if (det) { try { const c = await det.detect(bmp); if (c.length) code = c[0].rawValue; } catch (e) {} }
    for (const harder of [false, true]) { const decode = code ? null : zxingDecoder(harder); if (!decode) continue; for (const a of SCAN_ANGLES) { code = decode(turned(bmp, bmp.width, bmp.height, a, 1600)); if (code) break; } }
    if (code) { scan.busy = true; stopScan(); lookupBarcode(code); }
    else scanStatus('No barcode found in that photo. Try again closer, with the barcode well lit.', true);
  } catch (e) { scanStatus('That photo could not be read. Try another, or type the number.', true); }
}
function toManualWithBarcode(code, name, note){
  sheet.tab = 'manual'; sheet.barcode = code; sheet.estNote = note; sheet.fields['mn-save'] = true; if (name) sheet.fields['mn-name'] = name; renderSheet();
}
const OFF_FIELDS = 'fields=code,product_name,brands,nutriments,serving_size,serving_quantity';
/* Turn an Open Food Facts product into one of our foods. ok is false when it has no name or no calories. */
function offToFood(p, code){
  const n = p.nutriments || {}, g = k => { const v = Number(n[k]); return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; };
  let brand = String(Array.isArray(p.brands) ? p.brands[0] || '' : p.brands || '').split(',')[0].replace(/^[a-z]{2}:/, '').trim();
  if (!/[A-Z ]/.test(brand)) brand = brand.replace(/-/g, ' ');
  const pname = String(p.product_name || '').trim();
  const name = (pname + (brand && !pname.toLowerCase().includes(brand.toLowerCase()) ? ' (' + brand + ')' : '')).slice(0, 90);
  const kcal = n['energy-kcal_100g'] != null ? g('energy-kcal_100g') : (n['energy_100g'] != null ? Math.round(Number(n['energy_100g']) / 4.184) : 0);
  const size = String(p.serving_size || '').trim().slice(0, 40), sq = Number(p.serving_quantity), def = sq > 0 && sq < 2000 ? Math.round(sq) : 0;
  const food = {name, per:100, unit:/\d\s*ml\b/i.test(size) ? 'ml' : 'g', label:'', def, servingLabel:def ? size : '', barcode:code, source:'Open Food Facts', ts:Date.now(),
    kcal, protein:g('proteins_100g'), carbs:g('carbohydrates_100g'), fat:g('fat_100g'), fibre:g('fiber_100g'), sugar:g('sugars_100g'), satfat:g('saturated-fat_100g'), salt:g('salt_100g')};
  return {ok:!!pname && kcal > 0, name, food};
}
function rememberFood(food){
  const id = 'bc' + food.barcode;
  if (!data.foods[id]) put('foods', id, food);
  const nut = {}; for (const k of NUTS) nut[k] = +food[k] || 0;
  return foodItem('c:' + id) || {name:food.name, per:food.per, unit:food.unit, label:'', def:food.def, servingLabel:food.servingLabel, nut};
}
async function lookupBarcode(raw){
  let code = String(raw || '').replace(/\D/g, '');
  if (code.length === 12) code = '0' + code;
  if (code.length < 8 || code.length > 14) { scan.busy = false; scanStatus('That does not look like a barcode number.', true); return; }
  if (data.foods['bc' + code]) { toPortion(foodItem('c:bc' + code)); return; }
  scanStatus('Looking up ' + code + '…');
  let j = null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '?' + OFF_FIELDS, {signal:ctl.signal});
    clearTimeout(timer); j = await r.json();
  } catch (e) { scan.busy = false; if (onScanTab()) scanStatus('The product database could not be reached. Check your connection and try again, or use Manual.', true); return; }
  if (!sheet || sheet.view !== 'add') return;
  const p = j && j.status === 1 && j.product ? j.product : null;
  if (!p) { toManualWithBarcode(code, '', 'This barcode is not in the product database yet. Type the numbers from the pack once and the tracker will remember it for both of you.'); return; }
  const f = offToFood(p, code);
  if (!f.ok) { toManualWithBarcode(code, f.name, 'The product database has this barcode but not its nutrition. Type the numbers from the pack once and the tracker will remember it.'); return; }
  toPortion(rememberFood(f.food));
}

/* ---------- searching the product database by name ---------- */
let onlineSeq = 0, onlineTimer = null;
/* two public search services: the UK one gives the best matches but is sometimes switched off under load, so the worldwide one is the fallback */
const OFF_SEARCH = [
  q => 'https://uk.openfoodfacts.org/cgi/search.pl?search_terms=' + encodeURIComponent(q) + '&search_simple=1&action=process&json=1&page_size=24&' + OFF_FIELDS,
  q => 'https://search.openfoodfacts.org/search?page_size=40&q=' + encodeURIComponent(q) + '&' + OFF_FIELDS
];
async function offSearch(q){
  let last = null;
  for (const make of OFF_SEARCH) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 9000);
    try {
      const r = await fetch(make(q), {signal:ctl.signal}); if (!r.ok) throw new Error('status ' + r.status);
      const j = await r.json(), list = j.products || j.hits; if (!Array.isArray(list)) throw new Error('unexpected reply');
      return list;
    } catch (e) { last = e; } finally { clearTimeout(timer); }
  }
  throw last;
}
const paintOnline = () => { const el = $('#fd-online'); if (el) el.innerHTML = onlineHTML(); };
function onlineHTML(){
  const o = sheet && sheet.online; if (!o) return '';
  const head = '<h3>Product database</h3>';
  if (o.status === 'loading') return head + `<p class="muted small">Searching for “${esc(o.q)}”…</p>`;
  if (o.status === 'error') return head + `<p class="muted small">The product database could not be reached.</p><button type="button" class="btn ghost sm" data-act="search-online">Try again</button>`;
  if (!o.items.length) return head + `<p class="muted small">Nothing found for “${esc(o.q)}”. Try a shorter name, scan the pack, or use Manual.</p>`;
  return head + `<div>${o.items.map((f, i) => `<button type="button" class="food" data-act="pick-online" data-i="${i}"><span class="grow"><span class="name">${esc(f.name)}</span><br><span class="muted small">per 100 ${esc(f.unit)} · ${r0(f.kcal)} kcal · ${r1(f.protein)} g protein${f.servingLabel ? ' · ' + esc(f.servingLabel) : ''}</span></span></button>`).join('')}</div>`;
}
function queueOnline(){
  clearTimeout(onlineTimer);
  if (String(fv('fd-q') || '').trim().length < 3) { onlineSeq++; if (sheet && sheet.online) { sheet.online = null; paintOnline(); } return; }
  onlineTimer = setTimeout(searchOnline, 700);
}
async function searchOnline(){
  clearTimeout(onlineTimer);
  const q = String(fv('fd-q') || '').trim(); if (!sheet || sheet.view !== 'add' || q.length < 2) return;
  if (sheet.online && sheet.online.q === q && sheet.online.status !== 'error') return;
  const seq = ++onlineSeq; sheet.online = {q, status:'loading', items:[]}; paintOnline();
  try {
    const list = await offSearch(q);
    if (seq !== onlineSeq || !sheet) return;
    const items = [], seen = new Set();
    for (const p of list) { const code = String(p.code || '').replace(/\D/g, ''); if (!code || seen.has(code)) continue; const f = offToFood(p, code); if (f.ok) { seen.add(code); items.push(f.food); } }
    /* barcodes beginning 50 are registered in the UK, so those products go first */
    const uk = f => /^0*50/.test(f.barcode) ? 0 : 1;
    sheet.online = {q, status:'done', items:items.map((f, i) => [f, i]).sort((x, y) => uk(x[0]) - uk(y[0]) || x[1] - y[1]).map(x => x[0]).slice(0, 24)};
  } catch (e) { if (seq !== onlineSeq || !sheet) return; sheet.online = {q, status:'error', items:[]}; }
  paintOnline();
}
