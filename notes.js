// ============ Focus · What's on your mind (catatan cepat per tempat) ============
const PLACES = [
  { id: 'inbox', label: 'Inbox', icon: '' },
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'cafe', label: 'Café', icon: '☕' },
  { id: 'office', label: 'Office', icon: '🏢' },
];
let mindTab = 'inbox';
let mindShowDone = false;

function ensureNotes() {
  if (!S.notes) S.notes = [];
  return S.notes;
}
const openNotes = () => ensureNotes().filter((n) => !n.done);

function renderFab() {
  if (!S) return;
  const n = openNotes().length;
  $('fabCount').textContent = n;
  $('fabCount').style.display = n ? '' : 'none';
}

function renderMind() {
  const notes = ensureNotes();
  const open = notes.filter((n) => !n.done);
  $('mindTabs').innerHTML = PLACES.map((p) => {
    const c = open.filter((n) => n.place === p.id).length;
    return `<button class="${p.id === mindTab ? 'on' : ''}" data-p="${p.id}">${p.icon ? p.icon + ' ' : ''}${p.label}<i>${c}</i></button>`;
  }).join('');
  $('mindTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { mindTab = b.dataset.p; renderMind(); }));

  const list = open.filter((n) => n.place === mindTab).sort((a, b) => b.t - a.t);
  const empty = mindTab === 'inbox' ? 'Nothing here. Type whatever comes to mind.' : 'Nothing for this place yet.';
  $('mindList').innerHTML = list.length ? list.map(itemHtml).join('') : `<p class="hint center" style="margin:18px 0">${empty}</p>`;

  const done = notes.filter((n) => n.done).sort((a, b) => b.doneAt - a.doneAt);
  $('mindDoneBox').style.display = done.length ? '' : 'none';
  $('mindDoneHead').innerHTML = `Done · ${done.length} <span>${mindShowDone ? 'Hide' : 'Show'}</span>`;
  $('mindDone').innerHTML = mindShowDone ? done.map(itemHtml).join('') + '<button class="btn ghost" id="mindClear">Clear done</button>' : '';
  if (mindShowDone) $('mindClear').onclick = () => {
    if (!confirm('Delete all done notes?')) return;
    S.notes = notes.filter((n) => !n.done); save(); renderMind(); renderFab();
  };

  document.querySelectorAll('#ovMind .it').forEach((el) => {
    const note = notes.find((n) => n.id === el.dataset.id);
    el.querySelector('.c').onclick = () => {
      note.done = !note.done; note.doneAt = Date.now(); save();
      if (note.done) toast('Done ✓');
      renderMind(); renderFab();
    };
    el.querySelectorAll('.mv button').forEach((b) => (b.onclick = () => {
      // Tap tempat yang sama lagi -> kembali ke Inbox
      note.place = note.place === b.dataset.p ? 'inbox' : b.dataset.p;
      save(); renderMind();
    }));
    el.querySelector('.del').onclick = () => {
      if (!confirm('Delete this note?')) return;
      S.notes = notes.filter((n) => n !== note); save(); renderMind(); renderFab();
    };
  });
}

function itemHtml(n) {
  const moves = n.done ? '' : `<div class="mv">${PLACES.slice(1).map((p) =>
    `<button data-p="${p.id}" class="${n.place === p.id ? 'on' : ''}">${p.icon}</button>`).join('')}</div>`;
  return `<div class="it${n.done ? ' done' : ''}" data-id="${n.id}">
    <button class="c" aria-label="Done"></button>
    <div class="tx">${esc(n.text)}${moves}</div>
    <button class="del" aria-label="Delete">×</button>
  </div>`;
}

function addNote() {
  const text = $('mindInput').value.trim();
  if (!text) return;
  ensureNotes().push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, place: mindTab, t: Date.now(), done: false });
  save();
  $('mindInput').value = '';
  renderMind(); renderFab();
}

$('fab').onclick = () => {
  mindTab = 'inbox';
  renderMind();
  openOv('ovMind');
  setTimeout(() => $('mindInput').focus(), 50);
};
$('mindInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNote(); } });
$('mindAdd').onclick = addNote;
$('mindDoneHead').onclick = () => { mindShowDone = !mindShowDone; renderMind(); };
$('mindClose').onclick = () => closeOv('ovMind');
$('ovMind').addEventListener('click', (e) => { if (e.target.id === 'ovMind') closeOv('ovMind'); });
renderFab();
