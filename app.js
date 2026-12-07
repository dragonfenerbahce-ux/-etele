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
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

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
  save();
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
let toastT;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 1800);
}
function buzz() { if (navigator.vibrate) navigator.vibrate(12); }

/* ---------------- render: Bugün ---------------- */
function renderBugun() {
  const k = cur, isToday = k === todayKey();
  const sc = dayScore(k);
  const done = state.items.filter(i => isDone(i, getV(k, i.id))).length;
  const empties = emptyChecks(k);
  const C = 2 * Math.PI * 42;

  let html = `
  <div class="head">
    <div class="grow">
      <h1>${isToday ? 'Bugün' : k === addDays(todayKey(), -1) ? 'Dün' : shortDate(k)}</h1>
      <div class="sub">${longDate(k)}</div>
    </div>
    <div class="daynav">
      <button class="iconbtn" data-act="day" data-n="-1" aria-label="Önceki gün">‹</button>
      ${isToday ? '' : '<button class="todaybtn" data-act="today">Bugün</button>'}
      <button class="iconbtn" data-act="day" data-n="1" aria-label="Sonraki gün" ${isToday ? 'disabled style="opacity:.3"' : ''}>›</button>
    </div>
  </div>`;

  // Dün boş kalan varsa hatırlat
  const y = addDays(todayKey(), -1);
  const yEmpty = emptyChecks(y).length;
  if (isToday && yEmpty && state.created <= y) {
    html += `<button class="stat" data-act="goto" data-k="${y}" style="display:block;width:100%;text-align:left;border:2px solid var(--warn)">
      <div class="row"><span style="font-size:22px">⚠️</span><span class="nm">Dün ${yEmpty} şey boş kaldı</span><span class="big" style="color:var(--warn)">Doldur ›</span></div></button>`;
  }

  html += `
  <div class="hero">
    <div class="ring">
      <svg width="100%" height="100%" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="10"/>
        <circle cx="50" cy="50" r="42" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - sc)}"/>
      </svg>
      <div class="pct">${Math.round(sc * 100)}%</div>
    </div>
    <div>
      <h2>${done} / ${state.items.length} tamam</h2>
      <p>🔥 ${fillStreak()} gündür çetele tutuyorsun</p>
      ${empties.length ? `<button class="allbtn" data-act="allok">✓ Boşların hepsini işaretle (${empties.length})</button>` : ''}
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
}

function checkCard(i, k) {
  const v = getV(k, i.id);
  const cls = v === 1 ? 'ok' : v === -1 ? 'no' : '';
  const st = v === 1 ? 'Kıldım / yaptım' : v === -1 ? 'Kaçırdım' : 'Dokun';
  return `<div class="item ${cls}" data-act="tap" data-id="${i.id}" role="button">
    <div class="ic">${esc(i.icon || '•')}</div>
    <div class="body"><div class="nm">${esc(i.name)}</div><div class="st">${st}</div></div>
    <button class="xbtn" data-act="miss" data-id="${i.id}" aria-label="Kaçırdım">✗</button>
    <div class="mark">${v === 1 ? '✓' : v === -1 ? '✗' : ''}</div>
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

  <div class="section-title">Yedek</div>
  <p class="note">Veriler bu cihazda saklanır. iPad ile iPhone arasında taşımak ya da yedek almak için dışa aktar / içe aktar kullan.</p>
  <div class="btnrow">
    <button class="btn ghost" data-act="export">⬇︎ Dışa aktar</button>
    <button class="btn ghost" data-act="import">⬆︎ İçe aktar</button>
    <button class="btn ghost" data-act="csv">▦ Excel (CSV)</button>
  </div>
  <input type="file" id="importfile" accept="application/json,.json" hidden>

  <div class="section-title">Kurulum</div>
  <p class="note">iPhone / iPad: Safari'de bu sayfayı aç → Paylaş → <b>Ana Ekrana Ekle</b>. Uygulama gibi açılır, internetsiz de çalışır.</p>

  <div class="btnrow" style="margin-top:28px"><button class="btn danger" data-act="reset">Tüm kayıtları sil</button></div>`;
  $app.innerHTML = html;
}

/* ---------------- modals ---------------- */
const $modal = document.getElementById('modal');
function closeModal() { $modal.classList.add('hidden'); $modal.innerHTML = ''; }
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
      if (confirm(`"${i.name}" silinsin mi? (Eski kayıtları saklanır ama görünmez.)`)) {
        state.items = state.items.filter(x => x.id !== id); save(); closeModal(); render();
      }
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

/* ---------------- export / import ---------------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportJSON() { download(`cetele-${todayKey()}.json`, JSON.stringify(state, null, 1), 'application/json'); }
function exportCSV() {
  const keys = Object.keys(state.entries).sort();
  const rows = [['Tarih', ...state.items.map(i => i.name)]];
  keys.forEach(k => rows.push([shortDate(k) + '/' + k.slice(0, 4), ...state.items.map(i => {
    const v = getV(k, i.id);
    return i.type === 'number' ? (v || '') : v === 1 ? '✓' : v === -1 ? '✗' : '';
  })]));
  download(`cetele-${todayKey()}.csv`, '﻿' + rows.map(r => r.join(';')).join('\n'), 'text/csv');
}
function importJSON(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const s = JSON.parse(r.result);
      if (!Array.isArray(s.items) || typeof s.entries !== 'object') throw new Error();
      if (!confirm('İçe aktarılan veriler mevcut verilerin yerine geçecek. Devam?')) return;
      state = s; save(); render(); toast('İçe aktarıldı ✓');
    } catch (e) { alert('Dosya okunamadı. Çetele yedeği (.json) seçtiğinden emin ol.'); }
  };
  r.readAsText(file);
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
      setV(cur, id, v === 1 ? undefined : 1); buzz(); break;
    }
    case 'miss': e.stopPropagation(); setV(cur, id, -1); buzz(); break;
    case 'num': {
      const v = (getV(cur, id) || 0) + n;
      setV(cur, id, Math.max(0, v)); buzz(); break;
    }
    case 'numedit': numModal(cur, id); return;
    case 'allok': {
      const em = emptyChecks(cur);
      em.forEach(i => setV(cur, i.id, 1));
      toast(`${em.length} madde ✓ — kaçırdıklarını ✗ yap`); break;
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
    case 'export': exportJSON(); return;
    case 'csv': exportCSV(); return;
    case 'import': {
      const fi = document.getElementById('importfile');
      fi.onchange = () => fi.files[0] && importJSON(fi.files[0]);
      fi.click(); return;
    }
    case 'reset':
      if (confirm('Bütün işaretler silinecek. Emin misin?') && confirm('Gerçekten? Bu geri alınamaz.')) {
        state.entries = {}; state.created = todayKey(); save(); toast('Silindi');
      }
      break;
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

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

render();
