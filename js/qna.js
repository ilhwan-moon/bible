// 문답 모음(공개): 데이터 규칙. 저장은 Firestore qna/{id} (누구나 읽고 앱 주인만 씀, firestore.rules)
// 문답 { id, q, a, by, src, d, refs, createdAt, updatedAt } — 공개되는 칸만 둡니다. 계정·개인 기록 정보는 넣지 않습니다.
import { A_MAX, Q_MAX, questionText } from './questions.js';
import { cleanRef } from './study.js';

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max).trim() : '');
const num = v => (Number.isFinite(v) ? v : 0);

/** 질문·답·답한 분이 모두 있어야 합니다. 칸을 바꾸면 firestore.rules 도 함께 */
export function cleanQna(n) {
  if (!n || typeof n.id !== 'string' || !/^[a-z0-9]{3,30}$/.test(n.id)) return null;
  const out = {
    id: n.id, q: str(n.q, Q_MAX), a: str(n.a, A_MAX), by: str(n.by, 60), src: str(n.src, 120),
    d: /^\d{4}-\d{2}-\d{2}$/.test(n.d) ? n.d : '', refs: (Array.isArray(n.refs) ? n.refs : []).map(cleanRef).filter(Boolean).slice(0, 10),
    createdAt: num(n.createdAt), updatedAt: num(n.updatedAt),
  };
  return out.q && out.a && out.by ? out : null;
}

/** 질문·답·답한 분·출처·성경 구절에서 여러 낱말 AND 검색. 최근에 올린 것부터 */
export function searchQna(list, q = '') {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter(n => {
    const text = questionText({ q: n.q, refs: n.refs, answers: [{ x: n.a, by: n.by, src: n.src, d: '', at: 0 }] });
    return words.every(w => text.includes(w));
  }).sort((a, b) => b.createdAt - a.createdAt);
}
