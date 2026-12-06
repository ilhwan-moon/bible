// 읽기 화면의 "오늘 읽을 곳" 안내: 읽기표 항목 하나를 열면 그날 읽을 곳 전체와 다음 곳을 보여 줍니다
import { $, el } from './dom.js';
import { prepare, today } from './plans.js';
import { day } from './progress.js';
import { itemLabel, state, t } from './store.js';

let guideDay = '', go = () => {}, req = 0;
export const initGuide = onGo => { go = onGo; };
export const setGuideDay = d => { guideDay = d || today(); };

const fmt = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;

export async function renderGuide() {
  const mine = ++req, d = guideDay || today();
  const active = state.plans.filter(p => d >= p.start);
  const top = $('guideTop'), end = $('guideEnd');
  if (!active.length) { top.hidden = end.hidden = true; return; }
  await prepare(active).catch(() => {});
  if (mine !== req) return;
  const seen = new Set();
  const items = active.flatMap(p => day(state, p, d)).filter(it => { const k = `${it.book}.${it.chapter}.${it.from || ''}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const here = it => it.book === state.book && it.chapter === state.chapter;
  if (!items.some(here)) { top.hidden = end.hidden = true; return; }
  const left = items.filter(it => !it.done && !here(it));
  const doneN = items.filter(it => it.done).length;
  const next = left[0];
  const when = d === today() ? t('guideToday') : t('guideDay').replace('{d}', fmt(d));
  const open = it => go({ book: it.book, chapter: it.chapter, verse: it.from || null, day: d });
  const chips = items.map(it => el('button', { type: 'button', class: `chip guide-chip${it.done ? ' done' : ''}${here(it) ? ' here' : ''}`, 'aria-current': here(it) ? 'true' : null, onclick: () => open(it) }, (it.done ? '✓ ' : '') + itemLabel(it)));
  top.replaceChildren(
    el('span', { class: 'small' }, `${when} ${doneN}/${items.length}`),
    next ? el('button', { type: 'button', class: 'link', onclick: () => open(next) }, t('guideNext') + ': ' + itemLabel(next) + ' ›') : el('span', { class: 'small' }, t('guideAllDone')));
  end.replaceChildren(
    el('h3', {}, `${when} · ${doneN}/${items.length}`),
    el('div', { class: 'chips' }, chips),
    next ? el('button', { type: 'button', class: 'primary', onclick: () => open(next) }, t('guideNext') + ': ' + itemLabel(next) + ' ›')
      : el('p', { class: 'small' }, items.every(it => it.done) ? t('guideAllDone') : t('guideLast')));
  top.hidden = end.hidden = false;
}
