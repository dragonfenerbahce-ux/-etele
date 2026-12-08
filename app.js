/* Çetele — tek dokunuşla günlük takip */
'use strict';

const STORE_KEY = 'cetele.v1';
const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const GUN_KISA = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const DEFAULT_ITEMS = [
  { id: 'teheccud', name: 'Teheccüd', icon: '⭐', type: 'check', group: 'Namaz' },
  { id: 'sabah',    name: 'Sabah',    icon: '🌅', type: 'check', group: 'Namaz' },
  { id: 'kusluk',   name: 'Kuşluk',   icon: '☀️', type: 'check', group: 'Namaz' },
  { id: 'ogle',     name: 'Öğle',     icon: '🌞', type: 'check', group: 'Namaz' },
  { id: 'ikindi',   name: 'İkindi',   icon: '🌤️', type: 'check', group: 'Namaz' },
  { id: 'aksam',    name: 'Akşam',    icon: '🌇', type: 'check', group: 'Namaz' },
  { id: 'evvabin',  name: 'Evvabin',  icon: '🌙', type: 'check', group: 'Namaz' },
  { id: 'yatsi',    name: 'Yatsı',    icon: '🌌', type: 'check', group: 'Namaz' },
  { id: 'kuran',    name: 'Kuran',    icon: '📖', type: 'number', group: 'Okuma', unit: 'sayfa', step: 1 },
  { id: 'kitap',    name: 'Kitap',    icon: '📚', type: 'number', group: 'Okuma', unit: 'sayfa', step: 5 },
  { id: 'spor',     name: 'Spor',     icon: '🏃', type: 'check', group: 'Diğer' },
  { id: 'dis',      name: 'Diş',      icon: '🪥', type: 'check', group: 'Diğer' },
];

/* ---------------- state ---------------- */
let state = load();
let tab = 'bugun';
let cur = todayKey();
let statRange = 7;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.items) && s.entries) return s;
  } catch (e) { /* bozuk veri: sıfırdan başla */ }
  return { items: DEFAULT_ITEMS.map(i => ({ ...i })), entries: {}, created: todayKey() };
}
function persistLocal() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* depolama yok */ }
}
/* what: 'config' | 'YYYY-MM' (ay) | 'all' — hangi parça değişti.
   Her parçanın değişme zamanı tutulur; bulutla birleştirirken yeni olan kazanır. */
function save(what = 'config') {
  const now = Date.now();
  if (!state.mts) state.mts = {};
  const touch = w => { if (w === 'config') state.cts = now; else state.mts[w] = now; dirty.add(w); };
  if (what === 'all') {
    touch('config');
    Object.keys(state.entries).forEach(k => touch(k.slice(0, 7)));
    knownMonths.forEach(touch);
  } else touch(what);
  persistLocal();
  scheduleSync();
}

/* ---------------- bulut eşitleme (Claude artifact db) ----------------
   data/users/<id>/config      → { items, created, t }
   data/users/<id>/m-YYYY-MM   → { days: { 'YYYY-MM-DD': { maddeId: değer } }, t }
   Aynı hesapla açılan her cihaz (iPad, iPhone) aynı veriyi görür. */
let db = null, uid = null, cloudOff = false;
const dirty = new Set();
const knownMonths = new Set();
let syncTimer = null, syncing = false;

function scheduleSync() {
  if (!db || !uid || cloudOff) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(flush, 600);
}
function monthBody(m) {
  const days = {};
  Object.keys(state.entries).forEach(k => { if (k.slice(0, 7) === m) days[k] = state.entries[k]; });
  return { days, t: (state.mts && state.mts[m]) || Date.now() };
}
async function flush() {
  if (syncing || !dirty.size || !db) return;
  syncing = true;
  setCloud('Kaydediliyor…');
  const col = db.collection('data/users/' + uid);
  let ok = true;
  try {
    while (dirty.size && !cloudOff) {
      const what = dirty.values().next().value;
      dirty.delete(what);
      const body = what === 'config'
        ? { items: state.items, created: state.created, t: state.cts || Date.now() }
        : monthBody(what);
      try { await col.doc(what === 'config' ? 'config' : 'm-' + what).set(body); }
      catch (e) {
        dirty.add(what);
        if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 1500 + Math.random() * 1000)); }
        else { ok = false; cloudOff = true; }
      }
    }
    setCloud(ok ? 'Bulutta ✓' : 'Bu cihazda kaydediliyor');
  } finally { syncing = false; }
  if (dirty.size && !cloudOff) scheduleSync();
}
let cloudText = '';
function setCloud(t) {
  cloudText = t;
  document.querySelectorAll('.cloud').forEach(el => { el.textContent = t; });
}

/* Buluttan gelen her parçayı yalnızca bizimkinden yeniyse al; bizimki yeniyse buluta gönder. */
function mergeRemote(snap) {
  let changed = false;
  const remoteMonths = new Set();
  if (!state.mts) state.mts = {};
  snap.docs.forEach(d => {
    const b = d.data() || {};
    const t = Number(b.t) || 1; // eski sürüm belgelerinde t yok
    if (d.id === 'config') {
      if (dirty.has('config')) return;
      if (Array.isArray(b.items) && t > (state.cts || 0)) {
        state.items = b.items; state.created = b.created || state.created; state.cts = t; changed = true;
      } else if (t < (state.cts || 0)) dirty.add('config');
    } else if (d.id.startsWith('m-')) {
      const m = d.id.slice(2);
      knownMonths.add(m); remoteMonths.add(m);
      if (dirty.has(m)) return;
      const mine = state.mts[m] || 0;
      if (t > mine) {
        Object.keys(state.entries).forEach(k => { if (k.slice(0, 7) === m) delete state.entries[k]; });
        Object.assign(state.entries, JSON.parse(JSON.stringify(b.days || {})));
        state.mts[m] = t; changed = true;
      } else if (t < mine) dirty.add(m);
    }
  });
  if (!snap.metadata.fromCache) {
    // bulutta hiç olmayan yerel aylar ve ayarlar: yükle
    Object.keys(state.entries).forEach(k => { const m = k.slice(0, 7); if (!remoteMonths.has(m)) dirty.add(m); });
    if (!snap.docs.some(d => d.id === 'config')) dirty.add('config');
  }
  if (changed) persistLocal();
  if (dirty.size) scheduleSync();
  return changed;
}

async function initCloud() {
  if (!window.claude || !window.claude.use) return;
  try {
    db = await window.claude.use('db');
    const user = db ? await window.claude.use('user') : null;
    uid = user ? await user.id() : null;
  } catch (e) { db = null; }
  if (!db || !uid) { db = null; return; }
  setCloud('Bağlanıyor…');
  const timer = setTimeout(() => setCloud('Bu cihazda kaydediliyor'), 10000);
  try {
    db.collection('data/users/' + uid).onSnapshot(snap => {
      if (!snap.metadata.fromCache) clearTimeout(timer);
      const changed = mergeRemote(snap);
      if (!syncing && !dirty.size) setCloud(snap.metadata.fromCache ? 'Bağlanıyor…' : 'Bulutta ✓');
      if (changed && $modal.classList.contains('hidden')) render();
    }, () => { clearTimeout(timer); setCloud('Bu cihazda kaydediliyor'); });
  } catch (e) { clearTimeout(timer); db = null; setCloud(''); }
}

/* ---------------- dates ---------------- */
function keyOf(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function dateOf(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function todayKey() { return keyOf(new Date()); }
function addDays(k, n) { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); }
function longDate(k) { const d = dateOf(k); return `${GUNLER[d.getDay()]}, ${d.getDate()} ${AYLAR[d.getMonth()]}`; }
function shortDate(k) { const d = dateOf(k); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }

/* ---------------- values ---------------- */
function getV(k, id) { return state.entries[k] ? state.entries[k][id] : undefined; }
function setV(k, id, v) {
  if (!state.entries[k]) state.entries[k] = {};
  if (v === undefined || v === null || v === 0) delete state.entries[k][id];
  else state.entries[k][id] = v;
  if (!Object.keys(state.entries[k]).length) delete state.entries[k];
  save(k.slice(0, 7));
}
function isDone(item, v) {
  if (item.type === 'number') return (v || 0) > 0 && (!item.goal || v >= item.goal);
  return v === 1;
}
function dayScore(k) {
  const items = state.items;
  if (!items.length) return 0;
  return items.filter(i => isDone(i, getV(k, i.id))).length / items.length;
}
function emptyChecks(k) {
  return state.items.filter(i => i.type === 'check' && getV(k, i.id) === undefined);
}
/* Arka arkaya kaç gün çetele doldurulmuş (bugün boşsa dünden sayar) */
function fillStreak() {
  let k = todayKey(), n = 0;
  if (!state.entries[k]) k = addDays(k, -1);
  while (state.entries[k]) { n++; k = addDays(k, -1); }
  return n;
}
function itemStreak(item) {
  let k = todayKey(), n = 0;
  if (!isDone(item, getV(k, item.id))) k = addDays(k, -1);
  while (isDone(item, getV(k, item.id))) { n++; k = addDays(k, -1); }
  return n;
}
function bestStreak(item) {
  const keys = Object.keys(state.entries).sort();
  if (!keys.length) return 0;
  let best = 0, run = 0, k = keys[0];
  const end = todayKey();
  while (k <= end) {
    if (isDone(item, getV(k, item.id))) { run++; best = Math.max(best, run); } else run = 0;
    k = addDays(k, 1);
  }
  return best;
}

/* ---------------- helpers ---------------- */
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function groups() {
  const g = [];
  state.items.forEach(i => { if (!g.includes(i.group)) g.push(i.group); });
  return g;
}
let toastT, undoFn = null;
function toast(msg, onUndo) {
  const t = document.getElementById('toast');
  undoFn = onUndo || null;
  t.innerHTML = `<span>${esc(msg)}</span>${onUndo ? '<button data-undo>Geri al</button>' : ''}`;
  t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => { t.classList.add('hidden'); undoFn = null; }, onUndo ? 3500 : 1800);
}
document.getElementById('toast').addEventListener('click', e => {
  if (!e.target.closest('[data-undo]') || !undoFn) return;
  const f = undoFn; undoFn = null; f();
  document.getElementById('toast').classList.add('hidden');
  render();
});
/* Bir günün kaydını geri alınabilir şekilde değiştir */
function withUndo(k, label, change) {
  const prev = state.entries[k] ? { ...state.entries[k] } : null;
  change();
  toast(label, () => {
    if (prev) state.entries[k] = prev; else delete state.entries[k];
    save(k.slice(0, 7));
  });
}
function buzz() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* yok */ } }
let popId = null;

const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cross: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
};

/* ---------------- render: Bugün ---------------- */
function weekStrip(k) {
  const t = todayKey();
  let end = addDays(k, 3);
  if (end > t) end = t;
  let html = '<div class="week">';
  for (let n = 6; n >= 0; n--) {
    const d = addDays(end, -n), dt = dateOf(d);
    const sc = dayScore(d), has = !!state.entries[d];
    const miss = !has && d < t && d >= state.created;
    html += `<button class="wd ${d === k ? 'on' : ''} ${miss ? 'miss' : ''}" data-act="goto" data-k="${d}">
      <span class="wn">${GUN_KISA[dt.getDay()]}</span>
      <span class="wr" style="--p:${Math.round(sc * 100)}"><b>${dt.getDate()}</b></span></button>`;
  }
  return html + '</div>';
}

function renderBugun() {
  const k = cur, isToday = k === todayKey();
  const sc = dayScore(k);
  const done = state.items.filter(i => isDone(i, getV(k, i.id))).length;
  const empties = emptyChecks(k);
  const C = 2 * Math.PI * 42;
  const title = isToday ? 'Bugün' : k === addDays(todayKey(), -1) ? 'Dün' : longDate(k).split(',')[0];

  let html = `
  <div class="head">
    <div class="grow">
      <h1>${title}</h1>
      <div class="sub">${longDate(k)}${db ? ` · <span class="cloud">${esc(cloudText)}</span>` : ''}</div>
    </div>
    <div class="daynav">
      <button class="iconbtn" data-act="day" data-n="-1" aria-label="Önceki gün">‹</button>
      ${isToday ? '' : '<button class="todaybtn" data-act="today">Bugün</button>'}
      <button class="iconbtn" data-act="day" data-n="1" aria-label="Sonraki gün" ${isToday ? 'disabled' : ''}>›</button>
    </div>
  </div>
  ${weekStrip(k)}`;

  const y = addDays(todayKey(), -1);
  const yEmpty = emptyChecks(y).length;
  if (isToday && yEmpty && state.created <= y) {
    html += `<button class="warnbar" data-act="goto" data-k="${y}"><span>Dün <b>${yEmpty}</b> şey boş kaldı</span><b>Doldur ›</b></button>`;
  }

  const msg = sc >= 1 ? 'Maşallah, hepsi tamam!' : done === 0 ? 'Henüz bir şey işaretlenmedi' : `${state.items.length - done} şey kaldı`;
  html += `
  <div class="hero">
    <div class="ring">
      <svg width="100%" height="100%" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="10"/>
        <circle cx="50" cy="50" r="42" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - sc)}" style="transition:stroke-dashoffset .4s"/>
      </svg>
      <div class="pct">${done}<small>/${state.items.length}</small></div>
    </div>
    <div class="herotext">
      <h2>${msg}</h2>
      <p>🔥 ${fillStreak()} gündür çetele tutuyorsun</p>
      ${empties.length ? `<button class="allbtn" data-act="allok">${ICON.check} Boşları ✓ yap (${empties.length})</button>` : ''}
    </div>
  </div>`;

  groups().forEach(g => {
    const items = state.items.filter(i => i.group === g);
    const gd = items.filter(i => isDone(i, getV(k, i.id))).length;
    html += `<div class="section-title">${esc(g)} <small>${gd}/${items.length}</small></div><div class="grid">`;
    items.forEach(i => { html += i.type === 'number' ? numCard(i, k) : checkCard(i, k); });
    html += `</div>`;
  });

  if (!state.items.length) html += `<p class="note">Hiç madde yok. Ayarlar'dan ekleyebilirsin.</p>`;
  $app.innerHTML = html;
  popId = null;
}

function checkCard(i, k) {
  const v = getV(k, i.id);
  const cls = v === 1 ? 'ok' : v === -1 ? 'no' : '';
  const st = v === 1 ? 'Yaptım' : v === -1 ? 'Kaçırdım' : 'Dokun → ✓';
  return `<div class="item ${cls} ${popId === i.id ? 'pop' : ''}">
    <button class="tapzone" data-act="tap" data-id="${i.id}" aria-label="${esc(i.name)}: ${st}"></button>
    <div class="ic">${esc(i.icon || '•')}</div>
    <div class="body"><div class="nm">${esc(i.name)}</div><div class="st">${st}</div></div>
    ${v === undefined ? `<button class="xbtn" data-act="miss" data-id="${i.id}" aria-label="${esc(i.name)} kaçırdım">${ICON.cross}</button>` : ''}
    <div class="mark">${v === 1 ? ICON.check : v === -1 ? ICON.cross : ''}</div>
  </div>`;
}

function numCard(i, k) {
  const v = getV(k, i.id) || 0;
  const ok = isDone(i, v);
  const step = i.step || 1;
  return `<div class="item num ${ok ? 'ok' : ''}">
    <div class="top">
      <div class="ic">${esc(i.icon || '#')}</div>
      <div class="body"><div class="nm">${esc(i.name)}</div>
        <div class="st">${i.goal ? `Hedef ${i.goal} ${esc(i.unit || '')}` : esc(i.unit || '')} · sayıya dokunup yazabilirsin</div></div>
      <button class="val" data-act="numedit" data-id="${i.id}">${v}</button>
    </div>
    ${i.goal ? `<div class="bar"><i style="width:${Math.min(100, v / i.goal * 100)}%"></i></div>` : ''}
    <div class="ctrl">
      <button class="minus" data-act="num" data-id="${i.id}" data-n="${-step}">−</button>
      <button class="plus" data-act="num" data-id="${i.id}" data-n="${step}">+ ${step} EKLE</button>
    </div>
  </div>`;
}

/* ---------------- render: Tablo ---------------- */
function renderTablo() {
  const t = todayKey();
  const items = state.items;
  let html = `<div class="head"><div class="grow"><h1>Tablo</h1><div class="sub">Hücreye dokun: boş → ✓ → ✗ → boş</div></div></div>
  <div class="tablewrap"><table class="cet"><thead><tr><th>Tarih</th>${items.map(i => `<th>${esc(i.icon || '')}<br>${esc(i.name)}</th>`).join('')}</tr></thead><tbody>`;
  for (let n = 0; n < 60; n++) {
    const k = addDays(t, -n);
    const d = dateOf(k);
    html += `<tr class="${k === t ? 'today' : ''}"><td>${shortDate(k)}<span class="dw">${GUN_KISA[d.getDay()]}</span></td>`;
    items.forEach(i => {
      const v = getV(k, i.id);
      if (i.type === 'number') html += `<td class="c n" data-act="cellnum" data-k="${k}" data-id="${i.id}">${v || ''}</td>`;
      else html += `<td class="c ${v === 1 ? 'ok' : v === -1 ? 'no' : ''}" data-act="cell" data-k="${k}" data-id="${i.id}">${v === 1 ? '✓' : v === -1 ? '✗' : ''}</td>`;
    });
    html += `</tr>`;
  }
  html += `</tbody></table></div>`;
  $app.innerHTML = html;
}

/* ---------------- render: İstatistik ---------------- */
function renderIstatistik() {
  const t = todayKey();
  const first = Object.keys(state.entries).sort()[0] || t;
  let days = statRange;
  if (statRange === 0) days = Math.round((dateOf(t) - dateOf(first)) / 864e5) + 1;
  const keys = [];
  for (let n = days - 1; n >= 0; n--) { const k = addDays(t, -n); if (k >= first) keys.push(k); }

  let html = `<div class="head"><div class="grow"><h1>İstatistik</h1><div class="sub">🔥 ${fillStreak()} gün seri · ${Object.keys(state.entries).length} gün kayıt</div></div>
    <div class="seg">${[[7, '7 gün'], [30, '30 gün'], [0, 'Tümü']].map(([r, l]) => `<button class="${statRange === r ? 'on' : ''}" data-act="range" data-n="${r}">${l}</button>`).join('')}</div></div>`;

  const avg = keys.reduce((s, k) => s + dayScore(k), 0) / keys.length;
  html += `<div class="stat"><div class="row"><span class="nm">Genel ortalama</span><span class="big">${Math.round(avg * 100)}%</span></div>
    <div class="bar"><i style="width:${avg * 100}%"></i></div></div>`;

  const dotKeys = keys.slice(-30);
  state.items.forEach(i => {
    if (i.type === 'number') {
      const total = keys.reduce((s, k) => s + (getV(k, i.id) || 0), 0);
      const active = keys.filter(k => getV(k, i.id) > 0).length;
      html += `<div class="stat"><div class="row"><span>${esc(i.icon)}</span><span class="nm">${esc(i.name)}</span><span class="big">${total} ${esc(i.unit || '')}</span></div>
        <div class="meta"><span>Günlük ort. ${(total / keys.length).toFixed(1)}</span><span>${active}/${keys.length} gün okundu</span></div>
        <div class="dots">${dotKeys.map(k => `<i class="${getV(k, i.id) > 0 ? 'ok' : ''}" title="${shortDate(k)}"></i>`).join('')}</div></div>`;
    } else {
      const ok = keys.filter(k => getV(k, i.id) === 1).length;
      const no = keys.filter(k => getV(k, i.id) === -1).length;
      const pct = Math.round(ok / keys.length * 100);
      html += `<div class="stat"><div class="row"><span>${esc(i.icon)}</span><span class="nm">${esc(i.name)}</span><span class="big" style="color:${pct >= 80 ? 'var(--ok)' : pct >= 50 ? 'var(--warn)' : 'var(--no)'}">${pct}%</span></div>
        <div class="meta"><span>✓ ${ok}</span><span>✗ ${no}</span><span>🔥 Seri ${itemStreak(i)}</span><span>🏆 En iyi ${bestStreak(i)}</span></div>
        <div class="dots">${dotKeys.map(k => { const v = getV(k, i.id); return `<i class="${v === 1 ? 'ok' : v === -1 ? 'no' : ''}" title="${shortDate(k)}"></i>`; }).join('')}</div></div>`;
    }
  });
  $app.innerHTML = html;
}

/* ---------------- render: Ayarlar ---------------- */
function renderAyarlar() {
  let html = `<div class="head"><div class="grow"><h1>Ayarlar</h1><div class="sub">Sütunları ekle, sil, sırala</div></div></div>`;
  state.items.forEach((i, idx) => {
    html += `<div class="set"><span class="ic">${esc(i.icon)}</span>
      <span class="nm">${esc(i.name)}<small>${esc(i.group)} · ${i.type === 'number' ? 'sayı' + (i.unit ? ' (' + esc(i.unit) + ')' : '') : '✓ / ✗'}</small></span>
      <button class="sm" data-act="up" data-n="${idx}" ${idx === 0 ? 'disabled style="opacity:.3"' : ''}>↑</button>
      <button class="sm" data-act="down" data-n="${idx}" ${idx === state.items.length - 1 ? 'disabled style="opacity:.3"' : ''}>↓</button>
      <button class="sm" data-act="edit" data-id="${i.id}">✎</button></div>`;
  });
  html += `<div class="btnrow"><button class="btn" data-act="add">+ Yeni madde</button></div>

  <div class="section-title">Kayıt <small class="cloud">${esc(cloudText || 'Bu cihazda')}</small></div>
  <p class="note">${db ? 'Veriler Claude hesabına kaydediliyor: iPad ve iPhone\'da aynı hesapla açınca aynı çeteleyi görürsün.' : 'Veriler bu cihazda saklanıyor.'}</p>
  <div class="btnrow"><button class="btn ghost" data-act="backup">Yedek al / geri yükle</button></div>

  <div class="btnrow" style="margin-top:28px"><button class="btn danger" data-act="reset">Tüm kayıtları sil</button></div>`;
  $app.innerHTML = html;
}

/* ---------------- modals ---------------- */
const $modal = document.getElementById('modal');
function closeModal() { $modal.classList.add('hidden'); $modal.innerHTML = ''; }
/* confirm() yerine sayfa içi onay penceresi */
function ask(msg, okLabel = 'Evet', danger = false) {
  return new Promise(res => {
    $modal.innerHTML = `<div class="sheet"><h3>${esc(msg)}</h3><div class="btnrow"><span style="flex:1"></span>
      <button class="btn ghost" data-m="no">Vazgeç</button><button class="btn ${danger ? 'danger' : ''}" data-m="yes">${esc(okLabel)}</button></div></div>`;
    $modal.classList.remove('hidden');
    $modal.querySelector('.sheet').onclick = e => {
      const m = e.target.dataset.m;
      if (m) { closeModal(); res(m === 'yes'); }
    };
  });
}
$modal.addEventListener('click', e => { if (e.target === $modal) closeModal(); });

function numModal(k, id) {
  const i = state.items.find(x => x.id === id);
  const v = getV(k, id) || 0;
  $modal.innerHTML = `<div class="sheet"><h3>${esc(i.icon)} ${esc(i.name)} · ${shortDate(k)}</h3>
    <input id="numin" class="bignum" type="number" inputmode="numeric" min="0" value="${v || ''}" placeholder="0">
    <div class="quick">${[1, 5, 10, 20].map(n => `<button data-q="${n}">+${n}</button>`).join('')}</div>
    <div class="btnrow"><button class="btn ghost" data-m="clear">Sıfırla</button><span style="flex:1"></span>
    <button class="btn ghost" data-m="cancel">Vazgeç</button><button class="btn" data-m="save">Kaydet</button></div></div>`;
  $modal.classList.remove('hidden');
  const inp = $modal.querySelector('#numin');
  setTimeout(() => inp.focus(), 50);
  $modal.querySelector('.sheet').onclick = e => {
    const q = e.target.dataset.q, m = e.target.dataset.m;
    if (q) inp.value = (parseInt(inp.value) || 0) + Number(q);
    if (m === 'clear') inp.value = '';
    if (m === 'cancel') closeModal();
    if (m === 'save') { setV(k, id, Math.max(0, parseInt(inp.value) || 0)); closeModal(); render(); }
  };
  inp.onkeydown = e => { if (e.key === 'Enter') $modal.querySelector('[data-m=save]').click(); };
}

function itemModal(id) {
  const i = id ? state.items.find(x => x.id === id) : { name: '', icon: '✅', type: 'check', group: groups()[0] || 'Diğer', step: 1 };
  $modal.innerHTML = `<div class="sheet"><h3>${id ? 'Düzenle' : 'Yeni madde'}</h3>
    <label>Ad</label><input id="f-name" value="${esc(i.name)}" placeholder="ör. Su içme">
    <label>Simge (emoji)</label><input id="f-icon" value="${esc(i.icon)}">
    <label>Tür</label><select id="f-type"><option value="check" ${i.type === 'check' ? 'selected' : ''}>✓ / ✗ (yaptım / yapmadım)</option>
      <option value="number" ${i.type === 'number' ? 'selected' : ''}>Sayı (sayfa, dakika...)</option></select>
    <label>Grup</label><input id="f-group" value="${esc(i.group)}" list="grouplist">
    <datalist id="grouplist">${groups().map(g => `<option value="${esc(g)}">`).join('')}</datalist>
    <div id="numfields" style="${i.type === 'number' ? '' : 'display:none'}">
      <label>Birim</label><input id="f-unit" value="${esc(i.unit || '')}" placeholder="sayfa">
      <label>+ butonu kaç eklesin</label><input id="f-step" type="number" inputmode="numeric" value="${i.step || 1}">
      <label>Günlük hedef (boş = yok)</label><input id="f-goal" type="number" inputmode="numeric" value="${i.goal || ''}">
    </div>
    <div class="btnrow">${id ? '<button class="btn danger" data-m="del">Sil</button>' : ''}<span style="flex:1"></span>
      <button class="btn ghost" data-m="cancel">Vazgeç</button><button class="btn" data-m="save">Kaydet</button></div></div>`;
  $modal.classList.remove('hidden');
  const f = s => $modal.querySelector(s);
  f('#f-type').onchange = e => { f('#numfields').style.display = e.target.value === 'number' ? '' : 'none'; };
  f('.sheet').onclick = e => {
    const m = e.target.dataset.m;
    if (m === 'cancel') closeModal();
    if (m === 'del') {
      ask(`"${i.name}" silinsin mi? Eski işaretleri saklanır ama görünmez.`, 'Sil', true).then(ok => {
        if (ok) { state.items = state.items.filter(x => x.id !== id); save(); }
        render();
      });
    }
    if (m === 'save') {
      const name = f('#f-name').value.trim();
      if (!name) { f('#f-name').focus(); return; }
      const data = {
        name, icon: f('#f-icon').value.trim() || '•', type: f('#f-type').value,
        group: f('#f-group').value.trim() || 'Diğer',
      };
      if (data.type === 'number') {
        data.unit = f('#f-unit').value.trim();
        data.step = Math.max(1, parseInt(f('#f-step').value) || 1);
        const g = parseInt(f('#f-goal').value); if (g > 0) data.goal = g;
      }
      if (id) { const idx = state.items.findIndex(x => x.id === id); state.items[idx] = { id, ...data }; }
      else state.items.push({ id: 'i' + Date.now().toString(36), ...data });
      save(); closeModal(); render();
    }
  };
}

/* ---------------- yedek ---------------- */
function backupModal() {
  $modal.innerHTML = `<div class="sheet"><h3>Yedek</h3>
    <p class="note">Kopyala ile tüm verin panoya alınır; Notlar'a yapıştırıp saklayabilirsin. Geri yüklemek için yedeği aşağıya yapıştır ya da dosya seç.</p>
    <textarea id="bk" rows="6" placeholder="Yedeği buraya yapıştır"></textarea>
    <div class="btnrow"><button class="btn ghost" data-m="copy">Kopyala</button><button class="btn ghost" data-m="file">Dosya seç</button>
      <span style="flex:1"></span><button class="btn ghost" data-m="cancel">Kapat</button><button class="btn" data-m="load">Geri yükle</button></div>
    <input type="file" id="bkfile" accept="application/json,.json,.txt" hidden></div>`;
  $modal.classList.remove('hidden');
  const ta = $modal.querySelector('#bk'), fi = $modal.querySelector('#bkfile');
  fi.onchange = () => { const f = fi.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { ta.value = r.result; }; r.readAsText(f); };
  $modal.querySelector('.sheet').onclick = async e => {
    const m = e.target.dataset.m;
    if (m === 'cancel') closeModal();
    if (m === 'file') fi.click();
    if (m === 'copy') {
      try { await navigator.clipboard.writeText(JSON.stringify(state)); toast('Kopyalandı ✓'); }
      catch (er) { ta.value = JSON.stringify(state); ta.select(); toast('Metni seçip kopyala'); }
    }
    if (m === 'load') {
      let s2;
      try { s2 = JSON.parse(ta.value); if (!Array.isArray(s2.items) || typeof s2.entries !== 'object') throw 0; }
      catch (er) { toast('Yedek okunamadı'); return; }
      if (await ask('Yedek, şimdiki verilerin yerine geçsin mi?', 'Geri yükle', true)) {
        state = { items: s2.items, entries: s2.entries, created: s2.created || todayKey() };
        save('all'); toast('Geri yüklendi ✓');
      }
      render();
    }
  };
}

/* ---------------- events ---------------- */
$app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const { act, id } = el.dataset;
  const n = Number(el.dataset.n);
  switch (act) {
    case 'tap': {
      const v = getV(cur, id);
      setV(cur, id, v === 1 ? undefined : 1); popId = id; buzz(); break;
    }
    case 'miss': setV(cur, id, -1); popId = id; buzz(); break;
    case 'num': {
      const v = (getV(cur, id) || 0) + n;
      setV(cur, id, Math.max(0, v)); buzz(); break;
    }
    case 'numedit': numModal(cur, id); return;
    case 'allok': {
      const em = emptyChecks(cur);
      withUndo(cur, `${em.length} madde ✓ oldu`, () => em.forEach(i => setV(cur, i.id, 1)));
      break;
    }
    case 'day': cur = addDays(cur, n); if (cur > todayKey()) cur = todayKey(); break;
    case 'today': cur = todayKey(); break;
    case 'goto': cur = el.dataset.k; break;
    case 'cell': {
      const k = el.dataset.k, v = getV(k, id);
      setV(k, id, v === undefined ? 1 : v === 1 ? -1 : undefined); buzz(); break;
    }
    case 'cellnum': numModal(el.dataset.k, id); return;
    case 'range': statRange = n; break;
    case 'up': case 'down': {
      const j = act === 'up' ? n - 1 : n + 1;
      [state.items[n], state.items[j]] = [state.items[j], state.items[n]]; save(); break;
    }
    case 'edit': itemModal(id); return;
    case 'add': itemModal(null); return;
    case 'backup': backupModal(); return;
    case 'reset':
      ask('Bütün işaretler silinecek. Bu geri alınamaz. Emin misin?', 'Hepsini sil', true).then(ok => {
        if (ok) { const old = Object.keys(state.entries); state.entries = {}; state.created = todayKey();
          old.forEach(k => knownMonths.add(k.slice(0, 7))); save('all'); toast('Silindi'); }
        render();
      });
      return;
  }
  render();
});

document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => {
  tab = b.dataset.tab;
  if (tab === 'bugun') cur = todayKey();
  render(); window.scrollTo(0, 0);
}));

function render() {
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  ({ bugun: renderBugun, tablo: renderTablo, istatistik: renderIstatistik, ayarlar: renderAyarlar })[tab]();
}

/* Gün değişince (uygulama arka planda kaldıysa) bugüne dön */
let lastDay = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayKey() !== lastDay) {
    if (cur === lastDay) cur = todayKey();
    lastDay = todayKey(); render();
  }
});

let inFrame = true;
try { inFrame = window.top !== window; } catch (e) { /* çerçeve içinde */ }
if ('serviceWorker' in navigator && !inFrame && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

render();
initCloud().then(render);
