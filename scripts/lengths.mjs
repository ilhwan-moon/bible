// 읽기표가 하루 분량을 고르게 나누도록 장마다 길이(개역한글 글자 수, 띄어쓰기 뺌)를 js/lengths.js 로 만듭니다.  node scripts/lengths.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { BOOKS } from '../js/books.js';

const root = new URL('../', import.meta.url);
const rows = BOOKS.map((_, i) => JSON.parse(readFileSync(new URL(`data/krv/${i + 1}.json`, root), 'utf8'))
  .map(verses => verses.join('').replace(/\s/g, '').length));
writeFileSync(new URL('js/lengths.js', root), '// scripts/lengths.mjs 가 만듭니다. 손으로 고치지 마세요.\n// LENGTHS[책][장-1] = 개역한글 글자 수\nexport const LENGTHS = [\n'
  + rows.map(r => '  [' + r.join(',') + '],').join('\n') + '\n];\n');
console.log('chapters', rows.flat().length);
