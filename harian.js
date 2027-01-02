// ===================== Focus — harian.js =====================
// Checklist harian: sholat (dengan status), rutinitas, streak, dan insight.
// Data: S.checklist = daftar item, S.daily = { 'YYYY-MM-DD': { idItem: nilai } }

const DEFAULT_CHECKLIST = [
  { id: 'subuh', name: 'Fajr', type: 'sholat' },
  { id: 'dzuhur', name: 'Dhuhr', type: 'sholat' },
  { id: 'ashar', name: 'Asr', type: 'sholat' },
  { id: 'maghrib', name: 'Maghrib', type: 'sholat' },
  { id: 'isya', name: 'Isha', type: 'sholat' },
  { id: 'pagi', name: 'Morning', type: 'rutin', icon: '☀️' },
  { id: 'dhuha', name: 'Dhuha', type: 'cek' },
  { id: 'malam-r', name: 'Night', type: 'rutin', icon: '🌙' },
  { id: 'tidur', name: 'In bed by 11 pm', type: 'cek' },
];
const STATUS_SHOLAT = [
  { v: 'jamaah', label: "Jama'ah" },
  { v: 'sendiri', label: 'Alone' },
  { v: 'telat', label: 'Late' },
  { v: 'lewat', label: 'Missed' },
];
const NAMA_HARI = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIPE_LABEL = { cek: 'Checkbox', pilihan: 'Choice', sholat: 'Prayer status', rutin: 'Routine (shower, face, teeth)' };

// Rutinitas pagi/malam: setiap bagian dicentang sendiri. Bagian "kit" mengurangi jatah alat gigi.
const RUTIN_PARTS = [
  { id: 'shower', name: 'Shower' },
  { id: 'face', name: 'Wash face' },
  { id: 'brush', name: 'Toothbrush', kit: true },
  { id: 'tuft', name: 'One-tuft brush', kit: true },
  { id: 'scraper', name: 'Tongue scraper', kit: true },
  { id: 'paste', name: 'Toothpaste', kit: true },
];
// Jatah pemakaian tiap alat. Saldo awal: 16-31 Des 2026 dianggap 1x pakai per hari (16x).
const KIT_START = '2027-01-01';
const DEFAULT_KIT = [
  { id: 'brush', name: 'Toothbrush', quota: 180 },
  { id: 'tuft', name: 'One-tuft brush', quota: 90 },
  { id: 'scraper', name: 'Tongue scraper', quota: 200 },
  { id: 'paste', name: 'Toothpaste', quota: 443, ranOut: true },
];

let hDay = dayKey(new Date()); // hari yang sedang dilihat di tab Harian

// Pengguna lama belum punya checklist -> isi dengan daftar awal
function ensureChecklist() {
  if (!S.checklist) {
    S.checklist = DEFAULT_CHECKLIST.map((x) => ({ ...x, options: x.options ? [...x.options] : undefined }));
    save();
  }
  if (!S.daily) S.daily = {};
  migrateRutin();
  if (!S.kit) {
    S.kit = DEFAULT_KIT.map((x) => ({ ...x, from: KIT_START, seed: 16, log: [] }));
    save();
  }
}

// Sekali saja: "Morning shower" & "Night routine" lama -> rutinitas Morning & Night.
// Riwayat lama dipindahkan dan ditandai _old supaya hari-hari lama tetap dihitung selesai.
function migrateRutin() {
  if (S.rutinV) return;
  const iPagi = S.checklist.findIndex((i) => i.id === 'mandi-pagi');
  const iMalam = S.checklist.findIndex((i) => i.id === 'malam' && i.type === 'pilihan');
  if (iPagi >= 0) S.checklist[iPagi] = { id: 'pagi', name: 'Morning', type: 'rutin', icon: '☀️' };
  if (iMalam >= 0) S.checklist[iMalam] = { id: 'malam-r', name: 'Night', type: 'rutin', icon: '🌙' };
  if (!S.checklist.some((i) => i.id === 'pagi')) S.checklist.push({ id: 'pagi', name: 'Morning', type: 'rutin', icon: '☀️' });
  if (!S.checklist.some((i) => i.id === 'malam-r')) S.checklist.push({ id: 'malam-r', name: 'Night', type: 'rutin', icon: '🌙' });
  for (const k of Object.keys(S.daily)) {
    const d = S.daily[k];
    if (d['mandi-pagi']) d.pagi = { shower: true, _old: true };
    if (d.malam === 'Shower') d['malam-r'] = { shower: true, _old: true };
    else if (d.malam) d['malam-r'] = { face: true, brush: true, _old: true };
    delete d['mandi-pagi']; delete d.malam;
  }
  S.rutinV = 1;
  save();
}

// ---------- Alat gigi ----------
const kitOf = (id) => (S.kit || []).find((x) => x.id === id);
function kitTicksOn(k, partId) {
  return S.checklist.filter((i) => i.type === 'rutin').reduce((n, it) => n + (((getVal(k, it.id) || {})[partId]) ? 1 : 0), 0);
}
function kitUsed(kit) {
  let n = kit.seed || 0;
  for (const k of Object.keys(S.daily)) if (k >= kit.from) n += kitTicksOn(k, kit.id);
  return n;
}
const kitLeft = (kit) => kit.quota - kitUsed(kit);
// Ganti alat baru. Centang hari ini sebelum diganti tetap dihitung untuk alat lama.
function kitReplace(kit, ranOut) {
  const today = dayKey(new Date());
  const used = kitUsed(kit);
  let msg = `New ${kit.name.toLowerCase()} started ✓`;
  if (ranOut && used >= 50) { kit.quota = used; msg = `Noted: that tube lasted ${used} uses. New estimate: ${used}.`; }
  kit.log = kit.log || [];
  kit.log.push({ t: Date.now(), used });
  kit.from = today;
  kit.seed = -kitTicksOn(today, kit.id);
  save();
  toast(msg, 4500);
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
  if (item.type === 'rutin') return !!v && !!(v.brush || v._old); // selesai = sudah sikat gigi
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
    if (it.type === 'rutin') {
      const val = v || {};
      const chip = (p) => {
        const kit = p.kit && kitOf(p.id);
        const left = kit ? kitLeft(kit) : null;
        const sub = kit ? `<small class="${left <= 0 ? 'out' : ''}">${left <= 0 ? `${left} left · replace` : `${left} left`}</small>` : '';
        return `<button class="rchip${val[p.id] ? ' on' : ''}" data-id="${it.id}" data-p="${p.id}"><i></i><span>${p.name}${sub}</span></button>`;
      };
      const n = RUTIN_PARTS.filter((p) => val[p.id]).length;
      return `<div class="h-item">
        <div class="h-row"><b>${it.icon ? it.icon + ' ' : ''}${esc(it.name)}</b><span class="meta">${n} of ${RUTIN_PARTS.length} ${st}</span></div>
        <div class="rchips">${RUTIN_PARTS.slice(0, 2).map(chip).join('')}</div>
        <div class="rchips-sub">Teeth</div>
        <div class="rchips">${RUTIN_PARTS.slice(2).map(chip).join('')}</div>
      </div>`;
    }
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
  document.querySelectorAll('#tab-harian .rchip').forEach((b) => {
    b.onclick = () => {
      const cur = { ...(getVal(hDay, b.dataset.id) || {}) };
      delete cur._old; // hari lama yang diubah: pakai centang yang baru
      if (cur[b.dataset.p]) delete cur[b.dataset.p]; else cur[b.dataset.p] = true;
      setVal(hDay, b.dataset.id, Object.keys(cur).length ? cur : null);
      renderHarian();
    };
  });
  renderKit();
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

// Kartu "Dental kit": sisa jatah tiap alat
function renderKit() {
  const has = S.kit && S.checklist.some((i) => i.type === 'rutin');
  $('hKitBox').style.display = has ? '' : 'none';
  if (!has) return;
  $('hKit').innerHTML = S.kit.map((kit) => {
    const left = kitLeft(kit);
    const pct = Math.max(0, Math.min(100, (left / kit.quota) * 100));
    return `<div class="kit${left <= 0 ? ' out' : ''}"><div class="n"><b>${esc(kit.name)}</b>
      <div class="bar"><div style="width:${pct}%"></div></div>
      <div class="left">${left <= 0 ? `Used up${left < 0 ? ` (${-left} over)` : ''} · time to replace` : `${left} of ${kit.quota} uses left`}</div></div>
      <button data-kit="${kit.id}">${kit.ranOut ? 'Ran out' : 'Replace'}</button></div>`;
  }).join('');
  $('hKit').querySelectorAll('[data-kit]').forEach((b) => {
    b.onclick = () => {
      const kit = kitOf(b.dataset.kit);
      const q = kit.ranOut ? `Your ${kit.name.toLowerCase()} ran out? A new one starts counting from now.`
        : `Replaced your ${kit.name.toLowerCase()} with a new one? It starts again at ${kit.quota} uses.`;
      if (!confirm(q)) return;
      kitReplace(kit, kit.ranOut);
      renderHarian();
    };
  });
}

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
