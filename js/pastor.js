// 목사님께 질문: 보낼 문서·공유 글·알림 글. 화면과 무관해 시험과 scripts/notify.mjs 가 함께 씁니다.
// 질문 pastorQuestions/{id} 에는 작성자 UID 를 넣지 않습니다. 소유 표시는 pastorQuestions/{id}/owner/{uid} (본인만 읽음, firestore.rules)
import { plainText } from './answer-text.js';
import { CHURCHES } from './config.js';

export const PQ_MAX = 2000;
export const PQ_ANSWER_MAX = 4000;
export const PQ_THREAD_MAX = 60;
export const PQ_VISIBILITY = ['private', 'public'];

export const canAskPastor = churchId => Boolean(CHURCHES.find(c => c.id === churchId)?.askPastor);

/** 질문 카드에 보일 질문자의 소속 교회 이름. 비공개(익명)에도 보입니다 */
export const askChurchName = (item, lang) => {
  const c = CHURCHES.find(x => x.id === item.church);
  return c?.name[lang] || c?.name.ko || item.church || '';
};

/** 보낼 문서. 비공개는 이름도 넣지 않습니다. 칸을 바꾸면 firestore.rules 도 함께 */
export function makeAsk({ church, visibility, text, passage, name, showName = false, shareOk = false }, now = Date.now()) {
  const body = String(text || '').trim().slice(0, PQ_MAX);
  if (!body || !canAskPastor(church) || !PQ_VISIBILITY.includes(visibility)) return null;
  return {
    // 이름은 공개 글이면서 질문자가 직접 동의한 경우에만 (기본 비공개)
    church, visibility, showName: visibility === 'public' && showName === true, name: visibility === 'public' && showName === true ? String(name || '') : '', text: body, passage: String(passage || '').slice(0, 200),
    createdAt: now, thread: [], answer: '', answeredAt: 0, answeredBy: '', notified: false,
    ...(shareOk === true ? { shareOk: true } : {}), // 이름 없이 나눠도 좋다는 동의. 켠 질문에만 칸이 있습니다
  };
}

/** 대화에 덧붙일 글. from: 'asker' | 'pastor'. 질문자 글에는 이름을 넣지 않습니다 */
export function makeMessage(from, text, by = '', now = Date.now()) {
  const body = String(text || '').trim().slice(0, PQ_ANSWER_MAX);
  return body ? { from, by: from === 'pastor' ? String(by) : '', text: body, at: now } : null;
}

const threadOf = item => item.thread || [];
/** 답을 기다리는가: 대화가 없거나 마지막 글이 질문자의 것 */
export const isWaiting = item => threadOf(item).at(-1)?.from !== 'pastor';
/** 'waiting' 첫 답 기다림 · 'again' 추가 질문에 답 기다림 · 'answered' */
export const askState = item => (!isWaiting(item) ? 'answered' : threadOf(item).some(m => m.from === 'pastor') ? 'again' : 'waiting');

/** 공유·복사하는 글: 질문과 대화만. 이름은 넣지 않습니다 */
export function askShareText(item, { question, answer }) {
  return [item.passage, `${question}: ${item.text}`, ...threadOf(item).map(m => `${m.from === 'pastor' ? answer : question}: ${m.from === 'pastor' ? plainText(m.text) : m.text}`)].filter(Boolean).join('\n\n');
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
