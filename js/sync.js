import { mergeProgress } from './progress.js';
import { mergeMarks, mergeMyVerses, mergeWords } from './study.js';
import { mergeInk } from './ink-model.js';
import { newerChoice } from './verse-counts.js';

// 로그인할 때 이 기기의 기록과 계정의 기록을 합칩니다.
const union = (a, b, key) => [...new Map([...a, ...b].map(x => [key(x), x])).values()];

/** 교회는 직접 고른 쪽을 씁니다 (처음 값이 고른 것을 덮지 않게). 둘 다 골랐거나 둘 다 아니면 first */
const pickedChurch = (first, second) => { const s = !first.churchSet && second.churchSet ? second : first; return { church: s.church, churchSet: s.churchSet === true }; };

/** 같은 계정을 다른 기기에서 고친 뒤: 설정·읽던 곳은 이 기기 것, 기록은 둘을 합칩니다 */
export function mergeRemote(local, remote) {
  return { ...local, ...pickedChurch(local, remote), ...newerChoice(local, remote), ...mergeProgress({ plans: [], done: {}, log: {}, history: {}, ...remote }, { plans: [], done: {}, log: {}, history: {}, ...local }),
    hl: mergeMarks(remote.hl || {}, local.hl || {}),
    words: mergeWords(local.words || [], remote.words || []),
    myVerses: mergeMyVerses(local.myVerses || [], remote.myVerses || []),
    ...mergeInk(local, remote),
    memorized: local.memorized || {}, // 외운 주도 나중에 고친 쪽 그대로 (취소가 되살아나지 않게)
    // 책갈피는 지운 것이 되살아나지 않게 이 기기(나중에 고친 쪽) 것 그대로
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0) };
}

/** local: 이 기기 상태, remote: 계정에 저장된 상태(없으면 null) → 이 기기에서 쓸 상태 */
export function reconcile(local, remote, uid) {
  const same = local.owner === uid;
  const other = Boolean(local.owner) && !same; // 다른 계정이 쓰던 기록은 넘기지 않습니다
  if (!remote) return { ...local, ...(other ? { recent: [], marks: [], hl: {}, words: [], myVerses: [], inkBooks: [], inkPages: {}, memorized: {}, plans: [], planGone: {}, done: {}, log: {}, history: {}, verseCount: null, verseCountAt: 0 } : {}), owner: uid };
  if (same) { // 설정·읽던 곳은 나중에 고친 쪽, 기록은 둘을 합침
    const newer = remote.updatedAt > local.updatedAt;
    return { ...mergeRemote(newer ? remote : local, newer ? local : remote), owner: uid };
  }
  if (other) return { ...remote, owner: uid };
  // 이 기기에서 처음 로그인: 설정은 계정 것을 따르고, 책갈피·최근 본 곳은 합칩니다
  return { ...remote, ...pickedChurch(remote, local), ...newerChoice(remote, local), owner: uid, ...mergeProgress({ plans: [], done: {}, log: {}, history: {}, ...remote }, { plans: [], done: {}, log: {}, history: {}, ...local }),
    hl: mergeMarks(remote.hl || {}, local.hl || {}),
    words: mergeWords(remote.words || [], local.words || []),
    myVerses: mergeMyVerses(remote.myVerses || [], local.myVerses || []),
    memorized: { ...(local.memorized || {}), ...(remote.memorized || {}) },
    ...mergeInk(remote, local),
    marks: union(remote.marks || [], local.marks, m => `${m.book}.${m.chapter}.${m.verse || ''}`),
    recent: union(remote.recent || [], local.recent, r => `${r.book}.${r.chapter}`) };
}
