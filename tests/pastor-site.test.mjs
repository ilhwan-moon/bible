import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ago, churchProblem, churchRows, createGate, editFields, inviteText, longestWaiting, pick, searchQuestions, sortQuestions, waitingSince } from '../pastor/core.js';
import { OWNER_UID } from '../js/config.js';

function fake() {
  const subs = { pastor: [], questions: [], stars: [], pastors: [], all: [], trash: [], churches: [], requests: [], members: [], audit: [], shares: [], allShares: [] };
  const watch = (kind, extra) => (...args) => {
    const [next, fail] = args.slice(extra);
    const sub = { next, fail, key: args[0], closed: false };
    subs[kind].push(sub);
    return () => { sub.closed = true; };
  };
  let last;
  const gate = createGate({ watchPastor: watch('pastor', 1), watchQuestions: watch('questions', 1), watchStars: watch('stars', 1), watchAllQuestions: watch('all', 0), watchTrash: watch('trash', 0), watchPastors: watch('pastors', 0), watchChurches: watch('churches', 0), watchRequests: watch('requests', 0), watchMembers: watch('members', 0), watchAudit: watch('audit', 0), watchShares: watch('shares', 1), watchAllShares: watch('allShares', 0) }, s => { last = s; });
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
  assert.equal(f.subs.questions[0].closed && f.subs.shares[0].closed, true);
  f.subs.shares[0].next([{ id: 'a' }]);
  assert.deepEqual(f.state().shares, []);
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
  for (const kind of ['all', 'trash', 'pastors', 'churches', 'requests', 'members', 'audit']) assert.equal(f.subs[kind].length, 0, kind);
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
  assert.deepEqual(sortQuestions([{ id: 1, createdAt: 9, thread: p }, { id: 2, createdAt: 1, thread: [] }, { id: 3, createdAt: 2 }]).map(x => x.id), [2, 3, 1]);
  const list = [{ id: 'a', church: 'lacc', createdAt: 1, thread: [] }, { id: 'b', church: 'lacc', createdAt: 2, thread: p }, { id: 'c', church: 'x', createdAt: 3, thread: [] }];
  const ids = (tab, church = 'mine') => pick(list, { tab, church, mine: 'lacc', stars: ['c'] }).map(x => x.id);
  assert.deepEqual(ids('waiting'), ['a']);
  assert.deepEqual(ids('answered'), ['b']);
  assert.deepEqual(ids('all'), ['a', 'b']);
  assert.deepEqual(ids('all', 'x'), ['c']);
  assert.deepEqual(ids('waiting', 'all'), ['a', 'c']);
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
  assert.match(css, /body\{[^}]*font:1\.(0625|[1-9]\d*)rem/); // 17px 이상
  assert.match(css, /button,input,textarea,select\{[^}]*min-height:(4[4-9]|[5-9]\d)px/);
  assert.match(css, /\.small\{font-size:1(\.\d+)?rem/);
  for (const [, n] of css.matchAll(/font-size:(0?\.\d+)rem/g)) assert.ok(Number(n) * 16 >= 15, n);
  assert.match(css, /prefers-color-scheme:dark/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\*\{box-sizing:border-box;min-width:0\}/); // 긴 글이 화면 밖으로 밀지 않게
  assert.doesNotMatch(css, /nowrap/);
  assert.match(app, /localStorage/); // 임시 저장
  assert.match(app, /store\.clear\(\)/); // 로그아웃하면 지움
});

test('답변 사이트: 브라우저 기본 창(prompt·confirm)을 쓰지 않음 (여러 줄 글의 줄바꿈이 지워짐)', () => {
  for (const name of ['app', 'admin', 'sheet', 'share', 'stats', 'editor']) assert.doesNotMatch(readFileSync(new URL(`../pastor/${name}.js`, import.meta.url), 'utf8'), /(^|[^\w.])(prompt|confirm|alert)\(/, name);
});

test('답변 사이트: 관리 목록 하나가 실패해도 나머지는 보이고, 계정이 바뀌면 모두 비움', () => {
  const f = fake();
  f.gate.setUser(user({ uid: OWNER_UID }));
  f.subs.churches[0].next([{ id: 'sf' }]);
  f.subs.audit[0].fail();
  assert.equal(f.state().failed.audit, true);
  assert.equal(f.state().churches.length, 1);
  f.subs.requests[0].next([{ id: 'u', church: 'lacc' }]); f.subs.members[0].next([{ id: 'm', church: 'lacc' }]);
  f.gate.setUser(user({ uid: 'other' }));
  assert.equal(f.subs.requests[0].closed && f.subs.members[0].closed && f.subs.churches[0].closed && f.subs.audit[0].closed, true);
  assert.deepEqual([f.state().requests, f.state().members, f.state().churches, f.state().audit, f.state().failed], [[], [], [], [], {}]);
});

test('답변 사이트: 기다린 시간은 마지막 추가 질문부터, 오래 기다린 순', () => {
  const again = { id: 'b', createdAt: 1, thread: [{ from: 'pastor', at: 2 }, { from: 'asker', at: 50 }] };
  assert.equal(waitingSince(again), 50);
  assert.equal(longestWaiting([again, { id: 'a', createdAt: 10, thread: [] }, { id: 'c', createdAt: 0, thread: [{ from: 'pastor', at: 1 }] }]).id, 'a');
  assert.equal(longestWaiting([]), undefined);
  const min = 60000;
  assert.deepEqual([0, 5 * min, 119 * min, 49 * 60 * min].map(x => ago(0, x)), ['방금', '5분 전', '1시간 전', '2일 전']);
  assert.equal(ago(1000, 0), '방금'); // 기기 시계가 조금 늦어도 음수로 보이지 않음
});

test('답변 사이트: 찾기는 질문·대화·말씀을 띄어쓰기 없이', () => {
  const list = [{ id: 'a', text: '기도가 안 됩니다', thread: [] }, { id: 'b', text: 'x', passage: '요한복음 3:5', thread: [{ text: '물과 성령' }] }];
  const ids = w => searchQuestions(list, w).map(x => x.id);
  assert.deepEqual([ids('안됩'), ids('요한 복음'), ids('성령'), ids(' '), ids('없음')], [['a'], ['b'], ['b'], ['a', 'b'], []]);
});

test('답변 사이트: 교회 목록 합치기·새 교회 확인·안내 글', () => {
  const rows = churchRows({ churches: [{ id: 'sf', name: '샌프란시스코 교회', region: 'SF', status: 'active' }], pastors: [{ church: 'sf' }, { church: 'gone' }], questions: [{ church: 'lacc', thread: [] }, { church: 'lacc', thread: [{ from: 'pastor' }] }], members: [{ church: 'lacc' }] });
  assert.deepEqual(rows.map(r => r.id), ['lacc', 'sf', 'gone']);
  assert.deepEqual([rows[0].waiting, rows[0].total, rows[0].members, rows[0].asking, rows[0].registered], [1, 2, 1, true, false]);
  assert.deepEqual([rows[1].name, rows[1].pastors, rows[1].asking, rows[2].name], ['샌프란시스코 교회', 1, false, 'gone']);
  const ok = { id: 'lv', name: '라스베가스 교회', region: 'NV' };
  assert.equal(churchProblem(ok, ['lacc']), '');
  for (const bad of [{ id: 'LV' }, { id: '-a' }, { id: 'a' }, { id: 'la' }, { id: 'lacc' }, { name: '교' }, { region: '' }]) assert.notEqual(churchProblem({ ...ok, ...bad }, ['lacc']), '', JSON.stringify(bad));
  const text = inviteText({ name: '김목사', email: 'p@example.com' }, 'https://example.com/pastor/');
  assert.ok(text.includes('https://example.com/pastor/') && text.includes('p@example.com'));
});

test('답변 사이트: 관리자 기록에는 이메일·질문 내용이 요약에 들어가지 않고, 승인 뒤 신청서를 지움', () => {
  const api = readFileSync(new URL('../pastor/api.js', import.meta.url), 'utf8');
  assert.match(api, /summary: `목사님 답변 사이트: \$\{AUDIT\[action\] \|\| action\}`/);
  assert.match(api, /approveAsk:.*askMembers.*b\.delete\(f\.doc\(col\('askRequests'\)/);
  assert.doesNotMatch(api, /'owner'\)|collectionGroup|\/owner/); // 질문자 신원(owner 하위 문서)은 읽지 않음
});
