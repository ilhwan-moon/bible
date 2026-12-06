// 최근 찾은 것 (구절 이동·낱말 검색) — 이 기기에만 저장
const KEY = 'dailybible.recentFinds', MAX = 10;
export function recentFinds() {
  try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.q === 'string') : []; } catch { return []; }
}
/** f = { q, r? } — r 이 있으면 구절로 바로 이동 */
export function addFind(f) {
  const q = String(f.q || '').trim().slice(0, 60);
  if (!q) return;
  const list = [{ q, ...(f.r ? { r: { book: f.r.book, chapter: f.r.chapter || 1, ...(f.r.verse ? { verse: f.r.verse } : {}) } } : {}), t: Date.now() },
    ...recentFinds().filter(x => x.q !== q)].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(list));
}
export const clearFinds = () => localStorage.removeItem(KEY);

// 최근 기록 칸 감추기 (찾기 칸·성경 찾기 창 공통, 이 기기에 기억)
const HIDE = 'dailybible.histHide';
const hidden = () => { try { return JSON.parse(localStorage.getItem(HIDE)) || []; } catch { return []; } };
export const histHidden = key => hidden().includes(key);
export function toggleHist(key) {
  const h = hidden(), on = h.includes(key);
  try { localStorage.setItem(HIDE, JSON.stringify(on ? h.filter(k => k !== key) : [...h, key])); } catch {}
}
