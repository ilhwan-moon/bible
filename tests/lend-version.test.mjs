// 링크로 잠깐 연 번역이 본인이 고른 번역을 덮어쓰지 않는지
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map([['dailybible.v2', JSON.stringify({ lang: 'ko', versions: ['krv', 'kjv'], updatedAt: 5 })], ['bb_lang', 'zh']]);
globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) };
const { adopt, clean, lendVersion, ownState, prefersChinese, rememberPick, save, state } = await import('../js/store.js');
const saved = () => JSON.parse(kept.get('dailybible.v2')).versions;

test('잠깐 연 중국어는 저장하지 않고, 계정에서 받은 설정도 화면을 바꾸지 않는다', () => {
  lendVersion('cuv');
  assert.deepEqual(state.versions, ['cuv']);
  save();
  assert.deepEqual(saved(), ['krv', 'kjv']);
  assert.deepEqual(ownState().versions, ['krv', 'kjv']);
  adopt(clean({ ...ownState(), versions: ['rvr'] }));
  assert.deepEqual(state.versions, ['cuv']);
  assert.deepEqual(ownState().versions, ['rvr']);
});

test('이 앱에서 다른 번역을 고르면 그대로 저장하고, 바로 열 때 중국어로 바꾸지 않는다', () => {
  assert.equal(prefersChinese(), true);
  state.versions = ['web'];
  rememberPick(state.versions);
  save();
  assert.deepEqual(saved(), ['web']);
  assert.equal(prefersChinese(), false);
  rememberPick(['cuv', 'web']);
  assert.equal(prefersChinese(), true);
});

test('주보가 중국어면 처음 여는 화면 글은 영어', () => assert.equal(clean({}).lang, 'en'));
