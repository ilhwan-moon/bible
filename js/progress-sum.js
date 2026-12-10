// 현황 맨 위: 그해 통독 %(구약·신약), 연속, 달마다 읽은 장
import { BOOKS, OT_COUNT } from './books.js';
import { el } from './dom.js';
import { stats } from './progress.js';
import { state, t } from './store.js';
import { CHURCHES } from './config.js';
import { parsePlanEntry } from './ref.js';
import { addDays, weekday } from './plans.js';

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

// ── 교회 묵상 일정 현황표: 날짜별 본문, 그 주(일~토) 안에 읽었으면 ✓
const raw = new Map();
function churchRaw(id) {
  const c = CHURCHES.find(x => x.id === id);
  if (!c?.readingPlan) return Promise.resolve(null);
  if (!raw.has(id)) raw.set(id, fetch(c.readingPlan).then(r => r.json()).then(j => j.plan || {}).catch(e => { raw.delete(id); throw e; }));
  return raw.get(id);
}
/** 그 주에 읽은 장 'b.c' */
export function weekSet(log, d) {
  const start = addDays(d, -weekday(d)), out = new Set();
  for (let i = 0; i < 7; i++) for (const k of log[addDays(start, i)] || []) out.add(k);
  return out;
}
let tableMonth = '';
export function groupChurchWeeks(dates) {
  const groups = new Map();
  for (const date of dates) {
    const start = addDays(date, -weekday(date));
    if (!groups.has(start)) groups.set(start, []);
    groups.get(start).push(date);
  }
  return [...groups].map(([start, days]) => ({ start, days }));
}
export async function churchTable(box, year, now, go, churchId = state.church) {
  const church = CHURCHES.find(c => c.id === churchId);
  box.hidden = true;
  if (!church) return;
  let plan;
  try { plan = await churchRaw(church.id); } catch { return; }
  const dates = Object.keys(plan || {}).filter(d => d.startsWith(year + '-')).sort();
  if (!dates.length) return;
  const months = [...new Set(dates.map(d => d.slice(0, 7)))];
  if (!months.includes(tableMonth)) tableMonth = months.includes(now.slice(0, 7)) ? now.slice(0, 7) : months[months.length - 1];
  const sets = {};
  const setOf = d => (sets[addDays(d, -weekday(d))] ||= weekSet(state.log, d));
  let past = 0, done = 0;
  for (const d of dates) {
    const chs = plan[d].flatMap(parsePlanEntry);
    if (!chs.length || d > now) continue;
    past++;
    if (chs.every(c => setOf(d).has(`${c.book}.${c.chapter}`))) done++;
  }
  const currentWeek = addDays(now, -weekday(now));
  const currentWeekEnd = addDays(currentWeek, 6);
  const monthDates = dates.filter(d => d.startsWith(tableMonth) || (tableMonth === now.slice(0, 7) && d >= currentWeek && d <= currentWeekEnd));
  const rows = monthDates.map(d => {
    const items = plan[d].map(String), set = setOf(d);
    const chs = items.flatMap(parsePlanEntry);
    const n = chs.filter(c => set.has(`${c.book}.${c.chapter}`)).length;
    const st = !chs.length ? '—' : n === chs.length ? '✓' : n ? `${n}/${chs.length}` : d < now ? '·' : d === now ? t('tabToday') : '';
    return el('tr', { class: `${d === now ? 'now' : ''}${weekday(d) === 0 ? ' sun' : ''}` },
      el('td', { class: 'ct-d' }, el('b', {}, `${+d.slice(5, 7)}/${+d.slice(8)}`), el('small', {}, new Date(d + 'T12:00').toLocaleDateString(state.lang, { weekday: 'short' }))),
      el('td', {}, items.map(it => {
        const cs = parsePlanEntry(it);
        if (!cs.length) return el('span', { class: 'ct-rv' }, it.replace(/[()]/g, ''));
        const ok = cs.every(c => set.has(`${c.book}.${c.chapter}`));
        return el('button', { type: 'button', class: `ct-c${ok ? ' ok' : ''}`, onclick: () => go(cs[0]) }, (ok ? '✓ ' : '') + it);
      })),
      el('td', { class: `ct-s${n && n === chs.length ? ' ok' : ''}` }, st));
  });
  const shortDate = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const weeks = groupChurchWeeks(monthDates).map(({ start, days }) => {
    const first = monthDates.indexOf(days[0]);
    const current = start === currentWeek;
    return el('details', { class: `ct-week${current ? ' current' : ''}`, open: current },
      el('summary', {}, `${shortDate(start)}–${shortDate(addDays(start, 6))}`, current ? el('b', {}, t('thisWeek')) : null,
        el('small', {}, t('days').replace('{n}', days.length))),
      el('div', { class: 'ct-wrap' }, el('table', { class: 'ct' }, el('tbody', {}, rows.slice(first, first + days.length)))));
  });
  box.replaceChildren(
    el('div', { class: 'card-head' }, el('h3', {}, '⛪ ' + fill(t('churchTable'), { church: church.name[state.lang] })),
      el('select', { 'aria-label': t('month'), onchange: e => { tableMonth = e.target.value; churchTable(box, year, now, go, churchId); } },
        months.map(m => { const o = new Option(new Date(m + '-15T12:00').toLocaleDateString(state.lang, { month: 'long' }), m); o.selected = m === tableMonth; return o; }))),
    el('p', { class: 'small' }, fill(t('churchTableSum'), { done, past })),
    el('div', { class: 'ct-weeks' }, weeks));
  box.hidden = false;
}
