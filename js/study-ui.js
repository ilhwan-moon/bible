// 절 고르기 막대(형광펜·아이콘·책갈피·복사·공유·말씀 이미지)와 노트 화면
import { VERSIONS, loadBook } from './data.js';
import { icon } from './icons.js';
import { $, el, options } from './dom.js';
import { convertMyHome, mergeImported } from './myhome.js';
import { initDict, openDict, renderWords } from './dict-ui.js';
import { mergeWords } from './study.js';
import { deleteNote, notes, onNotes, putNote } from './notes-store.js';
import { setMyVerse } from './study.js';
import { today } from './plans.js';
import { findRefs, parseRef } from './ref.js';
import { glossOf } from './study.js';
import { actsDone, carryActs, cleanActs, filledText, meetingText, newId } from './study.js';
import { NOTE_SORTS, groupNotes, noteGroups, noteViewDefault, setArchived, sortNotes } from './study.js';
import { MEETING_TPLS, meetingTpl } from './meeting.js';
import { hasFormat, initRich, sanitizeHtml } from './rich.js';
import { HL_COLORS, ICONS, PRAY_STATUS, addPrayed, prayDays, prayTally, cleanFields, cleanPray, fieldsOf, iconName, listMarks, listNotes, nbStats, noteDay, prayStats, prayYear, setPrayStatus, tagKeys, marksIn, memosAt, noteLabel, notebooksOf, notesIn, rangesOf, segments, setMarks, setPart } from './study.js';
import { applyMemos, initMemo, openMemo } from './memo.js';
import { bookName, refLabel, save, state, t } from './store.js';
import { isView, showView } from './views.js';
import { renderInkPane, renderReview } from './mine.js';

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
const FIELD_ICON = { date: 'cal', speaker: 'user', place: 'pin', series: 'bookmark', leader: 'user', people: 'users', hymn: 'music', group: 'users', lesson: 'dict', apply: 'bulb', observe: 'search', prayLine: 'pray', share: 'users', questions: 'dict', time: 'clock', mtype: 'clipboard', scribe: 'pen', absent: 'user', agenda: 'tally', decide: 'check', next: 'cal' };
const metaItem = (ic, text) => el('span', { class: 'nc-mi' }, icon(ic, 14), text);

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

// ── 본문에 표시 칠하기
export function paintStudy() {
  if (!passage) return;
  const marks = marksIn(state.hl, passage.book, passage.chapter);
  const noted = notesIn(notes, passage.book, passage.chapter);
  const ko = VERSIONS[passage.shown[0].v].lang === 'ko', gloss = ko ? glossMode() : 'off', seen = new Set();
  // 낱말 표시를 바꿨으면 장 전체를 다시 (같은 낱말은 장에서 처음 한 번만 뜻을 위에)
  if ($('text').dataset.gloss !== gloss) { for (const t of $('text').querySelectorAll('.t[data-sig]')) delete t.dataset.sig; $('text').dataset.gloss = gloss; }
  for (const row of $('text').querySelectorAll('.verse')) {
    const v = Number(row.dataset.v), m = marks[v] || {};
    if (m.c) row.dataset.hl = m.c; else delete row.dataset.hl;
    row.classList.toggle('sel', sel.has(v) && !part);
    const span = row.querySelector('p:not(.parallel) .t'), version = passage.shown[0].v;
    const mine = (m.p || []).filter(x => x[3] === version);
    const sig = JSON.stringify(mine) + gloss;
    if (span && span.dataset.sig !== sig) {
      span.replaceChildren(...segments(verseText(v), mine, version).flatMap(([txt, c]) => { const inner = glossNodes(txt, ko, seen); return c ? [el('mark', { class: `hl-${c}` }, inner)] : inner; }));
      span.dataset.sig = sig;
    }
    const tags = row.querySelector('.tags');
    // 노트는 연결한 구절의 첫 절에 제목과 함께 (여러 절 노트는 그 범위 절에 옅은 줄)
    const list = noted[v] || [];
    const starts = list.filter(n => n.nb !== 'memo' && n.refs.some(r => r.book === passage.book && r.chapter === passage.chapter && r.verse === v));
    const memos = memosAt(notes, passage.book, passage.chapter, v);
    row.classList.toggle('noted', list.length > 0);
    tags.replaceChildren(...[
      m.i ? el('span', { class: 'tag-icon', title: iconName(m.i, state.lang) }, m.i) : null,
      starts.length ? el('button', { type: 'button', class: 'tag-note', title: fill(t('fewerNotes'), { n: starts.length }), onclick: e => { e.stopPropagation(); peekNotes(starts, { book: passage.book, chapter: passage.chapter, verse: v }); } },
        el('span', {}, '📝'), el('span', { class: 'tag-note-title' }, noteLabel(starts[0], t('noteUntitled'))), starts.length > 1 ? el('b', {}, `+${starts.length - 1}`) : null) : null,
      // 메모는 읽을 때 바로 보이게 내용 그대로 (누르면 고치기)
      ...memos.map(n => el('button', { type: 'button', class: 'memo-box', onclick: e => { e.stopPropagation(); openMemo(n.refs, n); } },
        el('span', { class: 'memo-ref' }, icon('note', 14), ' ', n.refs.map(r => rangeLabel(r)).join(' · ')), el('span', { class: 'memo-text' }, ...linkRefs(n.body))))].filter(Boolean));
    tags.hidden = !tags.childElementCount;
  }
  const chapterNotes = noted[0] || [];
  $('chapterNotes').hidden = !chapterNotes.length;
  $('chapterNotes').textContent = `📝 ${fill(t('notesFor'), { ref: refLabel(passage) })} · ${chapterNotes.length}`;
}

/** 노트 보기: 지금 읽는 화면 위에 띄워 보고 닫습니다 (내 기록으로 넘어가지 않음) */
let peekRef = null;
export function peekNotes(list, ref) {
  peekRef = ref;
  $('peekTitle').textContent = ref.verse ? refLabel(ref) : fill(t('notesFor'), { ref: refLabel(ref) });
  $('peekList').replaceChildren(...list.map(n => el('article', { class: 'peek-note' },
    el('div', { class: 'note-top' }, el('span', { class: 'small' }, `${nbName(n.nb)} · ${when(n.updated)}`), n.status ? el('span', { class: `badge ${n.status}` }, t(n.status)) : null),
    el('h3', {}, noteLabel(n, t('noteUntitled'))),
    n.refs.length ? el('p', { class: 'small' }, n.refs.map(r => rangeLabel(r)).join(' · ')) : null,
    n.html ? richView(n.html) : el('div', { class: 'peek-body' }, ...linkRefs(n.body || '')),
    el('div', { class: 'row' }, el('button', { type: 'button', onclick: () => { $('notePeek').close(); editNote(n); } }, '✎ ' + t('editNote'))))));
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
  if (!passage || p.book !== passage.book || p.chapter !== passage.chapter) { sel.clear(); part = null; }
  passage = p;
  paintStudy();
  renderBar();
}

export function toggleVerse(v) {
  if (part) { part = null; sel.clear(); }
  if (sel.has(v)) sel.delete(v); else sel.add(v);
  paintStudy();
  renderBar();
}
function clearSel() { if (part) getSelection().removeAllRanges(); part = null; sel.clear(); paintStudy(); renderBar(); }

function renderBar() {
  const bar = $('selbar');
  bar.hidden = !sel.size;
  document.body.classList.toggle('selecting', Boolean(sel.size));
  if (!sel.size) return;
  $('selRef').textContent = part ? `${selLabel()} · “${part.text.length > 24 ? part.text.slice(0, 24) + '…' : part.text}”` : selLabel();
  const marks = marksIn(state.hl, passage.book, passage.chapter);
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
  for (const v of sel) {
    const i = state.marks.findIndex(m => m.book === passage.book && m.chapter === passage.chapter && m.verse === v);
    if (on && i >= 0) state.marks.splice(i, 1);
    if (!on && i < 0) state.marks.unshift({ book: passage.book, chapter: passage.chapter, verse: v });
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
  const family = (imageLang === 'ko' ? css.getPropertyValue('--font-ko') : css.getPropertyValue('--font-latin')) || 'serif';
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
let filter = { nb: '', ref: null, q: '', year: 0, status: '', tags: {}, archived: false }, tab = 'marks', markFilter = { color: '', icon: '' };
export function openNotes(f = {}) {
  const { tab: want, ...rest } = f;
  filter = { nb: '', ref: null, q: '', year: 0, status: '', tags: {}, archived: false, ...rest };
  tab = want || (rest.ref || rest.nb || rest.q ? 'notes' : tab);
  $('notesQ').value = filter.q;
  showView('mine');
  renderNotes();
}
const openRef = r => () => { $('noteDlg').close(); go({ book: r.book, chapter: r.chapter, verse: r.verse || null }); };
const when = ms => new Date(ms).toLocaleDateString(state.lang, { year: 'numeric', month: 'short', day: 'numeric' });

function renderNotes() {
  for (const b of $('notesTabs').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
  $('notesPane').hidden = tab !== 'notes';
  $('marksPane').hidden = tab !== 'marks';
  $('wordsPane').hidden = tab !== 'words';
  $('reviewPane').hidden = tab !== 'review';
  $('inkPane').hidden = tab !== 'ink';
  $('bookmarksPane').hidden = tab !== 'bookmarks';
  if (tab === 'bookmarks') { renderBookmarks(); return; }
  if (tab === 'marks') { renderMarks(); return; }
  if (tab === 'review') { renderReview(go); return; }
  if (tab === 'ink') { renderInkPane(); return; }
  if (tab === 'words') { $('wordsQ').placeholder = t('wordsSearch'); renderWords($('wordList'), $('wordsQ').value.trim()); return; }
  const chip = (label, on, onclick) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), onclick }, label);
  const count = {};
  for (const n of Object.values(notes)) if (!n.deleted && !n.archived) count[n.nb] = (count[n.nb] || 0) + 1;
  const nbChip = (nb, label, on, onclick) => el('button', { type: 'button', class: `chip nb-chip${nb ? ' nb-' + nbStyle(nb)[1] : ''}`, 'aria-pressed': String(on), onclick },
    nb ? icon(nbStyle(nb)[0], 16) : icon('columns', 16), label, count[nb] || (!nb && Object.values(count).reduce((a, b) => a + b, 0)) ? el('span', { class: 'nb-n' }, String(nb ? count[nb] : Object.values(count).reduce((a, b) => a + b, 0))) : null);
  $('notebooks').replaceChildren(
    nbChip('', t('notesAll'), !filter.nb, () => { filter.nb = ''; renderNotes(); }),
    ...notebooksOf(notes).map(nb => nbChip(nb, nbName(nb), filter.nb === nb, () => { if (filter.nb !== nb) Object.assign(filter, { nb, year: 0, status: '', tags: {} }); renderNotes(); })));
  renderNbFilter(chip);
  $('notesQ').placeholder = t('notesSearch');
  $('notesRef').hidden = !filter.ref;
  if (filter.ref) $('notesRef').replaceChildren(el('span', {}, fill(t('notesFor'), { ref: rangeLabel(filter.ref) })), el('button', { type: 'button', class: 'chip', onclick: () => { filter.ref = null; renderNotes(); } }, t('showAll')));
  const narrowed = Boolean(filter.year || filter.status || Object.values(filter.tags).some(Boolean));
  const view = filter.nb ? viewOf(filter.nb) : { sort: 'updated', group: 'nb' };
  const list = sortNotes(listNotes(notes, filter), view.sort, state.lang);
  const q = filter.q.trim();
  // 「모두」: 한눈에 보는 현황 + 챙길 것 + 노트북별 최근 노트 (찾는 중이거나 말씀으로 거를 때는 노트북별로 묶은 목록)
  const arcBar = archiveBar();
  if (!filter.nb && !filter.ref && !q && !filter.archived && list.length) { $('noteList').replaceChildren(...noteHub(list), ...(arcBar ? [arcBar] : [])); return; }
  if (!list.length) {
    $('noteList').replaceChildren(...(arcBar ? [arcBar] : []), el('div', { class: 'empty-state' },
      filter.nb ? nbIcon(filter.nb, 26) : el('span', { class: 'nb-ico nb-gray' }, icon(q ? 'search' : 'note', 26)),
      el('p', {}, q ? fill(t('srtNoHit'), { q }) : filter.archived ? t('archiveEmpty') : t(narrowed ? 'prayEmpty' : 'noteEmpty')),
      narrowed || q || filter.archived ? null : el('button', { type: 'button', class: 'primary', onclick: () => newNote(filter.ref ? [filter.ref] : []) }, icon('plus', 18, 2), t('noteNew'))));
    return;
  }
  const board = filter.nb === 'meeting' && !narrowed && !q && !filter.archived ? actsBoard(listNotes(notes, { nb: 'meeting' })) : null;
  $('noteList').replaceChildren(...[filter.archived ? arcBar : null, board, filter.nb ? sortBar(filter.nb, view, list.length) : el('div', { class: 'ns-bar' }, el('div', { class: 'ns-row' }, el('span', { class: 'ns-n' }, fill(t(q ? 'srtHits' : 'fewerNotes'), { n: list.length })))),
    ...groupedList(filter.nb, list, view.group, view.sort, filter.nb || '*'), filter.archived ? null : arcBar].filter(Boolean));
}

// ── 보관함: 지우지 않고 치워 둔 노트 (목록·현황에서 빠지고, 여기서 다시 꺼낼 수 있음)
function archiveBar() {
  const n = listNotes(notes, { nb: filter.nb, archived: true }).length;
  if (!filter.archived) return n ? el('button', { type: 'button', class: 'arc-open', onclick: () => { filter.archived = true; renderNotes(); } },
    icon('archive', 16), el('span', {}, filter.nb ? fill(t('archiveNbN'), { nb: nbName(filter.nb), n }) : fill(t('archiveN'), { n })), icon('right', 14)) : null;
  return el('div', { class: 'arc-head' },
    el('div', { class: 'arc-title' }, icon('archive', 18), el('b', {}, filter.nb ? fill(t('archiveNb'), { nb: nbName(filter.nb) }) : t('archiveBox')), el('span', { class: 'ng-n' }, String(n)),
      el('button', { type: 'button', class: 'arc-back', onclick: () => { filter.archived = false; renderNotes(); } }, icon('left', 14), t('archiveBack'))),
    el('p', {}, t('archiveHint')));
}
function toggleArchive(n) {
  const back = Boolean(n.archived);
  putNote(setArchived(n, back ? '' : today()));
  toast(t(back ? 'noteRestored' : 'noteArchived'));
  refreshPeek();
}

// ── 노트북 안 정렬·묶음 (노트북마다 고른 것을 기억합니다)
const VIEW_KEY = 'dailybible.noteView', folded = new Set();
const readViews = () => { try { return JSON.parse(localStorage.getItem(VIEW_KEY) || '{}') || {}; } catch { return {}; } };
function viewOf(nb) {
  const v = { ...noteViewDefault(nb), ...(readViews()[nb] || {}) };
  if (!noteGroups(nb).includes(v.group)) v.group = noteViewDefault(nb).group;
  if (!NOTE_SORTS.includes(v.sort) && !(nb === 'prayer' && v.sort === 'status')) v.sort = noteViewDefault(nb).sort;
  return v;
}
function setView(nb, v) {
  const all = readViews();
  all[nb] = { ...viewOf(nb), ...v };
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(all)); } catch { /* 저장 못 해도 이번에는 보입니다 */ }
  renderNotes();
}
const groupName = (nb, g) => (!g ? t('grpNone') : ({ month: t('grpMonth'), book: t('grpBook'), year: t('grpYear'), status: t('grpStatus'), who: t('prayWho') })[g] || t(`f_${nb}_${g}`) || t('f_' + g));
function groupLabel(nb, g, key) {
  if (key === '') return g === 'book' ? t('grpNoRef') : fill(t('grpNoVal'), { k: groupName(nb, g) });
  if (g === 'month') return new Date(key + '-15T12:00:00').toLocaleDateString(state.lang, { year: 'numeric', month: 'long' });
  if (g === 'year') return fill(t('prayYearN'), { y: key });
  if (g === 'book') return bookName(Number(key));
  if (g === 'status') return t(key);
  if (g === 'nb') return nbName(key);
  return key;
}
// 정렬(고르기) + 묶음(칩) 막대
function sortBar(nb, view, n) {
  const sorts = [...(nb === 'prayer' ? ['status'] : []), ...NOTE_SORTS];
  // 고른 묶음 칩이 가려지지 않게 (옆으로 밀어 보는 줄)
  requestAnimationFrame(() => { const g = document.querySelector('.ns-groups'), on = g?.querySelector('[aria-pressed=true]'); if (on && on.offsetLeft + on.offsetWidth > g.clientWidth) g.scrollLeft = on.offsetLeft - 60; });
  return el('div', { class: 'ns-bar' },
    el('div', { class: 'ns-row' },
      el('span', { class: 'ns-n' }, fill(t(filter.q.trim() ? 'srtHits' : 'fewerNotes'), { n })),
      el('label', { class: 'ns-sort' }, icon('listUl', 15),
        el('select', { 'aria-label': t('srtLabel'), onchange: e => setView(nb, { sort: e.target.value }) },
          ...sorts.map(k => el('option', { value: k, ...(view.sort === k ? { selected: '' } : {}) }, t('srt_' + k)))))),
    el('div', { class: 'ns-groups', role: 'group', 'aria-label': t('grpLabel') }, el('span', { class: 'ns-lbl' }, icon('columns', 14), t('grpLabel')),
      ...noteGroups(nb).map(g => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(view.group === g), onclick: () => setView(nb, { group: g }) }, groupName(nb, g)))));
}
// 묶음 머리(이름·개수, 누르면 접기) + 노트 카드
function groupedList(nb, list, group, sort, scope) {
  const gs = groupNotes(list, group, sort, state.lang);
  if (gs.length === 1 && gs[0].key === null) return list.map(noteCard);
  return gs.map(({ key, items }) => {
    const id = `${scope}|${group}|${key}`, shut = folded.has(id);
    return el('section', { class: 'ng' + (shut ? ' shut' : '') + (group === 'nb' ? ` nb-${nbStyle(key)[1]}` : '') },
      el('button', { type: 'button', class: 'ng-head', 'aria-expanded': String(!shut), onclick: () => { if (shut) folded.delete(id); else folded.add(id); renderNotes(); } },
        group === 'nb' ? nbIcon(key, 15) : null, el('b', {}, groupLabel(nb, group, key)), el('span', { class: 'ng-n' }, String(items.length)), el('i', { class: 'ng-line' }), icon('down', 16)),
      ...(shut ? [] : items.map(noteCard)));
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
  const done = e => { e.stopPropagation(); const c = structuredClone(n); c.acts.find(x => x.id === a.id).done = today(); putNote(c); toast(t('mtActDone')); };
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

// 노트 카드: 노트북 아이콘 · 제목 · 칸(날짜·설교자…) · 연결한 말씀 · 내용 두 줄
// ── 노트 카드: 노트북 성격마다 다른 모양
//  설교 = 날짜 판 + 시리즈·설교자 + 본문 띠 + 적용 / QT = 본문이 머리, 관찰·적용·기도 세 줄 / 기도 = 대상 동그라미 + 상태·기도한 날 수·응답
//  회의 = 날짜·시간 판 + 회의 종류 + 할 일 진행 막대 / 가정예배 = 함께한 사람 얼굴 + 찬송 / 성경공부 = 과 판 + 질문 / 구절 메모 = 말씀 + 인용 글
const dateTile = (d, sub) => {
  const x = new Date(d + 'T12:00:00');
  return el('span', { class: 'nc-tile' }, el('small', {}, x.toLocaleDateString(state.lang, { month: 'short' })), el('b', {}, String(x.getDate())),
    el('small', {}, sub || x.toLocaleDateString(state.lang, { weekday: state.lang === 'ko' ? 'long' : 'short' })));
};
const firstLine = s => (s || '').split('\n').map(l => l.trim()).find(Boolean) || '';
const fieldLabel = (nb, k) => t(`f_${nb}_${k}`) || t('f_' + k);
const titleEl = n => el('h3', {}, ...(qWords().length ? markWords(noteLabel(n, t('noteUntitled')), qWords()) : [noteLabel(n, t('noteUntitled'))]));
const refChips = (n, max = 4) => (n.refs.length ? el('div', { class: 'nc-refs' }, ...n.refs.slice(0, max).map(r => el('span', { class: 'nc-ref' }, icon('book', 13), rangeLabel(r)))) : null);
function snippetEl(n, text, cls = '') {
  const hit = qWords().length ? hitSnippet(n, qWords()) : null;
  if (hit) return el('p', { class: 'note-snippet hit-line' }, ...hit);
  return text ? el('p', { class: 'note-snippet ' + cls }, ...linkRefs(text.slice(0, 220))) : null;
}
// 이름표 붙은 한 줄 (적용·관찰·기도·나눔 …)
const labelLine = (ic, label, text, cls = '') => (firstLine(text) ? el('div', { class: 'nc-line ' + cls }, icon(ic, 14), el('b', {}, label), el('span', {}, ...linkRefs(firstLine(text)))) : null);
const initial = s => [...String(s || '').trim()][0] || '?';
const peopleOf = s => String(s || '').split(/[,，、·]/).map(x => x.trim()).filter(Boolean);
const pill = (ic, text, cls = '') => (text ? el('span', { class: 'nc-pill ' + cls }, ic ? icon(ic, 12) : null, text) : null);

function cardParts(n) {
  const f = n.f || {}, nb = n.nb, searching = qWords().length > 0;
  switch (nb) {
    case 'sermon': return [dateTile(noteDay(n)), [
      el('div', { class: 'nc-top' }, pill('bookmark', f.series) || el('span', { class: 'nc-nb' }, nbName(nb))),
      titleEl(n),
      f.speaker || f.place ? el('div', { class: 'nc-meta' }, f.speaker ? metaItem('user', f.speaker) : null, f.place ? metaItem('pin', f.place) : null) : null,
      n.refs.length ? el('div', { class: 'nc-scripture' }, icon('book', 15), el('span', {}, n.refs.slice(0, 3).map(r => rangeLabel(r)).join(' · '))) : null,
      snippetEl(n, n.body),
      labelLine('bulb', fieldLabel(nb, 'apply'), f.apply, 'apply')]];
    case 'qt': {
      const lines = [labelLine('search', fieldLabel(nb, 'observe'), f.observe), labelLine('bulb', fieldLabel(nb, 'apply'), f.apply, 'apply'), labelLine('pray', fieldLabel(nb, 'prayLine'), f.prayLine, 'pray')].filter(Boolean);
      return [dateTile(noteDay(n)), [
        el('div', { class: 'nc-eyebrow' }, icon('book', 13), n.refs.length ? n.refs.slice(0, 2).map(r => rangeLabel(r)).join(' · ') : nbName(nb)),
        titleEl(n),
        searching || !lines.length ? snippetEl(n, n.body) : null,
        ...(searching ? [] : lines)]];
    }
    case 'prayer': {
      const p = n.pray || {}, st = n.status || 'praying';
      const days = Math.max(1, dayDiff(today(), (p.log?.[0]?.d || dayOf(n.created || n.updated || Date.now()))) + 1);
      const last = p.log?.at(-1);
      return [el('span', { class: 'nc-who ' + st }, p.who ? initial(p.who) : icon('pray', 20)), [
        el('div', { class: 'nc-top' }, el('span', { class: 'nc-nb' }, p.who || nbName(nb)), el('span', { class: `badge ${st}` }, st === 'answered' ? icon('check', 12, 2.4) : null, t(st))),
        titleEl(n),
        el('div', { class: 'nc-meta' },
          st === 'praying' ? metaItem('flame', fill(t('prayDaysN'), { n: days })) : null,
          st === 'answered' && p.on ? metaItem('check', fill(t('prayAnsweredOn'), { d: p.on })) : null,
          st === 'closed' ? metaItem('cal', fill(t('prayYearN'), { y: prayYear(n) })) : null),
        st === 'answered' && p.answer ? el('div', { class: 'nc-answer' }, icon('sparkle', 15), el('span', {}, ...linkRefs(firstLine(p.answer)))) : null,
        snippetEl(n, searching ? n.body : ''),
        !searching && last && p.log.length > 1 && st === 'praying' ? el('div', { class: 'nc-line log' }, icon('refresh', 14), el('b', {}, last.d.slice(5).replace('-', '/')), el('span', {}, last.x)) : null,
        st === 'praying' && !n.archived ? prayedRow(n) : null]];
    }
    case 'meeting': {
      const a = actsDone(n), ppl = peopleOf(f.people);
      return [dateTile(noteDay(n), f.time || ''), [
        el('div', { class: 'nc-top' }, pill('clipboard', f.mtype) || el('span', { class: 'nc-nb' }, nbName(nb)), f.place ? el('span', { class: 'nc-when' }, f.place) : null),
        titleEl(n),
        el('div', { class: 'nc-meta' }, f.leader ? metaItem('user', f.leader) : null, ppl.length ? metaItem('users', fill(t('mtPeopleN'), { n: ppl.length })) : null,
          f.next ? metaItem('cal', `${t('f_next')} ${shortDay(f.next)}`) : null),
        a.total ? el('div', { class: 'nc-prog' + (a.done === a.total ? ' all' : '') }, el('i', { style: `--p:${Math.round(a.done / a.total * 100)}%` }), el('span', {}, fill(t('mtActsSum'), { d: a.done, n: a.total }))) : null,
        searching ? snippetEl(n, '') : null,
        actsRow(n)]];
    }
    case 'family': {
      const ppl = peopleOf(f.people);
      return [dateTile(noteDay(n)), [
        el('div', { class: 'nc-top' }, el('span', { class: 'nc-nb' }, nbName(nb)), f.leader ? el('span', { class: 'nc-when' }, `${fieldLabel(nb, 'leader')} ${f.leader}`) : null),
        titleEl(n),
        ppl.length ? el('div', { class: 'nc-faces' }, ...ppl.slice(0, 6).map(x => el('span', { class: 'nc-face' }, el('i', {}, initial(x)), x)), ppl.length > 6 ? el('span', { class: 'nc-face more' }, '+' + (ppl.length - 6)) : null) : null,
        refChips(n, 3),
        f.hymn ? el('div', { class: 'nc-line hymn' }, icon('music', 14), el('b', {}, fieldLabel(nb, 'hymn')), el('span', {}, f.hymn)) : null,
        searching ? snippetEl(n, '') : labelLine('users', fieldLabel(nb, 'share'), f.share) || snippetEl(n, n.body)]];
    }
    case 'study': {
      const qs = (f.questions || '').split('\n').map(l => l.trim()).filter(Boolean);
      const no = (f.lesson || '').match(/\d+/)?.[0];
      return [no ? el('span', { class: 'nc-tile lesson' }, el('small', {}, f.lesson.replace(/\s*(제|lesson|lección)?\s*\d+\s*(과|강|장)?\s*/i, ' ').trim().slice(0, 8) || fieldLabel(nb, 'lesson')), el('b', {}, no), el('small', {}, t('ncLesson'))) : dateTile(noteDay(n)), [
        el('div', { class: 'nc-top' }, pill('users', f.group) || el('span', { class: 'nc-nb' }, nbName(nb)), el('span', { class: 'nc-when' }, shortDay(noteDay(n)))),
        titleEl(n),
        f.leader ? el('div', { class: 'nc-meta' }, metaItem('user', f.leader)) : null,
        refChips(n, 3),
        snippetEl(n, n.body),
        qs.length && !searching ? el('div', { class: 'nc-line qs' }, icon('dict', 14), el('b', {}, fill(t('ncQs'), { n: qs.length })), el('span', {}, qs[0].replace(/^\d+[.)]\s*/, ''))) : null]];
    }
    case 'memo': return [null, [
      el('div', { class: 'nc-eyebrow' }, icon('book', 13), n.refs.length ? n.refs.slice(0, 2).map(r => rangeLabel(r)).join(' · ') : nbName(nb), el('span', { class: 'nc-when' }, shortDay(dayOf(n.updated)))),
      searching ? el('p', { class: 'nc-quote' }, ...(hitSnippet(n, qWords()) || markWords(n.body || n.title || '', qWords())))
        : el('p', { class: 'nc-quote' }, ...linkRefs((n.body || n.title || '').slice(0, 260)))]];
    default: return [nbIcon(nb, 20), [
      el('div', { class: 'nc-top' }, el('span', { class: 'nc-nb' }, nbName(nb)), el('span', { class: 'nc-when' }, when(n.updated))),
      titleEl(n), fieldMeta(n), refChips(n), snippetEl(n, n.body)]];
  }
}
const qWords = () => filter.q.toLowerCase().split(/\s+/).filter(w => w.length > 0);
function noteCard(n) {
  const [lead, parts] = cardParts(n);
  return el('article', { class: `note-card nc-${/^(memo|sermon|qt|prayer|family|study|meeting)$/.test(n.nb) ? n.nb : 'custom'} nb-${nbStyle(n.nb)[1]}`, onclick: () => editNote(n) },
    lead, el('div', { class: 'nc-main' }, ...[n.archived ? el('span', { class: 'arc-badge' }, icon('archive', 12), fill(t('archiveOn'), { d: shortDay(n.archived) })) : null, ...parts].filter(Boolean)),
    el('button', { type: 'button', class: 'ibtn nc-arc', title: t(n.archived ? 'noteUnarchive' : 'noteArchive'), 'aria-label': t(n.archived ? 'noteUnarchive' : 'noteArchive'),
      onclick: e => { e.stopPropagation(); toggleArchive(n); } }, icon(n.archived ? 'undo' : 'archive', 17)),
    el('button', { type: 'button', class: 'ibtn nc-del', title: t('noteDelete'), 'aria-label': t('noteDelete'), onclick: e => {
      e.stopPropagation();
      if (!confirm(t('noteDeleteAsk'))) return;
      deleteNote(n.id); renderNotes(); refreshPeek(); toast(t('noteDeleted'));
    } }, icon('trash', 17)));
}
// 회의 노트 카드: 결정 사항 한 줄, 못 끝낸 할 일 (동그라미를 누르면 마침)
function actsRow(n) {
  const open = (n.acts || []).filter(a => !a.done);
  const dec = (n.f?.decide || '').trim().split('\n')[0];
  if (!open.length && !dec) return null;
  const toggle = a => e => { e.stopPropagation(); const c = structuredClone(n); c.acts.find(x => x.id === a.id).done = today(); putNote(c); toast(t('mtActDone')); };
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
  const nb = filter.nb, box = $('prayFilter');
  box.hidden = !nb || filter.archived || (nb !== 'prayer' && !fieldsOf(nb).length);
  if (box.hidden) return;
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
  if (nb === 'prayer') parts.unshift(prayBoard(all)); // 현황표는 맨 위
  for (const k of tagKeys(nb)) {
    const vals = tags[k] || [];
    if (!vals.length) continue;
    const name = k === 'who' ? t('prayWho') : t(`f_${nb}_${k}`) || t('f_' + k);
    parts.push(row(el('span', { class: 'small chip-label' }, name), chip(fill(t('allOf'), { k: name }), !filter.tags[k], () => { filter.tags = { ...filter.tags, [k]: '' }; renderNotes(); }),
      ...vals.map(v => chip(v, filter.tags[k] === v, setTag(k, v)))));
  }
  box.replaceChildren(...parts);
}
// 목록 카드에 보이는 칸: 날짜 · 고르는 칸들
function fieldMeta(n) {
  const fs = fieldsOf(n.nb);
  if (!fs.length) return null;
  const f = n.f || {};
  const items = [metaItem('cal', noteDay(n) + (f.time ? ' ' + f.time : '')), ...fs.filter(([k, kind]) => (kind === 'tag' || k === 'series' || k === 'lesson') && f[k]).map(([k]) => metaItem(FIELD_ICON[k] || 'bookmark', f[k]))];
  if (n.nb === 'meeting') {
    const a = actsDone(n);
    if (f.people) items.push(metaItem('users', fill(t('mtPeopleN'), { n: f.people.split(/[,，、·]/).filter(x => x.trim()).length })));
    if (a.total) items.push(el('span', { class: 'nc-mi' + (a.done === a.total ? ' all' : '') }, icon('check', 14), fill(t('mtActsSum'), { d: a.done, n: a.total })));
  }
  return el('div', { class: 'nc-meta' }, ...items);
}
function prayMeta(n) {
  const p = n.pray, last = p?.log.at(-1);
  return el('div', { class: 'nc-meta' },
    metaItem('cal', fill(t('prayYearN'), { y: prayYear(n) })),
    p?.who ? metaItem('user', p.who) : null,
    n.status === 'answered' && p?.on ? metaItem('check', fill(t('prayAnsweredOn'), { d: p.on })) : null,
    last ? metaItem('refresh', `${last.d.slice(5).replace('-', '/')} ${last.x}`) : null);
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
  $('markList').replaceChildren(...(list.length ? list.slice(0, 300).map(m => el('button', { type: 'button', class: `mark-row${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: openRef(m) },
    el('span', { class: 'mark-ref' }, `${m.i ? m.i + ' ' : ''}${refLabel(m)}`), el('span', { class: 'mark-text' }, m.c || !m.p ? m.x || '' : m.p.map(x => `“${x[4]}”`).join(' · ')))) : [el('p', { class: 'small' }, t('marksEmpty'))]));
}

// ── 노트 쓰기
let editing = null, rich = null;
export function editNote(n) {
  editing = structuredClone(n);
  $('noteTitle').value = n.title || '';
  if (n.html) $('noteBody').html = n.html; else $('noteBody').value = n.body || '';
  if (rich && rich.lang !== state.lang) { rich.build(); rich.lang = state.lang; }
  rich?.closePop();
  renderEditor();
  $('noteDelete').hidden = !n.id;
  $('noteArchive').hidden = !n.id;
  $('noteArchive').replaceChildren(icon(n.archived ? 'undo' : 'archive', 18), el('span', {}, t(n.archived ? 'noteUnarchive' : 'noteArchive')));
  $('noteDlg').showModal();
  $('noteDlg').style.setProperty('--dh', $('noteDlg').querySelector('.dialog-head').offsetHeight + 'px'); // 도구 막대가 머리 아래에 붙도록
  if (!n.id) $('noteTitle').focus();
}
function renderEditor() {
  const nbs = notebooksOf(notes);
  if (!nbs.includes(editing.nb)) nbs.push(editing.nb);
  options($('noteNb'), [...nbs.map(nb => [nb, nbName(nb)]), ['+', t('notebookNew')]], editing.nb);
  $('noteStatusBox').hidden = editing.nb !== 'prayer';
  options($('noteStatus'), PRAY_STATUS.map(k => [k, t(k)]), editing.status || 'praying');
  renderPray();
  renderFields();
  renderMeet();
  const nb = editing.nb;
  $('noteDlgIcon').replaceChildren(nbIcon(nb, 20));
  $('noteDlgTitle').textContent = editing.id ? nbName(nb) : fill(t('noteNewOf'), { nb: nbName(nb) });
  $('noteTitleLbl').textContent = tk('ttl_' + nb, 'noteTitle');
  $('noteRefsLbl').textContent = tk('refs_' + nb, 'noteRefs');
  $('noteBodyLbl').textContent = tk('body_' + nb, 'noteBody');
  $('noteRefInput').placeholder = t('noteRefPh');
  $('noteRefs').replaceChildren(...editing.refs.map((r, i) => el('span', { class: 'chip ref-chip' },
    el('button', { type: 'button', class: 'link', onclick: openRef(r) }, rangeLabel(r)),
    el('button', { type: 'button', class: 'link', 'aria-label': t('noteDelete'), onclick: () => { editing.refs.splice(i, 1); renderEditor(); } }, '✕'))));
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
      el('button', { type: 'button', class: 'link', onclick: openRef(r) }, icon('book', 14), rangeLabel(r)),
      linked(r) ? el('span', { class: 'br-ok', title: t('bodyRefLinked') }, icon('check', 13, 2.4))
        : el('button', { type: 'button', class: 'link br-add', title: t('bodyRefAdd'), 'aria-label': t('bodyRefAdd'), onclick: () => { editing.refs.push({ ...r }); renderEditor(); } }, icon('plus', 14, 2.2)))));
}
// 노트북마다 정해 둔 칸 (설교: 날짜·설교자·교회… / 여러 줄 칸은 내용 아래에)
function renderFields() {
  const fs = fieldsOf(editing.nb), f = (editing.f ||= {});
  if (fs.some(([k]) => k === 'date') && !f.date) f.date = today();
  const past = {};
  for (const n of Object.values(notes)) if (!n.deleted && n.f) for (const [k, v] of Object.entries(n.f)) (past[k] ||= new Set()).add(v);
  const field = ([k, kind]) => {
    const attrs = { 'data-k': k, oninput: e => { f[k] = e.target.value; } };
    let input;
    if (kind === 'area' || kind === 'top') input = el('textarea', { ...attrs, rows: kind === 'top' ? 7 : 3, maxlength: 4000, placeholder: t(`ph_${editing.nb}_${k}`) || t('ph_' + k) || '' });
    else if (kind === 'date') input = el('input', { ...attrs, type: 'date' });
    else if (kind === 'time') input = el('input', { ...attrs, type: 'time' });
    else {
      input = el('input', { ...attrs, maxlength: 200, autocomplete: 'off', placeholder: t(`ph_${editing.nb}_${k}`) || t('ph_' + k) || '', ...(kind === 'tag' ? { list: 'fl-' + k } : {}) });
    }
    input.value = f[k] || '';
    return el('label', { class: `nf nf-${kind === 'top' ? 'area' : kind}` }, el('span', { class: 'nf-l' }, icon(FIELD_ICON[k] || 'note', 14), t(`f_${editing.nb}_${k}`) || t('f_' + k)), input,
      kind === 'tag' && past[k] ? el('datalist', { id: 'fl-' + k }, ...[...past[k]].map(v => el('option', { value: v }))) : null);
  };
  const short = fs.filter(([, kind]) => kind !== 'area'), long = fs.filter(([, kind]) => kind === 'area');
  $('noteFields').hidden = !short.length; $('noteFields').replaceChildren(...short.map(field));
  $('noteFieldsAfter').hidden = !long.length; $('noteFieldsAfter').replaceChildren(...long.map(field));
}
// 서식이 있으면 html 도 저장 (없으면 글만)
function richHtml() {
  const html = $('noteBody').html;
  return hasFormat(html) ? { html } : { html: '' };
}
// 회의 노트: 양식 고르기(위) · 할 일 목록 · 지난 회의 할 일 가져오기 · 회의록 공유(아래)
function applyTpl(id) {
  const tp = meetingTpl(id, state.lang), f = (editing.f ||= {});
  const filled = (f.agenda || '').trim() || $('noteBody').value.trim();
  if (filled && !confirm(t('mtTplAsk'))) return;
  f.agenda = tp.agenda; $('noteBody').value = tp.body;
  if (!$('noteTitle').value.trim()) $('noteTitle').value = tp.title;
  if (!f.mtype) f.mtype = tp.title;
  renderEditor();
}
function renderMeet() {
  const on = editing.nb === 'meeting';
  $('meetTpl').hidden = $('meetBox').hidden = !on;
  if (!on) return;
  $('meetTpl').replaceChildren(el('span', { class: 'mt-tpl-l' }, icon('clipboard', 14), t('mtTpl')),
    el('div', { class: 'mt-tpls' }, ...MEETING_TPLS.map(id => { const tp = meetingTpl(id, state.lang); return el('button', { type: 'button', class: 'chip', onclick: () => applyTpl(id) }, icon(tp.icon, 15), tp.name); })));
  const acts = (editing.acts ||= []);
  const row = a => el('li', { class: 'mt-row' + (a.done ? ' done' : '') },
    el('button', { type: 'button', class: 'chk' + (a.done ? ' on' : ''), 'aria-pressed': String(!!a.done), onclick: () => { a.done = a.done ? '' : today(); renderMeet(); } }, icon('check', 12, 2.4)),
    el('input', { class: 'mt-x', value: a.x, maxlength: 300, oninput: e => { a.x = e.target.value; } }),
    el('input', { class: 'mt-who', value: a.who, maxlength: 60, placeholder: t('mtWho'), list: 'mtWhoList', oninput: e => { a.who = e.target.value; } }),
    el('input', { class: 'mt-due', type: 'date', value: a.due, title: t('mtDue'), oninput: e => { a.due = e.target.value; } }),
    el('button', { type: 'button', class: 'ibtn mt-del', 'aria-label': t('noteDelete'), onclick: () => { acts.splice(acts.indexOf(a), 1); renderMeet(); } }, icon('close', 14)));
  const who = new Set(); for (const n of Object.values(notes)) for (const a of n.acts || []) if (a.who) who.add(a.who);
  for (const p of (editing.f?.people || '').split(/[,，、·]/)) if (p.trim()) who.add(p.trim());
  const carry = carryActs(notes, { ...editing, f: editing.f || {} });
  const sum = actsDone({ acts });
  $('meetBox').replaceChildren(...[
    el('div', { class: 'mt-head' }, el('span', {}, icon('check', 15, 2.2), t('mtActs')), sum.total ? el('small', {}, fill(t('mtActsSum'), { d: sum.done, n: sum.total })) : null),
    carry.length ? el('button', { type: 'button', class: 'mt-carry', onclick: () => { acts.unshift(...carry); renderMeet(); } }, icon('refresh', 15), fill(t('mtCarry'), { n: carry.length })) : null,
    el('ul', { class: 'mt-list' }, ...acts.map(row)),
    el('div', { class: 'mt-add' }, el('input', { id: 'mtNew', maxlength: 300, placeholder: t('mtActPh'), autocomplete: 'off', enterkeyhint: 'done', onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addAct(); } } }),
      el('button', { type: 'button', class: 'chip', onclick: addAct }, icon('plus', 15), t('prayLogAdd'))),
    el('datalist', { id: 'mtWhoList' }, ...[...who].map(v => el('option', { value: v }))),
    el('button', { type: 'button', class: 'mt-share', onclick: shareMinutes }, icon('share', 16), t('mtShare'))].filter(Boolean));
}
function addAct() {
  const x = $('mtNew')?.value.trim();
  if (!x) return;
  editing.acts.push({ id: newId(), x, who: '', due: '', done: '' });
  renderMeet();
  $('mtNew').focus();
}
async function shareMinutes() {
  const n = { ...editing, title: $('noteTitle').value.trim(), body: $('noteBody').value, acts: cleanActs(editing.acts || []) };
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
function newNote(refs = []) { editNote({ nb: filter.nb || 'qt', title: '', body: '', refs, status: '', f: filter.tags && filter.nb ? Object.fromEntries(Object.entries(filter.tags).filter(([k, v]) => v && k !== 'who')) : {} }); }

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

export function initStudy(goTo) {
  $('importFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); };
  go = goTo;
  initMemo();
  $('selColors').replaceChildren(...HL_COLORS.map(c => el('button', { type: 'button', class: `swatch hl-${c}`, 'data-c': c, 'aria-label': t('color_' + c), onclick: e => mark({ c: e.currentTarget.getAttribute('aria-pressed') === 'true' ? null : c }) })),
    el('button', { type: 'button', class: 'swatch clear', 'aria-label': t('hlClear'), onclick: () => mark({ c: null }) }, '✕'));
  $('selClose').onclick = clearSel;
  $('selIcon').onclick = openIcons;
  $('selNote').onclick = () => newNote(rangesOf(passage, sel));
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
  $('wordsQ').oninput = () => renderWords($('wordList'), $('wordsQ').value.trim());
  initDict(goTo);
  $('imageSave').onclick = saveImage;
  $('imageShare').onclick = shareImage;
  $('chapterNotes').onclick = () => peekNotes(notesIn(notes, passage.book, passage.chapter)[0] || [], { book: passage.book, chapter: passage.chapter, verse: null });
  $('peekNew').onclick = () => { $('notePeek').close(); newNote([peekRef]); };
  for (const b of $('notesTabs').querySelectorAll('button')) b.onclick = () => { tab = b.dataset.tab; renderNotes(); };
  $('notesQ').oninput = e => { filter.q = e.target.value; renderNotes(); };
  $('noteNew').onclick = () => newNote(filter.ref ? [filter.ref] : []);
  $('noteNb').onchange = e => {
    if (e.target.value === '+') {
      const name = (prompt(t('notebookAsk')) || '').trim().slice(0, 30);
      if (name) editing.nb = name;
    } else editing.nb = e.target.value;
    renderEditor();
  };
  $('noteStatus').onchange = e => { setPrayStatus(editing, e.target.value, today(), fill(t('prayLogStatus'), { s: t(e.target.value) })); renderPray(); };
  $('prayYear').oninput = e => { const y = Number(e.target.value); editing.pray.year = Number.isInteger(y) && y >= 1900 && y <= 2200 ? y : null; };
  $('prayWho').oninput = e => { editing.pray.who = e.target.value; };
  $('prayOn').oninput = e => { editing.pray.on = e.target.value; };
  $('prayAnswer').oninput = e => { editing.pray.answer = e.target.value; };
  $('prayLogAdd').onclick = addPrayLog;
  $('prayLogText').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addPrayLog(); } };
  rich = initRich($('noteBody'), $('noteBar'), { t, toast });
  let brTimer = 0;
  $('noteForm').addEventListener('input', () => { clearTimeout(brTimer); brTimer = setTimeout(() => editing && renderBodyRefs(), 400); });
  $('noteRefAddBtn').onclick = addRefFromInput;
  $('noteRefInput').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addRefFromInput(); } };
  $('noteAddRef').onclick = () => { editing.refs.push({ book: passage.book, chapter: passage.chapter, verse: null }); renderEditor(); };
  $('noteForm').onsubmit = e => {
    e.preventDefault();
    const prayer = editing.nb === 'prayer';
    if (prayer) {
      if ($('prayLogText').value.trim()) addPrayLog(); // 이력 칸에 써 두고 저장만 눌렀을 때
      if (!editing.id && !editing.pray.log.length) editing.pray.log.push({ d: today(), x: t('prayLogStart') });
    }
    if ($('noteRefInput').value.trim()) addRefFromInput();
    if (editing.nb === 'meeting') addAct(); // 할 일 칸에 써 두고 저장만 눌렀을 때
    const { pray, f, acts, ...rest } = editing;
    const meet = editing.nb === 'meeting' && acts?.length ? { acts: cleanActs(acts) } : {};
    const fields = cleanFields(f || {});
    const note = putNote({ ...rest, ...meet, ...(prayer ? { pray } : {}), ...(Object.keys(fields).length ? { f: fields } : {}), title: $('noteTitle').value.trim(), body: $('noteBody').value, ...richHtml(), status: prayer ? editing.status || 'praying' : '' });
    $('noteDlg').close();
    if (sel.size) clearSel();
    if (isView('mine')) renderNotes(); else { paintStudy(); toast(t('noteSaved')); } // 읽던 화면에 그대로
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
  onNotes(() => { paintStudy(); if (isView('mine') && !$('noteDlg').open) renderNotes(); });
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
