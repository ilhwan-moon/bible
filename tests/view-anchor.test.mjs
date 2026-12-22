import test from 'node:test';
import assert from 'node:assert/strict';
import { anchorLine, anchorVerse, spotOf } from '../js/view-anchor.js';

const rows = (h, n, off = 0) => Array.from({ length: n }, (_, i) => ({ v: i + 1, top: off + i * h, bottom: off + (i + 1) * h }));

test('기준선이 걸친 절을 고른다', () => {
  assert.equal(anchorVerse(rows(100, 10, -250), 200), 5); // 절5: 150~250
});
test('확대율이 달라도 같은 절 (높이 2배, 같은 지점)', () => {
  assert.equal(anchorVerse(rows(50, 20, -125), 100), 5);
  assert.equal(anchorVerse(rows(100, 10, -250), 200), 5);
});
test('맨 위면 장 첫머리(0)', () => assert.equal(anchorVerse(rows(100, 5), 50, true), 0));
test('틈에 걸리면 아래 첫 절, 끝을 지나면 마지막 절', () => {
  assert.equal(anchorVerse([{ v: 1, top: 0, bottom: 40 }, { v: 2, top: 60, bottom: 100 }], 50), 2);
  assert.equal(anchorVerse(rows(100, 3, -1000), 200), 3);
});
test('절이 없으면 0', () => assert.equal(anchorVerse([], 100), 0));
test('기준선은 머리글 아래 1/4', () => assert.equal(anchorLine(60, 860), 260));
test('다시 그리기 전 자리: 방금 찾아온 절이 먼저, 없으면 기준선의 절, 맨 위면 없음', () => {
  assert.deepEqual(spotOf(rows(100, 10, -250), 200, false, 7), { v: 7, top: 350 });
  assert.deepEqual(spotOf(rows(100, 10, -250), 200), { v: 5, top: 150 });
  assert.deepEqual(spotOf(rows(100, 10, -250), 200, false, 1, 800), { v: 5, top: 150 }); // 찾아온 절을 지나쳐 갔으면 지금 보는 절
  assert.equal(spotOf(rows(100, 10), 200, true), null);
  assert.equal(spotOf([], 200), null);
});
