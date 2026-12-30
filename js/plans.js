// 읽기표. 출판사 표를 옮기지 않고, 방식만 따라 앱이 장 길이(js/lengths.js)로 직접 나눕니다.
// 새 읽기표는 PLANS 에 한 항목을 더하면 됩니다. items(날짜, 시작일) → 그날 읽을 [{book, chapter}]
import { BOOKS, OT_COUNT } from './books.js';
import { CHURCHES } from './config.js';
import { LENGTHS } from './lengths.js';
import { MCHEYNE } from './mcheyne.js';
import { parsePlanEntry } from './ref.js';

// ── 날짜: 'YYYY-MM-DD' 문자열로만 다룹니다 (시간대 영향 없게 UTC 로 계산)
const DAY = 86400000;
const ms = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = t => new Date(t).toISOString().slice(0, 10);
export const addDays = (d, n) => iso(ms(d) + n * DAY);
export const daysBetween = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const weekday = d => new Date(ms(d)).getUTCDay(); // 0 = 일요일
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const isDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && iso(ms(d)) === d;

// ── 장 목록과 고르게 나누기
const range = (from, to) => { const out = []; for (let b = from; b <= to; b++) for (let c = 1; c <= BOOKS[b][3]; c++) out.push({ book: b, chapter: c }); return out; };
const books = (...ids) => ids.flatMap(([a, b = a]) => range(a, b));
const len = r => LENGTHS[r.book][r.chapter - 1];

/** 차례대로 놓인 장들을 n 일로, 하루 분량이 비슷하게 나눕니다. → 날마다 장 목록 */
export function split(list, n) {
  const total = list.reduce((s, r) => s + len(r), 0);
  const days = Array.from({ length: n }, () => []);
  let before = 0;
  for (const r of list) {
    days[Math.min(n - 1, Math.floor(((before + len(r) / 2) / total) * n))].push(r);
    before += len(r);
  }
  return days;
}
const memo = fn => { let v; return () => (v ??= fn()); };

const ALL = memo(() => range(0, BOOKS.length - 1));
const OT = memo(() => range(0, OT_COUNT - 1));
const NT = memo(() => range(OT_COUNT, BOOKS.length - 1));
const canon365 = memo(() => split(ALL(), 365));
const days90 = memo(() => split(ALL(), 90));
// 요일별 장르: 일 서신 · 월 율법 · 화 역사 · 수 시편 · 목 시가 · 금 예언 · 토 복음서. 갈래마다 52주로 나눔
const GENRE_DAYS = memo(() => [
  books([44, 64]), books([0, 4]), books([5, 16], [43]), books([18]), books([17], [19, 21]), books([22, 38], [65]), books([39, 42]),
].map(list => split(list, 52)));
// 10개 목록(호너 방식): 목록마다 하루 한 장씩, 끝나면 그 목록만 처음부터
// 역사 순서: 일어난 때를 따라 권·장 묶음을 놓고(왕들의 역사와 그때의 선지서·시편을 함께), 장 길이로 365일에 나눔
const CHRONO = [
  [0, 1, 11], [17], [0, 12, 50], [1], [2], [3], [4], [18, 90, 90], [5], [6], [7], [8], [12, 1, 10], [9], [12, 11, 29],
  [18, 1, 41], [18, 51, 72], [10, 1, 11], [13, 1, 9], [19], [21], [20], [10, 12, 22], [13, 10, 20], [30], [28], [11, 1, 14], [13, 21, 25],
  [31], [29], [27], [11, 15, 17], [13, 26, 28], [22, 1, 39], [32], [11, 18, 20], [13, 29, 32], [18, 42, 50], [18, 73, 89],
  [11, 21, 23], [13, 33, 35], [33], [35], [23], [34], [11, 24, 25], [13, 36, 36], [24], [25], [26], [22, 40, 66], [18, 91, 150],
  [14, 1, 6], [36], [37], [16], [14, 7, 10], [15], [38],
  [39], [40], [41], [42], [43, 1, 12], [58], [43, 13, 14], [47], [43, 15, 17], [51], [52], [43, 18, 19], [45], [46], [43, 20, 20], [44],
  [43, 21, 28], [48], [49], [50], [56], [53], [55], [59], [60], [54], [57], [64], [61], [62], [63], [65],
];
const chrono365 = memo(() => split(CHRONO.flatMap(([b, from = 1, to = BOOKS[b][3]]) => {
  const out = []; for (let c = from; c <= to; c++) out.push({ book: b, chapter: c }); return out;
}), 365));
const mcheyne = i => (MCHEYNE[i] || []).map(([book, chapter, from, to]) => ({ book, chapter, ...(from ? { from } : {}), ...(to ? { to } : {}) }));

const LISTS = memo(() => [
  books([39, 42]), books([0, 4]), books([44, 49], [57]), books([50, 56], [58, 65]), books([17], [20, 21]),
  books([18]), books([19]), books([5, 16]), books([22, 38]), books([43]),
]);

// ── 교회 묵상 일정표 (날짜별, 교회 파일에서 받음)
const churchData = new Map();
export function loadChurch(id) {
  const church = CHURCHES.find(c => c.id === id);
  if (!church?.readingPlan) return Promise.resolve(null);
  if (!churchData.has(id)) churchData.set(id, fetch(church.readingPlan).then(r => r.json()).then(j => {
    const plan = {};
    for (const [date, entries] of Object.entries(j.plan || {})) plan[date] = entries.flatMap(parsePlanEntry).map(({ book, chapter }) => ({ book, chapter }));
    return plan;
  }).catch(e => { churchData.delete(id); throw e; }));
  return churchData.get(id);
}
const churchReady = {};
/** 테스트용: 받은 일정표를 직접 넣습니다 */
export const setChurchData = (id, plan) => { churchReady[id] = plan; };
/** 교회 일정표를 받아 둡니다 (읽기표 화면을 열 때) */
export async function prepare(plans) {
  for (const p of plans) if (p.id.startsWith('church:')) {
    const id = p.id.slice(7);
    try { churchReady[id] = await loadChurch(id); } catch { churchReady[id] = churchReady[id] || null; }
  }
}

const yearEnd = start => `${start.slice(0, 4)}-12-31`;
const monthDays = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();

/** 시편·잠언 한 달: 날짜 d → 잠언 d장, 시편 d·d+30·d+60·d+90·d+120편 (31일은 시편 119편) */
function psProv(day) {
  if (day === 31) return [{ book: 18, chapter: 119 }, { book: 19, chapter: 31 }];
  return [...[0, 30, 60, 90, 120].map(k => ({ book: 18, chapter: day + k })), { book: 19, chapter: day }];
}

/** 기본 읽기표 (2026-12-30 일환님 결정). 목록 맨 앞에 두고, 읽기표를 아직 안 고른 사람에게 먼저 권합니다 */
export const MAIN_PLAN = 'mcheyne';

export const PLANS = [
  { id: 'mcheyne', name: { ko: '맥체인 (1년, 하루 4곳)', en: 'M’Cheyne (1 year, 4 a day)', es: 'M’Cheyne (1 año, 4 al día)' },
    end: s => addDays(s, 364), items: (d, s) => mcheyne(daysBetween(s, d)) },
  { id: 'canon', name: { ko: '1년 통독 (성경 순서)', en: 'Bible in a year (book order)', es: 'La Biblia en un año (orden de libros)' },
    end: s => addDays(s, 364), items: (d, s) => canon365()[daysBetween(s, d)] || [] },
  { id: 'chrono', name: { ko: '1년 통독 (역사 순서)', en: 'Bible in a year (chronological)', es: 'La Biblia en un año (orden cronológico)' },
    end: s => addDays(s, 364), items: (d, s) => chrono365()[daysBetween(s, d)] || [] },
  { id: 'ot3nt1', name: { ko: '구약 3장 + 신약 1장', en: '3 OT + 1 NT chapter a day', es: '3 cap. AT + 1 cap. NT al día' },
    end: s => addDays(s, Math.ceil(OT().length / 3) - 1),
    items: (d, s) => { const i = daysBetween(s, d); return [...OT().slice(i * 3, i * 3 + 3), ...NT().slice(i, i + 1)]; } },
  { id: 'genre', name: { ko: '요일별 장르 (1년)', en: 'A genre for each weekday (1 year)', es: 'Un género por día (1 año)' },
    end: s => addDays(s, 363), items: (d, s) => GENRE_DAYS()[weekday(d)][Math.floor(daysBetween(s, d) / 7)] || [] },
  { id: 'nt5', name: { ko: '신약 1년, 주 5일', en: 'New Testament in a year, 5 days a week', es: 'Nuevo Testamento en un año, 5 días' },
    end: s => { let d = s, n = 0; for (;;) { if (weekday(d) % 6) n++; if (n === NT().length) return d; d = addDays(d, 1); } },
    items: (d, s) => {
      if (!(weekday(d) % 6)) return [];
      let n = 0; for (let x = s; x < d; x = addDays(x, 1)) if (weekday(x) % 6) n++;
      return NT().slice(n, n + 1);
    } },
  { id: 'bible90', name: { ko: '90일 통독', en: 'Bible in 90 days', es: 'La Biblia en 90 días' },
    end: s => addDays(s, 89), items: (d, s) => days90()[daysBetween(s, d)] || [] },
  { id: 'lists10', name: { ko: '10개 목록 (매일 10장)', en: '10 lists (10 chapters a day)', es: '10 listas (10 capítulos al día)' },
    end: s => addDays(s, 364), items: (d, s) => { const i = daysBetween(s, d); return LISTS().map(l => l[i % l.length]); } },
  { id: 'psprov', name: { ko: '시편·잠언 매달', en: 'Psalms & Proverbs every month', es: 'Salmos y Proverbios cada mes' },
    end: yearEnd, items: d => {
      const day = +d.slice(8), last = monthDays(d);
      return (day === last && last < 31 ? Array.from({ length: 31 - day + 1 }, (_, k) => day + k) : [day]).flatMap(psProv);
    } },
];

/** 고를 수 있는 읽기표 (교회를 골랐으면 그 교회 일정표가 맨 앞) */
export function choices(churchId) {
  const church = CHURCHES.find(c => c.id === churchId && c.readingPlan);
  return [...(church ? [{ id: 'church:' + church.id, name: { ko: `${church.name.ko} 묵상 일정표`, en: `${church.name.en} reading plan`, es: `Plan de ${church.name.es}` } }] : []), ...PLANS];
}

export const isPlanId = id => PLANS.some(p => p.id === id) || (id.startsWith('church:') && CHURCHES.some(c => 'church:' + c.id === id && c.readingPlan));

export function planName(id, lang) {
  const found = PLANS.find(p => p.id === id);
  if (found) return found.name[lang];
  const church = CHURCHES.find(c => 'church:' + c.id === id);
  return church ? choices(church.id)[0].name[lang] : id;
}

/** 기본 읽기표를 달력대로(1월 1일부터) 따를 때 그날 읽을 곳 */
export const mainItemsOn = d => itemsOn({ id: MAIN_PLAN, start: `${d.slice(0, 4)}-01-01` }, d);

/** 그 읽기표가 이어지는 마지막 날 */
export function planEnd(plan) {
  const def = PLANS.find(p => p.id === plan.id);
  return def ? def.end(plan.start) : yearEnd(plan.start);
}

/** 날짜 d 에 읽을 곳 */
export function itemsOn(plan, d) {
  if (d < plan.start || d > planEnd(plan)) return [];
  const def = PLANS.find(p => p.id === plan.id);
  if (def) return def.items(d, plan.start);
  return churchReady[plan.id.slice(7)]?.[d] || [];
}

const infoCache = {};
/** 카드에 보일 기간(일)과 하루 평균 장 수. 교회 일정표처럼 날짜가 미리 안 정해진 것은 null */
export function planInfo(id) {
  const def = PLANS.find(p => p.id === id);
  if (!def) return null;
  if (!infoCache[id]) {
    const start = '2027-01-01', end = def.end(start), days = daysBetween(start, end) + 1;
    let total = 0, readDays = 0;
    for (let i = 0; i < days; i++) { const n = def.items(addDays(start, i), start).length; total += n; if (n) readDays++; }
    infoCache[id] = { days, perDay: Math.max(1, Math.round(total / (readDays || 1))) };
  }
  return infoCache[id];
}
