import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSermonRef } from '../scripts/sermons/ref.mjs';

test('설교 본문 표기를 권·장으로', () => {
  assert.deepEqual(parseSermonRef('요한1서 4:9~10'), [[61, 4, 4, 9]]);
  assert.deepEqual(parseSermonRef('창세기 1:1~2:3'), [[0, 1, 2, 1]]);
  assert.deepEqual(parseSermonRef('마태복음 5~7장'), [[39, 5, 7, 0]]);
  assert.deepEqual(parseSermonRef('요 3:16, 18'), [[42, 3, 3, 16]]);
  assert.deepEqual(parseSermonRef('로마서 8:1-2; 갈라디아서 5:16'), [[44, 8, 8, 1], [47, 5, 5, 16]]);
  assert.deepEqual(parseSermonRef('디도서'), [[55, 1, 3, 0]]);
  assert.deepEqual(parseSermonRef('거듭난 그리스도인의 생활 12'), []);
});
