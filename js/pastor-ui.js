// 목사님께 묻기 화면: 질문 보내기 · 답글 받기 · (목사님) 질문함 · (앱 주인) 목사님 등록
import { DEMO } from './demo-boot.js';
import { $, el } from './dom.js';
import { isAdmin } from './feedback.js';
import { REPLY_MAX, cleanPastorQuestion, makePastorQuestion, makeReply, unseenReplies } from './pastor.js';
import { receiveReplies } from './questions.js';
import { onQuestions, putQuestion, questions } from './questions-store.js';
import { newId } from './study.js';
import { state, t } from './store.js';
import { memberEmail } from './tov-share.js';

let session = () => ({}); // { user, auth }
let login = () => {}, toast = () => {}, rangeLabel = () => '';
let pastor = null; // 목사님으로 등록된 계정이면 { name }
let owner = '', checkedAt = 0, asking = null, busy = false, tab = 'waiting', request = 0;
const drafts = new Map(); // 쓰던 답글 { 질문 id: { rid, text } }
const SEEN = 'dailybible.pastorSeen';
export const REPLY_POLL_MS = 2 * 60000; // 앱을 열어 둔 동안 답글을 다시 확인하는 간격

const api = () => session().auth?.pastorApi;
const signed = () => Boolean(session().user && api()) && !DEMO;
// 인터넷이 느리거나 끊기면 Firestore 는 끝없이 기다리므로 시간을 정합니다
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const failText = e => t(e?.code === 'permission-denied' ? 'paNotReady' : 'paFail');
const day = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

// ── 새 답변 표시 (이 기기에서 펼쳐 본 답은 기억)
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN)) || []); } catch { return new Set(); } };
export const unseenOf = n => unseenReplies([n], seen());
function paintNew() {
  const count = unseenReplies(Object.values(questions), seen()).length;
  for (const node of [document.querySelector('#tabbar [data-view=mine]'), document.querySelector('#notesTabs [data-tab=questions]')]) {
    if (count) { node.dataset.count = String(count); node.setAttribute('aria-description', t('paNew')); }
    else { delete node.dataset.count; node.removeAttribute('aria-description'); }
  }
}
export function seeReplies(n) {
  const fresh = unseenOf(n);
  if (!fresh.length) return;
  try { localStorage.setItem(SEEN, JSON.stringify([...seen(), ...fresh])); } catch {}
  paintNew();
}

// ── 질문한 사람: 보내기
/** 질문 하나 아래에 붙는 「목사님께 보내기」 또는 보냈다는 표시 */
export function pastorBox(n) {
  if (n.sent) return el('p', { class: 'small pa-sent' }, [t('paSentInfo'), day(n.sent.at), t(n.sent.anon ? 'paAnonName' : 'paNamed')].join(' · '));
  return el('button', { type: 'button', class: 'pa-ask', onclick: () => openAsk(n.id) }, t('paSend'));
}

function paintAsk() {
  const ok = signed();
  $('askText').textContent = questions[asking]?.q || '';
  $('askNeed').hidden = ok;
  $('askNeed').textContent = t(DEMO ? 'paDemo' : 'paNeedLogin');
  $('askLogin').hidden = ok || DEMO || !session().auth;
  $('askSend').disabled = !ok || busy;
}
function openAsk(id) {
  asking = id;
  $('askAnon').checked = true;
  $('askStatus').textContent = '';
  paintAsk();
  $('askDlg').showModal();
}
async function send(e) {
  e.preventDefault();
  const { user } = session(), n = questions[asking];
  if (busy || !signed() || !n || n.deleted || n.sent) return;
  const anon = $('askAnon').checked;
  const item = makePastorQuestion(n, { anon, name: user.displayName });
  if (!item) return;
  if (!navigator.onLine) { $('askStatus').textContent = t('paOffline'); return; }
  busy = true; paintAsk();
  $('askStatus').textContent = t('paSending');
  let failed = null;
  try { await within(api().send(n.id, user.uid, item)); }
  catch (err) { // 앞서 보낸 것이 늦게 도착했거나 다른 기기에서 이미 보냈으면 성공
    if (!(await within(api().owns(n.id, user.uid)).catch(() => false))) failed = err;
  }
  busy = false;
  if (session().user?.uid !== user.uid) return;
  paintAsk();
  if (failed) { $('askStatus').textContent = failText(failed); return; }
  const now = questions[n.id];
  if (now && !now.deleted) putQuestion({ ...now, sent: { at: item.createdAt, anon } });
  $('askDlg').close();
  toast(t('paSent'));
}

/** 보낸 질문에 답글이 달렸는지 확인해 내 질문에 넣습니다 (로그인·앱으로 돌아올 때·열어 둔 동안, 1분에 한 번까지) */
export async function checkReplies(force = false) {
  if (!signed() || (!force && Date.now() - checkedAt < 60000)) return;
  const { user } = session(), a = api();
  checkedAt = Date.now();
  let added = 0;
  await Promise.all(Object.values(questions).filter(n => !n.deleted && n.sent).map(async ({ id }) => {
    try {
      const replies = await within(a.replies(id));
      const n = questions[id];
      if (session().user?.uid !== user.uid || !n || n.deleted) return;
      const next = receiveReplies(n, replies);
      if (next === n) return;
      putQuestion(next);
      added++;
    } catch { checkedAt = 0; }
  }));
  if (added) toast(t('paArrived'));
}

// ── 목사님 질문함
function paintInboxBadge(n) {
  if (n) $('openPastor').dataset.count = n > 99 ? '99+' : String(n);
  else delete $('openPastor').dataset.count;
}

function card(q, a) {
  const replies = el('ol', { class: 'q-answers' });
  const showReplies = list => replies.replaceChildren(...list.sort((x, y) => x.createdAt - y.createdAt)
    .map(r => el('li', {}, el('div', { class: 'q-who' }, [r.by, day(r.createdAt)].join(' · ')), el('p', {}, r.text))));
  const status = el('p', { class: 'small', role: 'status' });
  const input = el('textarea', { rows: '4', maxlength: String(REPLY_MAX), 'aria-label': t('paReply'), placeholder: t('paReply') });
  input.value = drafts.get(q.id)?.text || '';
  input.oninput = () => drafts.set(q.id, { rid: drafts.get(q.id)?.rid || newId(), text: input.value });
  const button = el('button', { type: 'button', class: 'primary', onclick: async () => {
    const reply = makeReply(input.value, pastor?.name);
    if (!reply) { status.textContent = t('paNeedReply'); return; }
    if (!navigator.onLine) { status.textContent = t('paOffline'); return; }
    if (!confirm(t('paReplyAsk'))) return;
    const { rid } = drafts.get(q.id);
    button.disabled = true; status.textContent = t('paSending');
    try { await within(a.reply(q.id, rid, reply)); }
    catch (err) { // 늦게 도착한 앞선 전송이면 성공, 그때와 글이 다르면 새 답글로 다시 보낼 수 있게
      const there = (await within(a.replies(q.id)).catch(() => [])).find(r => r.id === rid);
      if (there?.text !== reply.text) {
        if (there) drafts.set(q.id, { rid: newId(), text: input.value });
        button.disabled = false; status.textContent = failText(err); return;
      }
    }
    drafts.delete(q.id);
    input.value = ''; button.disabled = false; status.textContent = t('paReplied');
    within(a.replies(q.id)).then(showReplies).catch(() => {});
    refreshWaiting();
  } }, t('paReplySend'));
  if (q.status === 'answered') within(a.replies(q.id)).then(showReplies).catch(e => { status.textContent = failText(e); });
  return el('article', { class: 'card fb-item', 'data-id': q.id },
    el('div', { class: 'fb-head' }, el('b', {}, q.name || t('paAnonName')), el('span', { class: `badge q-${q.status}` }, t('qs_' + q.status)), el('span', { class: 'small' }, day(q.createdAt))),
    q.refs.length ? el('p', { class: 'small' }, q.refs.map(r => rangeLabel(r)).join(' · ')) : null,
    el('p', { class: 'fb-body' }, q.text), replies, input, el('div', { class: 'row' }, button, status));
}

async function load() {
  const turn = ++request, a = api(), status = tab;
  for (const b of $('paTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === status));
  const note = text => el('p', { class: 'small', role: 'status' }, text);
  if (!pastor || !a) return $('paList').replaceChildren();
  $('paList').replaceChildren(note(t('loading')));
  const cards = [];
  // 한 쪽씩 받아 아래에 붙입니다. 이미 그린 카드는 그대로 두어 쓰던 답글이 남습니다
  const more = async after => {
    const { items, next } = await within(a.page(status, after));
    if (turn !== request) return;
    if (status === 'waiting' && !after) paintInboxBadge(items.length);
    cards.push(...items.map(d => card(cleanPastorQuestion(d), a)));
    const failed = note('');
    const button = next && el('button', { type: 'button', class: 'wide', onclick: async () => {
      button.disabled = true; failed.textContent = t('loading');
      try { await more(next); }
      catch (e) { button.disabled = false; failed.textContent = failText(e); }
    } }, t('paMore'));
    $('paList').replaceChildren(...(cards.length ? cards : [note(t('paEmpty'))]), ...(button ? [button, failed] : []));
  };
  try { await more(null); }
  catch (e) { if (turn === request) $('paList').replaceChildren(note(failText(e))); }
}
const refreshWaiting = () => within(api().page('waiting')).then(p => { if (pastor) paintInboxBadge(p.items.length); }).catch(() => {});

// ── 앱 주인: 목사님 등록 (관리 화면은 한국어)
const say = text => { $('paAdminStatus').textContent = text; };
async function paintMembers() {
  try {
    const members = await within(api().members());
    $('paMembers').replaceChildren(...(members.length ? members.map(m => el('li', {}, el('b', {}, m.name), el('div', { class: 'small' }, m.email),
      el('button', { type: 'button', class: 'link', onclick: async () => {
        if (!confirm(`${m.name}(${m.email})님의 목사님 권한을 뺍니다.`)) return;
        try { await within(api().removeMember(m.email)); say(''); paintMembers(); refreshPastor(); } catch (e) { say('빼지 못했습니다: ' + e.message); }
      } }, '빼기'))) : [el('li', { class: 'small' }, '아직 등록한 목사님이 없습니다.')]));
  } catch (e) { say('목록을 읽지 못했습니다: ' + e.message); }
}

/** 로그인·로그아웃 때와 설정을 열 때. 계정이 바뀌면 질문함을 비웁니다 */
export async function refreshPastor() {
  const { user } = session(), uid = user?.uid || '';
  if (owner !== uid) {
    owner = uid; pastor = null; checkedAt = 0; request++; drafts.clear();
    $('paList').replaceChildren(); $('paMembers').replaceChildren(); paintInboxBadge(0);
    for (const id of ['pastorDlg', 'pastorAdminDlg']) if ($(id).open) $(id).close();
  }
  $('openPastorAdmin').hidden = !isAdmin(user) || DEMO;
  if ($('askDlg').open) paintAsk();
  let me = null;
  if (signed() && user.email) {
    try { me = await within(api().me(user.email)); } catch { me = pastor; } // 끊겼으면 알던 대로 (읽기 권한은 규칙이 지킵니다)
  }
  if (session().user?.uid !== user?.uid) return;
  pastor = me?.name ? me : null;
  $('openPastor').hidden = !pastor;
  if (pastor) refreshWaiting();
}

export function initPastor(opts) {
  ({ session, login, toast, rangeLabel } = opts);
  $('askForm').onsubmit = send;
  $('askCancel').onclick = () => $('askDlg').close();
  $('askLogin').onclick = () => login();
  $('openPastor').onclick = () => { tab = 'waiting'; $('pastorDlg').showModal(); $('pastorDlg').scrollTop = 0; load(); };
  for (const b of $('paTabs').querySelectorAll('button')) b.onclick = () => { tab = b.dataset.tab; load(); };
  $('openPastorAdmin').onclick = () => { say(''); $('pastorAdminDlg').showModal(); paintMembers(); };
  $('paAddForm').onsubmit = async e => {
    e.preventDefault();
    const email = memberEmail($('paEmail').value), name = $('paName').value.trim().slice(0, 50);
    if (!email || !name) return say('이름과 구글 이메일을 확인해 주세요.');
    try { await within(api().addMember(email, name)); e.target.reset(); say(`${name}님을 목사님으로 등록했습니다.`); paintMembers(); refreshPastor(); }
    catch (err) { say('등록하지 못했습니다: ' + err.message); }
  };
  $('openSettings').addEventListener('click', () => { refreshPastor(); });
  onQuestions(paintNew);
  // 계속 보고 있으면 로그인·복귀 같은 계기가 없으므로 주기적으로 확인 (화면에 안 보이거나 끊겼으면 쉼)
  setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) checkReplies(); }, REPLY_POLL_MS);
  paintNew();
}
