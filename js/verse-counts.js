// 구절마다 형광펜을 칠한 사람 수. 화면과 무관한 순수 함수와 하루 캐시만 둡니다.
//  세는 곳: scripts/verse-counts.mjs (GitHub Actions, 하루 한 번) → verseStats/all = { at, c: JSON 글자 } (로그인한 사람만 읽음, firestore.rules)
//  세는 사람: 안내를 본 뒤 끄지 않은 사람만 (state.verseCount === true). null = 아직 안내 전, false = 끔 → 보이지도 세지도 않음
export const MIN_PEOPLE = 3; // 이보다 적으면 누구인지 짐작할 수 있어 숫자를 아예 내보내지 않습니다

const KEY = /^(\d{1,2})\.(\d{1,3})\.(\d{1,3})$/;
const painted = m => Boolean(m && typeof m === 'object' && (m.c || (Array.isArray(m.p) && m.p.length))); // 아이콘만 붙인 것은 세지 않음

/** 계정 상태들 → { '책.장': { 절: 사람 수 } }. 한 사람은 한 구절에 한 번만 셉니다 */
export function tally(states, min = MIN_PEOPLE) {
  const n = new Map(), out = {};
  for (const s of states) {
    if (s?.verseCount !== true || !s.hl || typeof s.hl !== 'object') continue;
    for (const [k, m] of Object.entries(s.hl)) if (KEY.test(k) && painted(m)) n.set(k, (n.get(k) || 0) + 1);
  }
  for (const [k, people] of n) {
    if (people < min) continue;
    const [, book, chapter, verse] = KEY.exec(k);
    (out[`${book}.${chapter}`] ||= {})[verse] = people;
  }
  return out;
}

/** 받은 문서를 안전한 모양으로. 깨졌으면 빈 값 */
export function readCounts(doc) {
  try { const c = JSON.parse(doc.c); return c && typeof c === 'object' && !Array.isArray(c) ? c : {}; } catch { return {}; }
}
export const countOf = (counts, book, chapter, verse) => { const n = counts?.[`${book}.${chapter}`]?.[verse]; return Number.isInteger(n) && n >= MIN_PEOPLE ? n : 0; };

/** 켜고 끈 것은 나중에 고른 쪽. 다른 기기의 옛 값이 「끄기」를 되돌리지 않게 합니다 */
export function newerChoice(a, b) {
  const s = (b?.verseCountAt || 0) > (a?.verseCountAt || 0) ? b : a;
  return { verseCount: s?.verseCount ?? null, verseCountAt: s?.verseCountAt || 0 };
}

/** 안내를 봐서 저절로 켜진 것. 가장 이른 때로 적어, 다른 기기에서 직접 끈 것을 이기지 못하게 합니다 */
export const AUTO_ON = { verseCount: true, verseCountAt: 1 };
/** 직접 켜거나 끈 것. 기기 시계가 어긋나도 지난 선택보다 늘 나중이 되게 합니다 */
export const chooseCount = (s, verseCount, now = Date.now()) => ({ verseCount, verseCountAt: Math.max(now, (s.verseCountAt || 0) + 1) });

const CACHE = 'dailybible.verseCounts', FRESH = 12 * 36e5;
/** 하루 한두 번만 받습니다 (무료 한도). 못 받으면 지난번 것, 그것도 없으면 빈 값 */
export async function loadCounts(fetchDoc, now = Date.now(), store = localStorage) {
  let old = null;
  try { old = JSON.parse(store.getItem(CACHE)); } catch {}
  if (old?.c && now - old.at < FRESH && now >= old.at) return readCounts(old);
  try {
    const c = (await fetchDoc())?.c || '{}';
    try { store.setItem(CACHE, JSON.stringify({ at: now, c })); } catch {}
    return readCounts({ c });
  } catch { return old ? readCounts(old) : {}; }
}
