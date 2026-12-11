/** FCM 응답은 보낸 메시지와 같은 순서입니다. 성공한 기기만 완료 처리합니다. */
export function recordDelivery(pending, responses, date, sentOn = {}, replySent = {}) {
  const sent = { ...sentOn }, replies = { ...replySent }, gone = [];
  responses.forEach((response, i) => {
    const target = pending[i];
    if (response.success) {
      sent[target.key] = date;
      if (target.fresh.length) replies[target.key] = Math.max(...target.fresh.map(q => q.repliedAt));
    } else if (/registration-token-not-registered|invalid-argument/.test(response.error?.code || '')) gone.push(target.token);
  });
  return { sentOn: sent, replySent: replies, gone, successCount: responses.filter(r => r.success).length };
}
