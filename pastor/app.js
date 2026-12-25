import { FIREBASE_CONFIG } from '../js/config.js';
import { $, el } from '../js/dom.js';
import { icon } from '../js/icons.js';
import { PQ_ANSWER_MAX, PQ_MAX, PQ_THREAD_MAX, askChurchName, askShareText, askState, makeMessage } from '../js/pastor.js';
import { findRefs } from '../js/ref.js';
import { finishRedirect, guardInApp, signIn } from '../js/login.js';
import { ago, churchRows, createGate, editFields, longestWaiting, pick, searchQuestions, span, waitingSince } from './core.js';
import { createApi } from './api.js';
import { closeSheets, confirmSheet, editSheet, sheet } from './sheet.js';
import { ADMIN_PAGES, paintAdmin } from './admin.js';
import { answerView, plainText } from '../js/answer-text.js';
import { topicName, topicOf } from '../js/ask-topics.js';
import { shareBlock } from '../js/shared.js';
import { createEditor } from './editor.js';
import { SCOPE_NAME } from './insight.js';
import { paintShared, resetShared, shareActions, topicSelect } from './share.js';
import { paintStats, resetStats } from './stats.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const STATE = { waiting: '새 질문', again: '추가 질문', answered: '답변함' };
const EMPTY = {
  waiting: ['답할 질문이 없습니다', '모든 질문에 답하셨습니다. 감사합니다. 새 질문이 오면 여기에 나타납니다.'],
  answered: ['답변한 질문이 아직 없습니다', '답을 보내면 이곳에 모입니다.'],
  star: ['즐겨찾기한 질문이 없습니다', '질문의 별을 누르면 여기에 모아 둡니다. 설교 자료로 복사할 수 있습니다.'],
  all: ['받은 질문이 없습니다', '새 질문이 오면 여기에 나타납니다.'],
  trash: ['휴지통이 비었습니다', '지운 질문이 여기에 보관됩니다.'],
};
// 아래(넓은 화면은 왼쪽) 메뉴. 「관리」는 최상위 관리자만
const PAGES = [{ id: 'questions', name: '질문', icon: 'ask' }, { id: 'shared', name: '나눔', icon: 'share' }, { id: 'stats', name: '분석', icon: 'chart' }];
const SIZES = [['m', '보통'], ['l', '크게'], ['xl', '아주 크게']];
const drafts = new Map(); // 쓰는 중인 답. 목록이 새로 와도 남기고, 계정이 바뀌면 지웁니다
// 임시 저장: 이 기기 안에만 두었다가(로그인한 계정별), 보내거나 로그아웃하면 지웁니다. 서버로 보내지 않습니다
const DRAFT = 'pastorDraft:';
const store = {
  key: id => `${DRAFT}${who}:${id}`,
  get(id) { try { return localStorage.getItem(this.key(id)) || ''; } catch { return ''; } },
  set(id, text) { try { if (text) localStorage.setItem(this.key(id), text); else localStorage.removeItem(this.key(id)); } catch { /* 저장 공간이 막힌 브라우저: 화면 안 임시 저장만 */ } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith(DRAFT)).forEach(k => localStorage.removeItem(k)); } catch { /* 위와 같음 */ } },
};
const sending = new Set(); // 보내는 중인 질문: 저장이 확인될 때까지 이 기기의 글은 남기고, 칸에만 보이지 않게 합니다
const draftOf = id => (sending.has(id) ? '' : drafts.get(id) ?? store.get(id));
const filter = { tab: 'waiting', church: 'mine', words: '', topic: '' };
let who = '', session = 0; // session: 계정이 바뀌면 늘어나, 이전 계정의 늦은 결과를 버립니다
let last = null, api = null;
let shown = { key: '', id: '', star: null, editor: null }; // 지금 펼친 질문. 내용이 같으면 다시 그리지 않아 입력이 끊기지 않습니다
let sent = ''; // 방금 답을 보낸 질문
let listScroll = 0, toastTimer = 0;

/** 결과 알림: 화면 아래에 떠서 어디에 있든 보입니다 */
const say = text => {
  $('inboxStatus').textContent = text;
  clearTimeout(toastTimer);
  if (text) toastTimer = setTimeout(() => { $('inboxStatus').textContent = ''; }, 6000);
};
const when = ms => new Date(ms).toLocaleString('ko', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const churchName = id => {
  if (last?.admin) return churchRows(last).find(c => c.id === id)?.name || id;
  return (last?.pastor?.church === id && last.pastor.churchName) || askChurchName({ church: id }, 'ko');
};
const asker = item => (item.visibility === 'public' ? item.name || '이름 없음' : '익명');
const copyText = item => askShareText(item, { question: '질문', answer: '답변' });
async function copy(text, done = '복사했습니다.') {
  try { await navigator.clipboard.writeText(text); say(done); } catch { say('복사하지 못했습니다.'); }
}

// 인터넷 확인 → 저장 → 결과 알림. 성공하면 true
async function save(button, job, done) {
  if (!navigator.onLine) { say('인터넷 연결을 확인해 주세요.'); return false; }
  const mine = session;
  if (button) button.disabled = true;
  say('저장 중…');
  let ok = false;
  try { await job(); ok = true; if (mine === session) say(done); }
  catch { if (mine === session) say('저장하지 못했습니다. 다시 시도해 주세요.'); }
  if (button) button.disabled = false;
  return ok && mine === session;
}

// ── 주소: 휴대폰의 뒤로 가기가 목록으로 돌아가게 합니다 ──
const route = () => {
  const [, kind, value] = location.hash.match(/^#(q|admin)=([\w-]+)$/) || [];
  return { question: kind === 'q' ? value : '', page: kind === 'admin' && [...PAGES, ...ADMIN_PAGES].some(p => p.id === value) ? value : 'questions' };
};
const LIST = '#admin=questions';
const toList = () => { if (history.state?.fromList) history.back(); else location.replace(LIST); };
function openQuestion(id) {
  if (!route().question) { listScroll = window.scrollY; history.pushState({ fromList: true }, '', `#q=${id}`); }
  else history.replaceState(history.state, '', `#q=${id}`); // 넓은 화면에서 옆 질문으로 옮김
  sent = '';
  moved();
}
function moved() {
  render(last);
  const { question, page } = route();
  const wide = matchMedia('(min-width: 900px)').matches;
  if (question && wide) $('detail').scrollTop = 0; // 넓은 화면은 목록이 옆에 있으므로 목록 자리를 지킵니다
  else window.scrollTo(0, question || page !== 'questions' ? 0 : listScroll);
  if (question) $('detail').focus({ preventScroll: true });
}

// ── 질문 목록 ──
const badge = state => el('b', { class: `badge ${state}` }, STATE[state]);
function row(item, current) {
  const state = askState(item), wait = state === 'answered' ? `답변 ${ago(item.answeredAt || item.createdAt)}` : ago(waitingSince(item));
  const starred = last.stars.includes(item.id), draft = state !== 'answered' && draftOf(item.id);
  const link = el('a', { class: 'q', href: `#q=${item.id}`, 'data-id': item.id, 'aria-current': current ? 'true' : null },
    el('span', { class: 'q-top' }, badge(state), el('span', { class: 'small' }, wait), sharedOf(item.id) ? el('span', { class: 'small' }, '나눔') : null, starred ? el('span', { class: 'q-star', role: 'img', 'aria-label': '즐겨찾기' }, icon('star', 20)) : null),
    el('span', { class: 'q-text' }, state === 'again' ? plainText(item.thread.at(-1).text) : item.text),
    item.passage ? el('span', { class: 'passage' }, icon('book', 20), item.passage) : null,
    el('span', { class: 'q-end' },
      el('span', { class: 'small' }, [asker(item), last.admin ? churchName(item.church) : ''].filter(Boolean).join(' · ')),
      el('span', { class: 'go' }, state === 'answered' ? '보기' : draft ? '이어서 쓰기' : '답하기', icon('right', 20, 2))));
  link.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openQuestion(item.id); };
  return el('article', { class: state }, link);
}

function trashRow(item) {
  const back = el('button', { type: 'button', class: 'soft' }, icon('undo', 20), '되돌리기');
  back.onclick = () => save(back, () => api.restore(item), '되돌렸습니다.');
  return el('article', { class: 'plain' },
    el('p', { class: 'small' }, `${churchName(item.church)} · 지운 때 ${when(item.trashedAt || 0)}`),
    el('p', { class: 'body' }, item.text), back);
}

function empty(title, text, retry) {
  const again = retry ? el('button', { type: 'button', class: 'primary', onclick: () => location.reload() }, '다시 불러오기') : null;
  return el('div', { class: 'empty' }, el('b', {}, title), el('p', {}, text), again);
}

function paintHero(waiting) {
  if (filter.tab !== 'waiting' || !last.loaded || !waiting.length) return $('hero').replaceChildren();
  const oldest = longestWaiting(waiting), days = span(Date.now() - waitingSince(oldest));
  const go = el('button', { type: 'button', onclick: () => openQuestion(oldest.id) }, days === '방금' ? '방금 온 질문에 답하기' : `${days} 기다린 질문부터 답하기`, icon('right', 20, 2));
  $('hero').replaceChildren(el('div', { class: 'hero' },
    el('p', { class: 'hero-num' }, `답을 기다리는 질문 ${waiting.length}개`), go));
}

function paintList(current) {
  const s = last, me = s.pastor;
  const ids = [...new Set(s.questions.map(q => q.church))].filter(id => id !== me.church);
  const churches = me.admin ? churchRows(s).map(c => c.id) : ids;
  const first = me.admin ? [['mine', '모든 교회']] : [['mine', `우리 교회 (${churchName(me.church)})`], ['all', '모든 교회']];
  $('church').replaceChildren(...[...first, ...churches.map(id => [id, churchName(id)])].map(([value, label]) => el('option', { value }, label)));
  if (![...$('church').options].some(o => o.value === filter.church)) filter.church = 'mine';
  $('church').value = filter.church;
  if (me.admin ? filter.tab === 'star' : filter.tab === 'trash') filter.tab = 'waiting';

  const view = tab => (tab === 'trash' ? [...s.trash].sort((a, b) => (b.trashedAt || 0) - (a.trashedAt || 0)) : pick(s.questions, { ...filter, tab, mine: me.church, stars: s.stars }));
  for (const b of $('tabs').querySelectorAll('button')) {
    b.hidden = me.admin ? b.dataset.tab === 'star' : b.dataset.tab === 'trash';
    b.setAttribute('aria-pressed', String(b.dataset.tab === filter.tab));
    b.querySelector('b').textContent = s.loaded ? view(b.dataset.tab).length : '–';
  }
  const trash = filter.tab === 'trash', all = view(filter.tab), items = trash ? all : searchQuestions(all, filter.words);
  $('churchPick').hidden = trash || !churches.length; // 목사님은 자기 교회 질문만 받으므로 고를 것이 없으면 숨깁니다
  $('searchPick').hidden = trash || (filter.tab === 'waiting' && !filter.words) || (!all.length && !filter.words);
  $('topicClear').hidden = !filter.topic || trash;
  $('topicClear').replaceChildren(`주제: ${topicName(filter.topic)}`, icon('close', 20, 2));
  $('topicClear').setAttribute('aria-label', `주제 ${topicName(filter.topic)} 풀기`);
  $('topicClear').onclick = () => { filter.topic = ''; render(last); };
  $('copyAll').hidden = !(filter.tab === 'star' && items.length);
  $('copyAll').onclick = () => copy(items.map(copyText).join('\n\n———\n\n'));
  paintHero(all);

  const failed = trash ? s.failed.trash : s.failed.questions, focused = document.activeElement?.closest?.('#questions [data-id]')?.dataset.id;
  $('questions').replaceChildren(...(failed ? [empty('불러오지 못했습니다', '인터넷 연결을 확인하고 다시 불러와 주세요.', true)]
    : !s.loaded && !trash ? [el('p', { class: 'small', role: 'status' }, '질문을 불러오는 중…'), el('div', { class: 'skeleton' }), el('div', { class: 'skeleton' })]
    : items.length ? items.map(item => (trash ? trashRow(item) : row(item, item.id === current)))
    : filter.words || filter.topic ? [empty('찾는 글이 없습니다', filter.topic ? '위의 주제를 풀거나 「전체」에서 찾아보세요.' : '다른 낱말로 찾아보세요.')] : [empty(...EMPTY[filter.tab])]));
  if (focused) $('questions').querySelector(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
}

// ── 질문 하나: 읽고 답하기 ──
function passageLine(text) {
  const ref = findRefs(text)[0]?.ref;
  if (!ref) return el('p', { class: 'passage' }, icon('book', 22), text);
  const q = new URLSearchParams({ book: ref.book, chapter: ref.chapter, ...(ref.verse ? { verse: ref.verse } : {}) });
  return el('a', { class: 'passage link', href: `../?${q}`, target: '_blank', rel: 'noopener' }, icon('book', 22), text, el('span', {}, '말씀 펼치기'));
}

function starButton(item) {
  const b = el('button', { type: 'button', class: 'star' });
  b.set = on => { b.setAttribute('aria-pressed', String(on)); b.replaceChildren(icon('star', 24), on ? '즐겨찾기됨' : '즐겨찾기'); };
  b.onclick = () => { const on = last.stars.includes(item.id); save(b, () => api.star(item.id, !on), on ? '즐겨찾기에서 뺐습니다.' : '즐겨찾기에 담았습니다.'); };
  return b;
}

/** 답변 고치기: 쓰는 칸과 같은 서식 단추 */
const answerSheet = now => sheet('답변 고치기', close => {
  const editor = createEditor({ id: 'editReply', label: '답변 고치기', max: PQ_ANSWER_MAX, value: now });
  const form = el('form', { class: 'stack' }, editor.node, el('div', { class: 'pair' }, el('button', { type: 'button', class: 'soft', onclick: () => close(null) }, '취소'), el('button', { type: 'submit', class: 'primary' }, '저장')));
  form.onsubmit = e => { e.preventDefault(); close(editor.value); };
  return [form];
});
async function editText(item, index, button) {
  const now = index < 0 ? item.text : item.thread[index].text;
  const text = index >= 0 && item.thread[index].from === 'pastor' ? await answerSheet(now) : await editSheet(index < 0 ? '질문 고치기' : '글 고치기', now, index < 0 ? PQ_MAX : PQ_ANSWER_MAX);
  if (text === null || text === now) return;
  if (!editFields(item, index, text)) return say('내용이 비었거나 너무 깁니다.');
  save(button, () => api.edit(item, index, text), '고쳤습니다.');
}

const thread = item => item.thread || [];
function composer(item, me) {
  const again = askState(item) === 'answered';
  // 쓰는 중에 화면을 다시 그려도 같은 칸을 그대로 씁니다 (한글을 조합하던 중에도 글과 커서가 끊기지 않게)
  const reply = shown.id === item.id && shown.editor || createEditor({ id: 'reply', label: again ? '덧붙일 말씀' : '답변 쓰기', max: PQ_ANSWER_MAX, placeholder: '여기를 눌러 적어 주세요. 자판의 마이크를 누르면 말로도 쓸 수 있습니다.' });
  const note = el('p', { class: 'small', role: 'status' }), send = el('button', { type: 'submit', class: 'primary big' }, again ? '덧붙여 보내기' : '답변 보내기');
  const tell = saved => { note.textContent = reply.over ? `답변이 너무 깁니다. ${reply.value.length - PQ_ANSWER_MAX}자를 줄여 주세요.` : reply.value ? saved : '쓰는 글은 이 기기에 저장됩니다.'; };
  if (!sending.has(item.id) && thread(item).some(m => m.from === 'pastor' && m.text === draftOf(item.id).trim())) { drafts.delete(item.id); store.set(item.id, ''); } // 보냈지만 확인 전에 화면이 닫혔던 글
  if (reply.source !== draftOf(item.id)) reply.value = reply.source = draftOf(item.id); // source: 마지막으로 맞춘 저장 글. 같으면 칸과 커서를 건드리지 않습니다
  tell('쓰시던 글을 불러왔습니다.');
  reply.onchange = () => { drafts.set(item.id, reply.source = reply.value); store.set(item.id, reply.value); tell('이 기기에 저장됨'); };
  const form = el('form', { class: 'composer' },
    el('h3', {}, again ? '덧붙일 말씀' : '답변 쓰기'),
    el('p', { class: 'small' }, item.visibility === 'public' ? '공개 질문입니다. 승인된 교인 모두가 답변을 봅니다.' : '질문한 분만 답변을 봅니다.'),
    reply.node, el('div', { class: 'send-bar' }, note, send));
  form.onsubmit = async e => {
    e.preventDefault();
    if (!reply.value.trim()) return say('답변을 적어 주세요.');
    if (reply.over) return say(`답변이 너무 깁니다. ${PQ_ANSWER_MAX}자까지 보낼 수 있습니다.`);
    const mine = session;
    const ok = await confirmSheet('이 답변을 보낼까요?', me.admin ? '보내면 질문한 분에게 바로 보입니다.' : '보낸 뒤에는 고칠 수 없습니다. 바로잡을 말씀은 한 번 더 보내시면 됩니다.', '보내기');
    const msg = makeMessage('pastor', reply.value, me.name);
    if (!ok || !msg || mine !== session) return;
    const done = await save(send, async () => {
      sending.add(item.id); // 목록이 먼저 새로 와도 보낸 글이 칸에 남지 않게
      try {
        await api.reply(item, msg);
        if (mine === session) { drafts.delete(item.id); store.set(item.id, ''); } // 서버가 받은 뒤에만 지웁니다
        sending.delete(item.id);
      } catch (err) {
        sending.delete(item.id);
        if (mine !== session) throw err; // 계정이 바뀐 뒤의 실패: 이전 계정이 쓴 글을 되살리지 않음
        drafts.set(item.id, msg.text); store.set(item.id, msg.text);
        if (shown.id === item.id && shown.editor) shown.editor.value = shown.editor.source = msg.text;
        throw err;
      }
    }, '답변을 보냈습니다.');
    if (done && route().question === item.id) { sent = item.id; say(''); render(last); } // 결과는 그 자리의 안내 칸이 보여 줍니다. 다른 화면으로 옮겼으면 아래 알림으로
  };
  return { form, reply };
}

function sentPanel() {
  const next = longestWaiting(pick(last.questions, { ...filter, tab: 'waiting', mine: last.pastor.church, stars: [] }));
  return el('div', { class: 'sent', role: 'status' }, icon('check', 32, 2.2), el('b', {}, '답변을 보냈습니다'),
    next ? el('button', { type: 'button', class: 'primary big', onclick: () => { openQuestion(next.id); window.scrollTo(0, 0); } }, '다음 질문 보기') : el('p', {}, '모든 질문에 답하셨습니다.'),
    el('button', { type: 'button', class: 'soft big', onclick: toList }, '목록으로'));
}

const sharedOf = id => last.shares.find(x => x.id === id);
function sharePanel(item, share) {
  const acts = shareActions({ save, api }), blocked = shareBlock(item, 'church') === 'consent';
  if (last.failed.shares) return null;
  if (blocked && !share) return el('p', { class: 'small panel-note' }, icon('eyeOff', 22), '질문한 분이 나누는 데 동의하지 않아 이 문답은 나눌 수 없습니다.');
  const open = el('button', { type: 'button', class: 'soft' }, icon(share ? 'pen' : 'share', 22), share ? '나눈 문답 고치기' : '이 문답 나누기');
  open.onclick = () => acts.open(item, share, open);
  const stop = share ? el('button', { type: 'button', class: 'soft bad' }, icon('eyeOff', 22), '그만 나누기') : null;
  if (stop) stop.onclick = () => acts.stop(item, stop);
  return el('div', { class: 'plain panel' }, el('h3', {}, share ? `${SCOPE_NAME[share.scope]}에 나눈 문답입니다`.replace('끼리에', '끼리') : '다른 분들께도 도움이 될까요?'),
    el('p', { class: 'small' }, share ? '원래 질문을 고쳐도 나눈 글은 그대로입니다. 바꾸려면 고치기를 눌러 주세요.' : '질문한 분이 누구인지 빼고, 다듬은 글만 나눕니다.'), el('div', { class: 'acts' }, open, stop));
}
function topicPicker(item) {
  const pickTopic = topicSelect(topicOf(item));
  pickTopic.onchange = async () => { if (!await save(pickTopic, () => api.setTopic(item, pickTopic.value), '주제를 바꿨습니다.')) pickTopic.value = topicOf(item); };
  return el('label', { class: 'pick' }, el('span', { class: 'small' }, item.topic ? '주제' : '주제 (자동)'), pickTopic);
}

function paintDetail(id) {
  const s = last, me = s.pastor, box = $('detail'), item = s.questions.find(q => q.id === id);
  if (!item) {
    shown = { key: '', id: '', star: null, editor: null };
    return box.replaceChildren(...(id && s.loaded ? [backButton(), empty('이 질문을 찾을 수 없습니다', '질문한 분이 지웠거나 옮겨진 질문입니다.')] : id ? [el('div', { class: 'skeleton' })] : [empty('질문을 골라 주세요', '왼쪽 목록에서 누르면 여기에서 읽고 답할 수 있습니다.')]));
  }
  const share = sharedOf(id), key = JSON.stringify([item, me, sent === id, churchName(item.church), share, !!s.failed.shares]);
  if (shown.key === key) { shown.star?.set(s.stars.includes(id)); return; }
  // 답을 쓰는 중에 추가 질문이 와도 커서 자리를 지킵니다
  const typing = shown.id === id && shown.editor && document.activeElement === shown.editor.area;
  if (typing && shown.editor.composing) { shown.editor.onidle = () => { if (last && route().question === id) paintDetail(id); }; return; } // 한글을 조합하는 중에는 다 쓴 뒤에 그립니다
  if (typing) shown.editor.hold();
  const state = askState(item), thread = item.thread || [], ours = me.admin || item.church === me.church;
  const star = me.admin ? null : starButton(item);
  star?.set(s.stars.includes(id));

  const editBtn = index => { const b = el('button', { type: 'button', class: 'text' }, icon('pen', 20), '고치기'); b.onclick = () => editText(item, index, b); return b; };
  const bubble = (from, name, at, text, index) => el('div', { class: `msg ${from}` }, el('p', { class: 'small' }, el('b', {}, name), ` ${when(at)}`), from === 'pastor' ? answerView(text, 'body answer-text') : el('p', { class: 'body' }, text), me.admin ? editBtn(index) : null);
  const copyBtn = el('button', { type: 'button', class: 'soft', onclick: () => copy(copyText(item), '이름을 빼고 복사했습니다.') }, icon('copy', 22), '복사하기');
  const more = [];
  if (ours && item.visibility === 'public') {
    const hide = el('button', { type: 'button', class: 'soft' }, icon('eyeOff', 22), '비공개로 바꾸기');
    hide.onclick = async () => { if (await confirmSheet('비공개로 바꿀까요?', [`공개 목록에서 내려가고 질문한 분의 이름도 지워집니다.${share ? ' 나눈 문답도 함께 사라집니다.' : ''}`, '다시 공개로 되돌릴 수 없습니다.'], '비공개로 바꾸기', true)) save(hide, () => api.hide(item, !!sharedOf(id)), '비공개로 바꿨습니다.'); };
    more.push(hide);
  }
  if (me.admin) {
    const del = el('button', { type: 'button', class: 'soft' }, icon('trash', 22), '휴지통으로');
    del.onclick = async () => { if (await confirmSheet('휴지통으로 옮길까요?', `질문과 답변이 목록에서 사라집니다. 휴지통에서 되돌릴 수 있습니다.${share ? ' 나눈 문답은 사라지고, 되돌려도 다시 나눠야 합니다.' : ''}`, '옮기기', true) && await save(del, () => api.trash(item, !!sharedOf(id)), '휴지통으로 옮겼습니다.') && route().question === id) toList(); };
    more.push(del);
  }
  const form = ours && sent !== id && thread.length < PQ_THREAD_MAX ? composer(item, me) : null;
  box.replaceChildren(...[
    el('div', { class: 'detail-top' }, backButton(), star),
    el('div', { class: 'q-top' }, badge(state), el('span', { class: 'small' }, [asker(item), item.visibility === 'public' ? '공개' : '비공개', me.admin ? churchName(item.church) : ''].filter(Boolean).join(' · '))),
    item.passage ? passageLine(item.passage) : null,
    bubble('asker first', '질문', item.createdAt, item.text, -1),
    ...thread.map((m, i) => bubble(m.from, m.from === 'pastor' ? m.by || '목사님' : '추가 질문', m.at, m.text, i)),
    ...(sent === id ? [sentPanel()] : form ? [form.form] : [el('p', { class: 'small' }, ours ? '이 질문에는 더 답할 수 없습니다. 대화가 60개를 채웠습니다.' : '다른 교회 질문은 보기만 할 수 있습니다.')]),
    ours && item.answer ? sharePanel(item, share) : null,
    ours ? topicPicker(item) : null,
    el('div', { class: 'acts' }, copyBtn, ...more),
  ].filter(Boolean));
  shown = { key, id, editor: form?.reply || null, star };
  if (typing && form) form.reply.focus();
}
const backButton = () => el('button', { type: 'button', class: 'back text', onclick: toList }, icon('left', 24, 2), '목록');

// ── 내 정보: 글씨 크기, 알림 안내, 로그아웃 ──
function openMe() {
  const size = document.documentElement.dataset.size || 'm';
  sheet('내 정보', close => {
    const sizes = el('div', { class: 'sizes', role: 'group', 'aria-label': '글씨 크기' }, ...SIZES.map(([id, label]) => el('button', {
      type: 'button', 'aria-pressed': String(id === size), 'data-size': id, onclick: e => {
        document.documentElement.dataset.size = id;
        try { localStorage.setItem('pastorSize', id); } catch { /* 이 화면에서만 적용 */ }
        for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
      } }, label)));
    return [
      el('p', { class: 'small' }, last.user.email),
      el('h3', {}, '글씨 크기'), sizes,
      last.admin ? null : [el('h3', {}, '새 질문 알림'), el('p', {}, '매일 성경 앱의 설정에서 「목사님께 질문」, 「받은 질문」을 차례로 열고 알림 받기를 누르시면 됩니다.'), el('a', { class: 'button soft', href: '../', target: '_blank', rel: 'noopener' }, icon('bell', 22), '매일 성경 앱 열기')],
      el('div', { class: 'pair' }, el('button', { type: 'button', class: 'soft', onclick: () => { close(); $('logout').onclick(); } }, icon('logout', 22), '로그아웃'), el('button', { type: 'button', class: 'primary', onclick: () => close() }, '닫기')),
    ];
  });
}

// ── 전체 화면 ──
function paintNav(page, s) {
  $('nav').hidden = s.view !== 'in';
  const manage = ADMIN_PAGES.some(p => p.id === page), items = s.admin ? [...PAGES, { id: 'churches', name: '관리', icon: 'gear' }] : PAGES;
  $('nav').replaceChildren(...items.map(p => {
    const count = p.id === 'churches' ? s.requests.length : 0;
    return el('a', { href: `#admin=${count ? 'asks' : p.id}`, 'aria-current': p.id === page || (manage && p.id === 'churches') ? 'page' : null }, icon(p.icon, 26), p.name, count ? el('b', { class: 'count', 'aria-label': `기다리는 신청 ${count}건` }, String(count)) : null);
  }));
}

function render(s) {
  if (!s) return;
  last = s;
  const uid = s.user?.uid || '';
  if (s.pastor === false) { drafts.clear(); store.clear(); closeSheets(); } // 등록이 삭제되면 쓰던 답도 지웁니다
  if (uid !== who) {
    if (who) { store.clear(); closeSheets(); } // 세션 만료·계정 전환으로 바뀌어도 이전 계정의 임시 저장 글을 남기지 않음
    who = uid; session++; drafts.clear(); sending.clear(); sent = ''; listScroll = 0;
    Object.assign(filter, { tab: 'waiting', church: 'mine', words: '', topic: '' }); resetShared(); resetStats();
    $('search').value = ''; say('');
  }
  const inside = s.view === 'in', { question, page } = route(), extra = inside && !question && (page === 'shared' || page === 'stats'), admin = inside && s.admin && !question && ADMIN_PAGES.some(p => p.id === page), list = inside && !extra && !admin;
  Object.assign(document.body.dataset, { view: s.view, detail: question && inside ? 'open' : '', role: s.admin ? 'admin' : 'pastor' });
  $('gate').hidden = inside; $('top').hidden = !inside;
  $('login').hidden = s.view !== 'out';
  $('logout').hidden = s.view !== 'denied';
  $('message').textContent = s.failed.check ? '등록 여부를 확인하지 못했습니다. 잠시 뒤 새로고침해 주세요.'
    : { out: '성도들이 보낸 질문을 읽고 답하시는 곳입니다. 등록된 목사님만 들어올 수 있습니다.', checking: '확인 중… 오래 걸리면 인터넷 연결을 확인해 주세요.', denied: `${s.user?.email || '이 이메일'}은 아직 등록되지 않았습니다. 관리자에게 이 이메일의 등록을 요청해 주세요.` }[s.view] || '';
  if (inside) {
    $('title').textContent = s.admin ? '목사님 답변 관리' : `${(s.pastor.name || '목사').replace(/님$/, '')}님`;
    $('account').textContent = s.admin ? '최상위 관리자' : churchName(s.pastor.church);
    $('me').replaceChildren(icon('user', 22), '내 정보');
  } else { $('title').textContent = '목사님 답변'; $('account').textContent = ''; }
  if (s.failed.stars) say('즐겨찾기를 불러오지 못했습니다.');

  paintNav(question ? 'questions' : page, s);
  $('inbox').hidden = !list;
  $('page').hidden = !extra;
  $('admin').hidden = !admin;
  if (list) { paintList(question); paintDetail(question); }
  else { $('questions').replaceChildren(); $('hero').replaceChildren(); $('detail').replaceChildren(); shown = { key: '', id: '', star: null, editor: null }; }
  const ctx = { api, save, say, copy, when, churchName, showTopic: (topic, church) => { Object.assign(filter, { tab: 'all', church: church || 'mine', words: '', topic }); $('search').value = ''; location.hash = LIST; } };
  if (extra) (page === 'shared' ? paintShared : paintStats)($('page'), s, ctx); else $('page').replaceChildren();
  if (admin) paintAdmin($('admin'), page, s, { ...ctx, showChurch: id => { Object.assign(filter, { tab: 'waiting', church: id, words: '', topic: '' }); $('search').value = ''; location.hash = LIST; } });
  else $('admin').replaceChildren();
}

async function start() {
  const [{ initializeApp }, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(SDK + m)));
  const app = initializeApp(FIREBASE_CONFIG), auth = a.getAuth(app), db = f.getFirestore(app);
  api = createApi(f, db, auth, () => !!last?.admin);
  const gate = createGate(api, render);
  $('login').onclick = () => (guardInApp() ? Promise.resolve() : signIn(a, auth)).catch(() => { $('message').textContent = '로그인하지 못했습니다. 다시 눌러 주세요.'; });
  $('logout').onclick = () => { store.clear(); drafts.clear(); history.replaceState(null, '', location.pathname + location.search); a.signOut(auth); };
  $('me').onclick = openMe;
  for (const b of $('tabs').querySelectorAll('button')) b.onclick = () => { filter.tab = b.dataset.tab; filter.words = $('search').value = ''; say(''); render(last); };
  $('church').onchange = () => { filter.church = $('church').value; render(last); };
  $('search').oninput = () => { filter.words = $('search').value; render(last); };
  window.addEventListener('popstate', () => { closeSheets(); moved(); }); // 뒤로 가기와 관리 메뉴. 열려 있던 확인 창도 닫습니다
  setInterval(() => { if (last?.view === 'in' && !document.hidden && !document.querySelector('dialog[open]') && !$('inbox').hidden) paintList(route().question); }, 60000); // 「5분 전」 갱신
  guardInApp({ auto: true }); // 카톡 등에서 열면 바로 외부 브라우저로 넘기고, 안 되면 큰 글씨 안내
  finishRedirect(a, auth);
  a.onAuthStateChanged(auth, gate.setUser);
}

start().catch(() => { $('message').textContent = '불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.'; });
