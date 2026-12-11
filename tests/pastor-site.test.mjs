import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHURCH, createGate, sortQuestions } from '../pastor/core.js';
import { CHURCHES, OWNER_UID } from '../js/config.js';

function fake() {
  const subs = { pastor: [], questions: [], pastors: [] };
  const watch = (kind, extra) => (...args) => {
    const [next, fail] = args.slice(extra);
    const sub = { next, fail, key: args[0], closed: false };
    subs[kind].push(sub);
    return () => { sub.closed = true; };
  };
  let last;
  const gate = createGate({ watchPastor: watch('pastor', 1), watchQuestions: watch('questions', 0), watchPastors: watch('pastors', 0) }, s => { last = s; });
  return { subs, gate, state: () => last };
}
const user = (extra = {}) => ({ uid: 'u1', email: 'Pastor@Example.com', emailVerified: true, ...extra });
const q = [{ id: 'a', createdAt: 1, answer: '' }];

test('답변 사이트: 로그인 전·미등록은 질문을 구독하지 않음', () => {
  const f = fake();
  f.gate.setUser(null);
  assert.equal(f.state().view, 'out');
  f.gate.setUser(user());
  assert.equal(f.state().view, 'checking');
  assert.equal(f.subs.pastor[0].key, 'pastor@example.com');
  f.subs.pastor[0].next(false);
  assert.equal(f.state().view, 'denied');
  assert.equal(f.subs.questions.length, 0);
  assert.equal(f.subs.pastors.length, 0);
  f.gate.setUser(user({ emailVerified: false }));
  assert.equal(f.state().view, 'denied');
  assert.equal(f.subs.pastor.length, 1);
});

test('답변 사이트: 등록되면 들어오고, 삭제하면 바로 비움', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(true);
  f.subs.questions[0].next(q);
  assert.equal(f.state().view, 'in');
  assert.equal(f.state().questions.length, 1);
  f.subs.pastor[0].next(false);
  assert.equal(f.state().view, 'denied');
  assert.deepEqual(f.state().questions, []);
  assert.equal(f.subs.questions[0].closed, true);
  f.subs.questions[0].next(q); // 늦은 응답
  assert.deepEqual(f.state().questions, []);
});

test('답변 사이트: 연결이 끊겨 확인할 수 없으면 질문을 숨기고, 확인되면 다시 구독', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(true);
  f.subs.questions[0].next(q);
  f.subs.pastor[0].next(null);
  assert.equal(f.state().view, 'checking');
  assert.deepEqual(f.state().questions, []);
  f.subs.pastor[0].next(true);
  assert.equal(f.subs.questions.length, 2);
});

test('답변 사이트: 로그아웃·계정 전환 뒤 이전 계정 응답은 버림', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(true);
  f.subs.questions[0].next(q);
  f.gate.setUser(null);
  assert.equal(f.subs.pastor[0].closed && f.subs.questions[0].closed, true);
  f.subs.pastor[0].next(true);
  f.subs.questions[0].next(q);
  assert.equal(f.state().view, 'out');
  assert.deepEqual(f.state().questions, []);
});

test('답변 사이트: 관리자만 이메일 목록, 등록 안 된 관리자는 질문을 못 봄', () => {
  const f = fake();
  f.gate.setUser(user({ uid: OWNER_UID }));
  f.subs.pastors[0].next(['p@example.com']);
  f.subs.pastor[0].next(false);
  assert.equal(f.state().view, 'in');
  assert.deepEqual(f.state().pastors, ['p@example.com']);
  assert.equal(f.subs.questions.length, 0);
});

test('답변 사이트: 순서·교회·화면 연결', () => {
  assert.deepEqual(sortQuestions([{ id: 1, createdAt: 9, answer: 'x' }, { id: 2, createdAt: 1, answer: '' }, { id: 3, createdAt: 2, answer: '' }]).map(x => x.id), [3, 2, 1]);
  assert.ok(CHURCHES.some(c => c.id === CHURCH));
  const html = readFileSync(new URL('../pastor/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../pastor/app.js', import.meta.url), 'utf8');
  for (const [, id] of app.matchAll(/\$\('(\w+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});
