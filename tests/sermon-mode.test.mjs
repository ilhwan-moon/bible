import test from 'node:test';
import assert from 'node:assert/strict';
import { addressText, insertHtml, pushRecent, quickFind, recentSpeakers, refsInText, verseRanges, withVerseList } from '../js/sermon-logic.js';
import { findRefs, parseRef, verseRef } from '../js/ref.js';

const find = q => quickFind(q, { verseRef, parseRef });

test('빠른 찾기: 약어·띄어쓰기·범위·초성', () => {
  assert.deepEqual(find('요3:16').ref, { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(find('롬8:28-30').ref, { book: 44, chapter: 8, verse: 28, to: 30 });
  assert.deepEqual(find('요 3 16').ref, { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(find('요한복음 3장 16절').ref, { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(find('시 23').ref, { book: 18, chapter: 23, verse: null });
  assert.ok(find('ㅇㅎㅂㅇ').books.includes(42));  // 초성
  assert.equal(find('ㅂㅂㅂㅂ'), null);
  assert.equal(find(''), null);
});

test('고른 절 묶기와 주소', () => {
  assert.deepEqual(verseRanges([18, 16, 17, 20]), [{ verse: 16, to: 18 }, { verse: 20 }]);
  assert.equal(addressText('요한복음', 3, { verse: 16, to: 18 }), '요한복음 3:16–18');
});

test('넣은 주소는 글 속 주소 찾기가 알아본다 (링크가 됨)', () => {
  const html = insertHtml({ bookLabel: '요한복음', chapter: 3, ranges: [{ verse: 16, to: 17 }], verses: Array(17).fill('').map((_, i) => `본문${i + 1}`), version: '개역한글' });
  assert.match(html, /<blockquote>16 본문16 17 본문17<br>— 요한복음 3:16–17 \(개역한글\)<\/blockquote>/);
  assert.deepEqual(findRefs('— 요한복음 3:16–17 (개역한글)')[0].ref, { book: 42, chapter: 3, verse: 16, to: 17 });
  assert.equal(insertHtml({ bookLabel: 'John', chapter: 3, ranges: [{ verse: 16 }], verses: [], version: 'WEB', addrOnly: true }), '<div>John 3:16 (WEB)</div><div><br></div>');
  assert.match(insertHtml({ bookLabel: 'a', chapter: 1, ranges: [{ verse: 1 }], verses: ['<b>&'], version: 'v' }), /&lt;b&gt;&amp;/); // 본문 이스케이프
});

test('이 설교에 나온 구절 목록: 중복 없이 맨 끝에, 다시 만들어도 한 번만', () => {
  const lines = ['■ 말씀 내용', '요 3:16 을 읽고', '롬8:28-30', '요 3:16 다시', '', '■ 적용·결단', '순종'];
  const once = withVerseList(lines, 'ko', r => `${r.book}:${r.chapter}:${r.verse}`);
  assert.deepEqual(once.slice(-3), ['■ 이 설교에 나온 구절', '- 42:3:16', '- 44:8:28']);
  const twice = withVerseList(once, 'ko', r => `${r.book}:${r.chapter}:${r.verse}`);
  assert.deepEqual(twice, once);
  assert.deepEqual(withVerseList(['■ 말씀 내용', '아무 말씀 없음'], 'ko', String), ['■ 말씀 내용', '아무 말씀 없음']);
  assert.equal(refsInText('2026년 12월 3:16').length, 0);
});

test('최근 구절·설교자 후보', () => {
  let r = pushRecent([], { book: 42, chapter: 3, verse: 16 });
  r = pushRecent(r, { book: 44, chapter: 8 });
  r = pushRecent(r, { book: 42, chapter: 3, verse: 16 });
  assert.equal(r.length, 2); assert.equal(r[0].book, 42);
  assert.equal(pushRecent(Array.from({ length: 8 }, (_, i) => ({ book: i, chapter: 1 })), { book: 50, chapter: 1 }).length, 8);
  const notes = { a: { nb: 'sermon', f: { speaker: '김목사' } }, b: { nb: 'sermon', f: { speaker: '김목사' } }, c: { nb: 'sermon', f: { speaker: '이목사' } }, d: { nb: 'qt', f: { speaker: '무시' } }, e: { nb: 'sermon', deleted: true } };
  assert.deepEqual(recentSpeakers(notes), ['김목사', '이목사']);
});
