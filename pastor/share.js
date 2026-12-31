// 나눔: 답한 문답을 다듬어 나누는 창과, 나눈 문답 화면. 질문한 분이 누구인지는 어디에도 넣지 않습니다.
import { answerView, plainText } from '../js/answer-text.js';
import { ASK_TOPICS, topicName, topicOf } from '../js/ask-topics.js';
import { $, el } from '../js/dom.js';
import { icon } from '../js/icons.js';
import { SHARE_A_MAX, SHARE_Q_MAX, chaptersIn, contactsIn, findShared, identityHints, makeShare, shareBlock, sharedText } from '../js/shared.js';
import { BOOKS } from '../js/books.js';
import { createEditor } from './editor.js';
import { SCOPE_NAME } from './insight.js';
import { confirmSheet, sheet } from './sheet.js';

const SCOPE = [
  ['church', '우리 교회', '질문 승인을 받은 우리 교회 교인과 목사님이 봅니다.'],
  ['pastors', '목사님끼리', '등록된 모든 교회의 목사님만 봅니다. 성도에게는 보이지 않습니다.'],
  ['all', '모든 성도', '매일 성경 앱에 로그인한 모든 교회의 성도가 봅니다.'],
];
const btn = (name, text, onclick, cls = 'soft') => el('button', { type: 'button', class: cls, onclick }, name ? icon(name, 22) : null, text);
const field = (label, node, hint) => el('label', { class: 'labelled' }, el('span', {}, label), node, hint ? el('span', { class: 'small' }, hint) : null);
const placeNames = refs => refs.map(r => { const [b, c] = r.split('.'); return `${BOOKS[b][0]} ${c}${Number(b) === 18 ? '편' : '장'}`; });
export const topicSelect = value => { const s = el('select', {}, ...ASK_TOPICS.map(x => el('option', { value: x.id }, x.name.ko))); s.value = value; return s; };

/** 받는 분에게 보이는 모습 */
export const sharedCard = x => el('div', { class: 'shared-body' },
  x.passage ? el('p', { class: 'passage' }, icon('book', 20), x.passage) : null,
  el('div', { class: 'msg asker first' }, el('b', {}, '질문'), el('p', { class: 'body' }, x.question)),
  el('div', { class: 'msg pastor' }, el('b', {}, x.by || '답변'), answerView(x.answer, 'body answer-text')));

/** 글 안의 낱말에 표시를 합니다 (글자 마디만 나누므로 서식·링크는 그대로) */
export function markWords(box, words) {
  const list = words.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!list.length) return box;
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  const re = new RegExp(`(${list.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);
  for (const n of nodes) if (re.test(n.data)) n.replaceWith(...n.data.split(re).map((t, i) => (i % 2 ? el('mark', {}, t) : t)));
  return box;
}
const CONTACT = '연락처는 나눌 수 없습니다. 지워 주세요';

/** 나누기 창. old: 이미 나눈 글이면 고치기. commit(doc) 이 실패하면 창을 닫지 않아 다듬은 글이 남습니다 */
export function shareSheet(q, old, commit) {
  const answers = (q.thread || []).filter(m => m.from === 'pastor').map(m => m.text).join('\n\n').slice(0, SHARE_A_MAX);
  return sheet(old ? '나눈 문답 고치기' : '이 문답 나누기', close => {
    const ask = el('textarea', { rows: '5', maxlength: String(SHARE_Q_MAX) });
    ask.value = old?.question ?? q.text;
    const editor = createEditor({ id: 'shareAnswer', label: '나눌 답변', max: SHARE_A_MAX, value: old?.answer ?? answers });
    const verses = el('input', { maxlength: '200', autocomplete: 'off', placeholder: '예: 요한복음 3:5, 로마서 8장' });
    verses.value = old?.passage ?? q.passage ?? '';
    const topic = topicSelect(old?.topic || topicOf(q));
    const name = el('input', { type: 'checkbox' });
    const start = old && !shareBlock(q, old.scope) ? old.scope : 'church';
    name.checked = old ? !!old.by : true;
    const radios = SCOPE.map(([id, label, help]) => {
      const blocked = shareBlock(q, id) === 'consent', input = el('input', { type: 'radio', name: 'scope', value: id, disabled: blocked });
      input.checked = id === start;
      // 답한 분의 이름으로 어느 교회인지 짐작할 수 있어, 넓게 나눌 때는 이름을 먼저 뺍니다
      input.onchange = () => { name.checked = id !== 'all'; };
      return el('label', { class: `choice${blocked ? ' off' : ''}` }, input, el('span', {}, el('b', {}, label), el('span', { class: 'small' }, blocked ? '질문한 분이 다른 교회와 나누는 데 동의하지 않았습니다.' : help)));
    });
    const hints = el('p', { class: 'warn-box', role: 'status', hidden: true }), places = el('p', { class: 'small' }), error = el('p', { class: 'error', role: 'alert' });
    const found = () => identityHints([ask.value, verses.value, plainText(editor.value)].join('\n'), q.name).filter(x => !q.answeredBy || !x.includes(q.answeredBy));
    const check = () => {
      const list = found(), refs = chaptersIn(verses.value, ask.value, plainText(editor.value));
      const contacts = contactsIn(`${ask.value}\n${verses.value}`), same = q.visibility !== 'public' && ask.value.trim() === q.text.trim();
      hints.hidden = !list.length && !same;
      hints.textContent = contacts.length ? `${CONTACT}: ${contacts.join(', ')}` : [
        list.length ? `누구인지 알 수 있는 말이 있는지 봐 주세요: ${list.join(', ')}` : '',
        same ? '질문이 처음 적은 글 그대로입니다. 사정이 드러나는 말은 줄이거나 바꿔 주세요.' : ''].filter(Boolean).join(' ');
      places.textContent = refs.length ? `매일 성경 앱에서 ${placeNames(refs).join(', ')}을 읽을 때도 보입니다.` : '관련 말씀을 적으면 그 장을 읽는 성도에게도 보입니다.';
    };
    ask.oninput = verses.oninput = check; editor.onchange = check; check();
    let doc = null;
    const preview = el('div', { class: 'stack', hidden: true });
    const form = el('form', { class: 'stack', novalidate: true },
      el('p', {}, '원래 질문은 그대로 비공개입니다. 여기서 다듬은 글만 나눕니다. 이름, 가족, 직장, 병처럼 누구인지 짐작할 수 있는 말은 빼 주세요.'),
      field('질문', ask), hints, el('div', { class: 'labelled' }, el('span', {}, '답변'), editor.node),
      field('관련 말씀', verses), places, field('주제', topic),
      el('fieldset', { class: 'choices' }, el('legend', {}, '누구와 나눌까요?'), ...radios),
      el('label', { class: 'check' }, name, el('span', {}, `답한 목사님 이름(${q.answeredBy || '이름 없음'})도 보이기`)),
      error, el('div', { class: 'pair' }, btn('', '취소', () => close(null)), el('button', { type: 'submit', class: 'primary' }, '미리 보기')));
    form.onsubmit = e => {
      e.preventDefault();
      const scope = form.querySelector('[name=scope]:checked')?.value;
      doc = makeShare(q, { scope, question: ask.value, answer: editor.value, verses: verses.value, topic: topic.value, showName: name.checked }, old);
      const contacts = contactsIn(`${ask.value}\n${verses.value}`);
      error.textContent = doc ? '' : contacts.length ? `${CONTACT}: ${contacts.join(', ')}` : !ask.value.trim() || !editor.value.trim() ? '질문과 답변을 모두 적어 주세요.' : editor.over ? '답변이 너무 깁니다. 조금 줄여 주세요.' : '누구와 나눌지 골라 주세요.';
      if (!doc) return;
      const list = found(), sure = el('input', { type: 'checkbox' }), go = btn('share', old ? '고친 대로 나누기' : `${SCOPE_NAME[doc.scope]}에 나누기`.replace('끼리에', '끼리'), async () => {
        if (!sure.checked) { failed.textContent = '글을 읽어 보시고 위 칸을 눌러 주세요.'; sure.focus(); return; }
        go.disabled = true; failed.textContent = '';
        if (await commit(doc)) return close(true);
        failed.textContent = navigator.onLine ? '나누지 못했습니다. 잠시 뒤 다시 눌러 주세요. 다듬은 글은 그대로 있습니다.' : '인터넷 연결을 확인하고 다시 눌러 주세요. 다듬은 글은 그대로 있습니다.';
        go.disabled = false;
      }, 'primary'), failed = el('p', { class: 'error', role: 'alert' });
      sure.onchange = () => { failed.textContent = ''; };
      preview.replaceChildren(...[
        el('p', {}, '받는 분에게 이렇게 보입니다.'), markWords(sharedCard(doc), list), el('p', { class: 'small' }, SCOPE.find(x => x[0] === doc.scope)[2]),
        el('label', { class: `check${list.length ? ' warn-box' : ''}` }, sure, el('span', {}, list.length ? '노랗게 표시한 말까지 읽어 보았고, 질문한 분을 알 수 있는 말이 없습니다.' : '읽어 보았고, 질문한 분을 알 수 있는 말이 없습니다.')),
        failed, el('div', { class: 'pair' }, btn('pen', '더 고치기', () => { preview.hidden = true; form.hidden = false; preview.closest('dialog').scrollTop = 0; }), go)].filter(Boolean));
      form.hidden = true; preview.hidden = false; preview.closest('dialog').scrollTop = 0; preview.querySelector('button').focus({ preventScroll: true });
    };
    return [form, preview];
  });
}

/** 나누기·고치기·그만 나누기를 한곳에서 */
export const shareActions = ctx => ({
  async open(q, old, button) {
    await shareSheet(q, old, doc => ctx.save(button, () => ctx.api.share(q, doc), old ? '고친 대로 나눴습니다.' : '나눴습니다.'));
  },
  async stop(q, button) {
    if (await confirmSheet('그만 나눌까요?', ['모두의 화면에서 이 문답이 사라집니다.', '원래 질문과 답변은 그대로 남습니다.'], '그만 나누기', true)) await ctx.save(button, () => ctx.api.unshare(q), '이제 보이지 않습니다.');
  },
});

// ── 나눈 문답 화면 ──
const filter = { who: '', topic: '', words: '', finding: false };
export const resetShared = () => { Object.assign(filter, { who: '', topic: '', words: '', finding: false }); search.value = ''; };
let now = null, composing = false; // now: { s, ctx } 가장 새 자료
// 찾기 칸은 한 번만 만들어 계속 씁니다. 새 자료가 와도 쓰던 글과 커서가 끊기지 않습니다
const search = el('input', { type: 'search', placeholder: '나눈 문답에서 찾기', 'aria-label': '나눈 문답에서 찾기', autocomplete: 'off', enterkeyhint: 'search' });
const pickTopic = el('select', { 'aria-label': '주제' });
const who = el('div', { class: 'tabs two', role: 'group', 'aria-label': '나눈 사람' }), results = el('div', { class: 'shared-list' });
const tools = el('details', { class: 'find' }, el('summary', {}, icon('search', 22), '찾기'), el('div', { class: 'tools' }, search, pickTopic));
search.addEventListener('compositionstart', () => { composing = true; });
search.addEventListener('compositionend', () => { composing = false; });
search.oninput = () => { filter.words = search.value; paintList(); };
pickTopic.onchange = () => { filter.topic = pickTopic.value; paintList(); };
tools.ontoggle = () => { filter.finding = tools.open; };

function paintList() {
  const { s, ctx } = now, mine = new Map(s.questions.map(q => [q.id, q])), isMine = x => mine.has(x.id), acts = shareActions(ctx);
  const opened = new Set([...results.querySelectorAll('details[open]')].map(d => d.dataset.id));
  const card = x => {
    const q = mine.get(x.id), late = q && q.answeredAt > x.updatedAt;
    return el('article', { class: 'plain' },
      el('div', { class: 'q-top' }, el('b', { class: 'badge answered' }, x.scope === 'church' && s.admin ? ctx.churchName(x.church) : SCOPE_NAME[x.scope]), el('span', { class: 'small' }, `${topicName(x.topic)} · ${ctx.when(x.at)}`)),
      el('details', { class: 'more', 'data-id': x.id, open: opened.has(x.id) }, el('summary', {}, el('b', {}, x.question), el('span', { class: 'go' }, '답변 보기', icon('down', 20, 2))), sharedCard(x),
        el('div', { class: 'acts' }, btn('copy', '복사하기', () => ctx.copy(sharedText(x, { question: '질문', answer: '답변' }))), btn('', '접기', e => { e.currentTarget.closest('details').open = false; }))),
      q && contactsIn(`${x.question}\n${x.passage}\n${plainText(x.answer)}`).length ? el('p', { class: 'warn-box' }, '이 글에 연락처가 들어 있습니다. 고치기에서 확인해 주세요.') : null,
      late ? el('p', { class: 'warn-box' }, '나눈 뒤에 답을 더 하셨습니다. 고치기에서 함께 넣을 수 있습니다.') : null,
      q ? el('div', { class: 'acts' }, btn('pen', '고치기', e => acts.open(q, x, e.currentTarget)), btn('eyeOff', '그만 나누기', e => acts.stop(q, e.currentTarget), 'soft bad')) : null);
  };
  const found = findShared(s.shares.filter(x => !filter.who || isMine(x) === (filter.who === 'mine')), filter);
  who.replaceChildren(...[['', '전체', s.shares.length], ['mine', '우리 교회 질문', s.shares.filter(isMine).length], ['peers', '다른 교회', s.shares.filter(x => !isMine(x)).length]].map(([id, label, n]) => el('button', { type: 'button', 'aria-pressed': String(id === filter.who), onclick: () => { filter.who = id; paintList(); } }, el('b', {}, String(n)), el('span', {}, label))));
  who.hidden = s.admin;
  results.replaceChildren(...(found.length ? found.map(card) : [el('div', { class: 'empty' }, el('b', {}, s.shares.length ? '찾는 문답이 없습니다' : '아직 나눈 문답이 없습니다'), el('p', {}, s.shares.length ? '다른 낱말이나 주제로 찾아보세요.' : '답변한 질문을 열고 「이 문답 나누기」를 누르면 여기에 모입니다.'))]));
}

export function paintShared(box, s, ctx) {
  now = { s, ctx };
  if (s.admin) filter.who = '';
  if (composing && box.contains(search)) return; // 한글을 조합하는 중: 다음 글자를 칠 때 새 자료로 그립니다
  const typing = document.activeElement === search ? [search.selectionStart, search.selectionEnd] : null;
  const topics = [...new Set(s.shares.map(x => x.topic))];
  if (!topics.includes(filter.topic)) filter.topic = '';
  pickTopic.replaceChildren(el('option', { value: '' }, '모든 주제'), ...ASK_TOPICS.filter(x => topics.includes(x.id)).map(x => el('option', { value: x.id }, x.name.ko)));
  pickTopic.value = filter.topic; search.value = filter.words; tools.open = filter.finding;
  paintList();
  box.replaceChildren(...[
    el('div', { class: 'page-head' }, el('div', {}, el('h2', {}, '나눈 문답'), el('p', { class: 'small' }, '질문한 분은 보이지 않습니다.'))),
    s.failed.shares ? el('p', { class: 'warn-box', role: 'alert' }, '나눈 문답을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.') : null,
    s.shares.length ? [who, tools] : null, results].flat().filter(Boolean));
  if (typing) { search.focus({ preventScroll: true }); search.setSelectionRange(...typing); }
}
