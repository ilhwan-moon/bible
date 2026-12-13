// 노트 서식 편집기: 한 줄 도구 막대 (옆으로 밀어 보기). 휴대폰에서 본문을 쓰는 동안에는 키보드 바로 위에 붙습니다.
//  굵게·기울임·밑줄, 글자색·형광, 제목, 글머리·번호 목록, 체크박스(☐☑), 인용, 구분선, 링크, 성경 구절, 되돌리기·다시하기,
//  취소선, 크기·글꼴, 정렬, 들여쓰기·내어쓰기, 성경 아이콘, 표(칸 색·머리줄·지우기), 이미지(크기·자리·지우기), 서식 지우기
//  내용은 html 로 저장하고(본문 글은 body 로 따로 — 찾기·미리보기·공유용), 화면에 넣기 전에 늘 sanitizeHtml 로 걸러 냅니다.
import { el } from './dom.js';
import { icon } from './icons.js';
import { ICONS, iconName } from './study.js';

export const HTML_MAX = 900000; // 계정 저장 한도(문서 1MB) 안쪽

// ── 걸러 내기: 허용한 태그·속성·스타일만
const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'MARK', 'SPAN', 'FONT', 'P', 'DIV', 'BR', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IMG', 'HR', 'SUB', 'SUP', 'CODE', 'PRE']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'META', 'LINK', 'TITLE', 'HEAD', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'VIDEO', 'AUDIO', 'CANVAS']);
const STYLE = ['color', 'background-color', 'font-size', 'font-family', 'text-align', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'width', 'margin-left'];
const okColor = v => /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|[a-z]+|transparent)$/i.test(v);
const okUrl = u => /^(https?:|mailto:|tel:)/i.test(u.trim());
const okImg = u => /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(u) || /^https:\/\//i.test(u);

function cleanStyle(node) {
  const out = [];
  for (const p of STYLE) {
    const v = node.style.getPropertyValue(p).trim();
    if (!v || /url\(|expression|javascript/i.test(v)) continue;
    if ((p === 'color' || p === 'background-color') && !okColor(v)) continue;
    if (p === 'width' && node.tagName !== 'IMG') continue;
    if (p === 'margin-left' && !/^[2468]em$/.test(v)) continue; // 들여쓰기 단계만
    out.push(`${p}:${v}`);
  }
  return out.join(';');
}
function cleanNode(node, doc) {
  for (const c of [...node.childNodes]) {
    if (c.nodeType === 3) continue;
    if (c.nodeType !== 1) { c.remove(); continue; }
    const tag = c.tagName;
    if (DROP.has(tag)) { c.remove(); continue; }
    cleanNode(c, doc);
    if (!KEEP.has(tag)) { c.replaceWith(...c.childNodes); continue; }
    const style = c.getAttribute('style') ? cleanStyle(c) : '';
    const keep = {};
    if (tag === 'A') { const h = c.getAttribute('href') || ''; if (okUrl(h)) Object.assign(keep, { href: h, target: '_blank', rel: 'noopener noreferrer' }); }
    if (tag === 'IMG') { const s = c.getAttribute('src') || ''; if (!okImg(s)) { c.remove(); continue; } keep.src = s; keep.alt = (c.getAttribute('alt') || '').slice(0, 200); }
    if (tag === 'TD' || tag === 'TH') for (const a of ['colspan', 'rowspan']) { const n = Number(c.getAttribute(a)); if (n > 1 && n < 20) keep[a] = String(n); }
    if (tag === 'FONT') { const col = c.getAttribute('color'); if (col && okColor(col)) keep.color = col; }
    for (const a of [...c.attributes]) c.removeAttribute(a.name);
    for (const [k, v] of Object.entries(keep)) c.setAttribute(k, v);
    if (style) c.setAttribute('style', style);
  }
}
export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
  cleanNode(doc.body, doc);
  return doc.body.innerHTML;
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** 예전 노트(글만) → 줄마다 div */
export const textToHtml = text => String(text || '').split('\n').map(l => `<div>${l ? esc(l).replace(/^ +| {2,}/g, m => '&nbsp;'.repeat(m.length)) : '<br>'}</div>`).join(''); // 들여쓰기·여러 칸 띄움 보존
/** 서식이 정말 있는지 (없으면 html 은 저장하지 않음) */
export const hasFormat = html => /<(?!\/?(div|br|p)\b)[a-z]/i.test(html) || /style=/i.test(html);

// ── 이미지: 긴 쪽 1280px, JPEG 로 줄여서 넣기
export async function shrinkImage(file, max = 1280, q = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    let s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    for (let tries = 0; tries < 4; tries++) {
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q);
      if (data.length < 260000) return data;
      s *= 0.75; q = Math.max(0.6, q - 0.08);
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

const COLORS = ['#1b1e23', '#c0392b', '#d4643f', '#c98a12', '#3f8f4a', '#14907f', '#2f6fdb', '#7a55d6', '#8a8f98'];
const MARKS = ['#fff3a3', '#ffd8a8', '#ffc9de', '#c8f2c2', '#c9e7ff', '#e5d7ff', 'transparent'];
const FONTS = [['inherit', 'fontDefault'], ["'Noto Serif KR','Nanum Myeongjo',serif", 'fontSerif'], ["'Noto Sans KR','Nanum Gothic',sans-serif", 'fontSans'], ["ui-monospace,Menlo,Consolas,monospace", 'fontMono']];
const SIZES = [['2', 'sizeS'], ['3', 'sizeM'], ['5', 'sizeL'], ['6', 'sizeXL']];

/**
 * contenteditable 편집기를 붙입니다. ed.value 는 글(줄바꿈 포함), ed.html 은 서식 있는 내용.
 * @param {HTMLElement} ed  contenteditable 칸
 * @param {HTMLElement} bar 도구 막대 칸
 * @param pickVerse () => Promise<{ text, label } | null>  넣을 성경 구절 고르기
 */
export function initRich(ed, bar, { t, toast, lang, pickVerse }) {
  ed.contentEditable = 'true';
  ed.classList.add('rich');
  ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true');
  Object.defineProperty(ed, 'value', {
    get: () => ed.innerText.replace(/[\u00a0\t]/g, ' ').replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
    set: v => { ed.innerHTML = textToHtml(v); ping(); },
  });
  Object.defineProperty(ed, 'html', {
    get: () => sanitizeHtml(ed.innerHTML),
    set: v => { ed.innerHTML = sanitizeHtml(v); ping(); },
  });
  const ping = () => { ed.classList.toggle('empty', !ed.textContent.trim() && !ed.querySelector('img,table,hr')); };
  ed.addEventListener('input', ping);

  // 선택 영역 기억 (도구를 누르면 칸에서 초점이 빠지므로)
  let range = null;
  document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (s.rangeCount && ed.contains(s.anchorNode)) { range = s.getRangeAt(0).cloneRange(); syncBar(); }
  });
  const live = () => { const s = getSelection(); return s.rangeCount && ed.contains(s.anchorNode) && ed.contains(s.focusNode) ? s.getRangeAt(0).cloneRange() : null; };
  const restore = () => {
    const now = live();
    if (now) range = now; // selectionchange 가 늦게 와도 지금 커서를 씁니다
    ed.focus({ preventScroll: true });
    let r = range && ed.contains(range.startContainer) ? range : null;
    if (!r) { r = document.createRange(); let last = ed; while (last.lastChild && !['BR', 'HR', 'IMG', 'TABLE'].includes(last.lastChild.nodeName)) last = last.lastChild; r.selectNodeContents(last); r.collapse(false); } // 커서를 둔 적이 없으면 끝에
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  };
  // 굵게·기울임 따위는 <b><i><u> 로 (사파리에서도 저장 후 그대로), 색·크기·글꼴은 style 로
  const TAGGED = new Set(['bold', 'italic', 'underline', 'strikeThrough']);
  const run = (cmd, val = null) => { restore(); document.execCommand('styleWithCSS', false, !TAGGED.has(cmd)); document.execCommand(cmd, false, val); ed.dispatchEvent(new Event('input', { bubbles: true })); syncBar(); };
  const insert = html => run('insertHTML', html);
  const cellOf = () => { const n = range?.startContainer; const e = n && (n.nodeType === 1 ? n : n.parentElement); return e?.closest('td,th'); };

  const BOX = /^[☐☑][ \u00a0]?/;
  const BLOCKS = 'div,p,li,h1,h2,h3,h4,blockquote,td,th,pre';
  const elOf = n => (n.nodeType === 1 ? n : n.parentElement);
  const blockOf = n => { const b = elOf(n).closest(BLOCKS); return b && b !== ed && ed.contains(b) ? b : ed; };
  /** 커서가 있는 줄의 첫 자리 [node, offset] */
  function lineStart(node, offset) {
    const block = blockOf(node), point = document.createRange();
    point.setStart(node, offset); point.collapse(true);
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let first = null, br = null;
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.nodeName === 'BR') {
        if (point.comparePoint(n.parentNode, [...n.parentNode.childNodes].indexOf(n) + 1) > 0) break;
        br = n; first = null;
      } else if (n.nodeType === 3 && n.data) {
        if (blockOf(n) !== block) { first = null; br = null; continue; }
        first ||= n;
        if (n === node) break;
      }
    }
    if (first && point.comparePoint(first, 0) <= 0) return [first, 0];
    return br ? [br.parentNode, [...br.parentNode.childNodes].indexOf(br) + 1] : [block, 0];
  }
  const boxAt = ([n]) => (n.nodeType === 3 ? BOX.exec(n.data)?.[0] || '' : '');
  const select = (n, from, to = from) => { const r = document.createRange(); r.setStart(n, from); r.setEnd(n, to); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  const changed = () => { ed.dispatchEvent(new Event('input', { bubbles: true })); syncBar(); };
  /** 체크박스: 고른 줄 앞에 ☐ 넣기·빼기 (글자라서 찾기·공유·회의 할 일에 그대로 쓰입니다) */
  function checkbox() {
    restore();
    const r = getSelection().getRangeAt(0), caret = [r.startContainer, r.startOffset];
    const many = r.collapsed ? [] : [...ed.querySelectorAll(BLOCKS)].filter(b => r.intersectsNode(b) && !b.querySelector(BLOCKS) && b.textContent.trim());
    const lines = many.length > 1 ? many.map(b => lineStart(b, 0)) : [lineStart(...caret)];
    const remove = lines.every(boxAt);
    for (const at of lines) {
      const box = boxAt(at);
      if (remove) { select(at[0], 0, box.length); document.execCommand('delete'); }
      else if (!box) { select(...at); document.execCommand('insertText', false, '☐ '); }
    }
    // 줄 중간에서 눌렀으면 커서를 제자리로
    const [n, o] = caret, shift = remove ? -2 : 2;
    if (lines.length === 1 && n.nodeType === 3 && n.isConnected && o > 0) select(n, Math.max(0, Math.min(n.length, o + shift)));
    changed();
  }
  // 편집 중 ☐ 를 누르면 ☑
  ed.addEventListener('click', e => {
    const hit = document.caretRangeFromPoint?.(e.clientX, e.clientY), n = hit?.startContainer;
    if (!n || n.nodeType !== 3 || !ed.contains(n) || !BOX.test(n.data) || hit.startOffset > 1 || lineStart(n, 0)[0] !== n) return;
    const glyph = document.createRange(); glyph.setStart(n, 0); glyph.setEnd(n, 1);
    const g = glyph.getBoundingClientRect();
    if (e.clientX < g.left - 6 || e.clientX > g.right + 6 || e.clientY < g.top - 4 || e.clientY > g.bottom + 4) return;
    select(n, 0, 1); document.execCommand('insertText', false, n.data[0] === '☐' ? '☑' : '☐'); changed();
  });
  // ☐ 줄에서 Enter: 다음 줄도 ☐, 빈 ☐ 줄에서 Enter: ☐ 지우기
  let carry = false;
  ed.addEventListener('beforeinput', e => {
    carry = false;
    const s = getSelection();
    if (e.inputType !== 'insertParagraph' || !s.isCollapsed || !s.rangeCount) return;
    const at = lineStart(s.anchorNode, s.anchorOffset), box = boxAt(at);
    if (!box) return;
    const block = blockOf(at[0]), line = block === ed ? at[0].data : block.textContent;
    if (line.replace(/[☐☑\s]/g, '')) carry = true;
    else { e.preventDefault(); select(at[0], 0, box.length); document.execCommand('delete'); changed(); }
  });
  ed.addEventListener('input', e => {
    if (!carry || e.inputType !== 'insertParagraph') return;
    carry = false;
    const s = getSelection();
    if (!boxAt(lineStart(s.anchorNode, s.anchorOffset))) { document.execCommand('insertText', false, '☐ '); changed(); }
  });
  const quoted = () => { const now = live(); if (now) range = now; const q = range && elOf(range.startContainer)?.closest('blockquote'); return Boolean(q && ed.contains(q)); };
  /** 인용 풀기 — 여러 줄 인용(말씀 넣기)은 execCommand 로 안 풀려서 직접 */
  function unquote() {
    restore();
    const s = getSelection(), n = s.anchorNode, o = s.anchorOffset, q = elOf(n).closest('blockquote');
    let box = q;
    if (![...q.children].some(c => c.matches(BLOCKS + ',ul,ol,table'))) { box = document.createElement('div'); box.append(...q.childNodes); q.replaceWith(box); }
    else q.replaceWith(...q.childNodes);
    if (n.isConnected) select(n, o);
    changed();
  }
  /** 목록으로 바꾸면 브라우저가 커서를 줄 앞으로 보내므로, 글자 자리를 세어 되돌립니다 */
  function keepCaret(cmd) {
    restore();
    const s = getSelection(), length = (from, n, o) => { const r = document.createRange(); r.setStart(from, 0); r.setEnd(n, o); return r.toString().length; };
    const inLine = s.isCollapsed ? length(blockOf(s.anchorNode), s.anchorNode, s.anchorOffset) : 0;
    let left = inLine ? length(ed, s.anchorNode, s.anchorOffset) : 0;
    run(cmd);
    if (!inLine) return;
    const walk = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (left <= n.length) { select(n, left); range = live(); return; }
      left -= n.length;
    }
  }
  /** 들여쓰기·내어쓰기: 목록은 단계로, 일반 줄은 왼쪽 여백으로 (인용 모양이 되지 않게) */
  function indent(step) {
    restore();
    if (elOf(getSelection().anchorNode).closest('li')) { keepCaret(step > 0 ? 'indent' : 'outdent'); return; }
    if (blockOf(getSelection().anchorNode) === ed) run('formatBlock', 'DIV');
    const r = getSelection().getRangeAt(0);
    const many = r.collapsed ? [] : [...ed.querySelectorAll(BLOCKS)].filter(b => r.intersectsNode(b) && !b.querySelector(BLOCKS));
    for (const b of many.length ? many : [blockOf(r.startContainer)]) {
      if (b === ed) continue;
      const next = Math.min(8, Math.max(0, (parseInt(b.style.marginLeft, 10) || 0) + step * 2));
      b.style.marginLeft = next ? next + 'em' : '';
      if (!b.getAttribute('style')) b.removeAttribute('style');
    }
    changed();
  }
  async function verse() {
    const v = await pickVerse();
    if (v) insert(`<blockquote>${esc(v.text)}<br>— ${esc(v.label)}</blockquote><div><br></div>`);
  }

  // ── 휴대폰: 본문을 쓰는 동안 도구 막대를 키보드 바로 위에 (보이는 화면의 아래 끝)
  const touch = matchMedia('(pointer: coarse)');
  let wrap;
  function place() {
    const dlg = ed.closest('dialog'), on = touch.matches && document.activeElement === ed && (!dlg || dlg.open);
    const was = wrap.classList.contains('dock');
    if (on && !was) bar.style.minHeight = bar.offsetHeight + 'px';
    wrap.classList.toggle('dock', on);
    if (!on) { bar.style.minHeight = ''; wrap.style.top = wrap.style.left = wrap.style.width = ''; if (dlg) dlg.style.paddingBottom = ''; return; }
    const vv = window.visualViewport, h = vv?.height ?? innerHeight, top = (vv?.offsetTop || 0) + h - wrap.offsetHeight;
    Object.assign(wrap.style, { top: top + 'px', left: (vv?.offsetLeft || 0) + 'px', width: (vv?.width ?? innerWidth) + 'px' });
    if (dlg) dlg.style.paddingBottom = Math.max(0, innerHeight - top) + 24 + 'px';
  }
  // 쓰는 줄이 도구 막대·키보드에 가리지 않게
  function reveal() {
    const s = getSelection(), dlg = ed.closest('dialog');
    if (!dlg || !wrap.classList.contains('dock') || !s.rangeCount || !ed.contains(s.anchorNode)) return;
    const r = s.getRangeAt(0), box = r.getClientRects()[0] || elOf(r.startContainer).getBoundingClientRect();
    const over = box.bottom + 8 - wrap.getBoundingClientRect().top;
    if (over > 0 && box.height < 80) dlg.scrollTop += over;
  }
  const move = () => { place(); reveal(); };
  ed.addEventListener('focus', () => setTimeout(move, 0));
  ed.addEventListener('blur', () => setTimeout(place, 150));
  ed.addEventListener('input', () => requestAnimationFrame(reveal));
  addEventListener('resize', move);
  window.visualViewport?.addEventListener('resize', move);
  window.visualViewport?.addEventListener('scroll', place);

  let pop, file, tableTools, imgTools, linkFn, imgFn, picture = null; // picture: 지금 누른 사진
  const marks = {};
  function build() {
  const btn = (ic, label, onclick, extra = {}) => el('button', { type: 'button', class: 'rt-b', title: label, 'aria-label': label, onclick, ...extra }, typeof ic === 'string' ? icon(ic, 18) : ic);
    const txt = (s, cls) => el('span', { class: 'rt-t ' + (cls || '') }, s);
    // 펼침 칸: 색·형광·제목·크기·글꼴·아이콘 (고르는 창(select)은 휴대폰 키보드가 닫혀서 쓰지 않습니다)
    pop = el('div', { class: 'rt-pop', hidden: true });
    const open = (key, items) => () => {
      if (!pop.hidden && pop.dataset.key === key) pop.hidden = true;
      else { pop.dataset.key = key; pop.replaceChildren(...items()); pop.hidden = false; }
      place();
    };
    const item = (cls, label, content, act, extra = {}) => el('button', { type: 'button', class: cls, 'aria-label': label, title: label, onclick: () => { pop.hidden = true; act(); place(); }, ...extra }, content);
    const palette = (cmd, list) => open(cmd, () => list.map(c => item('rt-sw' + (c === 'transparent' ? ' none' : ''), c, null, () => run(cmd, c), { style: `--c:${c}` })));
    const choices = (cmd, list) => open(cmd, () => list.map(([v, k]) => item('rt-opt', t(k), t(k), () => run(cmd, v))));
    const icons = open('icons', () => ICONS.map(([g]) => item('rt-ico', iconName(g, lang()), g, () => run('insertText', g + ' '))));
    const link = () => {
      const url = (prompt(t('rtLinkAsk'), 'https://') || '').trim();
      if (!url || url === 'https://') return;
      const href = /^[a-z]+:/i.test(url) ? url : 'https://' + url;
      if (!okUrl(href)) return;
      if (range && !range.collapsed) run('createLink', href);
      else insert(`<a href="${esc(href)}">${esc(url)}</a>&nbsp;`);
    };
    const table = () => {
      const r = Math.min(20, Math.max(1, Number(prompt(t('rtRows'), '3')) || 0)), c = Math.min(8, Math.max(1, Number(prompt(t('rtCols'), '3')) || 0));
      if (!r || !c) return;
      const row = tag => `<tr>${`<${tag}><br></${tag}>`.repeat(c)}</tr>`;
      insert(`<table data-new="1"><tbody>${row('th')}${row('td').repeat(r - 1)}</tbody></table><div><br></div>`);
      const tb = ed.querySelector('table[data-new]');
      if (tb) { tb.removeAttribute('data-new'); const c = tb.querySelector('th,td'), rg = document.createRange(); rg.setStart(c, 0); rg.collapse(true); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(rg); range = rg.cloneRange(); syncBar(); }
    };
    file = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (f) await addImage(f);
    } });
    async function addImage(f) {
      const data = await shrinkImage(f).catch(() => null);
      if (!data) { toast(t('rtImgFail')); return; }
      if (ed.innerHTML.length + data.length > HTML_MAX) { toast(t('rtTooBig')); return; }
      insert(`<img src="${data}" alt=""><div><br></div>`);
    }
    // 표 고치기: 행·열 더하기/빼기 (칸 안에 있을 때만 보임)
    const tbl = fn => () => { const td = cellOf(); if (!td) return; fn(td, td.closest('tr'), td.closest('table')); ed.dispatchEvent(new Event('input', { bubbles: true })); };
    tableTools = el('div', { class: 'rt-row rt-tbl', hidden: true },
      btn(txt('+' + t('rtRow')), t('rtAddRow'), tbl((td, tr) => { const n = document.createElement('tr'); for (const c of tr.children) { const d = document.createElement('td'); d.innerHTML = '<br>'; if (c.colSpan > 1) d.colSpan = c.colSpan; n.append(d); } tr.after(n); })),
      btn(txt('+' + t('rtCol')), t('rtAddCol'), tbl((td, tr, tb) => { const i = [...tr.children].indexOf(td); for (const r of tb.rows) { const c = document.createElement(r.cells[i]?.tagName === 'TH' ? 'th' : 'td'); c.innerHTML = '<br>'; r.cells[i] ? r.cells[i].after(c) : r.append(c); } })),
      btn(txt('−' + t('rtRow')), t('rtDelRow'), tbl((td, tr, tb) => { tb.rows.length > 1 ? tr.remove() : tb.remove(); })),
      btn(txt('−' + t('rtCol')), t('rtDelCol'), tbl((td, tr, tb) => { const i = [...tr.children].indexOf(td); if (tr.children.length < 2) { tb.remove(); return; } for (const r of [...tb.rows]) r.cells[i]?.remove(); })),
      btn(txt(t('rtCellBg')), t('rtCellBg'), open('cell', () => MARKS.map(c => item('rt-sw' + (c === 'transparent' ? ' none' : ''), c, null, tbl(td => { td.style.backgroundColor = c === 'transparent' ? '' : c; }), { style: `--c:${c}` })))),
      btn(txt(t('rtHead')), t('rtHead'), tbl((td, tr, tb) => { const first = [...tb.rows[0].cells], to = first.every(c => c.tagName === 'TH') ? 'td' : 'th'; for (const c of first) { const d = document.createElement(to); d.append(...c.childNodes); for (const a of c.attributes) d.setAttribute(a.name, a.value); c.replaceWith(d); } range = null; })),
      btn(txt(t('rtDelTable')), t('rtDelTable'), tbl((td, tr, tb) => { tb.remove(); range = null; })));
    // 사진 고치기: 크기·자리·지우기 (사진을 누르면 보임)
    const img = fn => () => { if (!picture?.isConnected) return; fn(picture); changed(); };
    const align = v => img(p => { let box = p.parentElement; if (box === ed || !box.matches(BLOCKS)) { box = document.createElement('div'); p.replaceWith(box); box.append(p); } box.style.textAlign = v; });
    imgTools = el('div', { class: 'rt-row rt-tbl', hidden: true },
      ...[['rtImgS', '25%'], ['rtImgM', '50%'], ['rtImgL', '100%']].map(([k, w]) => btn(txt(t(k)), t(k), img(p => { p.style.width = w; }))),
      btn('alignL', t('rtLeft'), align('left')), btn('alignC', t('rtCenter'), align('center')),
      btn(txt(t('rtImgDel')), t('rtImgDel'), img(p => { p.remove(); picture = null; })));
    picture = null;

    for (const k in marks) delete marks[k];
    const toggle = (cmd, node) => (marks[cmd] = node);
    bar.classList.add('rt-bar');
    wrap = el('div', { class: 'rt-wrap', onmousedown: e => e.preventDefault() }, // 눌러도 본문의 커서·키보드는 그대로
      pop, tableTools, imgTools,
      el('div', { class: 'rt-row', role: 'toolbar', onwheel: e => { const r = e.currentTarget; if (r.scrollWidth > r.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); r.scrollLeft += e.deltaY; } } }, // PC 마우스 휠로도 옆으로
        el('div', { class: 'rt-g' },
          toggle('bold', btn(txt('B', 'b'), t('rtBold'), () => run('bold'))),
          toggle('italic', btn(txt('I', 'i'), t('rtItalic'), () => run('italic'))),
          toggle('underline', btn(txt('U', 'u'), t('rtUnderline'), () => run('underline'))),
          btn(el('span', { class: 'rt-t rt-color' }, 'A'), t('rtColor'), palette('foreColor', COLORS)),
          btn('marker', t('rtMark'), palette('hiliteColor', MARKS)),
          btn(txt('H', 'b'), t('rtStyle'), choices('formatBlock', [['H2', 'rtH1'], ['H3', 'rtH2'], ['DIV', 'rtBody']]))),
        el('div', { class: 'rt-g' },
          toggle('insertUnorderedList', btn('listUl', t('rtUl'), () => keepCaret('insertUnorderedList'))),
          toggle('insertOrderedList', btn('listOl', t('rtOl'), () => keepCaret('insertOrderedList'))),
          btn(txt('☑'), t('rtCheck'), checkbox),
          btn(txt('❝', 'b'), t('rtQuote'), () => (quoted() ? unquote() : run('formatBlock', 'BLOCKQUOTE'))),
          btn('hr', t('rtHr'), () => insert('<hr><div><br></div>')),
          btn('link', t('rtLink'), link),
          btn(el('span', { class: 'rt-verse' }, icon('book', 17), t('rtVerseShort')), t('rtVerse'), verse, { class: 'rt-b rt-wide' })),
        el('div', { class: 'rt-g' }, btn('undo', t('rtUndo'), () => run('undo')), btn('redo', t('rtRedo'), () => run('redo'))),
        el('div', { class: 'rt-g' },
          toggle('strikeThrough', btn(txt('S', 's'), t('rtStrike'), () => run('strikeThrough'))),
          btn(txt('가±'), t('rtSize'), choices('fontSize', SIZES)),
          btn(txt('가', 'b'), t('rtFont'), choices('fontName', FONTS)),
          btn(txt('✝️'), t('rtIcon'), icons),
          btn('outdent', t('rtOutdent'), () => indent(-1)),
          btn('indent', t('rtIndent'), () => indent(1)),
          toggle('justifyLeft', btn('alignL', t('rtLeft'), () => run('justifyLeft'))),
          toggle('justifyCenter', btn('alignC', t('rtCenter'), () => run('justifyCenter'))),
          toggle('justifyRight', btn('alignR', t('rtRight'), () => run('justifyRight'))),
          btn('table', t('rtTable'), table), btn('image', t('rtImage'), () => file.click()),
          btn('clearFmt', t('rtClear'), () => run('removeFormat')))));
    bar.replaceChildren(wrap, file);

    linkFn = link; imgFn = addImage;
  }
  build();
  function syncBar() {
    for (const [cmd, b] of Object.entries(marks)) { let on = false; try { on = document.queryCommandState(cmd); } catch {} b.classList.toggle('on', on); }
    const was = tableTools.hidden && imgTools.hidden;
    tableTools.hidden = !cellOf();
    imgTools.hidden = !picture?.isConnected;
    if (was !== (tableTools.hidden && imgTools.hidden)) place();
  }
  ed.addEventListener('click', e => { picture = e.target.tagName === 'IMG' ? e.target : null; syncBar(); });
  ed.addEventListener('keydown', () => { if (picture) { picture = null; syncBar(); } });
  // 붙여넣기: 서식은 걸러서, 이미지 파일은 줄여서
  ed.addEventListener('paste', e => {
    const img = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (img) { e.preventDefault(); imgFn(img); return; }
    const html = e.clipboardData?.getData('text/html');
    if (html) { e.preventDefault(); document.execCommand('insertHTML', false, sanitizeHtml(html.replace(/<!--[\s\S]*?-->/g, ''))); }
  });
  // 링크는 편집 중엔 Ctrl/⌘ 누르고 눌러야 열림
  ed.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a && (e.ctrlKey || e.metaKey)) { e.preventDefault(); open(a.href, '_blank', 'noopener'); } });
  ed.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); linkFn(); }
  });
  ping();
  return { syncBar, build, insertHtml: insert, closePop: () => { pop.hidden = true; range = null; picture = null; syncBar(); place(); } };
}
