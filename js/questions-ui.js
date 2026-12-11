// 궁금한 말씀 화면: 내 기록의 목록, 읽는 화면의 ? 에서 여는 창, 질문·답 쓰기 창
import { loadBook, VERSIONS } from './data.js';
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { parseRef } from './ref.js';
import { A_MAX, ANSWERS_MAX, Q_MAX, Q_STATUS, answersOf, editQuestion, groupQuestions, listQuestions, putAnswer, questionsIn, relatedAnswers, removeAnswer } from './questions.js';
import { deleteQuestion, fetchPublicChapter, hasPublicQuestionReader, onQuestions, putQuestion, questions, watchPublicChapter } from './questions-store.js';
import { bookName, refLabel, state, t } from './store.js';
import { today } from './plans.js';
import { pickGroup, setListBar } from './listbar.js';
import { periodName, periods, sinceMs } from './period.js';

let go = () => {}, toast = () => {}, rangeLabel = r => refLabel(r), repaint = () => {};
const filter = { q: '', book: null, status: '', sort: 'date', period: '' };
const opened = new Set(), histOpen = new Set();
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const when = ms => new Date(ms).toLocaleString(state.lang, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayText = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const badge = n => el('span', { class: `badge q-${n.status}` }, t('qs_' + n.status));
const whoOf = a => [a.by, a.src, dayText(a.d)].filter(Boolean).join(' · ');
const goRef = r => () => { if ($('qPeek').open) $('qPeek').close(); go({ book: r.book, chapter: r.chapter, verse: r.verse || null }); };

// ── 질문 하나의 전체 내용 (목록에서 펼칠 때, 읽는 화면의 ? 창에서)
function body(n) {
  const answers = answersOf(n);
  const setStatus = s => () => { if (n.status !== s) putQuestion({ ...n, status: s }); };
  return el('div', { class: 'nl-body' },
    el('p', { class: 'q-text' }, n.q),
    n.refs.length ? el('div', { class: 'nl-chips' }, ...n.refs.map(r => el('button', { type: 'button', class: 'nl-refbtn', onclick: goRef(r) }, icon('book', 13), rangeLabel(r)))) : null,
    el('div', { class: 'q-status', role: 'group', 'aria-label': t('qStatus') }, ...Q_STATUS.map(s => el('button', { type: 'button', 'aria-pressed': String(n.status === s), onclick: setStatus(s) }, t('qs_' + s)))),
    answers.length ? el('ol', { class: 'q-answers' }, ...answers.map(a => el('li', {},
      whoOf(a) ? el('div', { class: 'q-who' }, whoOf(a)) : null,
      el('p', {}, a.x),
      el('div', { class: 'q-a-acts' },
        el('button', { type: 'button', class: 'link', onclick: () => openEditor('answer', n, a) }, t('qFix')),
        el('button', { type: 'button', class: 'link danger', onclick: () => { if (confirm(t('qAnswerDeleteAsk'))) { putQuestion(removeAnswer(n, a.id)); toast(t('qDeleted')); } } }, t('noteDelete')))))) : null,
    answers.length < ANSWERS_MAX ? el('button', { type: 'button', class: 'primary q-add', onclick: () => openEditor('answer', n) }, icon('plus', 16, 2), t(answers.length ? 'qAnswerMore' : 'qAnswerAdd')) : null,
    n.hist.length ? history(n) : null,
    el('div', { class: 'nl-acts' },
      el('button', { type: 'button', class: 'ghost danger', onclick: () => { if (!confirm(t('qDeleteAsk'))) return; deleteQuestion(n.id); toast(t('qDeleted')); } }, icon('trash', 16), t('noteDelete')),
      el('button', { type: 'button', onclick: () => openEditor('question', n) }, icon('pen', 16), t('qEdit'))));
}
// 수정 이력: 고치거나 지우기 전의 내용 (최근 것부터)
function history(n) {
  return el('details', { class: 'q-hist', open: histOpen.has(n.id), ontoggle: e => { if (e.target.open) histOpen.add(n.id); else histOpen.delete(n.id); } },
    el('summary', {}, fill(t('qHist'), { n: n.hist.length })),
    el('ol', {}, ...[...n.hist].reverse().map(h => el('li', {},
      el('small', {}, `${when(h.at)} · ${t('qh_' + h.k)}`),
      h.k === 'q' ? el('p', {}, h.prev) : [whoOf(h.prev) ? el('small', {}, whoOf(h.prev)) : null, el('p', {}, h.prev.x)]))));
}

// ── 목록 (노트와 같은 세로 목록)
function row(n) {
  const open = opened.has(n.id), d = new Date(n.created), thisYear = d.getFullYear() === new Date().getFullYear(), count = answersOf(n).length;
  const where = n.refs.length ? rangeLabel(n.refs[0]) + (n.refs.length > 1 ? ` +${n.refs.length - 1}` : '') : '';
  return el('article', { class: `nl-item nb-amber${open ? ' open' : ''}`, 'data-id': n.id },
    el('button', { type: 'button', class: 'nl-head', 'aria-expanded': String(open), onclick: () => {
      if (open) opened.delete(n.id); else opened.add(n.id);
      renderQuestions();
      document.querySelector(`#qList [data-id="${n.id}"] .nl-head`)?.focus({ preventScroll: true });
    } },
      el('span', { class: 'nl-date' }, el('b', {}, d.toLocaleDateString(state.lang, { month: 'short', day: 'numeric' })),
        el('small', {}, thisYear ? d.toLocaleDateString(state.lang, { weekday: 'short' }) : String(d.getFullYear()))),
      el('span', { class: 'nl-main' },
        el('span', { class: 'nl-top' }, where ? el('b', { class: 'nl-ref' }, where) : null, badge(n), count ? el('span', { class: 'nl-nb' }, fill(t('qCount'), { n: count })) : null),
        el('span', { class: 'nl-title' }, n.q.split('\n')[0]),
        count ? el('span', { class: 'nl-first' }, answersOf(n).at(-1).x.split('\n')[0]) : null),
      icon('down', 16)),
    open ? body(n) : null);
}

export function renderQuestions() {
  const all = listQuestions(questions);
  const books = {};
  for (const n of all) for (const b of new Set(n.refs.map(r => r.book))) books[b] = (books[b] || 0) + 1;
  if (filter.book !== null && !books[filter.book]) filter.book = null;
  const list = listQuestions(questions, { ...filter, since: sinceMs(filter.period) });
  const narrowed = Boolean(filter.q.trim() || filter.status || filter.period || filter.book !== null);
  const set = patch => { Object.assign(filter, patch); renderQuestions(); };
  const bookIds = Object.keys(books).map(Number).sort((a, b) => a - b);
  setListBar({
    key: 'questions', q: filter.q, placeholder: t('qSearch'), count: list.length,
    search: q => { $('qSearch').value = q; set({ q }); },
    applied: [filter.status && t('qs_' + filter.status), filter.period && periodName(filter.period), filter.book !== null && bookName(filter.book)].filter(Boolean),
    clear: () => set({ status: '', period: '', book: null }),
    sheet: () => [
      pickGroup(t('srtLabel'), filter.sort, [['date', t('nlLatest')], ['bible', t('nlByBook')]], sort => set({ sort })),
      pickGroup(t('qStatus'), filter.status, [['', t('notesAll')], ...Q_STATUS.map(s => [s, t('qs_' + s)])], status => set({ status })),
      pickGroup(t('nlPeriod'), filter.period, periods(), period => set({ period })),
      bookIds.length ? pickGroup(t('grpBook'), filter.book ?? '', [['', t('allBooks')], ...bookIds.map(b => [b, `${bookName(b)} (${books[b]})`])], v => set({ book: v === '' ? null : Number(v) })) : null],
    add: { label: t('qNew'), run: () => newQuestion() },
  });
  $('qSearch').placeholder = t('qSearch');
  const chip = (s, label) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(filter.status === s), onclick: () => { filter.status = s; renderQuestions(); } },
    label, el('span', { class: 'nb-n' }, String(s ? all.filter(n => n.status === s).length : all.length)));
  $('qStatusChips').replaceChildren(chip('', t('notesAll')), ...Q_STATUS.map(s => chip(s, t('qs_' + s))));
  const seg = (k, label) => el('button', { type: 'button', 'aria-pressed': String(filter.sort === k), onclick: () => { filter.sort = k; renderQuestions(); } }, label);
  $('qBar').hidden = !all.length;
  $('qBar').replaceChildren(
    el('div', { class: 'nl-seg', role: 'group', 'aria-label': t('srtLabel') }, seg('date', t('nlLatest')), seg('bible', t('nlByBook'))),
    el('select', { class: 'nl-pick' + (filter.book === null ? '' : ' on'), 'aria-label': t('grpBook'), onchange: e => { filter.book = e.target.value === '' ? null : Number(e.target.value); renderQuestions(); } },
      el('option', { value: '' }, t('allBooks')),
      ...bookIds.map(b => el('option', { value: b, selected: filter.book === b }, `${bookName(b)} (${books[b]})`))),
    el('select', { class: 'nl-pick' + (filter.period ? ' on' : ''), 'aria-label': t('nlPeriod'), onchange: e => set({ period: e.target.value }) },
      ...periods().map(([v, text]) => el('option', { value: v, selected: filter.period === v }, text))));
  // 권별이면 책 이름 머리를 붙입니다
  const rows = [];
  let last;
  for (const group of groupQuestions(list)) {
    const n = group[0];
    if (filter.sort === 'bible') {
      const b = n.refs.length ? Math.min(...n.refs.map(r => r.book)) : -1;
      if (b !== last) rows.push(el('h3', { class: 'q-book' }, b < 0 ? t('grpNoRef') : bookName(b)));
      last = b;
    }
    rows.push(group.length === 1 ? row(n) : el('section', { class: 'q-group' },
      el('h4', {}, `${group.length}개의 비슷한 질문`), ...group.map(row)));
  }
  $('qList').replaceChildren(...(rows.length ? rows : [el('div', { class: 'empty-state' }, el('p', {}, t(narrowed ? 'qNone' : 'qEmpty')))]));
}

// ── 읽는 화면의 ? 표시
export function questionTag(book, chapter, verse, list) {
  if (!list?.length) return null;
  const waiting = list.some(n => n.status === 'waiting');
  const label = `${t('qTab')} ${list.length} · ${t('qs_' + (waiting ? 'waiting' : 'answered'))}`;
  return el('button', { type: 'button', class: 'tag-q' + (waiting ? '' : ' done'), title: label, 'aria-label': label, onclick: e => { e.stopPropagation(); peek({ book, chapter, verse }); } }, '?');
}
const publicByChapter = new Map();
let watchingKey = '', stopWatching = () => {};
export function chapterQuestions(book, chapter) {
  const key = `${book}_${chapter}`;
  if (key !== watchingKey && hasPublicQuestionReader()) {
    stopWatching();
    watchingKey = key;
    publicByChapter.clear();
    stopWatching = watchPublicChapter(book, chapter, items => {
      if (watchingKey !== key) return;
      publicByChapter.set(key, items.filter(n => n.public === true));
      repaint();
      if ($('qDlg').open) showRelated();
      if ($('qPeek').open && peekRef?.book === book && peekRef.chapter === chapter) peek(peekRef);
    }, () => {});
  }
  const out = questionsIn(questions, book, chapter);
  for (const n of publicByChapter.get(key) || []) for (const r of n.refs || []) {
    if (r.book !== book || r.chapter !== chapter) continue;
    (out[r.verse || 0] ||= []).push(n);
  }
  return out;
}

let peekRef = null;
export function peek(ref) {
  peekRef = ref;
  const list = questionsIn(questions, ref.book, ref.chapter)[ref.verse || 0] || [];
  const publicList = (publicByChapter.get(`${ref.book}_${ref.chapter}`) || []).filter(n => n.refs.some(r => r.book === ref.book && r.chapter === ref.chapter && (r.verse || 0) === (ref.verse || 0)) && !list.some(own => own.id === n.id));
  if (!list.length && !publicList.length) { if ($('qPeek').open) $('qPeek').close(); return; }
  $('qPeekTitle').textContent = `${t('qTab')} · ${refLabel(ref)}`;
  const combined = [...list.map(n => ({ ...n, own: true })), ...publicList.map(n => ({ ...n, own: false }))].sort((a, b) => b.created - a.created);
  $('qPeekList').replaceChildren(...groupQuestions(combined).map(group => el('article', { class: 'q-card' },
    group.length > 1 ? el('small', {}, `${group.length}개의 비슷한 질문 · 기존 답변 연결`) : null,
    ...group.map(n => n.own
      ? el('div', {}, el('div', { class: 'nl-top' }, badge(n), el('span', { class: 'small' }, dayText(localDay(n.created)))), body(n))
      : el('div', {}, el('small', {}, '공개 질문 · 기존 답변'), el('p', { class: 'q-text' }, n.q), ...(n.answers || []).map(a => el('p', {}, a.x)))))));
  if (!$('qPeek').open) $('qPeek').showModal();
}
const localDay = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// ── 쓰기 창: 질문 쓰기·고치기, 답 달기·고치기
let editing = null, opening = '';
const draftWatchers = new Map(), draftPublic = new Map();
function stopDraftWatches() {
  for (const stop of draftWatchers.values()) stop();
  draftWatchers.clear(); draftPublic.clear();
}
function watchDraftRefs() {
  const keys = new Set((editing?.mode === 'question' ? editing.refs : []).map(r => `${r.book}_${r.chapter}`));
  for (const [key, stop] of draftWatchers) if (!keys.has(key)) { stop(); draftWatchers.delete(key); draftPublic.delete(key); }
  if (!hasPublicQuestionReader()) return;
  for (const key of keys) if (!draftWatchers.has(key)) {
    const [book, chapter] = key.split('_').map(Number);
    draftWatchers.set(key, watchPublicChapter(book, chapter, items => { draftPublic.set(key, items); showRelated(); }, () => {}));
  }
}
const signature = () => JSON.stringify([$('qInput').value.trim(), editing.refs, $('qPublic').checked, ...(editing.mode === 'answer' ? ['qBy', 'qSrc', 'qDay'].map(id => $(id).value.trim()) : [$('qRefInput').value.trim()])]);
const dirty = () => Boolean(editing && $('qDlg').open && signature() !== opening);

export function openEditor(mode, item = null, answer = null, refs = []) {
  stopDraftWatches();
  editing = { mode, id: item?.id || null, aid: answer?.id || null, refs: structuredClone(item?.refs || refs) };
  const isAnswer = mode === 'answer';
  $('qDlgTitle').textContent = t(isAnswer ? (answer ? 'qAnswerEdit' : 'qAnswerAdd') : item ? 'qEdit' : 'qNew');
  $('qAsked').hidden = !isAnswer;
  $('qAsked').textContent = isAnswer ? item.q : '';
  $('qAnswerBox').hidden = !isAnswer;
  $('qRefBox').hidden = isAnswer;
  $('qInputLbl').textContent = t(isAnswer ? 'qAnswerText' : 'qText');
  $('qInput').maxLength = isAnswer ? A_MAX : Q_MAX;
  $('qInput').placeholder = t(isAnswer ? 'qAnswerPh' : 'qPh');
  $('qInput').value = isAnswer ? answer?.x || '' : item?.q || '';
  watchDraftRefs();
  showRelated();
  $('qPublic').checked = isAnswer ? answer?.public === true : item?.public === true;
  $('qBy').value = answer?.by || ''; $('qBy').placeholder = t('qByPh');
  $('qSrc').value = answer?.src || ''; $('qSrc').placeholder = t('qSrcPh');
  $('qDay').value = answer ? answer.d : today();
  $('qRefInput').value = ''; $('qRefInput').placeholder = t('noteRefPh'); $('qRefErr').hidden = true;
  // 전에 적은 답한 사람·출처를 골라 쓸 수 있게
  const past = k => [...new Set(Object.values(questions).flatMap(n => (n.answers || []).map(a => a[k])).filter(Boolean))];
  $('qByList').replaceChildren(...past('by').map(v => el('option', { value: v })));
  $('qSrcList').replaceChildren(...[...new Set([t('qSrcSermon'), t('qSrcStudy'), t('qSrcSelf'), ...past('src')])].map(v => el('option', { value: v })));
  renderRefs();
  if (!$('qDlg').open) $('qDlg').showModal();
  $('qDlg').scrollTop = 0;
  opening = signature();
  setTimeout(() => $('qInput').focus(), 50);
}
export const newQuestion = (refs = []) => openEditor('question', null, null, refs);

function renderRefs() {
  const version = state.versions[0];
  $('qQuotes').replaceChildren(...editing.refs.map((r, i) => {
    const text = el('blockquote', {}, '…');
    loadBook(version, r.book).then(bk => {
      const ch = bk[r.chapter - 1] || [], from = r.verse || 1, to = r.verse ? r.to || r.verse : Math.min(3, ch.length);
      text.textContent = ch.slice(from - 1, to).join(' ') + (!r.verse && ch.length > to ? ' …' : '');
    }).catch(() => { text.textContent = ''; });
    return el('figure', { class: 'ne-quote' }, text, el('figcaption', {}, el('b', {}, rangeLabel(r)), el('small', {}, VERSIONS[version].short)),
      editing.mode === 'question' ? el('button', { type: 'button', class: 'ne-quote-x', 'aria-label': `${t('noteDelete')} ${rangeLabel(r)}`, onclick: () => { editing.refs.splice(i, 1); watchDraftRefs(); showRelated(); renderRefs(); } }, icon('close', 13)) : null);
  }));
}
function addRef() {
  const raw = $('qRefInput').value.trim();
  if (!raw) return true;
  const [r] = parseRef(raw.replace(/\s*[-~–]\s*\d+\s*[절장편]?\s*$/, ''));
  const to = Number(/[-~–]\s*(\d+)\s*절?\s*$/.exec(raw)?.[1]);
  $('qRefErr').hidden = Boolean(r?.chapter);
  if (!r?.chapter) { $('qRefErr').textContent = t('noteRefBad'); return false; }
  editing.refs.push({ book: r.book, chapter: r.chapter, verse: r.verse, ...(r.verse && to > r.verse ? { to } : {}) });
  watchDraftRefs();
  showRelated();
  $('qRefInput').value = '';
  renderRefs();
  return true;
}
function matchesForDraft() {
  if (!editing || editing.mode !== 'question' || !$('qInput').value.trim()) return [];
  const draft = { q: $('qInput').value.trim(), refs: editing.refs };
  const publicItems = [...draftPublic.values()].flat();
  const ids = relatedAnswers(draft, publicItems);
  return publicItems.filter(n => ids.includes(`${n.uid}_${n.id}`));
}
function showRelated() {
  const matches = matchesForDraft();
  $('qRelated').hidden = !matches.length;
  $('qRelated').replaceChildren(...matches.map(n => el('div', {}, el('b', {}, `기존 답변 · ${n.q}`), ...(n.answers || []).map(a => el('p', {}, a.x)))));
}
function cancel() { if (!dirty() || confirm(t(editing.id ? 'neDiscardEdit' : 'neDiscardNew'))) { $('qDlg').close(); editing = null; stopDraftWatches(); } }
async function submit(e) {
  e.preventDefault();
  const text = $('qInput').value.trim();
  if (!text) { $('qInput').focus(); toast(t(editing.mode === 'answer' ? 'qNeedAnswer' : 'qNeedText')); return; }
  const old = editing.id ? questions[editing.id] : null;
  if (editing.id && (!old || old.deleted)) { toast(t('qGone')); return; } // 다른 기기에서 지운 질문. 글은 창에 그대로
  if (editing.mode === 'answer') putQuestion(putAnswer(old, editing.aid, { x: text, by: $('qBy').value, src: $('qSrc').value, d: $('qDay').value, public: $('qPublic').checked }));
  else {
    if (!addRef()) return;
    const draft = editing;
    const keys = [...new Set(editing.refs.map(r => `${r.book}_${r.chapter}`))];
    try {
      const fresh = await Promise.all(keys.map(async key => {
        const [book, chapter] = key.split('_').map(Number);
        return fetchPublicChapter(book, chapter);
      }));
      keys.forEach((key, i) => draftPublic.set(key, fresh[i]));
    } catch { toast(t('syncFail')); return; }
    if (editing !== draft || !$('qDlg').open) return;
    const related = matchesForDraft().map(n => `${n.uid}_${n.id}`);
    putQuestion(old ? { ...editQuestion(old, text), refs: editing.refs, related, public: $('qPublic').checked } : { q: text, refs: editing.refs, related, public: $('qPublic').checked, status: 'waiting', answers: [], hist: [] });
  }
  $('qDlg').close();
  editing = null;
  stopDraftWatches();
  toast(t('qSaved'));
}

export function initQuestions(api) {
  ({ go, toast, rangeLabel, repaint } = api);
  $('qSearch').oninput = e => { filter.q = e.target.value; renderQuestions(); };
  $('qInput').oninput = showRelated;
  $('qNewBtn').onclick = () => newQuestion();
  $('qForm').onsubmit = submit;
  $('qCancel').onclick = cancel;
  $('qRefAdd').onclick = addRef;
  $('qRefInput').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addRef(); } };
  for (const id of ['qBy', 'qSrc', 'qDay']) $(id).onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  $('qDlg').addEventListener('click', e => { if (e.target === $('qDlg')) cancel(); });
  $('qDlg').addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); cancel(); } });
  $('qDlg').addEventListener('cancel', e => { e.preventDefault(); cancel(); });
  addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
  onQuestions(() => {
    repaint();
    if (!$('questionsPane').hidden) renderQuestions();
    if ($('qPeek').open && peekRef) peek(peekRef);
  });
}
