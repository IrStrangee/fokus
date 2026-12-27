// ============ Focus · What's on your mind (catatan cepat per tempat) ============
// Catatan bisa disinkronkan HP <-> MacBook lewat GitHub Gist (secret). HANYA catatan yang dikirim;
// data lain (hitungan hari, sholat, ngaji, dll.) tidak pernah keluar dari perangkat.
const PLACES = [
  { id: 'inbox', label: 'Inbox', icon: '' },
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'cafe', label: 'Café', icon: '☕' },
  { id: 'office', label: 'Office', icon: '🏢' },
];
let mindTab = 'inbox';
let mindShowDone = false;
const wideMq = window.matchMedia('(min-width: 900px)');

// Setiap catatan: { id, text, place, t (dibuat), u (terakhir diubah), done, doneAt, deleted }
// Catatan yang dihapus disimpan sebagai "tanda hapus" supaya perangkat lain ikut menghapus.
function ensureNotes() {
  if (!S.notes) S.notes = [];
  for (const n of S.notes) if (!n.u) n.u = n.doneAt || n.t || Date.now();
  return S.notes;
}
const liveNotes = () => ensureNotes().filter((n) => !n.deleted);
const openNotes = () => liveNotes().filter((n) => !n.done);
function touch(n) { n.u = Date.now(); }
function changed() { save(); renderMind(); renderFab(); scheduleSync(); }

function renderFab() {
  if (!S) return;
  const n = openNotes().length;
  $('fabCount').textContent = n;
  $('fabCount').style.display = n ? '' : 'none';
}

function renderMind() {
  if (!S) return;
  const open = openNotes();
  const wide = wideMq.matches;
  $('ovMind').classList.toggle('wide', wide);

  if (wide) {
    // MacBook: 4 kolom berdampingan seperti papan
    $('mindTabs').innerHTML = '';
    $('mindList').innerHTML = `<div class="board">${PLACES.map((p) => {
      const list = open.filter((n) => n.place === p.id).sort((a, b) => b.t - a.t);
      return `<div class="col"><h4>${p.icon ? p.icon + ' ' : ''}${p.label} <i>${list.length}</i></h4>
        ${list.map(itemHtml).join('') || '<p class="hint center">—</p>'}</div>`;
    }).join('')}</div>`;
  } else {
    $('mindTabs').innerHTML = PLACES.map((p) => {
      const c = open.filter((n) => n.place === p.id).length;
      return `<button class="${p.id === mindTab ? 'on' : ''}" data-p="${p.id}">${p.icon ? p.icon + ' ' : ''}${p.label}<i>${c}</i></button>`;
    }).join('');
    $('mindTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { mindTab = b.dataset.p; renderMind(); }));
    const list = open.filter((n) => n.place === mindTab).sort((a, b) => b.t - a.t);
    const empty = mindTab === 'inbox' ? 'Nothing here. Type whatever comes to mind.' : 'Nothing for this place yet.';
    $('mindList').innerHTML = list.length ? list.map(itemHtml).join('') : `<p class="hint center" style="margin:18px 0">${empty}</p>`;
  }

  const done = liveNotes().filter((n) => n.done).sort((a, b) => b.doneAt - a.doneAt);
  $('mindDoneBox').style.display = done.length ? '' : 'none';
  $('mindDoneHead').innerHTML = `Done · ${done.length} <span>${mindShowDone ? 'Hide' : 'Show'}</span>`;
  $('mindDone').innerHTML = mindShowDone ? done.map(itemHtml).join('') + '<button class="btn ghost" id="mindClear">Clear done</button>' : '';
  if (mindShowDone) $('mindClear').onclick = () => {
    if (!confirm('Delete all done notes?')) return;
    done.forEach((n) => { n.deleted = true; touch(n); });
    changed();
  };

  document.querySelectorAll('#ovMind .it').forEach((el) => {
    const note = ensureNotes().find((n) => n.id === el.dataset.id);
    el.querySelector('.c').onclick = () => {
      note.done = !note.done; note.doneAt = Date.now(); touch(note);
      if (note.done) toast('Done ✓');
      changed();
    };
    el.querySelectorAll('.mv button').forEach((b) => (b.onclick = () => {
      // Tap tempat yang sama lagi -> kembali ke Inbox
      note.place = note.place === b.dataset.p ? 'inbox' : b.dataset.p;
      touch(note); changed();
    }));
    el.querySelector('.del').onclick = () => {
      if (!confirm('Delete this note?')) return;
      note.deleted = true; touch(note); changed();
    };
  });
  renderSyncBadge();
}

function itemHtml(n) {
  const moves = n.done ? '' : `<div class="mv">${PLACES.slice(1).map((p) =>
    `<button data-p="${p.id}" class="${n.place === p.id ? 'on' : ''}" title="${p.label}">${p.icon}</button>`).join('')}</div>`;
  return `<div class="it${n.done ? ' done' : ''}" data-id="${n.id}">
    <button class="c" aria-label="Done"></button>
    <div class="tx">${esc(n.text)}${moves}</div>
    <button class="del" aria-label="Delete">×</button>
  </div>`;
}

function addNote() {
  const text = $('mindInput').value.trim();
  if (!text) return;
  const now = Date.now();
  ensureNotes().push({ id: now.toString(36) + Math.random().toString(36).slice(2, 6), text,
    place: wideMq.matches ? 'inbox' : mindTab, t: now, u: now, done: false });
  $('mindInput').value = '';
  changed();
}

function openMind() {
  if (!S) return;
  mindTab = 'inbox';
  renderMind();
  openOv('ovMind');
  setTimeout(() => $('mindInput').focus(), 50);
  syncNow();
}
$('fab').onclick = openMind;
$('mindInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNote(); } });
$('mindAdd').onclick = addNote;
$('mindDoneHead').onclick = () => { mindShowDone = !mindShowDone; renderMind(); };
$('mindClose').onclick = () => closeOv('ovMind');
$('ovMind').addEventListener('click', (e) => { if (e.target.id === 'ovMind') closeOv('ovMind'); });
wideMq.addEventListener('change', renderMind);

// Tombol cepat (laptop): N = buka catatan, Esc = tutup
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (e.key === 'Escape' && $('ovMind').classList.contains('show')) { closeOv('ovMind'); return; }
  if (typing || (e.key !== 'n' && e.key !== 'N')) return;
  if (document.querySelector('.overlay.show') || $('reader').classList.contains('show')) return;
  e.preventDefault();
  openMind();
});

// ================= Sinkron lewat GitHub Gist =================
// Token disimpan TERPISAH dari data utama (kunci 'fokus.sync'), jadi tidak ikut ke file backup.
const SYNC_KEY = 'fokus.sync';
const GIST_FILE = 'focus-notes.json';
const GIST_DESC = 'Focus notes (sync)';
let syncCfg = (() => { try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || {}; } catch { return {}; } })();
let syncState = { busy: false, msg: '', err: false };
let syncTimer = null;
const saveSyncCfg = () => localStorage.setItem(SYNC_KEY, JSON.stringify(syncCfg));

async function gh(path, opt = {}) {
  const r = await fetch('https://api.github.com' + path, {
    ...opt, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + syncCfg.token, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (r.status === 401) throw new Error('Token not valid or expired');
  if (r.status === 403) throw new Error('Token has no Gists permission (or rate limit)');
  if (r.status === 404) throw new Error('not-found');
  if (!r.ok) throw new Error('GitHub error ' + r.status);
  return r.json();
}
function pack(notes) {
  // Tanda hapus lebih dari 60 hari dibuang supaya file tidak terus membesar
  const cut = Date.now() - 60 * HARI;
  return JSON.stringify({ app: 'focus', v: 1, notes: notes.filter((n) => !n.deleted || n.u > cut) }, null, 1);
}
function readGist(g) {
  const f = g.files && g.files[GIST_FILE];
  if (!f) return [];
  try { return JSON.parse(f.content).notes || []; } catch { return []; }
}
// Gabung per catatan: versi yang paling baru diubah yang dipakai
function mergeNotes(a, b) {
  const m = new Map();
  for (const n of [...a, ...b]) {
    const cur = m.get(n.id);
    if (!cur || (n.u || 0) > (cur.u || 0)) m.set(n.id, n);
  }
  return [...m.values()];
}
async function findOrCreateGist() {
  for (let page = 1; page <= 5; page++) {
    const list = await gh(`/gists?per_page=100&page=${page}`);
    const g = list.find((x) => x.files && x.files[GIST_FILE] && x.description === GIST_DESC);
    if (g) return g.id;
    if (list.length < 100) break;
  }
  const g = await gh('/gists', { method: 'POST', body: JSON.stringify({
    description: GIST_DESC, public: false, files: { [GIST_FILE]: { content: pack(ensureNotes()) } } }) });
  return g.id;
}

async function syncNow() {
  if (!S || !syncCfg.token || syncState.busy) return;
  if (!navigator.onLine) { setSync('Offline · will sync later'); return; }
  syncState.busy = true; setSync('Syncing…');
  try {
    if (!syncCfg.gistId) { syncCfg.gistId = await findOrCreateGist(); saveSyncCfg(); }
    let g;
    try { g = await gh('/gists/' + syncCfg.gistId); } catch (e) {
      if (e.message !== 'not-found') throw e;
      syncCfg.gistId = await findOrCreateGist(); saveSyncCfg();
      g = await gh('/gists/' + syncCfg.gistId);
    }
    const remote = readGist(g);
    const merged = mergeNotes(ensureNotes(), remote);
    const before = JSON.stringify(ensureNotes().map((n) => [n.id, n.u]).sort());
    S.notes = merged; save();
    const content = pack(merged);
    if (content !== pack(remote)) {
      await gh('/gists/' + syncCfg.gistId, { method: 'PATCH', body: JSON.stringify({ files: { [GIST_FILE]: { content } } }) });
    }
    syncCfg.last = Date.now(); saveSyncCfg();
    setSync('', false);
    if (before !== JSON.stringify(merged.map((n) => [n.id, n.u]).sort())) { renderMind(); renderFab(); }
  } catch (e) {
    setSync(e.message === 'Failed to fetch' ? 'Offline · will sync later' : 'Sync error: ' + e.message, true);
  } finally {
    syncState.busy = false;
    if (syncState.again) { syncState.again = false; scheduleSync(); }
  }
}
function scheduleSync() {
  if (!syncCfg.token) return;
  if (syncState.busy) { syncState.again = true; return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, 1500);
}
function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  return Math.round(s / 86400) + ' d ago';
}
function setSync(msg, err = false) { syncState.msg = msg; syncState.err = err; renderSyncBadge(); renderSyncSettings(); }
function renderSyncBadge() {
  const el = $('mindSync');
  if (!syncCfg.token) { el.innerHTML = ''; return; }
  const txt = syncState.msg || (syncCfg.last ? `Synced · ${ago(syncCfg.last)}` : 'Not synced yet');
  el.innerHTML = `<span class="${syncState.err ? 'err' : ''}">☁️ ${esc(txt)}</span>`;
}
function renderSyncSettings() {
  if (!$('syncBox')) return;
  const on = !!syncCfg.token;
  $('syncOff').style.display = on ? 'none' : '';
  $('syncOn').style.display = on ? '' : 'none';
  if (on) {
    const txt = syncState.msg || (syncCfg.last ? `Last sync ${ago(syncCfg.last)}` : 'Not synced yet');
    $('syncStatus').innerHTML = `<b>Connected ✓</b><br><span class="${syncState.err ? 'err' : ''}">${esc(txt)}</span>`;
  }
}
$('syncConnect').onclick = async () => {
  const t = $('syncToken').value.trim();
  if (!/^(github_pat_|ghp_)\w+$/.test(t)) return toast('That does not look like a GitHub token');
  syncCfg = { token: t }; saveSyncCfg();
  $('syncToken').value = '';
  await syncNow();
  if (!syncState.err) return toast('☁️ Notes synced');
  // Token salah / tanpa izin Gists: jangan disimpan
  if (/Token/.test(syncState.msg)) { syncCfg = {}; saveSyncCfg(); }
  toast(syncState.msg, 5000);
  renderSyncSettings();
};
$('syncNowBtn').onclick = () => syncNow();
$('syncDisconnect').onclick = () => {
  if (!confirm('Stop syncing on this device? Your notes stay here and in your Gist.')) return;
  syncCfg = {}; saveSyncCfg(); setSync(''); toast('Sync turned off on this device');
};
window.addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });

renderFab();
renderSyncSettings();
syncNow();

// MacBook: kalau Focus dibuka sebagai aplikasi (Add to Dock) di layar lebar,
// kotak catatan langsung terbuka supaya bisa langsung mengetik.
const asApp = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (asApp && wideMq.matches && S) openMind();
