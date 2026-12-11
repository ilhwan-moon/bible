// 사용법(설정 맨 위·각 화면 오른쪽 위 ?)과 처음 한 번 보여 주는 둘러보기
import { DEMO } from './demo-boot.js';
import { $, el } from './dom.js';
import { openFeedback } from './feedback-ui.js';
import { HELP, TOPICS, TOUR } from './help-text.js';
import { icon } from './icons.js';
import { state, t } from './store.js';
import { view } from './views.js';

// 처음 여는 기기인지는 앱이 무엇이든 저장하기 전(불러올 때)에 봅니다. 이미 쓰던 분께는 저절로 띄우지 않습니다.
const KEY = 'dailybible.tour';
try {
  if (!DEMO && !localStorage.getItem(KEY)) localStorage.setItem(KEY, localStorage.getItem('dailybible.v2') || localStorage.getItem('dailybible.v1') ? 'done' : 'pending');
} catch {}

const words = () => HELP[state.lang];
const shot = (name, alt) => el('img', { class: 'help-shot', src: `img/help/${state.lang}/${name}.webp?v=96`, alt, decoding: 'async', onerror: e => { e.target.hidden = true; } });

/** 지금 화면에 맞는 사용법 항목 */
function topicHere() {
  const v = view();
  if (v === 'progress') return 'plans';
  if (v !== 'mine') return v;
  const tab = document.querySelector('#notesTabs [aria-pressed=true]')?.dataset.tab;
  return tab === 'questions' || tab === 'qna' ? 'ask' : tab === 'marks' ? 'highlight' : tab === 'words' ? 'dict' : 'notes';
}

export function openHelp(topic = '') {
  paintHelp(TOPICS.includes(topic) ? topic : '');
  if (!$('helpDlg').open) $('helpDlg').showModal();
}

function paintHelp(topic) {
  const { ui, topics } = words(), i = TOPICS.indexOf(topic);
  $('helpTitle').textContent = topic ? topics[topic][0] : ui.help;
  const big = (label, onclick, cls = '') => el('button', { type: 'button', class: `help-btn ${cls}`, onclick }, label);
  const feedback = () => big(t('fbTitle'), () => { $('helpDlg').close(); openFeedback(); }, 'wide help-feedback');
  $('helpBody').replaceChildren(...(topic ? [
    el('ol', { class: 'help-steps' }, topics[topic][1].map(s => el('li', {}, s))),
    shot(topic, topics[topic][0]),
    el('div', { class: 'help-nav' },
      i > 0 ? big(`‹ ${ui.prev}`, () => paintHelp(TOPICS[i - 1])) : el('span', {}),
      i < TOPICS.length - 1 ? big(`${ui.next} ›`, () => paintHelp(TOPICS[i + 1]), 'main') : el('span', {})),
    big(ui.all, () => paintHelp(''), 'wide'),
    feedback(),
  ] : [
    videoButton('wide'),
    el('p', {}, ui.pick),
    el('div', { class: 'help-list' }, TOPICS.map(k => el('button', { type: 'button', class: 'help-item', 'data-topic': k, onclick: () => paintHelp(k) }, el('span', {}, topics[k][0]), icon('right', 22)))),
    big(ui.tourAgain, () => { $('helpDlg').close(); openTour(); }, 'wide'),
    feedback(),
  ]));
  $('helpDlg').scrollTop = 0;
}

// 데모 영상: 열 때만 받아 옵니다 (sw.js 는 video/ 를 저장하지 않습니다)
const VIDEO = 'video/demo.mp4?v=96', POSTER = 'video/demo-poster.jpg?v=96';
function openVideo() {
  const { ui } = words(), v = $('demoVideo');
  $('videoTitle').textContent = ui.videoTitle;
  $('videoNote').textContent = ui.videoNote;
  v.onerror = () => { $('videoNote').textContent = ui.videoFail; };
  v.poster = POSTER;
  v.src = VIDEO;
  $('videoDlg').showModal();
  v.play().catch(() => {}); // 자동 재생이 막히면 재생 단추로
}
const videoButton = cls => el('button', { type: 'button', class: `help-btn video-link ${cls}`, onclick: openVideo }, words().ui.video);

let page = 0;
function paintTour() {
  const { ui, tour } = words(), name = TOUR[page], [title, body] = tour[name], last = page === TOUR.length - 1;
  $('tourSkip').textContent = ui.skip;
  $('tourSkip').hidden = last;
  $('tourBody').replaceChildren(shot(name === 'help' ? 'today' : name, title), el('h2', {}, title), el('p', {}, body), ...(last ? [videoButton('wide')] : []));
  $('tourDlg').classList.toggle('last', last);
  $('tourDots').textContent = `${page + 1} / ${TOUR.length}`;
  $('tourPrev').textContent = ui.prev;
  $('tourPrev').style.visibility = page ? '' : 'hidden';
  $('tourNext').textContent = last ? ui.start : ui.next;
  $('tourDlg').scrollTop = 0;
}

export function openTour() {
  page = 0;
  paintTour();
  if (!$('tourDlg').open) $('tourDlg').showModal();
}

export function initHelp() {
  $('openHelp').onclick = () => openHelp();
  $('videoDlg').addEventListener('close', () => { const v = $('demoVideo'); v.pause(); v.onerror = null; v.removeAttribute('src'); v.load(); });
  $('openTour').onclick = () => { $('settings').close(); openTour(); };
  for (const b of document.querySelectorAll('[data-help]')) b.onclick = () => openHelp(b.dataset.help || topicHere());
  $('tourSkip').onclick = () => $('tourDlg').close();
  $('tourPrev').onclick = () => { page--; paintTour(); };
  $('tourNext').onclick = () => { if (page === TOUR.length - 1) $('tourDlg').close(); else { page++; paintTour(); } };
  $('tourDlg').addEventListener('close', () => { try { localStorage.setItem(KEY, 'done'); } catch {} });
  try { if (localStorage.getItem(KEY) === 'pending') openTour(); } catch {}
}

/** 언어를 바꾸면 버튼 글도 바꿉니다 (app.js renderUI) */
export function renderHelp() {
  const { ui } = words();
  $('openHelp').querySelector('b').textContent = ui.help;
  $('openTour').textContent = ui.tourAgain;
  for (const b of document.querySelectorAll('[data-help]')) { b.setAttribute('aria-label', ui.here); b.title = ui.here; }
}
