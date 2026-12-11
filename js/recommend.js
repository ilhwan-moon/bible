// 공개 콘텐츠와 날짜만 사용한다. 독서 기록, 노트, 성향 정보는 입력하지 않는다.
import { weekday } from './plans.js';

export function recommendation(date, daily, { memory, plan = [], sermons = [] } = {}) {
  const valid = r => Number.isInteger(r?.book) && r.book >= 0 && r.book < 66 && Number.isInteger(r.chapter) && r.chapter > 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !valid(daily)) return null;
  const reading = plan.find(valid);
  // 읽기표의 본문은 장 전체를 제시하여 짧은 구절만 떼어 문맥을 단정하지 않는다.
  if (reading) return { kind: 'plan', ref: { book: reading.book, chapter: reading.chapter }, reason: '오늘의 묵상 계획 본문' };
  if (weekday(date) === 0 && memory?.entry) return { kind: 'memory', ref: daily, reason: '이번 주 성구암송과 함께 읽기', memory: memory.entry };
  const sermon = sermons.find(s => s && /^[-\w]{11}$/.test(s.id) && s.date <= date && s.date >= dateMinus(date, 8) && s.sun);
  if (sermon) return { kind: 'sermon', ref: daily, reason: '최근 주일 말씀과 함께 읽기', sermon };
  return { kind: 'daily', ref: daily, reason: '날짜에 따라 돌아가며 읽는 말씀' };
}

function dateMinus(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}
