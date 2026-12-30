// 읽은 기록과 읽기표 체크로 진행률·통계·차트 값을 계산합니다. 화면과 무관한 순수 함수만 둡니다.
//  state.plans = [{ id, year, start }]                 한 해에 2개까지
//  state.done  = { 'year:id': { 날짜: { 순번: 체크한 날 } } }
//  state.log   = { 날짜: ['책.장', …] }                  끝까지 읽은 장
//  state.history = { 연도: { opens: { '책.장': 횟수 }, terms: { 검색어: 횟수 } } }  「내 말씀 기록」
import { BOOKS } from './books.js';
import { MAIN_PLAN, addDays, daysBetween, isPlanId as known, itemsOn, planEnd, weekday } from './plans.js';

export const MAX_PLANS = 2;
export const planKey = p => `${p.year}:${p.id}`;
const ref = r => `${r.book}.${r.chapter}`;

/** 그 읽기표의 날짜 d: 읽을 곳과 체크 여부 */
export function day(state, plan, d) {
  const marks = state.done[planKey(plan)]?.[d] || {};
  return itemsOn(plan, d).map((item, i) => ({ ...item, i, done: Boolean(marks[i]) }));
}

export function setDone(state, plan, d, i, on, when) {
  const key = planKey(plan);
  const all = (state.done[key] ||= {});
  const marks = (all[d] ||= {});
  if (on) marks[i] = when; else delete marks[i];
  if (!Object.keys(marks).length) delete all[d];
  if (!Object.keys(all).length) delete state.done[key];
}

/** 시작일부터 그날까지, 하루씩 */
function* dates(from, to) { for (let d = from; d <= to; d = addDays(d, 1)) yield d; }

/** 진행: 전체·오늘까지·읽은 곳 수, 빠진 날, 누적선 */
export function summary(state, plan, now) {
  const end = planEnd(plan);
  let total = 0, due = 0, done = 0;
  const missed = [], planned = [], checkedOn = {};
  for (const d of dates(plan.start, end)) {
    const items = day(state, plan, d);
    total += items.length;
    planned.push([d, total]);
    for (const it of items) if (it.done) { done++; const w = state.done[planKey(plan)][d][it.i]; checkedOn[w] = (checkedOn[w] || 0) + 1; }
    if (d <= now) due += items.length;
    if (d < now && items.some(it => !it.done)) missed.push(d);
  }
  let sum = 0;
  const actual = [];
  for (const d of dates(plan.start, now < end ? now : end)) { sum += checkedOn[d] || 0; actual.push([d, sum]); }
  // 시작일 전에 미리 체크한 것도 넣습니다
  const early = Object.entries(checkedOn).filter(([d]) => d < plan.start).reduce((s, [, n]) => s + n, 0);
  for (const a of actual) a[1] += early;
  const behind = Math.max(0, due - done);
  return { start: plan.start, end, total, due, done, behind, missed, planned, actual };
}

/** 하루 분량에 더해 일주일 동안 나눠 읽을 양 */
export const catchUp = behind => (behind ? Math.ceil(behind / 7) : 0);

/**
 * 장을 끝까지 읽었을 때: 기록에 넣고, 읽기표에서 그 장을 체크합니다.
 * 오늘 읽을 곳에 있으면 그것을, 없으면 가장 오래 밀린 같은 장을 체크합니다. → 바뀌었으면 true
 */
export function markRead(state, r, now) {
  const key = ref(r);
  let changed = false;
  const log = (state.log[now] ||= []);
  if (!log.includes(key)) { log.push(key); changed = true; }
  for (const plan of state.plans) {
    if (now < plan.start || plan.start.slice(0, 4) > now.slice(0, 4)) continue;
    const last = planEnd(plan) < now ? planEnd(plan) : now;
    const order = [now, ...[...dates(plan.start, last)].filter(d => d !== now)];
    for (const d of order) {
      const hit = day(state, plan, d).find(it => !it.done && it.book === r.book && it.chapter === r.chapter);
      if (hit) { setDone(state, plan, d, hit.i, true, now); changed = true; break; }
    }
  }
  return changed;
}

/** 읽음 취소: 그날 기록에서 빼고, 그날 그 장 때문에 체크된 읽기표 칸도 풉니다. → 바뀌었으면 true */
export function unmarkRead(state, r, now) {
  const key = ref(r);
  let changed = false;
  const log = state.log[now];
  if (log?.includes(key)) { log.splice(log.indexOf(key), 1); if (!log.length) delete state.log[now]; changed = true; }
  for (const plan of state.plans) {
    for (const [d, marks] of Object.entries(state.done[planKey(plan)] || {})) {
      for (const it of day(state, plan, d)) {
        if (it.done && marks[it.i] === now && it.book === r.book && it.chapter === r.chapter) { setDone(state, plan, d, it.i, false); changed = true; }
      }
    }
  }
  return changed;
}

export const readOn = (state, r, d) => (state.log[d] || []).includes(ref(r));

/** 하루라도 읽거나 체크한 날 */
function activeDays(state) {
  const days = new Set(Object.keys(state.log).filter(d => state.log[d].length));
  for (const all of Object.values(state.done)) for (const marks of Object.values(all)) for (const w of Object.values(marks)) days.add(w);
  return days;
}

/** 통계: 그해 읽은 장, 연속 읽은 날(지금·그해 최고), 이번 주(일요일부터)·이번 달 */
export function stats(state, year, now) {
  const days = activeDays(state);
  const inYear = d => d.startsWith(year + '-');
  const count = test => Object.entries(state.log).reduce((s, [d, list]) => s + (test(d) ? list.length : 0), 0);
  let streak = 0;
  for (let d = days.has(now) ? now : addDays(now, -1); days.has(d); d = addDays(d, -1)) streak++;
  let best = 0, run = 0, prev = null;
  for (const d of [...days].filter(inYear).sort()) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const weekStart = addDays(now, -weekday(now));
  return {
    chapters: count(inYear), streak, best,
    week: count(d => d >= weekStart && d <= now),
    month: count(d => d.slice(0, 7) === now.slice(0, 7)),
  };
}

/** 달력 히트맵: 그해 날짜마다 읽은 장 수 */
export function heat(state, year) {
  const out = {};
  for (const [d, list] of Object.entries(state.log)) if (d.startsWith(year + '-') && list.length) out[d] = list.length;
  return out;
}

/** 66권 지도: 권마다 그해 읽은 서로 다른 장의 비율 (0~1) */
export function bookMap(state, year) {
  const seen = BOOKS.map(() => new Set());
  for (const [d, list] of Object.entries(state.log)) if (d.startsWith(year + '-')) for (const k of list) { const [b, c] = k.split('.').map(Number); seen[b]?.add(c); }
  return seen.map((s, i) => s.size / BOOKS[i][3]);
}

/** 그해에 이어지는 읽기표 (지난해에 시작해 올해까지 가는 것 포함) */
export const plansIn = (state, year) => state.plans.filter(p => p.start <= `${year}-12-31` && planEnd(p) >= `${year}-01-01`);

/** 기록이 있는 해 (최근 해가 먼저) */
export function years(state, now) {
  const ys = new Set([now.slice(0, 4), ...state.plans.flatMap(p => [p.start.slice(0, 4), planEnd(p).slice(0, 4)]), ...Object.keys(state.log).map(d => d.slice(0, 4))]);
  return [...ys].sort().reverse();
}

// ── 「내 말씀 기록」: 자주 펼친 장, 많이 찾아본 검색어 (형광펜·노트는 3단계에서 더함)
const KEEP = 300; // 한 해에 종류마다 이만큼만 (적게 쓴 것부터 버림)
const trim = map => Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, KEEP));

export function remember(state, kind, key, now) {
  const year = now.slice(0, 4);
  const map = ((state.history[year] ||= {})[kind] ||= {});
  map[key] = (map[key] || 0) + 1;
  if (Object.keys(map).length > KEEP + 20) state.history[year][kind] = trim(map);
}

/** 많이 쓴 순서로 [[키, 횟수]]. year 가 없으면 모든 해를 합침 */
export function top(state, kind, year, n = 5) {
  const sum = {};
  for (const [y, h] of Object.entries(state.history)) if (!year || y === year) for (const [k, c] of Object.entries(h[kind] || {})) sum[k] = (sum[k] || 0) + c;
  return Object.entries(sum).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
}

/** 많이 펼친 권 [[책, 횟수]] */
export function topBooks(state, year, n = 5) {
  const sum = {};
  for (const [k, c] of top(state, 'opens', year, Infinity)) { const b = k.split('.')[0]; sum[b] = (sum[b] || 0) + c; }
  return Object.entries(sum).map(([b, c]) => [Number(b), c]).sort((a, b) => b[1] - a[1]).slice(0, n);
}

/** 연말 되돌아보기: 읽은 날·장, 다 읽은 권, 가장 많이 펼친 장, 많이 찾은 낱말 */
export function review(state, year, now) {
  const st = stats(state, year, now);
  const days = Object.keys(state.log).filter(d => d.startsWith(year + '-') && state.log[d].length).length;
  const finished = bookMap(state, year).flatMap((r, i) => (r === 1 ? [i] : []));
  return { year, days, chapters: st.chapters, best: st.best, finished, opened: top(state, 'opens', year, 1)[0], term: top(state, 'terms', year, 1)[0] };
}

/**
 * 없어진 교회 묵상 일정표를 쓰던 사람은 기본 읽기표로 이어 줍니다. 교회 일정표가 2026-12-31 에 끝나므로 2027-01-01 부터.
 * 읽은 기록(log)과 체크(done)는 그대로 둡니다. 어느 기기에서 몇 번을 돌려도 결과가 같습니다 (added 를 물려받아, 그 뒤 뺀 읽기표가 되살아나지 않음)
 */
export const MAIN_FROM = '2027-01-01';
export function replaceChurchPlans(s) {
  const plans = Array.isArray(s.plans) ? s.plans : [];
  const planGone = { ...(s.planGone && typeof s.planGone === 'object' ? s.planGone : {}) };
  const old = p => p && String(p.id).startsWith('church:') && !known(String(p.id));
  if (!plans.some(old)) return { plans, planGone };
  const out = [];
  let add = null;
  for (const p of plans) {
    if (!old(p)) { out.push(p); continue; }
    const key = planKey(p), added = p.added || 0;
    if (planGone[key] >= added) continue; // 이미 뺐거나 바꾼 것
    planGone[key] = added;
    add ??= { id: MAIN_PLAN, year: +MAIN_FROM.slice(0, 4), start: MAIN_FROM, ...(added ? { added } : {}) };
  }
  // 새해 읽기표를 이미 골라 둔 사람의 것은 밀어내지 않음: 새해 맥체인이 있거나 두 개가 차 있으면 넣지 않고, 넣을 때는 맨 뒤에
  const next = out.filter(p => p && known(String(p.id)) && planEnd(p) >= MAIN_FROM);
  if (add && next.length < MAX_PLANS && !next.some(p => p.id === MAIN_PLAN)) out.push(add);
  return { plans: out, planGone };
}

/** 저장된 값 정리 (잘못된 값은 버림) */
export function cleanProgress(s, isPlanId, isDate) {
  s = { ...s, ...replaceChurchPlans(s) };
  const plans = (Array.isArray(s.plans) ? s.plans : []).filter(p => p && isPlanId(String(p.id)) && isDate(p.start) && String(p.year) === p.start.slice(0, 4))
    .map(p => ({ id: String(p.id), year: Number(p.year), start: p.start, ...(Number.isFinite(p.added) ? { added: p.added } : {}) }));
  // 뺀 읽기표 { 'year:id': 뺀 때(ms) } — 다른 기기와 합칠 때 되살아나지 않게
  const planGone = {};
  for (const [k, w] of Object.entries(s.planGone && typeof s.planGone === 'object' ? s.planGone : {})) if (/^\d{4}:/.test(k) && Number.isFinite(w)) planGone[k] = w;
  const byYear = {}; // 두 기기를 합쳐 한 해 2개를 넘으면 나중에 고른 것을 남김 (보이는 순서는 그대로)
  const picked = new Set([...plans].sort((a, b) => (b.added || 0) - (a.added || 0)).filter(p => { const k = planKey(p); if (byYear[k]) return false; byYear[k] = 1; byYear[p.year] = (byYear[p.year] || 0) + 1; return byYear[p.year] <= MAX_PLANS; }));
  const kept = plans.filter(p => picked.has(p));
  const done = {};
  for (const [key, all] of Object.entries(s.done && typeof s.done === 'object' ? s.done : {})) {
    if (!all || typeof all !== 'object') continue;
    for (const [d, marks] of Object.entries(all)) {
      if (!isDate(d) || !marks || typeof marks !== 'object') continue;
      for (const [i, w] of Object.entries(marks)) if (/^\d+$/.test(i) && isDate(w)) ((done[key] ||= {})[d] ||= {})[i] = w;
    }
  }
  const log = {};
  for (const [d, list] of Object.entries(s.log && typeof s.log === 'object' ? s.log : {})) {
    if (!isDate(d) || !Array.isArray(list)) continue;
    const ok = [...new Set(list.filter(k => { const [b, c] = String(k).split('.').map(Number); return BOOKS[b] && c >= 1 && c <= BOOKS[b][3]; }).map(String))];
    if (ok.length) log[d] = ok;
  }
  const history = {};
  for (const [y, h] of Object.entries(s.history && typeof s.history === 'object' ? s.history : {})) {
    if (!/^\d{4}$/.test(y) || !h || typeof h !== 'object') continue;
    for (const kind of ['opens', 'terms']) {
      const map = {};
      for (const [k, c] of Object.entries(h[kind] && typeof h[kind] === 'object' ? h[kind] : {})) {
        const ok = kind === 'opens' ? (() => { const [b, ch] = k.split('.').map(Number); return BOOKS[b] && ch >= 1 && ch <= BOOKS[b][3]; })() : k.length <= 40;
        if (ok && Number.isInteger(c) && c > 0) map[k] = c;
      }
      if (Object.keys(map).length) (history[y] ||= {})[kind] = trim(map);
    }
  }
  return { plans: kept.filter(p => !(planGone[planKey(p)] >= (p.added || 0))), planGone, done, log, history };
}

/** 두 기기의 기록 합치기 (읽은 장·체크는 모두 남김) */
export function mergeProgress(a, b) {
  const log = { ...a.log };
  for (const [d, list] of Object.entries(b.log || {})) log[d] = [...new Set([...(log[d] || []), ...list])];
  const done = structuredClone(a.done || {});
  for (const [key, all] of Object.entries(b.done || {})) for (const [d, marks] of Object.entries(all)) Object.assign(((done[key] ||= {})[d] ||= {}), marks);
  const planGone = { ...(a.planGone || {}) };
  for (const [k, w] of Object.entries(b.planGone || {})) planGone[k] = Math.max(planGone[k] || 0, w);
  const plans = [...(a.plans || [])];
  for (const p of b.plans || []) {
    const i = plans.findIndex(q => planKey(q) === planKey(p));
    if (i < 0) plans.push(p); else if ((p.added || 0) > (plans[i].added || 0)) plans[i] = p;
  }
  const history = structuredClone(a.history || {});
  for (const [y, h] of Object.entries(b.history || {})) for (const [kind, map] of Object.entries(h)) {
    const into = ((history[y] ||= {})[kind] ||= {});
    for (const [k, c] of Object.entries(map)) into[k] = Math.max(into[k] || 0, c);
  }
  return { plans: plans.filter(p => !(planGone[planKey(p)] >= (p.added || 0))), planGone, done, log, history };
}
