import test from 'node:test';
import assert from 'node:assert/strict';
import { passageFromSearch } from './js/deep-link.js';

test('MyHome에서 보낸 장·절 링크를 읽기 위치로 해석한다', () => {
  assert.deepEqual(passageFromSearch('?view=read&book=42&chapter=3&verse=16'), { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(passageFromSearch('?book=42&chapter=3'), { book: 42, chapter: 3, verse: 1 });
});

test('잘못된 링크는 기존 읽기 위치를 바꾸지 않는다', () => {
  assert.equal(passageFromSearch('?book=42&chapter=999'), null);
  assert.equal(passageFromSearch('?book=-1&chapter=1'), null);
  assert.equal(passageFromSearch('?chapter=1'), null);
  assert.equal(passageFromSearch('?view=today'), null);
});
