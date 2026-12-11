import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pendingQuestions, pendingCounts, unansweredReplies, newlyArrived } from '../js/pastor-questions.js';

test('소속 교회 새 질문을 먼저 보이고 신규 건수를 구분한다', () => {
  const items = [
    { id: 'a', church: 'other', createdAt: 30, reply: '' },
    { id: 'b', church: 'lacc', createdAt: 10, reply: '' },
    { id: 'c', church: 'lacc', createdAt: 20, reply: '' },
    { id: 'd', church: 'lacc', createdAt: 40, reply: '답', repliedAt: 50 },
  ];
  assert.deepEqual(pendingQuestions(items, 'lacc').map(q => q.id), ['c', 'b', 'a']);
  assert.deepEqual(pendingCounts(items, 'lacc', { b: true }), { own: 1, other: 1 });
  assert.deepEqual(unansweredReplies(items, { d: 49 }).map(q => q.id), ['d']);
  assert.deepEqual(unansweredReplies(items, { d: 50 }), []);
  assert.deepEqual(newlyArrived(items, 15).map(q => q.id), ['a', 'c']);
  assert.deepEqual(newlyArrived(items, 30), []);
});
