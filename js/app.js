import { DEMO, demoSeeded, leaveDemo } from './demo-boot.js'; // 반드시 맨 먼저
import { authReady, initAuth } from './auth.js';
import { BOOKS, ZH_BOOKS } from './books.js';
import { addBookmarks, MAX_BOOKMARKS } from './bookmarks.js';
import { initPane, renderPane, syncPane, WIDE } from './sidepane.js';
import { EXTERNAL, VERSIONS, loadBook, saveAll } from './data.js';
import { $, el, options } from './dom.js';
import { initFinder, openFinder } from './finder.js';
import { initPlanner, openPlanner, renderPlanner, setChurchCounter } from './planner.js';
import { prepare, today } from './plans.js';
import { markRead, readOn, remember, unmarkRead } from './progress.js';
import { initSearch, openSearch } from './search.js';
import { applyBrand, applyLook, initSettings, openSettings, renderSettings } from './settings.js';
import { adopt, bookName, clean, lendBeside, lendVersion, lending, onSave, ownState, refLabel, save, setVersions, state, t } from './store.js';
import { mergeRemote, reconcile } from './sync.js';
import { OWNER_UID } from './config.js';
import { syncNotes, stopSync } from './notes-store.js';
import { stopQuestionSync, syncQuestions } from './questions-store.js';
import { editNote, initStudy, openNotes, paintStudy, setVerseCounts, renderStudy, setPassage, toast, toggleVerse } from './study-ui.js';
import { holdPlace, isView, onView, paintViews, showView } from './views.js';
import { initToday, renderToday } from './today.js';
import { initGuide, renderGuide, setGuideDay } from './guide.js';
import { renderSermons } from './sermons.js';
import { initHelp, renderHelp } from './help.js';
import { initFeedback, refreshFeedback } from './feedback-ui.js';
import { initShared, refreshShared, renderSharedQa } from './shared-ui.js';
import { askEnabled, initPastor, openPastor, refreshPastor } from './pastor-ui.js';
import { initTovAdmin, refreshTovAdmin } from './tov-admin.js';
import { autoRequestTov, loadTovIndex, setTovRemote } from './tov-local.js';
import { churchOf } from './church.js';
import { AUTO_ON, chooseCount, loadCounts } from './verse-counts.js';
import { askTovJoin } from './tov-join.js';
import { parseRef } from './ref.js';
import { passageFromSearch, versionFromSearch } from './deep-link.js';
import { addFind, clearFinds, histHidden, recentFinds, toggleHist } from './finds.js';
import { listMarks } from './study.js';
import { icon, paintIcons } from './icons.js';
import { SIZES } from './brand.js';
import { initReadBar, setWide } from './read-bar.js';
import { anchorLine, anchorVerse, spotOf } from './view-anchor.js';
import { flush as flushInk, initInk, inkLastVerse, inkOn, renderInk, setInk, setInkRemote, inkPeek, pushPending } from './ink.js';

let auth = null, user = null, request = 0;

const findMark = (book, chapter, verse) => state.marks.findIndex(m => m.book === book && m.chapter === chapter && (m.verse || null) === verse);
const shortRef = r => state.lang === 'ko' ? `${BOOKS[r.book][4]} ${r.chapter}${r.verse ? ':' + r.verse : ''}` : refLabel(r);
function toggleMark(verse) { // 장 책갈피 (절 책갈피는 절 고르기 막대에서)
  const i = findMark(state.book, state.chapter, verse);
  if (i >= 0) state.marks.splice(i, 1);
  else {
    const next = addBookmarks(state.marks, [{ book: state.book, chapter: state.chapter, verse }]);
    if (!next) { toast(t('bmLimit')); return; }
    state.marks = next;
  }
  save();
  paintMarks();
}
function paintMarks() {
  const on = findMark(state.book, state.chapter, null) >= 0;
  const shortcuts = $('bookmarkShortcuts');
  shortcuts.hidden = false;
  shortcuts.replaceChildren(el('span', { class: 'bookmark-label' }, icon('bookmark', 14), ` ${t('bookmark')}`),
    el('button', { type: 'button', class: 'bookmark-add', 'aria-pressed': String(on), onclick: () => toggleMark(null) }, `${on ? '✓' : '＋'} ${on ? t('bookmarkOn') : t('bookmarkAdd')}`),
    ...state.marks.slice(0, MAX_BOOKMARKS).map((m, i) => el('button', { type: 'button', class: `bookmark-tab bookmark-tab-${i + 1}`, onclick: () => go(m) }, shortRef(m))));
  const recent = state.recent.filter(r => r.book !== state.book || r.chapter !== state.chapter).slice(0, 3);
  const recentRow = $('recentShortcuts');
  recentRow.hidden = !recent.length;
  recentRow.replaceChildren(el('span', { class: 'recent-label' }, t('histReads')),
    ...recent.map(r => el('button', { type: 'button', class: 'recent-link', 'aria-label': refLabel(r), onclick: () => go(r) }, shortRef(r))));
  for (const row of $('text').querySelectorAll('.verse')) row.classList.toggle('marked', findMark(state.book, state.chapter, Number(row.dataset.v)) >= 0);
  $('inkToggle').replaceChildren(icon(inkOn() ? 'book' : 'pen', 15), inkOn() ? t('inkToRead') : t('inkMode'));
  $('inkToggle').setAttribute('aria-pressed', String(inkOn()));
  const read = readOn(state, state, today());
  $('readMark').replaceChildren(el('span', { class: 'chk' + (read ? ' on' : '') }, icon('check', 16, 2.4)),
    el('div', {}, el('b', {}, read ? t('readMarkOn') : t('readMarkAdd')), el('small', {}, read ? t('readMarkDoneHelp') : t('readMarkHelp'))));
  $('readMark').setAttribute('aria-pressed', String(read));
  renderGuide();
}

// 장을 끝까지 읽으면(마지막 절이 보이고 15초 넘게 머물면) 읽음 기록·읽기표 체크
const READ_AFTER = 15000;
let shownAt = 0, endTimer = 0;
async function readChapter() {
  const ref = { book: state.book, chapter: state.chapter };
  await prepare(state.plans).catch(() => {}); // 교회 일정표를 받아 둔 뒤 체크
  if (markRead(state, ref, today())) { save(); paintMarks(); }
  joinChurch();
}

// 오늘 한 장이라도 끝까지 읽었으면 교회 집계에 한 번 들어갑니다 (설정에서 끌 수 있음)
let joined = '';
function joinChurch() {
  const now = today(), key = `${state.church}|${now}|${user?.uid}`;
  if (!auth || !user || !state.church || !state.churchCount || joined === key || !(state.log[now] || []).length) return;
  joined = key;
  auth.join(state.church, now, user.uid).catch(() => { joined = ''; });
}
function checkEnd() {
  const last = inkOn() ? inkLastVerse() : [...$('text').querySelectorAll('.verse')].pop();
  if (!last || !shownAt || readOn(state, state, today())) return;
  const visible = last.getBoundingClientRect().top < innerHeight;
  const wait = READ_AFTER - (Date.now() - shownAt);
  if (!visible) return;
  if (wait > 0) { clearTimeout(endTimer); endTimer = setTimeout(checkEnd, wait + 50); return; }
  readChapter();
}

function renderUI() {
  document.documentElement.lang = state.lang;
  applyLook();
  applyBrand();
  document.querySelectorAll('[data-t]').forEach(n => { n.textContent = t(n.dataset.t); });
  document.querySelectorAll('[data-label]').forEach(n => { n.setAttribute('aria-label', t(n.dataset.label)); });
  paintIcons();
  const zhText = !inkOn() && VERSIONS[state.versions[0]].lang === 'zh-Hans'; // 중국어 본문이면 책 이름도 중국어로
  const chapterName = r => (zhText ? `${ZH_BOOKS[r.book]} ${r.chapter}` : refLabel(r));
  $('where').replaceChildren(chapterName({ book: state.book, chapter: state.chapter }), icon('down', 16));
  const nb = (b, c) => { let book = b, ch = state.chapter + c; if (ch < 1) { if (!book) return null; book--; ch = BOOKS[book][3]; } if (ch > BOOKS[book][3]) { if (book === BOOKS.length - 1) return null; book++; ch = 1; } return { book, chapter: ch }; };
  const pv = nb(state.book, -1), nx = nb(state.book, 1);
  $('prevName').textContent = pv ? chapterName(pv) : '—'; $('nextName').textContent = nx ? chapterName(nx) : '—';
  $('chapTitle').replaceChildren(el('span', { class: 'no' }, String(state.chapter)), zhText ? el('span', { class: 'bk', lang: 'zh-Hans' }, ZH_BOOKS[state.book]) : el('span', { class: 'bk' }, bookName(state.book)));
  $('prev').disabled = $('prevTop').disabled = state.book === 0 && state.chapter === 1;
  $('next').disabled = $('nextTop').disabled = state.book === BOOKS.length - 1 && state.chapter === BOOKS[state.book][3];
  $('quickInput').placeholder = t('quickPlaceholder');
  const [v1, v2] = state.versions;
  options($('quickPar'), [['', t('parNone')], ...Object.entries(VERSIONS).filter(([k]) => k !== v1).map(([k, v]) => [k, '+ ' + v.short])], v2 || '');
  $('fontDown').disabled = state.size <= 0;
  $('fontUp').disabled = state.size >= SIZES.length - 1;
  paintViews();
  if (isView('today')) renderToday();
  renderSettings();
  renderHelp();
  paintMarks();
  renderStudy();
  renderAuth();
}

function renderAuth(message) {
  if (DEMO) { $('login').textContent = t('demoNoLogin'); $('login').disabled = true; $('who').textContent = t('demoWho'); $('importBox').hidden = true; renderNotify(); return; }
  $('login').textContent = !authReady ? t('loginPending') : user ? t('logout') : t('login');
  $('login').disabled = !auth;
  $('notesLocal').hidden = Boolean(user);
  $('importBox').hidden = user?.uid !== OWNER_UID;
  $('who').textContent = message ? t(message) : user ? (user.displayName || user.email) : t('guest');
  renderNotify();
}

// 매일 알림: 켜면 이 기기의 푸시 토큰을 계정에 저장하고, GitHub Actions(scripts/notify.mjs)가 정한 시간에 보냅니다
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const prefs = () => ({ on: state.notify, time: state.notifyTime, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: state.lang });
function renderNotify(message) {
  $('notifyOn').checked = state.notify;
  $('notifyOn').disabled = !user;
  $('notifyTime').value = state.notifyTime;
  $('notifyStatus').textContent = message ? t(message)
    : !user ? t('notifyNeedLogin')
    : state.notify ? t('notifyReady').replace('{t}', state.notifyTime)
    : ios && !standalone() ? t('notifyIos') : '';
}
$('notifyOn').onchange = async e => {
  if (!user || !auth) { renderNotify(); return; }
  if (!e.target.checked) {
    state.notify = false; save(); renderNotify();
    auth.notify(user.uid, prefs(), false).catch(() => {});
    return;
  }
  if (ios && !standalone()) { renderNotify('notifyIos'); return; }
  if (!('Notification' in window) || !('serviceWorker' in navigator)) { renderNotify('notifyUnsupported'); return; }
  $('notifyStatus').textContent = t('notifyWorking');
  if ((await Notification.requestPermission()) !== 'granted') { renderNotify('notifyDenied'); return; }
  try {
    state.notify = true;
    await auth.notify(user.uid, prefs(), true);
    save(); renderNotify();
  } catch (err) {
    state.notify = false;
    renderNotify(err?.message === 'unsupported' ? 'notifyUnsupported' : 'notifyFail');
  }
};
$('notifyTime').onchange = e => {
  if (!/^\d{2}:\d{2}$/.test(e.target.value)) return;
  state.notifyTime = e.target.value; save(); renderNotify();
  if (user && auth && state.notify) auth.notify(user.uid, prefs(), false).catch(() => renderNotify('notifyFail'));
};

// 목사님의 새 질문 알림: 매일 알림과 같은 기기 토큰을 씁니다 (매일 알림을 켜지 않아도 됨). → 안내 글 키
async function enablePastorPush() {
  if (!user || !auth) return 'notifyNeedLogin';
  if (ios && !standalone()) return 'notifyIos';
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'notifyUnsupported';
  if ((await Notification.requestPermission()) !== 'granted') return 'notifyDenied';
  try { await auth.notify(user.uid, prefs(), true); return 'pqNotifyOn'; } catch (err) { return err?.message === 'unsupported' ? 'notifyUnsupported' : 'notifyFail'; }
}

function reveal(verse) {
  let row = null; // 앞 절에 합쳐져 없는 절이면 그 앞 절로
  for (let v = verse; v > 0 && !row; v--) row = $('text').querySelector(`[data-v="${v}"]`);
  if (!row) { scrollTo(0, 0); return; }
  row.scrollIntoView({ block: 'center' });
  syncPane(verse);
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 2200);
}

// 다시 그린 본문에서 보던 절을 같은 높이에 둡니다 (spot 은 아래 viewSpot 이 돌려준 자리)
function restore({ v, top }) {
  const row = $('text').querySelector(`[data-v="${v}"]`);
  if (row) scrollBy(0, row.getBoundingClientRect().top - top);
}

let peekShown = 0;
// target: 찾아갈 절 번호, 또는 다시 그려도 지킬 자리(viewSpot)
async function renderText(target) {
  const mine = ++request;
  const { book, chapter, versions } = state;
  $('text').hidden = inkOn();
  $('inkArea').hidden = !inkOn();
  renderSharedQa(book, chapter);
  renderSermons(book, chapter);
  if (inkOn()) { ++peekShown; $('inkPeek').hidden = true; }
  if (inkOn()) { // 필기 모드: 고정 종이에 본문을 놓고 그 위에 씁니다 (js/ink.js)
    $('status').textContent = ''; $('source').textContent = ''; $('external').replaceChildren();
    renderInk(book, chapter, target?.v ?? target);
    paintMarks();
    renderPane(book, chapter);
    shownAt = Date.now(); clearTimeout(endTimer); setTimeout(checkEnd, 1500);
    return;
  }
  $('inkArea').replaceChildren();
  $('text').replaceChildren();
  shownAt = 0;
  $('status').textContent = t('loading');
  $('source').textContent = '';
  $('external').replaceChildren();
  const loaded = await Promise.all(versions.map(v => loadBook(v, book).then(b => b[chapter - 1], () => null)));
  if (mine !== request) return; // 그 사이 다른 장을 골랐으면 버립니다
  $('status').textContent = loaded.includes(null) ? t('error') : '';
  const shown = versions.flatMap((v, i) => loaded[i] ? [{ v, verses: loaded[i] }] : []);
  if (!shown.length) return;
  $('text').style.setProperty('--cols', shown.length);
  const count = Math.max(...shown.map(s => s.verses.length));
  $('chapTitle').querySelector('.meta')?.remove();
  $('chapTitle').append(el('span', { class: 'meta' }, t('verses').replace('{n}', count)));
  const rows = shown.length > 1 ? [el('div', { class: 'heads' }, el('span', {}), shown.map(s => el('span', { class: 'small' }, VERSIONS[s.v].short)))] : [];
  for (let n = 1; n <= count; n++) {
    if (!shown.some(s => s.verses[n - 1])) continue;
    rows.push(el('div', { class: 'verse', 'data-v': n },
      el('button', { type: 'button', class: 'num', 'aria-label': `${n} · ${t('verseMark')}`, onclick: () => toggleVerse(n) }, String(n)),
      shown.map((s, i) => el('p', { lang: VERSIONS[s.v].lang, class: i ? 'parallel' : '', 'data-version': VERSIONS[s.v].short, onclick: () => { if (!String(getSelection())) toggleVerse(n); } },
        el('span', { class: 't' }, s.verses[n - 1] || '—'))),
      el('div', { class: 'tags', hidden: true })));
  }
  $('text').replaceChildren(...rows);
  $('source').textContent = `${t('source')}: ${shown.map(s => `「${VERSIONS[s.v].name}」`).join(' ')} · ${t('verseMark')}`;
  const passage = encodeURIComponent(`${BOOKS[book][1]} ${chapter}`);
  // 링크로 잠깐 연 번역이면 본인이 고른 번역으로 돌아가는 단추
  const own = ownState().versions, back = lending() && own.join() !== versions.join() ? [el('button', { type: 'button', class: 'chip', onclick: () => update({ versions: own }, true) }, `${t('ownVersion')} (${own.map(v => VERSIONS[v].short).join(' · ')})`)] : [];
  $('external').replaceChildren(...back, ...EXTERNAL.map(x => el('a', { class: 'chip', target: '_blank', rel: 'noopener', href: `https://www.biblegateway.com/passage/?search=${passage}&version=${x.id}` }, t('seeOn').replace('{v}', x.id) + ' ↗')));
  paintMarks();
  renderPane(book, chapter);
  setPassage({ book, chapter, shown });
  const peekMine = ++peekShown; // 이 장에 쓴 필기: 위에 미리보기, 절 아래에 글자 메모·아이콘
  // 이 장에 쓴 필기: 필기가 있는 절 바로 아래에 그 부분의 필기 종이를 잘라 보여 줍니다 (누르면 필기 화면 그 절로)
  const stageHost = el('div', { class: 'verse ink-stage-host', 'aria-hidden': 'true' }, el('div', { class: 'ink-near' }));
  $('text').append(stageHost);
  inkPeek(book, chapter, $('inkPeek'), stageHost.firstChild).finally(() => stageHost.remove()).then(list => {
    if (peekMine !== peekShown) return;
    holdPlace(() => { for (const x of list) {
      const row = $('text').querySelector(`.verse[data-v="${x.v}"]`);
      if (!row) continue;
      row.querySelector('.ink-near')?.remove();
      const open = e => { e.stopPropagation(); setInk(true); renderText(x.v); };
      const box = el('div', { class: 'ink-near', role: 'button', tabindex: '0', title: t('inkPeekOpen'), onclick: open, onkeydown: e => { if (e.key === 'Enter') open(e); } });
      row.append(box);
      box.append(x.snip(Math.max(200, box.clientWidth - 2)));
    } });
  });
  if (target?.v) restore(target); else reveal(target);
  shownAt = Date.now();
  clearTimeout(endTimer);
  checkEnd();
}

matchMedia(WIDE).addEventListener('change', () => { if (!inkOn()) renderPane(state.book, state.chapter); });

function go({ book, chapter, verse = null, day = null }) {
  setGuideDay(day);
  showView('read');
  for (const d of document.querySelectorAll('dialog[open]:not(.docked)')) d.close(); // 읽기 화면에 붙인 노트는 그대로
  if (book !== state.book || (chapter || 1) !== state.chapter) remember(state, 'opens', `${book}.${chapter || 1}`, today());
  Object.assign(state, { book, chapter: chapter || 1, verse: verse || 1 });
  state.recent = [{ book, chapter: state.chapter, verse }, ...state.recent.filter(r => r.book !== book || r.chapter !== state.chapter)].slice(0, 12);
  save();
  renderUI();
  renderText(verse);
}

function step(d) {
  let { book, chapter } = state;
  chapter += d;
  if (chapter < 1) { if (!book) return; book--; chapter = BOOKS[book][3]; }
  if (chapter > BOOKS[book][3]) { if (book === BOOKS.length - 1) return; book++; chapter = 1; }
  go({ book, chapter });
}

function update(patch, reload) {
  const { versions, ...rest } = patch;
  if (rest.church !== undefined) rest.churchSet = true;
  Object.assign(state, rest);
  if (versions) {
    setVersions(versions, Boolean(patch.lang));
    if (!lending() && linkedVersion) { // 새로고침해도 고른 번역 그대로
      const u = new URL(location.href); u.searchParams.delete('version'); history.replaceState(null, '', u.pathname + u.search + u.hash);
    }
  }
  if (patch.churchCount || patch.church) setTimeout(joinChurch);
  if ('verseCount' in patch) { if (notice) notice.hidden = true; refreshVerseCounts(); }
  if (patch.lang && user && auth && state.notify) auth.notify(user.uid, prefs(), false).catch(() => {});
  save();
  renderUI();
  if (patch.church) refreshPastor();
  if (reload) renderText(state.verse > 1 ? state.verse : null);
}

// 읽던 절 기억 (이어 읽기)
let scrollTimer = 0;
addEventListener('scroll', () => {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    if (!isView('read') || document.querySelector('dialog[open]:not(.docked)')) return;
    const top = document.querySelector('header').getBoundingClientRect().bottom;
    const row = [...$('text').querySelectorAll('.verse')].find(r => r.getBoundingClientRect().bottom > top + 10);
    if (row) { state.verse = scrollY < 20 ? 1 : Number(row.dataset.v); save({ touch: false }); }
    checkEnd();
  }, 300);
}, { passive: true });

// 좌우 스와이프, ←/→ 로 장 이동
let swipe = null;
// 필기 중에는(펜·형광펜·지우개 끌기, 애플 펜슬) 장 넘김으로 보지 않습니다
$('reader').addEventListener('touchstart', e => {
  const tc = e.touches[0];
  swipe = e.touches.length === 1 && !inkOn() && tc.touchType !== 'stylus' && !e.target.closest('#inkArea, .ink-bar, .selbar') ? { x: tc.clientX, y: tc.clientY, at: Date.now() } : null;
}, { passive: true });
$('reader').addEventListener('touchend', e => {
  if (!swipe || inkOn() || String(getSelection())) { swipe = null; return; }
  const dx = e.changedTouches[0].clientX - swipe.x, dy = e.changedTouches[0].clientY - swipe.y;
  if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy) && Date.now() - swipe.at < 700) step(dx < 0 ? 1 : -1);
  swipe = null;
}, { passive: true });
addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !isView('read') || document.querySelector('dialog[open]:not(.docked)') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable || e.target.closest?.('#noteDlg')) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});

$('where').onclick = openFinder;
initReadBar();
// 아래 탭
for (const b of $('tabbar').querySelectorAll('[data-view]')) b.onclick = () => {
  const v = b.dataset.view;
  if (v === 'search') openSearch();
  else if (v === 'progress') openPlanner();
  else if (v === 'mine') openNotes();
  else showView(v);
};
onView(v => { if (v === 'today') renderToday(); if (v === 'read' && !$('text').childElementCount && !inkOn()) renderText(); });
// 읽기 위 막대: 앞뒤 장, 한 칸 찾기(구절이면 바로 가고 낱말이면 검색), 함께 볼 번역, 글자 크기
$('prevTop').onclick = () => step(-1);
$('nextTop').onclick = () => step(1);
// 찾기 칸을 비운 채 누르면: 최근 찾은 것·최근 칠한 곳·최근 읽은 장
function quickHistory() {
  const finds = recentFinds(), marks = listMarks(state.hl).filter(m => m.t).slice(0, 6);
  const reads = state.recent.filter(r => r.book !== state.book || r.chapter !== state.chapter).slice(0, 10);
  // 칸마다 감추기(이 기기에 기억)·지우기
  const stay = e => e.preventDefault(); // 찾기 칸에서 포커스가 빠지지 않게
  const keep = fn => () => { fn(); $('quickInput').focus(); quickHistory(); };
  const sec = (key, title, items, clear) => items.length ? el('div', { class: `hist-sec${histHidden(key) ? ' folded' : ''}` },
    el('div', { class: 'hist-head' }, el('span', { class: 'small' }, title),
      el('span', { class: 'hist-acts' },
        el('button', { type: 'button', class: 'link small', onpointerdown: stay, onmousedown: stay, onclick: keep(() => toggleHist(key)) }, t(histHidden(key) ? 'histShow' : 'histHide')),
        clear ? el('button', { type: 'button', class: 'link small', onpointerdown: stay, onmousedown: stay, onclick: keep(clear) }, t('histClear')) : null)),
    histHidden(key) ? null : el('div', { class: 'chips' }, items)) : null;
  const parts = [
    sec('finds', '🕘 ' + t('histFinds'), finds.map(f => el('button', { type: 'button', class: 'chip', onclick: () => f.r ? quickGo(f.r, f.q) : quickWord(f.q) }, (f.r ? '📖 ' : '🔍 ') + f.q)), clearFinds),
    sec('marks', '🖍 ' + t('histMarks'), marks.map(m => el('button', { type: 'button', class: `chip hist-mark${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: () => quickGo(m) },
      `${m.i ? m.i + ' ' : ''}${refLabel(m)}`, el('span', { class: 'hist-snip' }, (m.c || !m.p ? m.x || '' : m.p.map(p => p[4]).join(' · ')).slice(0, 18))))),
    sec('reads', '📖 ' + t('histReads'), reads.map(r => el('button', { type: 'button', class: 'chip', onclick: () => quickGo(r) }, refLabel(r))), () => { state.recent = state.recent.filter(r => r.book === state.book && r.chapter === state.chapter); save(); }),
  ].filter(Boolean);
  $('quickSuggest').replaceChildren(...(parts.length ? parts : [el('p', { class: 'small' }, t('histEmpty'))]));
  $('quickSuggest').hidden = false;
}
function quickSuggest() {
  const q = $('quickInput').value.trim();
  if (!q && document.activeElement === $('quickInput')) { quickHistory(); return; }
  const refs = q ? parseRef(q).slice(0, 6) : [];
  $('quickSuggest').hidden = !q;
  $('quickSuggest').replaceChildren(...refs.map(r => el('button', { type: 'button', class: 'chip', onclick: () => quickGo(r, true) }, refLabel(r))),
    ...(q ? [el('button', { type: 'button', class: 'chip', onclick: () => quickWord(q) }, '🔍 ' + t('findWord').replace('{q}', q))] : []));
}
function quickReset() { $('quickInput').value = ''; $('quickInput').blur(); quickSuggest(); if ($('navBtn')) setWide(''); }
function quickGo(r, typed) { if (typed) addFind({ q: refLabel(r), r }); quickReset(); go({ book: r.book, chapter: r.chapter || 1, verse: r.verse || null }); }
function quickWord(q) { quickReset(); openSearch(q); }
$('quickInput').oninput = quickSuggest;
$('quickInput').onfocus = quickSuggest;
$('quickInput').onblur = () => setTimeout(() => { if (document.activeElement !== $('quickInput') && !$('quickInput').value.trim()) $('quickSuggest').hidden = true; }, 200);
$('quickSuggest').onpointerdown = e => { if (e.target.closest('button')) e.preventDefault(); }; // 누르는 동안 칸이 닫히지 않게
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('quickSuggest').hidden) quickReset(); });
$('quickFind').onsubmit = e => {
  e.preventDefault();
  const q = $('quickInput').value.trim();
  if (!q) return;
  const [r] = parseRef(q);
  if (r) quickGo(r, true); else quickWord(q);
};
$('quickPar').onchange = e => {
  const versions = [state.versions[0], e.target.value].filter(Boolean);
  if (lendBeside(versions)) update({}, true); else update({ versions }, true);
};
$('fontDown').onclick = () => update({ size: Math.max(0, state.size - 1) });
$('fontUp').onclick = () => update({ size: Math.min(SIZES.length - 1, state.size + 1) });
document.addEventListener('marks', paintMarks);
$('openSettings').onclick = openSettings;
// 읽기 화면은 위쪽 막대가 없으므로 앞뒤 장 줄의 톱니바퀴가 같은 설정 창(과 그 안의 연결)을 엽니다. 창은 겹쳐 열려 읽던 자리는 그대로입니다
// 구버전 화면(HTML)이 저장돼 있어도 읽기 화면이 비지 않게, 없는 버튼은 건너뜁니다 (P0 252)
if ($('openSettingsRead')) $('openSettingsRead').onclick = () => $('openSettings').click();
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
// 읽기 ↔ 필기 전환: 지금 화면에 보이던 절을 기억했다가 바뀐 화면에서 같은 절로 갑니다 (장은 그대로)
let carryVerse = 0;
const viewRows = () => [...document.querySelectorAll(inkOn() ? '#inkPage .iv[data-v]' : '#text .verse[data-v]')].map(n => {
  const r = n.getBoundingClientRect(); return { v: +n.dataset.v, top: r.top, bottom: r.bottom };
});
const viewLine = () => anchorLine(document.querySelector('header')?.offsetHeight || 0, innerHeight);
const viewVerse = () => anchorVerse(viewRows(), viewLine(), scrollY < 8);
const viewSpot = () => (isView('read') ? spotOf(viewRows(), viewLine(), scrollY < 8, Number(document.querySelector('#text .verse.flash, #inkPage .iv.flash')?.dataset.v || 0), innerHeight) : null);
$('inkToggle').onclick = () => { carryVerse = viewVerse(); setInk(!inkOn()); };
document.addEventListener('inkmode', () => { const v = carryVerse; carryVerse = 0; renderUI(); paintMarks(); renderText(v || undefined); });
$('readMark').onclick = () => {
  if (readOn(state, state, today())) {
    if (!confirm(t('readUndoAsk'))) return;
    clearTimeout(endTimer); shownAt = 0; // 끝까지 머물러도 다시 저절로 체크하지 않게
    if (unmarkRead(state, state, today())) { save(); paintMarks(); toast(t('readUndone')); }
    return;
  }
  readChapter();
};
for (const d of document.querySelectorAll('dialog:not(#noteDlg):not(#memoDlg):not(#qDlg):not(#fbDlg):not(#pqDlg):not(#tourDlg)')) d.addEventListener('click', e => { if (e.target === d) d.close(); });
initFinder(go);
initToday(go, DEMO ? null : church => update({ church }, false));
initGuide(go);
initSearch(go);
initPlanner(go);
initStudy(go, { canAsk: askEnabled, askPastor: (text, passage) => openPastor('ask', { text, passage }) });
initPane(editNote);
initInk(go, paintStudy);
initSettings(update);
initFeedback(() => ({ user, auth }), () => auth?.login().catch(() => renderAuth('loginFail')));
initPastor(() => ({ user, auth }), () => auth?.login().catch(() => renderAuth('loginFail')), enablePastorPush, church => update({ church }, false));
initShared(() => ({ user, auth }), () => auth?.login().catch(() => renderAuth('loginFail')), go, () => { if (isView('today')) renderToday(); });
initTovAdmin(() => ({ user, auth }));
setTovRemote(() => (user && auth ? { api: auth.tovApi, user } : null));

// 로그인했을 때만 설정·책갈피·읽던 곳을 계정에 저장
// 다른 기기에서 그 사이 고쳤으면(계정 쪽 updatedAt 이 마지막으로 본 것보다 새것) 먼저 합친 뒤 올립니다.
// (열어 둔 채 오래된 기기가 새 기록을 덮어써 읽기표 등이 사라지던 문제)
let synced = false, pushTimer = 0, seenAt = 0;
async function pullMerge() {
  const remote = await auth.pull(user.uid);
  if (!remote || !(remote.updatedAt > seenAt)) return false;
  adopt(clean(mergeRemote(ownState(), remote)));
  seenAt = remote.updatedAt;
  save({ touch: false });
  renderUI();
  refreshVerseCounts();
  if (isView('progress')) renderPlanner();
  return true;
}
const push = async () => {
  const u = user;
  try {
    await pullMerge();
    if (user !== u) return;
    await auth.push(u.uid, { ...ownState() });
    seenAt = Math.max(seenAt, state.updatedAt);
  } catch { renderAuth('syncFail'); }
};
// 앱으로 돌아왔을 때 다른 기기의 기록을 받아 합칩니다
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && synced && user && auth) { pullMerge().catch(() => {}); syncQuestions(user.uid, auth.questionsApi(user.uid)).catch(() => {}); }
  if (document.visibilityState === 'hidden' && synced && pushTimer) { clearTimeout(pushTimer); pushTimer = 0; push(); }
});
onSave(() => {
  if (!synced) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, 2000);
});
// 구절마다 형광펜을 칠한 사람 수: 로그인했고, 안내를 봤고, 끄지 않았을 때만
const notice = $('countNotice'); // 저장본으로 열린 옛 화면에는 없을 수 있습니다
async function refreshVerseCounts() {
  if (!notice) return;
  const u = user, ready = Boolean(u && auth && synced);
  if (!ready || state.verseCount === false) notice.hidden = true;
  else if (state.verseCount === null) { notice.hidden = false; watchNotice(); }
  if (!ready || !state.verseCount) { setVerseCounts(null); return; }
  const counts = await loadCounts(auth.verseCounts);
  if (user === u && state.verseCount) setVerseCounts(counts);
}
if (notice) {
  $('countOk').onclick = () => update(chooseCount(state, true), false);
  $('countOff').onclick = () => update(chooseCount(state, false), false);
}
// 안내 전체가 다른 창에 가리지 않고 1.5초 보인 뒤부터 함께 셉니다. 안내 글은 단추를 누를 때까지 그대로 둡니다
let noticeTimer = 0;
function noticeInView() {
  if (notice.hidden || document.visibilityState !== 'visible') return false;
  const r = notice.getBoundingClientRect(), x = r.left + r.width / 2;
  return r.height > 0 && [r.top + 4, r.top + r.height / 2, r.bottom - 4].every(y => notice.contains(document.elementFromPoint(x, y)));
}
function watchNotice() {
  if (noticeTimer) return;
  let seen = 0;
  noticeTimer = setInterval(() => {
    if (notice.hidden || state.verseCount !== null) { clearInterval(noticeTimer); noticeTimer = 0; return; }
    seen = noticeInView() ? seen + 1 : 0;
    if (seen < 4) return;
    clearInterval(noticeTimer); noticeTimer = 0;
    Object.assign(state, AUTO_ON);
    save();
    refreshVerseCounts();
  }, 500);
}
async function signedIn(u) {
  user = u; synced = false; clearTimeout(pushTimer); renderAuth();
  refreshFeedback();
  refreshPastor();
  refreshShared();
  refreshTovAdmin();
  loadTovIndex().then(changed => { if (changed) holdPlace(paintStudy); }).catch(() => {});
  if (u && !DEMO && u.uid !== OWNER_UID) autoRequestTov(churchOf(state.church)?.name?.ko, askTovJoin).catch(() => {});
  if (!u) { refreshVerseCounts(); setChurchCounter(null); stopSync(); stopQuestionSync(); flushInk(); setInkRemote(null); return; }
  try {
    const remote = await auth.pull(u.uid);
    if (user !== u) return;
    // 받는 동안 이미 읽고 있던 자리: 링크로 연 절(교회 소식 암송 말씀 등)이 다시 그리면서 1절로 돌아가지 않게
    const place = { book: state.book, chapter: state.chapter, verse: state.verse }, spot = viewSpot(), drawn = viewRows().length > 0;
    adopt(clean(reconcile(ownState(), remote, u.uid)));
    if (linkedPassage) Object.assign(state, place);
    const same = state.book === place.book && state.chapter === place.chapter;
    const back = !isView('read') ? null : same && drawn ? spot : state.verse > 1 ? state.verse : null;
    const at = { book: state.book, chapter: state.chapter };
    seenAt = remote?.updatedAt || 0;
    save({ touch: false });
    renderUI(); renderText(back);
    refreshPastor(); // 계정의 교회 설정을 받은 뒤 단추 다시 보기
    await push();
    synced = true;
    syncNotes(u.uid, auth.notesApi(u.uid)).catch(() => renderAuth('syncFail'));
    syncQuestions(u.uid, auth.questionsApi(u.uid)).catch(() => renderAuth('syncFail'));
    setInkRemote(auth.inkApi(u.uid));
    if (inkOn()) { // 올리는 동안 장이나 화면을 옮겼을 수 있으니, 종이가 떠 있으면 지금 자리만 따릅니다
      const stay = isView('read') && !viewRows().length && state.book === at.book && state.chapter === at.chapter;
      renderText(viewSpot() || (stay ? back : null));
    }
    setChurchCounter(auth.count);
    refreshVerseCounts();
    joinChurch();
  } catch { renderAuth(navigator.onLine ? 'syncFail' : 'offlineWait'); }
}

// 인터넷이 끊겨도 읽기·기록·필기는 이 기기에서 그대로 됩니다. 다시 연결되면 계정과 맞춥니다.
function renderOffline() {
  $('offlineBadge').hidden = navigator.onLine;
  if (!navigator.onLine && user) renderAuth('offlineWait');
}
addEventListener('offline', renderOffline);
addEventListener('online', () => {
  renderOffline();
  if (!user || !auth || DEMO) return;
  if (!synced) { signedIn(user); return; } // 끊긴 채 앱을 열었으면 처음 로그인처럼 합치기
  renderAuth();
  push();
  syncNotes(user.uid, auth.notesApi(user.uid)).catch(() => {});
  syncQuestions(user.uid, auth.questionsApi(user.uid)).catch(() => {});
  pushPending();
  saveBibleForOffline();
});
renderOffline();

// 고른 번역 전체를 조용히 받아 둡니다 (한 번역 약 4MB, 한 번만). 데이터 절약 모드면 하지 않습니다.
async function saveBibleForOffline() {
  if (DEMO || !navigator.onLine || navigator.connection?.saveData || !('caches' in self)) return;
  for (const v of ownState().versions || []) {
    const k = 'dailybible.saved.' + v;
    if (localStorage.getItem(k)) continue;
    try { await saveAll(v); localStorage.setItem(k, '1'); } catch { return; }
  }
}
setTimeout(saveBibleForOffline, 8000);

if (DEMO) { // 체험 모드: 예시 데이터, 로그인·계정 저장 없음
  $('demoBar').hidden = false;
  document.documentElement.classList.add('is-demo');
  const real = location.origin + location.pathname; // 원본 주소 (체험 표시 없이)
  for (const id of ['demoReal', 'demoUrl']) $(id).href = real;
  $('demoUrl').textContent = real.replace(/^https?:\/\//, '');
  $('demoReal').onclick = e => { e.preventDefault(); leaveDemo(); };
  $('demoLeave').onclick = leaveDemo;
  if (!demoSeeded()) { const { seedDemo } = await import('./demo.js'); await seedDemo(); }
}
const linkedVersion = versionFromSearch(location.search);
const linkedPassage = passageFromSearch(location.search);
if (linkedPassage) Object.assign(state, linkedPassage);
if (linkedVersion && !DEMO) lendVersion(linkedVersion);
showView(linkedPassage ? 'read' : new URLSearchParams(location.search).get('view') || 'today');
renderUI();
renderText(state.verse > 1 ? state.verse : null);
initHelp();
// 교회 소식 「매일 성경도 홈 화면에 추가」 → ?add=home: 설정을 열고 홈 화면 추가 안내를 바로 보여 줍니다
if (new URLSearchParams(location.search).get('add') === 'home') {
  const u = new URL(location.href); u.searchParams.delete('add'); history.replaceState(null, '', u.pathname + u.search + u.hash);
  const showInstall = () => { openSettings(); $('install').click(); };
  // 처음 온 사람에게 둘러보기가 먼저 열려 있으면, 그것을 닫은 뒤에 보여 줍니다
  setTimeout(() => { if ($('tourDlg').open) $('tourDlg').addEventListener('close', () => setTimeout(showInstall, 200), { once: true }); else showInstall(); }, 300);
}
if (DEMO) renderAuth();
else initAuth(signedIn).then(a => {
  if (!a) return;
  auth = a;
  a.listen();
  renderAuth();
  $('login').onclick = () => (user ? auth.logout() : auth.login()).catch(() => renderAuth('loginFail'));
}).catch(() => renderAuth('loginFail'));
// 새 버전: 앱을 다시 볼 때마다 확인하고, 받아지면 아래에 「새 버전 · 새로고침」 띠를 띄웁니다.
//  화면을 떠나 있는 동안(쓰는 중인 창이 없으면)에는 조용히 새로 불러 둡니다.
if ('serviceWorker' in navigator) {
  const had = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    let checkedAt = 0;
    const check = () => {
      if (Date.now() - checkedAt < 15000) return;
      checkedAt = Date.now();
      reg.update().catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    setInterval(check, 5 * 60e3);
  });
  let ready = false;
  const busy = () => Boolean(document.querySelector('dialog[open]'));
  const reload = () => {
    const url = new URL(location.href);
    url.searchParams.set('updated', Date.now().toString(36));
    location.replace(url.href);
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had || ready) return;
    ready = true;
    if (document.hidden && !busy()) return reload();
    document.addEventListener('visibilitychange', () => { if (document.hidden && !busy()) reload(); });
    const bar = el('div', { class: 'upd-bar', role: 'status' },
      el('span', { class: 'upd-ic' }, icon('sparkle', 16)), el('span', { class: 'upd-txt' }, t('updReady')),
      el('button', { type: 'button', class: 'upd-go', onclick: reload }, icon('refresh', 15), t('updReload')),
      el('button', { type: 'button', class: 'upd-x', 'aria-label': t('close'), onclick: () => bar.remove() }, icon('close', 15)));
    document.body.append(bar);
  });
}
