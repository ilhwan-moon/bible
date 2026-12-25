// 설교 모드: 노트를 쓰는 창 안에 성경 창을 함께 띄웁니다.
//  넓은 화면(700px 이상)은 왼쪽 성경 · 오른쪽 노트, 휴대폰은 노트 아래에서 올라오는 창(위 손잡이를 끌어 높이 조절).
//  성경 창의 위치(책·장)와 노트의 커서는 각각 따로 기억합니다.
import { $, el } from './dom.js';
import { BOOKS } from './books.js';
import { icon } from './icons.js';
import { VERSIONS, loadBook } from './data.js';
import { findRefs, parseRef, verseRef } from './ref.js';
import { bookName, state, t } from './store.js';
import { addressText, insertHtml, isListHead, LIST_HEAD, pushRecent, quickFind, recentSpeakers, refsInText, verseRanges } from './sermon-logic.js';

const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const POS = 'dailybible.sermonPos', RECENT = 'dailybible.sermonRecent', HEIGHT = 'dailybible.sermonHeight';
export const WIDE_NOTE = '(min-width: 700px)';
const PHONE_TOUCH = '(max-width: 699px) and (pointer: coarse)';
const AUTOSAVE_MS = 5000;

let deps = null, pos = null, sel = new Set(), mode = 'verses', verses = [], seq = 0, wake = null, autoTimer = 0, firstVerse = null, recent = [];
const open = () => $('noteDlg').classList.contains('sermon-on');
const bk = r => bookName(r.book);
const short = b => (state.lang === 'ko' ? BOOKS[b][4] : bookName(b)).slice(0, 8);
const ver = () => (VERSIONS[pos?.v] ? pos.v : state.versions[0]);

/** deps: { rich, editing(), commit(auto), renderStatus(), addRef(ref), passage(), notes, toast, rangeLabel } */
export function initSermon(d) {
  deps = d;
  const host = $('sermonPane');
  host.append(
    el('div', { class: 'sp-grip', role: 'separator', 'aria-label': t('spHeight'), tabindex: '0' }, el('span')),
    el('div', { class: 'sp-top' },
      el('input', { id: 'spFind', type: 'search', autocomplete: 'off', enterkeyhint: 'go', placeholder: t('spFindPh'), 'aria-label': t('spFind') }),
      el('select', { id: 'spVer', 'aria-label': t('spVersion') }),
      el('button', { type: 'button', id: 'spClose', class: 'sp-x', 'aria-label': t('spClose') }, icon('close', 20))),
    el('div', { id: 'spChips', class: 'sp-chips' }),
    el('div', { id: 'spNav', class: 'sp-nav' }),
    el('div', { id: 'spBody', class: 'sp-body' }),
    el('div', { id: 'spSuggest', class: 'sp-suggest', hidden: true }),
    el('div', { class: 'sp-act' },
      el('span', { id: 'spSel', class: 'sp-sel' }),
      el('div', { class: 'sp-btns' },
        el('button', { type: 'button', id: 'spInsert', class: 'primary' }, icon('plus', 20), t('spInsert')),
        el('button', { type: 'button', id: 'spAddr' }, t('spAddr')),
        el('button', { type: 'button', id: 'spList', class: 'ghost' }, t('spList')))));
  // 버튼을 눌러도 노트의 커서·키보드가 풀리지 않게 (입력칸은 제외)
  host.addEventListener('mousedown', e => { if (!e.target.closest('input,select')) e.preventDefault(); });
  $('spVer').onchange = e => { pos.v = e.target.value; load(null, true, sel); };
  $('spClose').onclick = close;
  // 휴대폰에서 글을 쓰느라 내려 둔 성경 창은 닫지 않고 다시 올림
  $('sermonBtn').onclick = () => (!open() ? openPane() : host.classList.contains('down') ? raise() : close());
  $('spInsert').onclick = () => put(false);
  $('spAddr').onclick = () => put(true);
  $('spList').onclick = refreshList;
  const find = $('spFind');
  find.oninput = () => showFind(find.value, false);
  find.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); showFind(find.value, true); } };
  dragHeight(host.querySelector('.sp-grip'));
  // 노트 글 속 주소(손으로 쓴 것 포함): 누르면 성경 창에서 열기, 밑줄 표시
  const ed = $('noteBody');
  ed.addEventListener('click', e => { if (open()) tapAddress(e); });
  ed.addEventListener('input', () => { clearTimeout(markTimer); markTimer = setTimeout(markAddresses, 300); });
  // 휴대폰: 글을 쓰는 동안(키보드가 올라온 동안)은 성경 창을 내려 둠
  ed.addEventListener('focusin', () => { if (open() && matchMedia(PHONE_TOUCH).matches) host.classList.add('down'); });
  $('noteTitle').addEventListener('focusin', () => { if (open() && matchMedia(PHONE_TOUCH).matches) host.classList.add('down'); });
  document.addEventListener('visibilitychange', () => { if (open() && document.visibilityState === 'visible') keepAwake(); });
  addEventListener('online', () => { if (open()) deps.renderStatus(); });
  addEventListener('offline', () => { if (open()) deps.renderStatus(); });
  $('noteDlg').addEventListener('close', close);
}
let markTimer = 0;

export const isOpen = open;

// ── 열기·닫기
export function openPane(ref, { pick = true } = {}) {
  const dlg = $('noteDlg'), host = $('sermonPane');
  if (!dlg.open) return;
  const e = deps.editing(), first = e.refs.find(r => r.chapter);
  pos ||= lsGet(POS, null);
  const p = deps.passage();
  const start = ref || (pos && !first ? pos : first ? { book: first.book, chapter: first.chapter, verse: first.verse, to: first.to } : p ? { book: p.book, chapter: p.chapter } : { book: 42, chapter: 1 });
  recent = lsGet(RECENT, []);
  pos = { ...(pos || {}), v: pos?.v && VERSIONS[pos.v] ? pos.v : state.versions[0], book: start.book, chapter: start.chapter };
  host.hidden = false;
  host.classList.remove('down');
  dlg.classList.add('sermon-on');
  host.style.setProperty('--sp-h', (lsGet(HEIGHT, 0) || Math.round(innerHeight * 0.48)) + 'px');
  dlg.style.setProperty('--sp-h', host.style.getPropertyValue('--sp-h'));
  const versions = Object.entries(VERSIONS).map(([k, v]) => el('option', { value: k }, v.short));
  $('spVer').replaceChildren(...versions);
  $('spVer').value = pos.v;
  sel = new Set(); mode = 'verses'; firstVerse = null;
  renderChips();
  load(start.verse ? { verse: start.verse, to: start.to } : null, pick);
  renderSuggest();
  keepAwake();
  clearInterval(autoTimer);
  autoTimer = setInterval(autoSave, AUTOSAVE_MS);
  markAddresses();
  $('sermonBtn').setAttribute('aria-pressed', 'true');
}
export function close() {
  const dlg = $('noteDlg'), host = $('sermonPane');
  ++seq;
  clearInterval(autoTimer); autoTimer = 0;
  dlg.classList.remove('sermon-on');
  host.hidden = true; host.classList.remove('down');
  dlg.style.removeProperty('--sp-h');
  $('sermonBtn')?.setAttribute('aria-pressed', 'false');
  wake?.release?.().catch(() => {}); wake = null;
  globalThis.CSS?.highlights?.delete('sermon-ref');
}
/** 새 노트를 열 때 한 번: 설교 노트는 넓은 화면이면 성경을 바로 함께 띄움 */
export function onEditorOpen(nb, fresh) {
  close();
  if (nb === 'sermon' && fresh && matchMedia(WIDE_NOTE).matches) openPane();
}
/** 노트의 주소·도구 막대 「말씀」: 성경 창에서 그 구절 열기 */
export function show(ref) {
  if (!open()) openPane(ref);
  else { pos.book = ref.book; pos.chapter = ref.chapter; $('sermonPane').classList.remove('down'); load(ref.verse ? { verse: ref.verse, to: ref.to } : null); }
  remember(ref);
}
/** 읽던 곳에서 노트 이어 쓰기: 그 장을 성경 창에 띄움 (이미 넣은 구절은 고르지 않고 그 자리로만). down: 휴대폰은 내려 두고 글부터 */
export function openAt(ref, { down = false } = {}) {
  if (!$('noteDlg').open || !ref) return;
  openPane(ref, { pick: false });
  if (down) $('sermonPane').classList.add('down');
}
export const focusFind = () => { $('sermonPane').classList.remove('down'); if (document.activeElement === $('noteBody')) $('noteBody').blur(); };
function raise() { const a = document.activeElement; if (a === $('noteBody') || a === $('noteTitle')) a.blur(); $('sermonPane').classList.remove('down'); }

async function keepAwake() {
  try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener?.('release', () => { wake = null; }); } } catch { wake = null; }
}

// ── 자동 저장: 몇 초마다, 바뀐 것이 있을 때만
function autoSave() {
  if (!$('noteDlg').open) return;
  deps.commit(true);
}

// ── 높이 끌기 (휴대폰)
function dragHeight(grip) {
  let y0 = 0, h0 = 0;
  const set = h => {
    const v = Math.round(Math.min(innerHeight * 0.85, Math.max(120, h)));
    $('sermonPane').style.setProperty('--sp-h', v + 'px'); $('noteDlg').style.setProperty('--sp-h', v + 'px'); return v;
  };
  grip.onpointerdown = e => { y0 = e.clientY; h0 = $('sermonPane').offsetHeight; grip.setPointerCapture(e.pointerId); };
  grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId)) set(h0 + (y0 - e.clientY)); };
  grip.onpointerup = e => { if (grip.hasPointerCapture(e.pointerId)) { grip.releasePointerCapture(e.pointerId); lsSet(HEIGHT, $('sermonPane').offsetHeight); } };
  grip.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); lsSet(HEIGHT, set($('sermonPane').offsetHeight + (e.key === 'ArrowUp' ? 40 : -40))); } };
}

// ── 성경 보기
const savePos = () => lsSet(POS, { v: pos.v, book: pos.book, chapter: pos.chapter });
async function load(mark, pick = true, selection = []) {
  const mine = ++seq;
  const { book, chapter } = pos;
  const version = ver();
  savePos();
  mode = 'verses';
  verses = [];
  sel = new Set(selection);
  renderNav();
  renderSelection();
  $('spBody').replaceChildren(el('p', { class: 'small' }, '…'));
  const chapters = await loadBook(version, book).catch(() => []);
  if (mine !== seq) return;
  verses = chapters?.[chapter - 1] || [];
  for (const n of sel) if (n > verses.length) sel.delete(n);
  if (mark?.verse && pick) for (let n = mark.verse; n <= Math.min(mark.to || mark.verse, verses.length, mark.verse + 29); n++) sel.add(n);
  renderBody(mark?.verse);
}
function chooseBook(book) {
  ++seq;
  pos.book = book;
  pos.chapter = 1;
  verses = [];
  sel.clear();
  mode = 'chapters';
  renderSelection();
  renderBody();
}
function renderBody(scrollTo) {
  const body = $('spBody');
  renderNav();
  if (mode === 'books') {
    body.replaceChildren(el('div', { class: 'sp-grid books' }, ...BOOKS.map((b, i) => el('button', { type: 'button', class: i === pos.book ? 'on' : '', onclick: () => chooseBook(i) }, short(i)))));
    return;
  }
  if (mode === 'chapters') {
    body.replaceChildren(el('div', { class: 'sp-grid' }, ...Array.from({ length: BOOKS[pos.book][3] }, (_, i) => el('button', { type: 'button', class: i + 1 === pos.chapter ? 'on' : '', onclick: () => { pos.chapter = i + 1; load(); mode = 'vgrid'; } }, String(i + 1)))));
    return;
  }
  if (mode === 'vgrid') {
    // 절 번호 고르기: 누르면 그 절로 가서 고른 상태로 (권 → 장 → 절, 세 번 누름)
    body.replaceChildren(el('div', { class: 'sp-grid' }, ...verses.map((_, i) => el('button', { type: 'button', onclick: () => { mode = 'verses'; sel = new Set([i + 1]); renderBody(i + 1); remember({ book: pos.book, chapter: pos.chapter, verse: i + 1 }); } }, String(i + 1)))));
    return;
  }
  if (!verses.length) { body.replaceChildren(el('p', { class: 'small' }, t('spNone'))); renderSelection(); return; }
  body.replaceChildren(...verses.map((txt, i) => el('div', { class: 'sp-v' + (sel.has(i + 1) ? ' on' : ''), 'data-v': i + 1, role: 'button', tabindex: '0', 'aria-pressed': sel.has(i + 1) ? 'true' : 'false',
    onclick: () => { if (String(getSelection())) return; toggle(i + 1); },
    onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(i + 1); } } },
    el('b', {}, String(i + 1)), el('span', { lang: VERSIONS[ver()].lang }, txt))));
  renderSelection();
  if (scrollTo) body.querySelector(`[data-v="${scrollTo}"]`)?.scrollIntoView({ block: 'start' }); else body.scrollTop = 0;
}
function toggle(n) {
  sel.has(n) ? sel.delete(n) : sel.add(n);
  const row = $('spBody').querySelector(`[data-v="${n}"]`);
  row?.classList.toggle('on', sel.has(n)); row?.setAttribute('aria-pressed', sel.has(n) ? 'true' : 'false');
  renderSelection();
}
function labelOfSel() { return verseRanges([...sel]).map(r => addressText(bk(pos), pos.chapter, r)).join(', '); }
function renderSelection() {
  const n = verses.length ? sel.size : 0;
  $('spSel').textContent = n ? labelOfSel() : t('spPick');
  for (const id of ['spInsert', 'spAddr']) $(id).disabled = !n;
}
function renderNav() {
  const nav = $('spNav'), b = (label, m) => el('button', { type: 'button', class: 'sp-nb' + (mode === m ? ' on' : ''), onclick: () => { mode = mode === m ? 'verses' : m; renderBody(); } }, label);
  nav.replaceChildren(
    b(bookName(pos.book), 'books'),
    b(state.lang === 'ko' ? `${pos.chapter}${pos.book === 18 ? '편' : '장'}` : String(pos.chapter), 'chapters'),
    b(t('spVerseGo'), 'vgrid'),
    el('button', { type: 'button', class: 'sp-step', 'aria-label': t('spPrev'), onclick: () => step(-1) }, '‹'),
    el('button', { type: 'button', class: 'sp-step', 'aria-label': t('spNext'), onclick: () => step(1) }, '›'));
}
function step(d) {
  let { book, chapter } = pos;
  chapter += d;
  if (chapter < 1) { if (book === 0) return; book--; chapter = BOOKS[book][3]; }
  else if (chapter > BOOKS[pos.book][3]) { if (book === 65) return; book++; chapter = 1; }
  pos.book = book; pos.chapter = chapter; load();
}

// ── 빠른 찾기 + 최근 구절
function remember(r) { recent = pushRecent(recent, r); lsSet(RECENT, recent); renderChips(); }
function renderChips() {
  $('spChips').replaceChildren(...recent.map(r => el('button', { type: 'button', class: 'chip', onclick: () => { show(r); } }, deps.rangeLabel(r))));
  $('spChips').hidden = !recent.length;
}
function showFind(q, go) {
  const r = quickFind(q, { verseRef, parseRef }), chips = $('spChips');
  if (!q.trim()) { renderChips(); return; }
  if (!r) { chips.hidden = false; chips.replaceChildren(el('span', { class: 'small' }, t('spFindNone'))); return; }
  if (r.ref) {
    if (go) { $('spFind').value = ''; show(r.ref); renderChips(); return; }
    chips.hidden = false;
    chips.replaceChildren(el('button', { type: 'button', class: 'chip on', onclick: () => { $('spFind').value = ''; show(r.ref); } }, '→ ' + deps.rangeLabel(r.ref)));
    return;
  }
  const pick = b => () => { $('spFind').value = ''; $('sermonPane').classList.remove('down'); chooseBook(b); renderChips(); };
  if (go && r.books.length === 1) { pick(r.books[0])(); return; }
  chips.hidden = false;
  chips.replaceChildren(...r.books.slice(0, 8).map(b => el('button', { type: 'button', class: 'chip', onclick: pick(b) }, bookName(b))));
}

// ── 노트에 넣기
function put(addrOnly) {
  if (!verses.length || !sel.size) return;
  const ranges = verseRanges([...sel]);
  const html = insertHtml({ bookLabel: bk(pos), chapter: pos.chapter, ranges, verses, version: VERSIONS[ver()].short, addrOnly });
  deps.rich.insertHtml(html);
  const first = { book: pos.book, chapter: pos.chapter, verse: ranges[0].verse, ...(ranges[0].to ? { to: ranges[0].to } : {}) };
  firstVerse ||= first;
  for (const r of ranges) remember({ book: pos.book, chapter: pos.chapter, verse: r.verse, ...(r.to ? { to: r.to } : {}) });
  deps.toast(t(addrOnly ? 'spAddrDone' : 'spInsertDone'));
  sel = new Set(); renderBody();
  renderSuggest();
  markAddresses();
  if (matchMedia(PHONE_TOUCH).matches) $('sermonPane').classList.add('down'); // 글 쓰러 돌아감
}

// ── 설교 노트 양식 채우기 제안: 본문 칸·설교자
function renderSuggest() {
  const box = $('spSuggest'), e = deps.editing(), chips = [];
  const linked = r => e.refs.some(x => x.book === r.book && x.chapter === r.chapter && (x.verse || null) === (r.verse || null) && (x.to || null) === (r.to || null));
  if (firstVerse && !linked(firstVerse))
    chips.push(el('button', { type: 'button', class: 'chip', onclick: () => { deps.addRef({ ...firstVerse }); if (!$('noteTitle').value.trim() && e.nb === 'sermon') $('noteTitle').value = deps.rangeLabel(firstVerse); renderSuggest(); } }, icon('link', 14), fillText(t('spAsText'), { r: deps.rangeLabel(firstVerse) })));
  if (e.nb === 'sermon') {
    const empty = speakerLine();
    if (empty) for (const s of recentSpeakers(deps.notes)) chips.push(el('button', { type: 'button', class: 'chip', onclick: () => { fillSpeaker(s); renderSuggest(); } }, fillText(t('spSpeaker'), { s })));
  }
  box.hidden = !chips.length;
  box.replaceChildren(...chips);
}
const fillText = (s, v) => Object.entries(v).reduce((x, [k, y]) => x.replaceAll(`{${k}}`, y), s);
const SPEAKER = /^\s*(설교자|Preacher|Predicador)\s*[:：]\s*$/i;
const lineEls = () => [...$('noteBody').children];
function speakerLine() { return lineEls().find(c => SPEAKER.test(c.textContent)); }
function fillSpeaker(name) { const l = speakerLine(); if (l) { l.textContent = `${l.textContent.replace(/[:：]\s*$/, '')}: ${name}`; $('noteBody').dispatchEvent(new Event('input', { bubbles: true })); } }

// ── 「이 설교에 나온 구절」 목록 (노트 끝에 다시 만듦)
const plainLine = node => node.tagName === 'DIV' && !node.hasAttributes()
  && node.childNodes.length === 1 && node.firstChild.nodeType === 3 ? node.textContent : '';

function generatedVerseLine(line) {
  if (!line.startsWith('- ')) return false;
  const label = line.slice(2);
  const to = Number(/–(\d+)절?$/.exec(label)?.[1]);
  return parseRef(label).some(ref => ref.chapter && Object.keys(LIST_HEAD).some(lang =>
    deps.rangeLabel(to ? { ...ref, to } : ref, lang) === label));
}

export function refreshList(silent) {
  const ed = $('noteBody');
  const nodes = [...ed.childNodes], old = [], prose = [];
  let inList = false;
  for (const node of nodes) {
    const line = plainLine(node);
    // 구형 목록은 제목과 바로 다음의 자동 생성 구절만 지웁니다.
    inList = isListHead(line) || (inList && generatedVerseLine(line));
    (inList ? old : prose).push(node);
  }
  const refs = refsInText(prose.map(node => node.textContent).join('\n'));
  const lines = refs.length
    ? ['■ ' + (LIST_HEAD[state.lang] || LIST_HEAD.ko), ...refs.map(ref => '- ' + deps.rangeLabel(ref))]
    : [];
  const atEnd = old.every((node, i) => node === nodes[nodes.length - old.length + i]);
  if (atEnd && old.length === lines.length && old.every((node, i) => node.textContent === lines[i])) {
    if (silent !== true) deps.toast(t('spListNone'));
    return;
  }
  for (const node of old) node.remove();
  ed.append(...lines.map(line => el('div', {}, line)));
  ed.dispatchEvent(new Event('input', { bubbles: true }));
  if (silent !== true) deps.toast(t('spListDone'));
}

// ── 노트 글 속 주소: 밑줄(CSS Highlight) + 누르면 성경 창에서 열기
function markAddresses() {
  if (!globalThis.CSS?.highlights || !globalThis.Highlight) return;
  if (!open()) { CSS.highlights.delete('sermon-ref'); return; }
  const ranges = [], walk = document.createTreeWalker($('noteBody'), NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    for (const f of findRefs(n.nodeValue)) { const r = new Range(); r.setStart(n, f.start); r.setEnd(n, f.end); ranges.push(r); }
  }
  CSS.highlights.set('sermon-ref', new Highlight(...ranges));
}
function tapAddress(e) {
  const s = getSelection();
  if (!s.rangeCount || !s.isCollapsed || s.anchorNode?.nodeType !== 3) return;
  const at = s.anchorOffset, hit = findRefs(s.anchorNode.nodeValue).find(f => at >= f.start && at <= f.end);
  if (hit) show(hit.ref);
}
