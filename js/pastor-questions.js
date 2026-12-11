// 목사님 답변함의 새 질문: 소속 교회 먼저, 그 뒤 다른 교회.
export function pendingQuestions(items, church, seen = {}) {
  return items.filter(q => !q.reply && !seen[q.id])
    .sort((a, b) => Number(b.church === church) - Number(a.church === church) || b.createdAt - a.createdAt);
}

export function pendingCounts(items, church, seen = {}) {
  const pending = pendingQuestions(items, church, seen);
  return { own: pending.filter(q => q.church === church).length, other: pending.filter(q => q.church !== church).length };
}

export function unansweredReplies(items, lastSeen = {}) {
  return items.filter(q => q.reply && q.repliedAt > (lastSeen[q.id] || 0));
}

/** 마지막 알림 이후 들어온 미답변 질문. 첫 접속 때도 누락하지 않습니다. */
export function newlyArrived(items, lastNotified = 0) {
  return items.filter(q => !q.reply && q.createdAt > lastNotified);
}
