// 아래 탭으로 바꾸는 화면: 오늘 · 읽기 · 현황 · 내 기록 (검색은 전체 화면 창)
import { $ } from './dom.js';
import { state, t } from './store.js';
import { anchorLine, spotOf } from './view-anchor.js';

const VIEWS = { today: 'viewToday', read: 'reader', progress: 'planner', mine: 'notesDlg' };
const NAMES = { today: 'tabToday', read: 'tabRead', progress: 'tabProgress', mine: 'tabMine' };
let current = 'read';
const hooks = [];
export const onView = fn => hooks.push(fn);
export const isView = v => current === v;
export const view = () => current;

export function showView(v) {
  if (!VIEWS[v]) return;
  const changed = v !== current;
  current = v;
  paintViews();
  if (changed) scrollTo(0, 0);
  hooks.forEach(fn => fn(v));
}

export function paintViews() {
  for (const [k, id] of Object.entries(VIEWS)) $(id).hidden = k !== current;
  document.body.dataset.view = current;
  $('readBar').hidden = current !== 'read';
  $('viewName').textContent = current === 'read' ? '' : t(NAMES[current]);
  const now = new Date();
  $('eyebrow').textContent = current === 'today' ? now.toLocaleDateString(state.lang, { month: 'long', day: 'numeric', weekday: 'long' })
    : current === 'progress' ? now.toLocaleDateString(state.lang, { year: 'numeric' }) : '';
  for (const b of $('tabbar').querySelectorAll('[data-view]')) b.setAttribute('aria-current', b.dataset.view === current ? 'page' : 'false');
}

/** 본문 사이에 늦게 도착한 것(낱말 뜻·노트 표시·필기)을 끼워 넣을 때, 읽던 절이 화면에서 밀려나지 않게 합니다 */
export function holdPlace(change) {
  const box = $('text');
  if (current !== 'read' || box.hidden) return change();
  const rows = [...box.querySelectorAll('.verse[data-v]')].map(n => {
    const r = n.getBoundingClientRect(); return { v: +n.dataset.v, top: r.top, bottom: r.bottom, n };
  });
  const flash = Number(box.querySelector('.verse.flash')?.dataset.v || 0);
  const spot = spotOf(rows, anchorLine(document.querySelector('header')?.offsetHeight || 0, innerHeight), scrollY < 8, flash, innerHeight);
  const out = change();
  if (spot) scrollBy(0, rows.find(r => r.v === spot.v).n.getBoundingClientRect().top - spot.top);
  return out;
}
