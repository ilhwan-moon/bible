// 설교 본문 표기 → [[권, 시작 장, 끝 장, 시작 절(없으면 0)], ...]
// 예: 「요한1서 4:9~10」「시편 116:8~15」「창세기 1:1~2:3」「마태복음 5~7장」「요 3:16, 4:1」「디도서」
import { BOOKS } from '../../js/books.js';
import { matchBooks } from '../../js/ref.js';

const SEG = /([1-3]?\s*[가-힣A-Za-z]+(?:[1-3]서)?)?\s*(\d+)?\s*(?:장|편)?\s*(?:[:：.]\s*(\d+)\s*절?)?\s*(?:[-~–]\s*(\d+)\s*(?:[:：.]\s*(\d+))?\s*(?:장|편|절)?)?/;

export function parseSermonRef(text) {
  const out = [];
  let book = null;
  for (const raw of String(text || '').normalize('NFC').replace(/\(.*?\)/g, ' ').split(/[,;/·&]|및|그리고/)) {
    const s = raw.trim(); if (!s) continue;
    const m = SEG.exec(s); if (!m || !m[0].trim()) continue;
    if (m[1]) {
      const hits = matchBooks(m[1].replace(/\s+/g, ''));
      if (hits.length !== 1) { book = null; continue; }
      book = hits[0];
    }
    if (book === null) continue;
    if (!m[1] && !m[3] && out.length && out.at(-1)[3]) continue; // 「요 3:16, 18」의 18은 절
    const max = BOOKS[book][3];
    if (!m[2]) { if (m[1]) out.push([book, 1, max, 0]); continue; } // 권 전체
    let from = Number(m[2]), v = m[3] ? Number(m[3]) : 0, to = from;
    if (m[4]) {
      if (m[5]) to = Number(m[4]);            // 1:1~2:3 → 1–2장
      else if (!m[3]) to = Number(m[4]);       // 5~7장 → 5–7장
    }
    if (max === 1 && !m[3] && from > 1) { v = from; from = to = 1; } // 「유 5」= 유다서 5절
    if (from < 1 || from > max) continue;
    out.push([book, from, Math.min(Math.max(to, from), max), v]);
  }
  return out;
}
