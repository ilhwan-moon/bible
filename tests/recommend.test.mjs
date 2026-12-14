import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { recommendation } from '../js/recommend.js';
import { T } from '../js/i18n.js';
import { readFileSync } from 'node:fs';

const daily = { book: 42, chapter: 3, verse: 16 };
test('묵상 계획을 우선하고 장 전체로 연결한다', () => {
  assert.deepEqual(recommendation('2026-12-10', daily, { plan: [{ book: 18, chapter: 23, from: 1, to: 2 }] }).ref, { book: 18, chapter: 23 });
  assert.equal(recommendation('2026-12-10', daily, { plan: [{ book: 18, chapter: 23, done: true }, { book: 18, chapter: 24, done: false }] }).ref.chapter, 24);
});
test('세 언어 추천 문구와 구절 범위', () => {
  for (const lang of ['ko', 'en', 'es']) for (const key of ['recTitle', 'recPlan', 'recDaily', 'recRead', 'recMemory', 'recSermon', 'recSeparate']) assert.ok(T[lang][key], `${lang}.${key}`);
  const todaySource = readFileSync(new URL('../js/today.js', import.meta.url), 'utf8');
  // 오늘 화면의 「오늘 읽을 말씀」 카드는 뺐습니다(이번 주 읽을 곳과 겹침). 추천 함수와 문구는 남겨 둠
  assert.doesNotMatch(todaySource, /recommendation\(/);
});
test('암송과 영상은 날짜 구절의 관련 근거가 아니라 별도 자료', () => {
  const memory = { entry: { r: ['요한복음 3:16'], v: [] } };
  const sermon = { id: 'abcdefghijk', date: '2026-12-06', sun: true, title: '말씀' };
  const sunday = recommendation('2026-12-06', daily, { memory, sermons: [sermon] });
  assert.equal(sunday.kind, 'daily');
  assert.equal(sunday.memory, memory.entry);
  assert.deepEqual(sunday.ref, daily);
  assert.equal(recommendation('2026-12-10', daily, { sermons: [sermon] }).sermon.id, sermon.id);
  assert.equal(recommendation('2026-12-20', daily, { sermons: [sermon] }).sermon, undefined);
  assert.equal(recommendation('2026-12-10', daily, { sermons: [{ ...sermon, id: 'bad' }] }).sermon, undefined);
});
test('잘못된 입력은 추천하지 않는다', () => {
  assert.equal(recommendation('bad', daily), null);
  assert.equal(recommendation('2026-12-10', { book: 99, chapter: 1 }), null);
});
test('동기 추천 시간 측정', () => {
  const start = performance.now();
  for (let i = 0; i < 10000; i++) recommendation('2026-12-10', daily);
  const ms = performance.now() - start;
  console.log(`추천 10000회: ${ms.toFixed(2)} ms`);
  assert.ok(ms < 1000);
});
test('모두 읽은 읽기표는 다시 추천하지 않고, 없는 날짜는 null', () => {
  assert.equal(recommendation('2026-12-10', daily, { plan: [{ book: 18, chapter: 23, done: true }] }).kind, 'daily');
  assert.equal(recommendation('2026-13-45', daily, { sermons: [{ id: 'abcdefghijk', date: '2026-12-06', sun: true }] }), null);
});
test('존재하지 않는 날짜는 추천하지 않는다', () => {
  for (const d of ['2026-02-30', '2026-13-01', '2026-00-10']) assert.equal(recommendation(d, daily, {}), null);
  assert.ok(recommendation('2028-02-29', daily, {}));
});
test('오늘 읽음 기록으로 완료된 장은 이번 주 읽을 곳에서 읽음으로 보인다', () => {
  const src = readFileSync(new URL('../js/today.js', import.meta.url), 'utf8');
  assert.match(src, /it\.done \|\| readOn\(state, it, d\)/);
});
