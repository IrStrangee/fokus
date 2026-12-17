// ===================== Focus — harian.js =====================
// Checklist harian: sholat (dengan status), rutinitas, streak, dan insight.
// Data: S.checklist = daftar item, S.daily = { 'YYYY-MM-DD': { idItem: nilai } }

const DEFAULT_CHECKLIST = [
  { id: 'subuh', name: 'Fajr', type: 'sholat' },
  { id: 'dzuhur', name: 'Dhuhr', type: 'sholat' },
  { id: 'ashar', name: 'Asr', type: 'sholat' },
  { id: 'maghrib', name: 'Maghrib', type: 'sholat' },
  { id: 'isya', name: 'Isha', type: 'sholat' },
  { id: 'mandi-pagi', name: 'Morning shower', type: 'cek' },
  { id: 'dhuha', name: 'Dhuha', type: 'cek' },
  { id: 'malam', name: 'Night routine', type: 'pilihan', options: ['Shower', 'Wash face + brush teeth'] },
  { id: 'tidur', name: 'In bed by 11 pm', type: 'cek' },
];
const STATUS_SHOLAT = [
  { v: 'jamaah', label: "Jama'ah" },
  { v: 'sendiri', label: 'Alone' },
  { v: 'telat', label: 'Late' },
  { v: 'lewat', label: 'Missed' },
];
const NAMA_HARI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIPE_LABEL = { cek: 'Checkbox', pilihan: 'Choice', sholat: 'Prayer status' };

let hDay = dayKey(new Date()); // hari yang sedang dilihat di tab Harian

// Pengguna lama belum punya checklist -> isi dengan daftar awal
function ensureChecklist() {
  if (!S.checklist) {
    S.checklist = DEFAULT_CHECKLIST.map((x) => ({ ...x, options: x.options ? [...x.options] : undefined }));
    save();
  }
  if (!S.daily) S.daily = {};
}

// ---------- Helper data ----------
function getVal(k, id) { return (S.daily[k] || {})[id]; }
function setVal(k, id, v) {
  S.daily[k] = S.daily[k] || {};
  if (v === undefined || v === null || v === false) delete S.daily[k][id];
  else S.daily[k][id] = v;
  if (!Object.keys(S.daily[k]).length) delete S.daily[k];
  save();
}
function isDone(item, k) {
  const v = getVal(k, item.id);
  if (item.type === 'sholat') return !!v && v !== 'lewat';
  return !!v;
}
function shiftDay(k, n) {
  const d = new Date(k + 'T12:00');
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
// Streak: hitung hari berturut-turut ke belakang.
// Kalau hari ini belum selesai, mulai hitung dari kemarin (hari ini masih berjalan).
function streakOf(fn) {
  let k = dayKey(new Date());
  if (!fn(k)) k = shiftDay(k, -1);
  let n = 0;
  while (n < 5000 && fn(k)) { n++; k = shiftDay(k, -1); }
  return n;
}
const sholatItems = () => S.checklist.filter((i) => i.type === 'sholat');
function sholatLengkap(k) {
  const s = sholatItems();
  return s.length > 0 && s.every((i) => isDone(i, k));
}
function dayPercent(k) {
  const n = S.checklist.length;
  return n ? S.checklist.filter((i) => isDone(i, k)).length / n : 0;
}

// ---------- Tampilan tab Harian ----------
const H_LEN = 2 * Math.PI * 34;
$('hRingFg').style.strokeDasharray = H_LEN;

function streakBadge(n) { return n > 0 ? `<span class="streak">🔥 ${n}</span>` : ''; }

function renderHarian() {
  ensureChecklist();
  const today = dayKey(new Date());
  if (hDay > today) hDay = today;
  const d = new Date(hDay + 'T12:00');
  $('hDate').textContent = `${NAMA_HARI[d.getDay()]}, ${BULAN[d.getMonth()]} ${d.getDate()}`;
  $('hSub').textContent = hDay === today ? 'Today' : hDay === shiftDay(today, -1) ? 'Yesterday' : 'Filling in a past day';
  $('hNext').style.visibility = hDay >= today ? 'hidden' : 'visible';

  // Ringkasan
  const total = S.checklist.length;
  const done = S.checklist.filter((i) => isDone(i, hDay)).length;
  $('hRingFg').style.strokeDashoffset = H_LEN * (1 - (total ? done / total : 0));
  $('hCount').textContent = `${done} of ${total} done`;
  $('hSholatStreak').textContent = streakOf(sholatLengkap);
  $('hAllMsg').textContent = total && done === total ? 'All done. Beautiful day 🌅' : `${total - done} to go`;

  // Sholat
  const sh = sholatItems();
  $('hSholatBox').style.display = sh.length ? '' : 'none';
  $('hSholat').innerHTML = sh.map((it) => {
    const v = getVal(hDay, it.id);
    return `<div class="h-item">
      <div class="h-row"><b>${esc(it.name)}</b>${streakBadge(streakOf((k) => isDone(it, k)))}</div>
      <div class="seg">${STATUS_SHOLAT.map((s) =>
        `<button class="s-${s.v}${v === s.v ? ' on' : ''}" data-id="${it.id}" data-v="${s.v}">${s.label}</button>`).join('')}</div>
    </div>`;
  }).join('');

  // Rutinitas (centang & pilihan)
  const rut = S.checklist.filter((i) => i.type !== 'sholat');
  $('hRutinBox').style.display = rut.length ? '' : 'none';
  $('hRutin').innerHTML = rut.map((it) => {
    const v = getVal(hDay, it.id);
    const st = streakBadge(streakOf((k) => isDone(it, k)));
    if (it.type === 'cek') {
      return `<button class="h-item h-cek${v ? ' on' : ''}" data-id="${it.id}">
        <span class="box"></span><b>${esc(it.name)}</b>${st}</button>`;
    }
    return `<div class="h-item">
      <div class="h-row"><b>${esc(it.name)}</b>${st}</div>
      <div class="seg">${(it.options || []).map((o) =>
        `<button class="s-opt${v === o ? ' on' : ''}" data-id="${it.id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
    </div>`;
  }).join('');

  // Klik: status sholat / pilihan (tekan lagi untuk membatalkan)
  document.querySelectorAll('#tab-harian .seg button').forEach((b) => {
    b.onclick = () => {
      const cur = getVal(hDay, b.dataset.id);
      setVal(hDay, b.dataset.id, cur === b.dataset.v ? null : b.dataset.v);
      renderHarian();
    };
  });
  document.querySelectorAll('#tab-harian .h-cek').forEach((b) => {
    b.onclick = () => {
      setVal(hDay, b.dataset.id, !getVal(hDay, b.dataset.id));
      renderHarian();
    };
  });

  renderHeatmap(today);
  renderInsight(today);
  renderQuranCard();
}
$('hPrev').onclick = () => { hDay = shiftDay(hDay, -1); renderHarian(); };
$('hNext').onclick = () => { hDay = shiftDay(hDay, 1); renderHarian(); };

// 28 hari terakhir: makin hijau = makin lengkap
function renderHeatmap(today) {
  const start = shiftDay(today, -27);
  const offset = (new Date(start + 'T12:00').getDay() + 6) % 7; // Senin = 0
  let html = '<div class="hm-cell empty"></div>'.repeat(offset);
  for (let i = 0; i < 28; i++) {
    const k = shiftDay(start, i);
    const p = dayPercent(k);
    const style = p > 0 ? `style="background:rgba(230,69,83,${0.1 + p * 0.75});color:${p > 0.55 ? '#fff' : 'inherit'}"` : '';
    html += `<button class="hm-cell${k === hDay ? ' sel' : ''}" data-k="${k}" ${style}>${+k.slice(8)}</button>`;
  }
  $('hHeat').innerHTML = html;
  $('hHeat').querySelectorAll('[data-k]').forEach((c) => {
    c.onclick = () => { hDay = c.dataset.k; renderHarian(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  });
}

// Insight: bandingkan godaan & kebobolan di hari kebiasaan dilakukan vs tidak
function renderInsight(today) {
  const events = {};
  [...S.urges, ...S.relapses].forEach((e) => { const k = dayKey(e.t); events[k] = (events[k] || 0) + 1; });
  const days = Object.keys(S.daily).filter((k) => k < today); // hari yang sudah lewat & pernah diisi

  const checks = [];
  if (sholatItems().length) checks.push({ name: 'All five prayers', fn: sholatLengkap });
  S.checklist.filter((i) => i.type !== 'sholat').forEach((it) => checks.push({ name: it.name, fn: (k) => isDone(it, k) }));

  const avg = (arr) => arr.reduce((s, k) => s + (events[k] || 0), 0) / arr.length;
  const rows = [];
  checks.forEach((c) => {
    const yes = days.filter(c.fn), no = days.filter((k) => !c.fn(k));
    if (yes.length < 3 || no.length < 3) return;
    const a = avg(yes), b = avg(no);
    if (b > a) rows.push({ name: c.name, a, b, pct: Math.round((1 - a / b) * 100) });
  });
  rows.sort((x, y) => y.pct - x.pct);

  if (days.length < 7) {
    $('hInsight').innerHTML = `<div class="empty-msg">Fill in your checklist for at least 7 days to see patterns. So far: ${days.length}/7.</div>`;
  } else if (!rows.length) {
    $('hInsight').innerHTML = '<div class="empty-msg">No clear pattern yet. Keep going: more days, sharper insights.</div>';
  } else {
    $('hInsight').innerHTML = rows.slice(0, 3).map((r) =>
      `<div class="insight"><b>${esc(r.name)}</b>: on days you do it, urges & slips are <b class="up">${r.pct}% less frequent</b>
      <div class="meta">avg ${r.a.toFixed(1)} vs ${r.b.toFixed(1)} per day</div></div>`).join('');
  }
}

// ---------- Atur daftar checklist (di tab Atur) ----------
function renderChecklistSettings() {
  ensureChecklist();
  $('clList').innerHTML = S.checklist.map((it, i) => `
    <div class="cl-row">
      <div class="cl-name" data-i="${i}"><b>${esc(it.name)}</b>
        <span class="meta">${TIPE_LABEL[it.type]}${it.options ? ': ' + it.options.map(esc).join(' / ') : ''}</span></div>
      <button data-up="${i}" aria-label="Move up">↑</button>
      <button data-down="${i}" aria-label="Move down">↓</button>
      <button data-del="${i}" aria-label="Delete">🗑</button>
    </div>`).join('') || '<div class="empty-msg">Your checklist is empty.</div>';

  const move = (i, j) => {
    if (j < 0 || j >= S.checklist.length) return;
    [S.checklist[i], S.checklist[j]] = [S.checklist[j], S.checklist[i]];
    save(); renderChecklistSettings();
  };
  $('clList').querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1); });
  $('clList').querySelectorAll('[data-down]').forEach((b) => { b.onclick = () => move(+b.dataset.down, +b.dataset.down + 1); });
  $('clList').querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      const it = S.checklist[+b.dataset.del];
      if (!confirm(`Remove "${it.name}" from your checklist?`)) return;
      S.checklist.splice(+b.dataset.del, 1);
      save(); renderChecklistSettings();
    };
  });
  $('clList').querySelectorAll('.cl-name').forEach((el) => {
    el.onclick = () => {
      const it = S.checklist[+el.dataset.i];
      const nama = prompt('Rename:', it.name);
      if (nama && nama.trim()) { it.name = nama.trim(); save(); renderChecklistSettings(); }
    };
  });
}
$('clType').onchange = () => { $('clOptWrap').style.display = $('clType').value === 'pilihan' ? '' : 'none'; };
$('clAdd').onclick = () => {
  ensureChecklist();
  const name = $('clName').value.trim();
  const type = $('clType').value;
  if (!name) return toast('Please give it a name');
  const item = { id: 'c' + Date.now(), name, type };
  if (type === 'pilihan') {
    item.options = $('clOpts').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (item.options.length < 2) return toast('Add at least 2 options, separated by commas');
  }
  S.checklist.push(item);
  save();
  $('clName').value = '';
  $('clOpts').value = '';
  renderChecklistSettings();
  toast(`"${name}" added ✓`);
};
