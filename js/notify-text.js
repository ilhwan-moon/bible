// 매일 알림 글. 보내는 곳(scripts/notify.mjs, GitHub Actions)과 시험이 함께 씁니다. 화면과 무관한 순수 함수만 둡니다.
import { BOOKS, LANG_COL } from './books.js';
import { BRAND } from './brand.js';
import { daysBetween, itemsOn, weekday } from './plans.js';
import { day } from './progress.js';

const TEXT = {
  ko: { today: '오늘 읽을 곳', none: '오늘도 말씀과 함께하세요.', memory: '이번 주 성구암송', more: '외 {n}곳' },
  en: { today: 'Today’s reading', none: 'Spend a moment in the Word today.', memory: 'Memory verse this week', more: '+{n} more' },
  es: { today: 'Lectura de hoy', none: 'Dedique hoy un momento a la Palabra.', memory: 'Versículo para memorizar', more: 'y {n} más' },
};

export function label(it, lang) {
  const name = BOOKS[it.book][LANG_COL[lang]];
  if (lang === 'ko') return `${name} ${it.chapter}${it.book === 18 ? '편' : '장'}${it.from || it.to ? ` ${it.from || 1}–${it.to || ''}절` : ''}`;
  return `${name} ${it.chapter}${it.from || it.to ? `:${it.from || 1}–${it.to || ''}` : ''}`;
}

/** 이번 주 성구암송: 기준 주(일요일)부터 한 주에 한 항목씩 */
export function weekVerse(data, date, lang) {
  const anchor = data?.anchors?.[0], list = data?.entries;
  if (!anchor || !list?.length) return null;
  const sunday = daysBetween(anchor.week, date) - weekday(date) + weekday(anchor.week);
  const i = ((anchor.index + Math.floor(sunday / 7)) % list.length + list.length) % list.length;
  const e = list[i], col = LANG_COL[lang];
  return { ref: e.r[col], text: e.v.map(v => v[lang]).join(' ') };
}

/**
 * state: 계정에 저장된 상태, date: 그 사람의 오늘(YYYY-MM-DD), memory: 성구암송 자료(일요일에만)
 * → { title, body } 또는 오늘 읽을 곳을 이미 다 읽었으면 null
 */
export function message(state, date, lang, memory) {
  const tx = TEXT[lang] || TEXT.ko;
  const plans = (state.plans || []).filter(p => date >= p.start);
  const items = plans.flatMap(p => day({ done: state.done || {} }, p, date));
  const scheduled = plans.some(p => itemsOn(p, date).length);
  const todo = items.filter(it => !it.done);
  const verse = weekday(date) === 0 && memory ? weekVerse(memory, date, lang) : null;
  if (scheduled && !todo.length && !verse) return null;
  const seen = new Set();
  const names = todo.filter(it => { const k = `${it.book}.${it.chapter}.${it.from || ''}`; if (seen.has(k)) return false; seen.add(k); return true; }).map(it => label(it, lang));
  const shown = names.slice(0, 4).join(', ') + (names.length > 4 ? ' ' + tx.more.replace('{n}', names.length - 4) : '');
  const lines = [names.length ? `${tx.today}: ${shown}` : scheduled ? '' : tx.none];
  if (verse) lines.push(`${tx.memory}: ${verse.ref} ${verse.text}`);
  return { title: BRAND.name[lang] || BRAND.name.ko, body: lines.filter(Boolean).join('\n').slice(0, 400) };
}

/** 그 사람이 정한 시각이 지났고 오늘 아직 안 보냈는지 (now: Date, tz: 'America/Los_Angeles') */
export function due(prefs, now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: prefs.tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map(p => [p.type, p.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  const minutes = +parts.hour * 60 + +parts.minute;
  const [h, m] = String(prefs.time || '07:00').split(':').map(Number);
  const late = minutes - (h * 60 + m);
  return { date, send: prefs.lastSent !== date && late >= 0 && late < 180 }; // 3시간 넘게 늦었으면 그날은 건너뜀
}
