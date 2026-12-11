import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordDelivery } from '../js/notify-delivery.js';

test('한 기기 발송 실패는 그 기기의 답변 알림 완료로 기록하지 않는다', () => {
  const pending = [
    { key: 'a', token: 'token-a', fresh: [{ repliedAt: 20 }] },
    { key: 'b', token: 'token-b', fresh: [{ repliedAt: 20 }] },
    { key: 'c', token: 'token-c', fresh: [{ repliedAt: 20 }] },
  ];
  const result = recordDelivery(pending, [
    { success: true },
    { success: false, error: { code: 'messaging/unavailable' } },
    { success: false, error: { code: 'messaging/registration-token-not-registered' } },
  ], '2026-12-10', {}, {});
  assert.deepEqual(result.sentOn, { a: '2026-12-10' });
  assert.deepEqual(result.replySent, { a: 20 });
  assert.deepEqual(result.gone, ['token-c']);
  assert.equal(result.successCount, 1);
});
