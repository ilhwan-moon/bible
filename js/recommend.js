// 공개 콘텐츠와 날짜만 사용한다. 독서 기록, 노트, 성향 정보는 입력하지 않는다.
import { weekday } from './plans.js';

export function recommendation(date, daily, { memory, plan = [], sermons = [] } = {}) {
  const valid = r => Number.isInteger(r?.book) && r.book >= 0 && r.book < 66 && Number.isInteger(r.chapter) && r.chapter > 0;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !realDate(date) || !valid(daily)) return null;
  const reading = plan.find(r => valid(r) && !r.done); // 모두 읽었으면 읽은 장을 다시 추천하지 않는다.
  // 읽기표의 본문은 장 전체를 제시하여 짧은 구절만 떼어 문맥을 단정하지 않는다.
  const ref = reading ? { book: reading.book, chapter: reading.chapter } : daily;
  const weeklyMemory = weekday(date) === 0 && memory?.entry ? memory.entry : null;
  const sermon = sermons.find(s => s && /^[-\w]{11}$/.test(s.id) && s.date <= date && s.date >= dateMinus(date, 8) && s.sun);
  return { kind: reading ? 'plan' : 'daily', ref, reasonKey: reading ? 'recPlan' : 'recDaily', memory: weeklyMemory, sermon };
}

function dateMinus(date, n) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function realDate(date) {
  const [y, m, d] = date.split('-').map(Number), x = new Date(Date.UTC(2000, 0, 1, 12));
  x.setUTCFullYear(y, m - 1, d);
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
}
