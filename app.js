const KEY = 'okusuri-v1';
const VERSION = '1.1';
const $ = id => document.getElementById(id);
let state = load();
let view = new Date(); view.setDate(1);
let picked = null;

function valid(s) {
  return !!s && ['alt', 'one', 'two'].includes(s.pattern) && /^\d{4}-\d\d-\d\d$/.test(s.start) &&
    !!s.log && Object.entries(s.log).every(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && (v === 1 || v === 2)) &&
    (s.meds === undefined || (Array.isArray(s.meds) && s.meds.every(m => m && typeof m.name === 'string' && Array.isArray(m.times)))) &&
    (s.lastBackup === undefined || /^\d{4}-\d\d-\d\d$/.test(s.lastBackup)) &&
    (s.medLog === undefined || Object.values(s.medLog || 0).every(Array.isArray));
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return valid(s) ? s : null; } catch { return null; }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert('記録を保存できませんでした。プライベートブラウズを解除してください。'); }
}
const today = () => ymd(new Date());
const label = s => { const [y, m, d] = s.split('-').map(Number); return `${m}月${d}日（${'日月火水木金土'[new Date(y, m - 1, d).getDay()]}）`; };
const pills = n => '<span class="pill"></span>'.repeat(n);

function render() {
  $('setup').hidden = !!state;
  $('main').hidden = !state;
  if (!state) return;
  const t = today(), y = addDays(t, -1), dose = doseFor(state, t), done = !!state.log[t];
  $('fixArea').hidden = state.pattern !== 'alt';
  $('date').textContent = label(t);
  $('count').textContent = dose;
  $('pills').innerHTML = pills(dose);
  $('hero').classList.toggle('done', done);
  $('take').textContent = done ? '服用済み ✓' : `${dose}錠 飲んだ`;
  $('take').disabled = done;
  $('undo').hidden = !done;
  const missed = !done && y >= state.start && !state.log[y];
  $('missed').hidden = !missed;
  $('next').textContent = done ? `明日は ${doseFor(state, addDays(t, 1))}錠 です` : '2日分をまとめて飲まないでください';
  $('remind').hidden = t < addDays(state.lastBackup || state.start, 30);
  renderMeds();
  renderCalendar();
}

// 利用者が入力した名前は textContent で入れる（HTMLとして解釈させない）
function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function renderMeds() {
  const t = today(), groups = medsFor(state, t), done = (state.medLog || {})[t] || [];
  $('others').hidden = !groups.length;
  $('mainName').hidden = !(state.meds || []).length;
  $('todayMeds').replaceChildren(...groups.flatMap(({ slot, meds }) => [
    el('p', { className: 'slot', textContent: slot }),
    ...meds.map(m => {
      const key = `${m.id}|${slot}`;
      const box = el('input', { type: 'checkbox', checked: done.includes(key), onchange: () => {
        const rest = ((state.medLog || {})[t] || []).filter(k => k !== key);
        state.medLog = { ...state.medLog, [t]: box.checked ? [...rest, key] : rest };
        save();
      } });
      return el('label', { className: 'opt med' }, box, el('span', { textContent: m.name }));
    })
  ]));
  $('medList').replaceChildren(...(state.meds || []).map(m => {
    const end = !m.until ? '' : m.until < t ? '・終了' : `・${label(m.until)}まで`;
    const del = el('button', { type: 'button', textContent: '削除', onclick: () => {
      if (!confirm(`「${m.name}」を削除しますか？`)) return;
      state.meds = state.meds.filter(x => x.id !== m.id); save(); render();
    } });
    return el('li', {}, el('span', { textContent: `${m.name}（${m.times.join('・')}${end}）` }), del);
  }));
}
$('medForm').onsubmit = e => {
  e.preventDefault();
  const name = $('medName').value.trim(), until = $('medUntil').value;
  const times = new FormData(e.target).getAll('slot');
  const error = !name ? '名前を入力してください' : !times.length ? '飲むタイミングを選んでください'
    : until && until < today() ? '最後に飲む日は今日以降にしてください' : '';
  if (error) { $('medMsg').textContent = error; return; }
  state.meds = [...(state.meds || []), { id: Date.now().toString(36), name, times, from: today(), until }];
  save(); e.target.reset(); render();
  $('medMsg').textContent = `「${name}」を追加しました`;
};

function renderCalendar() {
  const y = view.getFullYear(), m = view.getMonth(), t = today();
  $('month').textContent = `${y}年${m + 1}月`;
  const cells = [...'日月火水木金土'].map(w => `<span class="wd">${w}</span>`);
  for (let i = 0; i < new Date(y, m, 1).getDay(); i++) cells.push('<span></span>');
  const last = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= last; d++) {
    const k = ymd(new Date(y, m, d)), n = state.log[k];
    const miss = !n && k >= state.start && k < t;
    const cls = ['day', n ? 'taken' : '', miss ? 'miss' : '', k === t ? 'today' : ''].join(' ');
    const aria = `${m + 1}月${d}日 ${n ? n + '錠 服用' : miss ? '記録なし' : ''}`;
    cells.push(`<button type="button" class="${cls}" data-d="${k}" aria-label="${aria}" ${k > t ? 'disabled' : ''}><b>${d}</b><small>${n ? n + '錠' : miss ? '−' : ''}</small></button>`);
  }
  $('grid').innerHTML = cells.join('');
}

$('setupForm').onsubmit = e => {
  e.preventDefault();
  const f = new FormData(e.target), pattern = f.get('pattern');
  const dose = pattern === 'one' ? 1 : pattern === 'two' ? 2 : Number(f.get('dose'));
  state = { pattern, start: today(), anchor: { date: today(), dose }, log: {} };
  save(); render();
};
$('setupForm').onchange = e => {
  if (e.target.name !== 'pattern') return;
  $('doseSet').hidden = $('doseSet').disabled = e.target.value !== 'alt';
};
$('take').onclick = () => { const t = today(); state.log[t] = doseFor(state, t); save(); render(); };
$('undo').onclick = () => { delete state.log[today()]; save(); render(); };
$('prev').onclick = () => { view.setMonth(view.getMonth() - 1); renderCalendar(); };
$('fwd').onclick = () => { view.setMonth(view.getMonth() + 1); renderCalendar(); };

// 過去の日の記録を直す
$('grid').onclick = e => {
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  picked = b.dataset.d;
  $('editTitle').textContent = `${label(picked)} の記録`;
  $('edit').showModal();
};
$('edit').onclose = () => {
  const v = $('edit').returnValue;
  if (!picked || !v || v === 'cancel') return;
  if (v === 'none') delete state.log[picked];
  else { state.log[picked] = Number(v); if (picked < state.start) state.start = picked; }
  save(); render();
};

document.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => {
  const t = today(), n = Number(b.dataset.fix);
  state.anchor = { date: t, dose: n };
  if (state.log[t]) state.log[t] = n;
  save(); render();
  $('fixMsg').textContent = `今日を${n}錠にしました`;
});

// ファイルを共有画面（またはダウンロード）に渡す
async function shareFile(name, type, text) {
  const file = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (err) { if (err.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return true;
}

async function backup() {
  const t = today();
  const saved = await shareFile(`okusuri-backup-${t}.json`, 'application/json', JSON.stringify({ ...state, lastBackup: t }));
  if (saved) { state.lastBackup = t; save(); render(); }
}
$('export').onclick = $('remindSave').onclick = backup;

// 飲み方の変更。記録は残し、今日から新しい飲み方にする
$('changeForm').onchange = e => {
  if (e.target.name === 'newPattern') $('newDoseSet').hidden = $('newDoseSet').disabled = e.target.value !== 'alt';
};
$('changeForm').onsubmit = e => {
  e.preventDefault();
  const f = new FormData(e.target), pattern = f.get('newPattern');
  const dose = pattern === 'one' ? 1 : pattern === 'two' ? 2 : Number(f.get('newDose'));
  if (!confirm('飲み方を変更します。医師の指示どおりですか？')) return;
  state.pattern = pattern;
  state.anchor = { date: today(), dose };
  save(); e.target.reset(); $('newDoseSet').hidden = $('newDoseSet').disabled = true; render();
  $('changeMsg').textContent = state.log[today()] ? '変更しました。今日は記録済みのため、明日から反映されます' : '変更しました';
};
$('import').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const s = JSON.parse(await file.text());
    if (!valid(s)) throw new Error();
    if (confirm('今の記録をバックアップの内容に置き換えます。よろしいですか？')) { state = s; save(); render(); }
  } catch { alert('このアプリのバックアップファイルではありません。'); }
  e.target.value = '';
};

$('version').textContent = VERSION;
render();
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(render, 60000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
