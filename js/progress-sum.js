// 현황 맨 위: 그해 통독 %(구약·신약), 연속, 달마다 읽은 장
import { BOOKS, OT_COUNT } from './books.js';
import { el } from './dom.js';
import { stats } from './progress.js';
import { state, t } from './store.js';

const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const TOTAL = BOOKS.reduce((s, b) => s + b[3], 0);
const OT_TOTAL = BOOKS.slice(0, OT_COUNT).reduce((s, b) => s + b[3], 0);

/** 그해에 한 번이라도 끝까지 읽은 장, 달마다 읽은 장 수 */
export function yearRead(log, year) {
  const seen = new Set(), months = Array(12).fill(0);
  for (const [d, list] of Object.entries(log)) {
    if (!d.startsWith(year + '-')) continue;
    months[+d.slice(5, 7) - 1] += list.length;
    for (const k of list) seen.add(k);
  }
  let ot = 0;
  for (const k of seen) if (+k.split('.')[0] < OT_COUNT) ot++;
  return { all: seen.size, ot, nt: seen.size - ot, months };
}

export function progressSummary(year, now, go) {
  const r = yearRead(state.log, year), st = stats(state, year, now);
  const pct = Math.round((r.all / TOTAL) * 1000) / 10;
  const max = Math.max(1, ...r.months);
  const bar = (n, total) => el('i', { style: `--w:${Math.max(0, Math.min(100, (n / total) * 100))}%` });
  const thisMonth = now.startsWith(year) ? +now.slice(5, 7) : 0;
  return [
    el('div', { class: 'ring', style: `--p:${pct}` }, el('b', {}, `${pct}%`), el('small', {}, fill(t('sumWhole'), { y: year }))),
    el('div', { class: 'sum-nums' },
      el('div', {}, el('b', {}, String(r.all)), el('small', {}, `/ ${TOTAL} ${t('chapterUnit')}`)),
      el('div', {}, el('b', {}, String(r.ot)), el('small', {}, `${t('ot')} / ${OT_TOTAL}`), bar(r.ot, OT_TOTAL)),
      el('div', {}, el('b', {}, String(r.nt)), el('small', {}, `${t('nt')} / ${TOTAL - OT_TOTAL}`), bar(r.nt, TOTAL - OT_TOTAL)),
      el('div', {}, el('b', {}, fill(t('days'), { n: st.streak })), el('small', {}, `🔥 ${t('streak')} · ${fill(t('best'), { n: st.best })}`))),
    el('div', { class: 'month-bars', 'aria-label': t('sumMonths') }, r.months.map((n, i) => el('div', { class: i + 1 === thisMonth ? 'now' : '', title: `${i + 1} · ${n}` },
      el('i', { style: `height:${Math.round((n / max) * 100)}%` }), el('small', {}, String(i + 1))))),
  ];
}
