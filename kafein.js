// ===================== Focus — kafein.js =====================
// Pelacak kafein: perkiraan kadar di tubuh, focus window, rokok, dan rating fokus.
// Data hanya di HP (tidak ikut sinkron): S.caf = { drinks: [...], menu: [...], halfLife, bed }
//
// Model: tiap minuman diminum pelan selama SIP_MIN menit (dibagi rata),
// lalu tiap tegukan diserap & dibuang dengan rumus dua-fase (absorpsi ~30 menit, eliminasi = waktu paruh).
// Angka mg-nya perkiraan: merek-merek ini tidak mengumumkan kadar kafeinnya.

const CAF_MENU = [
  { id: 'sach2', name: 'Americano sachet ×2', mg: 120 },
  { id: 'sach1', name: 'Americano sachet ×1', mg: 60 },
  { id: 'jago', name: 'Kopi Jago Americano', mg: 75 },
  { id: 'kkam', name: 'Kopi Kenangan Americano', mg: 75 },
  { id: 'kkmantan', name: 'Kopi Kenangan Mantan', mg: 75 },
  { id: 'latte', name: 'Latte / kopi susu', mg: 75 },
];
const SIP_MIN = 90;          // lama minum (menit)
const SIP_STEPS = 9;         // dibagi jadi 9 tegukan
const T_ABS = 0.5;           // waktu paruh penyerapan (jam) ~30 menit
const HALF_SMOKER = 3;       // waktu paruh perokok (jam)
const HALF_NORMAL = 5;
const RATE_AFTER = 60;       // menit: rating fokus muncul setelah sekian menit
const SMOKE_WINDOW = 2 * 3600000; // rokok masih dianggap "bareng kopi" selama 2 jam

let cafSel = null;     // minuman yang dipilih di lembar
let cafTime = null;    // jam mulai minum (ms)
let cafSmoke = 0;
let cafEditId = null;  // sedang mengubah catatan lama

function ensureCaf() {
  if (!S) return { drinks: [], smoker: true }; // pengguna baru: belum ada data
  if (!S.caf) S.caf = { drinks: [], menu: null, smoker: true };
  if (!S.caf.drinks) S.caf.drinks = [];
  return S.caf;
}
const cafMenu = () => ensureCaf().menu || CAF_MENU;
const halfLife = () => (ensureCaf().smoker ? HALF_SMOKER : HALF_NORMAL);
// Jam target tidur: dari checklist "In bed by 11 pm"
const bedHour = () => 23;

// Kadar kafein (mg) pada waktu t (ms), dari semua minuman
function cafLevel(t) {
  const ke = Math.LN2 / halfLife(), ka = Math.LN2 / T_ABS;
  let total = 0;
  for (const d of ensureCaf().drinks) {
    const per = d.mg / SIP_STEPS;
    for (let i = 0; i < SIP_STEPS; i++) {
      const dt = (t - d.t - (i * SIP_MIN / SIP_STEPS) * 60000) / 3600000; // jam
      if (dt <= 0) continue;
      total += per * (ka / (ka - ke)) * (Math.exp(-ke * dt) - Math.exp(-ka * dt));
    }
  }
  return total;
}
const cafToday = () => ensureCaf().drinks.filter((d) => dayKey(d.t) === dayKey(new Date()));

// Focus window: sekitar puncak minuman terakhir, selama kadar >= 80% puncak itu
function focusWindow() {
  const list = cafToday();
  if (!list.length) return null;
  const last = list[list.length - 1];
  const from = last.t, to = last.t + 8 * 3600000;
  let peak = 0, pts = [];
  for (let t = from; t <= to; t += 300000) { const v = cafLevel(t); pts.push([t, v]); if (v > peak) peak = v; }
  const inside = pts.filter(([, v]) => v >= peak * 0.8);
  if (!inside.length || peak < 5) return null;
  return { from: inside[0][0], to: inside[inside.length - 1][0], peak };
}
// Jam terakhir minum 1 gelas (75 mg) supaya sisa saat tidur masih kecil (< 25 mg)
function lastCall() {
  const bed = new Date(); bed.setHours(bedHour(), 0, 0, 0);
  if (bed < new Date()) bed.setDate(bed.getDate() + 1);
  for (let t = bed.getTime(); t > bed.getTime() - 14 * 3600000; t -= 900000) {
    const extra = 75 * Math.exp(-(Math.LN2 / halfLife()) * ((bed - t) / 3600000 - 0.75));
    if (cafLevel(bed.getTime()) + extra <= 25) return t;
  }
  return null;
}
const jam = (t) => { const d = new Date(t); return `${pad(d.getHours())}.${pad(d.getMinutes())}`; };

// ---------- Kartu di tab Today ----------
function renderCaf() {
  if (!S || !$('cafCard')) return;
  ensureCaf();
  const now = Date.now();
  const list = cafToday();
  const lvl = cafLevel(now);
  const totalMg = list.reduce((s, d) => s + d.mg, 0);
  const smokes = list.reduce((s, d) => s + (d.smoke || 0), 0);
  const fw = focusWindow();
  const lc = lastCall();
  const bed = new Date(); bed.setHours(bedHour(), 0, 0, 0);
  if (bed < new Date()) bed.setDate(bed.getDate() + 1);

  let html = `<div class="row-b"><b>☕ Caffeine</b><span class="meta">${list.length
    ? `${list.length} drink${list.length > 1 ? 's' : ''} · ${Math.round(totalMg)} mg today${smokes ? ` · 🚬 ${smokes}` : ''}`
    : 'nothing yet today'}</span></div>`;

  if (list.length) {
    html += `<div class="caf-big">~${Math.round(lvl)} mg <small>in your body now</small></div>`;
    if (fw) {
      const inNow = now >= fw.from && now <= fw.to;
      html += `<div class="caf-fw${inNow ? ' on' : ''}">🟢 Focus window <b>${jam(fw.from)}–${jam(fw.to)}</b>
        <span>${inNow ? "You're in it now: good time for heavy work." : 'Best time for heavy work.'}</span></div>`;
    }
    html += cafChart(now, fw, bed.getTime());
    html += `<div class="caf-foot"><span>🌙 At ${bedHour()}:00: <b>~${Math.round(cafLevel(bed.getTime()))} mg</b></span>
      ${lc && lc > now ? `<span>Last call: <b>${jam(lc)}</b></span>` : lc ? '<span class="late">Past last call for today</span>' : ''}</div>`;

    // Rokok & rating untuk minuman terakhir
    const last = list[list.length - 1];
    if (now - last.t < SMOKE_WINDOW) {
      html += `<div class="caf-smoke"><span>🚬 With this coffee: <b>${last.smoke || 0}</b></span>
        <button class="btn-s" id="cafSmokePlus">🚬 +1</button></div>`;
    }
    const due = ensureCaf().drinks.filter((d) => !d.focus && now - d.t >= RATE_AFTER * 60000 && now - d.t < 6 * 3600000);
    if (due.length) {
      const d = due[due.length - 1];
      html += `<div class="caf-rate"><p>${Math.round((now - d.t) / 60000)} min after your ${esc(d.name)}: how focused are you?</p>
        <div class="seg">${[1, 2, 3, 4, 5].map((n) => `<button class="s-opt" data-foc="${d.id}" data-n="${n}">${n}</button>`).join('')}</div>
        <div class="caf-smoke"><span>Cigarettes so far: <b>${d.smoke || 0}</b></span>
          <span class="step"><button data-sm="${d.id}" data-v="-1">−</button><button data-sm="${d.id}" data-v="1">＋</button></span></div></div>`;
    }
    html += `<div class="caf-list">${list.map((d) =>
      `<button class="caf-it" data-edit="${d.id}"><span>${jam(d.t)} · ${esc(d.name)}</span>
        <span class="meta">${d.mg} mg${d.smoke ? ` · 🚬 ${d.smoke}` : ''}${d.focus ? ` · focus ${d.focus}` : ''} ›</span></button>`).join('')}</div>`;
  } else {
    html += '<p class="hint" style="margin:8px 0 0">Log what you drink to see when your focus peaks.</p>';
  }
  html += '<button class="btn primary" id="cafAdd" style="margin-top:12px">＋ Log a drink</button>';
  $('cafCard').innerHTML = html;

  $('cafAdd').onclick = () => openCafSheet(null);
  const sp = $('cafSmokePlus');
  if (sp) sp.onclick = () => {
    const last = cafToday().slice(-1)[0];
    last.smoke = (last.smoke || 0) + 1; save(); renderCaf(); toast('🚬 noted');
  };
  $('cafCard').querySelectorAll('[data-foc]').forEach((b) => b.onclick = () => {
    const d = ensureCaf().drinks.find((x) => x.id === b.dataset.foc);
    d.focus = +b.dataset.n; save(); renderCaf(); toast('Noted ✓');
  });
  $('cafCard').querySelectorAll('[data-sm]').forEach((b) => b.onclick = () => {
    const d = ensureCaf().drinks.find((x) => x.id === b.dataset.sm);
    d.smoke = Math.max(0, (d.smoke || 0) + +b.dataset.v); save(); renderCaf();
  });
  $('cafCard').querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openCafSheet(b.dataset.edit));
}

// Kurva 6 pagi - 2 dini hari
function cafChart(now, fw, bedT) {
  const d0 = new Date(); d0.setHours(6, 0, 0, 0);
  const T0 = d0.getTime(), T1 = T0 + 20 * 3600000, W = 340, H = 110;
  const pts = [];
  let max = 40;
  for (let t = T0; t <= T1; t += 600000) { const v = cafLevel(t); pts.push([t, v]); if (v > max) max = v; }
  const x = (t) => ((t - T0) / (T1 - T0)) * W;
  const y = (v) => H - 4 - (v / (max * 1.12)) * (H - 12);
  const path = pts.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const band = fw ? `<rect x="${x(fw.from).toFixed(1)}" y="0" width="${(x(fw.to) - x(fw.from)).toFixed(1)}" height="${H}" fill="#2aa52a" opacity=".14"/>` : '';
  const cups = cafToday().map((d) => `<text x="${x(d.t).toFixed(1)}" y="${H - 1}" font-size="11" text-anchor="middle">☕</text>`).join('');
  return `<svg class="caf-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${band}
    <path d="${path} L${W} ${H} L0 ${H}Z" fill="#e64553" opacity=".12"/>
    <path d="${path}" fill="none" stroke="#e64553" stroke-width="2.5"/>
    <line x1="${x(bedT).toFixed(1)}" x2="${x(bedT).toFixed(1)}" y1="0" y2="${H}" stroke="#8c8fa1" stroke-dasharray="2 4"/>
    <line x1="${x(now).toFixed(1)}" x2="${x(now).toFixed(1)}" y1="0" y2="${H}" stroke="#4c4f69" stroke-dasharray="3 3"/>
    <circle cx="${x(now).toFixed(1)}" cy="${y(cafLevel(now)).toFixed(1)}" r="4" fill="#4c4f69"/>${cups}</svg>
    <div class="caf-ax"><span>6am</span><span>12pm</span><span>6pm</span><span>12am</span></div>`;
}

// ---------- Lembar catat minuman ----------
function openCafSheet(editId) {
  ensureCaf();
  cafEditId = editId || null;
  const d = editId ? S.caf.drinks.find((x) => x.id === editId) : null;
  cafSel = d ? { id: d.menuId, name: d.name, mg: d.mg } : null;
  cafTime = d ? d.t : null;
  cafSmoke = d ? (d.smoke || 0) : 0;
  renderCafSheet();
  openOv('ovCaf');
}
function renderCafSheet() {
  const t = cafTime || Date.now();
  $('cafSheetTitle').textContent = cafEditId ? '☕ Edit this drink' : '☕ What are you drinking?';
  $('cafMenu').innerHTML = cafMenu().map((m) =>
    `<button class="dr${cafSel && cafSel.id === m.id ? ' on' : ''}" data-m="${m.id}">${esc(m.name)}<small>~${m.mg} mg</small></button>`).join('')
    + '<button class="dr wide" id="cafOther">＋ Other drink</button>';
  $('cafWhen').textContent = (cafTime ? '' : 'Now · ') + jam(t) + ' ›';
  $('cafSmokeN').textContent = cafSmoke;
  $('cafDel').style.display = cafEditId ? '' : 'none';
  $('cafSave').textContent = cafEditId ? 'Save' : 'Log it';

  $('cafMenu').querySelectorAll('[data-m]').forEach((b) => b.onclick = () => {
    cafSel = cafMenu().find((m) => m.id === b.dataset.m); renderCafSheet();
  });
  $('cafOther').onclick = () => {
    const name = prompt('Drink name:');
    if (!name || !name.trim()) return;
    const mg = parseInt(prompt('Roughly how much caffeine, in mg?', '75'), 10);
    if (!mg || mg < 1 || mg > 1000) return toast('Enter a number between 1 and 1000');
    cafSel = { id: 'x' + Date.now(), name: name.trim(), mg };
    S.caf.menu = [...cafMenu(), cafSel]; save();
    renderCafSheet();
  };
}
$('cafWhen').onclick = () => {
  const t = new Date(cafTime || Date.now());
  const v = prompt('What time did you start drinking? (HH:MM)', `${pad(t.getHours())}:${pad(t.getMinutes())}`);
  if (!v) return;
  const m = v.match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return toast('Use the HH:MM format, like 14:30');
  const d = new Date(); d.setHours(+m[1], +m[2], 0, 0);
  if (d > new Date()) d.setDate(d.getDate() - 1); // jam yang belum lewat = kemarin
  cafTime = d.getTime();
  renderCafSheet();
};
$('cafSmokeMinus').onclick = () => { cafSmoke = Math.max(0, cafSmoke - 1); renderCafSheet(); };
$('cafSmokePlusSheet').onclick = () => { cafSmoke = Math.min(60, cafSmoke + 1); renderCafSheet(); };
$('cafSave').onclick = () => {
  if (!cafSel) return toast('Pick a drink first');
  ensureCaf();
  if (cafEditId) {
    const d = S.caf.drinks.find((x) => x.id === cafEditId);
    Object.assign(d, { menuId: cafSel.id, name: cafSel.name, mg: cafSel.mg, t: cafTime || d.t, smoke: cafSmoke });
  } else {
    S.caf.drinks.push({ id: 'd' + Date.now(), menuId: cafSel.id, name: cafSel.name, mg: cafSel.mg, t: cafTime || Date.now(), smoke: cafSmoke });
  }
  save(); closeOv('ovCaf'); renderCaf();
  toast(cafEditId ? 'Updated ✓' : '☕ Logged');
};
$('cafDel').onclick = () => {
  if (!confirm('Delete this drink?')) return;
  S.caf.drinks = S.caf.drinks.filter((x) => x.id !== cafEditId);
  save(); closeOv('ovCaf'); renderCaf(); toast('Deleted');
};
$('cafClose').onclick = () => closeOv('ovCaf');
$('ovCaf').addEventListener('click', (e) => { if (e.target.id === 'ovCaf') closeOv('ovCaf'); });

// Setelan perokok (tab You)
function renderCafSettings() {
  if (!S || !$('cafSmoker')) return;
  $('cafSmoker').checked = !!ensureCaf().smoker;
}
$('cafSmoker').onchange = () => { if (!S) return; ensureCaf().smoker = $('cafSmoker').checked; save(); renderCaf(); };

renderCaf();
renderCafSettings();
setInterval(() => { if ($('tab-home').classList.contains('active')) renderCaf(); }, 60000);
