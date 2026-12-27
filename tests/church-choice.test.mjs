// 내 교회: 소식지에서 정한 교회를 이어받고, 링크가 그 교회로 열리는지
import test from 'node:test';
import assert from 'node:assert/strict';

const box = { bb_church: 'sf' };
globalThis.localStorage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); } };
const { clean, state } = await import('../js/store.js');
const { churchLink, churchOf, churchToAsk } = await import('../js/church.js');
const { mergeRemote, reconcile } = await import('../js/sync.js');
const { CHURCHES } = await import('../js/config.js');

test('처음 여는 사람은 소식지의 내 교회, 쓰던 사람은 말없이 바꾸지 않고 묻는다', () => {
  assert.equal(state.church, 'sf'); // 아무 기록 없이 연 기기 (맨 위에서 bb_church = sf)
  assert.equal(clean({ church: 'lacc' }).church, 'lacc');
  const ask = s => { Object.assign(state, clean(s)); return churchToAsk()?.id; };
  assert.equal(ask({}), 'sf');
  assert.equal(ask({ church: 'lacc', churchSet: true }), undefined); // 이미 고름
  assert.equal(ask({ church: '' }), undefined); // 「교회 없음」
  assert.equal(ask({ church: 'corona' }), undefined);
  assert.equal(ask({ plans: [{ id: 'church:lacc', year: 2026, start: '2026-01-01' }] }), undefined); // LA 읽기표를 쓰는 사람
  for (const v of ['lacc', 'lv', '__proto__', '']) { box.bb_church = v; assert.equal(ask({}), undefined, v); }
  delete box.bb_church;
});

test('계정 합치기: 직접 고른 교회를 처음 값이 덮지 않는다', () => {
  const base = { plans: [], done: {}, log: {}, history: {}, marks: [], recent: [] };
  const plain = { ...base, church: 'lacc', updatedAt: 9 }, chosen = { ...base, church: 'sf', churchSet: true, updatedAt: 1 };
  const pair = s => [s.church, s.churchSet];
  assert.deepEqual(pair(mergeRemote(plain, chosen)), ['sf', true]);
  assert.deepEqual(pair(reconcile({ ...plain, owner: 'u' }, chosen, 'u')), ['sf', true]);
  assert.deepEqual(pair(reconcile(chosen, plain, 'u')), ['sf', true]); // 이 기기에서 고른 뒤 처음 로그인
  assert.deepEqual(pair(mergeRemote({ ...base, church: 'lacc', churchSet: true }, chosen)), ['lacc', true]); // 둘 다 골랐으면 나중 쪽
});

test('소식지·성구암송 링크는 내 교회로 열린다', () => {
  const at = (id, set, lang) => { Object.assign(state, { church: id, churchSet: set, lang }); return churchLink('u/', churchOf(id)); };
  assert.equal(at('sf', false, 'ko'), 'u/?church=sf&lang=ko');
  assert.equal(at('lacc', false, 'ko'), 'u/?lang=ko');
  assert.equal(at('lacc', true, 'es'), 'u/?church=lacc&lang=es');
  box.bb_church = 'sf';
  assert.equal(at('lacc', false, 'ko'), 'u/?church=lacc&lang=ko'); // 카드가 LA 면 링크도 LA
  delete box.bb_church;
  box.bb_lang = 'zh';
  assert.equal(at('corona', true, 'en'), 'u/?church=corona&lang=zh');
  assert.equal(at('corona', true, 'ko'), 'u/?church=corona&lang=ko');
  assert.equal(at('sf', true, 'en'), 'u/?church=sf&lang=en'); // 중국어가 없는 교회
  delete box.bb_lang;
});

test('모든 교회에 세 언어 이름과 성구암송이 있다', () => {
  for (const c of CHURCHES) { assert.ok(c.name.ko && c.name.en && c.name.es, c.id); assert.ok(c.memoryVerses && c.memoryApp, c.id); }
});
