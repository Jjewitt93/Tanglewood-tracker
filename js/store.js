'use strict';
/* ---------- storage: Supabase sign-in, one shared documents table, live updates ---------- */
const CFG = window.TRACKER_CONFIG || {};
const TABLE = 'tracker_docs';
const HAS_DAY = {entries:1, days:1, weights:1};
const writeQ = new Map();
function pushWrite(col, id, doc){
  const path = col + '/' + id; let s = writeQ.get(path);
  if (!s) { s = {busy:false, next:null, latest:null}; writeQ.set(path, s); }
  s.next = {doc}; s.latest = {doc};
  if (!s.busy) drain(path, col, id, s);
}
async function drain(path, col, id, s){
  s.busy = true;
  while (s.next) {
    const {doc} = s.next; s.next = null;
    try {
      const q = doc === null ? sb.from(TABLE).delete().eq('col', col).eq('id', id)
        : sb.from(TABLE).upsert({col, id, day:HAS_DAY[col] ? (doc.date || null) : null, data:doc, updated_at:new Date().toISOString()});
      const {error} = await q; if (error) throw error;
    } catch (e) { toast('That change could not be saved. Check your connection.'); }
  }
  s.busy = false; writeQ.delete(path);
}
const writable = () => sync.mode === 'shared' && sync.loaded;
function put(col, id, doc){
  if (!writable()) { toast('Still loading your saved data. Try again in a moment.'); return false; }
  data[col] = {...data[col], [id]:doc}; pushWrite(col, id, doc); render(); return true;
}
function del(col, id){
  if (!writable()) { toast('Still loading your saved data. Try again in a moment.'); return false; }
  const o = {...data[col]}; delete o[id]; data[col] = o; pushWrite(col, id, null); render(); return true;
}
function removeWithUndo(col, id, label){
  const old = data[col][id]; if (!old) return;
  if (del(col, id)) toast(label + ' deleted', () => put(col, id, old));
}
async function loadAll(){
  const cutoff = addDays(today(), -120), fresh = {}; for (const c of COLS) fresh[c] = {};
  for (let from = 0; ; from += 1000) {
    /* everything except diary entries and daily steps older than about four months */
    const {data:rows, error} = await sb.from(TABLE).select('col,id,data').or('day.is.null,day.gte.' + cutoff + ',col.eq.weights').order('col').order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of rows) if (fresh[r.col]) fresh[r.col][r.id] = r.data;
    if (rows.length < 1000) break;
  }
  /* keep changes made here that are still on their way to the database */
  for (const [path, s] of writeQ) { const i = path.indexOf('/'), c = path.slice(0, i), id = path.slice(i + 1); if (!fresh[c]) continue; if (s.latest.doc === null) delete fresh[c][id]; else fresh[c][id] = s.latest.doc; }
  for (const c of COLS) data[c] = fresh[c];
  lastLoad = Date.now();
}
async function refresh(){
  if (sync.mode !== 'shared' && sync.mode !== 'error') return;
  try { await loadAll(); sync.loaded = true; sync.mode = 'shared'; sync.note = ''; } catch (e) { sync.note = 'offline'; }
  render();
}
function subscribe(){
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('tracker').on('postgres_changes', {event:'*', schema:'public', table:TABLE}, p => {
    const row = p.eventType === 'DELETE' ? p.old : p.new;
    if (!row || !data[row.col] || writeQ.has(row.col + '/' + row.id)) return;
    const o = {...data[row.col]};
    if (p.eventType === 'DELETE') delete o[row.id]; else o[row.id] = row.data;
    data[row.col] = o; render();
  }).subscribe(status => { if (status === 'SUBSCRIBED' && Date.now() - lastLoad > 5000) refresh(); });
}
async function onSession(session){
  if (!session) {
    if (channel) { sb.removeChannel(channel); channel = null; }
    for (const c of COLS) data[c] = {};
    sync.mode = 'signedout'; sync.loaded = false; sync.email = ''; closeSheet(); render(); return;
  }
  if (sync.mode === 'shared' || sync.mode === 'loading' || sync.mode === 'denied') return;
  sync.mode = 'loading'; sync.email = session.user.email || ''; render();
  try {
    const {data:ok, error} = await sb.rpc('is_tracker_member'); if (error) throw error;
    if (!ok) { sync.mode = 'denied'; render(); return; }
    await loadAll(); sync.loaded = true; sync.mode = 'shared'; sync.note = ''; subscribe();
  } catch (e) { sync.mode = 'error'; sync.note = 'offline'; }
  render();
}
function connect(){
  if (!CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase) { sync.mode = 'setup'; render(); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey);
  sb.auth.onAuthStateChange((ev, session) => { setTimeout(() => onSession(session), 0); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastLoad > 20000) { if (sync.mode === 'error') { sync.mode = 'signedout'; sb.auth.getSession().then(r => onSession(r.data.session)); } else refresh(); } });
  addEventListener('online', () => refresh());
}
function renderAuth(){
  const el = $('#auth');
  const key = sync.mode === 'shared' ? (whoSet ? '' : 'who') : (['signedout','setup','denied'].includes(sync.mode) ? sync.mode : (sync.mode === 'connecting' ? 'wait' : ''));
  if (key === authKey) return; authKey = key;
  el.hidden = !key; if (!key) { el.innerHTML = ''; return; }
  const brand = '<h1 class="brand">tanglewood<i>.</i></h1>';
  if (key === 'wait') el.innerHTML = brand + '<p class="muted">Opening your tracker…</p>';
  else if (key === 'setup') el.innerHTML = brand + '<p class="muted">This copy of Tanglewood Tracker is not connected to its database yet.</p>';
  else if (key === 'denied') el.innerHTML = brand + '<p>This login is not on the Tanglewood Tracker list.</p><p class="muted small" id="auth-who"></p><button type="button" class="btn ghost" data-act="signout">Sign out</button>';
  else if (key === 'who') el.innerHTML = brand + '<h2>Who uses this phone?</h2><p class="muted">The tracker opens on your diary. You can still switch at the top.</p><button type="button" class="btn" data-act="iam" data-who="jordan" style="background:var(--jordan)">I\'m Jordan</button><button type="button" class="btn" data-act="iam" data-who="laura" style="background:var(--laura)">I\'m Laura</button>';
  else el.innerHTML = brand + '<p class="muted">Sign in to your shared tracker.</p><form id="auth-form"><label class="f" for="au-email">Email<input type="email" id="au-email" autocomplete="username" autocapitalize="none" required></label><label class="f" for="au-pass">Password<input type="password" id="au-pass" autocomplete="current-password" required></label><p class="small" id="au-msg" role="alert" style="color:var(--bad)"></p><button type="submit" class="btn" id="au-go">Sign in</button></form>';
  const w = $('#auth-who'); if (w) w.textContent = sync.email;
}
async function signIn(){
  const email = $('#au-email').value.trim(), password = $('#au-pass').value, msg = $('#au-msg'), go = $('#au-go');
  if (!email || !password) { msg.textContent = 'Enter your email and password.'; return; }
  go.disabled = true; msg.textContent = '';
  try {
    const {error} = await sb.auth.signInWithPassword({email, password});
    if (error) msg.textContent = /invalid/i.test(error.message || '') ? 'That email or password is not right.' : 'Could not sign in. Check your connection and try again.';
  } catch (e) { msg.textContent = 'Could not sign in. Check your connection and try again.'; }
  if (go.isConnected) go.disabled = false;
}
