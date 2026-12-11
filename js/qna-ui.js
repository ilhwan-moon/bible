// 문답 모음 화면(내 기록 → 문답 모음): 누구나 보고 검색, 앱 주인만 올리기·고치기·지우기
import { DEMO } from './demo-boot.js';
import { $, el } from './dom.js';
import { isAdmin } from './feedback.js';
import { icon } from './icons.js';
import { cleanQna, searchQna } from './qna.js';
import { openEditor, setPublisher } from './questions-ui.js';
import { newId } from './study.js';
import { refLabel, state, t } from './store.js';

const KEY = 'dailybible.qna'; // 마지막으로 받은 목록 (끊겼을 때 보기)
let session = () => ({}); // { user, auth }
let go = () => {}, toast = () => {};
let list = [], status = '', loadedAt = 0, loading = null;
const opened = new Set();
try { list = (JSON.parse(localStorage.getItem(KEY)) || []).map(cleanQna).filter(Boolean); } catch {}

const admin = () => !DEMO && isAdmin(session().user);
const shown = () => !$('qnaPane').hidden;
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const failText = e => t(e?.code === 'permission-denied' ? 'qnaNotReady' : 'qnaFail');
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };
const dayText = d => (d ? new Date(d + 'T12:00:00').toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' }) : '');

/** 계정 저장소에서 새로 받기 (1분에 한 번까지). 실패하면 저장해 둔 목록을 그대로 둡니다 */
function load() {
  const api = session().auth?.qnaApi;
  if (!api || DEMO || Date.now() - loadedAt < 60000) return loading || Promise.resolve();
  loadedAt = Date.now();
  status = list.length ? '' : t('loading');
  loading = within(api.all()).then(rows => {
    list = rows.map(cleanQna).filter(Boolean);
    status = '';
    keep();
  }).catch(e => { status = failText(e); loadedAt = 0; }).finally(() => { loading = null; if (shown()) paint(); });
  return loading;
}

function card(n) {
  const who = [n.by, n.src, dayText(n.d)].filter(Boolean).join(' · ');
  return el('details', { class: 'card qna-item', open: opened.has(n.id), ontoggle: e => { if (e.target.open) opened.add(n.id); else opened.delete(n.id); } },
    el('summary', {}, el('span', { class: 'q-text' }, n.q), el('span', { class: 'small' }, [n.refs.map(r => refLabel(r)).join(', '), n.by].filter(Boolean).join(' · '))),
    el('div', { class: 'q-who' }, who),
    el('p', { class: 'qna-a' }, n.a),
    n.refs.length ? el('div', { class: 'nl-chips' }, ...n.refs.map(r => el('button', { type: 'button', class: 'nl-refbtn', onclick: () => go({ book: r.book, chapter: r.chapter, verse: r.verse || null }) }, icon('book', 13), refLabel(r)))) : null,
    admin() ? el('div', { class: 'nl-acts' },
      el('button', { type: 'button', class: 'ghost danger', onclick: () => remove(n) }, icon('trash', 16), t('noteDelete')),
      el('button', { type: 'button', onclick: () => edit(n) }, icon('pen', 16), t('qFix'))) : null);
}

function paint() {
  const q = $('qnaSearch').value, found = searchQna(list, q);
  $('qnaNew').hidden = !admin();
  $('qnaSearch').placeholder = t('qnaSearch');
  // 연결 프로그램을 못 불러왔고 저장해 둔 목록도 없으면 「문답 없음」이 아니라 연결 실패로 알립니다
  const note = DEMO ? t('qnaDemo') : status || (!session().auth && !list.length ? t('qnaFail') : '');
  $('qnaStatus').textContent = note;
  $('qnaList').replaceChildren(...(found.length ? found.map(card)
    : note ? [] : [el('div', { class: 'empty-state' }, el('p', {}, t(q.trim() ? 'qnaNone' : 'qnaEmpty')))]));
}

export function renderQna() { load(); paint(); }

/** 로그인 상태가 바뀌었거나 연결 준비가 끝났을 때 */
export function refreshQna() { if (shown()) renderQna(); }

const edit = n => openEditor('public', n, { x: n.a, by: n.by, src: n.src, d: n.d });

/** 올리기·고치기. 실패하면 false (쓴 글은 창에 그대로) */
async function save(entry) {
  const api = session().auth?.qnaApi;
  const now = Date.now(), old = list.find(n => n.id === entry.id);
  const item = cleanQna({ ...entry, id: entry.id || newId(), createdAt: old?.createdAt || entry.createdAt || now, updatedAt: now });
  if (!item) { toast(t('qnaNeed')); return false; }
  if (!api || !admin() || !navigator.onLine) { toast(t('qnaFail')); return false; }
  try { await within(api.put(item)); } catch (e) { toast(failText(e)); return false; }
  list = [item, ...list.filter(n => n.id !== item.id)];
  keep();
  if (shown()) paint();
  toast(t('qnaSaved'));
  return true;
}

async function remove(n) {
  if (!confirm(t('qnaDeleteAsk'))) return;
  if (!navigator.onLine) { toast(t('qnaFail')); return; }
  try { await within(session().auth.qnaApi.remove(n.id)); } catch (e) { toast(failText(e)); return; }
  list = list.filter(x => x.id !== n.id);
  keep();
  paint();
  toast(t('qDeleted'));
}

/** 내 질문의 답을 모음에 올리기: 이미 올린 답이면 올라간 글을 고칩니다 */
async function publish(question, answer) {
  loadedAt = 0;
  await load();
  if (status) { toast(status); return; } // 이미 올렸는지 모르면 덮어쓰지 않게 멈춥니다
  const old = list.find(n => n.id === answer.id);
  if (old) edit(old);
  else openEditor('public', { id: answer.id, q: question.q, refs: question.refs }, answer);
}

export function initQna(getSession, api) {
  session = getSession;
  ({ go, toast } = api);
  setPublisher({ can: admin, publish, save });
  $('qnaSearch').oninput = paint;
  $('qnaNew').onclick = () => openEditor('public');
}
