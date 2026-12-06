// 맥체인 성경 읽기표(1842, 퍼블릭 도메인)를 js/mcheyne.js 로 바꿉니다.  node scripts/mcheyne.mjs
// 원본 목록: scripts/source/mcheyne.json — github.com/willswire/mcheyne App/PlanConstants.swift (Apache-2.0) 에서 옮김
import { readFileSync, writeFileSync } from 'node:fs';
import { BOOKS } from '../js/books.js';
import { matchBooks } from '../js/ref.js';

const root = new URL('../', import.meta.url);
const days = JSON.parse(readFileSync(new URL('scripts/source/mcheyne.json', root), 'utf8'));

/** 「Exodus 11:1-12:21」「Psalms 120-122」「Jeremiah 36,45」 → [책, 장, 시작 절|0, 끝 절|0] */
function parse(text) {
  const m = /^(.+?) (\d.*)$/.exec(text);
  const [book] = matchBooks(m[1] === 'Psalms' ? 'Psalm' : m[1]);
  if (book === undefined) throw new Error('book? ' + text);
  const out = [];
  for (const part of m[2].split(',')) {
    let r;
    if ((r = /^(\d+):(\d+)-(\d+):(\d+)$/.exec(part))) {
      const [a, va, b, vb] = r.slice(1).map(Number);
      for (let c = a; c <= b; c++) out.push([book, c, c === a ? va : 0, c === b ? vb : 0]);
    } else if ((r = /^(\d+):(\d+)-(\d+)$/.exec(part))) out.push([book, +r[1], +r[2], +r[3]]);
    else if ((r = /^(\d+)-(\d+)$/.exec(part))) for (let c = +r[1]; c <= +r[2]; c++) out.push([book, c, 0, 0]);
    else if ((r = /^(\d+)$/.exec(part))) out.push([book, +r[1], 0, 0]);
    else throw new Error('range? ' + text);
  }
  for (const [b, c] of out) if (c < 1 || c > BOOKS[b][3]) throw new Error('chapter? ' + text);
  // 장 처음(1절)부터면 시작 절은 적지 않습니다
  return out.map(([b, c, f, t]) => (f === 1 ? [b, c, 0, t] : [b, c, f, t]));
}

const rows = days.map(day => day.flatMap(parse).map(x => (x[2] || x[3] ? x : x.slice(0, 2))));
writeFileSync(new URL('js/mcheyne.js', root), '// scripts/mcheyne.mjs 가 만듭니다. 손으로 고치지 마세요.\n// 맥체인 성경 읽기표 (Robert Murray M\'Cheyne, 1842). MCHEYNE[날-1] = [[책, 장, 시작 절?, 끝 절?], …]\nexport const MCHEYNE = '
  + JSON.stringify(rows).replaceAll('],[[', '],\n[[') + ';\n');
console.log(rows.length, 'days', rows.flat().length, 'readings');
