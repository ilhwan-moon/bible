// 말씀을 읽다가 기존 노트 이어 쓰기: 고를 노트 목록 만들기 (화면과 상관없는 계산)
//  순서: 방금 쓰던 노트 → 이 장에 연결한 노트 → 최근에 고친 노트. 구절 메모(memo)·지운·보관한 노트는 뺍니다.

const plain = n => String(n.body || '').replace(/\s+/g, ' ').trim();

/** 노트 → 마지막으로 쓴 줄 (이어 쓸 자리를 떠올리기 쉽게) */
export function lastLine(n, max = 60) {
  const lines = String(n.body || '').split('\n').map(x => x.trim()).filter(x => x && !/^■/.test(x) && !/^-\s/.test(x));
  const s = lines.at(-1) || '';
  return s.length > max ? s.slice(0, max) + '…' : s;
}

/**
 * notes { id: note }, { lastId, book, chapter, q, limit } →
 * [{ n, why: 'last' | 'here' | 'recent' }]
 */
export function pickNotes(notes, { lastId = '', book = null, chapter = null, q = '', limit = 20 } = {}) {
  const live = Object.values(notes || {}).filter(n => n && n.id && !n.deleted && !n.archived && n.nb !== 'memo');
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  const hit = n => words.every(w => `${n.title || ''}\n${plain(n)}\n${(n.tags || []).map(x => '#' + x).join(' ')}`.toLowerCase().includes(w));
  const here = n => book !== null && (n.refs || []).some(r => r.book === book && r.chapter === chapter);
  const byNew = (a, b) => (b.updated || 0) - (a.updated || 0);
  const out = [], seen = new Set();
  const add = (n, why) => { if (!seen.has(n.id) && hit(n)) { seen.add(n.id); out.push({ n, why }); } };
  const last = lastId && live.find(n => n.id === lastId);
  if (last) add(last, 'last');
  for (const n of live.filter(here).sort(byNew)) add(n, 'here');
  for (const n of live.sort(byNew)) add(n, 'recent');
  return out.slice(0, words.length ? Math.max(limit, 30) : limit);
}

/** 읽기 화면 「이어 쓰기」 칩: 최근 며칠 안에 쓴 노트만 (없거나 오래됐으면 null) */
export function resumable(notes, last, now = Date.now(), days = 3) {
  if (!last?.id || !(now - (last.at || 0) < days * 864e5)) return null;
  const n = notes?.[last.id];
  return n && !n.deleted && !n.archived && n.nb !== 'memo' ? n : null;
}

const same = (a, b) => a.book === b.book && a.chapter === b.chapter && (a.verse || null) === (b.verse || null) && (a.to || null) === (b.to || null);
/** 노트에 이미 연결된 말씀은 빼고 새로 연결할 것만 */
export const newRefs = (have, add) => add.filter(r => !have.some(x => same(x, r)));
