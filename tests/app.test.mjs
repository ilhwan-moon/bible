import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { BOOKS } from '../js/books.js';
import { parsePlanEntry, parseRef, matchBooks } from '../js/ref.js';
import { reconcile } from '../js/sync.js';
import { switchVersions } from '../js/data.js';
import { makeEntry, matches, parseQuery, ranges } from '../js/match.js';

const one = s => parseRef(s)[0];
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('설계의 입력 예시', () => {
  for (const s of ['마 8:23', '마태 8 23', '마태복음 8장 23절', 'Matt 8:23', 'Mateo 8:23']) {
    assert.deepEqual(parseRef(s), [{ book: 39, chapter: 8, verse: 23 }], s);
  }
  assert.deepEqual(parseRef('ㅁㅌ'), [{ book: 39, chapter: null, verse: null }]);
});

test('그 밖의 입력', () => {
  assert.deepEqual(one('고전13:4'), { book: 45, chapter: 13, verse: 4 });
  assert.deepEqual(one('1 Cor 13'), { book: 45, chapter: 13, verse: null });
  assert.deepEqual(one('I Juan 1:9'), { book: 61, chapter: 1, verse: 9 });
  assert.deepEqual(one('시 119:9-11'), { book: 18, chapter: 119, verse: 9 });
  assert.deepEqual(one('시편 23편'), { book: 18, chapter: 23, verse: null });
  assert.deepEqual(one('요한일서 1장 9절'), { book: 61, chapter: 1, verse: 9 });
  assert.deepEqual(one('génesis 1'), { book: 0, chapter: 1, verse: null });
  assert.deepEqual(one('유 5'), { book: 64, chapter: 1, verse: 5 });
  assert.deepEqual(one('요 3:16'), { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(parseRef('마 99'), []);
  assert.deepEqual(parseRef('없는책 1'), []);
  assert.deepEqual(parseRef(''), []);
});

test('모든 책은 이름과 약자로 찾힌다', () => {
  BOOKS.forEach((b, i) => { for (const n of [b[0], b[1], b[2], b[4]]) assert.deepEqual(matchBooks(n), [i], n); });
});

test('교회 묵상 일정표', () => {
  assert.deepEqual(parsePlanEntry('호세아 14장 / 요엘 1장').map(r => [r.book, r.chapter]), [[27, 14], [28, 1]]);
  assert.deepEqual(parsePlanEntry('호세아 12-13장').map(r => r.chapter), [12, 13]);
  assert.deepEqual(parsePlanEntry('(복습/묵상)'), []);
});

test('검색 규칙', () => {
  const ko = makeEntry('하나님이 세상을 이처럼 사랑하사', 'ko');
  assert.ok(matches(ko, parseQuery('이처럼사랑', 'ko')));
  assert.ok(matches(ko, parseQuery('사랑 하나님', 'ko')));
  assert.ok(!matches(ko, parseQuery('사랑 믿음', 'ko')));
  assert.ok(!matches(ko, parseQuery('"이처럼사랑"', 'ko')));
  assert.ok(matches(ko, parseQuery('"이처럼 사랑"', 'ko')));
  assert.ok(matches(makeEntry('Porque de tal manera amó Dios', 'es'), parseQuery('AMO dios', 'es')));
  const text = '이처럼 사랑하사';
  assert.deepEqual(ranges(text, parseQuery('이처럼사랑', 'ko'), 'ko').map(([a, b]) => text.slice(a, b)), ['이처럼 사랑']);
});

test('로그인할 때 기록 합치기', () => {
  const mark = chapter => ({ book: 0, chapter, verse: null });
  const local = { updatedAt: 20, marks: [mark(1)], recent: [] };
  const remote = { updatedAt: 10, marks: [mark(2)], recent: [], owner: 'a' };
  assert.deepEqual(reconcile(local, remote, 'a').marks.map(m => m.chapter), [2, 1]); // 새 기기: 계정 기록을 지우지 않음
  assert.deepEqual(reconcile({ ...local, owner: 'a' }, remote, 'a').marks.map(m => m.chapter), [1]); // 같은 기기: 새 것
  assert.deepEqual(reconcile({ ...local, owner: 'b' }, remote, 'a').marks.map(m => m.chapter), [2]);
  assert.deepEqual(reconcile({ ...local, owner: 'b' }, null, 'a').marks, []);
  assert.deepEqual(reconcile(local, null, 'a').marks.map(m => m.chapter), [1]);
});

test('언어를 바꿔도 나란히 보는 번역 수는 그대로', () => {
  assert.deepEqual(switchVersions(['krv', 'web', 'rvr'], 'ko', 'es'), ['rvr', 'web', 'krv']);
  assert.deepEqual(switchVersions(['krv', 'kjv'], 'ko', 'en'), ['web', 'kjv']);
  assert.deepEqual(switchVersions(['kjv', 'krv'], 'ko', 'es'), ['kjv', 'krv']);
});

test('본문 파일: 4개 번역 × 66권, 장 수 일치', () => {
  for (const v of ['krv', 'kjv', 'web', 'rvr']) BOOKS.forEach((b, i) => {
    const chapters = JSON.parse(read(`data/${v}/${i + 1}.json`));
    assert.equal(chapters.length, b[3], `${v} ${b[1]}`);
    assert.ok(chapters.every(c => c.some(Boolean)), `${v} ${b[1]}`);
  });
});

test('화면이 쓰는 id·글·저장 파일이 모두 있다', async () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/id="(\w+)"/g)].map(m => m[1]));
  for (const f of ['app', 'finder', 'search', 'settings']) for (const m of read(`js/${f}.js`).matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(m[1]), `${f}: #${m[1]}`);
  const { T } = await import('../js/i18n.js');
  for (const lang of ['en', 'es']) assert.deepEqual(Object.keys(T[lang]), Object.keys(T.ko));
  for (const m of html.matchAll(/data-(?:t|label)="(\w+)"/g)) assert.ok(T.ko[m[1]], m[1]);
  for (const m of read('sw.js').match(/\[('app'[^\]]*)\]/)[1].matchAll(/'(\w+)'/g)) assert.ok(existsSync(new URL(`../js/${m[1]}.js`, import.meta.url)), m[1]);
});
