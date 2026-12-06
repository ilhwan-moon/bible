// 내 기록 → 모아보기(그날 읽고 칠하고 쓰고 필기한 것)와 필기한 성경책
import { $, el } from './dom.js';
import { openPage, openShelf } from './ink.js';
import { langOf, pagesOf } from './ink-model.js';
import { notes } from './notes-store.js';
import { noteLabel, parseKey } from './study.js';
import { refLabel, state, t } from './store.js';
import { editNote } from './study-ui.js';

const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const two = n => String(n).padStart(2, '0');
export const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const label = d => new Date(d + 'T12:00').toLocaleDateString(state.lang, { month: 'short', day: 'numeric', weekday: 'short' });

/** 날짜마다 무엇을 했는지 { 날짜: { read, marks, notes, ink } } */
export function byDay({ log = {}, hl = {}, inkPages = {}, inkBooks = [] }, noteList = []) {
  const out = {};
  const at = d => (out[d] ||= { read: [], marks: [], notes: [], ink: [] });
  for (const [d, list] of Object.entries(log)) for (const k of list) { const [book, chapter] = k.split('.').map(Number); at(d).read.push({ book, chapter }); }
  for (const [k, m] of Object.entries(hl)) if (m.t) at(dayOf(m.t)).marks.push({ ...parseKey(k), ...m });
  for (const n of noteList) if (!n.deleted && (n.created || n.updated)) at(dayOf(n.created || n.updated)).notes.push(n);
  const live = new Set(inkBooks.filter(b => !b.archived).map(b => b.id));
  for (const b of inkBooks) if (live.has(b.id)) for (const p of pagesOf(inkPages, b.id)) for (const d of p.dates || []) at(d).ink.push({ ...p, name: b.name, color: b.color });
  return out;
}

let picked = '';
export function renderReview(go) {
  const days = byDay(state, Object.values(notes));
  const dates = Object.keys(days).filter(d => { const x = days[d]; return x.read.length || x.marks.length || x.notes.length || x.ink.length; }).sort().reverse();
  if (!dates.length) { $('reviewDates').replaceChildren(); $('reviewList').replaceChildren(el('p', { class: 'small' }, t('reviewEmpty'))); return; }
  if (!dates.includes(picked)) picked = dates[0];
  $('reviewDates').replaceChildren(...dates.slice(0, 60).map(d => el('button', { type: 'button', class: `date-chip${new Date(d + 'T12:00').getDay() === 0 ? ' sun' : ''}`, 'aria-pressed': String(d === picked), onclick: () => { picked = d; renderReview(go); } },
    el('small', {}, new Date(d + 'T12:00').toLocaleDateString(state.lang, { month: 'short', weekday: 'short' })), el('b', {}, String(+d.slice(8))))));
  const x = days[picked];
  const card = (title, rows) => rows.length ? el('section', { class: 'card' }, el('h3', {}, `${title} · ${rows.length}`), rows) : null;
  const ref = r => () => go({ book: r.book, chapter: r.chapter, verse: r.verse || null });
  const counts = c => [c.pen && `✍ ${c.pen}`, c.hl && `🖍 ${c.hl}`, c.text && `🔤 ${c.text}`, c.icon && `⭐ ${c.icon}`].filter(Boolean).join(' · ');
  $('reviewList').replaceChildren(...[
    el('h2', { class: 'review-day' }, label(picked)),
    card(t('reviewRead'), [el('div', { class: 'chips' }, x.read.map(r => el('button', { type: 'button', class: 'chip', onclick: ref(r) }, refLabel(r))))].filter(() => x.read.length)),
    card(t('reviewInk'), x.ink.map(p => el('button', { type: 'button', class: 'row-btn', onclick: () => openPage(p.nb, p.book, p.chapter, picked) },
      el('span', { class: 'ink-cover small-cover', style: `background:${p.color}` }, '✝'), el('span', { class: 'grow' }, el('b', {}, refLabel(p)), el('small', {}, p.name)), el('small', {}, counts(p.counts))))),
    card(t('reviewMarks'), x.marks.sort((a, b) => a.book - b.book || a.chapter - b.chapter || a.verse - b.verse).map(m => el('button', { type: 'button', class: `mark-row${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: ref(m) },
      el('span', { class: 'mark-ref' }, `${m.i ? m.i + ' ' : ''}${refLabel(m)}`), el('span', { class: 'mark-text' }, m.c || !m.p ? m.x || '' : m.p.map(p => `“${p[4]}”`).join(' · '))))),
    card(t('notes'), x.notes.map(n => el('button', { type: 'button', class: 'row-btn', onclick: () => editNote(n) }, el('span', { class: 'grow' }, el('b', {}, noteLabel(n, t('noteUntitled'))), el('small', {}, (n.body || '').slice(0, 80)))))),
  ].filter(Boolean));
}

/** 내 기록 → 필기: 성경책마다 필기한 장 */
export function renderInkPane() {
  const books = state.inkBooks.filter(b => !b.archived);
  $('inkPaneList').replaceChildren(
    ...(books.length ? books.map(b => {
      const pages = pagesOf(state.inkPages, b.id);
      return el('section', { class: 'card' },
        el('div', { class: 'ink-shelf-top' }, el('span', { class: 'ink-cover', style: `background:${b.color}` }, '✝'),
          el('div', { class: 'grow' }, el('b', {}, b.name), el('div', { class: 'small' }, `${langOf(b.lang)[2][state.lang]} · ${fill(t('inkPages'), { n: pages.length })}`))),
        pages.length ? el('div', { class: 'chips' }, pages.slice(0, 60).map(p => el('button', { type: 'button', class: 'chip', onclick: () => openPage(b.id, p.book, p.chapter) }, refLabel(p)))) : null);
    }) : [el('p', { class: 'small' }, t('inkNoBooks'))]),
    el('button', { type: 'button', class: 'primary wide', onclick: openShelf }, t('inkShelf')));
}
