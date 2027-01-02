import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_ON, chooseCount, countOf, loadCounts, newerChoice, readCounts, tally } from '../js/verse-counts.js';
import { mergeRemote, reconcile } from '../js/sync.js';
import { clean } from '../js/store.js';

const on = hl => ({ verseCount: true, hl }), c = { c: 'yellow', t: 1 };

test('3명 이상인 구절만 숫자로 내보낸다', () => {
  const r = tally([on({ '42.3.16': c, '42.3.17': c }), on({ '42.3.16': c, '42.3.17': c }), on({ '42.3.16': { p: [[0, 3, 'blue', 'krv', '하나님']], t: 1 } })]);
  assert.deepEqual(r, { '42.3': { 16: 3 } });
});
test('끈 사람·안내 전인 사람·아이콘만 붙인 것·이상한 값은 세지 않는다', () => {
  const two = [on({ '0.1.1': c }), on({ '0.1.1': c })];
  for (const s of [{ verseCount: false, hl: { '0.1.1': c } }, { verseCount: null, hl: { '0.1.1': c } }, { hl: { '0.1.1': c } }, on({ '0.1.1': { i: '🙏', t: 1 } }), on({ '0.1.1': { p: [] } }), on({ '0.1.1': null }), on(null), null, undefined, on({ '__proto__.1': c, 'x': c })])
    assert.deepEqual(tally([...two, s]), {});
});
test('내보낸 글에 사람을 알 수 있는 값이 없다', () => {
  const s = { ...on({ '42.3.16': { ...c, x: '본문', t: 123456 } }), owner: 'uid-1' };
  assert.equal(JSON.stringify(tally([s, s, s])), '{"42.3":{"16":3}}');
});
test('화면에서도 3 미만이나 깨진 숫자는 보이지 않는다', () => {
  const got = readCounts({ c: '{"42.3":{"16":38,"17":2,"18":"9"}}' });
  assert.deepEqual([16, 17, 18, 19].map(v => countOf(got, 42, 3, v)), [38, 0, 0, 0]);
  assert.equal(countOf(null, 42, 3, 16), 0);
  for (const bad of [null, {}, { c: 'x' }, { c: '[]' }, { c: 'null' }]) assert.deepEqual(readCounts(bad), {});
});
test('다른 기기의 옛 값이 「끄기」를 되돌리지 않는다', () => {
  const off = clean({ owner: 'a', verseCount: false, verseCountAt: 20, updatedAt: 1 }), old = clean({ owner: 'a', verseCount: true, verseCountAt: 10, updatedAt: 9 }), none = clean({ updatedAt: 99 });
  for (const other of [old, none]) {
    assert.equal(mergeRemote(other, off).verseCount, false);
    assert.equal(mergeRemote(off, other).verseCount, false);
    assert.equal(reconcile({ ...other, owner: 'a' }, off, 'a').verseCount, false);
    assert.equal(reconcile({ ...other, owner: undefined }, off, 'a').verseCount, false);
  }
  assert.deepEqual(newerChoice({}, undefined), { verseCount: null, verseCountAt: 0 });
});
test('저절로 켜진 것은 직접 끈 것을 이기지 못하고, 시계가 어긋나도 나중 선택이 이긴다', () => {
  const off = { ...clean({}), ...chooseCount({ verseCountAt: 0 }, false, 100) }, auto = { ...clean({ updatedAt: 999 }), ...AUTO_ON };
  assert.equal(mergeRemote(auto, off).verseCount, false);
  const fast = chooseCount({}, true, 9000);
  assert.equal(newerChoice(fast, chooseCount(fast, false, 50)).verseCount, false);
});
test('다른 계정으로 바꾸면 앞사람의 선택을 물려받지 않는다', () => {
  assert.equal(reconcile(clean({ owner: 'b', verseCount: true, verseCountAt: 5 }), null, 'a').verseCount, null);
  assert.equal(reconcile(clean({ owner: 'b', verseCount: true, verseCountAt: 50 }), clean({ verseCount: false, verseCountAt: 5 }), 'a').verseCount, false);
});
test('하루 한두 번만 받고, 못 받으면 지난 숫자를 쓴다', async () => {
  const m = {}, store = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } };
  let calls = 0;
  const get = async () => { calls++; return { c: '{"0.1":{"1":5}}' }; }, H = 36e5;
  await loadCounts(get, 100 * H, store); await loadCounts(get, 101 * H, store);
  assert.equal(calls, 1);
  assert.deepEqual(await loadCounts(async () => { throw new Error('offline'); }, 200 * H, store), { '0.1': { 1: 5 } });
  await loadCounts(get, 200 * H, store);
  assert.equal(calls, 2);
  assert.deepEqual(await loadCounts(async () => { throw new Error('denied'); }, 1, { getItem: () => null, setItem() {} }), {});
});
