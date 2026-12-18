// ============ Focus · Qur'an ('ain demi 'ain) ============
// Teks & font: KFGQPC Hafs v18 (Mushaf Madinah), dipakai tanpa diubah.
// Pembagian 'ain (ruku'): quran-meta (MIT). Lihat README.

const AIN_TOTAL = 556;
const RAMADAN = '2027-02-08'; // perkiraan 1 Ramadan 1448 H, menunggu sidang isbat
const AR_DIGIT = '٠١٢٣٤٥٦٧٨٩';
const toAr = (n) => String(n).replace(/\d/g, (d) => AR_DIGIT[d]);

let QTEXT = null;          // teks dimuat saat reader pertama kali dibuka
let QTAJ = null;           // data warna tajwid (dimuat kalau 🎨 menyala)
let qSel = null;           // ayat yang sedang dipilih (id absolut)
let qLastAin = 0;          // 'ain terakhir yang tampil di reader

function ensureQuran() {
  if (!S.quran) S.quran = { next: 1, log: {}, bookmark: null, size: 26, khatam: 0 };
  if (S.quran.tajwid === undefined) S.quran.tajwid = true;
  if (S.quran.guide === undefined) S.quran.guide = true;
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

// ---------- Warna tajwid & waqaf ----------
// Data: anotasi tajwid Quran.ws (CC BY 4.0), dipetakan ke teks KFGQPC (posisi per code point).
// Indeks warna: 0 ungu (ghunnah/idgham bighunnah/mad lazim), 1 biru muda (iqlab/mad wajib),
// 2 hijau (ikhfa/mad jaiz/mad shilah), 3 merah (idgham bilaghunnah), 4 biru (qalqalah), 5 abu-abu (tidak dibaca)
async function loadTajwid() {
  if (QTAJ) return QTAJ;
  const r = await fetch('quran-tajweed.json');
  if (!r.ok) throw new Error('load');
  QTAJ = await r.json();
  return QTAJ;
}
const WAQF_COL = { '\u06D6': 2, '\u06D7': 3, '\u06D8': 3, '\u06D9': 2, '\u06DA': 4, '\u06DB': 4 };
const NO_JOIN_AFTER = new Set('ءآأؤإاةدذرزوٱ');
const isMark = (c) => /\p{Mn}/u.test(c) && !(c in WAQF_COL);
const isLetter = (c) => /\p{Lo}/u.test(c);

// Warnai satu ayat. Potongan warna selalu satu huruf utuh beserta harakatnya,
// dan sambungan huruf dijaga dengan zero-width joiner supaya kata tidak "putus".
function colorize(text, runs) {
  const cp = Array.from(text), n = cp.length, col = new Array(n).fill(-1);
  if (runs) for (const [a, b, c] of runs) for (let k = a; k < b && k < n; k++) col[k] = c;
  for (let k = 0; k < n; k++) if (cp[k] in WAQF_COL) col[k] = WAQF_COL[cp[k]];
  if (!col.some((c) => c >= 0)) return esc(text);
  const cl = [];
  for (let i = 0; i < n;) {
    let j = i + 1;
    if (!(cp[i] in WAQF_COL)) while (j < n && isMark(cp[j])) j++;
    let c = -1;
    for (let k = i; k < j; k++) if (col[k] >= 0) { c = col[k]; break; }
    cl.push({ t: cp.slice(i, j).join(''), c, b: cp[i] });
    i = j;
  }
  const rs = [];
  for (const x of cl) {
    const last = rs[rs.length - 1];
    if (last && last.c === x.c) { last.t += x.t; last.lb = x.b; } else rs.push({ t: x.t, c: x.c, fb: x.b, lb: x.b });
  }
  const joins = (a, b) => isLetter(a) && isLetter(b) && !NO_JOIN_AFTER.has(a) && b !== 'ء';
  let out = '';
  rs.forEach((r, k) => {
    const pre = k && joins(rs[k - 1].lb, r.fb) ? '\u200D' : '';
    const post = k + 1 < rs.length && joins(r.lb, rs[k + 1].fb) ? '\u200D' : '';
    const body = pre + esc(r.t) + post;
    out += r.c >= 0 ? `<span class="tj${r.c}">${body}</span>` : body;
  });
  return out;
}
function ayahText(id) {
  const [s, a] = surahOf(id);
  const runs = ensureQuran().tajwid && QTAJ ? QTAJ[s - 1][a - 1] : null;
  return colorize(QTEXT[s - 1][a - 1], runs);
}
function ayahInner(id) { return `${ayahText(id)} <span class="q-num">﴿${toAr(surahOf(id)[1])}﴾</span>`; }

// Kartu pengingat waqaf (+ legenda warna tajwid kalau 🎨 menyala)
function guideHtml() {
  const leg = ensureQuran().tajwid ? `<div class="leg">
    <span><i class="b0"></i>Ghunnah · Idgham bighunnah · Mad lazim</span>
    <span><i class="b3"></i>Idgham bilaghunnah</span>
    <span><i class="b2"></i>Ikhfa · Mad jaiz</span>
    <span><i class="b1"></i>Iqlab · Mad wajib</span>
    <span><i class="b4"></i>Qalqalah</span>
    <span><i class="b5"></i>Not pronounced</span></div>` : '';
  return `<div class="q-guide" id="qGuide">
    <h3>Waqaf reminder</h3>
    <div class="wq">
      <b class="tj3">قلى</b><span>Better to stop</span>
      <b class="tj4">ج</b><span>You may stop</span>
      <b class="tj2">صلى</b><span>May stop, better to continue</span>
      <b class="tj2">لا</b><span>Don't stop here (mid-ayah)</span>
    </div>
    <div class="wq small">
      <b class="tj3">مـ</b><span>Must stop</span>
      <b class="tj4">∴</b><span>Two of these: stop at one only</span>
    </div>${leg}
    <button class="btn" id="qGuideOk">Got it ✓</button>
  </div>`;
}
function showGuide(on) {
  const g = $('qGuide');
  if (g) g.remove();
  $('qInfo').classList.toggle('on', on);
  if (!on) return;
  $('qBody').insertAdjacentHTML('afterbegin', guideHtml());
  $('qGuideOk').onclick = () => {
    const q = ensureQuran();
    if (q.guide) toast('Hidden. Tap ⓘ anytime to see it again.');
    q.guide = false; save(); showGuide(false);
  };
}

function ainHtml(n) {
  const [a, b] = ainRange(n);
  let h = `<div class="q-ain" data-ain="${n}"><div class="q-ainhead">'Ain ${n} · ${ainLabel(n)} · Juz ${juzOf(a)}</div>`;
  const [s, x] = surahOf(a);
  if (x === 1) {
    h += `<div class="q-surah"><span class="ar">${QMETA.nameAr[s - 1]}</span><small>${QMETA.nameEn[s - 1]} · ${QMETA.surahLen[s - 1]} ayat</small></div>`;
    // Basmalah diambil dari Al-Fatihah ayat 1 (bukan diketik ulang). At-Taubah tanpa basmalah.
    if (s !== 1 && s !== 9) h += `<div class="q-basmalah ar" data-id="1">${ayahText(1)}</div>`;
  }
  h += '<div class="q-text ar">';
  for (let id = a; id <= b; id++) {
    h += `<span class="q-aya" data-id="${id}">${ayahInner(id)}</span> `;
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
  if (q.tajwid) { try { await loadTajwid(); } catch { /* tanpa warna kalau gagal dimuat */ } }
  $('qTajwid').classList.toggle('on', q.tajwid);
  $('qBody').innerHTML = '';
  appendAin(q.next);
  showGuide(q.guide);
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
// 🎨 nyalakan/matikan warna tajwid (tanda waqaf tetap berwarna)
function rerenderText() {
  $('qBody').querySelectorAll('.q-aya').forEach((el) => (el.innerHTML = ayahInner(+el.dataset.id)));
  $('qBody').querySelectorAll('.q-basmalah').forEach((el) => (el.innerHTML = ayahText(1)));
  if ($('qGuide')) showGuide(true);
}
$('qTajwid').onclick = async () => {
  const q = ensureQuran();
  q.tajwid = !q.tajwid; save();
  $('qTajwid').classList.toggle('on', q.tajwid);
  if (q.tajwid) { try { await loadTajwid(); } catch { toast('Could not load tajweed colours'); } }
  if (QTEXT && !$('reader').classList.contains('sum')) rerenderText();
  toast(q.tajwid ? '🎨 Tajweed colours on' : 'Tajweed colours off');
};
$('qInfo').onclick = () => {
  if ($('reader').classList.contains('sum')) return;
  const on = !$('qGuide');
  showGuide(on);
  if (on) $('qScroll').scrollTop = 0;
};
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
