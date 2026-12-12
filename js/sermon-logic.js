// 설교 노트 + 성경 같이 보기: 화면과 상관없는 계산 (절 묶기, 인용문 만들기, 구절 목록 정리, 설교자 후보)
import { findRefs } from './ref.js';

/** 고른 절 번호 → 이어진 것끼리 묶음 [{ verse, to? }] */
export function verseRanges(nums) {
  const v = [...new Set(nums)].filter(n => n > 0).sort((a, b) => a - b), out = [];
  for (const n of v) {
    const last = out.at(-1);
    if (last && n === (last.to || last.verse) + 1) last.to = n; else out.push({ verse: n });
  }
  return out;
}

/** 「요한복음 3:16–18」 (언어와 상관없이 장:절 표기. 글 속 주소 찾기가 알아보는 형태) */
export const addressText = (bookLabel, chapter, r) => `${bookLabel} ${chapter}:${r.verse}${r.to ? '–' + r.to : ''}`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** 노트에 넣을 html. 이어진 절마다 인용문 하나. addrOnly 면 주소만 한 줄 */
export function insertHtml({ bookLabel, chapter, ranges, verses, version, addrOnly = false }) {
  return ranges.map(r => {
    const addr = `${addressText(bookLabel, chapter, r)} (${version})`;
    if (addrOnly) return `<div>${esc(addr)}</div>`;
    const to = r.to || r.verse;
    const text = verses.slice(r.verse - 1, to).map((x, i) => (to > r.verse ? `${r.verse + i} ` : '') + x).join(' ');
    return `<blockquote>${esc(text)}<br>— ${esc(addr)}</blockquote>`;
  }).join('') + '<div><br></div>';
}

/** 노트 글 → 겹치지 않는 말씀 목록 [{ book, chapter, verse, to? }] (처음 나온 순서) */
export function refsInText(text) {
  const seen = new Set(), out = [];
  for (const f of findRefs(text)) {
    const k = `${f.ref.book}.${f.ref.chapter}.${f.ref.verse || ''}.${f.ref.to || ''}`;
    if (!seen.has(k)) { seen.add(k); out.push(f.ref); }
  }
  return out;
}

export const LIST_HEAD = { ko: '이 설교에 나온 구절', en: 'Verses in this sermon', es: 'Versículos de este sermón' };
export const isListHead = line => new RegExp(`^\\s*■\\s*(${Object.values(LIST_HEAD).join('|')})\\s*$`).test(line);

/**
 * 줄 목록(편집기 한 줄이 한 항목) → 「■ 이 설교에 나온 구절」 항목을 새로 만든 줄 목록.
 * 목록 항목은 맨 끝에 둡니다. 나온 구절이 없으면 항목을 지웁니다. labelOf(ref) → 글자.
 */
export function withVerseList(lines, lang, labelOf) {
  const out = [];
  let skipping = false;
  for (const l of lines) {
    if (isListHead(l)) { skipping = true; continue; }
    if (skipping && /^\s*■/.test(l)) skipping = false;
    if (!skipping) out.push(l);
  }
  const refs = refsInText(out.join('\n'));
  while (out.length && !out.at(-1).trim()) out.pop();
  if (!refs.length) return out;
  return [...out, '', '■ ' + (LIST_HEAD[lang] || LIST_HEAD.ko), ...refs.map(r => '- ' + labelOf(r))];
}

/** 같은 설교자가 다시 나오도록: 설교 노트에 적은 설교자를 많이 쓴 순서로 */
export function recentSpeakers(notes, limit = 4) {
  const count = new Map();
  for (const n of Object.values(notes)) {
    const s = n && !n.deleted && n.nb === 'sermon' && String(n.f?.speaker || '').trim();
    if (s) count.set(s, (count.get(s) || 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([s]) => s);
}

/** 가까이 찾은 구절 목록에 넣기 (같은 것은 앞으로, 최대 n개) */
export function pushRecent(list, r, n = 8) {
  const same = x => x.book === r.book && x.chapter === r.chapter && (x.verse || 0) === (r.verse || 0) && (x.to || 0) === (r.to || 0);
  return [{ book: r.book, chapter: r.chapter, ...(r.verse ? { verse: r.verse } : {}), ...(r.to ? { to: r.to } : {}) }, ...list.filter(x => !same(x))].slice(0, n);
}

/** 빠른 찾기 글자 → { ref } (장·절까지 알면) 또는 { books } (책 후보만) 또는 null */
export function quickFind(input, { verseRef, parseRef }) {
  const q = String(input || '').trim();
  if (!q) return null;
  const v = verseRef(q);
  if (v) return { ref: v };
  const c = parseRef(q);
  if (!c.length) return null;
  if (c.length === 1 && c[0].chapter) return { ref: { book: c[0].book, chapter: c[0].chapter, verse: null } };
  return { books: [...new Set(c.map(x => x.book))], chapter: c[0].chapter || null };
}
