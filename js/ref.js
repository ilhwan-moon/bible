// 한 줄 성경 찾기: 「마 8:23」「마태 8 23」「마태복음 8장 23절」「Matt 8:23」「Mateo 8:23」「ㅁㅌ」
import { BOOKS } from './books.js';

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const chosung = s => [...s].map(c => {
  const n = c.charCodeAt(0) - 0xac00;
  return n >= 0 && n <= 11171 ? CHO[Math.floor(n / 588)] : c;
}).join('');

/** 소문자, 스페인어 악센트 제거(한글은 그대로), 공백·마침표 제거 */
export const key = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC').toLowerCase()
  .replace(/^\s*(iii|ii|i)\s+/, (_, r) => r.length).replace(/[\s.]/g, '');

const INDEX = BOOKS.map(b => {
  const names = [b[0], b[1], b[2]].map(key);
  const short = [b[4], ...b[5].split(' ')].map(key);
  return { names, short, cho: [chosung(b[0]), chosung(b[4])] };
});

/** 입력한 책 이름에 맞는 책 번호 목록 (정확히 맞는 것이 있으면 그것만) */
export function matchBooks(text) {
  const q = key(text);
  if (!q) return [];
  const pick = test => INDEX.flatMap((b, i) => (test(b) ? [i] : []));
  if (/^[123]?[ㄱ-ㅎ]+$/.test(q)) {
    const exact = pick(b => b.cho.includes(q));
    return exact.length ? exact : pick(b => b.cho[0].startsWith(q));
  }
  const exact = pick(b => b.names.includes(q) || b.short.includes(q));
  return exact.length ? exact : pick(b => b.names.some(n => n.startsWith(q)));
}

// ── 글 속 말씀 찾기: 「요 3:16」「요한복음 3장 16-18절」「시 23편」「John 3:16」「1 Cor 13:4-7」
//  책 이름이 정확히 맞고(줄임말 포함) 장:절 또는 「장·편」이 있을 때만 말씀으로 봅니다 (「2026년 12월」 같은 글은 건너뜀)
const exactBook = name => { const q = key(name); return q ? INDEX.findIndex(b => b.names.includes(q) || b.short.includes(q)) : -1; };
const SCAN = /(?<![\p{L}\d])((?:[123]\s?)?\p{L}[\p{L}.]{0,15}?)\s?(\d{1,3})(?:\s*(장|편)\s*(?:(\d{1,3})\s*절?)?|\s*:\s*(\d{1,3}))(?:\s*[-~–]\s*(\d{1,3})(?!\s*[:장편])\s*절?)?/gu;
/** → [{ start, end, text, ref: { book, chapter, verse, to? } }] */
export function findRefs(text) {
  const out = [];
  for (const m of String(text || '').matchAll(SCAN)) {
    const book = exactBook(m[1]);
    if (book < 0) continue;
    const chapter = Number(m[2]), verse = Number(m[4] || m[5]) || null, to = Number(m[6]) || null;
    if (chapter < 1 || chapter > BOOKS[book][3] || (verse && verse > 176)) continue;
    const t = m[0].trimEnd();
    out.push({ start: m.index, end: m.index + t.length, text: t, ref: { book, chapter, verse, ...(verse && to > verse ? { to } : {}) } });
  }
  return out;
}

const PATTERN = /^\s*((?:[123]\s*)?[^\d:]+?)\s*(?:(\d+)\s*(?:장|편)?(?:\s*[:.,]\s*|\s+|(?=$|[-~–]))(?:(\d+)\s*절?)?(?:\s*[-~–]\s*(\d+)\s*[절장편]?)?)?\s*$/;

/** → [{book, chapter|null, verse|null}] 후보. 맞는 것이 없으면 [] */
export function parseRef(input) {
  const m = PATTERN.exec(String(input).normalize('NFC'));
  if (!m) return [];
  return matchBooks(m[1]).flatMap(book => {
    let chapter = m[2] ? Number(m[2]) : null;
    let verse = m[3] ? Number(m[3]) : null;
    const count = BOOKS[book][3];
    if (count === 1 && chapter && !verse && chapter > 1) { verse = chapter; chapter = 1; } // 「유 5」 = 유다서 5절
    if (chapter !== null && (chapter < 1 || chapter > count)) return [];
    if (verse !== null && (verse < 1 || verse > 176)) return [];
    return [{ book, chapter, verse }];
  });
}

/** 절까지 적은 말씀 하나: 「요 3:16-18」「요 3 16」「John 3:16」 → { book, chapter, verse, to? } 또는 null */
export function verseRef(input) {
  const s = String(input).normalize('NFC').trim();
  const found = findRefs(s)[0]?.ref;
  if (found?.verse) return found;
  const [r] = parseRef(s);
  if (!r?.chapter || !r.verse) return null;
  const to = Number(/[-~–]\s*(\d{1,3})\s*절?$/.exec(s)?.[1]);
  return { ...r, ...(to > r.verse ? { to } : {}) };
}

/** 교회 묵상 일정표 한 칸: 「호세아 14장 / 요엘 1장」「시편 37장」「(복습/묵상)」 */
export function parsePlanEntry(text) {
  if (/^\s*\(/.test(text)) return [];
  return String(text).split('/').flatMap(part => {
    const m = /^\s*(.+?)\s*(\d+)(?:\s*[-~]\s*(\d+))?\s*[장편]\s*$/.exec(part);
    if (!m) return [];
    const [book] = matchBooks(m[1]);
    if (book === undefined) return [];
    const from = Number(m[2]), to = Math.min(Number(m[3] || from), BOOKS[book][3]);
    return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({ book, chapter: from + i, verse: null }));
  });
}
