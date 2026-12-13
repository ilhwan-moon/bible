// 의견 보내기 화면: 보내기 · 내 의견 · (관리자) 받은 의견
import { DEMO } from './demo-boot.js';
import { $, el, options } from './dom.js';
import { APP_VERSION, FB_SHOT_MAX, FB_STATUSES, FB_TEXT_MAX, FB_TYPES, isAdmin, makeFeedback, unreadAll, unreadMine } from './feedback.js';
import { state, t } from './store.js';
import { view } from './views.js';

let session = () => ({}); // { user, auth }
let tab = 'send', type = 'inconvenient', shot = '', from = '', owner = '', message = '', busy = false, shrinking = false, request = 0, shotRequest = 0;
let unread = { all: [], mine: [] }, checks = 0, checkedAt = 0;

// 숫자 배지: 설정 아이콘, 설정의 「의견 관리」·「의견 보내기」, 창의 탭 (CSS 가 data-count 를 그립니다)
function paintBadges() {
  const { all, mine } = unread;
  for (const [node, n] of [[$('openSettings'), all.length + mine.length], [$('openSettingsRead'), all.length + mine.length], [$('openFbAdmin'), all.length], [$('openFeedback'), mine.length], [$('fbAdminTab'), all.length], [$('fbTabs')?.querySelector('[data-tab=mine]'), mine.length]]) {
    if (!node) continue;
    if (n) { node.dataset.count = n > 99 ? '99+' : String(n); node.setAttribute('aria-description', t('fbUnread').replace('{n}', n)); }
    else { delete node.dataset.count; node.removeAttribute('aria-description'); }
  }
}

/** 새 의견·새 답변 세기. 실패하면(오프라인 등) 지금 배지를 그대로 둡니다 */
export async function checkFeedback(force = false) {
  const { user, auth } = session();
  if (!user || !auth || DEMO || (!force && Date.now() - checkedAt < 60000)) return;
  const turn = ++checks, api = auth.feedbackApi;
  checkedAt = Date.now();
  try {
    const admin = isAdmin(user);
    // 관리자는 자기 글에 자기가 답하므로 새 답변은 세지 않습니다
    const [list, seen] = await within(Promise.all([admin ? api.all() : api.mine(user.uid), api.seen(user.uid)]));
    if (turn !== checks) return;
    unread = admin ? { all: unreadAll(list, seen, user.uid), mine: [] } : { all: [], mine: unreadMine(list, seen) };
    paintBadges();
  } catch { checkedAt = 0; }
}

/** 목록을 화면에 보였으면 읽은 것으로 */
function markRead(kind, list, uid, api) {
  const ids = unread[kind];
  const shown = kind === 'all' ? list : list.filter(x => x.reply); // 세기가 끝나기 전에 열어도 빠짐없이
  if (!shown.length) return;
  checks++; // 먼저 시작한 세기가 배지를 되살리지 않게
  unread = { ...unread, [kind]: ids.filter(id => !shown.some(x => x.id === id)) };
  paintBadges();
  api.markSeen(uid, { [kind]: Object.fromEntries(shown.map(x => [x.id, kind === 'all' ? true : x.repliedAt || 0])) }).catch(() => {});
}

const where = () => {
  const sub = view() === 'mine' ? document.querySelector('#notesTabs [aria-pressed=true]')?.dataset.tab : '';
  return [view(), sub].filter(Boolean).join('/');
};
const screenInfo = () => [from, `${innerWidth}×${innerHeight} @${Math.round(devicePixelRatio * 10) / 10}`, state.lang,
  matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'app' : 'browser'].join(' · ');

// 인터넷이 느리거나 끊기면 Firestore 는 끝없이 기다리므로 시간을 정합니다
const within = (p, ms = 20000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const failText = e => t(e?.code === 'permission-denied' ? 'fbNotReady' : 'fbFail');

async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (let side = 1600; side >= 600; side -= 250) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = el('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', 0.75);
      if (out.length <= FB_SHOT_MAX) return out;
    }
    throw new Error('too big');
  } finally { URL.revokeObjectURL(url); }
}

function paintShot() {
  $('fbShotPreview').hidden = $('fbShotClear').hidden = !shot;
  if (shot) $('fbShotPreview').src = shot; else { $('fbShotPreview').removeAttribute('src'); $('fbShot').value = ''; }
}

function paint() {
  const { user, auth } = session(), admin = isAdmin(user) && !DEMO;
  $('fbAdminTab').hidden = !admin;
  paintBadges();
  if (tab === 'all' && !admin) tab = 'send';
  for (const b of $('fbTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  const signed = Boolean(user && auth) && !DEMO;
  $('fbNeedLogin').hidden = signed;
  $('fbNeedText').textContent = t(DEMO ? 'fbDemo' : 'fbNeedLogin');
  $('fbLogin').hidden = DEMO || !auth;
  $('fbForm').hidden = tab !== 'send';
  $('fbList').hidden = tab === 'send' || !signed;
  $('fbTypes').replaceChildren(...FB_TYPES.map(k => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === type), onclick: () => { type = k; paint(); } }, t('fbType_' + k))));
  $('fbText').placeholder = t('fbPh');
  $('fbAuto').textContent = `${t('fbAuto')}: ${APP_VERSION} · ${screenInfo()} · ${t('fbDevice')}`;
  $('fbSend').disabled = !signed || busy || shrinking;
  $('fbStatus').textContent = message;
}

const badge = s => el('span', { class: `fb-badge fb-${s}` }, t('fbStatus_' + (FB_STATUSES.includes(s) ? s : 'received')));
const day = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

function shotButton(item) {
  if (!item.hasShot) return null;
  const box = el('div', {});
  const button = el('button', { type: 'button', class: 'link', onclick: async () => {
    button.disabled = true;
    try {
      const data = await within(session().auth.feedbackApi.shot(item.id));
      if (!/^data:image\/jpeg;base64,/.test(data || '')) throw new Error('no image');
      box.replaceChildren(el('img', { class: 'fb-shot', src: data, alt: t('fbShot') }));
    } catch (e) { button.disabled = false; button.textContent = failText(e); }
  } }, t('fbShotSee'));
  box.append(button);
  return box;
}

function card(item) {
  const admin = tab === 'all';
  const head = el('div', { class: 'fb-head' }, el('b', {}, FB_TYPES.includes(item.type) ? t('fbType_' + item.type) : ''), badge(item.status), el('span', { class: 'small' }, day(item.createdAt)));
  const info = admin ? [el('p', { class: 'small' }, [item.name, item.version, item.screen].filter(Boolean).join(' · ')), el('p', { class: 'small' }, item.device)] : [];
  const parts = [head, ...info, el('p', { class: 'fb-body' }, item.text), shotButton(item)];
  if (!admin) {
    if (item.reply) parts.push(el('div', { class: 'fb-reply' }, el('b', {}, t('fbReply')), el('p', { class: 'fb-body' }, item.reply)));
    return el('article', { class: 'card fb-item' }, parts);
  }
  const status = el('select', { 'aria-label': t('fbStatus') });
  options(status, FB_STATUSES.map(s => [s, t('fbStatus_' + s)]), item.status);
  const reply = el('textarea', { rows: '3', maxlength: String(FB_TEXT_MAX), 'aria-label': t('fbReply'), placeholder: t('fbReply') });
  reply.value = item.reply || '';
  const done = el('span', { class: 'small', role: 'status' });
  const save = el('button', { type: 'button', class: 'primary', onclick: async () => {
    save.disabled = true; done.textContent = '';
    const text = reply.value.trim();
    const patch = { status: status.value, reply: text, repliedAt: text === (item.reply || '') ? item.repliedAt || 0 : Date.now() };
    try {
      await within(session().auth.feedbackApi.answer(item.id, patch));
      Object.assign(item, patch);
      head.querySelector('.fb-badge').replaceWith(badge(item.status));
      done.textContent = t('fbSavedAnswer');
    } catch (e) { done.textContent = failText(e); }
    save.disabled = false;
  } }, t('noteSave'));
  return el('article', { class: 'card fb-item' }, parts, status, reply, el('div', { class: 'row' }, save, done));
}

async function load() {
  const mine = ++request, { user, auth } = session(), kind = tab;
  if (tab === 'send' || !user || !auth || DEMO) return;
  const note = text => $('fbList').replaceChildren(el('p', { class: 'small', role: 'status' }, text));
  note(t('loading'));
  try {
    const list = await within(tab === 'all' ? auth.feedbackApi.all() : auth.feedbackApi.mine(user.uid));
    if (mine !== request) return;
    list.sort((a, b) => b.createdAt - a.createdAt);
    const fresh = unread[kind];
    if (list.length) $('fbList').replaceChildren(...list.map(item => {
      const node = card(item);
      if (fresh.includes(item.id)) node.classList.add('fb-new');
      return node;
    })); else note(t('fbEmpty'));
    if ($('fbDlg').open) markRead(kind, list, user.uid, auth.feedbackApi);
  } catch (e) { if (mine === request) note(failText(e)); }
}

/** 로그인·로그아웃 때. 계정이 바뀌면 쓰던 글과 목록을 비웁니다 */
export function refreshFeedback() {
  const uid = session().user?.uid || '';
  $('openFbAdmin').hidden = !isAdmin(session().user) || DEMO;
  if (owner !== uid) {
    unread = { all: [], mine: [] }; checks++; checkedAt = 0; paintBadges();
    if (owner) { $('fbText').value = ''; shot = ''; message = ''; paintShot(); }
    owner = uid; request++; $('fbList').replaceChildren();
  }
  if ($('fbDlg').open) { paint(); load(); }
  checkFeedback(true);
}

export function openFeedback(start) {
  from = where();
  // 새 답변이 있으면 바로 「내 의견」
  tab = typeof start === 'string' ? start : unread.mine.length ? 'mine' : 'send'; message = '';
  paint();
  if (!$('fbDlg').open) $('fbDlg').showModal();
  $('fbDlg').scrollTop = 0;
  load();
}

export function initFeedback(getSession, login) {
  session = getSession;
  $('openFeedback').onclick = () => openFeedback();
  $('openFbAdmin').onclick = () => openFeedback('all');
  $('openSettings').addEventListener('click', () => { paintBadges(); checkFeedback(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkFeedback(); });
  $('fbLogin').onclick = login;
  for (const b of $('fbTabs').querySelectorAll('button')) b.onclick = () => { tab = b.dataset.tab; message = ''; paint(); load(); };
  $('fbShot').onchange = async e => {
    const file = e.target.files[0], mine = ++shotRequest;
    if (!file) return;
    message = ''; shot = ''; shrinking = true; paintShot(); paint();
    let out = '';
    try { out = await shrink(file); } catch { message = t('fbShotFail'); }
    if (mine !== shotRequest) return;
    shot = out; shrinking = false; paintShot(); paint();
  };
  $('fbShotClear').onclick = () => { shot = ''; paintShot(); };
  $('fbForm').onsubmit = async e => {
    e.preventDefault();
    const { user, auth } = session();
    if (busy || shrinking || !user || !auth || DEMO) return;
    const item = makeFeedback({ type, text: $('fbText').value, uid: user.uid, name: user.displayName, device: navigator.userAgent, screen: screenInfo(), hasShot: Boolean(shot) });
    if (!item) { message = t('fbEmptyText'); paint(); return; }
    if (!navigator.onLine) { message = t('fbOffline'); paint(); return; }
    busy = true; message = t('fbSending'); paint();
    try {
      await within(auth.feedbackApi.send(item, shot));
      $('fbText').value = ''; shot = ''; paintShot();
      message = t('fbSent');
    } catch (err) { message = failText(err); } // 쓴 글은 그대로 둡니다
    busy = false; paint();
  };
}
