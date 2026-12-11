import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answersOf, cleanQuestion, editQuestion, groupQuestions, listQuestions, mergeQuestion, publicQuestion, putAnswer, questionsIn, relatedAnswers, removeAnswer } from '../js/questions.js';

test('공개 선택한 질문과 답변만 내보내고 비슷한 질문을 묶음', () => {
  let n = make('pub1', { q: '왜 이 구절이 중요한가요?', public: true });
  n = putAnswer(n, null, { ...ans('비공개 답'), public: false }, 10);
  n = putAnswer(n, null, { ...ans('공개 답'), public: true }, 11);
  const shared = publicQuestion(n, 'user1');
  assert.deepEqual(shared.answers.map(a => a.x), ['공개 답']);
  assert.equal(shared.chapterKeys[0], '42_3');
  assert.equal(publicQuestion({ ...n, public: false }, 'user1'), null);
  assert.equal(groupQuestions([n, make('pub2', { q: '왜 이 구절이 중요한가요' })]).length, 1);
});

test('같은 구절의 유사 공개 답변을 원본 참조로 연결하고 철회는 제외', () => {
  const draft = make('new1', { q: '왜 이 구절이 중요한가요?' });
  const answered = { ...publicQuestion(putAnswer(make('old1', { q: '왜 이 구절이 중요한가요', public: true }), null, { ...ans('답'), public: true }), 'writer') };
  assert.deepEqual(relatedAnswers(draft, [answered]), ['writer_old1']);
  assert.deepEqual(relatedAnswers(draft, [{ ...answered, public: false }]), []);
  assert.deepEqual(relatedAnswers(make('new2', { refs: [{ book: 0, chapter: 1, verse: 1 }] }), [answered]), []);
  assert.equal(groupQuestions([{ ...draft, related: ['writer_old1'] }, answered]).length, 1);
});
import { HELP, TOPICS } from '../js/help-text.js';
import { T } from '../js/i18n.js';

const make = (id, extra = {}) => cleanQuestion({ id, q: '왜 그럴까', refs: [{ book: 42, chapter: 3, verse: 16 }], created: 1, updated: 1, ...extra });
const ans = x => ({ x, by: '목사님', src: '설교', d: '2026-12-06' });

test('답 달기·덧붙이기·고치기·지우기와 이력', () => {
  let n = putAnswer(make('aaaa'), null, ans('첫 답'), 10);
  assert.equal(n.status, 'answered');
  n = putAnswer(n, null, ans('둘째 답'), 20);
  assert.equal(answersOf(n).length, 2);
  const first = answersOf(n)[0].id;
  n = putAnswer(n, first, ans('고친 답'), 30);
  assert.equal(n.hist.at(-1).prev.x, '첫 답');
  n = editQuestion(n, '다시 쓴 질문', 40);
  assert.equal(n.hist.at(-1).prev, '왜 그럴까');
  for (const a of answersOf(n)) n = removeAnswer(n, a.id, 50);
  assert.equal(n.status, 'waiting');
  assert.ok(n.hist.some(h => h.k === 'del' && h.prev.x === '고친 답'));
  assert.deepEqual(cleanQuestion(JSON.parse(JSON.stringify(n))), n);
});

test('두 기기에서 고친 질문 합치기: 답과 밀려난 글이 남음', () => {
  const base = make('bbbb');
  const a = { ...putAnswer(editQuestion(base, '기기 A 글', 5), null, ans('A 답'), 6), updated: 6 };
  const b = { ...putAnswer(editQuestion(base, '기기 B 글', 7), null, ans('B 답'), 8), updated: 8 };
  const m = mergeQuestion(a, b);
  assert.equal(m.q, '기기 B 글');
  assert.equal(answersOf(m).length, 2);
  assert.ok(m.hist.some(h => h.prev === '기기 A 글'));
  assert.deepEqual(mergeQuestion(m, a), m);
  const gone = removeAnswer(m, answersOf(m)[0].id, 9);
  assert.equal(answersOf(mergeQuestion({ ...gone, updated: 9 }, m)).length, 1);
  assert.equal(mergeQuestion(m, { id: 'bbbb', deleted: true, updated: 99 }).deleted, true);
});

test('목록 거르기·성경 순서, 절 표시는 첫 절', () => {
  const items = {
    cccc: make('cccc', { created: 2 }),
    dddd: make('dddd', { q: '창조', refs: [{ book: 0, chapter: 1, verse: 1, to: 3 }], status: 'answered', created: 1 }),
  };
  assert.deepEqual(listQuestions(items).map(n => n.id), ['cccc', 'dddd']);
  assert.deepEqual(listQuestions(items, { sort: 'bible' }).map(n => n.id), ['dddd', 'cccc']);
  assert.deepEqual(listQuestions(items, { status: 'answered' }).map(n => n.id), ['dddd']);
  assert.deepEqual(listQuestions(items, { book: 42 }).map(n => n.id), ['cccc']);
  assert.deepEqual(listQuestions(items, { q: '창세기' }).map(n => n.id), ['dddd']);
  assert.deepEqual(Object.keys(questionsIn(items, 0, 1)), ['1']);
});

test('세 언어에 같은 글과 사용법 항목', () => {
  const keys = l => Object.keys(T[l]).filter(k => /^q(s_|h_|[A-Z])/.test(k)).sort();
  for (const l of ['en', 'es']) assert.deepEqual(keys(l), keys('ko'));
  for (const l of ['ko', 'en', 'es']) for (const k of TOPICS) assert.ok(HELP[l].topics[k], `${l} ${k}`);
});

test('단어장 거르기·정렬, 질문 기간 거르기', async () => {
  const { listWords } = await import('../js/study.js');
  const { listQuestions } = await import('../js/questions.js');
  const words = [{ w: '은혜', m: 'Grace', book: 42, chapter: 1, verse: 14, t: 200 }, { w: '긍휼', m: '불쌍히', book: 39, chapter: 5, verse: 7, t: 300 }, { w: '궤', m: '상자', t: 100 }];
  const names = o => listWords(words, o).map(w => w.w);
  assert.deepEqual(names(), ['긍휼', '은혜', '궤']);
  assert.deepEqual(names({ sort: 'bible' }), ['긍휼', '은혜', '궤']);
  assert.deepEqual(names({ sort: 'abc' }), ['궤', '긍휼', '은혜']);
  assert.deepEqual(names({ book: 42 }), ['은혜']);
  assert.deepEqual(names({ since: 200 }), ['긍휼', '은혜']);
  assert.deepEqual(names({ q: 'grace' }), ['은혜']);
  const items = { a: { created: 10, refs: [], answers: [] }, b: { created: 20, refs: [], answers: [] } };
  assert.equal(listQuestions(items, { since: 15 }).length, 1);
});
