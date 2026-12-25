import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { askChurchName, askPush, askShareText, askState, canAskPastor, isWaiting, makeAsk, makeMessage } from '../js/pastor.js';
import { T } from '../js/i18n.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const base = { church: 'lacc', visibility: 'private', text: ' 왜 그런가요? ', passage: '요 3:16', name: '홍길동' };

test('목사님 질문: 비공개는 이름·UID 를 넣지 않는다', () => {
  const item = makeAsk(base, 7);
  assert.equal(item.name, '');
  assert.ok(!('uid' in item));
  assert.equal(item.text, '왜 그런가요?');
  assert.equal(item.createdAt, 7);
  assert.equal(item.notified, false);
  assert.equal(makeAsk({ ...base, visibility: 'public' }).name, ''); // 이름은 기본 비공개
  assert.equal(makeAsk({ ...base, visibility: 'public', showName: true }).name, '홍길동');
  assert.equal(makeAsk({ ...base, visibility: 'private', showName: true }).showName, false);
  assert.equal(makeAsk({ ...base, text: '  ' }), null);
  assert.equal(makeAsk({ ...base, visibility: 'x' }), null);
  assert.equal(makeAsk({ ...base, church: '' }), null);
  assert.equal(canAskPastor('lacc'), true);
  assert.equal(canAskPastor(''), false);
});

test('목사님 질문: 비공개(익명)에도 소속 교회를 보여 준다', () => {
  const item = makeAsk(base);
  assert.equal(item.visibility, 'private');
  assert.equal(askChurchName(item, 'ko'), 'LA 중앙교회');
  assert.equal(askChurchName(item, 'en'), 'LA Central Church');
  assert.equal(askChurchName({ church: 'other' }, 'ko'), 'other');
  assert.ok(read('js/pastor-ui.js').includes('askChurchName(item, state.lang)'));
});

test('목사님 질문: 보내는 칸이 보안 규칙과 같다', () => {
  const rules = read('firestore.rules');
  const block = rules.slice(rules.indexOf('allow create: if signed()', rules.indexOf('match /pastorQuestions/{id}')));
  for (const op of ['hasOnly', 'hasAll']) {
    const keys = [...block.match(new RegExp(`keys\\(\\)\\.${op}\\(\\[([^\\]]*)\\]`))[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
    assert.deepEqual(keys.sort(), Object.keys(makeAsk({ ...base, shareOk: op === 'hasOnly' })).sort(), op); // shareOk 는 동의한 질문에만 있는 칸
  }
});

test('목사님 질문: 공유 글에 작성자 이름이 없고, 알림에 질문 내용이 없다', () => {
  const item = { ...makeAsk({ ...base, visibility: 'public' }), thread: [{ from: 'pastor', by: '김목사', text: '이렇습니다', at: 1 }] };
  const text = askShareText(item, { question: '질문', answer: '답변' });
  assert.equal(text, '요 3:16\n\n질문: 왜 그런가요?\n\n답변: 이렇습니다');
  assert.ok(!askShareText({ ...item, thread: [] }, { question: '질문', answer: '답변' }).includes('답변'));
  assert.deepEqual(askPush(2, 'ko'), { title: '새 질문이 도착했어요', body: '답변을 기다리는 새 질문 2개', tag: 'pastor-question' });
  assert.equal(askPush(1, 'xx').title, askPush(1, 'ko').title);
});

test('목사님 질문: 화면 id·글·저장 파일', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/id="(\w+)"/g)].map(m => m[1]));
  const src = read('js/pastor-ui.js');
  for (const m of src.matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(m[1]), `#${m[1]}`);
  for (const m of src.matchAll(/\bt\('(\w+)'\)/g)) for (const lang of ['ko', 'en', 'es']) assert.ok(T[lang][m[1]], `${lang} ${m[1]}`);
  for (const lang of ['ko', 'en', 'es']) for (const k of ['pq_private', 'pq_public', 'pqNotifyOn', 'pqSent', 'pqNotReady']) assert.ok(T[lang][k], `${lang} ${k}`);
  for (const f of ['pastor', 'pastor-ui']) {
    assert.ok(existsSync(new URL(`../js/${f}.js`, import.meta.url)));
    assert.ok(read('sw.js').includes(`'${f}'`), f);
  }
});

test('목사님 질문: 대화 글과 답 상태', () => {
  assert.deepEqual(makeMessage('asker', ' 또요 ', '홍길동', 5), { from: 'asker', by: '', text: '또요', at: 5 });
  assert.deepEqual(makeMessage('pastor', '답', '김목사', 6), { from: 'pastor', by: '김목사', text: '답', at: 6 });
  assert.equal(makeMessage('pastor', '  ', '김목사'), null);
  const a = { from: 'asker' }, p = { from: 'pastor' };
  assert.deepEqual([[], [p], [p, a]].map(thread => askState({ thread })), ['waiting', 'answered', 'again']);
  assert.deepEqual([[], [a], [p]].map(thread => isWaiting({ thread })), [true, true, false]);
});
