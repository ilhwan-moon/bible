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
