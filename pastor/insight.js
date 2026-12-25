// 질문 분석: 화면과 무관한 셈. 질문 내용은 밖으로 보내지 않고 이 기기에서만 셉니다.
import { BOOKS } from '../js/books.js';
import { isWaiting } from '../js/pastor.js';
import { chaptersIn } from '../js/shared.js';
import { ASK_TOPICS, topicName, topicOf } from '../js/ask-topics.js';
import { span } from './core.js';

export const PERIODS = [['90', '최근 3개월'], ['30', '최근 1개월'], ['365', '최근 1년'], ['all', '전체 기간']];
export const SCOPE_NAME = { church: '우리 교회', pastors: '목사님끼리', all: '모든 성도' };
const DAY = 86400000;

/** 첫 답까지 걸린 시간. 아직이면 null */
export const firstAnswerMs = q => { const m = (q.thread || []).find(x => x.from === 'pastor'); return m ? Math.max(0, m.at - q.createdAt) : null; };
/** 가운데 값: 몇 건만 아주 늦어도 흔들리지 않게 평균 대신 씁니다 */
export function median(list) {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
}
const monthKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const count = (list, keys) => { const n = new Map(); for (const x of list) for (const k of keys(x)) n.set(k, (n.get(k) || 0) + 1); return n; };

const numbers = (list, shared) => {
  const times = list.map(firstAnswerMs).filter(x => x !== null);
  return { received: list.length, waiting: list.filter(isWaiting).length, answered: times.length, rate: list.length ? Math.round((times.length / list.length) * 100) : null, wait: median(times), shared: list.filter(q => shared.has(q.id)).length };
};

/** period 날 수 또는 'all', church '' 이면 모두 */
export function summarize(questions, shares, { period = '90', church = '' } = {}, now = Date.now()) {
  const from = period === 'all' ? 0 : now - Number(period) * DAY, shared = new Map(shares.map(x => [x.id, x]));
  const list = questions.filter(q => q.createdAt >= from && (!church || q.church === church));
  const topics = count(list, q => [topicOf(q)]), books = count(list, q => [...new Set(chaptersIn(q.passage, q.text).map(r => Number(r.split('.')[0])))]);
  const byTopicWait = count(list.filter(isWaiting), q => [topicOf(q)]), months = count(list, q => [monthKey(q.createdAt)]);
  // 달마다: 질문이 없던 달도 0으로 보이게 이어 붙입니다 (최근 12달까지)
  const line = [];
  if (list.length) {
    const first = new Date(Math.min(...list.map(q => q.createdAt))), end = new Date(now);
    for (let d = new Date(end.getFullYear(), end.getMonth(), 1); line.length < 12 && (d >= new Date(first.getFullYear(), first.getMonth(), 1)); d = new Date(d.getFullYear(), d.getMonth() - 1, 1)) line.unshift([monthKey(d.getTime()), months.get(monthKey(d.getTime())) || 0]);
  }
  return {
    list, ...numbers(list, shared),
    scopes: Object.keys(SCOPE_NAME).map(k => [k, list.filter(q => shared.get(q.id)?.scope === k).length]),
    agreed: list.filter(q => q.shareOk === true).length,
    topics: ASK_TOPICS.map(x => ({ id: x.id, n: topics.get(x.id) || 0, waiting: byTopicWait.get(x.id) || 0 })).filter(x => x.n).sort((a, b) => b.n - a.n),
    books: [...books].map(([book, n]) => ({ book, name: BOOKS[book][0], n })).sort((a, b) => b.n - a.n || a.book - b.book),
    months: line,
    churches: [...new Set(list.map(q => q.church))].map(id => ({ id, ...numbers(list.filter(q => q.church === id), shared) })).sort((a, b) => b.received - a.received),
  };
}

const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+@-]/.test(s) ? `"${(/^[=+@-]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` : s; };
/** 엑셀로 여는 표. 숫자만 담고 질문·답변·이름은 넣지 않습니다 */
export function statsCsv(sum, periodName, churchName) {
  const rows = [['목사님 답변 분석', periodName], [], ['항목', '값'], ['받은 질문', sum.received], ['답한 질문', sum.answered], ['답할 질문', sum.waiting], ['첫 답까지 걸린 시간(가운데 값, 시간)', sum.wait === null ? '' : Math.round(sum.wait / 360000) / 10], ['나눈 문답', sum.shared],
    [], ['주제', '질문', '답할 질문'], ...sum.topics.map(x => [topicName(x.id), x.n, x.waiting]),
    [], ['달', '질문'], ...sum.months, [], ['성경', '질문'], ...sum.books.map(x => [x.name, x.n]),
    [], ['교회', '받은 질문', '답한 질문', '답할 질문', '나눈 문답'], ...sum.churches.map(c => [churchName(c.id), c.received, c.answered, c.waiting, c.shared])];
  return `﻿${rows.map(r => r.map(cell).join(',')).join('\r\n')}`;
}
export const waitText = ms => (ms === null ? '–' : span(ms) === '방금' ? '1분 안' : span(ms));
