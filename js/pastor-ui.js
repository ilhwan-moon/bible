// 목사님께 질문 화면: 여쭙기 · 내 질문 · 공개 질문 · (목사님) 받은 질문
import { churchOf } from './church.js';
import { CHURCHES } from './config.js';
import { DEMO } from './demo-boot.js';
import { $, el } from './dom.js';
import { PQ_ANSWER_MAX, askChurchName, askShareText, canAskPastor, makeAsk } from './pastor.js';
import { state, t } from './store.js';

let session = () => ({}); // { user, auth }
let enablePush = async () => '';
let tab = 'ask', visibility = 'private', passage = '', message = '', busy = false, request = 0, check = 0, owner = '';
let pastorChurch = ''; // 로그인한 계정이 목사님으로 등록된 교회
let waiting = 0;
let wantInbox = new URLSearchParams(location.search).get('pq') === 'inbox'; // 알림을 눌러 연 경우

export const askEnabled = () => canAskPastor(state.church);
const church = () => (askEnabled() ? state.church : pastorChurch);
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const failText = e => t(e?.code === 'permission-denied' ? 'pqNotReady' : 'fbFail');
const day = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

function paintButtons() {
  const show = askEnabled() || Boolean(pastorChurch);
  $('openPastor').hidden = $('qPastor').hidden = !show;
  for (const node of [$('openPastor'), $('pqInboxTab')]) {
    if (waiting) node.dataset.count = waiting > 99 ? '99+' : String(waiting); else delete node.dataset.count;
  }
}

function paint() {
  const { user, auth } = session(), signed = Boolean(user && auth) && !DEMO;
  $('pqInboxTab').hidden = !pastorChurch;
  if (tab === 'inbox' && !pastorChurch) tab = 'ask';
  for (const b of $('pqTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('pqNeedLogin').hidden = signed;
  $('pqNeedText').textContent = t(DEMO ? 'pqDemo' : 'pqNeedLogin');
  $('pqLogin').hidden = DEMO || !auth;
  $('pqForm').hidden = tab !== 'ask';
  $('pqList').hidden = tab === 'ask' || !signed;
  $('pqNotifyBox').hidden = tab !== 'inbox';
  $('pqVisibility').replaceChildren(...['private', 'public'].map(v => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === visibility), onclick: () => { visibility = v; paint(); } }, t('pq_' + v))));
  $('pqVisibilityHelp').textContent = t(visibility === 'public' ? 'pqPublicHelp' : 'pqPrivateHelp');
  $('pqPassage').textContent = passage;
  $('pqText').placeholder = t('pqPh');
  $('pqSend').disabled = !signed || busy || !askEnabled();
  $('pqStatus').textContent = message || (askEnabled() ? '' : t('pqNoChurch'));
}

// 휴대폰 공유 창, 없으면 복사. 결과는 창 안(note)에 보입니다 (토스트는 대화상자에 가려짐)
async function share(item, note) {
  const text = askShareText(item, { question: t('pqQuestion'), answer: t('pqAnswer') });
  if (navigator.share) { try { await navigator.share({ title: t('pqTitle'), text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); note.textContent = t('copied'); } catch { note.textContent = text; }
}

function card(item, kind) {
  const who = item.visibility === 'public' ? item.name || t('pqNoName') : t('pqAnonymous');
  const head = el('div', { class: 'fb-head' }, el('b', {}, who), el('span', { class: 'fb-badge' }, askChurchName(item, state.lang)), el('span', { class: 'fb-badge' }, t('pq_' + item.visibility)),
    el('span', { class: `fb-badge${item.answer ? ' fb-done' : ''}` }, t(item.answer ? 'qs_answered' : 'qs_waiting')), el('span', { class: 'small' }, day(item.createdAt)));
  const parts = [head, item.passage ? el('p', { class: 'small' }, item.passage) : null, el('p', { class: 'fb-body' }, item.text)];
  const done = el('span', { class: 'small', role: 'status' });
  const run = (button, job) => async () => {
    button.disabled = true; done.textContent = '';
    try { await job(); } catch (e) { done.textContent = failText(e); }
    button.disabled = false;
  };
  const acts = [el('button', { type: 'button', onclick: () => share(item, done) }, t('share'))];
  if (kind === 'inbox') {
    const reply = el('textarea', { rows: '4', maxlength: String(PQ_ANSWER_MAX), 'aria-label': t('pqAnswer'), placeholder: t('pqAnswer') });
    reply.value = item.answer;
    const save = el('button', { type: 'button', class: 'primary' }, t('noteSave'));
    save.onclick = run(save, async () => {
      const answer = reply.value.trim();
      if (!answer) { done.textContent = t('qNeedAnswer'); return; }
      await within(session().auth.pastorApi.answer(item.id, { answer, answeredAt: Date.now(), answeredBy: String(session().user.displayName || '').slice(0, 100) }));
      await load();
      refreshCount();
    });
    acts.unshift(save);
    // 부적절한 공개 글은 목사님이 목록에서 내립니다
    if (item.visibility === 'public') {
      const hide = el('button', { type: 'button' }, t('pqHide'));
      hide.onclick = run(hide, async () => {
        if (!confirm(t('pqHideAsk'))) return;
        await within(session().auth.pastorApi.answer(item.id, { visibility: 'private' }));
        await load();
      });
      acts.push(hide);
    }
    parts.push(reply);
  } else if (item.answer) {
    parts.push(el('div', { class: 'fb-reply' }, el('b', {}, [t('pqAnswer'), item.answeredBy].filter(Boolean).join(' · ')), el('p', { class: 'fb-body' }, item.answer)));
  }
  if (kind === 'mine') {
    const remove = el('button', { type: 'button', class: 'ghost danger' }, t('noteDelete'));
    remove.onclick = run(remove, async () => {
      if (!confirm(t('pqDeleteAsk'))) return;
      await within(session().auth.pastorApi.remove(item.id, session().user.uid));
      await load();
    });
    acts.push(remove);
  }
  return el('article', { class: 'card fb-item' }, parts, el('div', { class: 'row' }, ...acts, done));
}

async function load() {
  const mine = ++request, { user, auth } = session(), kind = tab, where = church();
  if (kind === 'ask' || !user || !auth || DEMO) return;
  const note = text => $('pqList').replaceChildren(el('p', { class: 'small', role: 'status' }, text));
  note(t('loading'));
  try {
    const api = auth.pastorApi;
    const list = await within(kind === 'mine' ? api.mine(user.uid) : kind === 'inbox' ? api.all(pastorChurch) : api.published(where));
    if (mine !== request) return;
    // 받은 질문은 답을 기다리는 것부터
    list.sort((a, b) => (kind === 'inbox' ? Boolean(a.answer) - Boolean(b.answer) : 0) || b.createdAt - a.createdAt);
    if (list.length) $('pqList').replaceChildren(...list.map(item => card(item, kind))); else note(t('pqEmpty'));
  } catch (e) { if (mine === request) note(failText(e)); }
}

async function refreshCount() {
  const { auth } = session(), where = pastorChurch, turn = check;
  if (!where || !auth) return;
  try {
    const list = await within(auth.pastorApi.all(where));
    if (turn !== check) return;
    waiting = list.filter(x => !x.answer).length;
    paintButtons();
  } catch {}
}

/** 로그인·로그아웃·교회 바꾸기 때 */
export async function refreshPastor() {
  const { user, auth } = session(), uid = user?.uid || '';
  if (owner !== uid) {
    owner = uid; check++; request++; pastorChurch = ''; waiting = 0; message = ''; passage = '';
    $('pqText').value = ''; $('pqList').replaceChildren();
  }
  paintButtons();
  if ($('pqDlg').open) { paint(); load(); }
  if (!user?.email || !auth || DEMO) return;
  if (pastorChurch) { refreshCount(); return; }
  const turn = check;
  for (const c of CHURCHES.filter(x => x.askPastor)) {
    const yes = await within(auth.pastorApi.isPastor(c.id, user.email)).catch(() => false);
    if (turn !== check) return;
    if (!yes) continue;
    pastorChurch = c.id;
    paintButtons();
    if ($('pqDlg').open) paint();
    if (wantInbox) { wantInbox = false; openPastor('inbox'); }
    refreshCount();
    return;
  }
}

export function openPastor(start = 'mine', draft = null) {
  tab = start; message = ''; $('pqSentNote').textContent = '';
  if (draft) { $('pqText').value = draft.text; passage = draft.passage; visibility = 'private'; }
  $('pqChurch').textContent = churchOf(church())?.name?.[state.lang] || '';
  paint();
  if (!$('pqDlg').open) $('pqDlg').showModal();
  $('pqDlg').scrollTop = 0;
  load();
}

export function initPastor(getSession, login, push) {
  session = getSession;
  enablePush = push;
  $('openPastor').onclick = () => openPastor(pastorChurch ? 'inbox' : 'ask');
  $('qPastor').onclick = () => openPastor('mine');
  $('pqLogin').onclick = login;
  for (const b of $('pqTabs').querySelectorAll('button')) b.onclick = () => { tab = b.dataset.tab; message = ''; $('pqSentNote').textContent = ''; paint(); load(); };
  $('pqNotify').onclick = async () => {
    $('pqNotify').disabled = true;
    $('pqNotifyStatus').textContent = t('notifyWorking');
    $('pqNotifyStatus').textContent = t(await enablePush());
    $('pqNotify').disabled = false;
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshCount(); });
  $('pqForm').onsubmit = async e => {
    e.preventDefault();
    const { user, auth } = session();
    if (busy || !user || !auth || DEMO) return;
    const item = makeAsk({ church: state.church, visibility, text: $('pqText').value, passage, name: user.displayName });
    if (!item) { message = t(askEnabled() ? 'qNeedText' : 'pqNoChurch'); paint(); return; }
    if (!navigator.onLine) { message = t('fbOffline'); paint(); return; }
    busy = true; message = t('fbSending'); paint();
    try {
      await within(auth.pastorApi.send(item, user.uid));
      $('pqText').value = ''; passage = ''; busy = false;
      openPastor('mine');
      $('pqSentNote').textContent = t('pqSent');
    } catch (err) { busy = false; message = failText(err); paint(); } // 쓴 글은 그대로 둡니다
  };
  paintButtons();
}
