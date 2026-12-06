import { mergeProgress } from './progress.js';
import { mergeMarks, mergeMyVerses, mergeWords } from './study.js';
import { mergeInk } from './ink-model.js';

// 로그인할 때 이 기기의 기록과 계정의 기록을 합칩니다.
const union = (a, b, key) => [...new Map([...a, ...b].map(x => [key(x), x])).values()];

/** local: 이 기기 상태, remote: 계정에 저장된 상태(없으면 null) → 이 기기에서 쓸 상태 */
export function reconcile(local, remote, uid) {
  const same = local.owner === uid;
  const other = Boolean(local.owner) && !same; // 다른 계정이 쓰던 기록은 넘기지 않습니다
  if (!remote) return { ...local, ...(other ? { recent: [], marks: [], hl: {}, words: [], myVerses: [], inkBooks: [], inkPages: {}, plans: [], done: {}, log: {}, history: {} } : {}), owner: uid };
  if (same) return { ...(remote.updatedAt > local.updatedAt ? remote : local), owner: uid };
  if (other) return { ...remote, owner: uid };
  // 이 기기에서 처음 로그인: 설정은 계정 것을 따르고, 책갈피·최근 본 곳은 합칩니다
  return { ...remote, owner: uid, ...mergeProgress({ plans: [], done: {}, log: {}, history: {}, ...remote }, { plans: [], done: {}, log: {}, history: {}, ...local }),
    hl: mergeMarks(remote.hl || {}, local.hl || {}),
    words: mergeWords(remote.words || [], local.words || []),
    myVerses: mergeMyVerses(remote.myVerses || [], local.myVerses || []),
    ...mergeInk(remote, local),
    marks: union(remote.marks || [], local.marks, m => `${m.book}.${m.chapter}.${m.verse || ''}`),
    recent: union(remote.recent || [], local.recent, r => `${r.book}.${r.chapter}`) };
}
