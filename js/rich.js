// 노트 서식 편집기: 굵게·기울임·밑줄·취소선, 글자색·형광, 크기·글꼴, 제목·인용, 목록, 정렬, 링크, 표, 이미지, 구분선
//  내용은 html 로 저장하고(본문 글은 body 로 따로 — 찾기·미리보기·공유용), 화면에 넣기 전에 늘 sanitizeHtml 로 걸러 냅니다.
import { el } from './dom.js';
import { icon } from './icons.js';

export const HTML_MAX = 900000; // 계정 저장 한도(문서 1MB) 안쪽

// ── 걸러 내기: 허용한 태그·속성·스타일만
const KEEP = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'MARK', 'SPAN', 'FONT', 'P', 'DIV', 'BR', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IMG', 'HR', 'SUB', 'SUP', 'CODE', 'PRE']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'TEMPLATE', 'META', 'LINK', 'TITLE', 'HEAD', 'NOSCRIPT', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'VIDEO', 'AUDIO', 'CANVAS']);
const STYLE = ['color', 'background-color', 'font-size', 'font-family', 'text-align', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'width'];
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
export const textToHtml = text => String(text || '').split('\n').map(l => `<div>${l ? esc(l) : '<br>'}</div>`).join('');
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
 */
export function initRich(ed, bar, { t, toast }) {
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
  const restore = () => {
    ed.focus({ preventScroll: true });
    if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
  };
  const run = (cmd, val = null) => { restore(); document.execCommand('styleWithCSS', false, true); document.execCommand(cmd, false, val); ed.dispatchEvent(new Event('input', { bubbles: true })); syncBar(); };
  const insert = html => run('insertHTML', html);
  const cellOf = () => { const n = range?.startContainer; const e = n && (n.nodeType === 1 ? n : n.parentElement); return e?.closest('td,th'); };

  let pop, file, tableTools, linkFn, imgFn;
  const marks = {};
  function build() {
  const btn = (ic, label, onclick, extra = {}) => el('button', { type: 'button', class: 'rt-b', title: label, 'aria-label': label, onmousedown: e => e.preventDefault(), onclick, ...extra }, typeof ic === 'string' ? icon(ic, 18) : ic);
    const txt = (s, cls) => el('span', { class: 'rt-t ' + (cls || '') }, s);
    const sel = (label, opts, onchange) => el('select', { class: 'rt-s', title: label, 'aria-label': label, onchange: e => { onchange(e.target.value); e.target.selectedIndex = 0; } },
      el('option', { value: '' , disabled: true, selected: true }, label), ...opts.map(([v, k]) => el('option', { value: v }, t(k))));
    // 색 고르기 (글자색·형광)
    pop = el('div', { class: 'rt-pop', hidden: true });
    const palette = (cmd, list) => () => {
      if (!pop.hidden && pop.dataset.cmd === cmd) { pop.hidden = true; return; }
      pop.dataset.cmd = cmd;
      pop.replaceChildren(...list.map(c => el('button', { type: 'button', class: 'rt-sw' + (c === 'transparent' ? ' none' : ''), style: `--c:${c}`, 'aria-label': c, onmousedown: e => e.preventDefault(),
        onclick: () => { run(cmd, c); pop.hidden = true; } })));
      pop.hidden = false;
    };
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
    tableTools = el('div', { class: 'rt-g rt-tbl', hidden: true },
      btn(txt('+' + t('rtRow')), t('rtAddRow'), tbl((td, tr) => { const n = document.createElement('tr'); for (const c of tr.children) { const d = document.createElement('td'); d.innerHTML = '<br>'; if (c.colSpan > 1) d.colSpan = c.colSpan; n.append(d); } tr.after(n); })),
      btn(txt('+' + t('rtCol')), t('rtAddCol'), tbl((td, tr, tb) => { const i = [...tr.children].indexOf(td); for (const r of tb.rows) { const c = document.createElement(r.cells[i]?.tagName === 'TH' ? 'th' : 'td'); c.innerHTML = '<br>'; r.cells[i] ? r.cells[i].after(c) : r.append(c); } })),
      btn(txt('−' + t('rtRow')), t('rtDelRow'), tbl((td, tr, tb) => { tb.rows.length > 1 ? tr.remove() : tb.remove(); })),
      btn(txt('−' + t('rtCol')), t('rtDelCol'), tbl((td, tr, tb) => { const i = [...tr.children].indexOf(td); if (tr.children.length < 2) { tb.remove(); return; } for (const r of [...tb.rows]) r.cells[i]?.remove(); })));

    for (const k in marks) delete marks[k];
    const toggle = (cmd, node) => (marks[cmd] = node);
    bar.classList.add('rt-bar');
    bar.replaceChildren(
      el('div', { class: 'rt-row' },
        el('div', { class: 'rt-g' }, btn('undo', t('rtUndo'), () => run('undo')), btn('redo', t('rtRedo'), () => run('redo'))),
        el('div', { class: 'rt-g' },
          sel(t('rtStyle'), [['P', 'rtBody'], ['H2', 'rtH1'], ['H3', 'rtH2'], ['BLOCKQUOTE', 'rtQuote']], v => run('formatBlock', v)),
          sel(t('rtFont'), FONTS, v => run('fontName', v)),
          sel(t('rtSize'), SIZES, v => run('fontSize', v))),
        el('div', { class: 'rt-g' },
          toggle('bold', btn(txt('B', 'b'), t('rtBold'), () => run('bold'))),
          toggle('italic', btn(txt('I', 'i'), t('rtItalic'), () => run('italic'))),
          toggle('underline', btn(txt('U', 'u'), t('rtUnderline'), () => run('underline'))),
          toggle('strikeThrough', btn(txt('S', 's'), t('rtStrike'), () => run('strikeThrough'))),
          btn(el('span', { class: 'rt-t rt-color' }, 'A'), t('rtColor'), palette('foreColor', COLORS)),
          btn('marker', t('rtMark'), palette('hiliteColor', MARKS))),
        el('div', { class: 'rt-g' },
          toggle('insertUnorderedList', btn('listUl', t('rtUl'), () => run('insertUnorderedList'))),
          toggle('insertOrderedList', btn('listOl', t('rtOl'), () => run('insertOrderedList'))),
          toggle('justifyLeft', btn('alignL', t('rtLeft'), () => run('justifyLeft'))),
          toggle('justifyCenter', btn('alignC', t('rtCenter'), () => run('justifyCenter'))),
          toggle('justifyRight', btn('alignR', t('rtRight'), () => run('justifyRight')))),
        el('div', { class: 'rt-g' },
          btn('link', t('rtLink'), link), btn('table', t('rtTable'), table), btn('image', t('rtImage'), () => file.click()),
          btn('hr', t('rtHr'), () => insert('<hr><div><br></div>')), btn('clearFmt', t('rtClear'), () => run('removeFormat'))),
        tableTools),
      pop, file);

    linkFn = link; imgFn = addImage;
  }
  build();
  function syncBar() {
    for (const [cmd, b] of Object.entries(marks)) { let on = false; try { on = document.queryCommandState(cmd); } catch {} b.classList.toggle('on', on); }
    tableTools.hidden = !cellOf();
  }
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
  return { syncBar, build, closePop: () => { pop.hidden = true; } };
}
