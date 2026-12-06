// 체험 모드 (?demo=1): 이 탭에서만 쓰는 따로 된 저장소로 바꿔, 실제 기록·계정과 섞이지 않게 합니다.
// 다른 모듈보다 먼저 불러와야 합니다 (app.js 첫 import).
const q = new URLSearchParams(location.search);
const FLAG = 'dailybible.demoTab', STORE = 'dailybible.demoStore';
if (q.get('demo') === '0') { sessionStorage.removeItem(FLAG); sessionStorage.removeItem(STORE); }
else if (q.has('demo')) {
  if (q.get('demo') === 'reset') sessionStorage.removeItem(STORE);
  sessionStorage.setItem(FLAG, '1');
}
export const DEMO = sessionStorage.getItem(FLAG) === '1';
if (DEMO) {
  let data = {};
  try { data = JSON.parse(sessionStorage.getItem(STORE)) || {}; } catch {}
  const keep = () => { try { sessionStorage.setItem(STORE, JSON.stringify(data)); } catch {} };
  const shim = {
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); keep(); },
    removeItem: k => { delete data[k]; keep(); },
    clear: () => { data = {}; keep(); },
    key: i => Object.keys(data)[i] ?? null,
    get length() { return Object.keys(data).length; },
  };
  Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
}
export const DEMO_SEED = '2'; // 예시 데이터를 바꾸면 올립니다 (열려 있던 체험 탭도 새 예시로)
export const demoSeeded = () => localStorage.getItem('dailybible.demoSeeded') === DEMO_SEED;
export function leaveDemo() {
  sessionStorage.removeItem(FLAG); sessionStorage.removeItem(STORE);
  location.href = location.pathname;
}
