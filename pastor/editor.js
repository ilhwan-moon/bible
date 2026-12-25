// 답변 쓰는 칸: 굵게·목록·인용·말씀·링크 단추가 있는 입력 칸. 저장하는 글은 js/answer-text.js 의 약속(글자 그대로)이고,
// 화면에서는 표시(**) 대신 서식이 바로 보입니다. 붙여 넣은 글은 서식을 떼고 글자만 받습니다.
import { answerView, safeUrl } from '../js/answer-text.js';
import { BOOKS } from '../js/books.js';
import { loadBook } from '../js/data.js';
import { el } from '../js/dom.js';
import { icon } from '../js/icons.js';
import { verseRef } from '../js/ref.js';
import { formSheet } from './sheet.js';

const B = '\ue000'; // 굵게 표시의 임시 글자: 이어진 굵은 글을 합친 뒤 ** 로 바꿉니다 (직접 적은 **** 는 그대로)
const BLOCK = /^(P|DIV|LI|UL|OL|BLOCKQUOTE|H[1-6])$/;

/** 입력 칸의 요소 → 저장할 글 */
export function toText(root) {
  const lines = [];
  let line = null, prefix = '';
  const open = () => { if (line === null) line = ''; };
  const close = () => { if (line !== null) lines.push(prefix + line.replace(/\u00a0/g, ' ').trimEnd()); line = null; };
  const mark = text => { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text); return m[2] ? `${m[1]}${B}${m[2]}${B}${m[3]}` : text; };
  const walk = (node, bold) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) {
        n.data.split('\n').forEach((part, i) => { if (i) { open(); close(); } if (part) { open(); line += bold ? mark(part) : part; } });
        continue;
      }
      if (n.nodeType !== 1 || n.classList.contains('host')) continue;
      if (n.tagName === 'BR') { open(); close(); continue; }
      if (n.tagName === 'A') { open(); const url = safeUrl(n.getAttribute('href')), name = n.textContent.replace(/[[\]\n]/g, ' ').replace(/ \([^()]*\)$/, m => (n.querySelector('.host') ? '' : m)).trim(); const made = url && name ? (name === url ? url : `[${name}](${url})`) : n.textContent; line += bold || /^(B|STRONG)$/.test(n.firstElementChild?.tagName) ? mark(made) : made; continue; }
      const strong = bold || /^(B|STRONG)$/.test(n.tagName) || Number(n.style.fontWeight) >= 600 || n.style.fontWeight === 'bold';
      if (!BLOCK.test(n.tagName)) { walk(n, strong && !bold ? true : strong); continue; }
      close();
      const before = prefix;
      if (n.tagName === 'LI') prefix = '- '; else if (n.tagName === 'BLOCKQUOTE') prefix = '> ';
      const count = lines.length;
      walk(n, strong); close();
      if (lines.length === count && !n.querySelector('ul,ol,li') && prefix !== '- ') lines.push('');
      prefix = before;
    }
  };
  walk(root, false); close();
  return lines.join('\n').replaceAll(B + B, '').replaceAll(B, '**').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\s+$/g, '');
}

/** 저장한 글 → 입력 칸에 넣을 요소 */
const fromText = text => [...answerView(text).childNodes].flatMap((n, i, all) => {
  if (n.tagName !== 'P') return [n];
  // 문단은 줄마다 칸으로 나눕니다 (기기마다 줄바꿈을 다르게 넣어도 같은 모양이 되게)
  const rows = [el('div')];
  for (const c of n.childNodes) {
    if (c.nodeType === 3) c.data.split('\n').forEach((part, k) => { if (k) rows.push(el('div')); if (part) rows.at(-1).append(part); });
    else rows.at(-1).append(c.cloneNode(true));
  }
  for (const r of rows) if (!r.childNodes.length) r.append(el('br'));
  return rows;
});

/** 말씀 한 곳 → { label, text } 또는 null. 개역한글로 최대 10절 */
export async function verseText(input) {
  const ref = verseRef(input);
  if (!ref) return null;
  const chapter = (await loadBook('krv', ref.book, '../'))[ref.chapter - 1] || [], to = Math.min(ref.to || ref.verse, ref.verse + 9, chapter.length);
  const text = chapter.slice(ref.verse - 1, to).filter(Boolean).join(' ');
  return text ? { label: `${BOOKS[ref.book][0]} ${ref.chapter}:${ref.verse}${to > ref.verse ? `-${to}` : ''}`, text } : null;
}

/** → { node, value(get·set), focus(), onchange } */
export function createEditor({ id, label, max, placeholder = '', value = '' }) {
  const area = el('div', { id, class: 'editor', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, 'data-placeholder': placeholder });
  let range = null, spot = null, composing = false; // spot: 화면을 다시 그릴 때 커서 자리 (Range 는 칸을 옮기면 풀림)
  const api = {
    node: null, area, onchange: () => {},
    get value() { return toText(area); },
    set value(text) { area.replaceChildren(...fromText(text)); empty(); },
    focus() { area.focus({ preventScroll: true }); restore(); },
    get composing() { return composing; },
    /** 화면을 다시 그리기 전에 부르면 focus() 가 그 자리로 돌아갑니다 */
    hold() { keep(); if (range) spot = [range.startContainer, range.startOffset, range.endContainer, range.endOffset]; },
    get over() { return api.value.length > max; },
  };
  const empty = () => area.classList.toggle('blank', !area.textContent.trim() && !area.querySelector('li,blockquote'));
  const keep = () => { const s = getSelection(); if (s.rangeCount && area.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  const restore = () => {
    const s = getSelection();
    if (spot && area.contains(spot[0]) && area.contains(spot[2])) { range = document.createRange(); range.setStart(spot[0], spot[1]); range.setEnd(spot[2], spot[3]); }
    spot = null;
    if (!range || !area.contains(range.startContainer)) { range = document.createRange(); range.selectNodeContents(area); range.collapse(false); }
    s.removeAllRanges(); s.addRange(range);
  };
  const changed = () => { empty(); keep(); paint(); api.onchange(); };
  const inside = tag => { const n = range && (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement); return !!n?.closest(tag) && area.contains(n.closest(tag)); };
  const run = (name, arg) => { api.focus(); document.execCommand(name, false, arg); changed(); };

  const quote = () => { api.focus(); keep(); if (inside('li')) { document.execCommand('insertUnorderedList'); keep(); } document.execCommand('formatBlock', false, inside('blockquote') ? 'div' : 'blockquote'); changed(); };
  // 끼워 넣은 뒤에는 바로 아래 줄에서 이어 쓰게 합니다
  const insertBlock = node => {
    api.focus();
    let at = range.startContainer;
    while (at && at !== area && at.parentNode !== area) at = at.parentNode;
    const next = el('div', {}, el('br'));
    if (!at || at === area) area.append(node, next);
    else { at.after(node, next); if (!at.textContent.trim()) at.remove(); }
    range = document.createRange(); range.setStart(next, 0); range.collapse(true);
    api.focus(); changed();
  };
  const verse = async () => {
    keep();
    let found = null;
    const ok = await formSheet('말씀 넣기', [{ name: 'ref', label: '말씀', placeholder: '예: 요한복음 3:16', max: 60, hint: '개역한글 본문이 답변에 들어갑니다. 「요 3:16-18」처럼 한 번에 10절까지 됩니다.' }], '넣기', async v => {
      try { found = await verseText(v.ref); } catch { return '본문을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'; }
      return found ? '' : '말씀을 찾지 못했습니다. 「요한복음 3:16」처럼 적어 주세요.';
    });
    if (ok && found) insertBlock(el('blockquote', {}, found.text, el('br'), `(${found.label})`));
  };
  const link = async () => {
    keep();
    const picked = range && !range.collapsed ? range.toString().replace(/\s+/g, ' ').trim() : '';
    let made = null;
    const ok = await formSheet('링크 넣기', [
      { name: 'url', label: '주소', type: 'url', placeholder: 'https://', max: 1000, hint: '유튜브, 문서, 사진의 주소를 붙여 넣으세요. 구글 드라이브 파일은 공유 설정을 「링크가 있는 모든 사용자」로 바꿔야 받는 분이 열 수 있습니다.' },
      { name: 'name', label: '보일 이름', placeholder: '예: 지난주 설교 영상', value: picked, max: 80 },
    ], '넣기', v => {
      const url = safeUrl(/^[a-z]+:/i.test(v.url) ? v.url : `https://${v.url}`);
      if (!url || url.length > 1000 || /[()]/.test(url)) return 'https:// 로 시작하는 주소를 붙여 넣어 주세요.';
      made = el('a', { href: url }, v.name.replace(/[[\]]/g, '') || url);
      return '';
    });
    if (!ok || !made) return;
    api.focus(); range.deleteContents(); range.insertNode(made);
    const gap = document.createTextNode(' '); made.after(gap);
    range = document.createRange(); range.setStart(gap, 1); range.collapse(true);
    api.focus(); changed();
  };

  const tool = (name, text, job, state) => {
    const b = el('button', { type: 'button', class: 'tool', 'aria-pressed': state ? 'false' : null }, name === 'B' ? el('b', { class: 'glyph', 'aria-hidden': 'true' }, '가') : icon(name, 22), text);
    b.onpointerdown = e => e.preventDefault(); // 누를 때 고른 글과 자판이 풀리지 않게
    b.onclick = job; b.state = state;
    return b;
  };
  const tools = [
    tool('B', '굵게', () => run('bold'), () => { try { return document.queryCommandState('bold'); } catch { return false; } }),
    tool('listUl', '목록', () => run('insertUnorderedList'), () => inside('li')),
    tool('quote', '인용', quote, () => inside('blockquote')),
    tool('book', '말씀', verse), tool('link', '링크', link),
  ];
  const paint = () => { for (const b of tools) if (b.state) b.setAttribute('aria-pressed', String(b.state())); };
  area.oninput = changed;
  area.onkeyup = area.onpointerup = () => { keep(); paint(); };
  area.onblur = () => { if (!spot) keep(); };
  area.addEventListener('compositionstart', () => { composing = true; });
  area.addEventListener('compositionend', () => { composing = false; api.onidle?.(); });
  area.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n')); };
  area.ondrop = e => e.preventDefault();
  area.onclick = e => { if (e.target.closest('a')) e.preventDefault(); };
  api.node = el('div', { class: 'editor-box' }, el('div', { class: 'tools-row', role: 'toolbar', 'aria-label': '서식' }, ...tools), area);
  api.value = value;
  return api;
}
