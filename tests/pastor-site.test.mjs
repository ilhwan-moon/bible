import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGate, editFields, pick, sortQuestions } from '../pastor/core.js';
import { OWNER_UID } from '../js/config.js';

function fake() {
  const subs = { pastor: [], questions: [], stars: [], pastors: [], all: [], trash: [] };
  const watch = (kind, extra) => (...args) => {
    const [next, fail] = args.slice(extra);
    const sub = { next, fail, key: args[0], closed: false };
    subs[kind].push(sub);
    return () => { sub.closed = true; };
  };
  let last;
  const gate = createGate({ watchPastor: watch('pastor', 1), watchQuestions: watch('questions', 1), watchStars: watch('stars', 1), watchAllQuestions: watch('all'), watchTrash: watch('trash'), watchPastors: watch('pastors', 0) }, s => { last = s; });
  return { subs, gate, state: () => last };
}
const user = (extra = {}) => ({ uid: 'u1', email: 'Pastor@Example.com', emailVerified: true, ...extra });
const q = [{ id: 'a', church: 'lacc', createdAt: 1, thread: [] }];
const me = { name: '김목사', church: 'lacc' };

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
  f.subs.pastor[0].next(me);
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
  f.subs.pastor[0].next(me);
  f.subs.questions[0].next(q);
  f.subs.pastor[0].next(null);
  assert.equal(f.state().view, 'checking');
  assert.deepEqual(f.state().questions, []);
  f.subs.pastor[0].next(me);
  assert.equal(f.subs.questions.length, 2);
});

test('답변 사이트: 로그아웃·계정 전환 뒤 이전 계정 응답은 버림', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(me);
  f.subs.questions[0].next(q);
  f.gate.setUser(null);
  assert.equal(f.subs.pastor[0].closed && f.subs.questions[0].closed, true);
  f.subs.pastor[0].next(me);
  f.subs.questions[0].next(q);
  assert.equal(f.state().view, 'out');
  assert.deepEqual(f.state().questions, []);
});

test('답변 사이트: 최상위 관리자는 목사 등록과 상관없이 모든 질문·휴지통을 봄', () => {
  const f = fake();
  f.gate.setUser(user({ uid: OWNER_UID }));
  f.subs.pastors[0].next(['p@example.com']);
  assert.equal(f.state().view, 'in');
  assert.deepEqual(f.state().pastors, ['p@example.com']);
  assert.equal(f.state().pastor.admin, true);
  assert.equal(f.subs.pastor.length, 0); // 목사 등록 문서는 보지 않음
  f.subs.all[0].next([{ id: 'x', church: 'a', createdAt: 1, thread: [] }, { id: 'y', church: 'b', createdAt: 2, thread: [] }]);
  f.subs.trash[0].next([{ id: 'z' }]);
  assert.equal(f.state().questions.length, 2);
  assert.equal(f.state().loaded, true);
  assert.equal(f.state().trash.length, 1);
  assert.equal(pick(f.state().questions, { tab: 'all', church: 'mine', mine: f.state().pastor.church, stars: [] }).length, 2);
  f.gate.setUser(user({ uid: 'someone-else' })); // 관리자가 아닌 계정으로 바뀌면 모두 닫고 비움
  assert.equal(f.subs.all[0].closed && f.subs.trash[0].closed, true);
  assert.deepEqual(f.state().questions, []);
  assert.deepEqual(f.state().trash, []);
});

test('답변 사이트: 일반·목사님 계정은 전체 질문 구독을 열지 못함', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(me);
  assert.equal(f.subs.all.length + f.subs.trash.length, 0);
  assert.equal(f.state().admin, false);
});

test('답변 사이트: 관리자 고치기 변경분', () => {
  const item = { thread: [{ from: 'asker', text: 'a', at: 1 }, { from: 'pastor', by: '목사', text: 'b', at: 2 }] };
  assert.deepEqual(editFields(item, -1, ' 새 질문 '), { text: '새 질문' });
  assert.equal(editFields(item, 1, '새').answer, '새');
  assert.equal(editFields(item, 1, '새').thread[1].by, '목사');
  assert.equal('answer' in editFields(item, 0, '새'), false);
  assert.equal(editFields(item, 5, '새'), null);
  assert.equal(editFields(item, 0, '  '), null);
  assert.equal(editFields(item, -1, 'x'.repeat(2001)), null);
});

test('답변 사이트: 소속 교회가 바뀌면 이전 교회 구독을 닫고 다시 구독', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(me);
  f.subs.questions[0].next(q);
  f.subs.pastor[0].next({ ...me, name: '새 이름' }); // 이름만 바뀌면 그대로
  assert.equal(f.subs.questions.length, 1);
  f.subs.pastor[0].next({ ...me, church: 'other' });
  assert.equal(f.subs.questions[0].closed && f.subs.stars[0].closed, true);
  assert.equal(f.subs.questions[1].key, 'other');
  f.subs.questions[0].next(q); // 늦은 응답
  assert.deepEqual(f.state().questions, []);
});

test('답변 사이트: 순서·탭·교회 거르기·화면 연결', () => {
  const p = [{ from: 'pastor' }];
  assert.deepEqual(sortQuestions([{ id: 1, createdAt: 9, thread: p }, { id: 2, createdAt: 1, thread: [] }, { id: 3, createdAt: 2 }]).map(x => x.id), [3, 2, 1]);
  const list = [{ id: 'a', church: 'lacc', createdAt: 1, thread: [] }, { id: 'b', church: 'lacc', createdAt: 2, thread: p }, { id: 'c', church: 'x', createdAt: 3, thread: [] }];
  const ids = (tab, church = 'mine') => pick(list, { tab, church, mine: 'lacc', stars: ['c'] }).map(x => x.id);
  assert.deepEqual(ids('waiting'), ['a']);
  assert.deepEqual(ids('answered'), ['b']);
  assert.deepEqual(ids('all'), ['a', 'b']);
  assert.deepEqual(ids('all', 'x'), ['c']);
  assert.deepEqual(ids('waiting', 'all'), ['c', 'a']);
  assert.deepEqual(ids('star'), ['c']); // 즐겨찾기는 교회와 상관없이
  const html = readFileSync(new URL('../pastor/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../pastor/app.js', import.meta.url), 'utf8');
  for (const [, id] of app.matchAll(/\$\('(\w+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('답변 사이트: 첫 목록이 오기 전에는 loaded=false (질문 없음이라고 말하지 않음)', () => {
  const f = fake();
  f.gate.setUser(user());
  f.subs.pastor[0].next(me);
  assert.equal(f.state().loaded, false);
  f.subs.questions[0].next([]);
  assert.equal(f.state().loaded, true);
  f.subs.pastor[0].next(false);
  assert.equal(f.state().loaded, false);
});

test('답변 사이트: 어르신도 읽고 누르기 쉬운 크기·다크 모드·임시 저장 점검', () => {
  const css = readFileSync(new URL('../pastor/style.css', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../pastor/app.js', import.meta.url), 'utf8');
  assert.match(css, /body\{[^}]*font:(1[7-9]|[2-9]\d)px/);
  assert.match(css, /button,input,textarea,select\{[^}]*min-height:(4[4-9]|[5-9]\d)px/);
  assert.match(css, /\.small\{font-size:(1[5-9]|[2-9]\d)px/);
  assert.match(css, /prefers-color-scheme:dark/);
  assert.match(css, /viewport|\*\{box-sizing:border-box;min-width:0\}/); // 긴 글이 화면 밖으로 밀지 않게
  assert.doesNotMatch(css, /nowrap/);
  assert.match(app, /localStorage/); // 임시 저장
  assert.match(app, /store\.clear\(\)/); // 로그아웃하면 지움
});
