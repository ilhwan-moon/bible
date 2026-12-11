// 목사님께 묻기: 보낼 문서와 답글 정리. 저장은 Firestore pastorQuestions/{id} (firestore.rules)
// 목사님이 읽는 질문 문서에는 누가 보냈는지 알 수 있는 값(uid·이메일)을 넣지 않습니다.
import { A_MAX, Q_MAX, Q_STATUS } from './questions.js';
import { cleanRef } from './study.js';

export const REPLY_MAX = A_MAX;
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

/** 아직 펼쳐 보지 않은 목사님 답변 id */
export const unseenReplies = (items, seen) => items.filter(n => !n.deleted).flatMap(n => (n.answers || []).filter(a => a.pastor && !a.gone && !seen.has(a.id)).map(a => a.id));
