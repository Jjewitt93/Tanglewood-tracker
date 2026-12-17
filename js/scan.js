'use strict';
/* ---------- barcode scanning and product lookup ---------- */
const scan = {stream:null, reader:null, timer:null, busy:false};
function stopScan(){
  if (scan.timer) { clearInterval(scan.timer); scan.timer = null; }
  if (scan.reader) { try { scan.reader.reset(); } catch (e) {} scan.reader = null; }
  if (scan.stream) { scan.stream.getTracks().forEach(t => t.stop()); scan.stream = null; }
  const v = $('#sc-video'); if (v) { v.srcObject = null; v.hidden = true; }
  const go = $('#sc-go'); if (go) go.hidden = false;
}
const scanStatus = (m, bad) => { const st = $('#sc-status'); if (st) { st.textContent = m; st.style.color = bad ? 'var(--bad)' : ''; } };
const onScanTab = () => !!(sheet && sheet.view === 'add' && sheet.tab === 'scan');
function zxingReader(harder){
  const Z = window.ZXing; if (!Z) return null;
  const hints = new Map(); hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  /* the thorough mode helps on still photos but stops the live camera reader finding anything */
  if (harder) hints.set(Z.DecodeHintType.TRY_HARDER, true);
  return new Z.BrowserMultiFormatReader(hints, 150);
}
async function nativeDetector(){
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) return new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e']}); } catch (e) {}
  return null;
}
async function startScan(){
  stopScan(); scan.busy = false;
  const v = $('#sc-video'); if (!v) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { scanStatus('The camera cannot be opened from here. Take a photo or type the number instead.', true); return; }
  const constraints = {audio:false, video:{facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:720}}};
  scanStatus('Opening the camera…');
  try {
    const det = await nativeDetector();
    if (det) {
      scan.stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (!onScanTab() || !v.isConnected) { stopScan(); return; }
      v.srcObject = scan.stream; v.hidden = false; await v.play().catch(() => {});
      scan.timer = setInterval(async () => { if (scan.busy || v.readyState < 2) return; try { const c = await det.detect(v); if (c.length) foundCode(c[0].rawValue); } catch (e) {} }, 220);
    } else {
      const reader = zxingReader(); if (!reader) { scanStatus('The scanner did not load. Take a photo or type the number instead.', true); return; }
      scan.reader = reader; v.hidden = false;
      await reader.decodeFromConstraints(constraints, v, res => { if (res && !scan.busy) foundCode(res.getText()); });
      if (!onScanTab()) { stopScan(); return; }
    }
    $('#sc-go').hidden = true; scanStatus('Hold the barcode steady in the frame.');
  } catch (e) {
    stopScan();
    scanStatus(e && e.name === 'NotAllowedError' ? 'Camera access was not allowed. Allow the camera for this site in your iPhone settings, or take a photo or type the number.' : 'The camera could not be opened. Take a photo or type the number instead.', true);
  }
}
function foundCode(raw){ if (scan.busy) return; scan.busy = true; stopScan(); lookupBarcode(raw); }
async function scanPhoto(file){
  if (!file) return; scanStatus('Reading the photo…');
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const det = await nativeDetector(); let code = '';
    if (det) { const c = await det.detect(cv); if (c.length) code = c[0].rawValue; }
    if (!code && window.ZXing) { const url = cv.toDataURL('image/png'); for (const harder of [false, true]) { if (code) break; try { code = (await zxingReader(harder).decodeFromImageUrl(url)).getText(); } catch (e) {} } }
    if (code) { scan.busy = true; stopScan(); lookupBarcode(code); }
    else scanStatus('No barcode found in that photo. Try again closer, with the barcode flat and well lit.', true);
  } catch (e) { scanStatus('That photo could not be read. Try another, or type the number.', true); }
}
function toManualWithBarcode(code, name, note){
  sheet.tab = 'manual'; sheet.barcode = code; sheet.estNote = note; sheet.fields['mn-save'] = true; if (name) sheet.fields['mn-name'] = name; renderSheet();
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
    const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + code + '?fields=code,product_name,brands,nutriments,serving_size,serving_quantity', {signal:ctl.signal});
    clearTimeout(timer); j = await r.json();
  } catch (e) { scan.busy = false; if (onScanTab()) scanStatus('The product database could not be reached. Check your connection and try again, or use Manual.', true); return; }
  if (!sheet || sheet.view !== 'add') return;
  const p = j && j.status === 1 && j.product ? j.product : null;
  if (!p) { toManualWithBarcode(code, '', 'This barcode is not in the product database yet. Type the numbers from the pack once and the tracker will remember it for both of you.'); return; }
  const n = p.nutriments || {}, g = k => { const v = Number(n[k]); return Number.isFinite(v) ? Math.round(v * 10) / 10 : 0; };
  const brand = String(p.brands || '').split(',')[0].trim();
  const name = (String(p.product_name || '').trim() + (brand ? ' (' + brand + ')' : '')).slice(0, 90);
  const kcal = n['energy-kcal_100g'] != null ? g('energy-kcal_100g') : (n['energy_100g'] != null ? Math.round(Number(n['energy_100g']) / 4.184) : 0);
  if (!String(p.product_name || '').trim() || !(kcal > 0)) { toManualWithBarcode(code, name, 'The product database has this barcode but not its nutrition. Type the numbers from the pack once and the tracker will remember it.'); return; }
  const sq = Number(p.serving_quantity);
  const food = {name, per:100, unit:'g', label:'', def:sq > 0 && sq < 2000 ? Math.round(sq) : 0, barcode:code, source:'Open Food Facts', ts:Date.now(),
    kcal, protein:g('proteins_100g'), carbs:g('carbohydrates_100g'), fat:g('fat_100g'), fibre:g('fiber_100g'), sugar:g('sugars_100g'), satfat:g('saturated-fat_100g'), salt:g('salt_100g')};
  put('foods', 'bc' + code, food);
  const nut = {}; for (const k of NUTS) nut[k] = food[k];
  toPortion({name, per:100, unit:'g', label:'', def:food.def, nut});
}
