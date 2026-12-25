// 목사님께 질문 화면: 여쭙기 · 내 질문 · 공개 질문 · (목사님) 받은 질문
import { churchOf } from './church.js';
import { CHURCHES } from './config.js';
import { DEMO } from './demo-boot.js';
import { $, el, options } from './dom.js';
import { PQ_ANSWER_MAX, PQ_THREAD_MAX, askChurchName, askShareText, askState, canAskPastor, makeAsk, makeMessage } from './pastor.js';
import { answerView } from './answer-text.js';
import { state, t } from './store.js';
import { OWNER_UID } from './config.js';

let session = () => ({}); // { user, auth }
let enablePush = async () => '';
let tab = 'ask', visibility = 'private', passage = '', message = '', busy = false, request = 0, check = 0, owner = '';
let askStatus = 'unknown'; // 'approved' | 'pending' | 'none' | 'unknown'
let requestingApproval = false;
let pastorChurch = ''; // 로그인한 계정이 목사님으로 등록된 교회
const drafts = new Map(); // 쓰는 중인 추가 질문

export const askEnabled = () => canAskPastor(state.church);
const church = () => (askEnabled() ? state.church : pastorChurch);
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const failText = e => t(e?.code === 'permission-denied' ? 'pqNotReady' : 'fbFail');
const when = ms => new Date(ms).toLocaleString(state.lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function paintButtons() {
  const show = askEnabled() || Boolean(pastorChurch);
  $('openPastor').hidden = $('qPastor').hidden = !show;
}

function paint() {
  const { user, auth } = session(), signed = Boolean(user && auth) && !DEMO;
  $('pqChurch').textContent = churchOf(church())?.name?.[state.lang] || '';
  $('pqInboxTab').hidden = !pastorChurch;
  if (tab === 'inbox' && !pastorChurch) tab = 'ask';
  for (const b of $('pqTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('pqNeedLogin').hidden = signed;
  $('pqNeedText').textContent = t(DEMO ? 'pqDemo' : 'pqNeedLogin');
  $('pqLogin').hidden = DEMO || !auth;
  $('pqForm').hidden = tab !== 'ask';
  $('pqList').hidden = tab === 'ask' || tab === 'inbox' || !signed;
  $('pqNotifyBox').hidden = tab !== 'inbox';
  $('pqVisibility').replaceChildren(...['private', 'public'].map(v => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === visibility), onclick: () => { visibility = v; paint(); } }, v === visibility ? '✓ ' : '', t('pq_' + v))));
  $('pqVisibilityHelp').textContent = t(visibility === 'public' ? 'pqPublicHelp' : 'pqPrivateHelp');
  $('pqPassage').textContent = passage;
  $('pqText').placeholder = t('pqPh');
  $('pqNameRow').hidden = visibility !== 'public';
  if (visibility !== 'public') $('pqShowName').checked = false;
  const gate = signed && tab === 'ask' && askEnabled() && askStatus !== 'approved';
  $('pqApproval').hidden = !gate || askStatus === 'unknown';
  $('pqApprovalText').textContent = t(askStatus === 'pending' ? 'pqPending' : 'pqNeedApproval');
  $('pqRequestFields').hidden = askStatus === 'pending';
  const select = $('pqRequestChurch');
  options(select, [['', t('pqChooseChurch')], ...CHURCHES.filter(c => c.askPastor).map(c => [c.id, c.name[state.lang]])], select.value);
  select.disabled = $('pqIntro').disabled = $('pqRequest').disabled = requestingApproval;
  $('pqForm').hidden = tab !== 'ask' || (signed && askEnabled() && askStatus !== 'approved');
  $('pqSend').disabled = !signed || busy || !askEnabled() || askStatus !== 'approved';
  $('pqStatus').textContent = message || (askEnabled() ? '' : t('pqNoChurch'));
}

// 휴대폰 공유 창, 없으면 복사. 결과는 창 안(note)에 보입니다 (토스트는 대화상자에 가려짐)
async function share(item, note) {
  const text = askShareText(item, { question: t('pqQuestion'), answer: t('pqAnswer') });
  if (navigator.share) { try { await navigator.share({ title: t('pqTitle'), text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); note.textContent = t('copied'); } catch { note.textContent = text; }
}

const STATE_KEY = { waiting: 'qs_waiting', again: 'pqAgain', answered: 'qs_answered' };

function card(item, kind) {
  const who = item.visibility === 'public' ? item.name || t('pqNoName') : t('pqAnonymous');
  const status = askState(item);
  const head = el('div', { class: 'fb-head' }, el('b', {}, who), el('span', { class: 'fb-badge' }, askChurchName(item, state.lang)), el('span', { class: 'fb-badge' }, t('pq_' + item.visibility)),
    el('span', { class: `fb-badge${status === 'answered' ? ' fb-done' : ''}` }, t(STATE_KEY[status])));
  const times = [`${t('pqQuestion')} ${when(item.createdAt)}`, item.answeredAt ? `${t('pqAnswer')} ${when(item.answeredAt)}` : ''].filter(Boolean).join(' · ');
  const thread = (item.thread || []).map(m => el('div', { class: m.from === 'pastor' ? 'fb-reply' : '' },
    el('b', {}, [t(m.from === 'pastor' ? 'pqAnswer' : 'pqFollow'), m.by, when(m.at)].filter(Boolean).join(' · ')), m.from === 'pastor' ? answerView(m.text, 'fb-body answer-text') : el('p', { class: 'fb-body' }, m.text)));
  const parts = [head, el('p', { class: 'small' }, times), item.passage ? el('p', { class: 'small' }, item.passage) : null, el('p', { class: 'fb-body' }, item.text), ...thread];
  const done = el('span', { class: 'small', role: 'status' });
  const run = (button, job) => async () => {
    button.disabled = true; done.textContent = '';
    try { await job(); } catch (e) { done.textContent = failText(e); }
    button.disabled = false;
  };
  const acts = [el('button', { type: 'button', onclick: () => share(item, done) }, t('share'))];
  if (kind === 'mine') {
    if ((item.thread || []).length < PQ_THREAD_MAX - 1) { // 마지막 한 칸은 목사님 답 몫
      const more = el('textarea', { rows: '3', maxlength: String(PQ_ANSWER_MAX), 'aria-label': t('pqFollow'), placeholder: t('pqFollowPh') });
      more.value = drafts.get(item.id) || '';
      more.oninput = () => drafts.set(item.id, more.value);
      const send = el('button', { type: 'button', class: 'primary' }, t('fbSend'));
      send.onclick = run(send, async () => {
        const msg = makeMessage('asker', more.value);
        if (!msg) { done.textContent = t('qNeedText'); return; }
        if (!navigator.onLine) { done.textContent = t('fbOffline'); return; }
        await within(session().auth.pastorApi.follow(item.id, msg));
        drafts.delete(item.id);
        await load();
      });
      parts.push(more);
      acts.unshift(send);
    }
    const remove = el('button', { type: 'button', class: 'ghost danger' }, t('noteDelete'));
    remove.onclick = run(remove, async () => {
      if (!confirm(t('pqDeleteAsk'))) return;
      await within(session().auth.pastorApi.remove(item.id, session().user.uid));
      await load();
    });
    acts.push(remove);
    // 나눔 동의: 언제든 켜고 끌 수 있고, 끄면 나눈 글도 바로 사라집니다
    const agree = el('input', { type: 'checkbox' });
    agree.checked = item.shareOk === true;
    agree.onchange = run(agree, async () => {
      const ok = agree.checked;
      try {
        if (!navigator.onLine) throw new Error('offline');
        await within(session().auth.pastorApi.setShareOk(item.id, ok));
        item.shareOk = ok; done.textContent = t(ok ? 'pqShareOn' : 'pqShareOff');
      } catch (e) { agree.checked = !ok; throw e; }
    });
    parts.push(el('label', { class: 'pq-check' }, agree, el('span', {}, t('pqShareOk'), el('small', {}, t('pqShareHelp')))));
  }
  return el('article', { class: 'card fb-item' }, parts, el('div', { class: 'row' }, ...acts, done));
}

async function load() {
  const mine = ++request, { user, auth } = session(), kind = tab, where = church();
  if (kind === 'ask' || kind === 'inbox' || !user || !auth || DEMO) return;
  const note = text => $('pqList').replaceChildren(el('p', { class: 'small', role: 'status' }, text));
  note(t('loading'));
  try {
    const api = auth.pastorApi;
    const list = await within(kind === 'mine' ? api.mine(user.uid) : api.published(where));
    if (mine !== request) return;
    list.sort((a, b) => b.createdAt - a.createdAt);
    if (list.length) $('pqList').replaceChildren(...list.map(item => card(item, kind))); else note(t('pqEmpty'));
  } catch (e) { if (mine === request) note(failText(e)); }
}

async function loadApproval() {
  const { user, auth } = session();
  if (!user || !auth || DEMO) return;
  const turn = check;
  const currentChurch = state.church;
  try {
    const ok = await within(auth.pastorApi.approved(user.uid));
    if (turn !== check) return;
    const status = ok && ok.church === currentChurch ? 'approved' : (await within(auth.pastorApi.myAskRequest(user.uid))) ? 'pending' : 'none';
    if (turn !== check || currentChurch !== state.church || requestingApproval) return;
    askStatus = status;
  } catch {
    if (turn !== check || currentChurch !== state.church || requestingApproval) return;
    askStatus = 'unknown';
  }
  paint();
  if (user.uid === OWNER_UID) loadAdmin();
}

// 앱 주인: 신청 목록. 소개 글과 교회만 보이고 승인·거절하면 신청서는 지워집니다
async function loadAdmin() {
  const { auth } = session(), box = $('pqAdmin');
  try {
    const list = await within(auth.pastorApi.askRequests());
    if (session().user?.uid !== OWNER_UID) return; // 조회 중 로그아웃·계정 전환이면 채우지 않음
    box.hidden = !list.length || tab !== 'ask';
    box.replaceChildren(...list.map(r => el('li', { class: 'tov-card' }, el('b', {}, askChurchName(r, state.lang)), el('p', { class: 'small' }, r.intro),
      el('button', { type: 'button', class: 'primary', onclick: async () => { await auth.pastorApi.approveAsk(r); loadAdmin(); } }, t('pqApprove')),
      el('button', { type: 'button', class: 'ghost danger', onclick: async () => { await auth.pastorApi.rejectAsk(r.uid); loadAdmin(); } }, t('pqReject')))));
  } catch { box.hidden = true; }
}

/** 로그인·로그아웃·교회 바꾸기 때 */
export async function refreshPastor() {
  const { user, auth } = session(), uid = user?.uid || '';
  if (owner !== uid) {
    owner = uid; check++; request++; pastorChurch = ''; askStatus = 'unknown'; message = ''; passage = ''; drafts.clear();
    requestingApproval = false;
    $('pqAdmin').replaceChildren(); $('pqAdmin').hidden = true;
    $('pqRequestChurch').value = $('pqIntro').value = '';
    $('pqText').value = ''; $('pqShareOk').checked = false; $('pqList').replaceChildren();
  }
  paintButtons();
  if ($('pqDlg').open) { paint(); load(); }
  loadApproval();
  if (!user?.email || !auth || DEMO) return;
  const turn = check;
  const me = await within(auth.pastorApi.pastor(user.email)).catch(() => undefined);
  if (turn !== check || me === undefined) return; // 확인하지 못했으면 알던 대로
  pastorChurch = me?.church || '';
  paintButtons();
  if ($('pqDlg').open) paint();
}

export function openPastor(start = 'mine', draft = null) {
  tab = start; message = ''; $('pqSentNote').textContent = '';
  if (draft) { $('pqText').value = draft.text; passage = draft.passage; visibility = 'private'; }
  paint();
  if (!$('pqDlg').open) $('pqDlg').showModal();
  $('pqDlg').scrollTop = 0;
  load();
}

export function initPastor(getSession, login, push, setChurch) {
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
  $('pqForm').onsubmit = async e => {
    e.preventDefault();
    const { user, auth } = session();
    if (busy || !user || !auth || DEMO) return;
    const item = makeAsk({ church: state.church, visibility, text: $('pqText').value, passage, name: user.displayName, showName: $('pqShowName').checked, shareOk: $('pqShareOk').checked });
    if (!item) { message = t(askEnabled() ? 'qNeedText' : 'pqNoChurch'); paint(); return; }
    if (!navigator.onLine) { message = t('fbOffline'); paint(); return; }
    busy = true; message = t('fbSending'); paint();
    try {
      await within(auth.pastorApi.send(item, user.uid));
      $('pqText').value = ''; passage = ''; busy = false; $('pqShowName').checked = $('pqShareOk').checked = false; // 실명 공개는 질문마다 다시 동의
      openPastor('mine');
      $('pqSentNote').textContent = t('pqSent');
    } catch (err) { busy = false; message = failText(err); paint(); } // 쓴 글은 그대로 둡니다
  };
  $('pqRequest').onclick = async () => {
    const { user, auth } = session(), intro = $('pqIntro').value.trim().slice(0, 200);
    if (requestingApproval || askStatus !== 'none' || !user || !auth || DEMO || !askEnabled()) return;
    const select = $('pqRequestChurch'), selectedChurch = select.value;
    if (!select.reportValidity() || !canAskPastor(selectedChurch)) return;
    if (!intro) { message = t('qNeedText'); paint(); return; }
    const turn = check;
    requestingApproval = true;
    paint();
    try {
      await within(auth.pastorApi.requestAsk(user.uid, { church: selectedChurch, intro, at: Date.now() }));
      if (turn !== check) return;
      $('pqIntro').value = '';
      askStatus = 'pending';
      message = '';
      if (selectedChurch !== state.church) setChurch(selectedChurch);
    } catch (e) {
      if (turn !== check) return;
      message = failText(e);
    }
    requestingApproval = false;
    paint();
  };
  paintButtons();
}
