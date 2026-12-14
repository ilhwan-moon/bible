// 형광펜·아이콘·노트의 자료. 화면과 무관한 순수 함수만 둡니다.
//  state.hl = { '책.장.절': { c: 색, i: 아이콘, p: [[시작, 끝, 색, 번역, 글자]], x: 본문 앞부분, t: 칠한 때(ms) } }   계정 문서(users/{uid})에 함께 저장
//             p 는 절 안의 몇 글자만 칠한 것 (그 번역 본문의 글자 위치)
//  노트     = { id, nb: 노트북, title, body, refs: [{ book, chapter, verse, to }], status, pray?, created, updated, deleted }
//             노트마다 users/{uid}/notes/{id} 문서 하나 (길어질 수 있어 계정 문서와 따로 둡니다)
import { BOOKS } from './books.js';
import { summaryLine } from './form.js';

export const HL_COLORS = ['yellow', 'green', 'blue', 'pink', 'orange', 'purple', 'sky', 'lime', 'red'];
export const MAX_MARKS = 3000;
/** 형광펜 목록 묶기: 적으면(GROUP_DAY_MAX 개 이하) 칠한 날짜별, 많으면 연·월별. 날짜 없는 것은 맨 끝 → [{ key, label, items, month }] */
export const GROUP_DAY_MAX = 40;
export function groupMarks(list, lang, now = Date.now()) {
  const loc = { ko: 'ko-KR', en: 'en-US', es: 'es-ES' }[lang] || 'ko-KR';
  const month = list.length > GROUP_DAY_MAX, out = [], at = {};
  for (const m of list) {
    let key = '', label = '';
    if (Number.isFinite(m.t) && m.t > 0) {
      const d = new Date(m.t);
      key = month ? `${d.getFullYear()}-${d.getMonth()}` : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      label = month ? d.toLocaleDateString(loc, { year: 'numeric', month: 'long' }) : markDate(m.t, lang, now);
    }
    if (!(key in at)) { at[key] = out.length; out.push({ key, label, items: [], month }); }
    out[at[key]].items.push(m);
  }
  const none = out.findIndex(g => !g.key);
  if (none >= 0) out.push(...out.splice(none, 1));
  return out;
}

/** 형광펜을 칠한 날: 올해면 「12월 13일」, 다른 해면 「2025년 12월 13일」 (언어별) */
export function markDate(ms, lang, now = Date.now()) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms), loc = { ko: 'ko-KR', en: 'en-US', es: 'es-ES' }[lang] || 'ko-KR';
  const opts = { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) };
  if (lang === 'ko') opts.month = 'long';
  return d.toLocaleDateString(loc, opts);
}
export const MAX_NOTES = 2000;
export const BODY_MAX = 20000;

// 마이홈과 같은 아이콘 (이름: 한국어 · English · Español)
export const ICONS = [
  ['🙏', '기도', 'Prayer', 'Oración'], ['❤️', '은혜 · 사랑', 'Grace · love', 'Gracia · amor'], ['💡', '깨달음', 'Insight', 'Revelación'],
  ['⭐', '약속', 'Promise', 'Promesa'], ['✝️', '십자가', 'The cross', 'La cruz'], ['🕊️', '성령 · 평화', 'Spirit · peace', 'Espíritu · paz'],
  ['🔥', '도전 · 열정', 'Challenge', 'Desafío'], ['🌱', '성장', 'Growth', 'Crecimiento'], ['📖', '말씀', 'The Word', 'La Palabra'],
  ['👑', '왕 되신 주', 'The King', 'El Rey'], ['🐑', '목자 · 양', 'Shepherd', 'Pastor'], ['🍞', '생명의 떡', 'Bread of life', 'Pan de vida'],
  ['💧', '생수', 'Living water', 'Agua viva'], ['🍷', '포도나무 · 성찬', 'Vine · communion', 'Vid · comunión'], ['🌈', '언약', 'Covenant', 'Pacto'],
  ['⚓', '소망', 'Hope', 'Esperanza'], ['🛡️', '믿음의 방패', 'Shield of faith', 'Escudo de la fe'], ['⚔️', '성령의 검', 'Sword of the Spirit', 'Espada del Espíritu'],
  ['🪨', '반석', 'The Rock', 'La Roca'], ['🕯️', '등불 · 빛', 'Lamp · light', 'Lámpara · luz'], ['🌅', '새 아침', 'New morning', 'Nueva mañana'],
  ['🏔️', '시험 · 광야', 'Trial · wilderness', 'Prueba · desierto'], ['⛪', '교회', 'Church', 'Iglesia'], ['🎺', '찬양 · 나팔', 'Praise', 'Alabanza'],
  ['🎉', '감사 · 기쁨', 'Thanks · joy', 'Gratitud · gozo'], ['😢', '회개 · 눈물', 'Repentance', 'Arrepentimiento'], ['🤝', '사랑의 실천', 'Love in action', 'Amor en acción'],
  ['👣', '순종 · 따름', 'Obedience', 'Obediencia'], ['🗝️', '핵심 구절', 'Key verse', 'Versículo clave'], ['❓', '질문', 'Question', 'Pregunta'],
  ['📌', '암송', 'Memorize', 'Memorizar'], ['✨', '영광', 'Glory', 'Gloria'],
];
const ICON_SET = new Set(ICONS.map(x => x[0]));
export const iconName = (icon, lang) => ICONS.find(x => x[0] === icon)?.[{ ko: 1, en: 2, es: 3 }[lang] || 1] || '';

// 마이홈의 노트북 (직접 만든 이름도 됩니다)
export const NOTEBOOKS = ['memo', 'sermon', 'qt', 'prayer', 'family', 'study', 'meeting'];
/** 노트 이름: 제목, 없으면(메모) 내용 첫 줄 */
export const noteLabel = (n, untitled = '') => n.title || summaryLine(n.body).slice(0, 40) || untitled;
/** 이 절에서 시작하는 메모(구절 메모) */
export const memosAt = (notes, book, chapter, verse) => Object.values(notes).filter(n => !n.deleted && n.nb === 'memo' && n.refs.some(r => r.book === book && r.chapter === chapter && r.verse === verse));

export const vkey = (book, chapter, verse) => `${book}.${chapter}.${verse}`;
export const parseKey = k => { const [book, chapter, verse] = k.split('.').map(Number); return { book, chapter, verse }; };
const okVerse = (b, c, v) => Boolean(BOOKS[b]) && Number.isInteger(c) && c >= 1 && c <= BOOKS[b][3] && Number.isInteger(v) && v >= 1 && v <= 200;

/** 고른 절들에 색이나 아이콘 넣기/빼기. patch: { c: '색'|null } 또는 { i: '아이콘'|null }, texts: { 절: 본문 } */
export function setMarks(hl, ref, verses, patch, texts = {}, now = Date.now()) {
  for (const v of verses) {
    const k = vkey(ref.book, ref.chapter, v);
    const m = { ...(hl[k] || {}), ...patch, t: now };
    if ('c' in patch) delete m.p; // 절 전체 색을 고르거나 지우면 글자 칠한 것은 없앰
    for (const f of ['c', 'i']) if (!m[f]) delete m[f];
    if (!m.c && !m.i && !m.p?.length) { delete hl[k]; continue; }
    if (texts[v]) m.x = texts[v].slice(0, 120);
    hl[k] = m;
  }
}

/** 절 안의 글자 [s, e) 칠하기 (color 가 없으면 그 자리를 지움). 겹치는 칠은 새것으로 바꿉니다 */
export function setPart(hl, ref, verse, s, e, color, version, text, verseText = '', now = Date.now()) {
  const k = vkey(ref.book, ref.chapter, verse);
  const m = { ...(hl[k] || {}), t: now };
  const parts = (m.p || []).filter(([a, b, , v]) => v !== version || b <= s || a >= e);
  if (color) parts.push([s, e, color, version, text.slice(0, 120)]);
  parts.sort((a, b) => a[0] - b[0]);
  if (parts.length) m.p = parts.slice(-20); else delete m.p;
  if (!m.c && !m.i && !m.p) { delete hl[k]; return; }
  if (verseText) m.x = verseText.slice(0, 120);
  hl[k] = m;
}

/** 본문을 칠한 조각으로 나눕니다 → [[글자, 색|'']] */
export function segments(text, parts = [], version) {
  const mine = parts.filter(p => p[3] === version && p[0] < p[1] && p[1] <= text.length).sort((a, b) => a[0] - b[0]);
  const out = [];
  let at = 0;
  for (const [s, e, c] of mine) {
    if (s < at) continue;
    if (s > at) out.push([text.slice(at, s), '']);
    out.push([text.slice(s, e), c]);
    at = e;
  }
  if (at < text.length) out.push([text.slice(at), '']);
  return out;
}

/** 그 장의 표시 { 절: { c, i } } */
export function marksIn(hl, book, chapter) {
  const out = {}, pre = `${book}.${chapter}.`;
  for (const [k, m] of Object.entries(hl)) if (k.startsWith(pre)) out[Number(k.slice(pre.length))] = m;
  return out;
}

/** 모아보기: 색·아이콘으로 거르고, 최근에 칠한 것부터 */
export function listMarks(hl, { color = '', icon = '' } = {}) {
  return Object.entries(hl).filter(([, m]) => (!color || m.c === color || m.p?.some(p => p[2] === color)) && (!icon || m.i === icon))
    .map(([k, m]) => ({ ...parseKey(k), ...m })).sort((a, b) => b.t - a.t);
}

/** 많이 쓴 아이콘 [[아이콘, 수]] */
export function iconCounts(hl) {
  const n = {};
  for (const m of Object.values(hl)) if (m.i) n[m.i] = (n[m.i] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]);
}

export function cleanMarks(hl) {
  const out = {};
  for (const [k, m] of Object.entries(hl && typeof hl === 'object' ? hl : {})) {
    const { book, chapter, verse } = parseKey(k);
    if (!okVerse(book, chapter, verse) || !m || typeof m !== 'object') continue;
    const c = HL_COLORS.includes(m.c) ? m.c : '', i = ICON_SET.has(m.i) ? m.i : '';
    const p = (Array.isArray(m.p) ? m.p : []).filter(x => Array.isArray(x) && Number.isInteger(x[0]) && Number.isInteger(x[1]) && x[0] >= 0 && x[1] > x[0] && x[1] <= 2000
      && HL_COLORS.includes(x[2]) && typeof x[3] === 'string').map(x => [x[0], x[1], x[2], x[3].slice(0, 10), String(x[4] || '').slice(0, 120)]).slice(0, 20);
    if (!c && !i && !p.length) continue;
    out[k] = { ...(c ? { c } : {}), ...(i ? { i } : {}), ...(p.length ? { p } : {}), ...(typeof m.x === 'string' && m.x ? { x: m.x.slice(0, 120) } : {}), t: Number.isFinite(m.t) ? m.t : 0 };
  }
  const keys = Object.keys(out);
  if (keys.length <= MAX_MARKS) return out;
  return Object.fromEntries(keys.sort((a, b) => out[b].t - out[a].t).slice(0, MAX_MARKS).map(k => [k, out[k]]));
}

/** 두 기기의 표시 합치기: 같은 절이면 나중에 칠한 것 */
export function mergeMarks(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, m] of Object.entries(b)) if (!out[k] || (m.t || 0) > (out[k].t || 0)) out[k] = m;
  return out;
}

// ── 노트
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function cleanRef(r) {
  if (!r || !okVerse(r.book, r.chapter, r.verse || 1)) return null;
  const verse = Number.isInteger(r.verse) && r.verse >= 1 ? r.verse : null;
  const to = verse && Number.isInteger(r.to) && r.to > verse && r.to <= 200 ? r.to : null;
  return { book: r.book, chapter: r.chapter, verse, ...(to ? { to } : {}) };
}

/** 노트 태그: 앞의 # 과 빈칸을 다듬고, 겹치지 않게 10개까지 */
export const cleanTags = list => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === 'string').map(x => x.replace(/^[#\s]+/, '').trim().slice(0, 20)).filter(Boolean))].slice(0, 10);

export function cleanNote(n) {
  if (!n || typeof n !== 'object' || typeof n.id !== 'string' || !/^[a-z0-9]{4,30}$/.test(n.id)) return null;
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const updated = Number.isFinite(n.updated) ? n.updated : 0;
  if (n.deleted) return { id: n.id, deleted: true, updated };
  return {
    id: n.id, nb: str(n.nb, 30).trim() || 'qt', title: str(n.title, 200), body: str(n.body, BODY_MAX),
    refs: (Array.isArray(n.refs) ? n.refs : []).map(cleanRef).filter(Boolean).slice(0, 30),
    status: PRAY_STATUS.includes(n.status) ? n.status : '',
    created: Number.isFinite(n.created) ? n.created : updated, updated,
    ...(n.pray ? { pray: cleanPray(n.pray) } : {}),
    ...(isDay(n.archived) ? { archived: n.archived } : {}), // 보관한 날 (목록·현황에서 빠지고 보관함에서만)
    ...(cleanTags(n.tags).length ? { tags: cleanTags(n.tags) } : {}),
    ...(n.f && typeof n.f === 'object' ? { f: cleanFields(n.f) } : {}),
    ...(Array.isArray(n.acts) && n.acts.length ? { acts: cleanActs(n.acts) } : {}),
    // one: 칸을 본문 하나로 합친 양식 노트 (form.js). old: 합치기 전 원래 내용
    ...(n.one ? { one: 1 } : {}),
    ...(n.old && typeof n.old === 'object' ? { old: { body: str(n.old.body, BODY_MAX), f: cleanFields(n.old.f || {}), acts: cleanActs(Array.isArray(n.old.acts) ? n.old.acts : []) } } : {}),
    // 서식 있는 내용 (화면에 넣을 때 rich.js 의 sanitizeHtml 로 다시 거릅니다)
    ...(typeof n.html === 'string' && n.html.trim() && n.html.length <= 900000 ? { html: n.html.replace(/<(script|iframe|object|embed)\b[\s\S]*?(<\/\1>|$)/gi, '') } : {}),
  };
}

// 노트 종류마다 적는 칸 [키, 모양] — date 날짜, text 한 줄, area 여러 줄, tag 한 줄(목록에서 골라 거르기)
// 기도제목은 상태·이력이 있어 pray 로 따로 둡니다.
export const NOTE_FIELDS = {
  sermon: [['date', 'date'], ['speaker', 'tag'], ['place', 'tag'], ['series', 'text'], ['apply', 'area']],
  qt: [['date', 'date'], ['observe', 'area'], ['apply', 'area'], ['prayLine', 'area']],
  family: [['date', 'date'], ['leader', 'tag'], ['people', 'text'], ['hymn', 'text'], ['share', 'area']],
  study: [['date', 'date'], ['group', 'tag'], ['leader', 'tag'], ['lesson', 'text'], ['questions', 'area']],
  // 회의: 언제·어디·누가 → 안건(위) → 논의(본문) → 결정 사항 · 할 일(acts) · 다음 회의
  meeting: [['date', 'date'], ['time', 'time'], ['mtype', 'tag'], ['place', 'tag'], ['leader', 'tag'], ['scribe', 'text'], ['people', 'text'], ['absent', 'text'], ['next', 'date'], ['agenda', 'top'], ['decide', 'area']],
};
const FIELD_KINDS = Object.fromEntries(Object.values(NOTE_FIELDS).flat());
export const fieldsOf = nb => NOTE_FIELDS[nb] || [];
/** 아는 칸만, 알맞은 길이로 (노트북을 바꿔도 적은 것은 남겨 둡니다) */
export function cleanFields(f) {
  const out = {};
  for (const [k, kind] of Object.entries(FIELD_KINDS)) {
    const long = kind === 'area' || kind === 'top';
    const v = typeof f[k] === 'string' ? f[k].slice(0, long ? 4000 : 200) : '';
    if (kind === 'date' ? isDay(v) : kind === 'time' ? /^\d{2}:\d{2}$/.test(v) : v.trim()) out[k] = long ? v : v.trim();
  }
  return out;
}
/** 노트의 날짜: 적은 날짜, 없으면 만든 날 */
export const noteDay = n => n.f?.date || new Date(n.created || n.updated || Date.now()).toISOString().slice(0, 10);
/** 목록에서 거를 때 쓰는 값 (기도 대상은 pray.who) */
export const tagOf = (n, k) => (k === 'who' ? n.pray?.who : n.f?.[k]) || '';
export const tagKeys = nb => (nb === 'prayer' ? ['who'] : fieldsOf(nb).filter(([, kind]) => kind === 'tag').map(([k]) => k));
/** 그 노트북의 연도·태그 값들 (많이 쓴 것부터) */
export function nbStats(list, nb) {
  const years = new Set(), tags = {};
  for (const n of list) {
    years.add(nb === 'prayer' ? prayYear(n) : Number(noteDay(n).slice(0, 4)));
    for (const k of tagKeys(nb)) { const v = tagOf(n, k); if (v) ((tags[k] ||= {})[v] = (tags[k][v] || 0) + 1); }
  }
  return { years: [...years].sort((a, b) => b - a), tags: Object.fromEntries(Object.entries(tags).map(([k, c]) => [k, Object.keys(c).sort((a, b) => c[b] - c[a])])) };
}

// 기도제목 노트: 연도·대상·응답·이력  pray = { year, who, on(응답한 날), answer(응답 내용), log: [{ d, x }] }
export const PRAY_STATUS = ['praying', 'answered', 'closed'];
const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
export function cleanPray(p) {
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const year = Number.isInteger(p?.year) && p.year >= 1900 && p.year <= 2200 ? p.year : null;
  const log = (Array.isArray(p?.log) ? p.log : []).filter(e => e && isDay(e.d) && typeof e.x === 'string' && e.x.trim())
    .map(e => ({ d: e.d, x: e.x.slice(0, 500) })).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).slice(-200);
  // 기도한 횟수: { 날짜: 그날 몇 번 } (최근 3년만)
  const cnt = {};
  const days = p?.cnt && typeof p.cnt === 'object' ? Object.keys(p.cnt).filter(isDay).sort().slice(-1100) : [];
  for (const d of days) { const n = Math.min(99, Math.floor(Number(p.cnt[d]))); if (n > 0) cnt[d] = n; }
  return { year, who: str(p?.who, 60).trim(), on: isDay(p?.on) ? p.on : '', answer: str(p?.answer, 4000), log, ...(Object.keys(cnt).length ? { cnt } : {}) };
}
/** 「기도했어요」: 그날 횟수 +1 → 그날 몇 번째인지 */
export function addPrayed(n, day) {
  n.pray = cleanPray(n.pray);
  const cnt = (n.pray.cnt ||= {});
  cnt[day] = Math.min(99, (cnt[day] || 0) + 1);
  return cnt[day];
}
/** 기도 횟수: 전체·이번 주(주일부터)·이번 달·마지막으로 기도한 날 */
export function prayTally(n, now) {
  const cnt = n.pray?.cnt || {}, ds = Object.keys(cnt).sort();
  const d0 = new Date(now + 'T12:00:00Z'), wk = new Date(d0 - d0.getUTCDay() * 864e5).toISOString().slice(0, 10), mo = now.slice(0, 8);
  let total = 0, week = 0, month = 0;
  for (const d of ds) { total += cnt[d]; if (d >= wk && d <= now) week += cnt[d]; if (d.startsWith(mo)) month += cnt[d]; }
  return { total, week, month, last: ds.at(-1) || '', today: cnt[now] || 0 };
}
/** 여러 기도제목을 합친 날짜별 횟수 { 날짜: 횟수 } */
export function prayDays(list) {
  const out = {};
  for (const n of list) for (const [d, c] of Object.entries(n.pray?.cnt || {})) out[d] = (out[d] || 0) + c;
  return out;
}
/** 기도제목 노트의 연도 (적지 않았으면 만든 해) */
export const prayYear = n => n.pray?.year || new Date(n.created || n.updated || Date.now()).getFullYear();
/** 상태를 바꾸면 이력에 한 줄 남깁니다 */
export function setPrayStatus(n, status, day, label) {
  if (n.status === status) return n;
  n.status = status;
  n.pray = cleanPray(n.pray);
  if (status === 'answered' && !n.pray.on) n.pray.on = day;
  n.pray.log.push({ d: day, x: label });
  return n;
}
/** 기도제목 모아보기: 연도별·상태별 개수, 기도 대상 목록 */
export function prayStats(list) {
  const years = {}, who = {}, st = { praying: 0, answered: 0, closed: 0 };
  for (const n of list) {
    const y = prayYear(n); years[y] = (years[y] || 0) + 1;
    if (n.pray?.who) who[n.pray.who] = (who[n.pray.who] || 0) + 1;
    st[n.status || 'praying']++;
  }
  return { years: Object.keys(years).map(Number).sort((a, b) => b - a), who: Object.keys(who).sort((a, b) => who[b] - who[a]), st };
}

/** 이 기기 노트와 계정 노트 합치기: 노트마다 나중에 고친 것 (지운 것도 남겨 두어 다른 기기에서 지워지게) */
export function mergeNotes(a = {}, b = {}) {
  const out = { ...a };
  for (const [id, n] of Object.entries(b)) if (!out[id] || (n.updated || 0) > (out[id].updated || 0)) out[id] = n;
  return out;
}

const covers = (r, book, chapter, verse) => r.book === book && r.chapter === chapter && (!r.verse || verse === undefined || (verse >= r.verse && verse <= (r.to || r.verse)));

/** 그 장에서 노트가 걸린 절 { 절: [노트] } (장 전체에 건 노트는 0) */
export function notesIn(notes, book, chapter) {
  const out = {};
  for (const n of Object.values(notes)) {
    if (n.deleted) continue;
    for (const r of n.refs) if (r.book === book && r.chapter === chapter) {
      for (let v = r.verse || 0; v <= (r.to || r.verse || 0); v++) (out[v] ||= []).includes(n) || out[v].push(n);
    }
  }
  return out;
}

/** 노트 목록: 노트북·구절·낱말로 거르고 고정·최근 순 */
// 말씀 검색용 낱말: 책 이름(한·영·스), 줄임말, 「요 3:16」「요3:16」
const refWords = r => { const b = BOOKS[r.book]; if (!b) return []; const cv = r.chapter + (r.verse ? ':' + r.verse : ''); return [b[0], b[1], b[2], b[4], b[5], `${b[4]} ${cv}`, `${b[4]}${cv}`, `${b[0]} ${r.chapter}장`, `${b[1]} ${cv}`]; };
export function listNotes(notes, { nb = '', ref = null, q = '', year = 0, who = '', status = '', tags = {}, book = null, since = '', tag = '', archived = false } = {}) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const want = Object.entries({ ...tags, ...(who ? { who } : {}) }).filter(([, v]) => v);
  const text = n => [n.title, n.body, ...Object.values(n.f || {}), ...(n.acts || []).flatMap(a => [a.x, a.who]), ...(n.pray ? [n.pray.who, n.pray.answer, ...n.pray.log.map(e => e.x)] : []), ...(n.refs || []).flatMap(refWords), ...(n.tags || []).map(x => '#' + x)].join('\n').toLowerCase();
  const dated = Boolean(fieldsOf(nb).length);
  return Object.values(notes).filter(n => !n.deleted && Boolean(n.archived) === Boolean(archived) && (!nb || n.nb === nb)
    && (!ref || n.refs.some(r => covers(r, ref.book, ref.chapter, ref.verse ?? undefined)))
    && (!year || (n.nb === 'prayer' ? prayYear(n) : Number(noteDay(n).slice(0, 4))) === year)
    && want.every(([k, v]) => tagOf(n, k) === v) && (!status || (n.status || 'praying') === status)
    && (book === null || n.refs.some(r => r.book === book)) && (!since || noteDay(n) >= since) && (!tag || (n.tags || []).includes(tag))
    && words.every(w => text(n).includes(w)))
    // 날짜 칸이 있는 노트북(설교·QT 등)은 그 날짜 순, 나머지는 고친 순
    .sort(nb === 'prayer' ? (a, b) => ((a.status || 'praying') === 'praying' ? 0 : 1) - ((b.status || 'praying') === 'praying' ? 0 : 1) || (b.created || 0) - (a.created || 0)
      : (a, b) => (dated ? noteDay(b).localeCompare(noteDay(a)) : 0) || b.updated - a.updated);
}

// ── 회의 노트: 할 일(액션 아이템) acts = [{ id, x 할 일, who 담당, due 기한, done 마친 날 }]
export function cleanActs(list) {
  const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return list.filter(a => a && str(a.x, 300)).slice(0, 100).map(a => ({
    id: typeof a.id === 'string' && /^[a-z0-9]{3,20}$/.test(a.id) ? a.id : newId(), x: str(a.x, 300), who: str(a.who, 60),
    due: isDay(a.due) ? a.due : '', done: isDay(a.done) ? a.done : '',
    ...(typeof a.from === 'string' && /^[a-z0-9]{4,30}$/.test(a.from) ? { from: a.from } : {}) }));
}
export const actsDone = n => { const a = n.acts || []; return { done: a.filter(x => x.done).length, total: a.length }; };
/** 같은 회의(mtype)의 지난 노트들에서 아직 못 끝낸 할 일 (이 노트에 이미 가져온 것은 빼고) */
export function carryActs(notes, me) {
  const kind = me.f?.mtype || '', day = noteDay(me), have = new Set((me.acts || []).map(a => a.from || a.id));
  const prev = Object.values(notes).filter(n => !n.deleted && n.nb === 'meeting' && n.id !== me.id && (n.f?.mtype || '') === kind && noteDay(n) <= day)
    .sort((a, b) => noteDay(b).localeCompare(noteDay(a)) || b.updated - a.updated)[0];
  return prev ? (prev.acts || []).filter(a => !a.done && !have.has(a.from || a.id)).map(a => ({ ...a, from: a.from || a.id, id: newId() })) : [];
}
/** 회의록을 글로 (공유·복사용). n.body 는 본문 하나로 합친 글 */
export function meetingText(n, t, refLabel) {
  return ['📋 ' + (n.title || t('nb_meeting')), n.refs?.length ? `${t('refs_meeting')}: ${n.refs.map(refLabel).join(', ')}` : '', '', n.body || ''].filter((x, i) => x || i === 2).join('\n').trim();
}

/** 쓰고 있는 노트북 (기본 다섯 + 직접 만든 것) */
export const notebooksOf = notes => [...new Set([...NOTEBOOKS, ...Object.values(notes).filter(n => !n.deleted).map(n => n.nb)])];

/** 고른 절들 → 이어지는 묶음 [{ book, chapter, verse, to }] */
export function rangesOf(ref, verses) {
  const out = [];
  for (const v of [...verses].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && v === (last.to || last.verse) + 1) last.to = v;
    else out.push({ book: ref.book, chapter: ref.chapter, verse: v });
  }
  return out;
}

// ── 낱말 뜻·단어장
//  state.words = [{ w: 낱말, m: 뜻, s: 출처, book, chapter, verse, x: 본문, memo, t }]  최근 것이 앞
import { GLOSSARY } from './glossary.js';
export const MAX_WORDS = 1000;
const hangul = t => String(t || '').replace(/[^가-힣]/g, '');
const RARE = ['객', '보수', '기업', '박사', '소제', '전제', '요제', '거제', '에바', '스아', '구속', '권고'];
const TAIL = /^(|은|는|이|가|을|를|의|에|와|과|도|로|으로|들|들이|들을|하다|하리라|하시고|하시며|하사|하였|함|하여|하는|하신|하며|하고)$/;

/** 풀이집에서 찾기: 어절의 앞부분으로 (흔한 짧은 앞부분은 뒤에 토씨만 올 때만) → [[앞부분, 기본형, 뜻, 짧은 뜻]] */
export function glossOf(token) {
  const t = hangul(token);
  return GLOSSARY.filter(g => g[0].split('|').some(k => t.startsWith(k) && (!RARE.includes(k) || TAIL.test(t.slice(k.length)))));
}

/** 어절 → 사전에서 찾아볼 꼴: 토씨를 떼고 '…하다' 꼴도 */
export function candidates(token) {
  const t = hangul(token);
  if (!t) return [String(token || '').replace(/[^\p{L}'-]/gu, '').toLowerCase()].filter(Boolean);
  const out = [];
  const verb = /^(.+?)(하|한|할|함|해|했|히)/.exec(t);
  const josa = /(들)?(으로부터|에게서|께서는|께서|에게|에서|으로|까지|부터|처럼|보다|이라|이니|이요|은|는|이|가|을|를|의|에|와|과|도|로|만|여)$/;
  if (verb) out.push(verb[1] + '하다');
  if (josa.test(t) && t.replace(josa, '')) out.push(t.replace(josa, ''));
  out.push(t);
  if (verb && verb[1].length >= 2) out.push(verb[1]);
  return [...new Set(out)].slice(0, 4);
}

const sameWord = (a, b) => a.w === b.w && a.m === b.m && a.book === b.book && a.chapter === b.chapter && a.verse === b.verse;
export function addWord(words, entry, now = Date.now()) {
  const i = words.findIndex(w => sameWord(w, entry));
  if (i >= 0) words.splice(i, 1);
  words.unshift({ ...entry, t: now });
  if (words.length > MAX_WORDS) words.length = MAX_WORDS;
}
export const hasWord = (words, entry) => words.some(w => sameWord(w, entry));
/** 단어장 목록: 낱말·권·기간으로 거르고, 최신순 · 성경 순서 · 가나다순 */
export function listWords(words, { q = '', book = null, since = 0, sort = 'date' } = {}, lang = 'ko') {
  const find = q.trim().toLowerCase();
  const place = w => (w.book === undefined ? Infinity : w.book * 1e6 + (w.chapter || 0) * 1e3 + (w.verse || 0));
  const out = words.filter(w => (!find || `${w.w}\n${w.m}\n${w.memo || ''}\n${w.x || ''}`.toLowerCase().includes(find))
    && (book === null || w.book === book) && (!since || (w.t || 0) >= since));
  if (sort === 'bible') out.sort((a, b) => place(a) - place(b) || 0);
  else if (sort === 'abc') out.sort((a, b) => a.w.localeCompare(b.w, lang));
  else out.sort((a, b) => (b.t || 0) - (a.t || 0));
  return out;
}

export function cleanWords(list) {
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  return (Array.isArray(list) ? list : []).filter(w => w && str(w.w, 40).trim()).map(w => {
    const r = cleanRef({ book: w.book, chapter: w.chapter, verse: w.verse });
    return { w: str(w.w, 40).trim(), m: str(w.m, 600), s: str(w.s, 80), ...(r?.verse ? { book: r.book, chapter: r.chapter, verse: r.verse } : {}), x: str(w.x, 300), memo: str(w.memo, 1000), t: Number.isFinite(w.t) ? w.t : 0 };
  }).slice(0, MAX_WORDS);
}

export function mergeWords(a = [], b = []) {
  const out = [...a];
  for (const w of b) if (!hasWord(out, w)) out.push(w);
  return out.sort((x, y) => y.t - x.t).slice(0, MAX_WORDS);
}

// ── 오늘의 말씀으로 고른 구절  state.myVerses = [{ d: 'YYYY-MM-DD', book, chapter, verse, to }]  최근 것이 앞, 하루 하나
export function cleanMyVerses(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(x => {
    if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.d)) || seen.has(x.d)) return false;
    const r = cleanRef(x);
    if (!r?.verse) return false;
    seen.add(x.d);
    return true;
  }).map(x => ({ d: x.d, ...cleanRef(x) })).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 400);
}
export function setMyVerse(list, d, r) { return cleanMyVerses([{ d, book: r.book, chapter: r.chapter, verse: r.verse, to: r.to || null }, ...list.filter(x => x.d !== d)]); }
export const mergeMyVerses = (a = [], b = []) => cleanMyVerses([...a, ...b.filter(x => !a.some(y => y.d === x.d))]);

// ── 노트북마다 맞는 정렬·묶음 (설교는 설교자·시리즈, 회의는 회의 종류, 기도는 상태·대상 …)
export const NOTE_SORTS = ['date', 'old', 'updated', 'title', 'bible'];
const GROUPS = {
  sermon: ['month', 'speaker', 'series', 'book'], qt: ['month', 'book'], prayer: ['status', 'who', 'year'],
  meeting: ['month', 'mtype'], family: ['month', 'leader'], study: ['group', 'lesson', 'month'],
};
/** 그 노트북에서 고를 수 있는 묶음 ('' = 묶지 않음) */
// 'day' = 같은 날짜끼리 (노트가 GROUP_DAY_MAX 개보다 많으면 연·월별)
export const noteGroups = nb => ['', 'day', ...(GROUPS[nb] || ['month', 'book'])];
/** 처음 보는 노트북의 기본 정렬·묶음 */
export const noteViewDefault = nb => ({ sort: nb === 'prayer' ? 'status' : nb === 'memo' || !GROUPS[nb] ? 'updated' : 'date',
  group: { study: 'group', prayer: '' }[nb] ?? 'day' });
const firstBook = n => (n.refs?.length ? Math.min(...n.refs.map(r => r.book)) : 999);
const firstRef = n => (n.refs?.length ? n.refs.reduce((a, r) => (r.book * 1e6 + r.chapter * 1e3 + (r.verse || 0) < a ? r.book * 1e6 + r.chapter * 1e3 + (r.verse || 0) : a), Infinity) : Infinity);
const live = n => (n.status || 'praying') === 'praying' ? 0 : 1;
/** 정렬: date 최근 날짜 · old 오래된 날짜 · updated 고친 순 · title 제목 가나다 · bible 성경 순서 · status 기도 중 먼저 */
export function sortNotes(list, sort, lang = 'ko') {
  const day = (a, b) => noteDay(b).localeCompare(noteDay(a)) || b.updated - a.updated;
  const cmp = {
    date: day, old: (a, b) => -day(a, b), updated: (a, b) => b.updated - a.updated,
    title: (a, b) => (a.title || '￿').localeCompare(b.title || '￿', lang) || day(a, b),
    bible: (a, b) => firstRef(a) - firstRef(b) || day(a, b),
    status: (a, b) => live(a) - live(b) || (b.created || 0) - (a.created || 0),
  }[sort] || day;
  return [...list].sort(cmp);
}
/** 묶음 열쇠: month 'YYYY-MM' · book 책 번호 · year · status · 칸 값 ('' = 없음) */
export function groupKey(n, group) {
  if (group === 'day') return noteDay(n);
  if (group === 'month') return noteDay(n).slice(0, 7);
  if (group === 'year') return String(n.nb === 'prayer' ? prayYear(n) : noteDay(n).slice(0, 4));
  if (group === 'book') return n.refs?.length ? String(firstBook(n)) : '';
  if (group === 'status') return n.status || 'praying';
  if (group === 'nb') return n.nb;
  return tagOf(n, group).trim();
}
/** 정렬한 목록을 묶음으로 → [{ key, items }] (묶음 순서: 날짜는 정렬 방향대로, 성경은 책 순서, 상태는 정한 순서, 그 밖은 많은 것부터, 「없음」은 끝) */
export function groupNotes(list, group, sort = 'date', lang = 'ko') {
  if (!group) return [{ key: null, items: list }];
  if (group === 'day' && list.length > GROUP_DAY_MAX) group = 'month';
  const map = new Map();
  for (const n of list) { const k = groupKey(n, group); if (!map.has(k)) map.set(k, []); map.get(k).push(n); }
  const out = [...map].map(([key, items]) => ({ key, items }));
  const dated = group === 'day' || group === 'month' || group === 'year';
  const order = group === 'status' ? ['praying', 'answered', 'closed'] : null;
  return out.sort((a, b) => (a.key === '') - (b.key === '')
    || (dated ? (sort === 'old' ? a.key.localeCompare(b.key) : b.key.localeCompare(a.key))
      : group === 'book' ? Number(a.key) - Number(b.key)
        : order ? order.indexOf(a.key) - order.indexOf(b.key)
          : b.items.length - a.items.length || a.key.localeCompare(b.key, lang)));
}

/** 보관 / 꺼내기 (day = 보관한 날, '' 이면 꺼내기) */
export const setArchived = (n, day) => { const c = { ...n }; if (day) c.archived = day; else delete c.archived; return c; };
