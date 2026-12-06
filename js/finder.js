// 성경 찾기: 한 줄 입력 + 책 → 장 → 절 고르기. 휴대폰은 아래 시트, 넓은 화면은 세 칸.
import { BOOKS, GENRES, OT_COUNT, genre } from './books.js';
import { CHURCHES } from './config.js';
import { loadBook } from './data.js';
import { $, el } from './dom.js';
import { parsePlanEntry, parseRef } from './ref.js';
import { todayItems } from './planner.js';
import { histHidden, toggleHist } from './finds.js';
import { bookName, refLabel, save, state, t } from './store.js';

let go = () => {};
let pick = { book: 0, chapter: null, testament: 0, step: 'book' };
let verseRequest = 0;

const choose = ref => { $('finder').close(); go(ref); };
const chip = ref => el('button', { type: 'button', class: 'chip', onclick: () => choose(ref) }, refLabel(ref));
const group = (title, items, cls = '') => items.length ? el('div', { class: `quick-row ${cls}` }, el('span', { class: 'small' }, title), el('div', { class: 'chips' }, items)) : null;

// 최근 본 곳: 감추기·지우기
function recentRow(list) {
  if (!list.length) return null;
  const hide = histHidden('reads');
  const acts = el('span', { class: 'quick-acts' },
    el('button', { type: 'button', class: 'link small', onclick: () => { toggleHist('reads'); quick(); } }, t(hide ? 'histShow' : 'histHide')),
    hide ? null : el('button', { type: 'button', class: 'link small', onclick: () => { state.recent = state.recent.filter(same); save(); quick(); } }, t('histClear')));
  return el('div', { class: 'quick-row scroll' }, el('span', { class: 'small' }, t('recent')), hide ? acts : el('div', { class: 'chips' }, ...list.map(chip), acts));
}
const same = r => r.book === state.book && r.chapter === state.chapter;
function quick() {
  const here = { book: state.book, chapter: state.chapter, verse: state.verse > 1 ? state.verse : null };
  const today = el('div', {});
  $('quick').replaceChildren(...[
    group(t('resume'), [chip(here)]),
    today,
    recentRow(state.recent.filter(r => !same(r)).slice(0, 10)),
    group(t('bookmark'), state.marks.slice(0, 30).map(chip)),
  ].filter(Boolean));
  todayReading().then(refs => { const g = group(t('today'), refs.map(chip)); if (g) today.replaceChildren(g); });
}

async function todayReading() {
  if (state.plans.length) { try { const items = await todayItems(); if (items.length) return items.map(r => ({ book: r.book, chapter: r.chapter, verse: r.from || null })); } catch {} }
  const church = CHURCHES.find(c => c.id === state.church);
  if (!church?.readingPlan) return [];
  try {
    const { plan } = await (await fetch(church.readingPlan)).json();
    const d = new Date(), two = n => String(n).padStart(2, '0');
    return (plan[`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`] || []).flatMap(parsePlanEntry);
  } catch { return []; }
}

function openBook(book, extra) {
  const single = BOOKS[book][3] === 1;
  pick = { ...pick, ...extra, book, chapter: single ? 1 : null, step: single ? 'verse' : 'chapter' };
  render(true);
}

const abbr = i => state.lang === 'ko' ? BOOKS[i][4] : (s => s[0].toUpperCase() + s.slice(1))(BOOKS[i][5].split(' ')[0].replace(/^(\d)/, '$1 '));
function books() {
  const names = t('genres').split('|');
  const from = pick.testament ? OT_COUNT : 0, to = pick.testament ? BOOKS.length : OT_COUNT;
  $('tabs').replaceChildren(...['ot', 'nt'].map((k, i) => el('button', { type: 'button', 'aria-pressed': String(pick.testament === i), onclick: () => { pick.testament = i; books(); } }, t(k))));
  const list = [];
  for (let i = from; i < to; i++) {
    list.push(el('button', { type: 'button', class: 'g-' + genre(i), 'aria-current': i === pick.book ? 'true' : null, onclick: () => openBook(i) }, el('b', {}, abbr(i)), el('small', {}, bookName(i))));
  }
  $('bookGrid').replaceChildren(...list);
  const used = GENRES.filter(g => Array.from({ length: to - from }, (_, i) => genre(from + i)).includes(g));
  $('legend').replaceChildren(...used.map(g => el('span', { class: 'g-' + g }, names[GENRES.indexOf(g)])));
}

function chapters() {
  $('chapterGrid').replaceChildren(...Array.from({ length: BOOKS[pick.book][3] }, (_, i) => el('button', {
    type: 'button', 'aria-current': pick.chapter === i + 1 ? 'true' : null,
    onclick: () => { pick.chapter = i + 1; pick.step = 'verse'; render(true); } }, String(i + 1))));
}

async function verses() {
  const mine = ++verseRequest;
  const { book, chapter } = pick;
  $('verseGrid').replaceChildren();
  $('fromStart').hidden = !chapter;
  $('fromStart').onclick = () => choose({ book, chapter, verse: null });
  if (!chapter) { $('verseGrid').append(el('p', { class: 'small hint' }, t('pickChapter'))); return; }
  try {
    const data = await loadBook(state.versions[0], book);
    if (mine !== verseRequest) return;
    $('verseGrid').replaceChildren(...data[chapter - 1].flatMap((text, i) => text ? [el('button', { type: 'button', onclick: () => choose({ book, chapter, verse: i + 1 }) }, String(i + 1))] : []));
  } catch {
    if (mine === verseRequest) $('verseGrid').append(el('p', { class: 'small hint' }, t('error')));
  }
}

function crumbs() {
  const back = step => () => { pick.step = step; render(true); };
  const deep = pick.step === 'verse';
  $('crumbs').replaceChildren(...[
    pick.step === 'book' ? el('span', { class: 'small' }, t('pickBook')) : el('button', { type: 'button', onclick: back('book') }, '‹ ' + bookName(pick.book)),
    deep ? el('span', {}, '›') : null,
    deep ? el('button', { type: 'button', onclick: back('chapter') }, refLabel({ book: pick.book, chapter: pick.chapter }).slice(bookName(pick.book).length + 1)) : null,
  ].filter(Boolean));
}

function render(focus) {
  $('panes').dataset.step = pick.step;
  books(); chapters(); verses(); crumbs();
  if (focus) {
    const grid = $(pick.step + 'Grid');
    (grid.querySelector('[aria-current]') || grid.querySelector('button') || $('fromStart')).focus({ preventScroll: true });
  }
}

function suggest() {
  const value = $('findInput').value.trim();
  const found = parseRef(value).slice(0, 8);
  $('suggest').replaceChildren(...found.map(r => el('button', { type: 'button', class: 'chip', onclick: () => accept(r) }, refLabel(r))),
    ...(value && !found.length ? [el('p', { class: 'small' }, t('findNone'))] : []));
  $('quick').hidden = Boolean(value);
}

function accept(r) {
  if (r.chapter) { choose(r); return; }
  // 책만 입력하면 장 고르기로
  $('findInput').value = '';
  suggest();
  openBook(r.book, { testament: r.book < OT_COUNT ? 0 : 1 });
}

/** 화살표: 같은 칸 안에서 이동, 위아래는 한 줄씩, 끝에서 좌우는 옆 칸으로 */
function arrows(e) {
  const grid = e.target.closest?.('.grid');
  if (!grid || !e.key.startsWith('Arrow')) return;
  e.preventDefault();
  const items = [...grid.querySelectorAll('button')];
  const i = items.indexOf(e.target);
  const cols = items.filter(b => b.offsetTop === items[0].offsetTop).length || 1;
  const next = i + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (items[next]) { items[next].focus(); return; }
  const order = ['bookGrid', 'chapterGrid', 'verseGrid'];
  const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  const other = side && $(order[order.indexOf(grid.id) + side]);
  if (other?.offsetParent) (other.querySelector('[aria-current]') || other.querySelector('button'))?.focus();
}

export function openFinder() {
  pick = { book: state.book, chapter: state.chapter, testament: state.book < OT_COUNT ? 0 : 1, step: 'book' };
  $('findInput').value = '';
  $('findInput').placeholder = t('findPlaceholder');
  $('finder').showModal();
  suggest(); quick(); render(false);
  // 키보드가 있는 컴퓨터에서만 입력칸에 바로 커서를. 아이패드·휴대폰은 누르기로 고르니 키보드를 띄우지 않습니다
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) $('findInput').focus();
  else { $('finder').focus({ preventScroll: true }); if (document.activeElement === $('findInput')) $('findInput').blur(); }
  $('bookGrid').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

export function initFinder(onGo) {
  go = onGo;
  $('findInput').oninput = suggest;
  $('findForm').onsubmit = e => { e.preventDefault(); const [first] = parseRef($('findInput').value); if (first) accept(first); };
  $('panes').onkeydown = arrows;
}
