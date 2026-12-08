// 錠数と日付の計算（画面に依存しない部分）
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };

// date に飲む錠数。飲み忘れた日は順番が進まないので、同じ錠数が翌日に引き継がれる
function doseFor(state, date) {
  if (state.log[date]) return state.log[date];
  if (state.pattern === 'one') return 1;
  if (state.pattern === 'two') return 2;
  const last = Object.keys(state.log).filter(k => k < date).sort().pop();
  const fix = state.anchor; // 利用者が指定した「この日は○錠」
  if (fix && fix.date <= date && (!last || fix.date > last)) return fix.dose;
  if (last) return 3 - state.log[last];
  return fix ? fix.dose : 1;
}
// ほかのおくすり。until（最後に飲む日）を過ぎたものは出さない
const SLOTS = ['朝', '昼', '夜', '寝る前'];
function medsFor(state, date) {
  return SLOTS.map(slot => ({ slot, meds: (state.meds || []).filter(m =>
    m.times.includes(slot) && m.from <= date && (!m.until || date <= m.until)) })).filter(g => g.meds.length);
}
if (typeof module !== 'undefined') module.exports = { ymd, addDays, doseFor, medsFor };
