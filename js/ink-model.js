// 성경 필기의 자료. 화면과 무관한 순수 함수만 둡니다. (마이홈 필기와 같은 모양)
//  내 성경책  state.inkBooks = [{ id, name, color, lang, created, archived }]   lang: 아래 INK_LANGS 의 id (만든 뒤 못 바꿈)
//  필기 목록  state.inkPages = { '책id_권_장': { dates: ['YYYY-MM-DD'], counts: { pen, hl, text, icon }, u: 고친 때(ms) } }
//  필기 한 벌 { v: 1, w: 680, items: [{ id, k: 's'|'t'|'i', a: 기준 절, d: 쓴 날, … }] }
//    s 선(tool 'pen'|'hl', c 색, w 굵기, p [x,y,…])  t 글자(x, y, text, c, s 크기)  i 아이콘(x, y, icon, s)
//    y 는 기준 절 윗변에서 잰 값이라, 기기마다 글자가 조금 달리 놓여도 그 절 옆에 남습니다.
//  계정에는 users/{uid}/ink/{책id_권_장} = { nb, book, chapter, j: 필기 한 벌(JSON 글), dates, counts, u }
import { BOOKS } from './books.js';

export const INK_W = 680;
export const INK_MAX = 900000; // 한 장 필기 글자 수 (계정 문서 1MB 아래)
export const PEN_COLORS = ['#22201c', '#d0342c', '#2563eb', '#15803d', '#7c3aed', '#ea580c'];
export const HL_INK = [['#facc15', 'yellow'], ['#4ade80', 'green'], ['#60a5fa', 'blue'], ['#f472b6', 'pink'], ['#fb923c', 'orange'], ['#c084fc', 'purple'], ['#22d3ee', 'sky'], ['#a3e635', 'lime'], ['#f87171', 'red']];
export const SIZES = { pen: [1.6, 2.6, 4.2], hl: [12, 18, 26], text: [14, 18, 24], icon: [22, 30, 42] };
export const COVERS = ['#8B2635', '#1F3A5F', '#2F5D50', '#5B3A29', '#4B2E83', '#B8860B'];
// 본문: [id, 번역들, 이름] — 첫째가 본문, 둘째는 절마다 아래에 작게
export const INK_LANGS = [
  ['krv', ['krv'], { ko: '개역한글', en: 'Korean (KRV)', es: 'Coreano (KRV)' }],
  ['krv-kjv', ['krv', 'kjv'], { ko: '개역한글 + KJV', en: 'Korean + KJV', es: 'Coreano + KJV' }],
  ['krv-web', ['krv', 'web'], { ko: '개역한글 + WEB', en: 'Korean + WEB', es: 'Coreano + WEB' }],
  ['web', ['web'], { ko: 'WEB (영어)', en: 'WEB', es: 'WEB (inglés)' }],
  ['kjv', ['kjv'], { ko: 'KJV (영어)', en: 'KJV', es: 'KJV (inglés)' }],
  ['rvr', ['rvr'], { ko: 'RV1909 (스페인어)', en: 'RV1909 (Spanish)', es: 'RV1909' }],
  ['cuv', ['cuv'], { ko: '和合本 (중국어)', en: '和合本 (Chinese)', es: '和合本 (chino)' }],
  ['rvr-web', ['rvr', 'web'], { ko: 'RV1909 + WEB', en: 'RV1909 + WEB', es: 'RV1909 + WEB' }],
];
export const langOf = id => INK_LANGS.find(l => l[0] === id) || INK_LANGS[0];
/** 마이홈 성경책 본문 → 이 앱 본문 (NKJV 는 이 앱에 없어 KJV 로) */
export const fromMyHomeLang = l => ({ ko: 'krv', 'ko-nkjv': 'krv-kjv', 'ko-kjv': 'krv-kjv', 'ko-web': 'krv-web' }[l] || 'krv');

export const pageKey = (nb, book, chapter) => `${nb}_${book}_${chapter}`;
export const parsePageKey = k => { const m = /^(.+)_(\d+)_(\d+)$/.exec(k); return m ? { nb: m[1], book: +m[2], chapter: +m[3] } : null; };

/** 필기 한 벌 → 쓴 날들과 개수 */
export function summarize(items) {
  const counts = { pen: 0, hl: 0, text: 0, icon: 0 }, dates = new Set();
  for (const it of items) {
    if (it.k === 's') counts[it.tool === 'hl' ? 'hl' : 'pen']++;
    else if (it.k === 't') counts.text++;
    else if (it.k === 'i') counts.icon++;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(it.d || ''))) dates.add(it.d);
  }
  return { counts, dates: [...dates].sort() };
}

const num = n => (Number.isFinite(+n) ? Math.round(+n * 10) / 10 : 0);
const color = c => (/^#[0-9a-f]{3,8}$/i.test(String(c)) ? String(c) : '#22201c');
/** 받은 필기 한 벌을 안전한 모양으로 (모르는 것은 버림) */
export function cleanDoc(d) {
  const items = [];
  for (const it of Array.isArray(d?.items) ? d.items : []) {
    if (!it || typeof it !== 'object') continue;
    const base = { id: String(it.id || Math.random().toString(36).slice(2, 9)).slice(0, 12), a: Math.max(0, Math.min(200, Math.round(+it.a || 0))), d: /^\d{4}-\d{2}-\d{2}$/.test(String(it.d)) ? it.d : '' };
    if (it.k === 's' && Array.isArray(it.p) && it.p.length >= 2) items.push({ ...base, k: 's', tool: it.tool === 'hl' ? 'hl' : 'pen', c: color(it.c), w: Math.max(0.5, Math.min(60, num(it.w))), p: it.p.slice(0, 20000).map(num) });
    else if (it.k === 't' && String(it.text || '').trim()) items.push({ ...base, k: 't', x: num(it.x), y: num(it.y), text: String(it.text).slice(0, 2000), c: color(it.c), s: Math.max(8, Math.min(60, num(it.s))) });
    else if (it.k === 'i' && it.icon) items.push({ ...base, k: 'i', x: num(it.x), y: num(it.y), icon: String(it.icon).slice(0, 8), s: Math.max(8, Math.min(80, num(it.s))) });
  }
  return { v: 1, w: INK_W, items };
}

export function cleanInkBooks(list) {
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return (Array.isArray(list) ? list : []).filter(b => b && /^[a-z0-9]{4,30}$/.test(String(b.id)) && str(b.name, 60).trim())
    .map(b => ({ id: b.id, name: str(b.name, 60).trim(), color: COVERS.includes(b.color) ? b.color : COVERS[0], lang: langOf(b.lang)[0], created: Number.isFinite(b.created) ? b.created : 0, archived: b.archived === true }))
    .slice(0, 50);
}

export function cleanInkPages(pages, books) {
  const ids = new Set(books.map(b => b.id)), out = {};
  for (const [k, p] of Object.entries(pages && typeof pages === 'object' ? pages : {})) {
    const at = parsePageKey(k);
    if (!at || !ids.has(at.nb) || !BOOKS[at.book] || at.chapter < 1 || at.chapter > BOOKS[at.book][3] || !p) continue;
    out[k] = { dates: (Array.isArray(p.dates) ? p.dates : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-366),
      counts: Object.fromEntries(['pen', 'hl', 'text', 'icon'].map(c => [c, Math.max(0, Math.round(+p.counts?.[c] || 0))])), u: Number.isFinite(p.u) ? p.u : 0 };
  }
  return out;
}

/** 두 기기의 성경책·필기 목록 합치기 */
export function mergeInk(a = {}, b = {}) {
  const books = [...(a.inkBooks || [])];
  for (const x of b.inkBooks || []) if (!books.some(y => y.id === x.id)) books.push(x);
  const pages = { ...(a.inkPages || {}) };
  for (const [k, p] of Object.entries(b.inkPages || {})) if (!pages[k] || p.u > pages[k].u) pages[k] = p;
  return { inkBooks: books, inkPages: pages };
}

/** 그 성경책에서 필기한 장 (최근 쓴 것부터) */
export const pagesOf = (pages, nb) => Object.entries(pages).map(([k, p]) => ({ ...parsePageKey(k), ...p })).filter(p => p.nb === nb && (p.counts.pen + p.counts.hl + p.counts.text + p.counts.icon))
  .sort((x, y) => y.u - x.u);

// ── 그리기 계산
/** 점들 → 부드러운 SVG 경로 */
export function pathD(pts) {
  if (pts.length < 2) return '';
  const r = n => Math.round(n * 10) / 10;
  let d = `M${r(pts[0])} ${r(pts[1])}`;
  if (pts.length <= 4) return d + ` L${pts.length === 4 ? r(pts[2]) : r(pts[0]) + 0.1} ${pts.length === 4 ? r(pts[3]) : r(pts[1])}`;
  for (let i = 2; i < pts.length - 2; i += 2) d += ` Q${r(pts[i])} ${r(pts[i + 1])} ${r((pts[i] + pts[i + 2]) / 2)} ${r((pts[i + 1] + pts[i + 3]) / 2)}`;
  return d + ` L${r(pts[pts.length - 2])} ${r(pts[pts.length - 1])}`;
}

export function segDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** 되돌리기: op = { add: [항목] } | { del: [{ it, idx }] } | { edit: { it, before, after } } → 반대 동작 */
export function undoOp(items, op) {
  if (op.add) for (const it of op.add) { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); }
  if (op.del) for (const x of op.del.slice().reverse()) items.splice(Math.min(x.idx, items.length), 0, x.it);
  if (op.edit) Object.assign(op.edit.it, op.edit.before);
  const rev = {};
  if (op.add) rev.del = op.add.map(it => ({ it, idx: items.length }));
  if (op.del) rev.add = op.del.map(x => x.it);
  if (op.edit) rev.edit = { it: op.edit.it, before: op.edit.after, after: op.edit.before };
  if (op.marks) rev.marks = op.marks.map(x => ({ ...x, before: x.after, after: x.before }));
  return rev;
}
