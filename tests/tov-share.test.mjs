import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTov, memberEmail, tovId } from '../js/tov-share.js';

test('낱말이 문서 이름이 될 수 있는지', () => {
  assert.equal(tovId(' 가객 '), '가객');
  assert.equal(tovId('a/b'), null);
  assert.equal(tovId('..'), null);
  assert.equal(tovId(''), null);
});

test('같은 낱말은 한 문서에 모으고 뜻 없는 항목은 뺀다', () => {
  const g = groupTov([
    { word: '아론', english: 'Aaron', description: '모세의 형' },
    { word: '아론', english: '', description: '두 번째 뜻' },
    { word: '빈칸', english: '', description: '' },
    { word: 'x/y', english: '', description: '잘못된 이름' },
  ]);
  assert.deepEqual([...g.keys()], ['아론']);
  assert.equal(g.get('아론').length, 2);
  assert.deepEqual(g.get('아론')[0], { w: '아론', e: 'Aaron', m: '모세의 형' });
});

test('승인 이메일은 소문자로, 형식이 틀리면 거절', () => {
  assert.equal(memberEmail(' Kim@Gmail.com '), 'kim@gmail.com');
  assert.equal(memberEmail('kim'), null);
  assert.equal(memberEmail('a/b@c.d'), null);
});
