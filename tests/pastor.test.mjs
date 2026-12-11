import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanPastorQuestion, makePastorQuestion, makeReply, unseenReplies } from '../js/pastor.js';
import { answersOf, cleanQuestion, mergeQuestion, receiveReplies, removeAnswer } from '../js/questions.js';
import { T } from '../js/i18n.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const note = cleanQuestion({ id: 'aaaa', q: ' 왜 그럴까 ', refs: [{ book: 42, chapter: 3, verse: 16 }], created: 1, updated: 1 });
const reply = { id: 'rrr1', by: '홍길동 목사', text: '답입니다', createdAt: 5 };

test('목사님께 묻기: 익명 질문에는 누구인지 알 값이 없음', () => {
  const item = makePastorQuestion(note, { anon: true, name: '김성도' }, 7);
  assert.deepEqual(Object.keys(item).sort(), ['createdAt', 'name', 'refs', 'status', 'text']);
  assert.equal(item.name, '');
  assert.equal(item.text, '왜 그럴까');
  assert.equal(makePastorQuestion(note, { anon: false, name: '김성도' }).name, '김성도');
  assert.equal(makePastorQuestion({ ...note, q: '  ' }), null);
  // 규칙이 받는 칸과 같아야 함
  const rules = read('firestore.rules');
  const allowed = rules.match(/keys\(\)\.hasOnly\(\['text', 'refs'[^\]]*\]/)[0];
  for (const k of Object.keys(item)) assert.ok(allowed.includes(`'${k}'`), k);
  for (const k of Object.keys(makeReply('답', '목사', 1))) assert.ok(rules.includes(`hasOnly(['by', 'text', 'createdAt'])`) && ['by', 'text', 'createdAt'].includes(k), k);
});

test('목사님께 묻기: 빈 답글과 이상한 받은 값 거르기', () => {
  assert.equal(makeReply('  ', '목사'), null);
  assert.equal(makeReply('답', ''), null);
  const q = cleanPastorQuestion({ id: 'x', text: 5, refs: [{ book: 999, chapter: 1 }], status: 'zz' });
  assert.deepEqual(q, { id: 'x', text: '', refs: [], name: '', createdAt: 0, status: 'waiting' });
});

test('답글 받기: 한 번만 넣고, 지운 답은 되살리지 않음', () => {
  const got = receiveReplies(note, [reply]);
  assert.equal(got.status, 'answered');
  assert.equal(answersOf(got)[0].pastor, true);
  assert.equal(answersOf(got)[0].x, '답입니다');
  assert.equal(receiveReplies(got, [reply]), got);
  assert.deepEqual(cleanQuestion(JSON.parse(JSON.stringify(got))), got);
  const removed = removeAnswer(got, reply.id, 9);
  assert.equal(receiveReplies(removed, [reply]), removed);
  assert.deepEqual(unseenReplies([got], new Set()), ['rrr1']);
  assert.deepEqual(unseenReplies([got], new Set(['rrr1'])), []);
  assert.deepEqual(unseenReplies([removed], new Set()), []);
});

test('보냈다는 표시는 두 기기를 합쳐도 남음', () => {
  const sent = { ...note, sent: { at: 3, anon: true }, updated: 3 };
  const edited = { ...note, q: '고친 글', updated: 9 };
  assert.deepEqual(mergeQuestion(sent, edited).sent, { at: 3, anon: true });
  assert.deepEqual(mergeQuestion(edited, sent).sent, { at: 3, anon: true });
  assert.equal('sent' in mergeQuestion(note, edited), false);
});

test('목사님 화면 글은 세 언어 모두', () => {
  const keys = Object.keys(T.ko).filter(k => k.startsWith('pa') && /^pa[A-Z]/.test(k));
  for (const lang of ['en', 'es']) for (const k of keys) assert.ok(T[lang][k], `${lang} ${k}`);
});
