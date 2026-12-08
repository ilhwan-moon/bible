import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION, FB_STATUSES, FB_TYPES, isAdmin, makeFeedback, unreadAll, unreadMine } from '../js/feedback.js';
import { OWNER_UID } from '../js/config.js';
import { T } from '../js/i18n.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('의견: 보낼 문서', () => {
  const base = { type: 'bug', text: ' 안 열려요 ', uid: 'u', name: '가', device: 'd', screen: 's', hasShot: false };
  const item = makeFeedback(base, 5);
  assert.equal(item.text, '안 열려요');
  assert.equal(item.status, 'received');
  assert.equal(item.createdAt, 5);
  assert.equal(makeFeedback({ ...base, text: '  ' }), null);
  assert.equal(makeFeedback({ ...base, type: 'x' }), null);
  assert.equal(makeFeedback({ ...base, uid: '' }), null);
  // 규칙이 받는 칸과 같아야 함
  const allowed = read('firestore.rules').match(/keys\(\)\.hasOnly\(\['uid'[^\]]*\]/)[0];
  for (const k of Object.keys(item)) assert.ok(allowed.includes(`'${k}'`), k);
});

test('의견: 버전·관리자 값·글', () => {
  assert.ok(read('sw.js').includes(`'dailybible-${APP_VERSION}'`));
  assert.ok(read('firestore.rules').includes(`request.auth.uid == '${OWNER_UID}'`));
  assert.equal(isAdmin({ uid: OWNER_UID }), true);
  assert.equal(isAdmin({ uid: 'x' }), false);
  assert.equal(isAdmin(null), false);
  for (const lang of ['ko', 'en', 'es']) for (const k of [...FB_TYPES.map(x => 'fbType_' + x), ...FB_STATUSES.map(x => 'fbStatus_' + x)]) assert.ok(T[lang][k], `${lang} ${k}`);
});

test('의견: 안 읽은 수', () => {
  const list = [{ id: 'a', uid: 'x' }, { id: 'b', uid: 'me' }, { id: 'c', uid: 'y', reply: '답', repliedAt: 5 }];
  assert.deepEqual(unreadAll(list, {}, 'me'), ['a', 'c']);
  assert.deepEqual(unreadAll(list, { all: { a: true } }, 'me'), ['c']);
  assert.deepEqual(unreadMine(list, {}), ['c']);
  assert.deepEqual(unreadMine(list, { mine: { c: 5 } }), []);
  assert.deepEqual(unreadMine(list, { mine: { c: 4 } }), ['c']);
});
