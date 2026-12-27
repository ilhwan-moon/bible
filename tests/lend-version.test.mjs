// 링크로 잠깐 연 번역이 본인이 고른 번역을 덮어쓰지 않는지
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map([['dailybible.v2', JSON.stringify({ lang: 'ko', versions: ['krv', 'kjv'], updatedAt: 5 })], ['bb_lang', 'zh']]);
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
const { adopt, clean, lendBeside, lendVersion, lending, ownState, save, setVersions, state } = await import('../js/store.js');
const saved = () => { save(); return JSON.parse(kept.get('dailybible.v2')).versions; };

test('주보를 중국어로 봤어도 이미 쓰던 사람의 번역은 그대로', () => assert.deepEqual(state.versions, ['krv', 'kjv']));

test('잠깐 연 중국어는 저장하지 않고, 계정에서 받은 설정도 화면을 바꾸지 않는다', () => {
  lendVersion('cuv');
  assert.deepEqual(state.versions, ['cuv']);
  assert.deepEqual(saved(), ['krv', 'kjv']);
  adopt(clean({ ...ownState(), versions: ['krv'] }));
  assert.deepEqual(state.versions, ['cuv']);
  assert.deepEqual(saved(), ['krv']);
});

test('나란히 보기는 이 화면에서만, 화면 언어를 바꾸면 본인 번역이 따라 바뀐다', () => {
  assert.equal(lendBeside(['cuv', 'web']), true);
  assert.deepEqual(state.versions, ['cuv', 'web']);
  assert.deepEqual(saved(), ['krv']);
  setVersions(['web'], true);
  assert.deepEqual(state.versions, ['cuv', 'web']);
  assert.deepEqual(saved(), ['web']);
});

test('본인이 고르면 잠깐 연 것은 끝나고, 다시 중국어를 골라도 저장된다', () => {
  setVersions(['kjv']);
  assert.deepEqual(saved(), ['kjv']);
  setVersions(['cuv']);
  assert.equal(lending(), false);
  assert.deepEqual(saved(), ['cuv']);
  assert.equal(lendBeside(['cuv', 'web']), false);
});

test('주보를 중국어로 보던 사람이 처음 열면 화면 글은 영어, 본문은 중국어', () => {
  assert.equal(clean({}).lang, 'en');
  assert.deepEqual(clean({}).versions, ['cuv']);
});

test('새 기기에서 중국어로 시작했어도 로그인한 뒤 링크 화면은 중국어 그대로', () => {
  setVersions(['cuv']);
  lendVersion('cuv');
  adopt(clean({ ...ownState(), versions: ['krv', 'rvr'] }));
  assert.deepEqual(state.versions, ['cuv']);
  assert.deepEqual(saved(), ['krv', 'rvr']);
});
