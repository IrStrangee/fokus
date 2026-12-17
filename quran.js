// ============ Focus · Qur'an ('ain demi 'ain) ============
// Teks & font: KFGQPC Hafs v18 (Mushaf Madinah), dipakai tanpa diubah.
// Pembagian 'ain (ruku'): quran-meta (MIT). Lihat README.

const AIN_TOTAL = 556;
const RAMADAN = '2027-02-08'; // perkiraan 1 Ramadan 1448 H, menunggu sidang isbat
const AR_DIGIT = '٠١٢٣٤٥٦٧٨٩';
const toAr = (n) => String(n).replace(/\d/g, (d) => AR_DIGIT[d]);

let QTEXT = null;          // teks dimuat saat reader pertama kali dibuka
let qSel = null;           // ayat yang sedang dipilih (id absolut)
let qLastAin = 0;          // 'ain terakhir yang tampil di reader

function ensureQuran() {
  if (!S.quran) S.quran = { next: 1, log: {}, bookmark: null, size: 26, khatam: 0 };
  return S.quran;
}

// ---------- Helper indeks ----------
// id absolut (1..6236) -> [nomor surah 1..114, nomor ayat]
function surahOf(id) {
  const st = QMETA.surahStart;
  let lo = 0, hi = 113;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (st[mid] <= id) lo = mid; else hi = mid - 1; }
  return [lo + 1, id - st[lo] + 1];
}
function juzOf(id) { let j = 0; while (j < 29 && QMETA.juz[j + 1] <= id) j++; return j + 1; }
function ainRange(n) { return [QMETA.ruku[n - 1], QMETA.ruku[n] - 1]; }
function ainLabel(n) {
  const [a, b] = ainRange(n);
  const [s, x] = surahOf(a), [, y] = surahOf(b);
  return `QS ${QMETA.nameEn[s - 1]} ${x}–${y}`;
}
function ayahLabel(id) { const [s, a] = surahOf(id); return `QS ${QMETA.nameEn[s - 1]} ${a}`; }

// ---------- Statistik ----------
const qCount = (k) => (ensureQuran().log[k] || 0);
const qStreak = () => streakOf((k) => qCount(k) >= 1);
function qWeek() { let n = 0, k = dayKey(new Date()); for (let i = 0; i < 7; i++) { n += qCount(k); k = shiftDay(k, -1); } return n; }
function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / HARI); }
function fmtDate(k) { const d = new Date(k + 'T12:00'); return `${BULAN[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`; }

// Perkiraan khatam dari rata-rata 14 hari terakhir (butuh data minimal 3 hari)
function khatamEstimate() {
  const q = ensureQuran(), today = dayKey(new Date());
  const keys = Object.keys(q.log).sort();
  if (!keys.length) return null;
  const span = Math.min(14, daysBetween(keys[0], today) + 1);
  if (span < 3) return null;
  let sum = 0, k = today;
  for (let i = 0; i < span; i++) { sum += qCount(k); k = shiftDay(k, -1); }
  const pace = sum / span;
  if (!pace) return null;
  const left = AIN_TOTAL - (q.next - 1);
  return { pace, date: shiftDay(today, Math.ceil(left / pace)) };
}
function ramadanInfo() {
  const days = daysBetween(dayKey(new Date()), RAMADAN);
  if (days < 0) return null;
  const left = AIN_TOTAL - (ensureQuran().next - 1);
  return { days, perDay: days ? Math.ceil(left / days) : left };
}

// ---------- Kartu di tab Daily ----------
function renderQuranCard() {
  const q = ensureQuran(), today = dayKey(new Date());
  const done = qCount(today), st = qStreak(), n = q.next;
  const [a] = ainRange(n);
  const est = khatamEstimate();
  let body;
  if (done >= 1) {
    body = `<div class="q-big">✓ Done for today${done > 1 ? ` <span class="q-bonus">Bonus +${done - 1}</span>` : ''}</div>
      <div class="hint">Next: 'Ain ${n} · ${ainLabel(n)}</div>`;
  } else {
    body = `<div class="q-big">'Ain ${n}</div>
      <div class="hint">${ainLabel(n)} · Juz ${juzOf(a)}</div>`;
  }
  const resume = q.bookmark && q.bookmark.ain === n ? `Continue from ${esc(ayahLabel(q.bookmark.id))} 🔖` : null;
  $('qCard').innerHTML = `
    <div class="h-row"><b>📖 Today's 'ain</b>${st ? `<span class="streak">🔥 ${st}</span>` : ''}</div>
    ${body}
    <div class="q-bar"><i style="width:${((n - 1) / AIN_TOTAL) * 100}%"></i></div>
    <div class="meta">'Ain ${n - 1} of ${AIN_TOTAL} done${q.khatam ? ` · Khatam ×${q.khatam}` : ''}${est ? ` · khatam ≈ ${fmtDate(est.date)}` : ''}</div>
    <button class="btn ${done ? '' : 'primary'}" id="qOpen" style="margin-top:12px">${resume || (done ? '+ Read one more' : 'Read now')}</button>`;
  $('qOpen').onclick = openReader;
}

// ---------- Reader ----------
async function loadText() {
  if (QTEXT) return QTEXT;
  const r = await fetch('quran-text.json');
  if (!r.ok) throw new Error('load');
  QTEXT = await r.json();
  return QTEXT;
}
function textOf(id) { const [s, a] = surahOf(id); return QTEXT[s - 1][a - 1]; }

function ainHtml(n) {
  const [a, b] = ainRange(n);
  let h = `<div class="q-ain" data-ain="${n}"><div class="q-ainhead">'Ain ${n} · ${ainLabel(n)} · Juz ${juzOf(a)}</div>`;
  const [s, x] = surahOf(a);
  if (x === 1) {
    h += `<div class="q-surah"><span class="ar">${QMETA.nameAr[s - 1]}</span><small>${QMETA.nameEn[s - 1]} · ${QMETA.surahLen[s - 1]} ayat</small></div>`;
    // Basmalah diambil dari Al-Fatihah ayat 1 (bukan diketik ulang). At-Taubah tanpa basmalah.
    if (s !== 1 && s !== 9) h += `<div class="q-basmalah ar">${QTEXT[0][0]}</div>`;
  }
  h += '<div class="q-text ar">';
  for (let id = a; id <= b; id++) {
    h += `<span class="q-aya" data-id="${id}">${textOf(id)} <span class="q-num">﴿${toAr(surahOf(id)[1])}﴾</span></span> `;
  }
  return h + '</div></div>';
}
function footHtml() {
  return `<div class="q-foot" id="qFoot">
    <button class="btn big primary" id="qDone">Done ✓</button>
    <button class="btn" id="qMore">Keep reading ↓</button>
  </div>`;
}
function bindFoot() {
  $('qDone').onclick = () => { markDone(); showSummary(); };
  $('qMore').onclick = () => {
    const finished = qLastAin;
    const restart = markDone();
    $('qFoot').outerHTML = `<div class="q-divider">✓ 'Ain ${finished} done · saved</div>`;
    if (restart) { showSummary(); return; }
    appendAin(ensureQuran().next);
  };
}
function appendAin(n) {
  qLastAin = n;
  $('qBody').insertAdjacentHTML('beforeend', ainHtml(n) + footHtml());
  bindFoot();
  $('qTitle').textContent = `'Ain ${n} of ${AIN_TOTAL}`;
  $('reader').classList.remove('sum');
}

async function openReader() {
  const q = ensureQuran();
  $('reader').classList.add('show');
  document.body.style.overflow = 'hidden';
  $('qBody').innerHTML = '<p class="hint center" style="margin-top:40px">Loading…</p>';
  $('qBody').style.fontSize = q.size + 'px';
  qSel = null; $('qStop').classList.remove('show');
  try { await loadText(); } catch {
    $('qBody').innerHTML = '<p class="hint center" style="margin-top:40px">Could not load the text. Check your connection and try again.</p>';
    return;
  }
  $('qBody').innerHTML = '';
  appendAin(q.next);
  $('qScroll').scrollTop = 0;
  if (q.bookmark && q.bookmark.ain === q.next) {
    const el = $('qBody').querySelector(`.q-aya[data-id="${q.bookmark.id}"]`);
    if (el) { el.classList.add('mark'); el.scrollIntoView({ block: 'center' }); }
  }
}
function closeReader() {
  $('reader').classList.remove('show');
  document.body.style.overflow = '';
  renderHarian();
}

// Tandai 'ain selesai. Return true kalau barusan khatam.
function markDone() {
  const q = ensureQuran(), today = dayKey(new Date());
  q.log[today] = (q.log[today] || 0) + 1;
  q.bookmark = null;
  q.next++;
  let khatam = false;
  if (q.next > AIN_TOTAL) { q.next = 1; q.khatam = (q.khatam || 0) + 1; khatam = true; }
  save();
  if (khatam) confetti();
  return khatam;
}

// Pilih ayat -> tombol "Stop here"
$('qBody').addEventListener('click', (e) => {
  const a = e.target.closest('.q-aya');
  if (!a) return;
  $('qBody').querySelectorAll('.q-aya.sel').forEach((x) => x.classList.remove('sel'));
  if (qSel === +a.dataset.id) { qSel = null; $('qStop').classList.remove('show'); return; }
  qSel = +a.dataset.id;
  a.classList.add('sel');
  $('qStopLbl').textContent = ayahLabel(qSel);
  $('qStop').classList.add('show');
});
$('qStopBtn').onclick = () => {
  const ain = +$('qBody').querySelector(`.q-aya[data-id="${qSel}"]`).closest('.q-ain').dataset.ain;
  const q = ensureQuran();
  // Kalau berhenti di 'ain berikutnya (setelah Keep reading), bookmark tetap di 'ain itu
  if (ain === q.next) { q.bookmark = { ain, id: qSel }; save(); toast(`🔖 Saved at ${ayahLabel(qSel)}`); }
  else toast('Progress saved ✓');
  closeReader();
};

function setSize(d) {
  const q = ensureQuran();
  q.size = Math.max(18, Math.min(44, q.size + d));
  $('qBody').style.fontSize = q.size + 'px';
  save();
}
$('qMinus').onclick = () => setSize(-2);
$('qPlus').onclick = () => setSize(2);
$('qBack').onclick = closeReader;

// ---------- Ringkasan setelah selesai ----------
function showSummary() {
  const q = ensureQuran(), today = dayKey(new Date()), n = q.next;
  const justKhatam = n === 1 && q.khatam;
  const doneN = justKhatam ? AIN_TOTAL : n - 1;
  const pct = doneN / AIN_TOTAL, L = 2 * Math.PI * 52;
  const done = qCount(today);
  const est = justKhatam ? null : khatamEstimate(), rm = justKhatam ? null : ramadanInfo();
  const juzReached = justKhatam ? 30 : juzOf(ainRange(Math.max(1, n - 1))[1]);
  $('qTitle').textContent = justKhatam ? 'Khatam 🎉' : 'Done for today';
  $('qStop').classList.remove('show');
  $('reader').classList.add('sum');
  $('qBody').innerHTML = `<div class="q-sum">
    ${justKhatam ? `<h1 class="center">Alhamdulillah, khatam ×${q.khatam} 🎉</h1><p class="center hint">The whole Qur'an, 'ain by 'ain. Starting again from 'Ain 1.</p>` : ''}
    <div class="q-ring">
      <svg viewBox="0 0 120 120"><circle class="ring-bg" cx="60" cy="60" r="52"/>
      <circle class="ring-fg" cx="60" cy="60" r="52" style="stroke-dasharray:${L};stroke-dashoffset:${L * (1 - pct)}"/></svg>
      <div class="q-ringtxt"><b>${(pct * 100).toFixed(1)}%</b><span>${doneN} of ${AIN_TOTAL}</span></div>
    </div>
    ${done > 1 ? `<p class="center"><span class="q-bonus">Bonus +${done - 1} today</span></p>` : ''}
    <div class="stats">
      <div class="stat"><b>${qStreak()}</b><span>day streak</span></div>
      <div class="stat"><b>${qWeek()}</b><span>'ain this week</span></div>
      <div class="stat"><b>${juzReached}</b><span>juz reached</span></div>
    </div>
    <div class="card"${justKhatam ? ' style="display:none"' : ''}>
      ${est ? `<p style="margin:0 0 6px">At this pace, khatam around <b>${fmtDate(est.date)}</b>.</p>` : `<p class="hint" style="margin:0 0 6px">Khatam estimate appears after 3 days of reading.</p>`}
      ${rm ? `<p style="margin:0">🌙 Ramadan in <b>${rm.days} days</b> (est. ${fmtDate(RAMADAN)}). ${rm.perDay <= 1 ? "1 'ain a day keeps you on track." : `To khatam before it: ${rm.perDay} 'ain a day.`}</p>` : ''}
    </div>
    <p class="hint center">Tomorrow: 'Ain ${n} · ${ainLabel(n)}</p>
    <button class="btn" id="qOneMore">+ Read one more 'ain</button>
    <button class="btn primary" id="qClose" style="margin-top:10px">Close</button>
  </div>`;
  $('qScroll').scrollTop = 0;
  $('qOneMore').onclick = () => { $('qBody').innerHTML = ''; appendAin(ensureQuran().next); $('qScroll').scrollTop = 0; };
  $('qClose').onclick = closeReader;
}

// ---------- Pengaturan: mulai dari 'ain tertentu ----------
function renderQuranSettings() {
  const q = ensureQuran();
  $('qSetAin').value = q.next;
}
$('qSetSave').onclick = () => {
  const v = parseInt($('qSetAin').value, 10);
  if (!(v >= 1 && v <= AIN_TOTAL)) return toast(`Enter a number from 1 to ${AIN_TOTAL}`);
  const q = ensureQuran();
  q.next = v; q.bookmark = null; save();
  toast(`Next up: 'Ain ${v} · ${ainLabel(v)}`);
};
$('qSetJuz').onchange = () => {
  const j = +$('qSetJuz').value;
  if (!j) return;
  const id = QMETA.juz[j - 1];
  // 'ain pertama yang mulai di atau setelah awal juz
  let n = 1; while (n < AIN_TOTAL && QMETA.ruku[n - 1] < id) n++;
  $('qSetAin').value = n;
  $('qSetJuz').value = '';
};
$('qSetJuz').innerHTML = '<option value="">Choose…</option>' + QMETA.juz.map((_, i) => `<option value="${i + 1}">Juz ${i + 1}</option>`).join('');
