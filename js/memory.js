// 이번 주 성구암송: 성구암송 앱(jungang-bulletin/memory)과 같은 자료·같은 계산으로 내 교회의 이번 주 구절을 정하고,
//  「외웠어요」는 내 계정(state.memorized = { 그 주 일요일: 외운 날 })에 저장해 다른 기기와 함께 씁니다.
import { addDays, weekday } from './plans.js';

const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const sundayOf = date => addDays(date, -weekday(date));
/** 그 주(일요일)의 암송 항목: 그 주보다 앞선 기준 주 중 가장 가까운 것부터 한 주에 한 항목 (성구암송 앱 entryFor 와 같음).
 *  말씀 목록은 모든 교회가 같고 기준 주만 다릅니다. 그 교회의 기준 주가 없으면 null (다른 교회 말씀을 대신 보이지 않음) */
export function memoryWeek(data, date, church = 'lacc') {
  const list = data?.entries, anchors = [...((church === 'lacc' ? data?.anchors : data?.churches?.[church]) || [])].sort((a, b) => b.week.localeCompare(a.week));
  if (!list?.length || !anchors.length) return null;
  const week = sundayOf(date), a = anchors.find(x => x.week <= week) || anchors.at(-1);
  const n = list.length, i = ((a.index + Math.round(days(a.week, week) / 7)) % n + n) % n;
  return { week, index: i, entry: list[i] };
}
const COL = { ko: 0, en: 1, es: 2 };
/** 보는 언어로: { ref, theme, verses: [{ n, text }] } */
export function memoryText(entry, lang) {
  const c = COL[lang] ?? 0;
  return { ref: entry.r[c] || entry.r[0], theme: entry.c?.[c] || '', verses: entry.v.map(v => ({ n: v.v.split(':')[1] || v.v, text: v[lang] || v.ko || '' })) };
}
/** 저장해 둔 외운 주들 정리 (일요일 날짜 → 외운 날) */
export function cleanMemorized(m) {
  const ok = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  return Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => ok(k) && ok(v)).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 520));
}
/** 이번 주부터 거꾸로 이어서 외운 주 수 (이번 주를 아직 안 외웠으면 지난주부터) */
export function memoryStreak(memorized, date) {
  let w = sundayOf(date), n = 0;
  if (!memorized[w]) w = addDays(w, -7);
  while (memorized[w]) { n++; w = addDays(w, -7); }
  return n;
}
