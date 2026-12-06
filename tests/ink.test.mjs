import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDoc, cleanInkBooks, cleanInkPages, fromMyHomeLang, mergeInk, pageKey, pagesOf, parsePageKey, summarize, undoOp } from '../js/ink-model.js';

test('필기 장 열쇠', () => {
  assert.equal(pageKey('ab12', 42, 3), 'ab12_42_3');
  assert.deepEqual(parsePageKey('ab12_42_3'), { nb: 'ab12', book: 42, chapter: 3 });
  assert.equal(parsePageKey('bad'), null);
  assert.equal(fromMyHomeLang('ko-nkjv'), 'krv-kjv');
});

test('필기 요약과 정리', () => {
  const items = [{ k: 's', tool: 'pen', p: [1, 2, 3, 4], d: '2026-12-05' }, { k: 's', tool: 'hl', p: [1, 2, 3, 4], d: '2026-12-04' }, { k: 't', text: 'a', d: '2026-12-05' }, { k: 'i', icon: '⭐' }];
  assert.deepEqual(summarize(items), { counts: { pen: 1, hl: 1, text: 1, icon: 1 }, dates: ['2026-12-04', '2026-12-05'] });
  const doc = cleanDoc({ items: [...items, { k: 't', text: '  ' }, { k: 's', p: [1] }, null, { k: 's', c: 'red;x', p: [0, 0, 1, 1] }] });
  assert.equal(doc.items.length, 5);
  assert.equal(doc.items[4].c, '#22201c');
});

test('성경책 정리와 합치기', () => {
  const books = cleanInkBooks([{ id: 'abcd1', name: ' 내 성경 ', lang: 'x' }, { id: 'X!', name: 'bad' }]);
  assert.equal(books.length, 1);
  assert.equal(books[0].name, '내 성경');
  assert.equal(books[0].lang, 'krv');
  const pages = cleanInkPages({ abcd1_42_3: { dates: ['2026-12-05', 'x'], counts: { pen: 2 }, u: 5 }, abcd1_42_99: { u: 1 }, zzzz9_42_3: { u: 1 } }, books);
  assert.deepEqual(Object.keys(pages), ['abcd1_42_3']);
  assert.deepEqual(pages.abcd1_42_3.dates, ['2026-12-05']);
  const m = mergeInk({ inkBooks: books, inkPages: { k: { u: 1 } } }, { inkBooks: [{ id: 'efgh2' }, books[0]], inkPages: { k: { u: 2 }, j: { u: 1 } } });
  assert.equal(m.inkBooks.length, 2);
  assert.equal(m.inkPages.k.u, 2);
  assert.ok(m.inkPages.j);
  const list = pagesOf({ ...pages, abcd1_43_1: { counts: { pen: 0, hl: 0, text: 0, icon: 0 }, u: 9 } }, 'abcd1');
  assert.equal(list.length, 1);
  assert.equal(list[0].chapter, 3);
});

test('필기 되돌리기와 다시', () => {
  const a = { id: 'a' }, b = { id: 'b' }, items = [a];
  let rev = undoOp(items, { add: [a] });
  assert.deepEqual(items, []);
  rev = undoOp(items, rev);
  assert.deepEqual(items, [a]);
  rev = undoOp(items, { del: [{ it: b, idx: 1 }] }); // 지운 b 되살림
  assert.deepEqual(items, [a, b]);
  undoOp(items, rev);
  assert.deepEqual(items, [a]);
  const t = { x: 1 };
  rev = undoOp([t], { edit: { it: t, before: { x: 0 }, after: { x: 1 } } });
  assert.equal(t.x, 0);
  assert.deepEqual(rev.edit.before, { x: 1 });
});

test('현황 요약: 그해 읽은 장, 구약·신약, 달마다', async () => {
  const { yearRead } = await import('../js/progress-sum.js');
  const r = yearRead({ '2026-01-02': ['0.1', '0.1', '42.3'], '2026-03-01': ['0.1'], '2025-12-31': ['1.1'] }, '2026');
  assert.equal(r.all, 2); assert.equal(r.ot, 1); assert.equal(r.nt, 1);
  assert.equal(r.months[0], 3); assert.equal(r.months[2], 1);
});

test('오늘의 말씀 목록이 모두 성경 책을 가리킴', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/today.js', import.meta.url), 'utf8');
  const codes = /const CODES = '([^']+)'/.exec(src)[1].split(' ');
  assert.equal(codes.length, 66);
  const list = [...src.matchAll(/([1-3]?[a-z]{2,3}) \d+:\d+/g)].map(m => m[1]);
  assert.ok(list.length > 90);
  for (const c of list) assert.ok(codes.includes(c), c);
});
