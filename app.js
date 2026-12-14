// ===================== Fokus — app.js =====================
// Semua data disimpan di localStorage (hanya di HP ini).

const VERSI_APP = '1.1';
const KEY = 'fokus.v1';
const HARI = 86400000; // 1 hari dalam milidetik
const MILESTONES = [1, 3, 7, 14, 21, 30, 45, 60, 90, 120, 180, 270, 365, 500, 730, 1000];
const TRIGGERS = ['Bosan', 'Stres', 'Capek', 'Kesepian', 'Main HP', 'Rebahan', 'Larut malam', 'Baru bangun', 'Lihat konten', 'Sendirian di kamar', 'Lainnya'];
const DEFAULT_ACTS = ['Push-up 20x', 'Mandi / cuci muka air dingin', 'Keluar kamar, jalan sebentar', 'Ambil wudhu', 'Taruh HP di ruangan lain', 'Minum segelas air', 'Telepon / chat teman atau keluarga'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const $ = (id) => document.getElementById(id);
let S = load();

// ---------- Simpan & muat ----------
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function newState(start, reasons) {
  return {
    firstStart: start, start, relapses: [], urges: [],
    reasons, activities: [...DEFAULT_ACTS], timerMin: 10, showIslami: true, celebrated: 0,
  };
}

// ---------- Helper tanggal ----------
const pad = (n) => String(n).padStart(2, '0');
function dayKey(d) { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function toInput(d) { d = new Date(d); return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtTime(d) {
  d = new Date(d);
  return `${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function lines(text) { return text.split('\n').map((s) => s.trim()).filter(Boolean); }

// ---------- Hitungan streak ----------
function currentMs() { return Date.now() - new Date(S.start).getTime(); }
function bestDays() {
  // Periode: mulai pertama -> kebobolan 1 -> kebobolan 2 -> ... -> sekarang
  const points = [S.firstStart, ...S.relapses.map((r) => r.t)].map((t) => new Date(t).getTime()).sort((a, b) => a - b);
  let best = 0;
  for (let i = 0; i < points.length; i++) {
    const end = i + 1 < points.length ? points[i + 1] : Date.now();
    best = Math.max(best, end - points[i]);
  }
  return Math.floor(best / HARI);
}
function relapseDays() { return new Set(S.relapses.map((r) => dayKey(r.t))); }
function urgeDays() { return new Set(S.urges.map((u) => dayKey(u.t))); }
function cleanDaysInMonth(y, m) {
  const rel = relapseDays();
  const first = new Date(dayKey(S.firstStart));
  const today = new Date(dayKey(new Date()));
  let n = 0;
  const last = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const date = new Date(y, m, d);
    if (date >= first && date <= today && !rel.has(dayKey(date))) n++;
  }
  return n;
}

// ---------- Navigasi tab ----------
document.querySelectorAll('nav.bottom button').forEach((b) => {
  b.onclick = () => showTab(b.dataset.tab);
});
function showTab(name) {
  document.querySelectorAll('nav.bottom button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + name));
  if (name === 'harian') renderHarian();
  if (name === 'cal') renderCalendar();
  if (name === 'log') renderLog();
  if (name === 'set') renderSettings();
  window.scrollTo(0, 0);
}
function openOv(id) { $(id).classList.add('show'); }
function closeOv(id) { $(id).classList.remove('show'); }

function toast(msg, ms = 3500) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

function confetti() {
  const box = $('confetti');
  const colors = ['#34d399', '#8b5cf6', '#fbbf24', '#60a5fa', '#f472b6'];
  for (let i = 0; i < 80; i++) {
    const c = document.createElement('i');
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = 2 + Math.random() * 2 + 's';
    c.style.animationDelay = Math.random() * 0.5 + 's';
    box.appendChild(c);
    setTimeout(() => c.remove(), 5000);
  }
}

// ---------- Quote ----------
function quotePool() { return QUOTES.filter((q) => S.showIslami || q.type !== 'islami'); }
function dailyQuote() {
  const pool = quotePool();
  const k = dayKey(new Date());
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}
function randomQuote(type) {
  let pool = quotePool();
  if (type) pool = pool.filter((q) => q.type === type);
  return pool[Math.floor(Math.random() * pool.length)];
}
function showQuote(q) {
  $('quoteText').textContent = q.text;
  $('quoteBy').textContent = '— ' + q.by;
}
$('quoteNext').onclick = () => showQuote(randomQuote());

// Milestone tertinggi yang sudah lewat (supaya tidak dirayakan ulang)
function passedMilestone() {
  const d = Math.floor(currentMs() / HARI);
  return [...MILESTONES].reverse().find((m) => m <= d) || 0;
}

// ---------- Beranda ----------
const RING_LEN = 2 * Math.PI * 88;
$('ringFg').style.strokeDasharray = RING_LEN;

function renderHome() {
  const ms = currentMs();
  const totalDays = ms / HARI;
  const days = Math.floor(totalDays);
  const rest = ms % HARI;
  $('days').textContent = days;
  $('clock').textContent = `${pad(Math.floor(rest / 3600000))}:${pad(Math.floor((rest % 3600000) / 60000))}:${pad(Math.floor((rest % 60000) / 1000))}`;

  // Progres menuju milestone berikutnya
  const next = MILESTONES.find((m) => m > days) || days + 100;
  const prev = [...MILESTONES].reverse().find((m) => m <= days) || 0;
  const prog = Math.min(1, (totalDays - prev) / (next - prev));
  $('ringFg').style.strokeDashoffset = RING_LEN * (1 - prog);
  const left = next - totalDays;
  $('nextMilestone').innerHTML = `Target berikutnya: <b>${next} hari</b> · ${left < 1 ? 'kurang dari sehari lagi' : Math.ceil(left) + ' hari lagi'}`;

  const now = new Date();
  $('statBest').textContent = bestDays();
  $('statWins').textContent = S.urges.filter((u) => u.resisted).length;
  $('statMonth').textContent = cleanDaysInMonth(now.getFullYear(), now.getMonth());

  // Rayakan milestone (sekali per milestone)
  if (prev > 0 && prev > S.celebrated) {
    S.celebrated = prev;
    save();
    confetti();
    toast(`🎉 Selamat! ${prev} hari tercapai. Pertahankan!`, 5000);
  }
}

// ---------- Chips pemicu ----------
function makeChips(boxId, selected = []) {
  const box = $(boxId);
  box.innerHTML = '';
  TRIGGERS.forEach((t) => {
    const b = document.createElement('button');
    b.className = 'chip' + (selected.includes(t) ? ' on' : '');
    b.textContent = t;
    b.onclick = () => b.classList.toggle('on');
    box.appendChild(b);
  });
}
function chipValues(boxId) { return [...$(boxId).querySelectorAll('.chip.on')].map((b) => b.textContent); }

// ---------- Mode "Lagi tergoda" ----------
let urgeTimer = null, breathTimer = null;

function startUrge() {
  const reasons = S.reasons.length ? S.reasons : ['(Belum ada alasan. Tambahkan di menu Atur.)'];
  $('urgeReasons').innerHTML = reasons.map((r) => `<li>${esc(r)}</li>`).join('');
  $('urgeActs').innerHTML = '';
  S.activities.forEach((a) => {
    const b = document.createElement('button');
    b.className = 'act';
    b.textContent = a;
    b.onclick = () => b.classList.toggle('done');
    $('urgeActs').appendChild(b);
  });
  $('urgeIslami').style.display = S.showIslami ? '' : 'none';
  const q = randomQuote();
  $('urgeQuote').textContent = q.text;
  $('urgeQuoteBy').textContent = '— ' + q.by;
  $('urgeMsg').textContent = 'Ikuti lingkaran: tarik napas, tahan, hembuskan pelan.';

  // Timer mundur
  const end = Date.now() + S.timerMin * 60000;
  const tick = () => {
    const left = Math.max(0, end - Date.now());
    $('urgeTimer').textContent = `${pad(Math.floor(left / 60000))}:${pad(Math.floor((left % 60000) / 1000))}`;
    if (left === 0) {
      clearInterval(urgeTimer);
      $('urgeMsg').textContent = 'Waktunya habis. Biasanya godaan sudah jauh turun sekarang. Gimana rasanya?';
    }
  };
  tick();
  urgeTimer = setInterval(tick, 1000);

  // Label napas: tarik 4 detik, tahan 4 detik, buang 6 detik (siklus 14 detik, sama dengan CSS)
  const breath = $('breath');
  breath.style.animation = 'none';
  void breath.offsetWidth; // restart animasi
  breath.style.animation = '';
  const t0 = Date.now();
  const bt = () => {
    const s = ((Date.now() - t0) / 1000) % 14;
    $('breathLabel').textContent = s < 4 ? 'Tarik napas' : s < 8 ? 'Tahan' : 'Hembuskan pelan';
  };
  bt();
  breathTimer = setInterval(bt, 250);

  openOv('ovUrge');
}
function stopUrge() {
  clearInterval(urgeTimer);
  clearInterval(breathTimer);
  closeOv('ovUrge');
}

$('btnUrge').onclick = startUrge;
$('urgeClose').onclick = stopUrge;
$('urgeWin').onclick = () => {
  stopUrge();
  makeChips('winChips');
  $('winIntensity').value = 3;
  openOv('ovWin');
};
$('winSave').onclick = () => {
  S.urges.push({ t: new Date().toISOString(), triggers: chipValues('winChips'), intensity: +$('winIntensity').value, resisted: true });
  save();
  closeOv('ovWin');
  renderHome();
  confetti();
  toast(`💪 Godaan ke-${S.urges.filter((u) => u.resisted).length} berhasil dilawan!`);
};
$('urgeLose').onclick = () => { stopUrge(); openRelapse(); };

// ---------- Kebobolan ----------
function openRelapse() {
  $('rlTime').value = toInput(new Date());
  $('rlNote').value = '';
  makeChips('rlChips');
  openOv('ovRelapse');
}
$('btnRelapse').onclick = openRelapse;
$('rlCancel').onclick = () => closeOv('ovRelapse');
$('rlSave').onclick = () => {
  const t = new Date($('rlTime').value);
  if (isNaN(t)) return toast('Waktunya belum diisi');
  if (t > new Date()) return toast('Waktunya tidak boleh di masa depan');
  if (t < new Date(S.start)) return toast('Waktunya sebelum hitungan sekarang dimulai');
  S.relapses.push({ t: t.toISOString(), triggers: chipValues('rlChips'), note: $('rlNote').value.trim() });
  S.start = t.toISOString();
  S.celebrated = passedMilestone();
  save();
  closeOv('ovRelapse');
  renderHome();
  const q = S.showIslami ? QUOTES.find((x) => x.by.includes('Az-Zumar')) : QUOTES.find((x) => x.by.includes('Lombardi'));
  showQuote(q);
  toast('Hitungan dimulai lagi. Kamu masih di jalur yang benar 🤍', 5000);
};

// ---------- Kalender ----------
let calY, calM, calSel = null;
function renderCalendar() {
  if (calY === undefined) { const n = new Date(); calY = n.getFullYear(); calM = n.getMonth(); }
  $('calTitle').textContent = `${BULAN[calM]} ${calY}`;
  const rel = relapseDays(), urg = urgeDays();
  const first = new Date(dayKey(S.firstStart));
  const todayK = dayKey(new Date());
  const today = new Date(todayK);
  const offset = (new Date(calY, calM, 1).getDay() + 6) % 7; // Senin = 0
  const last = new Date(calY, calM + 1, 0).getDate();
  let html = '<div class="cal-day empty"></div>'.repeat(offset);
  for (let d = 1; d <= last; d++) {
    const date = new Date(calY, calM, d);
    const k = dayKey(date);
    let cls = 'cal-day';
    if (rel.has(k)) cls += ' red';
    else if (date >= first && date <= today) cls += ' green';
    if (urg.has(k)) cls += ' urge';
    if (k === todayK) cls += ' today';
    if (k === calSel) cls += ' sel';
    html += `<div class="${cls}" data-k="${k}">${d}</div>`;
  }
  $('calGrid').innerHTML = html;
  $('calGrid').querySelectorAll('[data-k]').forEach((el) => {
    el.onclick = () => { calSel = el.dataset.k; renderCalendar(); };
  });

  const inMonth = (t) => { const d = new Date(t); return d.getFullYear() === calY && d.getMonth() === calM; };
  $('calStats').innerHTML = `
    <div class="stat"><b>${cleanDaysInMonth(calY, calM)}</b><span>hari bersih</span></div>
    <div class="stat"><b>${S.relapses.filter((r) => inMonth(r.t)).length}</b><span>kebobolan</span></div>
    <div class="stat"><b>${S.urges.filter((u) => u.resisted && inMonth(u.t)).length}</b><span>godaan dilawan</span></div>`;

  if (calSel) {
    const evs = allEvents().filter((e) => dayKey(e.t) === calSel);
    const [y, m, d] = calSel.split('-');
    $('dayDetail').innerHTML = `<h2>${+d} ${BULAN[+m - 1]} ${y}</h2>` +
      (evs.length ? evs.map(eventHtml).join('') : '<div class="empty-msg">Tidak ada catatan di hari ini.</div>');
    bindDelete($('dayDetail'));
  } else {
    $('dayDetail').innerHTML = '<p class="hint center">Ketuk tanggal untuk lihat catatannya.</p>';
  }
}
$('calPrev').onclick = () => { calM--; if (calM < 0) { calM = 11; calY--; } calSel = null; renderCalendar(); };
$('calNext').onclick = () => { calM++; if (calM > 11) { calM = 0; calY++; } calSel = null; renderCalendar(); };

// ---------- Riwayat ----------
function allEvents() {
  return [
    ...S.urges.map((u, i) => ({ ...u, kind: 'urge', i })),
    ...S.relapses.map((r, i) => ({ ...r, kind: 'relapse', i })),
  ].sort((a, b) => new Date(b.t) - new Date(a.t));
}
function eventHtml(e) {
  const isU = e.kind === 'urge';
  const title = isU ? `Godaan dilawan${e.intensity ? ' · kekuatan ' + e.intensity + '/5' : ''}` : 'Kebobolan';
  const tags = e.triggers && e.triggers.length ? e.triggers.map(esc).join(' · ') : '<span class="meta">tanpa pemicu</span>';
  return `<div class="event">
    <div class="ic">${isU ? '🛡️' : '🔄'}</div>
    <div><div><b>${title}</b></div><div class="meta">${fmtTime(e.t)}</div>
    <div class="tags">${tags}</div>${e.note ? `<div class="meta">${esc(e.note)}</div>` : ''}</div>
    <button class="del" data-kind="${e.kind}" data-i="${e.i}" aria-label="Hapus">🗑</button>
  </div>`;
}
function bindDelete(container) {
  container.querySelectorAll('.del').forEach((b) => {
    b.onclick = () => {
      if (!confirm('Hapus catatan ini?')) return;
      const i = +b.dataset.i;
      if (b.dataset.kind === 'urge') S.urges.splice(i, 1);
      else {
        S.relapses.splice(i, 1);
        // Hitung ulang waktu mulai: kebobolan terakhir, atau mulai pertama
        const lastRel = S.relapses.map((r) => r.t).sort().pop();
        S.start = lastRel || S.firstStart;
        S.celebrated = passedMilestone();
      }
      save();
      renderHome();
      if ($('tab-cal').classList.contains('active')) renderCalendar();
      if ($('tab-log').classList.contains('active')) renderLog();
    };
  });
}
function renderLog() {
  // Hitung pemicu terbanyak
  const count = {};
  [...S.urges, ...S.relapses].forEach((e) => (e.triggers || []).forEach((t) => (count[t] = (count[t] || 0) + 1)));
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = top.length ? top[0][1] : 1;
  $('triggerBars').innerHTML = top.length
    ? top.map(([t, n]) => `<div class="bar"><div class="lbl"><span>${esc(t)}</span><span>${n}x</span></div><div class="track"><div class="fill" style="width:${(n / max) * 100}%"></div></div></div>`).join('')
    : '<div class="empty-msg">Belum ada data. Pilih pemicu tiap kali kamu mencatat, nanti polanya muncul di sini.</div>';
  const evs = allEvents();
  $('eventList').innerHTML = evs.length ? evs.map(eventHtml).join('') : '<div class="empty-msg">Belum ada catatan.</div>';
  bindDelete($('eventList'));
}

// ---------- Pengaturan ----------
function renderSettings() {
  $('setReasons').value = S.reasons.join('\n');
  $('setActs').value = S.activities.join('\n');
  $('setTimer').value = S.timerMin;
  $('setIslami').checked = S.showIslami;
  $('setStart').value = toInput(S.start);
  $('versionLabel').textContent = 'Fokus v' + VERSI_APP;
  renderChecklistSettings();
}
$('btnSaveSet').onclick = () => {
  S.reasons = lines($('setReasons').value);
  S.activities = lines($('setActs').value);
  S.timerMin = +$('setTimer').value;
  S.showIslami = $('setIslami').checked;
  const st = new Date($('setStart').value);
  if (!isNaN(st) && st <= new Date() && toInput(st) !== toInput(S.start)) {
    const lastRel = S.relapses.map((r) => r.t).sort().pop();
    if (lastRel && st < new Date(lastRel)) return toast('Waktu mulai tidak boleh sebelum kebobolan terakhir');
    S.start = st.toISOString();
    if (!S.relapses.length) S.firstStart = S.start;
    S.celebrated = passedMilestone();
  }
  save();
  renderHome();
  showQuote(dailyQuote());
  toast('Tersimpan ✓');
};
$('btnBackup').onclick = () => {
  const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fokus-backup-${dayKey(new Date())}.json`;
  a.click();
};
$('fileRestore').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data.start || !Array.isArray(data.relapses)) throw new Error();
    if (!confirm('Data sekarang akan diganti dengan isi backup. Lanjut?')) return;
    S = data;
    save();
    location.reload();
  } catch { toast('File backup tidak valid'); }
  e.target.value = '';
};
$('btnWipe').onclick = () => {
  if (!confirm('Yakin hapus SEMUA data? Tidak bisa dibatalkan.')) return;
  localStorage.removeItem(KEY);
  location.reload();
};

// ---------- Onboarding ----------
$('obGo').onclick = () => {
  const st = new Date($('obStart').value);
  if (isNaN(st) || st > new Date()) return toast('Isi waktu yang valid (tidak di masa depan)');
  S = newState(st.toISOString(), lines($('obReasons').value));
  // Anggap milestone yang sudah lewat tidak perlu dirayakan ulang
  S.celebrated = passedMilestone();
  save();
  closeOv('ovOnboard');
  start();
};

// ---------- Mulai ----------
function start() {
  const n = new Date();
  $('todayLabel').textContent = `${n.getDate()} ${BULAN[n.getMonth()]} ${n.getFullYear()}`;
  showQuote(dailyQuote());
  renderHome();
  setInterval(renderHome, 1000);
}

if (S) start();
else {
  $('obStart').value = toInput(new Date());
  openOv('ovOnboard');
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
