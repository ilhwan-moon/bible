import { syncPane } from './sidepane.js';
import * as sermon from './sermon-mode.js';
import { lastLine, newRefs, pickNotes, resumable } from './note-pick.js';
import { insertHtml as quoteHtml, isListHead } from './sermon-logic.js';
// 절 고르기 막대(형광펜·아이콘·책갈피·복사·공유·말씀 이미지)와 노트 화면
import { VERSIONS, loadBook } from './data.js';
import { icon } from './icons.js';
import { $, el, options } from './dom.js';
import { convertMyHome, mergeImported } from './myhome.js';
import { initDict, openDict, renderWords } from './dict-ui.js';
import { initUnderstand, openUnderstand } from './understand-ui.js';
import { mergeWords } from './study.js';
import { deleteNote, notes, onNotes, putNote } from './notes-store.js';
import { setMyVerse } from './study.js';
import { today } from './plans.js';
import { findRefs, verseRef, parseRef } from './ref.js';
import { glossOf } from './study.js';
import { loadTovIndex, tovWordOf } from './tov-local.js';
import { carryActs, cleanActs, meetingText, newId } from './study.js';
import { actLine as actText, checkAct, composeForm, formTemplate, headKey, headName, isBlankLine, isForm, pruneForm, readForm, sectionText, summaryLine } from './form.js';
import { BODY_MAX, groupMarks, markDate, cleanTags, NOTE_SORTS, setArchived, groupNotes, noteGroups, noteViewDefault, sortNotes } from './study.js';
import { MEETING_TPLS, meetingTpl } from './meeting.js';
import { hasFormat, initRich, sanitizeHtml } from './rich.js';
import { HL_COLORS, ICONS, PRAY_STATUS, addPrayed, prayDays, prayTally, cleanFields, cleanPray, fieldsOf, iconName, listMarks, listNotes, nbStats, noteDay, prayStats, prayYear, setPrayStatus, tagKeys, marksIn, memosAt, noteLabel, notebooksOf, notesIn, rangesOf, segments, setMarks, setPart } from './study.js';
import { addBookmarks } from './bookmarks.js';
import { applyMemos, initMemo, openMemo } from './memo.js';
import { bookName, refLabel, save, state, t } from './store.js';
import { holdPlace, isView, showView, onView } from './views.js';
import { renderInkPane, renderReview } from './mine.js';
import { chapterQuestions, initQuestions, newQuestion, peek as peekQuestions, questionTag, renderQuestions } from './questions-ui.js';
import { initListBar, pickGroup, setListBar, COMPACT } from './listbar.js';
import { countOf } from './verse-counts.js';
import { periodName, periods, sinceDay, sinceMs } from './period.js';

let go = () => {};
let passage = null; // 지금 그린 장 { book, chapter, shown: [{ v, verses }] }
const sel = new Set();
let part = null; // 절 안의 몇 글자를 고른 때 { v, s, e, text }
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const nbName = nb => (/^(memo|sermon|qt|prayer|family|study|meeting)$/.test(nb) ? t('nb_' + nb) : nb);
// 노트북마다 아이콘·색 (직접 만든 노트북은 책갈피·회색)
const NB_STYLE = { memo: ['note', 'amber'], sermon: ['church', 'blue'], qt: ['sun', 'teal'], prayer: ['pray', 'purple'], family: ['home', 'green'], study: ['school', 'coral'], meeting: ['clipboard', 'indigo'] };
const nbStyle = nb => NB_STYLE[nb] || ['bookmark', 'gray'];
const nbIcon = (nb, size = 18) => el('span', { class: `nb-ico nb-${nbStyle(nb)[1]}` }, icon(nbStyle(nb)[0], size));
// 칸마다 아이콘

/** 「요한복음 3장 16–17절」 「John 3:16–17」 */
export function rangeLabel(r, lang = state.lang) {
  if (!r.to) return refLabel(r, lang);
  const base = refLabel({ book: r.book, chapter: r.chapter }, lang);
  return lang === 'ko' ? `${base} ${r.verse}–${r.to}절` : `${base}:${r.verse}–${r.to}`;
}
/** 글 속 「요 3:16」을 누르면 그 말씀으로 가는 링크로 (노트 카드·메모·미리보기) */
export function linkRefs(text) {
  const out = [], s = String(text || '');
  let at = 0;
  for (const f of findRefs(s)) {
    if (f.start > at) out.push(s.slice(at, f.start));
    out.push(el('a', { class: 'ref-link', href: '#', onclick: e => { e.preventDefault(); e.stopPropagation(); openRef(f.ref)(); } }, f.text));
    at = f.end;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}
/** 서식 있는 노트 보기: 걸러 낸 html + 글 속 말씀 링크 */
function richView(html) {
  const box = el('div', { class: 'peek-body rich-view' });
  box.innerHTML = sanitizeHtml(html);
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), texts = [];
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('a')) texts.push(walk.currentNode);
  for (const n of texts) { const parts = linkRefs(n.nodeValue); if (parts.length > 1 || typeof parts[0] !== 'string') n.replaceWith(...parts); }
  return box;
}
const selLabel = () => rangesOf(passage, sel).map((r, i) => (i ? (state.lang === 'ko' ? `${r.verse}${r.to ? '–' + r.to : ''}절` : `${r.verse}${r.to ? '–' + r.to : ''}`) : rangeLabel(r))).join(', ');
const verseText = v => passage?.shown[0]?.verses[v - 1] || '';
const selText = () => [...sel].sort((a, b) => a - b).map(v => (sel.size > 1 ? `${v} ` : '') + verseText(v)).join('\n');
const versionShort = () => VERSIONS[passage.shown[0].v].short;

// ── 토브성경 사전 낱말: 본문에 밑줄 대신 절 아래에 낱말 칩. 같은 낱말은 장에서 처음 나온 절에만
function tovRow(row, v, on, seenWords) {
  let box = row.querySelector('.tov-words');
  const words = [];
  if (on) for (const tok of verseText(v).split(/\s+/)) {
    const w = tok && tovWordOf(tok);
    if (w && !seenWords.has(w)) { seenWords.add(w); words.push(w); }
  }
  if (!words.length) { box?.remove(); return; }
  if (!box) { box = el('div', { class: 'tov-words' }); const tags = row.querySelector('.tags'); if (tags) tags.before(box); else row.append(box); }
  if (box.dataset.w === words.join('|')) return;
  box.dataset.w = words.join('|');
  box.replaceChildren(...words.map(w => el('button', { type: 'button', class: 'tov-chip', 'aria-label': w + ' 뜻 보기', onclick: e => {
    e.stopPropagation();
    openDict({ book: passage.book, chapter: passage.chapter, lang: 'ko', verses: [{ n: v, text: verseText(v) }], word: w });
  } }, w)));
}

// 구절마다 형광펜을 칠한 사람 수 (없거나 꺼 두었으면 null)
let counts = null;
export function setVerseCounts(next) {
  if (!counts && !next) return;
  counts = next;
  holdPlace(paintStudy);
  renderBar();
}
const peopleAt = v => countOf(counts, passage.book, passage.chapter, v);

// ── 본문에 표시 칠하기
export function paintStudy() {
  if (!passage) return;
  const marks = marksIn(state.hl, passage.book, passage.chapter);
  const noted = notesIn(notes, passage.book, passage.chapter);
  const asked = chapterQuestions(passage.book, passage.chapter);
  const ko = VERSIONS[passage.shown[0].v].lang === 'ko', gloss = ko ? glossMode() : 'off', seen = new Set(), tovSeen = new Set();
  // 낱말 표시를 바꿨으면 장 전체를 다시 (같은 낱말은 장에서 처음 한 번만 뜻을 위에)
  if ($('text').dataset.gloss !== gloss) { for (const t of $('text').querySelectorAll('.t[data-sig]')) delete t.dataset.sig; $('text').dataset.gloss = gloss; }
  for (const row of $('text').querySelectorAll('.verse')) {
    const v = Number(row.dataset.v), m = marks[v] || {};
    if (m.c) row.dataset.hl = m.c; else delete row.dataset.hl;
    row.classList.toggle('sel', sel.has(v) && !part);
    const first = row.querySelector('p:not(.parallel)'), people = peopleAt(v); // 숫자는 CSS 로 붙여 복사·글자 고르기에 섞이지 않게
    if (people) first.dataset.people = fill(t('vcBadge'), { n: people }); else if (first) delete first.dataset.people;
    const span = row.querySelector('p:not(.parallel) .t'), version = passage.shown[0].v;
    const mine = (m.p || []).filter(x => x[3] === version);
    const sig = JSON.stringify(mine) + gloss;
    if (span && span.dataset.sig !== sig) {
      span.replaceChildren(...segments(verseText(v), mine, version).flatMap(([txt, c]) => { const inner = glossNodes(txt, ko, seen); return c ? [el('mark', { class: `hl-${c}` }, inner)] : inner; }));
      span.dataset.sig = sig;
    }
    tovRow(row, v, ko && gloss !== 'off', tovSeen);
    const tags = row.querySelector('.tags');
    // 노트는 연결한 구절의 첫 절에 제목과 함께 (여러 절 노트는 그 범위 절에 옅은 줄)
    const list = noted[v] || [];
    const starts = list.filter(n => n.nb !== 'memo' && n.refs.some(r => r.book === passage.book && r.chapter === passage.chapter && r.verse === v));
    const memos = memosAt(notes, passage.book, passage.chapter, v);
    row.classList.toggle('noted', list.length > 0);
    tags.replaceChildren(...[
      questionTag(passage.book, passage.chapter, v, asked[v]),
      m.i ? el('span', { class: 'tag-icon', title: iconName(m.i, state.lang) }, m.i) : null,
      starts.length ? el('button', { type: 'button', class: 'tag-note', title: fill(t('fewerNotes'), { n: starts.length }), onclick: e => { e.stopPropagation(); peekNotes(starts, { book: passage.book, chapter: passage.chapter, verse: v }); } },
        el('span', {}, '📝'), el('span', { class: 'tag-note-title' }, noteLabel(starts[0], t('noteUntitled'))), starts.length > 1 ? el('b', {}, `+${starts.length - 1}`) : null) : null,
      // 메모는 읽을 때 바로 보이게 내용 그대로 (누르면 고치기)
      ...memos.map(n => el('button', { type: 'button', class: 'memo-box', onclick: e => { e.stopPropagation(); openMemo(n.refs, n); } },
        el('span', { class: 'memo-ref' }, icon('note', 14), ' ', n.refs.map(r => rangeLabel(r)).join(' · ')), el('span', { class: 'memo-text' }, ...linkRefs(n.body))))].filter(Boolean));
    tags.hidden = !tags.childElementCount;
  }
  $('chapterAsk').hidden = !asked[0];
  $('chapterAsk').textContent = `? ${t('qTab')} · ${asked[0]?.length || 0}`;
  const chapterNotes = noted[0] || [];
  $('chapterNotes').hidden = !chapterNotes.length;
  $('chapterNotes').textContent = `📝 ${fill(t('notesFor'), { ref: refLabel(passage) })} · ${chapterNotes.length}`;
  renderResume();
}

// ── 말씀 읽다가 기존 노트 이어 쓰기
const LAST = 'dailybible.lastNote';
const lastNote = () => { try { return JSON.parse(localStorage.getItem(LAST)) || null; } catch { return null; } };
const setLast = v => { try { localStorage.setItem(LAST, JSON.stringify(v)); } catch {} };
const here = () => (passage ? { book: passage.book, chapter: passage.chapter } : null);
/** 읽기 화면 위 「이어 쓰기」 칩: 최근 3일 안에 쓴 노트 (✕ 로 감춤) */
function renderResume() {
  const box = $('resumeNote');
  if (!box) return;
  const last = lastNote(), n = last?.hide ? null : resumable(notes, last);
  box.hidden = !n || $('noteDlg').open;
  if (!n) { box.replaceChildren(); return; }
  box.replaceChildren(
    el('button', { type: 'button', class: 'rn-go', onclick: () => continueNote(n, [], here()) },
      nbIcon(n.nb, 15), el('span', { class: 'rn-label' }, t('npResume')), el('b', { class: 'rn-title' }, noteLabel(n, t('noteUntitled')))),
    el('button', { type: 'button', class: 'rn-x', 'aria-label': t('npHide'), onclick: () => { setLast({ ...last, hide: true }); renderResume(); } }, icon('close', 14)));
}
// ── 읽기 화면에 노트 붙이기: 노트 창을 모달이 아닌 창으로 (넓은 화면은 오른쪽, 휴대폰은 아래)
//  읽기 화면(형광펜·메모·장 넘김)은 그대로 쓰고, 절을 고르면 「노트에 넣기」로 커서 자리에 인용이 들어갑니다.
const DOCK_H = 'dailybible.dockH', PHONE_DOCK = '(max-width: 699px)';
let docked = false, dockTimer = 0, dockSaved = false, caretBlock = null, autoSave = () => {};
export const isDocked = () => docked;
const dockH = () => { const v = Number(localStorage.getItem(DOCK_H)); return v >= 72 ? Math.min(v, innerHeight * 0.85) : Math.round(innerHeight * 0.46); };
function setDockH(h) {
  const v = Math.round(Math.min(innerHeight * 0.85, Math.max(72, h)));
  document.body.style.setProperty('--dock-h', v + 'px');
  $('noteDlg').classList.toggle('dock-min', v < 140);
  return v;
}
function setDock(on) {
  docked = on;
  const dlg = $('noteDlg');
  dlg.classList.toggle('docked', on);
  document.body.classList.toggle('note-docked', on);
  clearInterval(dockTimer);
  if (on) { setDockH(dockH()); layoutDock(); dockSaved = false; dockTimer = setInterval(() => { if (autoSave()) dockSaved = true; }, 5000); }
  else { dlg.classList.remove('typing', 'dock-min'); }
  $('noteCancel').dataset.t = on ? 'dockClose' : 'noteCancel'; // 장을 넘길 때 다시 번역해도 그대로
  $('noteCancel').textContent = t($('noteCancel').dataset.t);
  renderDockBtn();
}
function renderDockBtn() {
  const b = $('dockBtn');
  if (!b) return;
  b.hidden = !docked && !(passage && isView('read'));
  b.replaceChildren(icon(docked ? 'fit' : 'columns', 18), el('span', {}, t(docked ? 'dockBig' : 'dockBtn')));
  b.title = t(docked ? 'dockBig' : 'dockBtn');
}
/** 모달 ↔ 읽기 화면에 붙이기 */
function toggleDock() {
  const dlg = $('noteDlg'), want = !docked;
  if (want && !(passage && isView('read'))) return;
  sermon.close();
  dlg.close();
  setDock(want);
  if (want) dlg.show(); else dlg.showModal();
  if (want && caretBlock) requestAnimationFrame(() => caretBlock?.scrollIntoView({ block: 'center' }));
}
/** 넓은 화면: 함께 보기 두 칸처럼 — 읽기 칸 오른쪽 절반에 노트를 맞춤 (위쪽 읽기 막대 아래, 아래 탭 위) */
let layoutRaf = 0;
function layoutDock() {
  cancelAnimationFrame(layoutRaf);
  layoutRaf = requestAnimationFrame(() => {
    if (!docked || matchMedia(PHONE_DOCK).matches) return;
    const main = $('reader'), r = main.getBoundingClientRect(), cs = getComputedStyle(main);
    const left = r.left + parseFloat(cs.paddingLeft), width = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), gap = 28;
    const half = Math.floor((width - gap) / 2), top = Math.max(0, document.querySelector('header').getBoundingClientRect().bottom);
    const st = document.body.style;
    st.setProperty('--dock-left', Math.round(left + half + gap) + 'px');
    st.setProperty('--dock-w', Math.round(width - half - gap + parseFloat(cs.paddingRight)) + 'px');
    st.setProperty('--dock-top', Math.round(top) + 'px');
    st.setProperty('--sel-left', Math.round(left) + 'px'); st.setProperty('--sel-w', half + 'px');
  });
}
/** 휴대폰: 글을 쓰는 동안(키보드) 노트가 보이는 화면을 다 쓰게, 끝나면 원래 높이로 */
function fitTyping() {
  const dlg = $('noteDlg'), a = document.activeElement;
  const vv = window.visualViewport, keyboard = vv ? vv.height < innerHeight - 120 : true; // 키보드가 올라와 보이는 화면이 줄었을 때만
  const on = docked && keyboard && matchMedia(PHONE_DOCK).matches && matchMedia('(pointer: coarse)').matches && dlg.contains(a) && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName));
  dlg.classList.toggle('typing', on);
  if (on) { dlg.style.setProperty('--vv-top', (vv?.offsetTop || 0) + 'px'); dlg.style.setProperty('--vv-h', (vv?.height || innerHeight) + 'px'); }
}
function initDock() {
  const dlg = $('noteDlg'), grip = $('dockGrip');
  $('dockBtn').onclick = toggleDock;
  // 커서가 있던 줄 기억 (본문의 절을 누르면 노트에서 초점이 빠지므로)
  document.addEventListener('selectionchange', () => {
    const s = getSelection(), ed = $('noteBody');
    if (!s.rangeCount || !ed.contains(s.anchorNode)) return;
    let b = s.anchorNode;
    while (b && b.parentNode !== ed) b = b.parentNode;
    caretBlock = b?.nodeType === 1 ? b : b ? null : caretBlock;
  });
  dlg.addEventListener('close', () => { if (!dlg.open && docked) { setDock(false); paintStudy(); } }); // 크게↔붙이기로 바로 다시 연 때는 그대로 (close 는 늦게 옴)
  dlg.addEventListener('focusin', () => setTimeout(fitTyping, 0));
  dlg.addEventListener('focusout', () => setTimeout(fitTyping, 120));
  window.visualViewport?.addEventListener('resize', fitTyping);
  addEventListener('resize', layoutDock);
  addEventListener('scroll', () => { if (docked) layoutDock(); }, { passive: true });
  onView(() => layoutDock());
  window.visualViewport?.addEventListener('scroll', fitTyping);
  // 노트 높이: 손잡이를 끌어 조절, 누르면 접기·펴기
  let y0 = 0, h0 = 0, moved = false;
  grip.onpointerdown = e => { y0 = e.clientY; h0 = dlg.offsetHeight; moved = false; grip.setPointerCapture(e.pointerId); };
  grip.onpointermove = e => { if (grip.hasPointerCapture(e.pointerId) && Math.abs(e.clientY - y0) > 4) { moved = true; setDockH(h0 + (y0 - e.clientY)); } };
  grip.onpointerup = e => {
    if (!grip.hasPointerCapture(e.pointerId)) return;
    grip.releasePointerCapture(e.pointerId);
    if (!moved) setDockH(dlg.classList.contains('dock-min') ? Math.max(dockH(), innerHeight * 0.4) : 72);
    else localStorage.setItem(DOCK_H, String(dlg.offsetHeight));
  };
  grip.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); localStorage.setItem(DOCK_H, String(setDockH(dlg.offsetHeight + (e.key === 'ArrowUp' ? 48 : -48)))); } };
  // 붙인 노트 글 속 주소를 누르면 읽기 화면을 그 구절로
  $('noteBody').addEventListener('click', () => {
    if (!docked) return;
    const s = getSelection();
    if (!s.rangeCount || !s.isCollapsed || s.anchorNode?.nodeType !== 3) return;
    const at = s.anchorOffset, hit = findRefs(s.anchorNode.nodeValue).find(f => at >= f.start && at <= f.end);
    if (hit) go({ book: hit.ref.book, chapter: hit.ref.chapter, verse: hit.ref.verse || null });
  });
  onView(v => { if (v !== 'read' && docked) closeEditor(); else renderDockBtn(); });
}

const blank = () => { const d = document.createElement('div'); d.append(document.createElement('br')); return d; };
/** 노트 맨 끝 새 줄 (마지막 줄에 글이 있으면 빈 줄을 더함). 설교 노트 「■ 이 설교에 나온 구절」 목록은 그대로 두고 그 위 */
function endLine() {
  const ed = $('noteBody');
  const list = [...ed.children].find(c => isListHead(c.textContent));
  if (list) {
    let prev = list.previousElementSibling;
    while (prev && !prev.textContent.trim() && !prev.querySelector('img,table,hr')) { const p = prev.previousElementSibling; prev.remove(); prev = p; }
    const end = blank(); list.before(end, blank()); return end;
  }
  const lastEl = ed.lastElementChild;
  if (!lastEl || lastEl.textContent.trim() || lastEl.matches('blockquote,table,ul,ol,img,hr')) ed.append(blank());
  return ed.lastElementChild;
}
/** 그 줄에 커서. focus: 키보드를 띄워도 될 때(마우스·넓은 화면) */
function setCaret(line, focus) {
  caretBlock = line;
  if (focus) $('noteBody').focus({ preventScroll: true });
  if (focus || document.activeElement === $('noteBody')) { const r = document.createRange(); r.setStart(line, 0); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  requestAnimationFrame(() => line.scrollIntoView({ block: 'center' }));
}
const canFocus = () => !matchMedia('(pointer: coarse)').matches || matchMedia(sermon.WIDE_NOTE).matches;
/**
 * 지금 읽는 장의 고른 구절을 노트에 인용으로: 커서가 있던 줄 다음(빈 줄이면 그 자리), 없으면 맨 끝.
 * 노트의 연결 말씀에도 더함 → 인용 아래 빈 줄(다음 커서 자리)을 돌려줌
 */
function putVerses(refs) {
  const ed = $('noteBody');
  if (!refs.length || !passage || !refs.every(r => r.book === passage.book && r.chapter === passage.chapter)) return null;
  let spot = caretBlock && caretBlock.parentNode === ed ? caretBlock : null, end;
  if (spot && isListHead(spot.textContent)) spot = null;
  if (spot) { if (!spot.textContent.trim() && !spot.querySelector('img,table,hr')) end = spot; else { end = blank(); spot.after(end); } }
  else end = endLine();
  // 편집 명령(insertHTML)은 빈 줄 안에 인용을 납작하게 넣어 버려서 직접 끼움
  const html = quoteHtml({ bookLabel: bookName(passage.book), chapter: passage.chapter, ranges: refs.map(r => ({ verse: r.verse, ...(r.to ? { to: r.to } : {}) })),
    verses: passage.shown[0].verses, version: VERSIONS[passage.shown[0].v].short });
  const box = document.createElement('div'); box.innerHTML = sanitizeHtml(html);
  if (!box.lastElementChild || box.lastElementChild.textContent.trim()) box.append(blank());
  const nodes = [...box.childNodes];
  end.replaceWith(...nodes);
  ed.dispatchEvent(new Event('input', { bubbles: true }));
  const add = newRefs(editing.refs, refs);
  if (add.length) { editing.refs.push(...add.map(r => ({ ...r }))); renderEditor(); }
  renderStatus();
  return nodes.filter(x => x.nodeType === 1).at(-1);
}
/**
 * 기존 노트를 열어 끝에서 이어 씁니다. 읽기 화면이면 노트를 화면에 붙이고(성경은 읽기 화면 그대로),
 * 아니면 노트 창 + 성경 창. refs: 고른 구절(노트 끝에 인용으로 넣고 연결)
 */
function continueNote(n, refs = [], at = null) {
  if ($('noteDlg').open && !closeEditor()) return;
  $('notePick').close(); $('notePeek').close();
  if (sel.size) clearSel();
  const dock = Boolean(passage && isView('read'));
  editNote(n, { dock });
  if (!dock) { const spot = refs[0] || at; if (spot) sermon.openAt(spot, { down: !matchMedia(sermon.WIDE_NOTE).matches }); }
  const line = (refs.length && putVerses(refs)) || endLine();
  setCaret(line, canFocus());
  toast(fill(t(refs.length ? 'npAdded' : 'npContinued'), { t: noteLabel(n, t('noteUntitled')) }));
}
/** 붙인 노트에 지금 고른 절 넣기 (절 고르기 막대 「노트에 넣기」) */
function putSelected() {
  const refs = rangesOf(passage, sel);
  clearSel();
  const line = putVerses(refs);
  if (!line) return;
  setCaret(line, canFocus());
  toast(fill(t('dockPut'), { r: refs.map(r => rangeLabel(r)).join(' · ') }));
}
/** 고른 절 → 「노트에 담기」: 새 노트 또는 기존 노트 끝에 이어 쓰기 (노트를 붙여 두었으면 바로 그 노트에) */
function openPick(refs) {
  if (docked) { putSelected(); return; }
  const list = pickNotes(notes, { lastId: lastNote()?.id, ...here() });
  if (!list.length) { newFromReading(refs); return; }
  $('npRef').textContent = refs.map(r => rangeLabel(r)).join(' · ');
  $('npRef').hidden = !refs.length;
  $('npQ').value = ''; $('npQ').placeholder = t('npQ');
  const draw = () => {
    const q = $('npQ').value, rows = q.trim() ? pickNotes(notes, { lastId: lastNote()?.id, ...here(), q }) : list;
    $('npList').replaceChildren(...(rows.length ? rows.map(({ n, why }) => {
      const line = lastLine(n);
      return el('button', { type: 'button', class: 'np-row', onclick: () => continueNote(n, refs, here()) },
        nbIcon(n.nb, 18),
        el('span', { class: 'np-main' },
          el('span', { class: 'np-top' }, el('b', {}, noteLabel(n, t('noteUntitled'))), why !== 'recent' ? el('span', { class: 'np-why ' + why }, t(why === 'last' ? 'npWhyLast' : 'npWhyHere')) : null),
          el('small', {}, `${nbName(n.nb)} · ${when(n.updated)}`),
          line ? el('span', { class: 'np-last' }, line) : null),
        el('span', { class: 'np-go' }, icon('plus', 16, 2.2)));
    }) : [el('p', { class: 'small np-empty' }, t('npEmpty'))]));
  };
  $('npQ').oninput = draw;
  $('npNew').onclick = () => { $('notePick').close(); newFromReading(refs); };
  draw();
  $('notePick').showModal();
}
/** 읽다가 새 노트: 읽기 화면에 붙여서 */
function newFromReading(refs) {
  if (sel.size) clearSel();
  newNote(refs, { dock: Boolean(passage && isView('read')) });
}

/** 노트 보기: 지금 읽는 화면 위에 띄워 보고 닫습니다 (내 기록으로 넘어가지 않음) */
let peekRef = null;
export function peekNotes(list, ref) {
  peekRef = ref;
  $('peekTitle').textContent = ref.verse ? refLabel(ref) : fill(t('notesFor'), { ref: refLabel(ref) });
  $('peekList').replaceChildren(...list.map(n => el('article', { class: 'peek-note' },
    el('div', { class: 'note-top' }, el('span', { class: 'small' }, `${nbName(n.nb)} · ${when(n.updated)}`), n.status ? el('span', { class: `badge ${n.status}` }, t(n.status)) : null,
      el('button', { type: 'button', class: 'peek-go', onclick: () => continueNote(n, [], peekRef) }, icon('pen', 15), t('npResume'))),
    el('h3', {}, noteLabel(n, t('noteUntitled'))),
    n.refs.length ? el('p', { class: 'small' }, n.refs.map(r => rangeLabel(r)).join(' · ')) : null,
    bodyView(n),
    el('div', { class: 'row' }, el('button', { type: 'button', class: 'primary', onclick: () => continueNote(n, [], peekRef) }, icon('pen', 16), t('npResume'))))));
  if (!$('notePeek').open) $('notePeek').showModal();
}
function refreshPeek() {
  if (!$('notePeek').open || !peekRef || !passage) return;
  const noted = notesIn(notes, peekRef.book, peekRef.chapter);
  const list = peekRef.verse ? (noted[peekRef.verse] || []).filter(n => n.refs.some(r => r.book === peekRef.book && r.chapter === peekRef.chapter && r.verse === peekRef.verse)) : noted[0] || [];
  if (list.length) peekNotes(list, peekRef); else $('notePeek').close();
}

/** 장을 새로 그렸을 때 (app.js) */
export function setPassage(p) {
  loadTovIndex().then(changed => { if (changed) paintStudy(); }).catch(() => {}); // 토브 낱말 목록이 아직 없으면 다시 받아 보기
  if (!passage || p.book !== passage.book || p.chapter !== passage.chapter) { sel.clear(); part = null; }
  passage = p;
  paintStudy();
  renderBar();
}

export function toggleVerse(v) {
  if (part) { part = null; sel.clear(); }
  if (sel.has(v)) sel.delete(v); else { sel.add(v); syncPane(v); }
  paintStudy();
  renderBar();
}
function clearSel() { if (part) getSelection().removeAllRanges(); part = null; sel.clear(); paintStudy(); renderBar(); }

function renderBar() {
  const bar = $('selbar');
  bar.hidden = !sel.size;
  document.body.classList.toggle('selecting', Boolean(sel.size));
  if (!sel.size) return;
  $('selPut').hidden = !docked;
  $('selMore').hidden = !docked;
  if (!docked) bar.classList.remove('more');
  $('selRef').textContent = part ? `${selLabel()} · “${part.text.length > 24 ? part.text.slice(0, 24) + '…' : part.text}”` : selLabel();
  const marks = marksIn(state.hl, passage.book, passage.chapter);
  const people = sel.size === 1 ? peopleAt([...sel][0]) : 0;
  if ($('selPeople')) { $('selPeople').hidden = !people; $('selPeople').textContent = people ? fill(t('vcPeople'), { n: people }) : ''; }
  const colors = new Set([...sel].map(v => marks[v]?.c || ''));
  const one = part ? null : colors.size === 1 ? [...colors][0] : null;
  for (const b of $('selColors').querySelectorAll('[data-c]')) b.setAttribute('aria-pressed', String(b.dataset.c === one));
  const bookmarked = [...sel].every(v => state.marks.some(m => m.book === passage.book && m.chapter === passage.chapter && m.verse === v));
  $('selBookmark').setAttribute('aria-pressed', String(bookmarked));
}

function paintPart(color) {
  setPart(state.hl, passage, part.v, part.s, part.e, color, passage.shown[0].v, part.text, verseText(part.v));
  getSelection().removeAllRanges();
  part = null;
  sel.clear();
  save();
  paintStudy();
  renderBar();
}

// 본문에서 몇 글자를 끌어 고르면 그 글자만 칠할 수 있습니다 (한 절 안에서, 본문 번역만)
let selTimer = 0;
function readSelection() {
  const s = getSelection();
  const span = n => (n?.nodeType === 1 ? n : n?.parentElement)?.closest('#text .verse p:not(.parallel) .t');
  const r = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  const a = r && span(r.startContainer), b = r && span(r.endContainer);
  if (!r || !a || a !== b || !passage) { if (part) { part = null; sel.clear(); paintStudy(); renderBar(); } return; }
  const pre = document.createRange();
  pre.selectNodeContents(a);
  pre.setEnd(r.startContainer, r.startOffset);
  const start = pre.toString().length, text = r.toString();
  if (!text.trim()) return;
  part = { v: Number(a.closest('.verse').dataset.v), s: start, e: start + text.length, text };
  sel.clear(); sel.add(part.v);
  paintStudy();
  renderBar();
}

// ── 어려운 낱말: 개역한글의 옛말에 짧은 뜻을 위에 (뜻 위에 · 밑줄만 · 끄기)
const GLOSS_MODES = ['above', 'line', 'off'];
export const glossMode = () => { const m = lsGet('dailybible.glossMode', 'above'); return GLOSS_MODES.includes(m) ? m : 'above'; };
function glossNodes(text, ko, seen) {
  const mode = ko ? glossMode() : 'off';
  if (mode === 'off') return [text];
  const out = [];
  let at = 0, m;
  const re = /\S+/g;
  while ((m = re.exec(text))) {
    const [g] = glossOf(m[0]);
    if (!g) continue;
    const first = !seen.has(g[1]);
    seen.add(g[1]);
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(el('span', { class: 'hw', title: g[2], 'data-g': mode === 'above' && first ? g[3] : null, 'data-w': m[0] }, m[0]));
    at = re.lastIndex;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
export function renderGlossBtn() {
  const m = glossMode();
  $('glossBtn').replaceChildren(icon('dict', 15), t('gloss_' + m));
  $('glossBtn').setAttribute('aria-pressed', String(m !== 'off'));
}

// ── 형광펜 바로 칠하기: 켜 두면 끌어 고른 글자가 손을 떼는 대로 칠해집니다 (여러 절도)
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const hlAuto = () => lsGet('dailybible.hlAuto', '0') === '1';
const hlColor = () => lsGet('dailybible.hlColor', 'yellow');
function autoPaint() {
  if (!hlAuto() || !passage) return false;
  const s = getSelection(), r = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  if (!r || !$('text').contains(r.commonAncestorContainer)) return false;
  const version = passage.shown[0].v, color = hlColor() === 'erase' ? null : hlColor();
  let n = 0;
  for (const span of $('text').querySelectorAll('.verse p:not(.parallel) .t')) {
    if (!r.intersectsNode(span)) continue;
    const pre = document.createRange();
    pre.selectNodeContents(span);
    const len = pre.toString().length;
    let a = 0, b = len;
    if (span.contains(r.startContainer)) { pre.setEnd(r.startContainer, r.startOffset); a = pre.toString().length; pre.selectNodeContents(span); }
    if (span.contains(r.endContainer)) { pre.setEnd(r.endContainer, r.endOffset); b = pre.toString().length; }
    const v = Number(span.closest('.verse').dataset.v), text = verseText(v);
    if (b <= a || !text.slice(a, b).trim()) continue;
    setPart(state.hl, passage, v, a, b, color, version, text.slice(a, b), text);
    n++;
  }
  if (!n) return false;
  s.removeAllRanges(); part = null; sel.clear();
  save(); paintStudy(); renderBar();
  toast(color ? t('hlPainted') : t('hlErased'));
  return true;
}
export function renderHlBar() {
  const on = hlAuto();
  $('hlAuto').setAttribute('aria-pressed', String(on));
  $('hlAutoBar').hidden = !on;
  if (!on) return;
  const pick = c => () => { lsSet('dailybible.hlColor', c); renderHlBar(); };
  $('hlAutoBar').replaceChildren(...HL_COLORS.map(c => el('button', { type: 'button', class: `swatch hl-${c}`, 'aria-label': t('color_' + c), 'aria-pressed': String(hlColor() === c), onclick: pick(c) })),
    el('button', { type: 'button', class: 'swatch clear', 'aria-label': t('hlClear'), 'aria-pressed': String(hlColor() === 'erase'), onclick: pick('erase') }, '⌫'),
    el('span', { class: 'small' }, hlColor() === 'erase' ? t('hlEraseHint') : t('hlAutoHint')));
}

function mark(patch) {
  if (part && 'c' in patch) { paintPart(patch.c); return; }
  const texts = Object.fromEntries([...sel].map(v => [v, verseText(v)]));
  setMarks(state.hl, passage, sel, patch, texts);
  save();
  paintStudy();
  renderBar();
}

function bookmark() {
  const on = $('selBookmark').getAttribute('aria-pressed') === 'true';
  if (on) state.marks = state.marks.filter(m => m.book !== passage.book || m.chapter !== passage.chapter || !sel.has(m.verse));
  else {
    const next = addBookmarks(state.marks, [...sel].map(verse => ({ book: passage.book, chapter: passage.chapter, verse })));
    if (!next) { toast(t('bmLimit')); return; }
    state.marks = next;
  }
  save();
  document.dispatchEvent(new Event('marks'));
  renderBar();
}

const shareText = () => `${selText()}\n— ${selLabel()} (${versionShort()})`;
async function copy() {
  try { await navigator.clipboard.writeText(shareText()); toast(t('copied')); } catch { toast(shareText()); }
}
async function share() {
  const data = { title: selLabel(), text: shareText(), url: location.origin + location.pathname };
  if (navigator.share) { try { await navigator.share(data); } catch {} return; }
  copy();
}
let toastTimer = 0;
export function toast(msg) {
  $('toast').textContent = msg; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2200);
}

// ── 아이콘 고르기
function openIcons() {
  const marks = marksIn(state.hl, passage.book, passage.chapter);
  const now = new Set([...sel].map(v => marks[v]?.i || ''));
  $('iconGrid').replaceChildren(...ICONS.map(([icon]) => el('button', { type: 'button', 'aria-pressed': String(now.size === 1 && now.has(icon)), onclick: () => { mark({ i: icon }); $('icons').close(); } },
    el('span', { class: 'icon-big' }, icon), el('span', { class: 'small' }, iconName(icon, state.lang)))));
  $('iconClear').onclick = () => { mark({ i: null }); $('icons').close(); };
  $('icons').showModal();
}

// ── 말씀 이미지
const BACKS = [['#1F3A5F', '#3B6EA5', '#fff'], ['#2F5D50', '#6AA38F', '#fff'], ['#5B3A29', '#B0835A', '#fff'], ['#4B2E83', '#8B6BC2', '#fff'], ['#F3EAD7', '#E6D3A8', '#33291a'], ['#111827', '#374151', '#fff']];
// 사진 배경: img/bg 에 앱이 직접 그린 자연 풍경 (저작권 걱정 없음) + 내 사진
export const PHOTOS = ['p-oceandawn', 'p-forest', 'p-mountain', 'p-mistsea', 'p-valley', 'p-shore', 'forest', 'sky', 'sea', 'mountains', 'space', 'meadow', 'dawn', 'lake', 'aurora', 'wheat', 'moon', 'waterfall'];
const BACK_KEY = 'dailybible.imgBack';
let back = localStorage.getItem(BACK_KEY) || 'p:p-oceandawn', imageLang = 'ko', img = { text: '', label: '', name: 'verse.png' }, myPhoto = null;
const pics = {};
function picture(src) {
  return pics[src] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
}
function cover(ctx, im, S) {
  const k = Math.max(S / im.naturalWidth, S / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
  ctx.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
}
function wrap(ctx, text, width) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/(\s+)/)) {
      if (ctx.measureText(line + word).width <= width) { line += word; continue; }
      if (line.trim()) lines.push(line.trim());
      line = '';
      for (const ch of word.trimStart()) { if (ctx.measureText(line + ch).width > width && line) { lines.push(line); line = ''; } line += ch; }
    }
    if (line.trim()) lines.push(line.trim());
  }
  return lines;
}
let drawing = 0;
async function drawImage() {
  const mine = ++drawing, c = $('imageCanvas'), ctx = c.getContext('2d'), S = 1080;
  let fg = '#fff', photo = null;
  if (back === 'mine' && myPhoto) photo = myPhoto;
  else if (back.startsWith('p:')) photo = await picture(`img/bg/${back.slice(2)}.jpg`).catch(() => null);
  if (mine !== drawing) return;
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  if (photo) {
    cover(ctx, photo, S);
    // 글씨가 잘 보이도록 가운데를 살짝 어둡게
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, 0, S, S);
    const v = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.6); v.addColorStop(0, 'rgba(0,0,0,0.25)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, S, S);
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 2;
  } else {
    const [a, b, f] = BACKS[Number(back.slice(1))] || BACKS[0]; fg = f;
    const g = ctx.createLinearGradient(0, 0, S, S); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  }
  const css = getComputedStyle(document.documentElement);
  const family = imageLang === 'zh' ? '"Songti SC", "Noto Serif SC", "Noto Serif CJK SC", SimSun, serif' : (imageLang === 'ko' ? css.getPropertyValue('--font-ko') : css.getPropertyValue('--font-latin')) || 'serif';
  const text = img.text;
  let size = 64, lines;
  for (; size > 26; size -= 2) { ctx.font = `${size}px ${family}`; lines = wrap(ctx, text, S - 200); if (lines.length * size * 1.55 < S - 380) break; }
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const h = lines.length * size * 1.55, top = (S - h) / 2 - 40;
  lines.forEach((l, i) => ctx.fillText(l, S / 2, top + size * 1.55 * (i + 0.5)));
  ctx.font = `600 ${Math.max(30, size * 0.62)}px ${family}`;
  ctx.fillText(img.label, S / 2, top + h + 80);
  ctx.globalAlpha = 0.7; ctx.font = '28px system-ui, sans-serif';
  ctx.fillText($('appName').textContent, S / 2, S - 70);
  ctx.globalAlpha = 1; ctx.shadowColor = 'transparent';
}
function openImage() {
  openImageFor([...sel].sort((x, y) => x - y).map(verseText).join(' '), `${selLabel()} · ${versionShort()}`, VERSIONS[passage.shown[0].v].lang.slice(0, 2),
    `${bookName(passage.book, 'en').replace(/\s/g, '')}-${passage.chapter}-${Math.min(...sel)}.png`);
}
/** 아무 말씀이나 이미지로 (오늘의 말씀 등) */
export function openImageFor(text, label, lang, name = 'verse.png', photo = '') {
  img = { text, label, name };
  if (photo && PHOTOS.includes(photo)) back = 'p:' + photo;
  imageLang = lang;
  renderBacks();
  drawImage();
  if (!$('imageDlg').open) $('imageDlg').showModal();
}
function pickBack(key) {
  back = key;
  if (key !== 'mine') localStorage.setItem(BACK_KEY, key);
  renderBacks(); drawImage();
}
function renderBacks() {
  const btn = (key, style, label, extra = {}) => el('button', { type: 'button', class: 'swatch', style, 'aria-label': label, title: label, 'aria-pressed': String(back === key), onclick: () => pickBack(key), ...extra });
  $('imagePhotos').replaceChildren(
    el('button', { type: 'button', class: 'swatch my-photo', 'aria-label': t('bgMine'), title: t('bgMine'), 'aria-pressed': String(back === 'mine'), onclick: () => $('imageFile').click() },
      myPhoto ? el('img', { src: myPhoto.src, alt: '' }) : '📷'),
    ...PHOTOS.map(n => btn('p:' + n, `background-image:url(img/bg/thumb/${n}.jpg)`, t('bg_' + n))));
  $('imageBacks').replaceChildren(...BACKS.map(([a, b], i) => btn('c' + i, `background:linear-gradient(135deg,${a},${b})`, `${t('background')} ${i + 1}`)));
}
const imageName = () => img.name;
const imageBlob = () => new Promise(r => $('imageCanvas').toBlob(r, 'image/png'));
async function saveImage() {
  const url = URL.createObjectURL(await imageBlob());
  el('a', { href: url, download: imageName() }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
async function shareImage() {
  const file = new File([await imageBlob()], imageName(), { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: img.label }); } catch {} return; }
  saveImage();
}

// ── 노트 화면
const noFilter = () => ({ nb: '', ref: null, q: '', year: 0, status: '', tags: {}, book: null, period: '', tag: '', archived: false });
let filter = noFilter(), tab = 'marks', markFilter = { color: '', icon: '' };
let wordFind = { q: '', book: null, period: '', sort: 'date' };
export function openNotes(f = {}) {
  const { tab: want, ...rest } = f;
  filter = { ...noFilter(), ...rest };
  tab = want || (rest.ref || rest.nb || rest.q ? 'notes' : tab);
  $('notesQ').value = filter.q;
  showView('mine');
  renderNotes();
}
const openRef = r => () => { if ($('noteDlg').open && !docked && !closeEditor()) return; go({ book: r.book, chapter: r.chapter, verse: r.verse || null }); };
const when = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

function renderNotes() {
  for (const b of $('notesTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('notesPane').hidden = tab !== 'notes';
  $('marksPane').hidden = tab !== 'marks';
  $('wordsPane').hidden = tab !== 'words';
  $('questionsPane').hidden = tab !== 'questions';
  $('reviewPane').hidden = tab !== 'review';
  $('inkPane').hidden = tab !== 'ink';
  $('bookmarksPane').hidden = tab !== 'bookmarks';
  if (!['notes', 'questions', 'words'].includes(tab)) setListBar(null);
  if (tab === 'bookmarks') { renderBookmarks(); return; }
  if (tab === 'marks') { renderMarks(); return; }
  if (tab === 'questions') { renderQuestions(); return; }
  if (tab === 'review') { renderReview(go); return; }
  if (tab === 'ink') { renderInkPane(); return; }
  if (tab === 'words') { renderWordPane(); return; }
  const chip = (label, on, onclick) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick }, label);
  const count = {};
  for (const n of Object.values(notes)) if (!n.deleted && !n.archived) count[n.nb] = (count[n.nb] || 0) + 1;
  const nbChip = (nb, label, on, onclick) => el('button', { type: 'button', class: `chip nb-chip${nb ? ' nb-' + nbStyle(nb)[1] : ''}`, 'aria-pressed': String(on), onclick },
    nb ? icon(nbStyle(nb)[0], 16) : icon('columns', 16), label, count[nb] || (!nb && Object.values(count).reduce((a, b) => a + b, 0)) ? el('span', { class: 'nb-n' }, String(nb ? count[nb] : Object.values(count).reduce((a, b) => a + b, 0))) : null);
  $('notebooks').replaceChildren(
    nbChip('', t('notesAll'), !filter.nb, () => { filter.nb = ''; renderNotes(); }),
    ...notebooksOf(notes).map(nb => nbChip(nb, nbName(nb), filter.nb === nb, () => { if (filter.nb !== nb) Object.assign(filter, { nb, year: 0, status: '', tags: {} }); renderNotes(); })));
  // 고른 노트북 단추가 화면 밖이면 보이게 밀어 줍니다
  $('notebooks').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const compact = COMPACT.matches;
  const nbParts = filter.archived ? [] : renderNbFilter(chip);
  $('prayFilter').hidden = compact || !nbParts.length;
  $('prayFilter').replaceChildren(...(compact ? [] : nbParts));
  $('notesQ').placeholder = t('notesSearch');
  $('notesRef').hidden = !filter.ref;
  if (filter.ref) $('notesRef').replaceChildren(el('span', {}, fill(t('notesFor'), { ref: rangeLabel(filter.ref) })), el('button', { type: 'button', class: 'chip', onclick: () => { filter.ref = null; renderNotes(); } }, t('showAll')));
  const narrowed = Boolean(filter.year || filter.status || Object.values(filter.tags).some(Boolean) || filter.book !== null || filter.period || filter.tag);
  const key = filter.nb || '*';
  const view = viewOf(key);
  const list = sortNotes(listNotes(notes, { ...filter, since: sinceDay(filter.period) }), view.sort, state.lang);
  const scope = listNotes(notes, { nb: filter.nb, ref: filter.ref, archived: filter.archived });
  const q = filter.q.trim();
  const plain = !narrowed && !q && !filter.ref && !filter.archived;
  // 현황판은 접어 두고, 바로 아래에 세로 목록
  const summary = plain && list.length && !filter.nb ? fold('hub', t('nlSummary'), noteHub(list))
    : plain && list.length && filter.nb === 'meeting' ? fold('meeting', t('mtBoard'), [actsBoard(listNotes(notes, { nb: 'meeting' }))]) : null;
  const empty = list.length ? null : el('div', { class: 'empty-state' },
    filter.nb ? nbIcon(filter.nb, 26) : el('span', { class: 'nb-ico nb-gray' }, icon(q ? 'search' : 'note', 26)),
    el('p', {}, q ? fill(t('srtNoHit'), { q }) : filter.archived ? t('archiveEmpty') : t(narrowed ? 'nlNone' : 'noteEmpty')),
    narrowed || q || filter.archived ? null : el('button', { type: 'button', class: 'primary', onclick: () => newNote(filter.ref ? [filter.ref] : []) }, icon('plus', 18, 2), t('noteNew')));
  // 좁은 화면은 정렬·거르기만 고르기 창에 넣고, 한눈에 현황·기도 현황표는 목록 위에 접어서 늘 보입니다
  const board = compact && filter.nb === 'prayer' && nbParts.length ? nbParts[0] : null;
  const arcBar = archiveBar();
  $('noteList').replaceChildren(...[filter.archived ? arcBar : null, summary, board, !compact && scope.length ? sortBar(key, view, list.length, scope) : null, empty,
    ...(list.length ? groupedList(filter.nb, list, view.group, view.sort, key) : []), filter.archived ? null : arcBar].filter(Boolean));
  const set = patch => { Object.assign(filter, patch); renderNotes(); };
  setListBar({
    key: 'notes', q: filter.q, placeholder: t('notesSearch'), count: list.length,
    search: v => { $('notesQ').value = v; set({ q: v }); },
    applied: [filter.archived && t('archiveBox'), filter.nb && nbName(filter.nb), filter.ref && rangeLabel(filter.ref), filter.period && periodName(filter.period), filter.book !== null && bookName(filter.book),
      filter.tag && '#' + filter.tag, filter.year && fill(t('prayYearN'), { y: filter.year }), filter.status && t(filter.status), ...Object.values(filter.tags)].filter(Boolean),
    clear: () => set({ nb: '', ref: null, period: '', book: null, tag: '', year: 0, status: '', tags: {}, archived: false }),
    sheet: () => {
      const { books, tags } = refsAndTags(scope), more = moreSorts(key);
      return [
        pickGroup(t('srtLabel'), view.sort, [['date', t('nlLatest')], ['bible', t('nlByBook')], ...more.map(k => [k, t('srt_' + k)])],
          v => setView(key, v === 'date' ? { sort: v, group: defaultView(key).group } : v === 'bible' ? { sort: v, group: 'book' } : { sort: v, group: '' })),
        pickGroup(t('nlPeriod'), filter.period, periods(), period => set({ period })),
        books.length ? pickGroup(t('grpBook'), filter.book ?? '', [['', t('allBooks')], ...books], v => set({ book: v === '' ? null : Number(v) })) : null,
        pickGroup(t('notebook'), filter.nb, [['', t('notesAll')], ...notebooksOf(notes).map(nb => [nb, nbName(nb)])], nb => { if (filter.nb !== nb) set({ nb, year: 0, status: '', tags: {} }); }),
        nbParts.length > (board ? 1 : 0) ? el('div', { class: 'ls-nb pray-filter' }, ...(board ? nbParts.slice(1) : nbParts)) : null,
        tags.length ? pickGroup(t('nlTags'), filter.tag, [['', t('nlAllTags')], ...tags.map(k => [k, '#' + k])], tag => set({ tag })) : null,
        pickGroup(t('grpLabel'), view.group, noteGroups(key).map(g => [g, groupName(key, g)]), group => setView(key, { group }))];
    },
    add: { label: t('noteNew'), run: () => newNote(filter.ref ? [filter.ref] : []) },
  });
}
// ── 보관함: 지우지 않고 치워 둔 노트 (목록·현황·개수에서 빠지고, 여기서 다시 꺼낼 수 있음)
function archiveBar() {
  const n = listNotes(notes, { nb: filter.nb, archived: true }).length;
  if (!filter.archived) return n ? el('button', { type: 'button', class: 'arc-open', onclick: () => { filter.archived = true; renderNotes(); scrollTo({ top: 0 }); } },
    icon('archive', 16), el('span', {}, filter.nb ? fill(t('archiveNbN'), { nb: nbName(filter.nb), n }) : fill(t('archiveN'), { n })), icon('right', 14)) : null;
  return el('div', { class: 'arc-head' },
    el('div', { class: 'arc-title' }, icon('archive', 18), el('b', {}, filter.nb ? fill(t('archiveNb'), { nb: nbName(filter.nb) }) : t('archiveBox')), el('span', { class: 'ng-n' }, String(n)),
      el('button', { type: 'button', class: 'arc-back', onclick: () => { filter.archived = false; renderNotes(); } }, icon('left', 14), t('archiveBack'))),
    el('p', {}, t('archiveHint')));
}
function toggleArchive(n) {
  const back = Boolean(n.archived);
  putNote(setArchived(n, back ? '' : today()));
  opened.delete(n.id);
  toast(t(back ? 'noteRestored' : 'noteArchived'));
  refreshPeek();
}
function refsAndTags(scope) {
  const count = {}, tags = new Set();
  for (const x of scope) { for (const b of new Set(x.refs.map(r => r.book))) count[b] = (count[b] || 0) + 1; for (const k of x.tags || []) tags.add(k); }
  return { books: Object.keys(count).map(Number).sort((a, b) => a - b).map(b => [b, `${bookName(b)} (${count[b]})`]), tags: [...tags].sort() };
}
const moreSorts = nb => [...(nb === 'prayer' ? ['status'] : []), ...NOTE_SORTS.filter(k => k !== 'date' && k !== 'bible')];
// 내 성경 사전(단어장): 넓은 화면은 찾기 칸, 좁은 화면은 제목 줄의 돋보기·걸러내기
function renderWordPane() {
  $('wordsQ').placeholder = t('wordsSearch');
  if ($('wordsQ').value !== wordFind.q) $('wordsQ').value = wordFind.q;
  const count = renderWords($('wordList'), { ...wordFind, since: sinceMs(wordFind.period) });
  const set = patch => { wordFind = { ...wordFind, ...patch }; renderWordPane(); };
  const books = {};
  for (const w of state.words) if (w.book !== undefined) books[w.book] = (books[w.book] || 0) + 1;
  if (wordFind.book !== null && !books[wordFind.book]) { set({ book: null }); return; }
  const ids = Object.keys(books).map(Number).sort((a, b) => a - b);
  setListBar({
    key: 'words', q: wordFind.q, placeholder: t('wordsSearch'), count, wide: true,
    search: q => set({ q }),
    applied: [wordFind.period && periodName(wordFind.period), wordFind.book !== null && bookName(wordFind.book)].filter(Boolean),
    clear: () => set({ period: '', book: null }),
    sheet: () => [
      pickGroup(t('srtLabel'), wordFind.sort, [['date', t('nlLatest')], ['bible', t('nlByBook')], ['abc', t('lsAbc')]], sort => set({ sort })),
      pickGroup(t('nlPeriod'), wordFind.period, periods(), period => set({ period })),
      ids.length ? pickGroup(t('grpBook'), wordFind.book ?? '', [['', t('allBooks')], ...ids.map(b => [b, `${bookName(b)} (${books[b]})`])], v => set({ book: v === '' ? null : Number(v) })) : null],
  });
}
const folds = new Set();
const fold = (id, label, nodes) => el('details', { class: 'nl-sum', open: folds.has(id), ontoggle: e => { if (e.target.open) folds.add(id); else folds.delete(id); } },
  el('summary', {}, icon('chart', 16), el('span', {}, label), icon('down', 16)), el('div', { class: 'nl-sum-body' }, ...nodes));

// ── 노트북 안 정렬·묶음 (노트북마다 고른 것을 기억합니다)
const VIEW_KEY = 'dailybible.noteView', folded = new Set();
const readViews = () => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || '{}') || {}; } catch { return {}; } };
const defaultView = nb => (nb === '*' ? { sort: 'date', group: 'day' } : noteViewDefault(nb));
function viewOf(nb) {
  const base = defaultView(nb), v = { ...base, ...(readViews()[nb] || {}) };
  if (!noteGroups(nb).includes(v.group)) v.group = base.group;
  if (!NOTE_SORTS.includes(v.sort) && !(nb === 'prayer' && v.sort === 'status')) v.sort = base.sort;
  return v;
}
function setView(nb, v) {
  const all = readViews();
  all[nb] = { ...viewOf(nb), ...v };
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(all)); } catch { /* 저장 못 해도 이번에는 보입니다 */ }
  renderNotes();
}
const groupName = (nb, g) => (!g ? t('grpNone') : ({ day: t('grpDay'), month: t('grpMonth'), book: t('grpBook'), year: t('grpYear'), status: t('grpStatus'), who: t('prayWho') })[g] || t(`f_${nb}_${g}`) || t('f_' + g));
function groupLabel(nb, g, key) {
  if (key === '') return g === 'book' ? t('grpNoRef') : fill(t('grpNoVal'), { k: groupName(nb, g) });
  if (g === 'day') { // 많아서 달별로 묶였으면 'YYYY-MM'. 날짜별이면 카드 왼쪽 날짜를 숨기므로 요일까지 여기에
    if (key.length === 7) return new Date(key + '-15T12:00:00').toLocaleDateString(state.lang, { year: 'numeric', month: 'long' });
    const d = new Date(key + 'T12:00:00');
    return `${d.toLocaleDateString(state.lang, { month: 'long', day: 'numeric', ...(key.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) })} (${d.toLocaleDateString(state.lang, { weekday: 'short' })})`;
  }
  if (g === 'month') return new Date(key + '-15T12:00:00').toLocaleDateString(state.lang, { year: 'numeric', month: 'long' });
  if (g === 'year') return fill(t('prayYearN'), { y: key });
  if (g === 'book') return bookName(Number(key));
  if (g === 'status') return t(key);
  if (g === 'nb') return nbName(key);
  return key;
}
// 정렬(최신순·권별·그 밖) + 거르기(권·기간·태그·묶음). 옆으로 밀지 않고 줄을 바꿔 모두 보입니다
function sortBar(nb, view, n, scope) {
  const more = moreSorts(nb);
  const byBook = view.sort === 'bible', latest = view.sort === 'date';
  const seg = (label, on, v) => el('button', { type: 'button', 'aria-pressed': String(on), onclick: () => setView(nb, v) }, label);
  const pick = (label, value, opts, onchange) => el('select', { class: 'nl-pick' + (value === '' ? '' : ' on'), 'aria-label': label, onchange: e => onchange(e.target.value) },
    ...opts.map(([v, text]) => el('option', { value: v, selected: String(v) === String(value) }, text)));
  const { books, tags } = refsAndTags(scope);
  const set = patch => { Object.assign(filter, patch); renderNotes(); };
  const active = filter.book !== null || filter.period || filter.tag;
  return el('div', { class: 'ns-bar' },
    el('div', { class: 'ns-row' },
      el('span', { class: 'ns-n' }, fill(t(filter.q.trim() ? 'srtHits' : 'fewerNotes'), { n })),
      el('div', { class: 'nl-seg', role: 'group', 'aria-label': t('srtLabel') },
        seg(t('nlLatest'), latest, { sort: 'date', group: defaultView(nb).group }),
        seg(t('nlByBook'), byBook, { sort: 'bible', group: 'book' }),
        pick(t('srtLabel'), latest || byBook ? '' : view.sort, [['', t('nlMoreSort')], ...more.map(k => [k, t('srt_' + k)])], v => v && setView(nb, { sort: v, group: '' })))),
    el('div', { class: 'nl-filters' },
      pick(t('grpBook'), filter.book ?? '', [['', t('allBooks')], ...books], v => set({ book: v === '' ? null : Number(v) })),
      pick(t('nlPeriod'), filter.period, periods(), v => set({ period: v })),
      tags.length ? pick(t('nlTags'), filter.tag, [['', t('nlAllTags')], ...tags.map(k => [k, '#' + k])], v => set({ tag: v })) : null,
      pick(t('grpLabel'), view.group, noteGroups(nb).map(g => [g, g ? `${t('grpLabel')}: ${groupName(nb, g)}` : t('grpNone')]), v => setView(nb, { group: v })),
      active ? el('button', { type: 'button', class: 'link nl-clear', onclick: () => set({ book: null, period: '', tag: '' }) }, icon('close', 13), t('nlClear')) : null));
}
// 묶음 머리(이름·개수, 누르면 접기) + 노트 카드
function groupedList(nb, list, group, sort, scope) {
  const gs = groupNotes(list, group, sort, state.lang);
  if (gs.length === 1 && gs[0].key === null) return list.map(noteRow);
  return gs.map(({ key, items }) => {
    const id = `${scope}|${group}|${key}`, shut = folded.has(id);
    const byDay = group === 'day' && key.length === 10; // 같은 날짜 묶음이면 카드마다 날짜를 또 보이지 않음
    return el('section', { class: 'ng' + (byDay ? ' ng-day' : '') + (shut ? ' shut' : '') + (group === 'nb' ? ` nb-${nbStyle(key)[1]}` : '') },
      el('button', { type: 'button', class: 'ng-head', 'aria-expanded': String(!shut), onclick: () => { if (shut) folded.delete(id); else folded.add(id); renderNotes(); } },
        group === 'nb' ? nbIcon(key, 15) : null, el('b', {}, groupLabel(nb, group, key)), el('span', { class: 'ng-n' }, String(items.length)), el('i', { class: 'ng-line' }), icon('down', 16)),
      ...(shut ? [] : items.map(noteRow)));
  });
}
// 찾는 말이 들어 있는 줄 (본문·칸·할 일·기도 이력 어디든), 찾은 말은 표시
function hitSnippet(n, words) {
  const shown = new Set(fieldsOf(n.nb).filter(([k, kind]) => kind === 'tag' || kind === 'date' || kind === 'time' || k === 'series' || k === 'lesson').map(([k]) => k)); // 카드 위에 이미 보이는 칸은 빼고
  const parts = [n.body, ...Object.entries(n.f || {}).filter(([k]) => !shown.has(k)).map(([, v]) => v), ...(n.acts || []).map(a => [a.x, a.who].filter(Boolean).join(' · ')), ...(n.pray ? [n.pray.answer, ...n.pray.log.map(e => e.x)] : [])].filter(Boolean);
  for (const p of parts) {
    const low = p.toLowerCase(), at = words.map(w => low.indexOf(w)).filter(i => i >= 0).sort((a, b) => a - b)[0];
    if (at === undefined) continue;
    const from = Math.max(0, p.lastIndexOf('\n', at) + 1, at - 50), piece = (from ? '…' : '') + p.slice(from, from + 170).replace(/\s*\n\s*/g, ' · ');
    return markWords(piece, words);
  }
  return null;
}
function markWords(text, words) {
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  return text.split(re).map((x, i) => (i % 2 ? el('mark', { class: 'hit' }, x) : x));
}

// ── 노트 한눈에 보기 (「모두」)
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 864e5);
const dayOf = ms => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const shortDay = d => new Date(d + 'T12:00:00').toLocaleDateString(state.lang, { month: 'short', day: 'numeric' });
/** 모든 회의 노트의 남은 할 일 (기한 지난 것 → 기한 가까운 것 → 기한 없는 것) */
function openActs(all) {
  const out = [];
  for (const n of all) if (n.nb === 'meeting') for (const a of n.acts || []) if (!a.done) out.push({ a, n });
  return out.sort((x, y) => (x.a.due || '9999').localeCompare(y.a.due || '9999') || noteDay(y.n).localeCompare(noteDay(x.n)));
}
function dueLabel(due, now) {
  if (!due) return null;
  const k = dayDiff(due, now);
  return el('span', { class: 'mt-due' + (k < 0 ? ' late' : k <= 2 ? ' soon' : '') }, k < 0 ? fill(t('dueLate'), { n: -k }) : k === 0 ? t('dueToday') : shortDay(due));
}
function actLine({ a, n }, now) {
  const done = e => { e.stopPropagation(); putNote(checkAct(structuredClone(n), a.id, today())); toast(t('mtActDone')); };
  return el('div', { class: 'nh-act', onclick: () => editNote(n) },
    el('button', { type: 'button', class: 'chk', 'aria-label': t('mtActDone'), onclick: done }, icon('check', 12, 2.4)),
    el('div', { class: 'nh-act-main' }, el('b', {}, a.x), el('small', {}, [n.f?.mtype || n.title, a.who].filter(Boolean).join(' · '))),
    dueLabel(a.due, now));
}
/** 노트북마다 한 줄 현황 */
function nbStat(nb, list, now) {
  const month = now.slice(0, 7), inMonth = list.filter(n => noteDay(n).startsWith(month)).length;
  if (nb === 'prayer') { const st = prayStats(list).st; return fill(t('st_prayer'), { p: st.praying, a: st.answered }); }
  if (nb === 'meeting') { const k = openActs(list).length, next = list.map(n => n.f?.next).filter(d => d && d >= now).sort()[0];
    return [fill(t('st_meeting'), { k }), next ? fill(t('st_next'), { d: shortDay(next) }) : null].filter(Boolean).join(' · '); }
  if (nb === 'qt') { const days = new Set(list.map(noteDay)); let s = 0; while (days.has(addDaysISO(now, -s - (days.has(now) ? 0 : 1)))) s++;
    return fill(t('st_qt'), { m: new Set(list.map(noteDay).filter(d => d.startsWith(month))).size, s }); }
  if (nb === 'memo') return fill(t('st_memo'), { n: list.length });
  if (fieldsOf(nb).length) return fill(t('st_month'), { m: inMonth });
  return fill(t('st_custom'), { n: list.length });
}
const addDaysISO = (d, k) => new Date(Date.parse(d + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10);
function noteHub(all) {
  const now = today(), month = now.slice(0, 7);
  const acts = openActs(all), late = acts.filter(x => x.a.due && x.a.due < now).length;
  const praying = all.filter(n => n.nb === 'prayer' && (n.status || 'praying') === 'praying');
  const stat = (ic, n, label, cls = '') => el('div', { class: 'nh-stat ' + cls }, icon(ic, 16), el('b', {}, String(n)), el('small', {}, label));
  // 최근 12주 주마다 새로 쓴 노트 수
  const start = addDaysISO(now, -new Date(now + 'T12:00:00').getDay() - 77);
  const weeks = Array(12).fill(0);
  for (const n of all) { const k = Math.floor(dayDiff(dayOf(n.created || n.updated), start) / 7); if (k >= 0 && k < 12) weeks[k]++; }
  const max = Math.max(1, ...weeks);
  const board = el('section', { class: 'nh-board' },
    el('div', { class: 'nh-stats' },
      stat('note', all.length, t('nhTotal')),
      stat('plus', all.filter(n => dayOf(n.created || n.updated).startsWith(month)).length, t('nhMonth')),
      stat('check', acts.length, late ? fill(t('nhOverdue'), { n: late }) : t('nhActs'), late ? 'warn' : ''),
      stat('pray', praying.length, t('nhPraying'))),
    el('div', { class: 'nh-weeks' }, el('small', {}, t('nhWeeks')),
      el('div', { class: 'nh-bars' }, ...weeks.map((c, i) => el('i', { class: i === 11 ? 'now' : '', title: String(c), style: `height:${c ? 18 + 82 * c / max : 6}%` })))));
  // 챙길 것: 기한 있는 할 일 · 오늘 기도 · 다가오는 회의
  const watch = [];
  for (const x of acts.filter(x => x.a.due && dayDiff(x.a.due, now) <= 7).slice(0, 4)) watch.push(actLine(x, now));
  const notYet = praying.filter(n => !n.pray?.cnt?.[now]);
  if (notYet.length) watch.push(el('button', { type: 'button', class: 'nh-watch nb-purple', onclick: () => { Object.assign(filter, { nb: 'prayer', year: 0, status: '', tags: {} }); renderNotes(); } },
    nbIcon('prayer', 16), el('span', {}, fill(t('nhPrayToday'), { n: notYet.length })), icon('right', 15)));
  const meet = all.filter(n => n.nb === 'meeting' && n.f?.next && n.f.next >= now && dayDiff(n.f.next, now) <= 14).sort((a, b) => a.f.next.localeCompare(b.f.next))[0];
  if (meet) watch.push(el('button', { type: 'button', class: 'nh-watch nb-indigo', onclick: () => editNote(meet) },
    nbIcon('meeting', 16), el('span', {}, fill(t('nhNextMeet'), { d: shortDay(meet.f.next), m: meet.f.mtype || meet.title })), icon('right', 15)));
  const watchBox = el('section', { class: 'nh-sec' }, el('h3', { class: 'nh-h' }, icon('bell', 16), t('nhWatch')),
    watch.length ? el('div', { class: 'nh-watchlist' }, ...watch) : el('p', { class: 'nh-ok' }, icon('check', 15, 2.2), t('nhWatchNone')));
  // 노트북별: 머리(아이콘·이름·개수·현황) + 최근 노트 두 개
  const by = {};
  for (const n of all) (by[n.nb] ||= []).push(n);
  const open = nb => () => { Object.assign(filter, { nb, year: 0, status: '', tags: {} }); renderNotes(); };
  const rank = nb => (NB_ORDER.includes(nb) ? NB_ORDER.indexOf(nb) : 99);
  const groups = notebooksOf(notes).filter(nb => by[nb]?.length).sort((a, b) => rank(a) - rank(b)).map(nb => {
    const list = listNotes(notes, { nb }), [ic, color] = nbStyle(nb);
    return el('section', { class: `nh-nb nb-${color}` },
      el('button', { type: 'button', class: 'nh-nb-head', onclick: open(nb) }, nbIcon(nb, 18),
        el('div', { class: 'nh-nb-name' }, el('b', {}, nbName(nb), el('span', { class: 'nb-n' }, String(list.length))), el('small', {}, nbStat(nb, list, now))),
        el('span', { class: 'nh-more' }, t('nhSeeAll'), icon('right', 14))),
      el('div', { class: 'nh-rows' }, ...list.slice(0, 2).map(n => el('button', { type: 'button', class: 'nh-row', onclick: () => editNote(n) },
        el('span', { class: 'nh-t' }, noteLabel(n, t('noteUntitled'))),
        el('span', { class: 'nh-d' }, nb === 'prayer' ? t(n.status || 'praying') : shortDay(noteDay(n)))))));
  });
  const empty = NB_ORDER.filter(nb => !by[nb]?.length);
  const starts = empty.length ? el('section', { class: 'nh-sec' }, el('h3', { class: 'nh-h' }, icon('plus', 16), t('nhStart')),
    el('div', { class: 'nh-starts' }, ...empty.map(nb => el('button', { type: 'button', class: `nh-start nb-${nbStyle(nb)[1]}`, onclick: () => editNote({ nb, title: '', body: '', refs: [], status: '', f: {} }) }, nbIcon(nb, 16), nbName(nb))))) : null;
  return [board, watchBox, el('h3', { class: 'nh-h nh-h2' }, icon('columns', 16), t('nhByNb')), ...groups, starts].filter(Boolean);
}
const NB_ORDER = ['sermon', 'qt', 'prayer', 'meeting', 'family', 'study', 'memo'];
// 회의 노트북 맨 위: 모든 회의의 남은 할 일
function actsBoard(all) {
  const now = today(), acts = openActs(all), late = acts.filter(x => x.a.due && x.a.due < now).length;
  return el('section', { class: 'nh-board nb-indigo mt-board' },
    el('div', { class: 'mt-head' }, el('span', {}, icon('check', 16, 2.2), t('mtBoard')),
      el('small', {}, [fill(t('mtOpenN'), { n: acts.length }), late ? fill(t('nhOverdue'), { n: late }) : null].filter(Boolean).join(' · '))),
    acts.length ? el('div', { class: 'nh-watchlist' }, ...acts.slice(0, 8).map(x => actLine(x, now)),
      acts.length > 8 ? el('small', { class: 'mt-more' }, fill(t('mtMore'), { n: acts.length - 8 })) : null) : el('p', { class: 'nh-ok' }, icon('check', 15, 2.2), t('mtBoardNone')));
}

// 기도 현황표: 오늘·이번 주·이번 달·연속, 최근 4주 기도한 날, 기도제목마다 횟수
function prayBoard(all) {
  const now = today(), days = prayDays(all);
  const sum = (from, to) => Object.entries(days).filter(([d]) => d >= from && d <= to).reduce((a, [, c]) => a + c, 0);
  const d0 = new Date(now + 'T12:00:00Z'), back = k => new Date(d0 - k * 864e5).toISOString().slice(0, 10);
  let streak = 0; while (days[back(streak + (days[now] ? 0 : 1))]) streak++;
  const tl = { today: days[now] || 0, week: sum(back(d0.getUTCDay()), now), month: sum(now.slice(0, 8) + '01', now) };
  const stat = (ic, label, n) => el('div', { class: 'pb-stat' }, icon(ic, 16), el('b', {}, String(n)), el('small', {}, label));
  const max = Math.max(1, ...Object.values(days));
  const grid = el('div', { class: 'pb-grid', 'aria-label': t('prayLast4') },
    ...Array.from({ length: 28 }, (_, i) => { const d = back(27 - i), c = days[d] || 0;
      return el('i', { class: d === now ? 'now' : '', title: `${d} · ${c}`, style: c ? `background:color-mix(in srgb,var(--nb) ${Math.round(30 + 70 * c / max)}%,var(--surface-2))` : '' }); }));
  const rows = all.filter(n => (n.status || 'praying') === 'praying' || n.pray?.cnt).map(n => [n, prayTally(n, now)])
    .sort((a, b) => b[1].month - a[1].month || b[1].total - a[1].total).slice(0, 12);
  return el('section', { class: 'pray-board' },
    el('div', { class: 'pb-head' }, el('h3', {}, icon('tally', 18), t('prayBoard')), el('small', {}, t('prayBoardHelp'))),
    el('div', { class: 'pb-stats' }, stat('sun', t('evToday'), tl.today), stat('cal', t('thisWeek'), tl.week), stat('chart', t('thisMonth'), tl.month), stat('flame', t('prayStreak'), streak)),
    el('div', { class: 'pb-grid-wrap' }, el('small', {}, t('prayLast4')), grid),
    rows.length ? el('table', { class: 'pb-table' },
      el('thead', {}, el('tr', {}, el('th', {}, t('nb_prayer')), el('th', {}, t('thisWeek')), el('th', {}, t('thisMonth')), el('th', {}, t('prayTotal')), el('th', {}, ''))),
      el('tbody', {}, ...rows.map(([n, x]) => el('tr', { onclick: () => editNote(n) },
        el('td', {}, el('b', {}, noteLabel(n, t('noteUntitled'))), x.last ? el('small', {}, fill(t('prayLastOn'), { d: x.last.slice(5).replace('-', '/') })) : null),
        el('td', {}, String(x.week)), el('td', {}, String(x.month)), el('td', {}, el('b', {}, String(x.total))),
        el('td', {}, (n.status || 'praying') === 'praying' ? el('button', { type: 'button', class: 'ibtn pb-plus', title: t('prayedBtn'), 'aria-label': t('prayedBtn'), onclick: e => { e.stopPropagation(); prayedOnce(n); } }, icon('plus', 16, 2)) : null))))) : null);
}

// ── 노트 목록 한 줄: 날짜 · 성경 위치 · 첫 줄. 누르면 그 자리에서 펼쳐 봅니다
const firstLine = s => (s || '').split('\n').map(l => l.trim()).find(Boolean) || '';
const fieldLabel = (nb, k) => t(`f_${nb}_${k}`) || t('f_' + k);
const qWords = () => filter.q.toLowerCase().split(/\s+/).filter(w => w.length > 0);
const marked = text => (qWords().length ? markWords(text, qWords()) : [text]);
const opened = new Set();
// 칸마다 저장한 예전 양식 노트도 본문 하나로 합쳐 보여 줍니다 (저장 자료는 그대로)
const viewOf1 = n => composeForm(n, state.lang, noteDay(n));
function bodyView(n) {
  const v = viewOf1(n);
  return v.html ? richView(v.html) : v.body ? el('div', { class: 'peek-body' }, ...linkRefs(v.body)) : null;
}
const previewOf = n => (isForm(n.nb) ? summaryLine(viewOf1(n).body) : firstLine(n.body)) || fieldsOf(n.nb).filter(([, kind]) => kind === 'area' || kind === 'top').map(([k]) => firstLine(n.f?.[k])).find(Boolean) || firstLine(n.pray?.answer) || n.pray?.log.at(-1)?.x || '';
function noteRow(n) {
  const open = opened.has(n.id), day = noteDay(n), d = new Date(day + 'T12:00:00'), thisYear = day.slice(0, 4) === today().slice(0, 4);
  const hit = qWords().length ? hitSnippet(n, qWords()) : null;
  const preview = previewOf(n);
  const where = n.refs.length ? rangeLabel(n.refs[0]) + (n.refs.length > 1 ? ` +${n.refs.length - 1}` : '') : '';
  const row = el('article', { class: `nl-item nb-${nbStyle(n.nb)[1]}${open ? ' open' : ''}`, 'data-id': n.id },
    el('button', { type: 'button', class: 'nl-head', 'aria-expanded': String(open), onclick: () => {
      if (open) opened.delete(n.id); else opened.add(n.id);
      const next = noteRow(n); row.replaceWith(next); next.querySelector('.nl-head').focus({ preventScroll: true });
    } },
      el('span', { class: 'nl-date' }, el('b', {}, d.toLocaleDateString(state.lang, { month: 'short', day: 'numeric' })),
        el('small', {}, thisYear ? d.toLocaleDateString(state.lang, { weekday: 'short' }) : day.slice(0, 4))),
      el('span', { class: 'nl-main' },
        el('span', { class: 'nl-top' }, where ? el('b', { class: 'nl-ref' }, where) : null, el('span', { class: 'nl-nb' }, nbName(n.nb)),
          n.nb === 'prayer' ? el('span', { class: `badge ${n.status || 'praying'}` }, t(n.status || 'praying')) : null,
          n.archived ? el('span', { class: 'arc-badge' }, icon('archive', 12), fill(t('archiveOn'), { d: new Date(n.archived + 'T12:00:00').toLocaleDateString(state.lang, { month: 'short', day: 'numeric' }) })) : null),
        n.title ? el('span', { class: 'nl-title' }, ...marked(n.title)) : null,
        hit ? el('span', { class: 'nl-first' }, ...hit) : preview ? el('span', { class: 'nl-first' }, preview) : n.title ? null : el('span', { class: 'nl-first' }, t('noteUntitled'))),
      icon('down', 16)),
    open ? noteBodyView(n) : null);
  return row;
}
function noteBodyView(n) {
  const f = n.f || {}, p = n.pray;
  const fields = isForm(n.nb) ? [] : fieldsOf(n.nb).filter(([k]) => f[k]);
  return el('div', { class: 'nl-body' },
    fields.length ? el('dl', { class: 'nl-fields' }, ...fields.map(([k]) => el('div', {}, el('dt', {}, fieldLabel(n.nb, k)), el('dd', {}, ...linkRefs(f[k]))))) : null,
    bodyView(n),
    p?.who || p?.answer || p?.log.length ? el('dl', { class: 'nl-fields' },
      p.who ? el('div', {}, el('dt', {}, t('prayWho')), el('dd', {}, p.who)) : null,
      p.answer ? el('div', {}, el('dt', {}, t('prayAnswer')), el('dd', {}, ...linkRefs(p.answer))) : null,
      p.log.length ? el('div', {}, el('dt', {}, t('prayLog')), el('dd', {}, p.log.slice(-5).map(e => `${e.d} ${e.x}`).join('\n'))) : null) : null,
    n.nb === 'prayer' && (n.status || 'praying') === 'praying' && !n.archived ? prayedRow(n) : null,
    n.nb === 'meeting' ? actsRow(n) : null,
    n.refs.length ? el('div', { class: 'nl-chips' }, ...n.refs.map(r => el('button', { type: 'button', class: 'nl-refbtn', onclick: openRef(r) }, icon('book', 13), rangeLabel(r)))) : null,
    n.tags?.length ? el('div', { class: 'nl-chips' }, ...n.tags.map(k => el('button', { type: 'button', class: 'nl-tag', onclick: () => { filter.tag = k; renderNotes(); } }, '#' + k))) : null,
    el('div', { class: 'nl-acts' },
      el('button', { type: 'button', class: 'ghost danger', onclick: () => { if (!confirm(t('noteDeleteAsk'))) return; deleteNote(n.id); opened.delete(n.id); renderNotes(); refreshPeek(); toast(t('noteDeleted')); } }, icon('trash', 16), t('noteDelete')),
      el('button', { type: 'button', class: 'ghost', onclick: () => toggleArchive(n) }, icon(n.archived ? 'undo' : 'archive', 16), t(n.archived ? 'noteUnarchive' : 'noteArchive')),
      el('button', { type: 'button', class: 'primary', onclick: () => editNote(n) }, icon('pen', 16), t('editNote'))));
}
// 회의 노트 카드: 결정 사항 한 줄, 못 끝낸 할 일 (동그라미를 누르면 마침)
function actsRow(n) {
  const open = (n.acts || []).filter(a => !a.done);
  const dec = (n.one ? sectionText(n.body, 'decide') : n.f?.decide || '').trim().split('\n')[0];
  if (!open.length && !dec) return null;
  const toggle = a => e => { e.stopPropagation(); putNote(checkAct(structuredClone(n), a.id, today())); toast(t('mtActDone')); };
  return el('div', { class: 'mt-card' },
    dec ? el('div', { class: 'mt-dec' }, icon('check', 14, 2.2), el('span', {}, dec)) : null,
    ...open.slice(0, 3).map(a => el('div', { class: 'mt-act' + (a.due && a.due < today() ? ' late' : '') },
      el('button', { type: 'button', class: 'chk', 'aria-label': t('mtActDone'), onclick: toggle(a) }, icon('check', 12, 2.4)),
      el('span', { class: 'mt-x' }, a.x), a.who ? el('span', { class: 'mt-who' }, a.who) : null, dueLabel(a.due, today()))),
    open.length > 3 ? el('small', { class: 'mt-more' }, fill(t('mtMore'), { n: open.length - 3 })) : null);
}
// 「기도했어요」 한 번 누를 때마다 오늘 횟수 +1
function prayedRow(n) {
  const tl = prayTally(n, today());
  return el('div', { class: 'prayed-row' },
    el('button', { type: 'button', class: 'prayed-btn' + (tl.today ? ' on' : ''), onclick: e => { e.stopPropagation(); prayedOnce(n); } }, icon('pray', 16), t('prayedBtn'), tl.today ? el('b', {}, '×' + tl.today) : null),
    el('span', { class: 'small' }, fill(t('prayedSum'), { w: tl.week, m: tl.month, a: tl.total })));
}
function prayedOnce(n) {
  const c = structuredClone(n), k = addPrayed(c, today());
  putNote(c);
  toast(fill(t('prayedToast'), { n: k }));
}

// 노트북을 고르면: 연도와 그 노트북의 고르는 칸(설교자·기도 대상…)으로 거르기, 기도제목은 상태와 개수도
const tk = (k, alt) => t(k) ?? t(alt) ?? '';
function renderNbFilter(chip) {
  const nb = filter.nb;
  if (!nb || (nb !== 'prayer' && !fieldsOf(nb).length)) return [];
  const all = listNotes(notes, { nb });
  const { years, tags } = nbStats(all, nb);
  const row = (...xs) => el('div', { class: 'chips' }, ...xs);
  const set = (k, v) => () => { filter[k] = filter[k] === v ? (k === 'year' ? 0 : '') : v; renderNotes(); };
  const setTag = (k, v) => () => { filter.tags = { ...filter.tags, [k]: filter.tags[k] === v ? '' : v }; renderNotes(); };
  const parts = [];
  if (nb === 'prayer') {
    const st = prayStats(all).st, cur = prayStats(filter.year ? all.filter(n => prayYear(n) === filter.year) : all).st;
    parts.push(el('div', { class: 'pray-sum' }, fill(t('praySummary'), { p: cur.praying, a: cur.answered, c: cur.closed })));
    parts.push(row(chip(t('prayAll'), !filter.status, () => { filter.status = ''; renderNotes(); }), ...PRAY_STATUS.map(k => chip(`${t(k)} ${st[k]}`, filter.status === k, set('status', k)))));
  }
  if (years.length > 1 || filter.year) parts.unshift(row(chip(t('allYears'), !filter.year, () => { filter.year = 0; renderNotes(); }), ...years.map(y => chip(fill(t('prayYearN'), { y }), filter.year === y, set('year', y)))));
  if (nb === 'prayer') parts.unshift(fold('prayer', t('prayBoard'), [prayBoard(all)])); // 현황표는 맨 위(접어 둠)
  for (const k of tagKeys(nb)) {
    const vals = tags[k] || [];
    if (!vals.length) continue;
    const name = k === 'who' ? t('prayWho') : t(`f_${nb}_${k}`) || t('f_' + k);
    parts.push(row(el('span', { class: 'small chip-label' }, name), chip(fill(t('allOf'), { k: name }), !filter.tags[k], () => { filter.tags = { ...filter.tags, [k]: '' }; renderNotes(); }),
      ...vals.map(v => chip(v, filter.tags[k] === v, setTag(k, v)))));
  }
  return parts;
}
// 책갈피 전체: 최근 단 순서 또는 성경 순서, 누르면 그곳으로, ✕로 빼기
let bmOrder = 'recent';
function renderBookmarks() {
  const chip = (k, label) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(bmOrder === k), onclick: () => { bmOrder = k; renderBookmarks(); } }, label);
  $('bmSort').replaceChildren(chip('recent', t('bmRecent')), chip('bible', t('bmBible')), el('span', { class: 'small bm-count' }, fill(t('bmCount'), { n: state.marks.length })));
  const list = state.marks.map((m, i) => ({ ...m, i }));
  if (bmOrder === 'bible') list.sort((a, b) => a.book - b.book || a.chapter - b.chapter || (a.verse || 0) - (b.verse || 0));
  if (!list.length) { $('bmList').replaceChildren(el('p', { class: 'small' }, t('bmEmpty'))); return; }
  const version = state.versions[0];
  $('bmList').replaceChildren(...list.map(m => {
    const text = el('span', { class: 'mark-text' });
    if (m.verse) loadBook(version, m.book).then(bk => { text.textContent = bk[m.chapter - 1]?.[m.verse - 1] || ''; }).catch(() => {});
    else text.textContent = t('bmChapter');
    return el('div', { class: 'bm-row' },
      el('button', { type: 'button', class: 'mark-row bm-go', onclick: openRef(m) }, el('span', { class: 'mark-ref' }, refLabel(m)), text),
      el('button', { type: 'button', class: 'x-btn bm-del', 'aria-label': t('bmRemove'), onclick: () => {
        const k = state.marks.findIndex(x => x.book === m.book && x.chapter === m.chapter && (x.verse || null) === (m.verse || null));
        if (k >= 0) state.marks.splice(k, 1);
        save(); document.dispatchEvent(new Event('marks')); renderBookmarks();
      } }, icon('close', 14)));
  }));
}
function renderMarks() {
  const chip = (label, on, onclick, cls = 'chip') => el('button', { type: 'button', class: cls, 'aria-pressed': String(on), onclick }, label);
  $('markFilters').replaceChildren(
    chip(t('notesAll'), !markFilter.color && !markFilter.icon, () => { markFilter = { color: '', icon: '' }; renderMarks(); }),
    ...HL_COLORS.map(c => el('button', { type: 'button', class: `swatch hl-${c}`, 'aria-label': t('color_' + c), 'aria-pressed': String(markFilter.color === c), onclick: () => { markFilter = { color: markFilter.color === c ? '' : c, icon: '' }; renderMarks(); } })),
    ...[...new Set(Object.values(state.hl).map(m => m.i).filter(Boolean))].map(i => chip(i, markFilter.icon === i, () => { markFilter = { color: '', icon: markFilter.icon === i ? '' : i }; renderMarks(); })));
  const list = listMarks(state.hl, markFilter);
  // 칠한 날짜별로 묶어 보여 줍니다 (많으면 연·월별, 그때는 줄마다 날짜)
  const row = (m, showDate) => el('button', { type: 'button', class: `mark-row${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: openRef(m) },
    el('span', { class: 'mark-ref' }, `${m.i ? m.i + ' ' : ''}${refLabel(m)}`, showDate && m.t ? el('small', { class: 'mark-date' }, markDate(m.t, state.lang)) : null),
    el('span', { class: 'mark-text' }, m.c || !m.p ? m.x || '' : m.p.map(x => `“${x[4]}”`).join(' · ')));
  const groups = groupMarks(list.slice(0, 300), state.lang);
  $('markList').replaceChildren(...(list.length ? groups.flatMap(g => [
    el('h4', { class: 'mark-group' }, el('span', {}, g.label || t('markNoDate')), el('small', {}, String(g.items.length))),
    ...g.items.map(m => row(m, g.month))]) : [el('p', { class: 'small' }, t('marksEmpty'))]));
}

// ── 노트 쓰기
let editing = null, rich = null, template = null; // template: 새 노트에 넣어 둔 양식 (손대지 않았으면 노트북을 바꿀 때 함께 바꿈)
export function editNote(n, { dock = false } = {}) {
  editing = structuredClone(n);
  caretBlock = null; dockSaved = false;
  $('noteTitle').value = n.title || '';
  template = null;
  if (isForm(editing.nb) && !editing.one) {
    if (!editing.id && !editing.body) fillTemplate();
    else {
      const v = viewOf1(editing);
      if (Object.keys(editing.f || {}).length || editing.acts?.length) editing.old = { body: editing.body || '', f: { ...editing.f }, acts: structuredClone(editing.acts || []) };
      Object.assign(editing, v, { one: 1 });
    }
  }
  if (editing.html) $('noteBody').html = editing.html; else $('noteBody').value = editing.body || '';
  if (rich && rich.lang !== state.lang) { rich.build(); rich.lang = state.lang; }
  rich?.closePop();
  $('noteMore').open = false;
  renderEditor();
  $('noteDelete').hidden = !n.id;
  $('noteArchive').hidden = !n.id;
  $('noteArchive').replaceChildren(icon(n.archived ? 'undo' : 'archive', 18), el('span', {}, t(n.archived ? 'noteUnarchive' : 'noteArchive')));
  $('noteTagInput').value = ''; $('noteRefInput').value = ''; $('noteRefErr').hidden = true; $('prayLogText').value = '';
  const dlg = $('noteDlg');
  if (dlg.open && docked !== dock) dlg.close();
  if (docked !== dock) setDock(dock); else renderDockBtn();
  if (!dlg.open) { if (dock) dlg.show(); else dlg.showModal(); }
  if (dock) sermon.close(); else sermon.onEditorOpen(editing.nb, !n.id);
  if (template !== null) template = $('noteBody').value; // 창이 보여야 줄바꿈까지 읽힙니다
  renderMeet();
  $('noteDlg').style.setProperty('--dh', $('noteDlg').querySelector('.dialog-head').offsetHeight + 'px'); // 도구 막대가 머리 아래에 붙도록
  if (!n.id && (!dock || canFocus())) $('noteTitle').focus(); // 붙인 노트는 휴대폰에서 키보드를 바로 띄우지 않음
  $('noteDlg').scrollTop = 0;
  opening = signature();
  renderStatus();
}
// ── 저장 상태·글자 수·취소. 열었을 때와 달라졌으면 「저장 안 됨」
let opening = '';
function signature() {
  const e = editing, fresh = !e.id, p = e.pray;
  const f = Object.entries(e.f || {}).filter(([k, v]) => v && !(fresh && k === 'date' && v === today())).sort();
  return JSON.stringify([$('noteTitle').value.trim(), $('noteBody').html.replace(/<div><br><\/div>/g, ''), fresh ? '' : [e.nb, e.status || ''], e.refs, f, e.tags || [],
    e.nb === 'prayer' && p ? [p.who, p.on, p.answer, fresh ? '' : p.year, p.log, p.cnt || {}] : '',
    ...['noteTagInput', 'noteRefInput', 'prayLogText'].map(id => $(id)?.value.trim() || '')]);
}
const dirty = () => Boolean($('noteDlg').open && editing && signature() !== opening);
function renderStatus() {
  if (!editing) return;
  const changed = signature() !== opening, n = [...$('noteBody').value].length, over = $('noteBody').value.length > BODY_MAX;
  const at = editing.updated ? new Date(editing.updated).toLocaleString(state.lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  $('noteState').className = 'ne-state ' + (changed ? 'dirty' : editing.id ? 'saved' : 'new');
  const off = navigator.onLine === false ? ' · ' + t('spOffline') : '';
  $('noteState').textContent = (changed ? t('neUnsaved') : editing.id ? `${t('neSaved')}${at ? ' · ' + at : ''}` : t('neNew')) + off;
  $('noteCount').classList.toggle('over', over);
  $('noteCount').textContent = fill(t(over ? 'neOver' : 'neCount'), { n: n.toLocaleString(state.lang), max: BODY_MAX.toLocaleString(state.lang) });
}
/** 닫기: 저장 안 한 내용이 있으면 한 번 묻습니다 → 닫았으면 true */
function closeEditor() {
  // 붙인 노트: 묻지 않고 저장하고 닫음 (쓰는 동안 자동 저장도 하므로)
  if (docked) {
    const empty = !$('noteTitle').value.trim() && !$('noteBody').value.trim();
    if (!empty && (dirty() || dockSaved)) $('noteForm').requestSubmit(); else $('noteDlg').close();
    return true;
  }
  if (dirty() && !confirm(t(editing.id ? 'neDiscardEdit' : 'neDiscardNew'))) return false;
  $('noteDlg').close();
  if (isView('mine')) renderNotes();
  return true;
}
function renderTags() {
  const tags = (editing.tags ||= []);
  $('noteTags').replaceChildren(...tags.map((k, i) => el('button', { type: 'button', class: 'nl-tag on', 'aria-label': `${t('noteDelete')} #${k}`, onclick: () => { tags.splice(i, 1); renderTags(); renderStatus(); } }, '#' + k, icon('close', 12))));
  const used = {};
  for (const n of Object.values(notes)) if (!n.deleted) for (const k of n.tags || []) used[k] = (used[k] || 0) + 1;
  const hints = Object.keys(used).filter(k => !tags.includes(k)).sort((a, b) => used[b] - used[a]).slice(0, 8);
  $('noteTagHints').replaceChildren(...hints.map(k => el('button', { type: 'button', class: 'nl-tag', onclick: () => { editing.tags = cleanTags([...tags, k]); renderTags(); renderStatus(); } }, icon('plus', 12), k)));
  $('noteTagInput').placeholder = t('neTagPh');
}
function addTags() {
  const raw = $('noteTagInput').value;
  if (!raw.trim()) return;
  editing.tags = cleanTags([...(editing.tags || []), ...raw.split(/[,，#]/)]);
  $('noteTagInput').value = '';
  renderTags();
}
// 연결한 말씀: 본문을 함께 보여 주는 인용 카드
function quoteCard(r, i) {
  const text = el('blockquote', {}, '…'), version = state.versions[0];
  loadBook(version, r.book).then(bk => {
    const ch = bk[r.chapter - 1] || [], from = r.verse || 1, to = r.verse ? r.to || r.verse : Math.min(3, ch.length);
    const body = ch.slice(from - 1, to).map((x, k) => (to > from ? `${from + k} ` : '') + x).join(' ');
    text.textContent = body + (!r.verse && ch.length > to ? ' …' : '');
  }).catch(() => { text.textContent = ''; });
  return el('figure', { class: 'ne-quote' }, text,
    el('figcaption', {}, el('button', { type: 'button', class: 'link', onclick: openRef(r) }, icon('book', 14), rangeLabel(r)), el('small', {}, VERSIONS[version].short)),
    el('button', { type: 'button', class: 'ne-quote-x', 'aria-label': `${t('noteDelete')} ${rangeLabel(r)}`, onclick: () => { editing.refs.splice(i, 1); renderEditor(); renderStatus(); } }, icon('close', 13)));
}
function renderEditor() {
  const nbs = notebooksOf(notes);
  if (!nbs.includes(editing.nb)) nbs.push(editing.nb);
  options($('noteNb'), [...nbs.map(nb => [nb, nbName(nb)]), ['+', t('notebookNew')]], editing.nb);
  $('noteStatusBox').hidden = editing.nb !== 'prayer';
  options($('noteStatus'), PRAY_STATUS.map(k => [k, t(k)]), editing.status || 'praying');
  renderPray();
  renderForm();
  renderMeet();
  const nb = editing.nb;
  $('noteDlgIcon').replaceChildren(nbIcon(nb, 20));
  $('noteDlgTitle').textContent = editing.id ? nbName(nb) : fill(t('noteNewOf'), { nb: nbName(nb) });
  $('noteTitleLbl').textContent = tk('ttl_' + nb, 'noteTitle');
  $('noteRefsLbl').textContent = tk('refs_' + nb, 'noteRefs');
  $('noteBodyLbl').textContent = tk('body_' + nb, 'noteBody');
  $('noteTitle').placeholder = $('noteTitleLbl').textContent;
  $('noteRefInput').placeholder = t('noteRefPh');
  $('noteRefs').replaceChildren(...editing.refs.map(quoteCard));
  renderTags();
  renderBodyRefs();
  $('noteAddRef').hidden = !passage || editing.refs.some(r => r.book === passage.book && r.chapter === passage.chapter && !r.verse);
}
// 쓰는 글(본문·칸) 속 「요 3:16」 → 아래에 말씀 칩: 누르면 그 말씀 보기, ＋ 누르면 연결한 말씀에 넣기
function renderBodyRefs() {
  const texts = [$('noteBody').value, ...Object.values(editing.f || {}), editing.pray?.answer || '', ...(editing.pray?.log || []).map(e => e.x)];
  const seen = new Set(), found = [];
  for (const f of texts.flatMap(x => findRefs(x))) { const k = JSON.stringify(f.ref); if (!seen.has(k)) { seen.add(k); found.push(f.ref); } }
  const linked = r => editing.refs.some(x => x.book === r.book && x.chapter === r.chapter && (x.verse || null) === (r.verse || null) && (x.to || null) === (r.to || null));
  $('noteBodyRefs').hidden = !found.length;
  $('noteBodyRefs').replaceChildren(el('span', { class: 'small' }, icon('link', 13), t('bodyRefs')),
    ...found.slice(0, 12).map(r => el('span', { class: 'chip body-ref' + (linked(r) ? ' on' : '') },
      el('button', { type: 'button', class: 'link', onclick: () => (sermon.isOpen() ? sermon.show(r) : openRef(r)()) }, icon('book', 14), rangeLabel(r)),
      linked(r) ? el('span', { class: 'br-ok', title: t('bodyRefLinked') }, icon('check', 13, 2.4))
        : el('button', { type: 'button', class: 'link br-add', title: t('bodyRefAdd'), 'aria-label': t('bodyRefAdd'), onclick: () => { editing.refs.push({ ...r }); renderEditor(); } }, icon('plus', 14, 2.2)))));
}
// 양식 노트: 제목 + 본문 하나. 말씀 연결·태그는 본문 아래 접는 칸으로
function fillTemplate() {
  editing.one = 1;
  editing.body = formTemplate(editing.nb, state.lang, today(), editing.f || {});
  editing.html = '';
  template = editing.body;
}
function renderForm() {
  const form = isForm(editing.nb), more = $('noteMore'), refs = $('noteRefsBox'), tags = $('noteTagsBox');
  more.hidden = !form;
  $('noteBodyLbl').hidden = form;
  if (form) {
    if (refs.parentElement !== more) more.append(refs, tags);
    if (editing.refs.length || editing.tags?.length) more.open = true;
  } else if (refs.parentElement === more) {
    $('noteForm').querySelector('.rich-box').before(refs);
    $('noteDelete').before(tags);
  }
}
function changeNotebook(nb) {
  const pristine = !editing.id && !dirty();
  const untouched = !editing.id && (template !== null ? $('noteBody').value === template : !$('noteBody').value);
  editing.nb = nb;
  if (untouched) {
    template = null; editing.body = ''; editing.html = ''; delete editing.one;
    if (isForm(nb)) fillTemplate();
    $('noteBody').value = editing.body;
    if (template !== null) template = $('noteBody').value;
  } else if (isForm(nb)) editing.one = 1;
  renderEditor();
  if (pristine) opening = signature();
}
// 본문의 「■ 항목」 아래에 줄 넣기 (항목이 없으면 끝에 만듭니다). 서식은 그대로 둡니다
function insertLines(key, heading, lines) {
  const ed = $('noteBody'), nodes = [...ed.childNodes];
  const line = x => el('div', {}, x);
  const at = nodes.findIndex(x => headKey(x.textContent) === key);
  if (at < 0) ed.append(el('div', {}, el('br')), line('■ ' + heading), ...lines.map(line));
  else {
    let end = at + 1;
    while (end < nodes.length && !/^\s*■/.test(nodes[end].textContent)) end++;
    const inside = nodes.slice(at + 1, end);
    const last = inside.filter(x => !isBlankLine(x.textContent)).at(-1) || nodes[at];
    for (const x of inside) if (x.textContent.trim() && isBlankLine(x.textContent)) x.remove(); // 「☐ 」 빈 줄
    last.after(...lines.map(line));
  }
  ed.dispatchEvent(new Event('input', { bubbles: true }));
}
// 서식 있는 본문에서 빈 항목 지우기
function pruneEditor(ed) {
  const groups = [];
  for (const x of [...ed.childNodes]) {
    if (/^\s*■/.test(x.textContent)) groups.push({ head: x, rest: [] });
    else groups.at(-1)?.rest.push(x);
  }
  const empty = x => isBlankLine(x.textContent) && !(x.querySelector?.('img,table,hr') || /^(IMG|TABLE|HR)$/.test(x.nodeName));
  for (const g of groups) {
    if (!headKey(g.head.textContent) || g.head.querySelector?.('br + *')) continue;
    if (g.rest.every(empty)) { g.head.remove(); for (const x of g.rest) x.remove(); }
    else for (const x of g.rest) if (x.textContent.trim() && empty(x)) x.remove();
  }
}
// 도구 막대 「말씀」: 적은 구절의 본문을 가져옵니다 (처음 값은 연결한 말씀)
async function pickVerse() {
  if (docked) { toast(t('dockHowPut')); return null; } // 붙인 노트: 읽기 화면에서 절을 골라 「노트에 넣기」
  if ($('noteDlg').open) { sermon.isOpen() ? sermon.focusFind() : sermon.openPane(); return null; } // 성경 창에서 고르기 (커서 위치에 넣음)
  const linked = editing.refs.find(r => r.verse);
  const raw = (prompt(t('rtVerseAsk'), linked ? rangeLabel(linked) : '') || '').trim();
  if (!raw) return null;
  const r = verseRef(raw);
  const version = state.versions[0];
  const chapter = r ? (await loadBook(version, r.book).catch(() => null))?.[r.chapter - 1] : null;
  const to = r ? Math.min(r.to || r.verse, r.verse + 29, chapter?.length || 0) : 0;
  if (!chapter || r.verse > to) { toast(t('rtVerseBad')); return null; }
  const text = chapter.slice(r.verse - 1, to).map((x, i) => (to > r.verse ? `${r.verse + i} ` : '') + x).join(' ');
  return { text, label: `${rangeLabel({ ...r, to: to > r.verse ? to : null })} (${VERSIONS[version].short})` };
}
// 서식이 있으면 html 도 저장 (없으면 글만)
function richHtml() {
  const html = $('noteBody').html;
  return hasFormat(html) ? { html } : { html: '' };
}
// 회의 노트: 지난 회의 할 일 가져오기 · 안건 양식 넣기 · 회의록 공유
function applyTpl(id) {
  const tp = meetingTpl(id, state.lang);
  insertLines('agenda', headName('agenda', state.lang), tp.agenda.split('\n'));
  if (!$('noteTitle').value.trim()) $('noteTitle').value = tp.title;
}
const editorActs = () => readForm($('noteBody').value, 'meeting', { f: editing.f, acts: editing.acts }, today());
function renderMeet() {
  const on = editing.nb === 'meeting';
  $('meetTpl').hidden = $('meetBox').hidden = !on;
  if (!on) return;
  $('meetTpl').replaceChildren(el('span', { class: 'mt-tpl-l' }, icon('clipboard', 14), t('mtTpl')),
    el('div', { class: 'mt-tpls' }, ...MEETING_TPLS.map(id => { const tp = meetingTpl(id, state.lang); return el('button', { type: 'button', class: 'chip', onclick: () => applyTpl(id) }, icon(tp.icon, 15), tp.name); })));
  const now = editorActs();
  const carry = carryActs(notes, { ...editing, f: now.f, acts: now.acts.map(a => ({ ...a })) })
    .filter(c => !now.acts.some(a => a.x === c.x));
  $('meetBox').replaceChildren(...[
    carry.length ? el('button', { type: 'button', class: 'mt-carry', onclick: () => {
      (editing.acts ||= []).push(...carry);
      insertLines('acts', headName('acts', state.lang), carry.map(actText));
      renderMeet();
    } }, icon('refresh', 15), fill(t('mtCarry'), { n: carry.length })) : null,
    el('button', { type: 'button', class: 'mt-share', onclick: shareMinutes }, icon('share', 16), t('mtShare'))].filter(Boolean));
}
async function shareMinutes() {
  const n = { ...editing, title: $('noteTitle').value.trim(), body: pruneForm($('noteBody').value) };
  const text = meetingText(n, t, r => rangeLabel(r));
  if (navigator.share) { try { await navigator.share({ title: n.title || t('nb_meeting'), text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); toast(t('mtShared')); } catch { toast(t('error')); }
}
// 「요 3:16-21」처럼 적어 말씀 연결
function addRefFromInput() {
  const raw = $('noteRefInput').value.trim();
  if (!raw) return;
  const [r] = parseRef(raw.replace(/\s*[-~–]\s*\d+\s*[절장편]?\s*$/, ''));
  const to = Number(/[-~–]\s*(\d+)\s*절?\s*$/.exec(raw)?.[1]);
  if (!r || !r.chapter) { $('noteRefErr').textContent = t('noteRefBad'); $('noteRefErr').hidden = false; return; }
  $('noteRefErr').hidden = true;
  editing.refs.push({ book: r.book, chapter: r.chapter, verse: r.verse, ...(r.verse && to > r.verse ? { to } : {}) });
  $('noteRefInput').value = '';
  renderEditor();
}
// 기도제목 칸: 연도·대상·응답·이력 (고치는 대로 editing.pray 에 바로 담습니다)
function renderPray() {
  const on = editing.nb === 'prayer';
  $('prayBox').hidden = !on;
  if (!on) return;
  const p = (editing.pray = cleanPray(editing.pray));
  if (!p.year) p.year = prayYear(editing);
  $('prayYear').value = p.year;
  $('prayWho').value = p.who;
  $('prayWho').placeholder = t('prayWhoPh');
  $('prayWhoList').replaceChildren(...prayStats(listNotes(notes, { nb: 'prayer' })).who.map(w => el('option', { value: w })));
  $('prayAnsBox').hidden = editing.status !== 'answered';
  $('prayOn').value = p.on;
  $('prayAnswer').value = p.answer;
  $('prayLogDay').value ||= today();
  $('prayLogText').placeholder = t('prayLogPh');
  const tl = prayTally(editing, today());
  $('prayCount').replaceChildren(icon('tally', 16), el('span', {}, fill(t('prayedSum'), { w: tl.week, m: tl.month, a: tl.total })),
    el('button', { type: 'button', class: 'prayed-btn' + (tl.today ? ' on' : ''), onclick: () => { const k = addPrayed(editing, today()); toast(fill(t('prayedToast'), { n: k })); renderPray(); } }, icon('pray', 16), t('prayedBtn'), tl.today ? el('b', {}, '×' + tl.today) : null));
  renderPrayLog();
}
function renderPrayLog() {
  const log = editing.pray.log;
  $('prayLog').replaceChildren(...log.map((e, i) => el('li', {}, el('time', {}, e.d), el('span', {}, e.x),
    el('button', { type: 'button', class: 'link', 'aria-label': t('noteDelete'), onclick: () => { log.splice(i, 1); renderPrayLog(); } }, '✕'))).reverse());
}
function addPrayLog() {
  const x = $('prayLogText').value.trim();
  if (!x) return;
  editing.pray.log.push({ d: $('prayLogDay').value || today(), x });
  editing.pray = cleanPray(editing.pray);
  $('prayLogText').value = '';
  renderPrayLog();
}
function newNote(refs = [], opts = {}) { editNote({ nb: filter.nb || 'qt', title: '', body: '', refs, status: '', f: filter.tags && filter.nb ? Object.fromEntries(Object.entries(filter.tags).filter(([k, v]) => v && k !== 'who')) : {} }, opts); }

// ── 마이홈 기록 가져오기 (마이홈 '성경 기록 내보내기' 파일)
async function importFile(file) {
  const status = $('importStatus');
  try {
    const data = JSON.parse(await file.text());
    if (data?.app !== 'myhome') throw new Error('format');
    status.textContent = t('importing');
    const books = [...new Set((data.highlights || []).map(r => Number(r.book)).filter(b => b >= 0 && b < 66))];
    const texts = Object.fromEntries(await Promise.all(books.map(async b => [b, await loadBook('krv', b).catch(() => [])])));
    const { hl, notes: list, words, counts } = convertMyHome(data, (b, c, v) => texts[b]?.[c - 1]?.[v - 1] || '');
    state.hl = mergeImported(state.hl, hl);
    state.words = mergeWords(state.words, words);
    save();
    for (const n of list) putNote(n);
    paintStudy();
    status.textContent = fill(t('imported'), { h: counts.whole + counts.parts, n: counts.notes, w: counts.words }) + (counts.skipped ? ' ' + fill(t('importSkipped'), { n: counts.skipped }) : '');
  } catch { status.textContent = t('importFail'); }
}

export function initStudy(goTo, pastor) {
  $('importFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };
  go = goTo;
  initMemo();
  initQuestions({ go: goTo, toast, rangeLabel, repaint: paintStudy, ...pastor });
  $('selAsk').onclick = () => { const refs = rangesOf(passage, sel); clearSel(); newQuestion(refs); };
  $('chapterAsk').onclick = () => peekQuestions({ book: passage.book, chapter: passage.chapter, verse: null });
  $('selColors').replaceChildren(...HL_COLORS.map(c => el('button', { type: 'button', class: `swatch hl-${c}`, 'data-c': c, 'aria-label': t('color_' + c), onclick: e => mark({ c: e.currentTarget.getAttribute('aria-pressed') === 'true' ? null : c }) })),
    el('button', { type: 'button', class: 'swatch clear', 'aria-label': t('hlClear'), onclick: () => mark({ c: null }) }, '✕'));
  $('selClose').onclick = clearSel;
  $('selIcon').onclick = openIcons;
  $('selNote').onclick = () => openPick(rangesOf(passage, sel));
  $('selMemo').onclick = () => { const refs = rangesOf(passage, sel), v = refs[0]?.verse; const old = v ? memosAt(notes, passage.book, passage.chapter, v)[0] : null; clearSel(); openMemo(old ? old.refs : refs, old); };
  $('selBookmark').onclick = bookmark;
  $('selCopy').onclick = copy;
  $('selShare').onclick = share;
  $('selImage').onclick = openImage;
  $('imageFile').onchange = e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const im = new Image();
    im.onload = () => { if (myPhoto) URL.revokeObjectURL(myPhoto.src); myPhoto = im; pickBack('mine'); };
    im.src = URL.createObjectURL(file);
  };
  $('selToday').onclick = () => {
    const [r] = rangesOf(passage, sel);
    state.myVerses = setMyVerse(state.myVerses, today(), r);
    save(); clearSel(); toast('✦ ' + t('votdSet'));
  };
  $('selDict').onclick = () => openDict({ book: passage.book, chapter: passage.chapter, lang: VERSIONS[passage.shown[0].v].lang.slice(0, 2),
    verses: [...sel].sort((a, b) => a - b).map(n => ({ n, text: verseText(n) })) });
  if ($('selUnderstand') && $('understandDlg') && $('understandOut')) $('selUnderstand').onclick = () => openUnderstand({ book: passage.book, chapter: passage.chapter, lang: VERSIONS[passage.shown[0].v].lang.slice(0, 2),
    verses: passage.shown[0].verses, selected: [...sel] });
  $('wordsQ').oninput = e => { wordFind.q = e.target.value; renderWordPane(); };
  $('wordList').addEventListener('words', renderWordPane); // 낱말을 지운 뒤 개수·고를 권 다시
  initListBar(() => { if (isView('mine')) renderNotes(); });
  onView(v => { if (v !== 'mine') setListBar(null); });
  initDict(goTo);
  initUnderstand(goTo, rangeLabel);
  $('imageSave').onclick = saveImage;
  $('imageShare').onclick = shareImage;
  $('chapterNotes').onclick = () => peekNotes(notesIn(notes, passage.book, passage.chapter)[0] || [], { book: passage.book, chapter: passage.chapter, verse: null });
  $('peekNew').onclick = () => { $('notePeek').close(); newFromReading([peekRef]); };
  $('noteDlg').addEventListener('close', () => setTimeout(renderResume)); // 저장·닫은 뒤 「이어 쓰기」 칩 다시
  for (const b of $('notesTabs').querySelectorAll('button')) b.onclick = () => { tab = b.dataset.tab; renderNotes(); };
  $('notesQ').oninput = e => { filter.q = e.target.value; renderNotes(); };
  $('noteNew').onclick = () => newNote(filter.ref ? [filter.ref] : []);
  $('noteNb').onchange = e => {
    if (e.target.value === '+') {
      const name = (prompt(t('notebookAsk')) || '').trim().slice(0, 30);
      if (name) changeNotebook(name); else renderEditor();
    } else changeNotebook(e.target.value);
  };
  // 제목에서 Enter 는 저장이 아니라 본문으로
  $('noteTitle').addEventListener('keydown', e => { if (e.key === 'Enter' && isForm(editing.nb)) { e.preventDefault(); if (!e.isComposing) $('noteBody').focus(); } });
  $('noteStatus').onchange = e => { setPrayStatus(editing, e.target.value, today(), fill(t('prayLogStatus'), { s: t(e.target.value) })); renderPray(); };
  $('prayYear').oninput = e => { const y = Number(e.target.value); editing.pray.year = Number.isInteger(y) && y >= 1900 && y <= 2200 ? y : null; };
  $('prayWho').oninput = e => { editing.pray.who = e.target.value; };
  $('prayOn').oninput = e => { editing.pray.on = e.target.value; };
  $('prayAnswer').oninput = e => { editing.pray.answer = e.target.value; };
  $('prayLogAdd').onclick = addPrayLog;
  $('prayLogText').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addPrayLog(); } };
  rich = initRich($('noteBody'), $('noteBar'), { t, toast, lang: () => state.lang, pickVerse });
  rich.lang = state.lang;
  sermon.initSermon({ rich, notes, toast, rangeLabel, passage: () => passage, editing: () => editing,
    addRef: r => { editing.refs.push(r); renderEditor(); renderStatus(); }, renderStatus,
    commit: auto => { if (!editing || !dirty() || (!$('noteTitle').value.trim() && !$('noteBody').value.trim())) return; commitNote(auto); } });
  autoSave = () => { if (!editing || !dirty() || (!$('noteTitle').value.trim() && !$('noteBody').value.trim())) return false; return Boolean(commitNote(true)); };
  initDock();
  $('selPut').onclick = putSelected;
  $('selMore').onclick = () => $('selbar').classList.toggle('more'); // 붙인 노트(휴대폰): 다른 기능 펼치기
  document.addEventListener('editnote', e => editNote(e.detail)); // 서식 있는 구절 메모
  let brTimer = 0;
  $('noteForm').addEventListener('input', () => { clearTimeout(brTimer); brTimer = setTimeout(() => editing && renderBodyRefs(), 400); });
  $('noteRefAddBtn').onclick = addRefFromInput;
  $('noteRefInput').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addRefFromInput(); } };
  $('noteAddRef').onclick = () => { editing.refs.push({ book: passage.book, chapter: passage.chapter, verse: null }); renderEditor(); };
  $('noteCancel').onclick = closeEditor;
  // 저장 안 한 글이 바깥 누르기·Esc·새로 고침으로 사라지지 않게
  $('noteDlg').addEventListener('click', e => { if (e.target === $('noteDlg')) closeEditor(); });
  $('noteDlg').addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); closeEditor(); } });
  $('noteDlg').addEventListener('cancel', e => { e.preventDefault(); closeEditor(); });
  addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
  let stTimer = 0;
  for (const type of ['input', 'change', 'click']) $('noteForm').addEventListener(type, () => { clearTimeout(stTimer); stTimer = setTimeout(renderStatus, 120); });
  $('noteTagAdd').onclick = addTags;
  $('noteTagInput').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addTags(); } };
  $('noteTagInput').oninput = e => { if (/[,，]/.test(e.target.value) && !e.isComposing) addTags(); };
  // 저장 (auto: 쓰는 도중 몇 초마다 — 글을 다듬거나 창을 닫지 않음). 저장한 노트를 돌려줌
  const commitNote = auto => {
    if ($('noteBody').value.length > BODY_MAX) { (auto ? () => {} : alert)(fill(t('neOver'), { n: $('noteBody').value.length.toLocaleString(state.lang), max: BODY_MAX.toLocaleString(state.lang) })); return null; }
    if (!auto) addTags();
    const prayer = editing.nb === 'prayer';
    if (prayer && !auto) {
      if ($('prayLogText').value.trim()) addPrayLog(); // 이력 칸에 써 두고 저장만 눌렀을 때
      if (!editing.id && !editing.pray.log.length) editing.pray.log.push({ d: today(), x: t('prayLogStart') });
    }
    if (!auto && $('noteRefInput').value.trim()) addRefFromInput();
    const { pray, f, acts, one, ...rest } = editing;
    const form = isForm(editing.nb);
    let body = $('noteBody').value, styled = richHtml(), read = { f: f || {}, acts: [] };
    if (form && editing.nb === 'sermon' && !auto && !$('sermonPane').hidden) { sermon.refreshList(true); body = $('noteBody').value; styled = richHtml(); }
    if (form) {
      // 빈 항목을 지우고, 날짜·장소·할 일은 본문에서 읽습니다
      if (auto) { /* 쓰는 도중에는 글을 건드리지 않음 */ } else if (styled.html) { pruneEditor($('noteBody')); body = $('noteBody').value; styled = richHtml(); }
      else body = pruneForm(body);
      read = readForm(body, editing.nb, { f, acts }, today());
      if (!editing.id) read.f.date ||= today();
      else if (f?.date) read.f.date ||= f.date;
    }
    const meet = read.acts.length ? { acts: cleanActs(read.acts) } : {};
    const fields = cleanFields(read.f);
    const note = putNote({ ...rest, ...meet, ...(prayer ? { pray } : {}), ...(Object.keys(fields).length ? { f: fields } : {}), title: $('noteTitle').value.trim(), body, ...styled, ...(form ? { one: 1 } : {}), status: prayer ? editing.status || 'praying' : '' });
    if (note?.id) setLast({ id: note.id, at: Date.now() });
    if (auto) { editing.id = note.id; editing.created = note.created; editing.updated = note.updated; opening = signature(); $('noteDelete').hidden = false; $('noteArchive').hidden = false; renderStatus(); }
    return note;
  };
  $('noteForm').onsubmit = e => {
    e.preventDefault();
    if (!commitNote(false)) return;
    $('noteDlg').close();
    if (sel.size) clearSel();
    if (isView('mine')) renderNotes(); else paintStudy(); // 읽던 화면에 그대로
    toast(t('noteSaved'));
    refreshPeek();
  };
  $('noteArchive').onclick = () => {
    if (!editing.id || !notes[editing.id]) return;
    toggleArchive(notes[editing.id]);
    $('noteDlg').close();
    if (isView('mine')) renderNotes();
  };
  $('noteDelete').onclick = () => {
    if (!editing.id || !confirm(t('noteDeleteAsk'))) return;
    deleteNote(editing.id);
    $('noteDlg').close();
    if (isView('mine')) renderNotes();
  };
  onNotes(() => { holdPlace(paintStudy); if (isView('mine') && !$('noteDlg').open) renderNotes(); });
  // 형광펜을 켜 두면: 마우스는 놓을 때, 터치는 고르기 손잡이를 다 옮기고 잠시 멈췄을 때 칠합니다
  const coarse = matchMedia('(pointer: coarse)').matches;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selTimer);
    if (hlAuto()) { if (coarse) selTimer = setTimeout(autoPaint, 900); return; }
    selTimer = setTimeout(readSelection, 300);
  });
  $('text').addEventListener('mouseup', e => { if (e.button === 0 && hlAuto()) setTimeout(autoPaint, 0); });
  $('glossBtn').onclick = () => { lsSet('dailybible.glossMode', GLOSS_MODES[(GLOSS_MODES.indexOf(glossMode()) + 1) % 3]); renderGlossBtn(); paintStudy(); document.dispatchEvent(new Event('gloss')); toast(t('glossHelp_' + glossMode())); };
  // 표시된 낱말을 누르면 그 낱말의 뜻 (절 고르기는 하지 않음)
  $('text').addEventListener('click', e => {
    const w = e.target.closest?.('.hw');
    if (!w || String(getSelection()) || !passage) return;
    e.stopPropagation();
    const v = Number(w.closest('.verse').dataset.v);
    openDict({ book: passage.book, chapter: passage.chapter, lang: 'ko', verses: [{ n: v, text: verseText(v) }], word: w.dataset.w });
  }, true);
  renderGlossBtn();
  $('hlAuto').onclick = () => { lsSet('dailybible.hlAuto', hlAuto() ? '0' : '1'); renderHlBar(); };
  renderHlBar();
  addEventListener('keydown', e => { if (e.key === 'Escape' && sel.size && !document.querySelector('dialog[open]')) clearSel(); });
}

/** 언어를 바꿨을 때 */
export function renderStudy() {
  renderHlBar();
  applyMemos();
  renderGlossBtn();
  for (const b of $('selColors').querySelectorAll('[data-c]')) b.setAttribute('aria-label', t('color_' + b.dataset.c));
  paintStudy();
  renderBar();
  if (isView('mine')) renderNotes();
}

export const noteCount = () => Object.values(notes).filter(n => !n.deleted).length;
