import test from 'node:test';
import assert from 'node:assert/strict';
import { lastLine, newRefs, pickNotes, resumable } from '../js/note-pick.js';

const N = (id, o = {}) => ({ id, nb: 'qt', title: id, body: '', refs: [], updated: 0, ...o });
const notes = {
  a: N('a', { updated: 5, body: '첫 줄\n마지막 줄' }),
  b: N('b', { updated: 9, refs: [{ book: 42, chapter: 3, verse: 16 }] }),
  c: N('c', { updated: 7 }),
  m: N('m', { nb: 'memo', updated: 99 }),
  d: N('d', { updated: 98, deleted: true }),
  z: N('z', { updated: 97, archived: 1 }),
};

test('고를 노트 순서: 쓰던 노트 → 이 장 → 최근, 메모·지운·보관 노트 빼기', () => {
  const list = pickNotes(notes, { lastId: 'c', book: 42, chapter: 3 });
  assert.deepEqual(list.map(x => [x.n.id, x.why]), [['c', 'last'], ['b', 'here'], ['a', 'recent']]);
  assert.deepEqual(pickNotes(notes, {}).map(x => x.n.id), ['b', 'c', 'a']);
});

test('찾기: 제목·내용 낱말', () => {
  assert.deepEqual(pickNotes(notes, { q: '마지막' }).map(x => x.n.id), ['a']);
  assert.deepEqual(pickNotes(notes, { q: '없는말' }), []);
});

test('마지막 줄, 구절 목록 줄은 건너뜀', () => {
  assert.equal(lastLine(notes.a), '마지막 줄');
  assert.equal(lastLine({ body: '본문\n\n■ 이 설교에 나온 구절\n- 요한복음 3장 16절' }), '본문');
});

test('이어 쓰기 칩: 3일 안, 남아 있는 노트만', () => {
  const now = 10 * 864e5;
  assert.equal(resumable(notes, { id: 'a', at: now - 864e5 }, now)?.id, 'a');
  assert.equal(resumable(notes, { id: 'a', at: now - 4 * 864e5 }, now), null);
  assert.equal(resumable(notes, { id: 'd', at: now }, now), null);
  assert.equal(resumable(notes, { id: 'm', at: now }, now), null);
  assert.equal(resumable(notes, null, now), null);
});

test('이미 연결된 말씀은 다시 연결하지 않음', () => {
  assert.deepEqual(newRefs([{ book: 42, chapter: 3, verse: 16 }], [{ book: 42, chapter: 3, verse: 16 }, { book: 42, chapter: 3, verse: 17 }]), [{ book: 42, chapter: 3, verse: 17 }]);
});
