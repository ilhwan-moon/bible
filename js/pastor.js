// 목사님께 묻기: 보낼 문서와 답글 정리. 저장은 Firestore pastorQuestions/{id} (firestore.rules)
// 목사님이 읽는 질문 문서에는 누가 보냈는지 알 수 있는 값(uid·이메일)을 넣지 않습니다.
import { A_MAX, Q_MAX, Q_STATUS } from './questions.js';
import { cleanRef } from './study.js';

export const REPLY_MAX = A_MAX;
export const PAGE = 100;
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

/** 보낼 질문. 익명이면 이름을 비웁니다. 칸을 바꾸면 firestore.rules 도 함께 */
export function makePastorQuestion(n, { anon = true, name = '' } = {}, now = Date.now()) {
  const text = str(n?.q, Q_MAX).trim();
  if (!text) return null;
  return { text, refs: (n.refs || []).map(cleanRef).filter(Boolean).slice(0, 10), name: anon ? '' : str(name, 200), createdAt: now, status: 'waiting' };
}

/** 받은 질문 문서를 화면에 쓸 모양으로 (남이 쓴 값이라 다시 거릅니다) */
export const cleanPastorQuestion = d => ({
  id: str(d.id, 30), text: str(d.text, Q_MAX), refs: (Array.isArray(d.refs) ? d.refs : []).map(cleanRef).filter(Boolean).slice(0, 10),
  name: str(d.name, 200), createdAt: Number.isFinite(d.createdAt) ? d.createdAt : 0, status: Q_STATUS.includes(d.status) ? d.status : 'waiting',
});

export function makeReply(text, by, now = Date.now()) {
  const body = str(text, REPLY_MAX).trim();
  return body && by ? { by, text: body, createdAt: now } : null;
}

/**
 * 질문함 한 쪽 { items, next }. next 를 after 로 넘기면 이어서 받고, 끝이면 null. f 는 Firestore SDK 함수들.
 * 답 기다림: 상태로 거르고 문서 이름 순(앞부분이 쓴 시각이라 오래된 것부터). 답함: answeredAt 이 있는 문서만 최근 답글부터.
 * 둘 다 복합 색인 없이 됩니다.
 */
export async function questionPage(f, db, status, after = null, size = PAGE) {
  const order = status === 'answered' ? f.orderBy('answeredAt', 'desc') : f.where('status', '==', 'waiting');
  const { docs } = await f.getDocsFromServer(f.query(f.collection(db, 'pastorQuestions'), order, ...(after ? [f.startAfter(after)] : []), f.limit(size)));
  return { items: docs.map(d => ({ ...d.data(), id: d.id })), next: docs.length === size ? docs[docs.length - 1] : null };
}

/** 아직 펼쳐 보지 않은 목사님 답변 id */
export const unseenReplies = (items, seen) => items.filter(n => !n.deleted).flatMap(n => (n.answers || []).filter(a => a.pastor && !a.gone && !seen.has(a.id)).map(a => a.id));
