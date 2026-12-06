import { BOOKS, OT_COUNT } from './books.js';
import { VERSIONS, loadAll } from './data.js';
import { $, el, options } from './dom.js';
import { makeEntry, matches, parseQuery, ranges } from './match.js';
import { parseRef } from './ref.js';
import { today } from './plans.js';
import { remember } from './progress.js';
import { addFind } from './finds.js';
import { bookName, refLabel, save, state, t } from './store.js';
import { notes } from './notes-store.js';
import { listMarks, listNotes } from './study.js';
import { editNote, openNotes } from './study-ui.js';

let go = () => {};
let request = 0;
const indexes = new Map(); // 번역별 색인 (기기에 저장된 본문으로 만듭니다)

async function index(version) {
  if (!indexes.has(version)) {
    const books = await loadAll(version, (n, all) => { $('searchStatus').textContent = `${t('indexing')} ${n}/${all}`; });
    const lang = VERSIONS[version].lang;
    indexes.set(version, books.flatMap((chapters, book) => chapters.flatMap((vs, c) => vs.flatMap((text, v) => text ? [{ book, chapter: c + 1, verse: v + 1, text, ...makeEntry(text, lang) }] : []))));
  }
  return indexes.get(version);
}

const choose = ref => { $('searcher').close(); go(ref); };

function marked(text, terms, lang) {
  const parts = [];
  let end = 0;
  for (const [a, b] of ranges(text, terms, lang)) { parts.push(text.slice(end, a), el('mark', {}, text.slice(a, b))); end = b; }
  parts.push(text.slice(end));
  return el('span', { lang }, parts);
}

function show(hits, terms, version, only) {
  const lang = VERSIONS[version].lang;
  const groups = new Map();
  for (const h of hits) { if (!groups.has(h.book)) groups.set(h.book, []); groups.get(h.book).push(h); }
  const max = Math.max(1, ...[...groups.values()].map(g => g.length));
  $('searchStatus').textContent = hits.length ? t('results').replace('{n}', hits.length.toLocaleString()) : t('noResult');
  $('bars').replaceChildren(...(only === null ? [] : [el('button', { type: 'button', class: 'chip', onclick: () => show(hits, terms, version, null) }, t('allBooks'))]),
    ...[...groups].map(([book, g]) => el('button', { type: 'button', class: 'bar', 'aria-pressed': String(only === book), onclick: () => show(hits, terms, version, book) },
      el('span', {}, bookName(book)), el('span', { class: 'track' }, el('i', { style: `width:${(g.length / max) * 100}%` })), el('b', {}, String(g.length)))));
  $('hits').replaceChildren(...[...groups].filter(([book]) => only === null || book === only).map(([book, g]) => {
    const body = el('div', {});
    let shown = 0;
    const more = el('button', { type: 'button', class: 'chip', onclick: () => add() }, t('more'));
    function add() {
      body.append(...g.slice(shown, shown + 50).map(h => el('button', { type: 'button', class: 'hit', onclick: () => choose({ book: h.book, chapter: h.chapter, verse: h.verse }) },
        el('b', {}, refLabel(h)), marked(h.text, terms, lang))));
      shown = Math.min(g.length, shown + 50);
      more.hidden = shown >= g.length;
    }
    const open = only !== null || groups.size === 1 || hits.length <= 50;
    const details = el('details', { open }, el('summary', {}, `${bookName(book)} (${g.length})`), body, more);
    if (open) add();
    details.ontoggle = () => { if (details.open && !shown) add(); };
    return details;
  }));
}

async function run(e) {
  e?.preventDefault();
  const mine = ++request;
  const query = $('searchInput').value.trim();
  const version = $('searchVersion').value;
  const scope = $('searchScope').value;
  $('bars').replaceChildren(); $('hits').replaceChildren(); $('searchStatus').textContent = '';
  const refs = parseRef(query).filter(r => r.chapter).slice(0, 4);
  $('searchGo').replaceChildren(...refs.map(r => el('button', { type: 'button', class: 'chip', onclick: () => choose(r) }, `${t('go')}: ${refLabel(r)}`)));
  showMine(query);
  const terms = parseQuery(query, VERSIONS[version].lang);
  if (!terms.length) return;
  if (e) { remember(state, 'terms', query.toLowerCase().slice(0, 40), today()); save(); addFind({ q: query }); } // 직접 찾은 것만 (범위·번역 바꿀 때는 빼고)
  try {
    const all = await index(version);
    if (mine !== request) return;
    const inScope = h => scope === 'all' || (scope === 'ot' ? h.book < OT_COUNT : scope === 'nt' ? h.book >= OT_COUNT : h.book === Number(scope));
    show(all.filter(h => inScope(h) && matches(h, terms)), terms, version, null);
  } catch {
    if (mine === request) $('searchStatus').textContent = t('error');
  }
}

/** 내 노트·형광펜·단어장에서도 찾기 */
function showMine(query) {
  const q = query.toLowerCase();
  const chip = (label, onclick) => el('button', { type: 'button', class: 'chip', onclick }, label);
  const found = q.length < 1 ? [] : [
    ...listNotes(notes, { q: query }).slice(0, 8).map(n => chip(`📝 ${n.title || n.body.slice(0, 20)}`, () => { $('searcher').close(); editNote(n); })),
    ...listMarks(state.hl).filter(m => [m.x, ...(m.p || []).map(p => p[4])].some(x => x?.toLowerCase().includes(q))).slice(0, 8)
      .map(m => chip(`🖍 ${refLabel(m)}`, () => { $('searcher').close(); go(m); })),
    ...state.words.filter(w => (w.w + ' ' + w.m + ' ' + w.memo).toLowerCase().includes(q)).slice(0, 8)
      .map(w => chip(`⭐ ${w.w}`, () => { $('searcher').close(); openNotes({ tab: 'words' }); $('wordsQ').value = w.w; $('wordsQ').oninput(); })),
  ];
  $('searchMine').hidden = !found.length;
  $('searchMine').replaceChildren(...(found.length ? [el('span', { class: 'small' }, t('searchMine')), el('div', { class: 'chips' }, found)] : []));
}

export function openSearch(query) {
  const scope = $('searchScope').value || 'all';
  options($('searchScope'), [['all', t('all')], ['ot', t('ot')], ['nt', t('nt')], ...BOOKS.map((_, i) => [i, bookName(i)])], scope);
  const kept = $('searchVersion').dataset.main === state.versions[0] && $('searchVersion').value;
  options($('searchVersion'), Object.entries(VERSIONS).map(([k, v]) => [k, v.short]), kept || state.versions[0]);
  $('searchVersion').dataset.main = state.versions[0];
  $('searchInput').placeholder = t('searchPlaceholder');
  $('searcher').showModal();
  if (typeof query === 'string' && query.trim()) { $('searchInput').value = query.trim(); run(new Event('submit')); }
  else $('searchInput').focus();
}

export function initSearch(onGo) {
  go = onGo;
  $('searchForm').onsubmit = run;
  $('searchScope').onchange = $('searchVersion').onchange = () => run();
}
