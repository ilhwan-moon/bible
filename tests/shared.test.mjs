import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blocks, inline, plainText, safeUrl } from '../js/answer-text.js';
import { ASK_TOPICS, guessTopic, topicOf } from '../js/ask-topics.js';
import { makeAsk } from '../js/pastor.js';
import { booksOf, chaptersIn, findShared, identityHints, inChapter, makeShare, shareBlock, sharedText, tidyShare } from '../js/shared.js';
import { median, statsCsv, summarize } from '../pastor/insight.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const q = { id: 'q1', church: 'lacc', visibility: 'private', shareOk: true, name: '', text: '기도가 어렵습니다', passage: '빌 4:6', createdAt: 1000, answer: '답', answeredAt: 5000, answeredBy: '김목사', thread: [{ from: 'pastor', by: '김목사', text: '답', at: 5000 }] };
const form = { scope: 'all', question: '기도가 어렵습니다', answer: '**꾸준히** 하세요. 요 3:16', verses: '빌립보서 4:6-7', topic: 'prayer', showName: true };

test('답변 서식: 굵게·목록·인용·링크, 예전 글은 그대로', () => {
  assert.deepEqual(blocks('첫 줄\n둘째 줄\n\n셋째'), [{ type: 'p', lines: ['첫 줄', '둘째 줄', '', '셋째'] }]);
  assert.deepEqual(blocks('안내\n- 하나\n- 둘\n> 말씀\n> (요 3:16)\n끝').map(b => [b.type, b.lines.length]), [['p', 1], ['ul', 2], ['quote', 2], ['p', 1]]);
  assert.deepEqual(inline('가 **나** 다'), [{ text: '가 ' }, { text: '나', bold: true }, { text: ' 다' }]);
  assert.deepEqual(inline('[설교](https://youtu.be/a) 끝'), [{ text: '설교', url: 'https://youtu.be/a' }, { text: ' 끝' }]);
  assert.deepEqual(inline('주소 https://a.com/b. 끝').map(x => x.text), ['주소 ', 'https://a.com/b', '.', ' 끝']);
  assert.deepEqual(inline('https://youtu.be/abc를 보세요').map(x => x.text), ['https://youtu.be/abc', '를', ' 보세요']);
  for (const [t, link] of [['https://a.com/x입니다.', 'https://a.com/x'], ['https://a.com/x까지 보세요', 'https://a.com/x'], ['https://ko.wikipedia.org/wiki/예수.', 'https://ko.wikipedia.org/wiki/예수'], ['https://a.com/가이드', 'https://a.com/가이드'], ['https://a.com/가', 'https://a.com/가']]) assert.equal(inline(t)[0].text, link);
  assert.deepEqual(inline('비번은 ****, 아이디는 ****'), [{ text: '비번은 ****, 아이디는 ****' }]);
  assert.deepEqual(inline('**2 * 3**'), [{ text: '2 * 3', bold: true }]);
  assert.deepEqual(inline('**[글](https://a.com/)**'), [{ text: '글', bold: true, url: 'https://a.com/' }]);
  assert.deepEqual(inline('2 * 3 ** 4 -5'), [{ text: '2 * 3 ** 4 -5' }]);
  assert.equal(plainText('**굵게** [설교](https://a.com/x)\n- 하나'), '굵게 설교 (https://a.com/x)\n\n• 하나');
});
test('답변 서식: 위험한 주소와 태그는 글자로만', () => {
  for (const bad of ['javascript:alert(1)', 'http://a.com', 'data:text/html,x', 'https://good.com@evil.com', 'https://localhost', '//a.com', '']) assert.equal(safeUrl(bad), '', bad);
  assert.deepEqual(inline('[눌러](javascript:alert(1))'), [{ text: '[눌러](javascript:alert(1))' }]);
  assert.deepEqual(inline('<img src=x onerror=alert(1)>'), [{ text: '<img src=x onerror=alert(1)>' }]);
  for (const f of ['js/answer-text.js', 'js/shared-ui.js', 'pastor/share.js', 'pastor/editor.js', 'pastor/stats.js', 'pastor/app.js']) assert.doesNotMatch(read(f), /innerHTML|insertAdjacentHTML|insertHTML/, f);
});
test('나눔: 문서에 질문자를 짐작할 값이 없고 규칙의 칸과 같다', () => {
  const doc = makeShare({ ...q, visibility: 'public', name: '박성도' }, form, null, 9);
  const block = read('firestore.rules').split('function shareable')[1];
  for (const op of ['hasOnly', 'hasAll']) assert.deepEqual([...block.match(new RegExp(`keys\\(\\)\\.${op}\\(\\[([^\\]]*)`))[1].matchAll(/'(\w+)'/g)].map(m => m[1]).sort(), Object.keys(doc).sort());
  assert.ok(!JSON.stringify(doc).includes('박성도') && !JSON.stringify(doc).includes('1000') && !JSON.stringify(doc).includes('lacc'));
  assert.deepEqual(doc.refs, ['49.4', '42.3']);
  assert.equal(makeShare(q, { ...form, showName: false }).by, '');
  assert.equal(makeShare(q, { ...form, scope: 'church' }).church, 'lacc');
  assert.deepEqual([makeShare(q, form, { at: 3 }, 9).at, makeShare(q, form, { at: 3 }, 9).updatedAt], [3, 9]);
});
test('나눔: 동의가 없으면 나누지 못하고, 공개 글은 같은 교회에만', () => {
  const no = { ...q, shareOk: undefined };
  for (const scope of ['church', 'pastors', 'all']) assert.equal(shareBlock(no, scope), 'consent');
  assert.equal(shareBlock({ ...no, visibility: 'public' }, 'church'), '');
  assert.equal(shareBlock({ ...no, visibility: 'public' }, 'all'), 'consent');
  assert.equal(shareBlock({ ...q, answer: '' }, 'all'), 'answer');
  assert.equal(makeShare(no, form), null);
  assert.equal(makeShare(q, { ...form, question: ' ' }), null);
  assert.equal('shareOk' in makeAsk({ church: 'lacc', visibility: 'private', text: 'x' }), false);
  assert.equal(makeAsk({ church: 'lacc', visibility: 'private', text: 'x', shareOk: true }).shareOk, true);
});
test('나눔: 누구인지 짐작할 말을 찾는다', () => {
  assert.deepEqual(identityHints('저는 김철수입니다. 박은혜 집사님과 213-555-1234, a@b.com'), ['a@b.com', '213-555-1234', '박은혜 집사님', '저는 김철수입니다']);
  assert.deepEqual(identityHints('요한복음 3:16 말씀이 궁금합니다. 2026년 12월 25일'), []);
});
test('나눔: 찾기·장별·권별', () => {
  const list = [{ id: 'a', question: '용서란?', answer: '**마음**', passage: '', refs: ['39.18'], topic: 'relation', at: 1 }, { id: 'b', question: '기도', answer: '빌립보서', passage: '', refs: ['49.4', '49.2'], topic: 'prayer', at: 2 }];
  assert.deepEqual(findShared(list).map(x => x.id), ['b', 'a']);
  assert.deepEqual(findShared(list, { words: '용 서' }).map(x => x.id), ['a']);
  assert.deepEqual(findShared(list, { book: '49' }).map(x => x.id), ['b']);
  assert.deepEqual(inChapter(list, 39, 18).map(x => x.id), ['a']);
  assert.deepEqual(tidyShare({ refs: ['42.3', '99.1', 7, { a: 1 }] }).refs, ['42.3']);
  assert.deepEqual(booksOf(list), [[39, 1], [49, 1]]);
  assert.deepEqual(chaptersIn('요 3:16, 시편 23편', '요한복음 3:5'), ['42.3', '18.23']);
  assert.equal(sharedText({ ...list[0], by: '김목사' }, { question: '질문', answer: '답변' }), '질문: 용서란?\n\n답변 (김목사): 마음');
});
test('주제: 목사님이 고른 것이 먼저, 없으면 낱말로', () => {
  assert.equal(guessTopic('기도를 해도 응답이 없습니다'), 'prayer');
  assert.equal(guessTopic('이 구절은 무슨 뜻인가요'), 'verse');
  assert.equal(guessTopic('이 구절은 무슨 뜻인가요'), 'verse'); // 되풀이해도 같게
  assert.equal(guessTopic('안녕하세요'), 'etc');
  assert.equal(guessTopic('죄송합니다. 직장 문제입니다'), 'work');
  assert.equal(guessTopic('예술과 기술'), 'etc');
  assert.equal(topicOf({ topic: 'work', text: '기도' }), 'work');
  assert.equal(topicOf({ topic: '없는것', text: '기도' }), 'prayer');
  for (const x of ASK_TOPICS) assert.ok(x.id.length <= 20 && x.name.ko && x.name.en && x.name.es);
});
test('분석: 숫자가 맞고, 내려받는 표에 질문 내용이 없다', () => {
  const now = Date.UTC(2026, 11, 20), day = 86400000;
  const list = [{ ...q, createdAt: now - day, thread: [{ from: 'pastor', at: now - day + 7200000, text: '답', by: '김목사' }] }, { ...q, id: 'q2', church: 'sf', createdAt: now - 2 * day, thread: [], answer: '' }, { ...q, id: 'q3', createdAt: now - 200 * day }];
  const s = summarize(list, [{ id: 'q1', scope: 'all' }], { period: '90' }, now);
  assert.deepEqual([s.received, s.answered, s.waiting, s.wait, s.shared], [2, 1, 1, 7200000, 1]);
  assert.deepEqual(s.topics, [{ id: 'prayer', n: 2, waiting: 1 }]);
  assert.deepEqual(s.churches.map(c => [c.id, c.received]), [['lacc', 1], ['sf', 1]]);
  assert.equal(summarize(list, [], { period: 'all' }, now).months.reduce((n, m) => n + m[1], 0), 3);
  assert.equal(summarize(list, [], { period: 'all', church: 'sf' }, now).received, 1);
  assert.equal(summarize([], [], {}, now).wait, null);
  assert.equal(median([1, 3, 2, 10]), 2.5);
  const csv = statsCsv(s, '최근 3개월', id => (id === 'sf' ? '=악성' : id));
  assert.ok(csv.startsWith('﻿') && !csv.includes(q.text) && !csv.includes('김목사') && csv.includes(`"'=악성"`));
});
