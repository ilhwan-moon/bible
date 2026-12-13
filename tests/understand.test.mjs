import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { backgroundFor, contextOf, genreTip, relatedFromTopics } from '../js/understand.js';

const verses = ['a', 'b', 'c', 'd', 'e', 'f'];
test('문맥: 고른 절 앞뒤 2절, 고른 절 제외, 경계', () => {
  assert.deepEqual(contextOf(verses, [3]), { before: [{ n: 1, text: 'a' }, { n: 2, text: 'b' }], after: [{ n: 4, text: 'd' }, { n: 5, text: 'e' }] });
  assert.deepEqual(contextOf(verses, [1]).before, []);
  assert.deepEqual(contextOf(verses, [6]).after, []);
  assert.deepEqual(contextOf(verses, [3, 4]).after.map(v => v.n), [5, 6]);
  assert.deepEqual(contextOf(verses, [99]), { before: [], after: [] });
  assert.deepEqual(contextOf(verses, []), { before: [], after: [] });
});
test('관련 구절: 같은 주제만, 고른 구절 제외, 중복·개수 제한', () => {
  const cat = [{ title: ['가', 'A', 'a'], refs: [{ book: 1, chapter: 2, verse: 3 }, { book: 4, chapter: 5, verse: 6, to: 8 }, { book: 4, chapter: 5, verse: 6, to: 8 }] }, { title: ['나', 'B', 'b'], refs: [{ book: 9, chapter: 9, verse: 9 }] }];
  const r = relatedFromTopics(cat, 1, 2, [3]);
  assert.equal(r.length, 1); assert.equal(r[0].ref.book, 4);
  assert.deepEqual(relatedFromTopics(cat, 1, 2, [4]), []);
  assert.deepEqual(relatedFromTopics(null, 1, 2, [3]), []);
  assert.equal(relatedFromTopics(cat, 4, 5, [7]).length, 1);
});
test('책 배경: 사람 검토(reviewed:true) 없으면 공개하지 않음', () => {
  const d = { books: { 0: { summary: 'x' }, 1: { summary: 'y', reviewed: false }, 2: { summary: 'z', reviewed: true } } };
  assert.equal(backgroundFor(d, 0), null); assert.equal(backgroundFor(d, 1), null);
  assert.equal(backgroundFor(d, 2).summary, 'z'); assert.equal(backgroundFor(null, 2), null);
});
test('배포 데이터: 검토 안 된 책 배경이 섞이지 않음, 66권 갈래 안내', () => {
  const data = JSON.parse(readFileSync(new URL('../data/guide/background.json', import.meta.url), 'utf8'));
  for (const b of Object.values(data.books)) assert.equal(b.reviewed, true);
  for (let i = 0; i < 66; i++) for (const l of ['ko', 'en', 'es']) assert(genreTip(i, l).length > 10);
});
