// ===================== Fokus — harian.js =====================
// Checklist harian: sholat (dengan status), rutinitas, streak, dan insight.
// Data: S.checklist = daftar item, S.daily = { 'YYYY-MM-DD': { idItem: nilai } }

const DEFAULT_CHECKLIST = [
  { id: 'subuh', name: 'Subuh', type: 'sholat' },
  { id: 'dzuhur', name: 'Dzuhur', type: 'sholat' },
  { id: 'ashar', name: 'Ashar', type: 'sholat' },
  { id: 'maghrib', name: 'Maghrib', type: 'sholat' },
  { id: 'isya', name: 'Isya', type: 'sholat' },
  { id: 'mandi-pagi', name: 'Mandi pagi', type: 'cek' },
  { id: 'dhuha', name: 'Sholat dhuha', type: 'cek' },
  { id: 'malam', name: 'Bersih-bersih malam', type: 'pilihan', options: ['Mandi', 'Cuci muka + sikat gigi'] },
  { id: 'tidur', name: 'Tidur sebelum 23.00', type: 'cek' },
];
const STATUS_SHOLAT = [
  { v: 'jamaah', label: 'Berjamaah' },
  { v: 'sendiri', label: 'Sendiri' },
  { v: 'telat', label: 'Telat' },
  { v: 'lewat', label: 'Terlewat' },
];
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const TIPE_LABEL = { cek: 'Centang', pilihan: 'Pilihan', sholat: 'Status sholat' };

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

function streakBadge(n) { return n > 0 ? `<span class="streak">🔥 ${n} hari</span>` : ''; }

function renderHarian() {
  ensureChecklist();
  const today = dayKey(new Date());
  if (hDay > today) hDay = today;
  const d = new Date(hDay + 'T12:00');
  $('hDate').textContent = `${NAMA_HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`;
  $('hSub').textContent = hDay === today ? 'Hari ini' : hDay === shiftDay(today, -1) ? 'Kemarin' : 'Mengisi hari lalu';
  $('hNext').style.visibility = hDay >= today ? 'hidden' : 'visible';

  // Ringkasan
  const total = S.checklist.length;
  const done = S.checklist.filter((i) => isDone(i, hDay)).length;
  $('hRingFg').style.strokeDashoffset = H_LEN * (1 - (total ? done / total : 0));
  $('hCount').textContent = `${done}/${total}`;
  $('hSholatStreak').textContent = streakOf(sholatLengkap);
  $('hAllMsg').textContent = total && done === total ? 'Semua selesai! 🎉' : `${total - done} lagi`;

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
    const style = p > 0 ? `style="background:rgba(52,211,153,${0.12 + p * 0.7})"` : '';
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
  if (sholatItems().length) checks.push({ name: 'Sholat 5 waktu lengkap', fn: sholatLengkap });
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
    $('hInsight').innerHTML = `<div class="empty-msg">Isi checklist minimal 7 hari untuk melihat pola. Sekarang: ${days.length}/7 hari.</div>`;
  } else if (!rows.length) {
    $('hInsight').innerHTML = '<div class="empty-msg">Belum terlihat pola yang jelas. Terus isi ya, makin banyak data makin akurat.</div>';
  } else {
    $('hInsight').innerHTML = rows.slice(0, 3).map((r) =>
      `<div class="insight"><b>${esc(r.name)}</b>: di hari kamu melakukannya, godaan & kebobolan <b class="up">${r.pct}% lebih jarang</b>
      <div class="meta">rata-rata ${r.a.toFixed(1)} vs ${r.b.toFixed(1)} kali per hari</div></div>`).join('');
  }
}

// ---------- Atur daftar checklist (di tab Atur) ----------
function renderChecklistSettings() {
  ensureChecklist();
  $('clList').innerHTML = S.checklist.map((it, i) => `
    <div class="cl-row">
      <div class="cl-name" data-i="${i}"><b>${esc(it.name)}</b>
        <span class="meta">${TIPE_LABEL[it.type]}${it.options ? ': ' + it.options.map(esc).join(' / ') : ''}</span></div>
      <button data-up="${i}" aria-label="Naik">↑</button>
      <button data-down="${i}" aria-label="Turun">↓</button>
      <button data-del="${i}" aria-label="Hapus">🗑</button>
    </div>`).join('') || '<div class="empty-msg">Daftar kosong.</div>';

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
      if (!confirm(`Hapus "${it.name}" dari checklist?`)) return;
      S.checklist.splice(+b.dataset.del, 1);
      save(); renderChecklistSettings();
    };
  });
  $('clList').querySelectorAll('.cl-name').forEach((el) => {
    el.onclick = () => {
      const it = S.checklist[+el.dataset.i];
      const nama = prompt('Ganti nama:', it.name);
      if (nama && nama.trim()) { it.name = nama.trim(); save(); renderChecklistSettings(); }
    };
  });
}
$('clType').onchange = () => { $('clOptWrap').style.display = $('clType').value === 'pilihan' ? '' : 'none'; };
$('clAdd').onclick = () => {
  ensureChecklist();
  const name = $('clName').value.trim();
  const type = $('clType').value;
  if (!name) return toast('Nama kegiatan belum diisi');
  const item = { id: 'c' + Date.now(), name, type };
  if (type === 'pilihan') {
    item.options = $('clOpts').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (item.options.length < 2) return toast('Isi minimal 2 pilihan, pisahkan dengan koma');
  }
  S.checklist.push(item);
  save();
  $('clName').value = '';
  $('clOpts').value = '';
  renderChecklistSettings();
  toast(`"${name}" ditambahkan ✓`);
};
