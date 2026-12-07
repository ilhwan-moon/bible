// 두 칸 보기: 넓은 화면(1000px 이상)에서 읽기 화면 오른쪽에 다른 번역이나 이 장의 노트를 따로 스크롤하며 봅니다.
import { $, el } from './dom.js';
import { state, t } from './store.js';
import { notes, onNotes } from './notes-store.js';
import { noteLabel, notesIn } from './study.js';
import { VERSIONS, loadBook } from './data.js';

export const WIDE = '(min-width: 1000px)';
export const paneVersion = () => (VERSIONS[state.pane] || state.pane === 'notes' ? state.pane : '');
export const paneOn = () => !!paneVersion() && matchMedia(WIDE).matches;

let seq = 0, shown = null, edit = () => {};
/** 노트 칸에서 노트를 여는 함수를 받습니다 (study-ui.js 의 editNote). */
export function initPane(editNote) {
  edit = editNote;
  onNotes(() => { if (shown && paneOn() && paneVersion() === 'notes') renderNotePane(); });
}

function renderNotePane() {
  const { book, chapter } = shown;
  const list = [...new Set(Object.values(notesIn(notes, book, chapter)).flat())].sort((a, b) => b.updated - a.updated);
  $('sidePane').replaceChildren(
    el('div', { class: 'small pane-head' }, `${t('notes')} · ${list.length}`),
    el('button', { type: 'button', class: 'pane-new', onclick: () => edit({ nb: 'qt', title: '', body: '', refs: [{ book, chapter }], status: '', f: {} }) }, '+ ' + t('noteNew')),
    ...list.map(n => el('button', { type: 'button', class: 'pane-note', onclick: () => edit(n) },
      el('b', {}, noteLabel(n, t('noteUntitled'))), el('span', {}, (n.body || '').slice(0, 300)))));
}
/** 본문을 그린 뒤 부릅니다. 꺼져 있거나 좁은 화면이면 칸을 비우고 숨깁니다. */
export async function renderPane(book, chapter) {
  const host = $('sidePane'), mine = ++seq;
  document.body.classList.toggle('two-pane', paneOn());
  if (!paneOn()) { host.hidden = true; host.replaceChildren(); return; }
  const v = paneVersion();
  shown = { book, chapter };
  if (v === 'notes') { host.hidden = false; renderNotePane(); return; }
  let verses = null;
  try { verses = (await loadBook(v, book))[chapter - 1]; } catch {}
  if (mine !== seq) return;
  host.hidden = false;
  host.replaceChildren(
    el('div', { class: 'small pane-head' }, VERSIONS[v].name),
    ...(verses || []).map((txt, i) => el('div', { class: 'pane-verse', 'data-v': i + 1 },
      el('span', { class: 'num' }, String(i + 1)), el('p', { lang: VERSIONS[v].lang }, txt))));
  if (!verses) host.append(el('p', { class: 'small' }, '—'));
}

/** 본문에서 절을 누르면 오른쪽 칸도 그 절로 옮기고 잠깐 강조합니다. */
export function syncPane(verse) {
  const row = paneOn() && $('sidePane').querySelector(`[data-v="${verse}"]`);
  if (!row) return;
  const box = $('sidePane');
  box.scrollTo({ top: row.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
  row.classList.add('flash');
  setTimeout(() => row.classList.remove('flash'), 1800);
}

