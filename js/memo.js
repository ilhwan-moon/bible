// 구절 메모: 절을 골라 짧게 적어 두면, 읽기 화면은 그 절 아래에, 필기 화면은 절 옆 📝 로 보입니다.
// 노트(notes-store)에 노트북 'memo' 로 저장하므로 계정 동기화·내 기록(노트)도 그대로 따라갑니다.
import { $ } from './dom.js';
import { icon } from './icons.js';
import { deleteNote, putNote } from './notes-store.js';
import { state, t } from './store.js';
import { loadBook } from './data.js';
import { rangeLabel } from './study-ui.js';

let cur = null; // { refs, note }

// 메모 미리 보기 켜고 끄기 (이 기기에 기억). 끄면 읽기 화면은 작은 📝 표시만, 필기 화면은 여백 미리보기를 숨깁니다
const KEY = 'dailybible.memoShow';
export const memoShown = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export function toggleMemos() {
  try { localStorage.setItem(KEY, memoShown() ? '0' : '1'); } catch {}
  applyMemos();
  document.dispatchEvent(new Event('memoshow'));
}
export function applyMemos() {
  document.body.classList.toggle('memo-hide', !memoShown());
  const b = $('memoBtn');
  if (b) { b.replaceChildren(icon(memoShown() ? 'eye' : 'eyeOff', 15), t(memoShown() ? 'memoShown' : 'memoHidden')); b.setAttribute('aria-pressed', String(memoShown())); }
}

export function openMemo(refs, note = null) {
  if (!refs?.length) return;
  if (note?.html) { document.dispatchEvent(new CustomEvent('editnote', { detail: note })); return; }
  cur = { refs, note };
  $('memoRef').textContent = refs.map(r => rangeLabel(r)).join(' · ');
  $('memoText').value = note?.body || '';
  $('memoText').placeholder = t('memoHint');
  $('memoDelete').hidden = !note;
  renderStatus();
  showQuote(refs[0]);
  if (!$('memoDlg').open) $('memoDlg').showModal();
  setTimeout(() => $('memoText').focus(), 50);
}

function close() { $('memoDlg').close(); cur = null; }
const dirty = () => Boolean(cur && $('memoDlg').open && $('memoText').value.trim() !== (cur.note?.body || '').trim());
/** 취소·✕·바깥 누르기·Esc: 저장 안 한 글이 있으면 한 번 묻습니다 */
function cancel() { if (!dirty() || confirm(t(cur.note ? 'neDiscardEdit' : 'neDiscardNew'))) close(); }
function renderStatus() {
  const changed = $('memoText').value.trim() !== (cur?.note?.body || '').trim();
  $('memoState').className = 'ne-state ' + (changed ? 'dirty' : cur?.note ? 'saved' : 'new');
  $('memoState').textContent = t(changed ? 'neUnsaved' : cur?.note ? 'neSaved' : 'neNew');
  $('memoCount').textContent = t('neCount').replace('{n}', [...$('memoText').value].length.toLocaleString(state.lang));
}
function showQuote(r) {
  const box = $('memoQuote');
  box.hidden = true;
  if (!r.verse) return;
  loadBook(state.versions[0], r.book).then(bk => {
    box.textContent = (bk[r.chapter - 1] || []).slice(r.verse - 1, r.to || r.verse).join(' ');
    box.hidden = !box.textContent;
  }).catch(() => {});
}

export function initMemo() {
  applyMemos();
  $('memoBtn').onclick = toggleMemos;
  $('memoClose').onclick = $('memoCancel').onclick = cancel;
  $('memoText').oninput = renderStatus;
  $('memoDlg').addEventListener('click', e => { if (e.target === $('memoDlg')) cancel(); });
  $('memoDlg').addEventListener('keydown', e => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); cancel(); } });
  $('memoDlg').addEventListener('cancel', e => { e.preventDefault(); cancel(); });
  addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
  $('memoForm').onsubmit = e => {
    e.preventDefault();
    if (!cur) return close();
    const body = $('memoText').value.trim();
    if (!body) { if (cur.note) deleteNote(cur.note.id); return close(); }
    putNote({ ...(cur.note || {}), nb: 'memo', title: '', body, refs: cur.refs });
    close();
  };
  $('memoDelete').onclick = () => { if (cur?.note && confirm(t('memoDeleteAsk'))) { deleteNote(cur.note.id); close(); } };
}
