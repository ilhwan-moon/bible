// 목사님께 질문: 보낼 문서·공유 글·알림 글. 화면과 무관해 시험과 scripts/notify.mjs 가 함께 씁니다.
// 질문 pastorQuestions/{id} 에는 작성자 UID 를 넣지 않습니다. 소유 표시는 pastorQuestions/{id}/owner/{uid} (본인만 읽음, firestore.rules)
import { CHURCHES } from './config.js';

export const PQ_MAX = 2000;
export const PQ_ANSWER_MAX = 4000;
export const PQ_VISIBILITY = ['private', 'public'];

export const canAskPastor = churchId => Boolean(CHURCHES.find(c => c.id === churchId)?.askPastor);

/** 질문 카드에 보일 질문자의 소속 교회 이름. 비공개(익명)에도 보입니다 */
export const askChurchName = (item, lang) => {
  const c = CHURCHES.find(x => x.id === item.church);
  return c?.name[lang] || c?.name.ko || item.church || '';
};

/** 보낼 문서. 비공개는 이름도 넣지 않습니다. 칸을 바꾸면 firestore.rules 도 함께 */
export function makeAsk({ church, visibility, text, passage, name }, now = Date.now()) {
  const body = String(text || '').trim().slice(0, PQ_MAX);
  if (!body || !canAskPastor(church) || !PQ_VISIBILITY.includes(visibility)) return null;
  return {
    church, visibility, name: visibility === 'public' ? String(name || '') : '', text: body, passage: String(passage || '').slice(0, 200),
    createdAt: now, answer: '', answeredAt: 0, answeredBy: '', notified: false,
  };
}

/** 공유하는 글: 질문(과 답변)만. 작성자 이름은 넣지 않습니다 */
export function askShareText(item, { question, answer }) {
  return [item.passage, `${question}: ${item.text}`, item.answer ? `${answer}: ${item.answer}` : ''].filter(Boolean).join('\n\n');
}

const PUSH = {
  ko: { title: '새 질문이 도착했어요', body: '답변을 기다리는 새 질문 {n}개' },
  en: { title: 'New question', body: 'New questions waiting for an answer: {n}' },
  es: { title: 'Nueva pregunta', body: 'Preguntas nuevas en espera de respuesta: {n}' },
};
/** 목사님 알림 글. 질문 내용은 잠금 화면에 보이지 않게 넣지 않습니다 */
export function askPush(count, lang) {
  const tx = PUSH[lang] || PUSH.ko;
  return { title: tx.title, body: tx.body.replace('{n}', count), tag: 'pastor-question' };
}
