// 나눈 문답을 매일 성경 앱에서 보기: 읽는 화면 본문 아래 · 모아 보는 창 · 오늘 화면 한 줄.
// 로그인한 분만 봅니다 (firestore.rules 도 같은 조건). 질문한 분이 누구인지는 자료 자체에 없습니다.
import { answerView } from './answer-text.js';
import { ASK_TOPICS, topicName } from './ask-topics.js';
import { DEMO } from './demo-boot.js';
import { $, el, options } from './dom.js';
import { openFeedback } from './feedback-ui.js';
import { icon } from './icons.js';
import { booksOf, findShared, inChapter, sharedText } from './shared.js';
import { bookName, refLabel, state, t } from './store.js';

const KEY = 'dailybible.shared', SEEN = 'dailybible.sharedSeen';
const HOUR = 3600000, FRESH = 2 * 60000; // 읽는 화면은 한 시간에 한 번, 모아 보는 창은 2분이 지나면 다시 받습니다
const SHOW = 2;
let session = () => ({}), go = () => {}, repaintToday = () => {};
let list = [], at = 0, owner = null, turn = 0, loading = null, failed = false, notReady = false, readKey = '', limitTo = null;
const filter = { words: '', topic: '', book: '' };
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const get = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const put = (key, value) => { try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); } catch { /* 저장 공간이 막힌 브라우저: 이번 화면에서만 */ } };
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const signed = () => { const { user, auth } = session(); return Boolean(user && auth) && !DEMO; };
const day = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

/** 목록 받기. maxAge 보다 오래됐을 때만 서버에 묻습니다. 실패하면 지난 목록을 그대로 둡니다 */
async function refresh(maxAge) {
  if (!signed() || (at && Date.now() - at < maxAge)) return;
  if (loading) return loading;
  const mine = turn, { user, auth } = session();
  loading = (async () => {
    try {
      const next = await within(auth.sharedApi.list(user.uid));
      if (mine !== turn) return;
      list = next; at = Date.now(); failed = notReady = false;
      put(KEY, { uid: user.uid, at, list });
    } catch (e) {
      if (mine !== turn) return;
      failed = true; notReady = e?.code === 'permission-denied';
      if (notReady) { list = []; at = Date.now(); put(KEY, null); } // 볼 권한이 없어졌으면 남겨 두지 않습니다
    } finally { if (mine === turn) loading = null; }
  })();
  return loading;
}

const korean = () => (state.lang === 'ko' ? null : el('p', { class: 'small' }, t('sqKorean')));
function body(x, close) {
  const note = el('p', { class: 'small', role: 'status' });
  const share = async () => {
    const text = sharedText(x, { question: t('pqQuestion'), answer: t('pqAnswer') });
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); note.textContent = t('copied'); } catch { note.textContent = t('error'); }
  };
  const report = () => {
    close(); openFeedback('send');
    if (!$('fbText').value.trim()) $('fbText').value = `${fill(t('sqReportText'), { q: x.question.replace(/\s+/g, ' ').slice(0, 60), id: x.id })}\n`;
  };
  return [
    korean(),
    el('div', { lang: 'ko' }, el('b', { class: 'sq-by' }, x.by || t('pqAnswer')), answerView(x.answer, 'sq-answer answer-text')),
    x.refs.length ? el('div', { class: 'nl-chips' }, ...x.refs.map(r => { const [book, chapter] = r.split('.').map(Number); return el('button', { type: 'button', class: 'nl-refbtn', onclick: () => { close(); go({ book, chapter }); } }, icon('book', 16), refLabel({ book, chapter })); })) : null,
    el('div', { class: 'row sq-acts' }, el('button', { type: 'button', onclick: share }, icon('share', 18), t('share')), el('button', { type: 'button', class: 'ghost', onclick: report }, icon('bulb', 18), t('sqReport'))), note,
  ].filter(Boolean);
}

/** 접힌 질문 한 줄. 펼칠 때 서버에서 다시 확인해, 그만 나눈 글은 보여 주지 않습니다 */
function item(x, close, open = false) {
  const box = el('div', { class: 'sq-body' });
  const node = el('details', { class: 'sq-item', 'data-id': x.id, open },
    el('summary', {}, el('span', { class: 'sq-q', lang: 'ko' }, x.question), el('small', {}, [topicName(x.topic, state.lang), x.scope === 'church' ? t('sqOurChurch') : '', day(x.at)].filter(Boolean).join(' · ')), icon('down', 18)), box);
  node.ontoggle = async () => {
    if (!node.open) return box.replaceChildren(); // 다시 펼칠 때마다 서버에서 확인합니다
    box.replaceChildren(el('p', { class: 'small', role: 'status' }, t('loading')));
    const mine = turn;
    let now = x, stale = false;
    try { now = await within(session().auth.sharedApi.get(x.id), 8000); } catch (e) { if (e?.code === 'permission-denied') now = null; else stale = true; } // 인터넷이 없으면 받아 둔 글
    if (mine !== turn || !node.open) return;
    if (!now) {
      list = list.filter(y => y.id !== x.id); put(KEY, { uid: owner, at, list });
      node.querySelector('.sq-q').textContent = t('sqGone'); node.querySelector('summary small').textContent = '';
      return box.replaceChildren(el('p', { class: 'small', role: 'status' }, t('sqGoneHelp')));
    }
    node.querySelector('.sq-q').textContent = now.question;
    box.replaceChildren(...(stale ? [el('p', { class: 'small', role: 'status' }, fill(t('sqStale'), { d: day(at) }))] : []), ...body(now, close));
  };
  return node;
}

// ── 읽는 화면: 이 장과 관련된 문답이 있을 때만 본문 아래에
export async function renderSharedQa(book, chapter) {
  const box = $('sharedQa'), key = readKey = `${book}.${chapter}`;
  const paint = () => {
    const hits = signed() ? inChapter(list, book, chapter) : [];
    box.hidden = !hits.length;
    if (!hits.length) return box.replaceChildren();
    if (box.querySelector('details[open]') && box.dataset.key === `${key}:${hits.map(x => x.id)}`) return; // 읽던 답을 닫지 않게
    box.dataset.key = `${key}:${hits.map(x => x.id)}`;
    box.replaceChildren(el('div', { class: 'card-head' }, el('h3', {}, icon('ask', 18), t('sqHere')), el('small', {}, fill(t('sqCount'), { n: hits.length }))),
      ...hits.slice(0, SHOW).map(x => item(x, () => {})),
      hits.length > SHOW ? el('button', { type: 'button', class: 'link more', onclick: () => openShared({ book, chapter }) }, fill(t('sqMore'), { n: hits.length - SHOW })) : '');
  };
  paint();
  await refresh(HOUR);
  if (key === readKey) paint();
}

// ── 모아 보는 창
function paintDialog() {
  const box = $('sqList'), on = signed();
  $('sqNeedLogin').hidden = on; $('sqNeedText').textContent = t(DEMO ? 'sqDemo' : 'sqNeedLogin');
  $('sqLogin').hidden = DEMO || !session().auth;
  $('sqTools').hidden = !on || !list.length;
  $('sqStatus').textContent = '';
  if (!on) return box.replaceChildren();
  $('sqSearch').placeholder = t('sqSearch'); $('sqSearch').setAttribute('aria-label', t('sqSearch'));
  const topics = new Set(list.map(x => x.topic)), books = booksOf(list);
  if (!topics.has(filter.topic)) filter.topic = '';
  if (!books.some(b => String(b[0]) === filter.book)) filter.book = '';
  options($('sqTopic'), [['', t('sqAllTopics')], ...ASK_TOPICS.filter(x => topics.has(x.id)).map(x => [x.id, topicName(x.id, state.lang)])], filter.topic);
  options($('sqBook'), [['', t('allBooks')], ...books.map(([b, n]) => [b, `${bookName(b)} (${n})`])], filter.book);
  paintList();
}
function paintList() {
  const box = $('sqList'), pool = limitTo ? inChapter(list, limitTo.book, limitTo.chapter) : list, found = findShared(pool, filter);
  $('sqLimit').hidden = !limitTo;
  if (limitTo) $('sqLimit').replaceChildren(refLabel(limitTo), ' ', icon('close', 16, 2));
  if (limitTo) $('sqLimit').setAttribute('aria-label', `${refLabel(limitTo)} · ${t('nlClear')}`);
  const say = text => el('div', { class: 'empty-state' }, el('p', { role: 'status' }, text));
  if (!list.length && loading) return box.replaceChildren(say(t('loading')));
  if (failed && list.length) $('sqStatus').textContent = fill(t('sqStale'), { d: day(at) });
  if (!list.length) {
    const note = say(t(notReady ? 'pqNotReady' : failed ? (navigator.onLine ? 'sqFail' : 'fbOffline') : 'sqEmpty'));
    if (failed) note.append(el('button', { type: 'button', class: 'primary', onclick: () => { at = 0; load(0); } }, t('sqRetry')));
    return box.replaceChildren(note);
  }
  box.replaceChildren(...(found.length ? found.map(x => item(x, () => $('sqDlg').close())) : [say(t('sqNone'))]));
}
async function load(maxAge) {
  const job = refresh(maxAge);
  paintDialog();
  await job;
  if ($('sqDlg').open && !$('sqList').querySelector('details[open]')) paintDialog();
  markSeen();
}
export function openShared(where = null) {
  limitTo = where; Object.assign(filter, { words: '', ...(where ? { topic: '', book: '' } : {}) }); $('sqSearch').value = '';
  if (!$('sqDlg').open) $('sqDlg').showModal();
  $('sqDlg').scrollTop = 0;
  return load(FRESH);
}

// ── 오늘 화면: 마지막으로 모아 보기를 연 뒤 새로 나눈 글이 있을 때 한 줄
const seenAt = () => { const s = get(SEEN); return s?.uid === owner ? s.at : 0; };
function markSeen() { if (signed() && list.length) { put(SEEN, { uid: owner, at: Math.max(...list.map(x => x.at)) }); repaintToday(); } }
export function sharedTodayLine() {
  const box = el('button', { type: 'button', class: 'card sq-today', hidden: true, onclick: () => openShared() });
  const paint = () => {
    const fresh = signed() ? findShared(list).filter(x => x.at > seenAt()) : [];
    box.hidden = !fresh.length;
    if (fresh.length) box.replaceChildren(icon('ask', 20), el('span', {}, el('b', {}, fill(t('sqNew'), { n: fresh.length })), el('small', { lang: 'ko' }, fresh[0].question)), icon('right', 18));
  };
  paint(); refresh(HOUR).then(paint);
  return box;
}

/** 로그인·로그아웃·계정 전환 때. 이전 계정이 받아 둔 글은 이 기기에서 지웁니다 */
export function refreshShared() {
  const uid = session().user?.uid || '';
  if (owner !== uid) {
    turn++; loading = null; failed = notReady = false; owner = uid;
    const saved = get(KEY);
    if (uid && saved?.uid === uid && Array.isArray(saved.list)) ({ list, at } = saved); else { list = []; at = 0; if (uid || saved) put(KEY, null); }
    if (!uid) put(SEEN, null);
    Object.assign(filter, { words: '', topic: '', book: '' });
    $('sharedQa').replaceChildren(); $('sharedQa').hidden = true; $('sqList').replaceChildren();
    repaintToday();
  }
  if (uid) renderSharedQa(state.book, state.chapter);
  if ($('sqDlg').open) load(FRESH);
}

export function initShared(getSession, login, goTo, today) {
  session = getSession; go = goTo; repaintToday = today;
  $('qShared').onclick = () => openShared();
  $('sqLogin').onclick = login;
  $('sqSearch').oninput = () => { filter.words = $('sqSearch').value; paintList(); };
  $('sqTopic').onchange = () => { filter.topic = $('sqTopic').value; paintList(); };
  $('sqBook').onchange = () => { filter.book = $('sqBook').value; paintList(); };
  $('sqLimit').onclick = () => { limitTo = null; paintList(); };
}
