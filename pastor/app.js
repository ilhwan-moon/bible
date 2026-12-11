import { FIREBASE_CONFIG } from '../js/config.js';
import { $, el } from '../js/dom.js';
import { memberEmail } from '../js/tov-share.js';
import { CHURCH, createGate } from './core.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const ANSWER_MAX = 4000; // firestore.rules 와 같은 값
const drafts = new Map(); // 쓰는 중인 답. 목록이 새로 와도 남기고, 계정이 바뀌면 지웁니다
const cards = new Map();
let who = '', session = 0; // session: 계정이 바뀌면 늘어나, 이전 계정의 늦은 결과를 버립니다

const status = (node, text) => { node.textContent = text; };

function card(item, api, name) {
  const key = JSON.stringify(item), old = cards.get(item.id);
  if (old?.key === key) return old.node;
  const note = el('p', { class: 'small', role: 'status' });
  const reply = el('textarea', { rows: '4', maxlength: String(ANSWER_MAX), 'aria-label': '답변', placeholder: '답변' });
  reply.value = drafts.get(item.id) ?? item.answer ?? '';
  reply.oninput = () => drafts.set(item.id, reply.value);
  const run = (button, job) => async () => {
    if (!navigator.onLine) return status(note, '인터넷 연결을 확인해 주세요.');
    button.disabled = true; status(note, '저장 중…');
    try { await job(); } catch { status(note, '저장하지 못했습니다. 다시 시도해 주세요.'); }
    button.disabled = false;
  };
  const save = el('button', { type: 'button', class: 'primary' }, '답변 저장');
  save.onclick = run(save, async () => {
    const answer = reply.value.trim();
    if (!answer) return status(note, '답변을 적어 주세요.');
    await api.answer(item.id, { answer, answeredAt: Date.now(), answeredBy: name.slice(0, 100) });
    drafts.delete(item.id);
    status(note, '저장했습니다.');
  });
  const open = item.visibility === 'public';
  let hide = null;
  if (open) {
    hide = el('button', { type: 'button' }, '공개 목록에서 내리기');
    hide.onclick = run(hide, async () => {
      if (confirm('이 질문을 비공개로 바꿀까요?')) await api.answer(item.id, { visibility: 'private' });
      status(note, '');
    });
  }
  const node = el('article', {},
    el('p', { class: 'small' }, [open ? item.name || '이름 없음' : '익명', open ? '공개' : '비공개', item.answer ? '답함' : '답 기다림', new Date(item.createdAt).toLocaleDateString('ko')].join(' · ')),
    item.passage ? el('p', { class: 'small' }, item.passage) : null,
    el('p', { class: 'body' }, item.text),
    reply, el('div', { class: 'row' }, save, hide), note);
  cards.set(item.id, { key, node });
  return node;
}

function render(s, api) {
  const uid = s.user?.uid || '';
  if (s.pastor === false) { drafts.clear(); cards.clear(); } // 등록이 삭제되면 쓰던 답도 지웁니다
  if (uid !== who) { who = uid; session++; drafts.clear(); cards.clear(); $('addForm').reset(); status($('adminStatus'), ''); }
  $('login').hidden = s.view !== 'out';
  $('logout').hidden = !s.user;
  $('account').textContent = s.user?.email || '';
  $('message').textContent = { out: '등록된 목사님만 들어올 수 있습니다.', checking: '확인 중… 오래 걸리면 인터넷 연결을 확인해 주세요.', denied: '등록되지 않은 계정입니다. 관리자에게 이 이메일 등록을 요청해 주세요.' }[s.view] || '';
  if (s.error === 'check') $('message').textContent = '등록 여부를 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.';

  $('admin').hidden = !(s.view === 'in' && s.admin);
  if (s.error === 'admin') status($('adminStatus'), '목록을 불러오지 못했습니다. 권한 규칙 게시를 확인해 주세요.');
  $('pastorList').replaceChildren(...(s.pastors.length ? s.pastors.map(email => {
    const remove = el('button', { type: 'button' }, '삭제');
    remove.onclick = async () => {
      if (!confirm(`${email} 등록을 삭제할까요?`)) return;
      if (!navigator.onLine) return status($('adminStatus'), '인터넷 연결을 확인해 주세요.');
      const mine = session, say = text => { if (mine === session) status($('adminStatus'), text); };
      try { await api.removePastor(email); say(`${email} 삭제했습니다.`); }
      catch { say('삭제하지 못했습니다.'); }
    };
    return el('li', {}, el('span', {}, email), remove);
  }) : [el('li', { class: 'small' }, '등록된 이메일이 없습니다.')]));

  $('inbox').hidden = !(s.view === 'in' && s.pastor);
  const nodes = s.questions.map(item => card(item, api, s.user.displayName || ''));
  // 같은 카드는 그대로 두어 입력 중인 칸이 끊기지 않게 합니다
  const list = $('questions');
  if (!nodes.length) list.replaceChildren(el('p', { class: 'small' }, s.error === 'questions' ? '질문을 불러오지 못했습니다.' : '받은 질문이 없습니다.'));
  else if (nodes.length !== list.children.length || nodes.some((n, i) => list.children[i] !== n)) {
    const focused = document.activeElement;
    list.replaceChildren(...nodes);
    if (list.contains(focused)) focused.focus();
  }
}

async function start() {
  const [{ initializeApp }, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(SDK + m)));
  const app = initializeApp(FIREBASE_CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  const pastors = f.collection(db, 'churches', CHURCH, 'pastors');
  const api = {
    // 서버에서 확인한 값만 믿습니다
    watchPastor: (email, next, fail) => f.onSnapshot(f.doc(pastors, email), { includeMetadataChanges: true }, d => next(d.metadata.fromCache ? null : d.exists()), fail),
    watchQuestions: (next, fail) => f.onSnapshot(f.query(f.collection(db, 'pastorQuestions'), f.where('church', '==', CHURCH)), q => next(q.docs.map(d => ({ ...d.data(), id: d.id }))), fail),
    watchPastors: (next, fail) => f.onSnapshot(pastors, q => next(q.docs.map(d => d.id).sort()), fail),
    addPastor: email => f.setDoc(f.doc(pastors, email), { at: Date.now() }),
    removePastor: email => f.deleteDoc(f.doc(pastors, email)),
    answer: (id, patch) => f.updateDoc(f.doc(db, 'pastorQuestions', id), patch),
  };
  const gate = createGate(api, s => render(s, api));
  $('login').onclick = () => a.signInWithPopup(auth, new a.GoogleAuthProvider()).catch(() => status($('message'), '로그인하지 못했습니다.'));
  $('logout').onclick = () => a.signOut(auth);
  $('addForm').onsubmit = async e => {
    e.preventDefault();
    const email = memberEmail($('email').value);
    if (!email) return status($('adminStatus'), '이메일 형식을 확인해 주세요.');
    if (!navigator.onLine) return status($('adminStatus'), '인터넷 연결을 확인해 주세요.');
    const mine = session, say = text => { if (mine === session) status($('adminStatus'), text); };
    try {
      await api.addPastor(email);
      if (mine === session) $('addForm').reset();
      say(`${email} 등록했습니다.`);
    } catch { say('등록하지 못했습니다.'); }
  };
  a.onAuthStateChanged(auth, gate.setUser);
}

start().catch(() => status($('message'), '불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.'));
