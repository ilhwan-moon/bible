import { CHURCHES, FIREBASE_CONFIG } from '../js/config.js';
import { $, el } from '../js/dom.js';
import { PQ_ANSWER_MAX, PQ_THREAD_MAX, askChurchName, askShareText, askState, makeMessage } from '../js/pastor.js';
import { memberEmail } from '../js/tov-share.js';
import { finishRedirect, guardInApp, signIn } from '../js/login.js';
import { createGate, editFields, pick } from './core.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const STATE = { waiting: '새 질문', again: '추가 질문', answered: '답변함' };
const EMPTY = {
  waiting: ['답할 질문이 없습니다', '모든 질문에 답하셨습니다. 감사합니다. 새 질문이 오면 여기에 나타납니다.'],
  answered: ['답변한 질문이 아직 없습니다', '답을 보내면 이곳에 모입니다.'],
  star: ['즐겨찾기한 질문이 없습니다', '질문 오른쪽 위의 ☆ 를 누르면 여기에 모아 둡니다.'],
  all: ['받은 질문이 없습니다', '새 질문이 오면 여기에 나타납니다.'],
};
const drafts = new Map(); // 쓰는 중인 답. 목록이 새로 와도 남기고, 계정이 바뀌면 지웁니다
// 임시 저장: 이 기기 안에만 두었다가(로그인한 계정별), 보내거나 로그아웃하면 지웁니다. 서버로 보내지 않습니다
const DRAFT = 'pastorDraft:';
const store = {
  key: id => `${DRAFT}${who}:${id}`,
  get(id) { try { return localStorage.getItem(this.key(id)) || ''; } catch { return ''; } },
  set(id, text) { try { if (text) localStorage.setItem(this.key(id), text); else localStorage.removeItem(this.key(id)); } catch { /* 저장 공간이 막힌 브라우저: 화면 안 임시 저장만 */ } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith(DRAFT)).forEach(k => localStorage.removeItem(k)); } catch { /* 위와 같음 */ } },
};
const draftOf = id => drafts.get(id) ?? store.get(id);
let toastTimer = 0;
const cards = new Map();
const opened = new Set(); // 펼쳐 둔 질문
const filter = { tab: 'waiting', church: 'mine' };
let who = '', session = 0; // session: 계정이 바뀌면 늘어나, 이전 계정의 늦은 결과를 버립니다
let last = null;

const status = (node, text) => {
  node.textContent = text;
  if (node.id === 'inboxStatus') { clearTimeout(toastTimer); if (text) toastTimer = setTimeout(() => { node.textContent = ''; }, 6000); }
};
const when = ms => new Date(ms).toLocaleString('ko', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const churchName = id => askChurchName({ church: id }, 'ko');
const asker = item => (item.visibility === 'public' ? item.name || '이름 없음' : '익명');
const copyText = item => askShareText(item, { question: '질문', answer: '답변' });
async function copy(text) {
  try { await navigator.clipboard.writeText(text); status($('inboxStatus'), '복사했습니다.'); } catch { status($('inboxStatus'), '복사하지 못했습니다.'); }
}

// 인터넷 확인 → 저장. 결과는 화면 위쪽 상태 줄에 남깁니다 (카드는 목록이 새로 오면 다시 그려짐)
async function save(button, job, done) {
  if (!navigator.onLine) return status($('inboxStatus'), '인터넷 연결을 확인해 주세요.');
  const mine = session;
  button.disabled = true; status($('inboxStatus'), '저장 중…');
  try { await job(); if (mine === session) status($('inboxStatus'), done); }
  catch { if (mine === session) status($('inboxStatus'), '저장하지 못했습니다. 다시 시도해 주세요.'); }
  button.disabled = false;
}

function card(item, api, me, starred) {
  const admin = !!me.admin, mineChurch = admin || item.church === me.church;
  const key = JSON.stringify([item, starred, me]), old = cards.get(item.id);
  if (old?.key === key) return old.node;
  const state = askState(item), thread = item.thread || [];
  const star = admin ? null : el('button', { type: 'button', class: 'star', 'aria-pressed': String(starred), 'aria-label': starred ? '즐겨찾기 빼기' : '즐겨찾기에 담기' }, starred ? '★' : '☆');
  if (star) star.onclick = () => save(star, () => api.star(item.id, !starred), starred ? '즐겨찾기에서 뺐습니다.' : '즐겨찾기에 담았습니다.');

  const editBtn = (index, label) => {
    const b = el('button', { type: 'button', class: 'small' }, label);
    b.onclick = () => {
      const now = index < 0 ? item.text : thread[index].text;
      const text = prompt('내용을 고쳐 주세요.', now);
      if (text === null || text === now) return;
      if (!editFields(item, index, text)) return status($('inboxStatus'), '내용이 비었거나 너무 깁니다.');
      save(b, () => api.edit(item, index, text), '고쳤습니다.');
    };
    return b;
  };
  const bubbles = thread.map((m, i) => el('div', { class: 'msg ' + (m.from === 'pastor' ? 'pastor' : 'asker') },
    el('p', { class: 'small' }, [m.from === 'pastor' ? m.by || '목사님' : '추가 질문', when(m.at)].join(' · ')), el('p', { class: 'body' }, m.text), admin ? editBtn(i, '고치기') : null));
  const acts = [el('button', { type: 'button', onclick: () => copy(copyText(item)) }, '복사')];
  let note = null;
  let reply = null;
  if (mineChurch && thread.length < PQ_THREAD_MAX) {
    reply = el('textarea', { rows: '6', maxlength: String(PQ_ANSWER_MAX), 'aria-label': '답변', placeholder: item.visibility === 'public' ? '답변 (로그인한 사용자 누구나 봅니다)' : '답변' });
    reply.value = draftOf(item.id);
    note = el('p', { class: 'small draft' }, reply.value ? '임시 저장된 글이 있습니다.' : '쓰는 동안 이 기기에 임시 저장됩니다. 로그아웃하면 지워집니다.');
    reply.oninput = () => { drafts.set(item.id, reply.value); store.set(item.id, reply.value); note.textContent = reply.value ? '임시 저장됨' : '쓰는 동안 이 기기에 임시 저장됩니다.'; };
    const send = el('button', { type: 'button', class: 'primary' }, '답변 보내기');
    send.onclick = () => {
      const msg = makeMessage('pastor', reply.value, me.name);
      if (!msg) return status($('inboxStatus'), '답변을 적어 주세요.');
      const mine = session;
      save(send, async () => {
        drafts.delete(item.id); store.set(item.id, ''); // 목록이 먼저 새로 와도 보낸 글이 칸에 남지 않게
        try { await api.reply(item, msg); }
        catch (e) {
          if (mine !== session) throw e; // 계정이 바뀐 뒤의 실패: 이전 계정이 쓴 글을 되살리지 않음
          drafts.set(item.id, msg.text); store.set(item.id, msg.text);
          const box = cards.get(item.id)?.reply;
          if (box) box.value = msg.text;
          throw e;
        }
      }, '답변을 보냈습니다.');
    };
    acts.unshift(send);
  }
  if (admin) {
    acts.push(editBtn(-1, '질문 고치기'));
    const del = el('button', { type: 'button' }, '휴지통으로');
    del.onclick = () => { if (confirm('이 질문과 답변을 휴지통으로 옮길까요? 휴지통에서 되돌릴 수 있습니다.')) save(del, () => api.trash(item), '휴지통으로 옮겼습니다.'); };
    acts.push(del);
  }
  if (mineChurch && item.visibility === 'public') {
    const hide = el('button', { type: 'button' }, '공개 목록에서 내리기');
    hide.onclick = () => { if (confirm('이 질문을 비공개로 바꿀까요? 이름도 지워집니다.')) save(hide, () => api.hide(item), '비공개로 바꿨습니다.'); };
    acts.push(hide);
  }

  const details = el('details', {},
    el('summary', {},
      el('span', { class: 'small' }, el('b', { class: 'badge ' + state }, STATE[state]), ` ${asker(item)} · ${churchName(item.church)}`),
      el('span', { class: 'preview' }, item.text),
      el('span', { class: 'small' }, `질문 ${when(item.createdAt)}` + (item.answeredAt ? ` · 답변 ${when(item.answeredAt)}` : ' · 답변 전')),
      el('span', { class: 'more' }, mineChurch && state !== 'answered' ? '눌러서 답하기 ›' : '눌러서 보기 ›')),
    el('div', { class: 'inner' },
      item.passage ? el('p', { class: 'small' }, item.passage) : null,
      el('p', { class: 'body' }, item.text),
      ...bubbles,
      reply,
      note,
      mineChurch ? null : el('p', { class: 'small' }, '다른 교회 질문은 보기만 할 수 있습니다.'),
      el('div', { class: 'acts' }, ...acts)));
  details.open = opened.has(item.id);
  details.ontoggle = () => { if (details.open) opened.add(item.id); else opened.delete(item.id); };
  const node = el('article', { class: state }, ...(star ? [star] : []), details);
  cards.set(item.id, { key, node, reply });
  return node;
}

function empty(title, text, retry) {
  const again = retry ? el('button', { type: 'button', class: 'primary' }, '다시 불러오기') : null;
  if (again) again.onclick = () => location.reload();
  return el('div', { class: 'empty' }, el('b', {}, title), el('span', { class: 'small' }, text), again ? el('div', { class: 'row', style: 'justify-content:center' }, again) : null);
}

function paintInbox(s, api) {
  const me = s.pastor, ids = s.questions.map(q => q.church);
  const churches = [...new Set([...CHURCHES.map(c => c.id), ...ids])].filter(id => id !== me.church);
  const first = me.admin ? [['mine', '모든 교회']] : [['mine', `우리 교회 (${churchName(me.church)})`], ['all', '모든 교회']];
  $('church').replaceChildren(...[...first, ...churches.map(id => [id, churchName(id)])]
    .map(([value, label]) => el('option', { value }, label)));
  if (![...$('church').options].some(o => o.value === filter.church)) filter.church = 'mine';
  $('church').value = filter.church;
  if (me.admin ? filter.tab === 'star' : filter.tab === 'trash') filter.tab = 'waiting';
  const view = tab => (tab === 'trash' ? (s.trash || []) : pick(s.questions, { ...filter, tab, mine: me.church, stars: s.stars }));
  for (const b of $('tabs').querySelectorAll('button')) {
    b.hidden = me.admin ? b.dataset.tab === 'star' : b.dataset.tab === 'trash';
    b.setAttribute('aria-pressed', String(b.dataset.tab === filter.tab));
    b.querySelector('span').textContent = view(b.dataset.tab).length || '';
  }
  $('church').parentElement.hidden = filter.tab === 'trash';
  if (filter.tab === 'trash') {
    const rows = [...(s.trash || [])].sort((a, b) => (b.trashedAt || 0) - (a.trashedAt || 0)).map(item => {
      const back = el('button', { type: 'button', class: 'primary' }, '되돌리기');
      back.onclick = () => save(back, () => api.restore(item), '되돌렸습니다.');
      return el('article', {}, el('div', { class: 'inner' },
        el('p', { class: 'small' }, `${churchName(item.church)} · 질문 ${when(item.createdAt)} · 지운 때 ${when(item.trashedAt || 0)}`),
        el('p', { class: 'body' }, item.text), el('div', { class: 'acts' }, back)));
    });
    $('copyAll').hidden = true;
    if (s.error === 'trash') return $('questions').replaceChildren(empty('휴지통을 불러오지 못했습니다', '권한 규칙 게시와 인터넷 연결을 확인해 주세요.', true));
    return $('questions').replaceChildren(...(rows.length ? rows : [empty('휴지통이 비었습니다', '지운 질문이 여기에 보관됩니다.')]));
  }
  const items = view(filter.tab);
  $('copyAll').hidden = !(filter.tab === 'star' && items.length);
  $('copyAll').onclick = () => copy(items.map(copyText).join('\n\n———\n\n'));
  const nodes = items.map(item => card(item, api, me, s.stars.includes(item.id)));
  // 같은 카드는 그대로 두어 입력 중인 칸이 끊기지 않게 합니다
  const list = $('questions');
  if (!nodes.length) list.replaceChildren(...(s.error === 'questions' ? [empty('질문을 불러오지 못했습니다', '인터넷 연결을 확인하고 다시 불러와 주세요.', true)]
    : !s.loaded ? [el('p', { class: 'small', role: 'status' }, '질문을 불러오는 중…'), el('div', { class: 'skeleton' }), el('div', { class: 'skeleton' })]
    : [empty(...EMPTY[filter.tab])]));
  else if (nodes.length !== list.children.length || nodes.some((n, i) => list.children[i] !== n)) {
    const focused = document.activeElement;
    list.replaceChildren(...nodes);
    if (list.contains(focused)) focused.focus();
  }
}

function paintMembers(s, api) {
  $('pastorList').replaceChildren(...(s.pastors.length ? s.pastors.map(p => {
    const edit = el('button', { type: 'button' }, '고치기');
    edit.onclick = () => { $('name').value = p.name || ''; $('email').value = p.email; $('memberChurch').value = p.church || ''; $('name').focus(); };
    const remove = el('button', { type: 'button' }, '삭제');
    remove.onclick = async () => {
      if (!confirm(`${p.email} 등록을 삭제할까요?`)) return;
      if (!navigator.onLine) return status($('adminStatus'), '인터넷 연결을 확인해 주세요.');
      const mine = session, say = text => { if (mine === session) status($('adminStatus'), text); };
      try { await api.removePastor(p.email); say(`${p.email} 삭제했습니다.`); }
      catch { say('삭제하지 못했습니다.'); }
    };
    return el('li', {}, el('span', {}, `${p.name} · ${churchName(p.church)}`, el('br'), el('span', { class: 'small' }, p.email)), el('span', { class: 'row' }, edit, remove));
  }) : [el('li', { class: 'small' }, '등록된 목사님이 없습니다.')]));
}

function render(s, api) {
  last = s;
  const uid = s.user?.uid || '';
  if (s.pastor === false) { drafts.clear(); store.clear(); cards.clear(); opened.clear(); } // 등록이 삭제되면 쓰던 답도 지웁니다
  if (uid !== who) {
    if (who) store.clear(); // 세션 만료·계정 전환으로 바뀌어도 이전 계정의 임시 저장 글을 남기지 않음
    who = uid; session++; drafts.clear(); cards.clear(); opened.clear();
    Object.assign(filter, { tab: 'waiting', church: 'mine' });
    $('addForm').reset(); status($('adminStatus'), ''); status($('inboxStatus'), '');
  }
  $('login').hidden = s.view !== 'out';
  $('logout').hidden = !s.user;
  $('account').textContent = s.user?.email || '';
  $('message').textContent = { out: '등록된 목사님만 들어올 수 있습니다. 아래 버튼으로 구글 계정에 로그인해 주세요.', checking: '확인 중… 오래 걸리면 인터넷 연결을 확인해 주세요.', denied: '이 이메일은 아직 등록되지 않았습니다. 관리자에게 이 이메일의 등록을 요청해 주세요.' }[s.view] || '';
  if (s.error === 'check') $('message').textContent = '등록 여부를 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.';
  if (s.error === 'stars') status($('inboxStatus'), '즐겨찾기를 불러오지 못했습니다.');

  $('admin').hidden = !(s.view === 'in' && s.admin);
  if (s.error === 'admin') status($('adminStatus'), '목록을 불러오지 못했습니다. 권한 규칙 게시를 확인해 주세요.');
  paintMembers(s, api);

  $('inbox').hidden = !(s.view === 'in' && s.pastor);
  if (s.pastor) paintInbox(s, api);
  else $('questions').replaceChildren();
}

async function start() {
  const [{ initializeApp }, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(SDK + m)));
  const app = initializeApp(FIREBASE_CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  const pastors = f.collection(db, 'pastors'), questions = f.collection(db, 'pastorQuestions');
  const doc = id => f.doc(questions, id);
  const trash = f.collection(db, 'pastorTrash');
  const audit = (batch, action, target, church) => batch.set(f.doc(f.collection(db, 'platformAudit')), { at: Date.now(), by: 'owner', action, target, church: church || '' });
  const stars = () => f.collection(pastors, memberEmail(auth.currentUser.email), 'stars');
  const api = {
    // 서버에서 확인한 값만 믿습니다
    watchPastor: (email, next, fail) => f.onSnapshot(f.doc(pastors, email), { includeMetadataChanges: true }, d => next(d.metadata.fromCache ? null : d.data() || false), fail),
    // 우리 교회 질문 전부. 다른 교회 공개 글은 규칙이 막습니다 (승인 교인·그 교회 목사만)
    watchQuestions: (church, next, fail) => f.onSnapshot(f.query(questions, f.where('church', '==', church)), q => next(q.docs.map(d => ({ ...d.data(), id: d.id }))), fail),
    watchStars: (email, next, fail) => f.onSnapshot(f.collection(pastors, email, 'stars'), q => next(q.docs.map(d => d.id)), fail),
    watchPastors: (next, fail) => f.onSnapshot(pastors, q => next(q.docs.map(d => ({ ...d.data(), email: d.id })).sort((x, y) => x.email.localeCompare(y.email))), fail),
    watchAllQuestions: (next, fail) => f.onSnapshot(questions, q => next(q.docs.map(d => ({ ...d.data(), id: d.id }))), fail),
    watchTrash: (next, fail) => f.onSnapshot(trash, q => next(q.docs.map(d => ({ ...d.data(), id: d.id }))), fail),
    addPastor: (email, name, church) => { const b = f.writeBatch(db); b.set(f.doc(pastors, email), { name, church, at: Date.now() }); audit(b, 'pastor-add', email, church); return b.commit(); },
    removePastor: email => { const b = f.writeBatch(db); b.delete(f.doc(pastors, email)); audit(b, 'pastor-remove', email, ''); return b.commit(); },
    star: (id, on) => (on ? f.setDoc(f.doc(stars(), id), { at: Date.now() }) : f.deleteDoc(f.doc(stars(), id))),
    // 관리자가 한 일은 platformAudit 에 남깁니다 (무엇을·어느 질문에·언제만. 질문·답변 내용은 적지 않음)
    reply: (item, message) => {
      const fields = { thread: f.arrayUnion(message), answer: message.text, answeredAt: message.at, answeredBy: message.by }; // 덧붙이기라 그 사이 온 추가 질문을 지우지 않음
      if (!last?.admin) return f.updateDoc(doc(item.id), fields);
      const b = f.writeBatch(db); b.update(doc(item.id), fields); audit(b, 'reply', item.id, item.church); return b.commit();
    },
    hide: item => {
      const fields = { visibility: 'private', name: '', showName: false };
      if (!last?.admin) return f.updateDoc(doc(item.id), fields);
      const b = f.writeBatch(db); b.update(doc(item.id), fields); audit(b, 'unpublish', item.id, item.church); return b.commit();
    },
    // 고치기·휴지통은 서버의 최신 글을 다시 읽어 처리합니다 (그 사이 온 추가 질문을 덮어쓰거나 빠뜨리지 않게)
    edit: (item, index, text) => f.runTransaction(db, async tx => {
      const ref = doc(item.id), snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('gone');
      const fields = editFields({ ...snap.data(), id: item.id }, index, text);
      if (!fields) throw new Error('invalid');
      tx.update(ref, fields); audit(tx, index < 0 ? 'edit-question' : 'edit-message', item.id, item.church);
    }),
    trash: item => f.runTransaction(db, async tx => {
      const ref = doc(item.id), snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('gone');
      tx.set(f.doc(trash, item.id), { ...snap.data(), trashedAt: Date.now() }); tx.delete(ref); audit(tx, 'trash', item.id, item.church);
    }),
    restore: item => {
      const { id, trashedAt, ...data } = item, b = f.writeBatch(db);
      b.set(doc(id), data); b.delete(f.doc(trash, id)); audit(b, 'restore', id, item.church); return b.commit();
    },
  };
  const gate = createGate(api, s => render(s, api));
  $('login').onclick = () => (guardInApp() ? Promise.resolve() : signIn(a, auth)).catch(() => status($('message'), '로그인하지 못했습니다.'));
  $('logout').onclick = () => { store.clear(); drafts.clear(); a.signOut(auth); };
  for (const b of $('tabs').querySelectorAll('button')) b.onclick = () => { filter.tab = b.dataset.tab; status($('inboxStatus'), ''); render(last, api); };
  $('church').onchange = () => { filter.church = $('church').value; render(last, api); };
  $('memberChurch').replaceChildren(...CHURCHES.map(c => el('option', { value: c.id }, c.name.ko)));
  $('addForm').onsubmit = async e => {
    e.preventDefault();
    const email = memberEmail($('email').value), name = $('name').value.trim().slice(0, 50), church = $('memberChurch').value;
    if (!email || !name || !church) return status($('adminStatus'), '이름, 구글 이메일, 소속 교회를 확인해 주세요.');
    if (!navigator.onLine) return status($('adminStatus'), '인터넷 연결을 확인해 주세요.');
    const mine = session, say = text => { if (mine === session) status($('adminStatus'), text); };
    try {
      await api.addPastor(email, name, church);
      if (mine === session) $('addForm').reset();
      say(`${name}님을 등록했습니다.`);
    } catch { say('등록하지 못했습니다.'); }
  };
  guardInApp({ auto: true }); // 카톡 등에서 열면 바로 외부 브라우저로 넘기고, 안 되면 큰 글씨 안내
  finishRedirect(a, auth);
  a.onAuthStateChanged(auth, gate.setUser);
}

start().catch(() => status($('message'), '불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.'));
