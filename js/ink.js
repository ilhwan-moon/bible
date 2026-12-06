// 성경 필기 — 진짜 성경책에 쓰듯이 (아이패드 · 애플펜슬). 마이홈 필기를 옮긴 것.
//  · 내 성경책: 새로 깨끗하게 쓰고 싶으면 성경책을 한 권 더 만듭니다. 책마다 필기가 따로 쌓입니다.
//  · 본문은 폭 680 의 고정 종이에 고정 글꼴로 놓고 화면 폭에 맞춰 통째로 줄이거나 키웁니다 — 기기가 달라도 같은 자리.
//  · 도구: 펜 · 형광펜 · 글자 · 아이콘 · 지우개 · 되돌리기/다시. 애플펜슬로만 쓰고 손가락은 스크롤 (손가락 쓰기를 켜면 손가락도).
//  · 형광펜 '글자에 맞춰 칠하기'는 읽기 화면의 형광펜과 같이 저장됩니다.
//  · 저장: 쓰고 나서 잠깐 뒤 이 기기에, 로그인했으면 계정(users/{uid}/ink/…)에도.
import { loadBook, VERSIONS } from './data.js';
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { COVERS, HL_INK, INK_LANGS, INK_MAX, INK_W, PEN_COLORS, SIZES, cleanDoc, langOf, pageKey, pagesOf, pathD, segDist, summarize, undoOp } from './ink-model.js';
import { today } from './plans.js';
import { ICONS, glossOf, iconName, memosAt, newId, segments, setPart, vkey } from './study.js';
import { notes, onNotes } from './notes-store.js';
import { memoShown, openMemo, toggleMemos } from './memo.js';
import { refLabel, save, state, t } from './store.js';

const SVG = 'http://www.w3.org/2000/svg';
const EXTRA_ICONS = ['⭐', '❤️', '✝️', '🙏', '❗', '❓', '💡', '✔️', '👍', '🔥', '📌', '😊'];
const ALL_ICONS = [...new Set([...EXTRA_ICONS, ...ICONS.map(x => x[0])])];
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);

const I = {
  on: ls('dailybible.inkOn') === '1', nb: ls('dailybible.inkNb') || '', tool: 'pen',
  colorI: { pen: 0, hl: 0, text: 0, ul: 2 }, sizeI: { pen: 1, hl: 1, text: 1, icon: 1, ul: 1 }, icon: '⭐',
  finger: ls('dailybible.inkFinger') === '1', opts: false, snap: ls('dailybible.inkSnap') !== '0', onlyDate: '',
  ctx: null, doc: null, undo: [], redo: [], dirty: false, saving: false, again: false, timer: 0,
  tops: [], scale: 1, zoom: Math.min(3, Math.max(0.5, Number(ls('dailybible.inkZoom')) || 1)), cur: null, erased: null, erasedMarks: null, tbox: null, status: '',
};
let remote = null; // 로그인했을 때 { get(key), put(key, data) }
let go = () => {};
let afterMark = () => {}; // 읽기 화면 형광펜을 바꿨을 때 (app.js 가 다시 칠함)

export const inkOn = () => I.on;
export const setInkRemote = api => { remote = api; if (api) pushPending(); };

// 인터넷이 없을 때 쓴 필기: 장 목록을 기기에 적어 두었다가, 연결되면(또는 다음 로그인 때) 계정에 올립니다
const PENDING = 'dailybible.inkPending';
const pending = () => { try { return JSON.parse(ls(PENDING)) || {}; } catch { return {}; } };
function markPending(ctx, on) {
  const p = pending();
  if (on) p[ctx.key] = { nb: ctx.nb, book: ctx.book, chapter: ctx.chapter }; else delete p[ctx.key];
  ls(PENDING, JSON.stringify(p));
}
let pushing = false;
export async function pushPending() {
  if (!remote || pushing || !navigator.onLine) return;
  pushing = true;
  const api = remote;
  try {
    for (const [key, meta] of Object.entries(pending())) {
      if (I.ctx?.key === key && (I.dirty || I.saving)) continue; // 펴 둔 장은 flush 가 올립니다
      let local; try { local = JSON.parse(ls('dailybible.ink.' + key)); } catch {}
      if (!local?.j) { markPending({ key }, false); continue; }
      const r = await api.get(key).catch(() => undefined);
      if (r === undefined) break; // 아직 연결 안 됨
      if (!r || local.u > r.u) {
        const { counts, dates } = summarize(JSON.parse(local.j).items || []);
        await api.put(key, { ...meta, j: local.j, counts, dates, u: local.u });
      }
      markPending({ key }, false);
    }
  } catch {} finally { pushing = false; }
}
const books = () => state.inkBooks.filter(b => !b.archived).sort((a, b) => a.created - b.created);
function current() {
  let b = state.inkBooks.find(x => x.id === I.nb && !x.archived);
  if (!b) { b = books().slice(-1)[0] || null; if (b) { I.nb = b.id; ls('dailybible.inkNb', b.id); } }
  return b;
}
const colorNow = () => (I.tool === 'hl' ? HL_INK[I.colorI.hl][0] : PEN_COLORS[I.colorI[I.tool === 'text' || I.tool === 'ul' ? I.tool : 'pen']]);
const sizeKey = () => (I.tool === 'ul' ? 'pen' : I.tool); // 밑줄 굵기는 펜과 같은 세 가지

// ── 화면
/** 필기 모드 켜기/끄기 (app.js 의 renderText 가 본문 대신 이것을 부릅니다) */
export function setInk(on) {
  flush();
  I.on = on; ls('dailybible.inkOn', on ? '1' : '0');
  if (!on) I.onlyDate = '';
  document.dispatchEvent(new Event('inkmode'));
}

export function renderInk(book, chapter, target) {
  const area = $('inkArea');
  document.documentElement.style.setProperty('--head-h', document.querySelector('header').offsetHeight + 'px');
  const b = current();
  if (!b) {
    area.replaceChildren(el('div', { class: 'ink-empty' }, el('div', { class: 'ink-empty-icon' }, icon('pen', 30)), el('h3', {}, t('inkFirst')), el('p', { class: 'small' }, t('inkFirstHelp')),
      el('button', { type: 'button', class: 'primary', onclick: () => editBook('') }, icon('plus', 18, 2), t('inkNewBook'))));
    return;
  }
  area.replaceChildren(...[
    el('div', { class: 'ink-bar', id: 'inkBar' }),
    I.onlyDate ? el('p', { class: 'ink-note' }, el('span', {}, icon('cal', 16), ' ' + fill(t('inkOnlyDate'), { d: I.onlyDate })), el('button', { type: 'button', onclick: () => { I.onlyDate = ''; renderInk(book, chapter); } }, t('showAll'))) : null,
    el('div', { class: 'ink-wrap', id: 'inkWrap' }, el('div', { class: 'ink-page', id: 'inkPage' }, el('div', { class: 'ink-text' }, el('p', { class: 'small' }, t('loading'))))),
    zoomBar()].filter(Boolean));
  renderBar();
  mount(b, book, chapter, target);
}

const HINTS = { text: 'inkHintText', memo: 'inkHintMemo', icon: 'inkHintIcon', erase: 'inkEraseHelp' };
function renderBar() {
  const bar = $('inkBar'), b = current();
  if (!bar || !b) return;
  const tool = (k, ico, label) => el('button', { type: 'button', class: `ink-tool${I.tool === k ? ' on' : ''}`, title: label, onclick: () => { closeTbox(); if (I.tool === k && hasOpts(k)) I.opts = !I.opts; else I.opts = k === 'icon'; I.tool = k; renderBar(); if (HINTS[k]) setStatus(t(HINTS[k])); } }, ico, el('small', {}, label));
  let opts = [];
  if (I.tool === 'pen' || I.tool === 'text' || I.tool === 'ul') opts = PEN_COLORS.map((c, i) => el('button', { type: 'button', class: `ink-dot${I.colorI[I.tool] === i ? ' on' : ''}`, style: `background:${c}`, 'aria-label': t('inkColor'), onclick: () => { I.colorI[I.tool] = i; I.opts = false; renderBar(); } }));
  else if (I.tool === 'hl') opts = [...HL_INK.map(([c, name], i) => el('button', { type: 'button', class: `ink-dot${I.colorI.hl === i ? ' on' : ''}`, style: `background:${c}`, 'aria-label': t('color_' + name), onclick: () => { I.colorI.hl = i; I.opts = false; renderBar(); } })),
    el('button', { type: 'button', class: `ink-snap${I.snap ? ' on' : ''}`, title: t('inkSnapHelp'), onclick: () => { I.snap = !I.snap; ls('dailybible.inkSnap', I.snap ? '1' : '0'); renderBar(); } }, icon('sparkle', 15), ` ${t('inkSnap')} ${I.snap ? 'ON' : 'OFF'}`)];
  else if (I.tool === 'icon') opts = [el('div', { class: 'ink-icons' }, ALL_ICONS.map(e => el('button', { type: 'button', class: I.icon === e ? 'on' : '', title: iconName(e, state.lang), onclick: () => { I.icon = e; I.opts = false; renderBar(); } }, e)))];
  else if (I.tool === 'erase') opts = [el('span', { class: 'small' }, t('inkEraseHelp'))];
  const sizes = SIZES[sizeKey()] ? [el('span', { class: 'sep' }), ...SIZES[sizeKey()].map((_, i) => { const px = (sizeKey() === 'pen' ? 4 + i * 3 : 6 + i * 4) + 'px';
    return el('button', { type: 'button', class: `ink-size${I.sizeI[I.tool] === i ? ' on' : ''}`, 'aria-label': `${t('size')} ${i + 1}`, onclick: () => { I.sizeI[I.tool] = i; I.opts = false; renderBar(); } }, el('i', { style: `width:${px};height:${px}` })); })] : [];
  const b0 = current();
  // 고른 색·크기 (누르면 색·크기 고르기가 펼쳐집니다. 넓은 화면은 늘 펼쳐 둠)
  const col = I.tool === 'hl' ? HL_INK[I.colorI.hl]?.[0] : PEN_COLORS[I.colorI[I.tool]];
  const pick = hasOpts(I.tool) ? el('button', { type: 'button', class: `ink-cur${I.opts ? ' open' : ''}`, title: t('inkColor'), 'aria-expanded': String(I.opts), onclick: () => { I.opts = !I.opts; renderBar(); } },
    I.tool === 'icon' ? el('b', {}, I.icon) : el('i', { style: `background:${col}` }), icon('down', 14, 2)) : null;
  bar.classList.toggle('opts-open', I.opts);
  bar.replaceChildren(...[
    el('button', { type: 'button', class: 'ink-book', title: t('inkShelf'), onclick: openShelf }, el('i', { class: 'cv', style: `background:${b0.color}` }), el('span', {}, b0.name)),
    el('span', { class: 'sep' }),
    tool('pen', icon('pen', 20), t('inkPen')), tool('hl', icon('marker', 20), t('inkHl')), tool('ul', icon('underline', 20), t('inkUl')), tool('text', icon('text', 20), t('inkText')), tool('icon', icon('star', 20), t('icon')), tool('erase', icon('eraser', 20), t('inkErase')), tool('memo', icon('note', 20), t('memo')),
    pick,
    el('span', { class: 'sep' }),
    el('button', { type: 'button', class: 'ink-tool', id: 'inkUndo', disabled: !I.undo.length, title: t('inkUndo'), onclick: () => doUndo(I.undo, I.redo) }, icon('undo', 20), el('small', {}, t('inkUndo'))),
    el('button', { type: 'button', class: 'ink-tool', id: 'inkRedo', disabled: !I.redo.length, title: t('inkRedo'), onclick: () => doUndo(I.redo, I.undo) }, icon('redo', 20), el('small', {}, t('inkRedo'))),
    el('button', { type: 'button', class: 'ink-tool memo-eye', title: t('memoToggle'), 'aria-pressed': String(memoShown()), onclick: toggleMemos }, icon(memoShown() ? 'eye' : 'eyeOff', 20), el('small', {}, t('memoShown'))),
    el('button', { type: 'button', class: `ink-tool${I.finger ? ' on' : ''}`, title: t('inkFinger'), onclick: toggleFinger }, icon('hand', 20), el('small', {}, t('inkFingerShort'))),
    el('button', { type: 'button', class: 'ink-tool', title: t('inkToRead'), onclick: () => setInk(false) }, icon('book', 20), el('small', {}, t('inkToRead'))),
    el('span', { class: 'ink-status', id: 'inkStatus' }, I.status),
    el('div', { class: 'ink-opts' }, opts, sizes)].filter(Boolean));
}
function hasOpts(k) { return k === 'pen' || k === 'hl' || k === 'ul' || k === 'text' || k === 'icon'; }
function refreshButtons() { if ($('inkUndo')) $('inkUndo').disabled = !I.undo.length; if ($('inkRedo')) $('inkRedo').disabled = !I.redo.length; }
function setStatus(s, err) { I.status = s; const n = $('inkStatus'); if (n) { n.textContent = s; n.classList.toggle('err', Boolean(err)); } }
function toggleFinger() {
  I.finger = !I.finger; ls('dailybible.inkFinger', I.finger ? '1' : '0');
  $('inkSvg')?.classList.toggle('finger', I.finger);
  renderBar();
  setStatus(I.finger ? t('inkFingerOn') : t('inkFingerOff'));
}

// ── 종이 펴기
function mainText(v, c = I.ctx) { return c?.texts[0]?.[v - 1] || ''; }
// 어려운 낱말 (읽기 화면과 같은 📕 설정). 뜻은 ::before 로 위에 띄워 줄 높이가 그대로라 필기 자리가 밀리지 않습니다
const glossMode = () => { try { const m = localStorage.getItem('dailybible.glossMode'); return m === 'line' || m === 'off' ? m : 'above'; } catch { return 'above'; } };
function glossFirst(main) { // 낱말마다 처음 나오는 절
  const first = new Map();
  main.forEach((text, i) => { for (const tok of String(text || '').split(/\s+/)) { const [g] = tok ? glossOf(tok) : []; if (g && !first.has(g[1])) first.set(g[1], i + 1); } });
  return first;
}
function glossHtml(text, v, seen, c = I.ctx) {
  const mode = c.ko ? glossMode() : 'off';
  if (mode === 'off') return esc(text);
  return text.split(/(\s+)/).map(tok => {
    const [g] = tok.trim() ? glossOf(tok) : [];
    if (!g) return esc(tok);
    const show = mode === 'above' && c.glossAt?.get(g[1]) === v && !seen.has(g[1]);
    seen.add(g[1]);
    return `<span class="hw"${show ? ` data-g="${esc(g[3])}"` : ''} title="${esc(g[2])}">${esc(tok)}</span>`;
  }).join('');
}
function verseHtml(v, c = I.ctx) {
  const text = mainText(v, c), m = state.hl[vkey(c.book, c.chapter, v)] || {}, seen = new Set();
  if (m.c) return `<span class="hl-${m.c}">${glossHtml(text, v, seen, c)}</span>`;
  return segments(text, m.p || [], c.versions[0]).map(([s, col]) => (col ? `<span class="hl-${col}">${glossHtml(s, v, seen, c)}</span>` : glossHtml(s, v, seen, c))).join('');
}
function pageHtml(c, b) {
  const [main, second] = c.texts, lang = VERSIONS[c.versions[0]].lang, lang2 = c.versions[1] && VERSIONS[c.versions[1]].lang;
  return `<div class="ink-text" lang="${lang}">
      <h2 data-v="0">${esc(refLabel({ book: c.book, chapter: c.chapter }))}<small>${esc(b.name)} · ${esc(c.versions.map(v => VERSIONS[v].short).join(' · '))}</small></h2>
      ${main.map((_, i) => `<p class="iv" data-v="${i + 1}"><sup>${i + 1}</sup><span class="ivk">${verseHtml(i + 1, c)}</span>${second ? `<span class="en" lang="${lang2}">${esc(second[i] || '')}</span>` : ''}</p>`).join('')}
    </div><div class="ink-margin"></div>`;
}
// 장·절을 골라 들어왔을 때 그 절로 (종이가 확대·축소돼 있어도 화면 위치로 계산)
function goVerse(v) {
  const row = v > 1 && document.querySelector(`#inkPage .iv[data-v="${v}"]`);
  if (!row) { scrollTo(0, 0); return; }
  const r = row.getBoundingClientRect();
  scrollTo(0, Math.max(0, scrollY + r.top - (innerHeight - r.height) / 2));
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 2200);
}
function paintVerse(v) { const n = document.querySelector(`#inkPage .iv[data-v="${v}"] .ivk`); if (n) n.innerHTML = verseHtml(v); }

async function mount(b, book, chapter, target) {
  const key = pageKey(b.id, book, chapter);
  if (I.ctx && I.ctx.key !== key) flush();
  const same = I.ctx?.key === key && I.doc;
  const versions = langOf(b.lang)[1];
  const ctx = { nb: b.id, book, chapter, key, versions, texts: [] };
  I.ctx = ctx;
  if (!same) { I.undo = []; I.redo = []; I.doc = null; }
  try { ctx.texts = await Promise.all(versions.map(v => loadBook(v, book).then(x => x[chapter - 1] || []))); }
  catch { const pg = $('inkPage'); if (pg) pg.replaceChildren(el('div', { class: 'ink-text' }, el('p', {}, t('error')))); return; }
  if (I.ctx !== ctx || !$('inkPage')) return; // 그 사이 다시 펼쳤으면 나중 것만
  I.ctx.ko = VERSIONS[versions[0]].lang === 'ko';
  I.ctx.glossAt = I.ctx.ko ? glossFirst(I.ctx.texts[0]) : null;
  $('inkPage').innerHTML = pageHtml(I.ctx, b) + `<svg class="ink-svg${I.finger ? ' finger' : ''}" id="inkSvg" xmlns="${SVG}"></svg>`;
  try { await document.fonts?.ready; } catch {}
  if (I.ctx !== ctx) return;
  measure(); fit(); bind(); bindZoom(); paintMemos();
  if (target || !same) goVerse(target);
  if (same) { render(); return; }
  await load(key);
}

async function load(key) {
  const local = (() => { try { return JSON.parse(ls('dailybible.ink.' + key)); } catch { return null; } })();
  I.doc = cleanDoc(local?.j ? JSON.parse(local.j) : null);
  render();
  if (!remote) return;
  setStatus(t('inkLoading'));
  try {
    const r = await remote.get(key);
    if (I.ctx?.key !== key) return;
    if (r && r.u > (local?.u || 0) && !I.dirty) { I.doc = cleanDoc(JSON.parse(r.j)); ls('dailybible.ink.' + key, JSON.stringify({ j: r.j, u: r.u })); render(); }
    else if (local && (!r || local.u > r.u)) { I.dirty = true; flush(); return; } // 로그인 전에 쓴 것을 계정에
    setStatus('');
  } catch { if (I.ctx?.key === key) setStatus(t('inkLoadFail'), true); }
}

function measure() {
  const page = $('inkPage'), svg = $('inkSvg');
  I.tops = page ? [...page.querySelectorAll('[data-v]')].map(n => ({ v: +n.dataset.v, top: n.offsetTop })) : [];
  if (svg && page) { svg.setAttribute('height', page.offsetHeight); svg.setAttribute('viewBox', `0 0 ${INK_W} ${page.offsetHeight}`); }
}
// 구절 메모: 절 왼쪽에 📝 (누르면 보기·고치기). 메모 도구로 절을 누르면 새 메모
function paintMemos() {
  const page = $('inkPage'), c = I.ctx;
  if (!page || !c) return;
  page.querySelector('.ink-memos')?.remove();
  const layer = el('div', { class: 'ink-memos' });
  for (const { v, top } of I.tops) {
    if (!v) continue;
    const list = memosAt(notes, c.book, c.chapter, v);
    if (!list.length) continue;
    const open = () => openMemo(list[0].refs, list[0]);
    layer.append(el('button', { type: 'button', class: 'ink-memo', style: `top:${top}px`, title: list[0].body.slice(0, 80), 'aria-label': t('inkMemo'), onclick: open }, icon('note', 14)),
      el('button', { type: 'button', class: 'ink-memo-card', style: `top:${top}px`, onclick: open }, list[0].body));
  }
  page.append(layer);
}
onNotes(() => { if (I.on) paintMemos(); });
document.addEventListener('memoshow', () => { if (I.on) renderBar(); });
function memoAt(y) {
  const a = anchor(y), c = I.ctx;
  if (!c || !a.v) return;
  const old = memosAt(notes, c.book, c.chapter, a.v)[0];
  openMemo(old ? old.refs : [{ book: c.book, chapter: c.chapter, verse: a.v }], old);
}
const topOf = v => I.tops.find(x => x.v === v)?.top || 0;
function anchor(y) { let a = I.tops[0] || { v: 0, top: 0 }; for (const x of I.tops) { if (x.top <= y + 6) a = x; else break; } return a; }
function fit() {
  const wrap = $('inkWrap'), page = $('inkPage');
  if (!wrap || !page) return;
  const base = Math.min(2.4, wrap.clientWidth / INK_W) || 1; // 화면 폭을 꽉 채우게 (100%)
  I.scale = base * I.zoom;
  page.style.transform = `scale(${I.scale})`;
  wrap.style.height = Math.ceil(page.offsetHeight * I.scale) + 'px';
  wrap.classList.toggle('zoomed', I.zoom > 1);
  // 줄였을 때는 가운데로
  page.style.marginLeft = I.zoom < 1 ? Math.max(0, (wrap.clientWidth - INK_W * I.scale) / 2) + 'px' : '';
  page.style.marginRight = (INK_W * I.scale - INK_W) + 'px'; // 차지하는 폭 = 보이는 폭 (넓힌 만큼만 옆으로 밀어 봄)
  const z = $('inkZoomPct'); if (z) z.textContent = Math.round(I.zoom * 100) + '%';
}

// ── 확대·축소: 아래 오른쪽 단추, 두 손가락 벌리기·오므리기, Ctrl(⌘)+휠. 보던 곳을 그대로 두고 크기만 바꿉니다
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
function setZoom(z, cx = innerWidth / 2, cy = innerHeight / 2) {
  z = Math.min(3, Math.max(0.5, Math.round(z * 100) / 100));
  const wrap = $('inkWrap'), page = $('inkPage');
  if (!wrap || !page || z === I.zoom) return;
  const r = page.getBoundingClientRect(), old = I.scale;
  const px = (cx - r.left) / old, py = (cy - r.top) / old; // 손가락(화면 가운데) 아래의 페이지 자리
  I.zoom = z; ls('dailybible.inkZoom', String(z));
  fit();
  const r2 = page.getBoundingClientRect();
  scrollBy(0, r2.top + py * I.scale - cy);
  wrap.scrollLeft += r2.left + px * I.scale - cx;
}
const stepZoom = dir => setZoom(dir > 0 ? ZOOMS.find(z => z > I.zoom + 0.01) ?? 3 : [...ZOOMS].reverse().find(z => z < I.zoom - 0.01) ?? 0.5);
function zoomBar() {
  return el('div', { class: 'ink-zoom', role: 'group', 'aria-label': t('inkZoom') },
    el('button', { type: 'button', title: t('inkZoomOut'), 'aria-label': t('inkZoomOut'), onclick: () => stepZoom(-1) }, icon('zoomOut', 19)),
    el('button', { type: 'button', class: 'pct', id: 'inkZoomPct', title: t('inkZoomFit'), 'aria-label': t('inkZoomFit'), onclick: () => setZoom(1) }, Math.round(I.zoom * 100) + '%'),
    el('button', { type: 'button', title: t('inkZoomIn'), 'aria-label': t('inkZoomIn'), onclick: () => stepZoom(1) }, icon('zoomIn', 19)));
}
function bindZoom() {
  const wrap = $('inkWrap');
  if (!wrap || wrap.dataset.zoom) return;
  wrap.dataset.zoom = '1';
  wrap.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(I.zoom * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
  let pinch = null;
  const dist = ts => Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  const mid = ts => [(ts[0].clientX + ts[1].clientX) / 2, (ts[0].clientY + ts[1].clientY) / 2];
  wrap.addEventListener('touchstart', e => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    if (I.cur) { I.cur.el.remove(); I.cur = null; } // 두 번째 손가락이 닿으면 쓰던 선은 버림
    pinch = { d: dist(e.touches), z: I.zoom };
  }, { passive: false });
  wrap.addEventListener('touchmove', e => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const [x, y] = mid(e.touches);
    setZoom(pinch.z * dist(e.touches) / pinch.d, x, y);
  }, { passive: false });
  wrap.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });
}
addEventListener('resize', () => { if (I.on) { fit(); } });

// ── 그리기
const absPts = it => { const top = topOf(it.a); return it.p.map((n, i) => (i % 2 ? n + top : n)); };
function svgOf(it) {
  const faded = I.onlyDate && it.d !== I.onlyDate ? ' opacity=".22"' : '';
  if (it.k === 's') {
    const hl = it.tool === 'hl';
    return `<path data-id="${esc(it.id)}" d="${pathD(absPts(it))}" fill="none" stroke="${esc(it.c)}" stroke-width="${+it.w}" stroke-linecap="${hl ? 'butt' : 'round'}" stroke-linejoin="round"${hl ? ' stroke-opacity=".38" style="mix-blend-mode:multiply"' : ''}${faded}/>`;
  }
  const y = topOf(it.a) + it.y;
  if (it.k === 't') return `<text data-id="${esc(it.id)}" x="${it.x}" y="${y + it.s}" font-size="${it.s}" fill="${esc(it.c)}" class="ink-hand"${faded}>${String(it.text).split('\n').map((l, i) => `<tspan x="${it.x}" dy="${i ? it.s * 1.25 : 0}">${esc(l) || ' '}</tspan>`).join('')}</text>`;
  if (it.k === 'i') return `<text data-id="${esc(it.id)}" x="${it.x}" y="${y + it.s * 0.9}" font-size="${it.s}"${faded}>${esc(it.icon)}</text>`;
  return '';
}
function render() { const svg = $('inkSvg'); if (svg && I.doc) svg.innerHTML = I.doc.items.map(svgOf).join(''); }
function pt(e) { const r = $('inkPage').getBoundingClientRect(); return { x: (e.clientX - r.left) / I.scale, y: (e.clientY - r.top) / I.scale }; }
const uid = () => Math.random().toString(36).slice(2, 9);

function bind() {
  const svg = $('inkSvg');
  if (!svg) return;
  // 애플펜슬로 쓸 때 화면이 같이 밀리지 않게 (손가락은 그대로 스크롤)
  const stop = e => { const tt = e.touches?.[0]; if (tt && (tt.touchType === 'stylus' || I.finger)) e.preventDefault(); };
  svg.addEventListener('touchstart', stop, { passive: false });
  svg.addEventListener('touchmove', stop, { passive: false });
  svg.addEventListener('pointerdown', down);
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
}

function down(e) {
  // 글자·메모는 「누르기」로: 손가락·펜슬 모두, 떼는 순간 엽니다 (iOS 는 그때라야 키보드가 뜹니다)
  if (I.tool === 'text' || I.tool === 'memo') { if (!I.tbox && I.doc) I.tap = { id: e.pointerId, x: e.clientX, y: e.clientY, p: pt(e) }; return; }
  if (!I.doc || (e.pointerType === 'touch' && !I.finger) || I.tbox) return;
  e.preventDefault();
  const p = pt(e);
  if (I.tool === 'text') { textAt(p); return; }
  if (I.tool === 'icon') {
    const s = SIZES.icon[I.sizeI.icon], a = anchor(p.y - s / 2);
    add([{ id: uid(), k: 'i', a: a.v, x: Math.round(p.x - s / 2), y: Math.round(p.y - s / 2 - a.top), icon: I.icon, s, d: today() }]);
    return;
  }
  try { $('inkSvg').setPointerCapture(e.pointerId); } catch {}
  if (I.tool === 'erase') { I.erased = []; I.erasedMarks = []; eraseAt(p); eraseMark(e); return; }
  const hl = I.tool === 'hl', ul = I.tool === 'ul';
  if (ul) p.y = lineBottom(e) ?? p.y; // 밑줄은 그 줄 글자 바로 아래에 곧게
  const path = document.createElementNS(SVG, 'path');
  I.cur = { pts: [p.x, p.y], hl, ul, c: colorNow(), w: SIZES[hl ? 'hl' : 'pen'][I.sizeI[hl ? 'hl' : ul ? 'ul' : 'pen']], raw0: { x: e.clientX, y: e.clientY }, raw1: { x: e.clientX, y: e.clientY }, el: path };
  for (const [k, v] of Object.entries({ fill: 'none', stroke: I.cur.c, 'stroke-width': I.cur.w, 'stroke-linecap': hl ? 'butt' : 'round', 'stroke-linejoin': 'round' })) path.setAttribute(k, v);
  if (hl) { path.setAttribute('stroke-opacity', '.38'); path.style.mixBlendMode = 'multiply'; }
  $('inkSvg').appendChild(path);
}
function move(e) {
  if (I.erased) { e.preventDefault(); eraseAt(pt(e)); eraseMark(e); return; }
  const c = I.cur;
  if (!c) return;
  e.preventDefault();
  c.raw1 = { x: e.clientX, y: e.clientY };
  for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const p = pt(ev);
    if (c.ul) { c.pts = [c.pts[0], c.pts[1], p.x, c.pts[1]]; continue; }
    if (c.hl && c.pts.length >= 2) p.y = c.pts[1] + (p.y - c.pts[1]) * 0.15; // 형광펜은 줄을 따라 곧게
    if (Math.hypot(p.x - c.pts[c.pts.length - 2], p.y - c.pts[c.pts.length - 1]) < 1.2) continue;
    c.pts.push(p.x, p.y);
  }
  c.el.setAttribute('d', pathD(c.pts.length === 2 ? [...c.pts, c.pts[0] + 0.1, c.pts[1]] : c.pts));
}
function lineBottom(e) {
  const q = caretAt(e.clientX, e.clientY - 14) || caretAt(e.clientX, e.clientY);
  if (!q?.n || !$('inkPage').contains(q.n) || !(q.n.nodeType === 1 ? q.n : q.n.parentElement)?.closest('.ink-text')) return null;
  const r = document.createRange(); r.setStart(q.n, q.o); r.setEnd(q.n, q.o);
  const box = r.getBoundingClientRect(); if (!box.height) return null;
  return (box.bottom - $("inkPage").getBoundingClientRect().top) / I.scale + 5;
}
function up(e) {
  if (I.tap) {
    const tp = I.tap; I.tap = null;
    if (e?.type === 'pointerup' && e.pointerId === tp.id && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 12) {
      // 떼고 나서 따라오는 click 이 방금 연 창(바깥 누르면 닫힘)을 닫지 않게 한 번 삼킵니다
      const swallow = ev => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener('click', swallow, true), 600);
      if (I.tool === 'text') textAt(tp.p); else memoAt(tp.p.y);
    }
    return;
  }
  if (I.erased) {
    const op = {};
    if (I.erased.length) op.del = I.erased;
    if (I.erasedMarks.length) op.marks = I.erasedMarks;
    if (op.del || op.marks) { I.undo.push(op); I.redo = []; if (op.del) changed(); else refreshButtons(); }
    I.erased = I.erasedMarks = null;
    return;
  }
  const c = I.cur;
  if (!c) return;
  I.cur = null;
  c.el.remove();
  if (c.hl && I.snap && markText(c)) return;
  const pts = c.pts.length === 2 ? [...c.pts, c.pts[0] + 0.1, c.pts[1]] : c.pts;
  let minY = Infinity;
  for (let i = 1; i < pts.length; i += 2) minY = Math.min(minY, pts[i]);
  const a = anchor(minY), r = n => Math.round(n * 10) / 10;
  add([{ id: uid(), k: 's', tool: c.hl ? 'hl' : 'pen', c: c.c, w: c.w, a: a.v, p: pts.map((n, i) => r(i % 2 ? n - a.top : n)), d: today() }]);
}

function add(items) {
  I.doc.items.push(...items);
  I.undo.push({ add: items }); I.redo = [];
  $('inkSvg')?.insertAdjacentHTML('beforeend', items.map(svgOf).join(''));
  changed();
}

function eraseAt(p) {
  const R = 10, items = I.doc.items;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    let hit = false;
    if (it.k === 's') {
      const pts = absPts(it), rr = R + it.w / 2;
      if (pts.length <= 2) hit = Math.hypot(pts[0] - p.x, pts[1] - p.y) < rr;
      for (let j = 0; j + 3 < pts.length && !hit; j += 2) hit = segDist(p.x, p.y, pts[j], pts[j + 1], pts[j + 2], pts[j + 3]) < rr;
    } else {
      const y = topOf(it.a) + it.y, lines = it.k === 't' ? String(it.text).split('\n') : [it.icon];
      const w = it.k === 't' ? Math.max(...lines.map(l => l.length)) * it.s * 0.95 : it.s * 1.2;
      hit = p.x >= it.x - 4 && p.x <= it.x + w + 4 && p.y >= y - 4 && p.y <= y + lines.length * it.s * 1.25 + 4;
    }
    if (!hit) continue;
    I.erased.push({ it, idx: i });
    items.splice(i, 1);
    document.querySelector(`#inkSvg [data-id="${CSS.escape(it.id)}"]`)?.remove();
  }
}

// ── 글자에 맞춰 칠하기: 읽기 화면 형광펜(state.hl 의 글자 칠하기)으로 저장
function caretAt(x, y) {
  const svg = $('inkSvg'), old = svg.style.pointerEvents;
  svg.style.pointerEvents = 'none';
  try {
    if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); return r && { n: r.startContainer, o: r.startOffset }; }
    if (document.caretPositionFromPoint) { const q = document.caretPositionFromPoint(x, y); return q && { n: q.offsetNode, o: q.offset }; }
    return null;
  } finally { svg.style.pointerEvents = old; }
}
const offIn = (box, n, o) => { const r = document.createRange(); r.setStart(box, 0); r.setEnd(n, o); return r.toString().length; };
const hlKey = v => vkey(I.ctx.book, I.ctx.chapter, v);
const clone = x => (x ? structuredClone(x) : null);
function putMarks(list, side) {
  for (const x of list) { if (x[side]) state.hl[x.k] = clone(x[side]); else delete state.hl[x.k]; paintVerse(x.v); }
  save();
  afterMark();
}
function markText(c) {
  const page = $('inkPage');
  // 절 번호 위에서 시작하면 그 절 첫 글자부터
  const fix = q => { const sup = q?.n?.parentElement?.closest('.iv sup'); return sup ? { n: sup.parentElement.querySelector('.ivk'), o: 0 } : q; };
  const a = fix(caretAt(c.raw0.x, c.raw0.y)), b = fix(caretAt(c.raw1.x, c.raw1.y));
  const inText = q => q?.n && page.contains(q.n) && (q.n.nodeType === 1 ? q.n : q.n.parentElement)?.closest('.ivk');
  if (!inText(a) || !inText(b)) return false;
  const r = document.createRange();
  r.setStart(a.n, a.o); r.setEnd(a.n, a.o);
  if (r.comparePoint(b.n, b.o) < 0) { r.setStart(b.n, b.o); r.setEnd(a.n, a.o); } else r.setEnd(b.n, b.o);
  if (r.collapsed) return false;
  const color = HL_INK[I.colorI.hl][1], list = [];
  for (const box of page.querySelectorAll('.iv .ivk')) {
    if (!r.intersectsNode(box)) continue;
    const v = +box.parentElement.dataset.v, text = mainText(v);
    const s = box.contains(r.startContainer) ? offIn(box, r.startContainer, r.startOffset) : 0;
    const e = box.contains(r.endContainer) ? offIn(box, r.endContainer, r.endOffset) : text.length;
    if (e <= s) continue;
    const k = hlKey(v), before = clone(state.hl[k]);
    setPart(state.hl, I.ctx, v, s, e, color, I.ctx.versions[0], text.slice(s, e), text);
    list.push({ k, v, before, after: clone(state.hl[k]) });
  }
  if (!list.length) return false;
  for (const x of list) paintVerse(x.v);
  save(); afterMark();
  I.undo.push({ marks: list }); I.redo = [];
  refreshButtons();
  return true;
}
/** 지우개가 칠한 글자 위를 지나가면 그 조각을 지웁니다 */
function eraseMark(e) {
  const q = caretAt(e.clientX, e.clientY);
  let sp = q?.n?.parentElement;
  if (sp?.classList.contains('hw')) sp = sp.parentElement;
  if (!sp || !/^hl-/.test(sp.className) || !sp.parentElement?.classList.contains('ivk')) return;
  const box = sp.parentElement, v = +box.parentElement.dataset.v, k = hlKey(v), m = state.hl[k];
  if (!m) return;
  const before = clone(m), at = offIn(box, q.n, q.o);
  if (m.c) { delete m.c; if (!m.i && !m.p?.length) delete state.hl[k]; }
  else {
    const part = (m.p || []).find(p => p[3] === I.ctx.versions[0] && at >= p[0] && at <= p[1]);
    if (!part) return;
    setPart(state.hl, I.ctx, v, part[0], part[1], null, part[3], '');
  }
  const rec = I.erasedMarks.find(x => x.k === k);
  if (rec) rec.after = clone(state.hl[k]); else I.erasedMarks.push({ k, v, before, after: clone(state.hl[k]) });
  paintVerse(v);
  save(); afterMark();
}

// ── 글자 쓰기: 누른 자리에 입력 칸, 이미 쓴 글자를 누르면 고치기
function closeTbox() { I.tbox?.remove(); I.tbox = null; }
function textAt(p) {
  const items = I.doc.items;
  const hit = items.slice().reverse().find(it => {
    if (it.k !== 't') return false;
    const y = topOf(it.a) + it.y, lines = String(it.text).split('\n');
    return p.x >= it.x - 4 && p.x <= it.x + Math.max(...lines.map(l => l.length)) * it.s * 0.95 && p.y >= y - 4 && p.y <= y + lines.length * it.s * 1.25 + 4;
  });
  const wrap = $('inkWrap'), x0 = hit ? hit.x : p.x, y0 = hit ? topOf(hit.a) + hit.y : p.y - 10;
  const ta = el('textarea', { placeholder: t('inkTextHere') });
  ta.value = hit ? hit.text : '';
  const done = act => {
    const val = ta.value.replace(/\s+$/, '');
    closeTbox();
    if (act === 'no') return;
    if (hit) {
      const before = { ...hit };
      if (act === 'del' || !val) { const idx = items.indexOf(hit); items.splice(idx, 1); I.undo.push({ del: [{ it: hit, idx }] }); }
      else { hit.text = val; hit.d = today(); I.undo.push({ edit: { it: hit, before, after: { ...hit } } }); }
      I.redo = []; render(); changed();
      return;
    }
    if (!val) return;
    const s = SIZES.text[I.sizeI.text], a = anchor(y0);
    add([{ id: uid(), k: 't', a: a.v, x: Math.round(x0), y: Math.round(y0 - a.top), text: val, c: colorNow(), s, d: today() }]);
  };
  I.tbox = el('div', { class: 'ink-tbox', style: `left:${Math.min(Math.max(4, x0 * I.scale), wrap.clientWidth - 268)}px;top:${Math.max(4, y0 * I.scale)}px` }, ta,
    el('div', { class: 'row' }, hit ? el('button', { type: 'button', onclick: () => done('del') }, t('noteDelete')) : null,
      el('button', { type: 'button', onclick: () => done('no') }, t('inkCancel')), el('button', { type: 'button', class: 'primary', onclick: () => done('ok') }, t('inkPut'))));
  wrap.appendChild(I.tbox);
  ta.focus({ preventScroll: true }); // 누른 그 순간에 (아이폰·아이패드 키보드)
  setTimeout(() => { if (document.activeElement !== ta) ta.focus({ preventScroll: true }); }, 30);
}

function doUndo(from, to) {
  const op = from.pop();
  if (!op) return;
  if (op.marks) putMarks(op.marks, 'before');
  to.push(undoOp(I.doc.items, op));
  if (op.add || op.del || op.edit) { render(); changed(); } else refreshButtons();
}

// ── 저장
function changed() {
  I.dirty = true;
  setStatus(t('inkWaiting'));
  clearTimeout(I.timer);
  I.timer = setTimeout(flush, 1500);
  refreshButtons();
}
export function flush() {
  clearTimeout(I.timer);
  if (!I.dirty || !I.ctx || !I.doc) return;
  const ctx = I.ctx, j = JSON.stringify({ v: 1, w: INK_W, items: I.doc.items }), u = Date.now();
  if (j.length > INK_MAX) { setStatus(t('inkTooBig'), true); return; }
  I.dirty = false;
  ls('dailybible.ink.' + ctx.key, JSON.stringify({ j, u }));
  const { counts, dates } = summarize(I.doc.items);
  state.inkPages[ctx.key] = { counts, dates, u };
  save();
  markPending(ctx, true);
  if (!remote || !navigator.onLine) { setStatus(t(remote ? 'inkSavedOffline' : 'inkSavedHere')); return; }
  if (I.saving) { I.again = true; return; }
  I.saving = true;
  setStatus(t('inkSaving'));
  remote.put(ctx.key, { nb: ctx.nb, book: ctx.book, chapter: ctx.chapter, j, counts, dates, u })
    .then(() => { if (pending()[ctx.key] && JSON.parse(ls('dailybible.ink.' + ctx.key) || '{}').u === u) markPending(ctx, false); if (I.ctx === ctx) setStatus(t('inkSaved')); }, () => { I.dirty = true; if (I.ctx === ctx) setStatus(t('inkSaveFail'), true); })
    .then(() => { I.saving = false; if (I.again) { I.again = false; if (I.dirty) flush(); } });
}
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
addEventListener('keydown', e => {
  if (!I.on || !(e.ctrlKey || e.metaKey) || !I.doc || I.tbox || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(I.undo, I.redo); }
  else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); doUndo(I.redo, I.undo); }
});

// ── 읽기 화면에서 필기 보기: 이 장에 쓴 필기의 미리보기(누르면 필기로), 절마다 글자 메모·아이콘
const readDoc = async key => {
  try { const l = JSON.parse(ls('dailybible.ink.' + key)); if (l?.j) return cleanDoc(JSON.parse(l.j)); } catch {}
  if (!remote) return null;
  try { const r = await remote.get(key); return r?.j ? cleanDoc(JSON.parse(r.j)) : null; } catch { return null; }
};
let peekReq = 0;
/** 읽기 화면용. box 에 미리보기를 그리고, 절마다 붙일 메모 [{v, icons, texts}] 를 돌려줍니다 */
/**
 * 읽기 화면에서 이 장 필기 보기: 필기 종이를 화면 밖에 한 번 그려, 필기가 있는 절마다 그 부분만 잘라 돌려줍니다.
 * → [{ v, snip(width) → 그 절 둘레의 종이(본문+필기)를 잘라 width 에 맞춘 요소 }]
 */
export async function inkPeek(book, chapter, box, host = document.body) {
  const mine = ++peekReq, b = current();
  box.hidden = true; box.replaceChildren();
  if (!b) return [];
  const key = pageKey(b.id, book, chapter), sum = state.inkPages[key]?.counts;
  if (!sum || !(sum.pen + sum.hl + sum.text + sum.icon)) return [];
  const doc = await readDoc(key);
  if (mine !== peekReq || !doc?.items.length) return [];
  const versions = langOf(b.lang)[1];
  const c = { book, chapter, versions, texts: [] };
  try { c.texts = await Promise.all(versions.map(v => loadBook(v, book).then(x => x[chapter - 1] || []))); } catch { return []; }
  if (mine !== peekReq) return [];
  c.ko = VERSIONS[versions[0]].lang === 'ko'; c.glossAt = c.ko ? glossFirst(c.texts[0]) : null;
  const page = el('div', { class: 'ink-page' }), stage = el('div', { class: 'ink-stage' }, page);
  page.innerHTML = pageHtml(c, b);
  host.append(stage); // 잘라 보일 곳과 같은 글꼴·줄 간격에서 재야 자리가 맞습니다
  try {
    try { await document.fonts?.ready; } catch {}
    if (mine !== peekReq) return [];
    const tops = [...page.querySelectorAll('[data-v]')].map(n => ({ v: +n.dataset.v, top: n.offsetTop }));
    const keep = [I.tops, I.onlyDate];
    I.tops = tops; I.onlyDate = '';
    const H = page.offsetHeight;
    page.insertAdjacentHTML('beforeend', `<svg class="ink-svg" xmlns="${SVG}" viewBox="0 0 ${INK_W} ${H}" height="${H}">${doc.items.map(svgOf).join('')}</svg>`);
    // 절마다 필기가 차지한 높이 (절 위쪽부터 필기 끝 또는 다음 절까지)
    const span = new Map();
    for (const it of doc.items) {
      const v = Math.max(1, it.a || 0);
      let y0, y1;
      if (it.k === 's') { const ys = absPts(it).filter((_, i) => i % 2); y0 = Math.min(...ys) - it.w; y1 = Math.max(...ys) + it.w; }
      else { const t0 = topOf(it.a) + it.y; y0 = t0; y1 = t0 + it.s * (it.k === 't' ? 1.3 * String(it.text).split('\n').length : 1.1); }
      const x = span.get(v) || { y0: Infinity, y1: -Infinity };
      span.set(v, { y0: Math.min(x.y0, y0), y1: Math.max(x.y1, y1) });
    }
    [I.tops, I.onlyDate] = keep;
    const vs = tops.filter(x => x.v > 0);
    return [...span.entries()].sort((a, b2) => a[0] - b2[0]).map(([v, s]) => {
      const i = vs.findIndex(x => x.v === v), top = vs[i]?.top ?? 0, next = vs[i + 1]?.top ?? H;
      const y0 = Math.max(0, Math.min(top, s.y0) - 6), y1 = Math.min(H, Math.max(next, s.y1) + 6);
      return { v, snip: width => {
        const sc = Math.min(1, width / INK_W), clone = page.cloneNode(true);
        clone.style.transform = `scale(${sc}) translateY(${-y0}px)`;
        return el('div', { class: 'ink-snip', style: `height:${Math.ceil((y1 - y0) * sc)}px;width:${Math.ceil(INK_W * sc)}px` }, clone);
      } };
    });
  } finally { stage.remove(); }
}

// ── 내 성경책
export function openShelf() {
  flush();
  const list = books();
  const row = b => {
    const pages = pagesOf(state.inkPages, b.id);
    return el('article', { class: `ink-shelf-row${b.id === I.nb ? ' on' : ''}` },
      el('div', { class: 'ink-shelf-top' },
        el('span', { class: 'ink-cover', style: `background:${b.color}` }, '✝'),
        el('div', { class: 'ink-shelf-name' }, el('b', {}, b.name), el('div', { class: 'small' }, `${langOf(b.lang)[2][state.lang]} · ${fill(t('inkPages'), { n: pages.length })}`)),
        el('button', { type: 'button', title: t('inkEditBook'), onclick: () => editBook(b.id) }, icon('pen', 18)),
        el('button', { type: 'button', class: b.id === I.nb ? '' : 'primary', onclick: () => useBook(b.id) }, b.id === I.nb ? t('inkOpened') : t('inkOpen'))),
      pages.length ? el('div', { class: 'ink-pages' }, pages.slice(0, 30).map(p => el('div', { class: 'ink-page-row' },
        el('button', { type: 'button', class: 'chip', onclick: () => openPage(b.id, p.book, p.chapter, '') }, refLabel(p)),
        p.dates.slice(-3).reverse().map(d => el('button', { type: 'button', class: 'chip small', title: t('inkOnlyDateHelp'), onclick: () => openPage(b.id, p.book, p.chapter, d) }, d.slice(5)))))) : null);
  };
  $('inkShelfList').replaceChildren(...(list.length ? list.map(row) : [el('p', { class: 'small' }, t('inkNoBooks'))]));
  if (!$('inkShelf').open) $('inkShelf').showModal();
}
function useBook(id) { flush(); I.nb = id; ls('dailybible.inkNb', id); I.onlyDate = ''; $('inkShelf').close(); setInk(true); }
export function openPage(nb, book, chapter, date) {
  flush();
  I.nb = nb; ls('dailybible.inkNb', nb);
  I.onlyDate = date;
  $('inkShelf').close();
  I.on = true; ls('dailybible.inkOn', '1');
  go({ book, chapter });
}

let editing = '';
function editBook(id) {
  editing = id;
  const b = state.inkBooks.find(x => x.id === id);
  const n = state.inkBooks.length + 1, y = today().slice(0, 4);
  $('inkBookTitle').textContent = b ? t('inkEditBook') : t('inkNewBook');
  $('inkBookName').value = b ? b.name : fill(t('inkDefaultName'), { y }) + (n > 1 ? ' ' + n : '');
  const color = b ? b.color : COVERS[(n - 1) % COVERS.length];
  $('inkBookColors').replaceChildren(...COVERS.map(c => el('button', { type: 'button', class: 'swatch', style: `background:${c}`, 'aria-pressed': String(c === color), 'data-c': c,
    onclick: e => { for (const x of $('inkBookColors').children) x.setAttribute('aria-pressed', String(x === e.currentTarget)); } })));
  $('inkBookLang').replaceChildren(...INK_LANGS.map(([lid, , names]) => new Option(names[state.lang], lid)));
  $('inkBookLang').value = b ? b.lang : ({ ko: 'krv', en: 'web', es: 'rvr' }[state.lang]);
  $('inkBookLang').disabled = Boolean(b);
  $('inkBookLangHelp').textContent = b ? t('inkLangFixed') : t('inkLangHelp');
  $('inkBookArchive').hidden = !b;
  $('inkBook').showModal();
}
function saveBook(e) {
  e.preventDefault();
  const name = $('inkBookName').value.trim().slice(0, 60);
  if (!name) return;
  const color = $('inkBookColors').querySelector('[aria-pressed=true]')?.dataset.c || COVERS[0];
  const b = state.inkBooks.find(x => x.id === editing);
  if (b) Object.assign(b, { name, color });
  else {
    const id = newId();
    state.inkBooks.push({ id, name, color, lang: $('inkBookLang').value, created: Date.now(), archived: false });
    I.nb = id; ls('dailybible.inkNb', id);
  }
  save();
  $('inkBook').close();
  if ($('inkShelf').open) openShelf();
  setInk(true);
}
function archiveBook() {
  if (!confirm(t('inkArchiveAsk'))) return;
  const b = state.inkBooks.find(x => x.id === editing);
  if (b) b.archived = true;
  if (I.nb === editing) { I.nb = ''; ls('dailybible.inkNb', ''); }
  save();
  $('inkBook').close();
  if ($('inkShelf').open) openShelf();
  setInk(I.on);
}

/** 마지막 절 (끝까지 읽었는지 볼 때) */
export const inkLastVerse = () => document.querySelector('#inkPage .iv:last-of-type');

export function initInk(goTo, onMark) {
  document.addEventListener('gloss', () => { if (I.ctx?.texts?.length) for (const n of document.querySelectorAll('#inkPage .iv[data-v]')) paintVerse(+n.dataset.v); });
  go = goTo; afterMark = onMark;
  $('inkBookForm').onsubmit = saveBook;
  $('inkBookArchive').onclick = archiveBook;
  $('inkNewBook').onclick = () => editBook('');
}
