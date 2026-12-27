// 내 교회: 소식지에서 정한 교회를 이어받고, 링크가 그 교회로 열리는지
import test from 'node:test';
import assert from 'node:assert/strict';

const box = {};
globalThis.localStorage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); } };
const { clean, state } = await import('../js/store.js');
const { churchLink, churchOf } = await import('../js/church.js');
const { CHURCHES } = await import('../js/config.js');

test('교회를 직접 고른 적이 없으면 소식지의 내 교회를 따른다', () => {
  box.bb_church = 'sf';
  assert.equal(clean({}).church, 'sf');
  assert.equal(clean({ church: 'lacc' }).church, 'sf'); // 예전 처음 값
  assert.equal(clean({ church: 'lacc', churchSet: true }).church, 'lacc'); // 설정에서 LA 를 고름
  assert.equal(clean({ church: '' }).church, ''); // 「교회 없음」을 고름
  assert.equal(clean({ church: 'corona' }).church, 'corona');
  assert.equal(clean({ church: 'lacc', plans: [{ id: 'church:lacc', year: 2026, start: '2026-01-01' }] }).church, 'lacc'); // LA 읽기표를 쓰는 사람
  for (const v of ['lv', '__proto__', '']) { box.bb_church = v; assert.equal(clean({}).church, 'lacc'); } // 이 앱에 없는 교회
  delete box.bb_church;
  assert.equal(clean({}).church, 'lacc');
});

test('소식지·성구암송 링크는 내 교회로 열린다', () => {
  const at = (id, set, lang) => { Object.assign(state, { church: id, churchSet: set, lang }); return churchLink('u/', churchOf(id)); };
  assert.equal(at('sf', false, 'ko'), 'u/?church=sf&lang=ko');
  assert.equal(at('lacc', false, 'ko'), 'u/?lang=ko');
  assert.equal(at('lacc', true, 'es'), 'u/?church=lacc&lang=es');
  box.bb_lang = 'zh';
  assert.equal(at('corona', true, 'en'), 'u/?church=corona&lang=zh');
  assert.equal(at('corona', true, 'ko'), 'u/?church=corona&lang=ko');
  assert.equal(at('sf', true, 'en'), 'u/?church=sf&lang=en'); // 중국어가 없는 교회
  delete box.bb_lang;
});

test('모든 교회에 세 언어 이름과 성구암송이 있다', () => {
  for (const c of CHURCHES) { assert.ok(c.name.ko && c.name.en && c.name.es, c.id); assert.ok(c.memoryVerses && c.memoryApp, c.id); }
});
