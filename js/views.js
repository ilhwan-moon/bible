// 아래 탭으로 바꾸는 화면: 오늘 · 읽기 · 현황 · 내 기록 (검색은 전체 화면 창)
import { $ } from './dom.js';
import { state, t } from './store.js';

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
