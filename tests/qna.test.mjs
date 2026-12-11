import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanQna, searchQna } from '../js/qna.js';
import { T } from '../js/i18n.js';

const make = (id, extra = {}) => cleanQna({ id, q: '니고데모는 왜 밤에 왔나요', a: '거듭남을 말씀하셨습니다', by: '김은혜 목사', refs: [{ book: 42, chapter: 3, verse: 2 }], createdAt: 1, updatedAt: 1, ...extra });

test('문답: 질문·답·답한 분이 모두 있어야 하고, 정해진 칸만 남긴다', () => {
  for (const k of ['q', 'a', 'by']) assert.equal(make('abc', { [k]: '  ' }), null);
  assert.deepEqual(Object.keys(make('abc', { uid: 'u1', hist: [] })).sort(), ['a', 'by', 'createdAt', 'd', 'id', 'q', 'refs', 'src', 'updatedAt']);
});

test('문답 검색: 질문·답·답한 분·구절, 여러 낱말 AND, 최근 것부터', () => {
  const list = [make('old'), make('new', { q: '믿음이란', a: '바라는 것들의 실상', by: '이목사', refs: [{ book: 57, chapter: 11, verse: 1 }], createdAt: 2 })];
  const ids = q => searchQna(list, q).map(n => n.id);
  assert.deepEqual(ids(''), ['new', 'old']);
  assert.deepEqual(ids('니고데모'), ['old']);
  assert.deepEqual(ids('실상'), ['new']);
  assert.deepEqual(ids('김은혜'), ['old']);
  assert.deepEqual(ids('요 3:2'), ['old']);
  assert.deepEqual(ids('믿음 거듭남'), []);
});

test('문답: 세 언어에 같은 글, 서비스 워커 설치 목록, 공개 읽기·주인만 쓰기 규칙', () => {
  const keys = l => Object.keys(T[l]).filter(k => k.startsWith('qna')).sort();
  for (const l of ['en', 'es']) assert.deepEqual(keys(l), keys('ko'));
  const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const m of ["'qna'", "'qna-ui'"]) assert.ok(read('sw.js').includes(m));
  const rules = read('firestore.rules').split('match /qna/{id}')[1].split('match /tov/')[0];
  assert.match(rules, /allow read: if true;/);
  assert.match(rules, /allow delete: if owner\(\);/);
  assert.match(rules, /allow create, update: if owner\(\)/);
});
