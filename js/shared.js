// 나눈 문답: 나눌 문서 만들기, 관련 말씀, 찾기. 화면과 무관해 목사님 답변 사이트·매일 성경 앱·시험이 함께 씁니다.
// 문서 pastorShared/{질문 id} 에는 질문자를 짐작할 값(이름·UID·질문한 때)을 넣지 않습니다. 칸을 바꾸면 firestore.rules 도 함께
import { plainText } from './answer-text.js';
import { ASK_TOPICS } from './ask-topics.js';
import { findRefs } from './ref.js';

export const SCOPES = ['church', 'pastors', 'all'];
export const SHARE_Q_MAX = 2000;
export const SHARE_A_MAX = 8000;
export const SHARE_REFS_MAX = 20;

/** 글에 적힌 말씀 → ['책.장', …] 중복 없이. 책은 0부터 (주소의 ?book= 과 같음) */
export const chaptersIn = (...texts) => [...new Set(texts.flatMap(t => findRefs(t).map(r => `${r.ref.book}.${r.ref.chapter}`)))].slice(0, SHARE_REFS_MAX);

/** 이 질문을 이 범위로 나눠도 되는가. 'consent' 질문자 동의가 없음 · 'answer' 답이 없음 · '' 가능 */
export function shareBlock(q, scope) {
  if (!q.answer) return 'answer';
  return q.shareOk === true || (q.visibility === 'public' && scope === 'church') ? '' : 'consent';
}

/** 나눌 문서. 나눌 수 없으면 null */
export function makeShare(q, { scope, question, answer, verses = '', topic = '', showName = false }, old = null, now = Date.now()) {
  const ask = String(question || '').trim(), reply = String(answer || '').trim(), passage = String(verses || '').trim().slice(0, 200);
  if (!SCOPES.includes(scope) || shareBlock(q, scope) || !ask || !reply || ask.length > SHARE_Q_MAX || reply.length > SHARE_A_MAX) return null;
  return {
    scope, church: scope === 'church' ? q.church : '', question: ask, answer: reply, passage, refs: chaptersIn(passage, ask, reply),
    topic: ASK_TOPICS.some(x => x.id === topic) ? topic : 'etc', by: showName ? q.answeredBy || '' : '', at: old?.at || now, updatedAt: now,
  };
}

const PERSON = /(?<![가-힣])(?!(?:우리|저희|여러|모든|다른|어떤|많은|그런|이런|젊은|같은|교회)\s?[가-힣])[가-힣]{2,4}\s?(?:집사|권사|장로|성도|형제|자매|전도사|사모|선교사|구역장|청년|학생|씨)(?:님)?/g;
/** 누구인지 짐작할 수 있는 표현. 막지는 않고 나누기 전에 보여 줍니다 */
export function identityHints(text) {
  const t = String(text || '');
  return [...new Set([
    ...(t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []),
    ...(t.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]?\d{4}|\b\d{10,11}\b/g) || []),
    ...(t.match(PERSON) || []).map(x => x.trim()),
    ...(t.match(/제 이름은\s*\S+|저는\s*[가-힣]{2,4}(?:입니다|이라고)/g) || []),
    ...(t.match(/(?:제|저희|우리)\s?(?:아내|남편|아들|딸|어머니|아버지|시어머니|시아버지|며느리|사위|장모|장인|부모님)/g) || []),
  ])];
}

/** 받은 문서의 말씀 자리를 다듬습니다. 모양이 틀린 값 하나가 목록 전체를 멈추지 않게 */
export const tidyShare = x => ({ ...x, refs: (Array.isArray(x.refs) ? x.refs : []).filter(r => /^\d{1,2}\.\d{1,3}$/.test(r) && parseInt(r, 10) < 66) });
const flat = t => String(t || '').replace(/\s/g, '').toLowerCase();
/** 새 것부터. words 띄어쓰기 무시, topic 주제 id, book 책 번호 */
export function findShared(list, { words = '', topic = '', book = '' } = {}) {
  const key = flat(words);
  return list.filter(x => (!topic || x.topic === topic) && (book === '' || x.refs.some(r => r.split('.')[0] === String(book)))
    && (!key || flat([x.question, plainText(x.answer), x.passage].join(' ')).includes(key))).sort((a, b) => b.at - a.at);
}
export const inChapter = (list, book, chapter) => findShared(list).filter(x => x.refs.includes(`${book}.${chapter}`));
/** 권별 개수 [[책 번호, 개수]…] 성경 차례대로 */
export function booksOf(list) {
  const n = new Map();
  for (const x of list) for (const b of new Set(x.refs.map(r => Number(r.split('.')[0])))) n.set(b, (n.get(b) || 0) + 1);
  return [...n].sort((a, b) => a[0] - b[0]);
}
/** 복사·공유하는 글 */
export const sharedText = (x, { question, answer }) => [x.passage, `${question}: ${x.question}`, `${answer}${x.by ? ` (${x.by})` : ''}: ${plainText(x.answer)}`].filter(Boolean).join('\n\n');
