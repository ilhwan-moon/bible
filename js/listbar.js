// 목록 화면(노트·궁금한 말씀·내 성경 사전)의 좁은 화면 도구:
// 제목 줄의 돋보기·걸러내기, 아래에서 올라오는 고르기 창, 적용 중 표시 한 줄, 새로 쓰기 단추, 내리면 제목 줄 숨기기.
// 넓은 화면은 목록 위에 펼친 예전 모양을 그대로 씁니다 (design.css 의 같은 조건).
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { t } from './store.js';

export const COMPACT = matchMedia('(max-width: 759px), (max-height: 500px) and (pointer: coarse)');

let cfg = null, searching = false, last = 0, turn = 0;

/** 고르기 창의 한 묶음: opts = [[값, 이름]] */
export const pickGroup = (label, value, opts, onpick) => el('section', { class: 'ls-group' }, el('h3', {}, label),
  el('div', { class: 'ls-opts', role: 'group', 'aria-label': label }, ...opts.map(([v, text]) =>
    el('button', { type: 'button', 'data-k': `${label}|${v}`, 'aria-pressed': String(String(v) === String(value)), onclick: () => { onpick(v); scrollTo(0, 0); } }, text))));

function paintSearch() {
  const on = Boolean(cfg) && searching;
  document.body.classList.toggle('list-searching', on);
  $('hdrSearch').hidden = !on;
}
function paintSheet() {
  if (!$('listSheet').open) return;
  const focus = document.activeElement?.dataset?.k, top = $('listSheet').scrollTop;
  $('listSheetBody').replaceChildren(...cfg.sheet().filter(Boolean));
  $('listSheet').scrollTop = top;
  if (focus) [...$('listSheetBody').querySelectorAll('[data-k]')].find(b => b.dataset.k === focus)?.focus({ preventScroll: true });
  $('listDone').textContent = t('lsShow').replace('{n}', cfg.count);
  $('listReset').hidden = !cfg.applied.length;
}

/**
 * 지금 보이는 목록을 알려 줍니다 (그릴 때마다). null 이면 모두 숨깁니다.
 * { key, q, placeholder, search(q), applied: [이름], clear(), sheet(): [칸], count, add?: { label, run }, wide: 넓은 화면에도 적용 표시 }
 */
export function setListBar(next) {
  const changed = next?.key !== cfg?.key;
  cfg = next;
  if (changed) { searching = Boolean(cfg?.q); showBar(); if ($('listSheet').open) $('listSheet').close(); }
  else if (cfg?.q) searching = true;
  document.body.classList.toggle('has-listbar', Boolean(cfg));
  $('listSearchBtn').hidden = $('listFilterBtn').hidden = !cfg;
  const box = $('listApplied');
  box.hidden = !cfg?.applied.length;
  box.classList.toggle('wide-too', Boolean(cfg?.wide));
  $('listFab').hidden = !cfg?.add;
  paintSearch();
  if (!cfg) return;
  $('listFilterBtn').classList.toggle('on', Boolean(cfg.applied.length));
  box.replaceChildren(...(cfg.applied.length ? [el('button', { type: 'button', class: 'ls-chip', 'aria-label': `${cfg.applied.join(' · ')} — ${t('nlClear')}`, onclick: () => cfg.clear() },
    el('span', {}, cfg.applied.join(' · ')), icon('close', 14, 2))] : []));
  if (cfg.add) $('listFab').setAttribute('aria-label', cfg.add.label);
  const input = $('hdrQ');
  input.placeholder = cfg.placeholder;
  input.setAttribute('aria-label', cfg.placeholder);
  if (input.value !== cfg.q) input.value = cfg.q; // 같을 때는 건드리지 않아 한글 입력이 끊기지 않게
  paintSheet();
}

function showBar() { document.body.classList.remove('bar-away'); last = scrollY; turn = 0; }

// 아래로 내리면 제목 줄을 숨기고, 올리면 다시 보입니다
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight, y = Math.max(0, Math.min(scrollY, max)), d = y - last;
  last = y;
  if (document.body.dataset.view !== 'mine' || !COMPACT.matches || searching || y < 60) { showBar(); return; }
  turn = d > 0 === turn > 0 ? turn + d : d; // 같은 방향으로 움직인 거리 (손 떨림 무시)
  if (turn > 24) document.body.classList.add('bar-away');
  else if (turn < -16) document.body.classList.remove('bar-away');
}

export function initListBar(rerender) {
  $('listSearchBtn').onclick = () => { searching = true; paintSearch(); $('hdrQ').focus(); };
  $('hdrQ').oninput = e => cfg?.search(e.target.value);
  $('hdrQ').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); };
  $('hdrQClose').onclick = () => { searching = false; $('hdrQ').value = ''; cfg?.search(''); paintSearch(); $('listSearchBtn').focus({ preventScroll: true }); };
  $('listFilterBtn').onclick = () => { $('listSheet').showModal(); paintSheet(); $('listSheet').scrollTop = 0; };
  $('listSheet').addEventListener('click', e => { if (e.target === $('listSheet')) $('listSheet').close(); });
  $('listDone').onclick = () => $('listSheet').close();
  $('listReset').onclick = () => { cfg.clear(); scrollTo(0, 0); };
  $('listFab').onclick = () => cfg?.add?.run();
  addEventListener('scroll', onScroll, { passive: true });
  // 키보드로 숨은 제목 줄에 들어가면 다시 보이게
  document.querySelector('header').addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) showBar(); });
  COMPACT.addEventListener('change', () => { if ($('listSheet').open) $('listSheet').close(); showBar(); rerender(); });
}
