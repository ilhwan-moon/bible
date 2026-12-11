// 궁금한 말씀(질문 노트): 데이터 규칙. 화면·저장소와 따로여서 node 에서 시험합니다.
// 질문 { id, q, refs, status, created, updated, answers: [{ id, by, src, d, x, at, up, gone? }], hist: [{ at, k, aid?, prev }] }
// 고치거나 지울 때마다 이전 내용을 hist 에 남깁니다. 지운 답은 gone 으로 두어 다른 기기에서 되살아나지 않게 합니다.
import { BOOKS } from './books.js';
import { cleanRef, newId } from './study.js';

export const Q_STATUS = ['waiting', 'answered'];
export const Q_MAX = 2000;
export const A_MAX = 4000;
export const ANSWERS_MAX = 30;
const HIST_CHARS = 120000; // 계정 저장 한 건(1MB)을 넘지 않게, 아주 많아지면 가장 오래된 이력부터 정리

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const isId = v => typeof v === 'string' && /^[a-z0-9]{3,30}$/.test(v);
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function cleanAnswer(a) {
  if (!a || !isId(a.id)) return null;
  const out = { id: a.id, by: str(a.by, 60).trim(), src: str(a.src, 120).trim(), d: isDay(a.d) ? a.d : '', x: str(a.x, A_MAX), at: num(a.at), up: num(a.up, num(a.at)), public: a.public === true };
  return a.gone ? { ...out, gone: true } : out.x.trim() ? out : null;
}

function cleanHist(list) {
  const out = (Array.isArray(list) ? list : []).filter(h => h && (h.k === 'q' || (h.k === 'a' || h.k === 'del') && isId(h.aid))).map(h => {
    if (h.k === 'q') return { at: num(h.at), k: 'q', prev: str(h.prev, Q_MAX) };
    const p = h.prev || {};
    return { at: num(h.at), k: h.k, aid: h.aid, prev: { by: str(p.by, 60), src: str(p.src, 120), d: isDay(p.d) ? p.d : '', x: str(p.x, A_MAX) } };
  }).sort((a, b) => a.at - b.at);
  let size = out.reduce((n, h) => n + JSON.stringify(h.prev).length, 0);
  while (size > HIST_CHARS) size -= JSON.stringify(out.shift().prev).length;
  return out;
}

export function cleanQuestion(n) {
  if (!n || typeof n !== 'object' || !isId(n.id)) return null;
  const updated = num(n.updated);
  if (n.deleted) return { id: n.id, deleted: true, updated };
  return {
    id: n.id, q: str(n.q, Q_MAX), refs: (Array.isArray(n.refs) ? n.refs : []).map(cleanRef).filter(Boolean).slice(0, 10), public: n.public === true,
    related: (Array.isArray(n.related) ? n.related : []).filter(x => typeof x === 'string' && /^[a-zA-Z0-9_-]{3,160}$/.test(x)).slice(0, 20),
    status: Q_STATUS.includes(n.status) ? n.status : 'waiting', created: num(n.created, updated), updated,
    answers: (Array.isArray(n.answers) ? n.answers : []).map(cleanAnswer).filter(Boolean),
    hist: cleanHist(n.hist),
  };
}

export const answersOf = n => (n.answers || []).filter(a => !a.gone).sort((a, b) => a.d.localeCompare(b.d) || a.at - b.at);

/** 질문 글 고치기 (이전 글은 이력에) */
export function editQuestion(n, q, now = Date.now()) {
  if (q === n.q) return n;
  return { ...n, q, hist: [...n.hist, { at: now, k: 'q', prev: n.q }] };
}

const snapshot = a => ({ by: a.by, src: a.src, d: a.d, x: a.x });
/** 답 덧붙이기(aid 없음) 또는 고치기. 새 답이 달리면 「답함」 */
export function putAnswer(n, aid, data, now = Date.now()) {
  const next = { by: data.by.trim(), src: data.src.trim(), d: data.d, x: data.x.trim(), public: data.public === true };
  const old = n.answers.find(a => a.id === aid && !a.gone);
  if (!old) {
    if (answersOf(n).length >= ANSWERS_MAX) return n;
    return { ...n, status: 'answered', answers: [...n.answers, { id: newId(), ...next, at: now, up: now }] };
  }
  if (JSON.stringify(snapshot(old)) === JSON.stringify(snapshot(next)) && old.public === next.public) return n;
  return { ...n, answers: n.answers.map(a => (a === old ? { ...a, ...next, up: now } : a)), hist: [...n.hist, { at: now, k: 'a', aid, prev: snapshot(old) }] };
}

/** 답 지우기: 내용은 이력에 남고, 남은 답이 없으면 「답 기다림」 */
export function removeAnswer(n, aid, now = Date.now()) {
  const old = n.answers.find(a => a.id === aid && !a.gone);
  if (!old) return n;
  const out = { ...n, answers: n.answers.map(a => (a === old ? { ...a, x: '', by: '', src: '', d: '', gone: true, up: now } : a)), hist: [...n.hist, { at: now, k: 'del', aid, prev: snapshot(old) }] };
  return answersOf(out).length ? out : { ...out, status: 'waiting' };
}

const histKey = h => `${h.at}|${h.k}|${h.aid || ''}`;
/** 두 기기에서 고친 같은 질문 합치기: 답과 이력은 모두 남기고, 밀려난 글도 이력에 넣습니다 */
export function mergeQuestion(a, b) {
  const [win, lose] = b.updated > a.updated ? [b, a] : [a, b];
  if (win.deleted || lose.deleted) return win;
  const hist = new Map([...lose.hist, ...win.hist].map(h => [histKey(h), h]));
  const keep = h => { if (![...hist.values()].some(x => x.k !== 'q' === (h.k !== 'q') && x.aid === h.aid && JSON.stringify(x.prev) === JSON.stringify(h.prev))) hist.set(histKey(h), h); };
  if (lose.q !== win.q) keep({ at: lose.updated, k: 'q', prev: lose.q });
  const answers = new Map(lose.answers.map(x => [x.id, x]));
  for (const x of win.answers) {
    const y = answers.get(x.id);
    if (!y) { answers.set(x.id, x); continue; }
    const [top, under] = y.up > x.up ? [y, x] : [x, y];
    if (!under.gone && JSON.stringify(snapshot(under)) !== JSON.stringify(snapshot(top))) keep({ at: under.up, k: 'a', aid: x.id, prev: snapshot(under) });
    answers.set(x.id, top);
  }
  // 저쪽 기기에서만 단 답이 있으면 「답함」
  const added = lose.answers.some(x => !x.gone && !win.answers.some(y => y.id === x.id));
  return cleanQuestion({ ...win, status: added && lose.status === 'answered' ? 'answered' : win.status, answers: [...answers.values()], hist: [...hist.values()] });
}

export function mergeQuestions(a = {}, b = {}) {
  const out = { ...a };
  for (const [id, n] of Object.entries(b)) out[id] = out[id] ? mergeQuestion(out[id], n) : n;
  return out;
}

const refWords = r => { const b = BOOKS[r.book]; const cv = r.chapter + (r.verse ? ':' + r.verse : ''); return [b[0], b[1], b[2], `${b[4]} ${cv}`, `${b[4]}${cv}`, `${b[0]} ${r.chapter}장`, `${b[1]} ${cv}`]; };
export const questionText = n => [n.q, ...answersOf(n).flatMap(a => [a.x, a.by, a.src]), ...n.refs.flatMap(refWords)].join('\n').toLowerCase();
const place = n => Math.min(...n.refs.map(r => r.book * 1e6 + r.chapter * 1e3 + (r.verse || 0)), Infinity);

export const questionKey = q => q.toLowerCase().normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu, '');
export function groupQuestions(list) {
  const groups = [];
  for (const n of list) {
    const key = questionKey(n.q);
    const group = groups.find(g => g.some(member => {
      const other = questionKey(member.q), link = `${n.uid}_${n.id}`, reverse = `${member.uid}_${member.id}`;
      return n.related?.includes(reverse) || member.related?.includes(link)
        || key === other || (Math.min(key.length, other.length) >= 8 && (key.includes(other) || other.includes(key)));
    }));
    if (group) group.push(n); else groups.push([n]);
  }
  return groups;
}

/** 질문과 같은 구절에 있는 공개 답변을 참조로 연결합니다. 답변 내용은 복사하지 않습니다. */
export function relatedAnswers(question, publicItems) {
  return groupQuestions([question, ...publicItems.filter(n => n.public === true && n.answers?.length && n.refs?.some(r => question.refs.some(q => q.book === r.book && q.chapter === r.chapter && (q.verse || 0) === (r.verse || 0))))])[0]
    .slice(1).map(n => `${n.uid}_${n.id}`);
}

export function publicQuestion(n, uid) {
  if (!n || n.deleted || !n.public || !n.refs.length) return null;
  return { id: n.id, uid, q: n.q, refs: n.refs, created: n.created, public: true,
    chapterKeys: [...new Set(n.refs.map(r => `${r.book}_${r.chapter}`))],
    answers: answersOf(n).filter(a => a.public).map(a => ({ x: a.x, by: a.by, src: a.src, d: a.d })) };
}

/** 목록: 낱말·권·상태로 거르고, 최신순 또는 성경 순서 */
export function listQuestions(items, { q = '', book = null, status = '', sort = 'date', since = 0 } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.values(items).filter(n => !n.deleted && (!status || n.status === status) && n.created >= since && (book === null || n.refs.some(r => r.book === book))
    && words.every(w => questionText(n).includes(w)))
    .sort((a, b) => (sort === 'bible' ? place(a) - place(b) || 0 : 0) || b.created - a.created);
}

/** 그 장의 질문 { 첫 절: [질문] } (장 전체에 건 질문은 0) */
export function questionsIn(items, book, chapter) {
  const out = {};
  for (const n of Object.values(items)) {
    if (n.deleted) continue;
    for (const r of n.refs) if (r.book === book && r.chapter === chapter) {
      const list = (out[r.verse || 0] ||= []);
      if (!list.includes(n)) list.push(n);
    }
  }
  return out;
}
