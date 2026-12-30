// 읽기표 화면: 연도별 읽기표(2개까지)·오늘 읽을 곳 체크·빠진 날·통계·차트
import { BOOKS } from './books.js';
import { CHURCHES } from './config.js';
import { bookGrid, heatmap, lineChart } from './charts.js';
import { $, el, options } from './dom.js';
import { MAIN_PLAN, choices, isPlanId, itemsOn, planInfo, planName, prepare, today } from './plans.js';
import { MAX_PLANS, bookMap, catchUp, day, heat, planKey, plansIn, review, setDone, stats, summary, top, topBooks, years } from './progress.js';
import { bookName, itemLabel, refLabel, save, state, t } from './store.js';
import { iconCounts } from './study.js';
import { noteCount } from './study-ui.js';
import { isView, showView } from './views.js';
import { churchTable, progressSummary } from './progress-sum.js';

let go = () => {};
let churchCounter = null; // 로그인했을 때 app.js 가 넣어 줍니다
export const setChurchCounter = fn => { churchCounter = fn; };
let year = null, addOpen = false; // 읽기표 추가 칸을 사용자가 열어 두었는지

const fmt = d => new Date(d + 'T12:00').toLocaleDateString(state.lang, { month: 'short', day: 'numeric', weekday: 'short' });
const short = i => state.lang === 'ko' ? BOOKS[i][4] : bookName(i).length > 5 ? bookName(i).slice(0, 4) : bookName(i);
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);

function toggle(plan, d, i, on) {
  setDone(state, plan, d, i, on, today());
  save();
  render();
}

/** 읽을 곳 한 줄씩: 체크 버튼 + 그 장 열기 */
function items(plan, d) {
  const list = day(state, plan, d);
  return el('ul', { class: 'items' }, list.map(it => el('li', {},
    el('button', { type: 'button', class: 'check', 'aria-pressed': String(it.done), 'aria-label': `${itemLabel(it)} ${t('readMark')}`, onclick: () => toggle(plan, d, it.i, !it.done) }, it.done ? '✓' : ''),
    el('button', { type: 'button', class: 'chip', onclick: () => { go({ book: it.book, chapter: it.chapter, verse: it.from || null }); } }, itemLabel(it)))));
}

function card(plan, now) {
  const s = summary(state, plan, now);
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const todays = day(state, plan, now);
  const extra = catchUp(s.behind);
  return el('article', { class: 'plan-card' },
    el('h3', {}, planName(plan.id, state.lang)),
    el('p', { class: 'small' }, `${fmt(s.start)} – ${fmt(s.end)}`),
    el('div', { class: 'meter', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct }, el('i', { style: `width:${pct}%` })),
    el('p', { class: 'small' }, fill(t('planProgress'), { done: s.done, total: s.total, pct })),
    now >= s.start && now <= s.end ? [
      el('h4', {}, t('today')),
      todays.length ? [items(plan, now), todays.some(it => !it.done) && el('button', { type: 'button', class: 'primary', onclick: () => { todays.forEach(it => setDone(state, plan, now, it.i, true, now)); save(); render(); } }, t('todayDone'))]
        : el('p', { class: 'small' }, t('noToday')),
    ] : now < s.start ? el('p', { class: 'small' }, fill(t('planFrom'), { d: fmt(s.start) })) : null,
    s.missed.length ? el('details', { class: 'missed' },
      el('summary', {}, `${t('missed')} ${fill(t('days'), { n: s.missed.length })}`),
      el('p', { class: 'small' }, fill(t('catchUp'), { n: s.behind, k: extra })),
      s.missed.slice(-30).reverse().map(d => el('div', { class: 'missed-day' }, el('b', {}, fmt(d)), items(plan, d))))
      : now > s.start ? el('p', { class: 'small' }, t('missedNone')) : null,
    el('button', { type: 'button', class: 'plan-remove', onclick: () => {
      if (!confirm(fill(t('planRemoveAsk2'), { name: planName(plan.id, state.lang) }))) return;
      state.plans = state.plans.filter(p => planKey(p) !== planKey(plan));
      state.planGone = { ...state.planGone, [planKey(plan)]: Date.now() };
      delete state.done[planKey(plan)]; // 읽은 기록(log)·통계는 그대로 둡니다
      save(); render();
    } }, t('planRemove')));
}

/** 「오늘」 화면에서 기본 읽기표를 오늘부터 바로 시작 */
export function startMain() {
  const start = today();
  if (plansIn(state, start.slice(0, 4)).length >= MAX_PLANS || state.plans.some(p => p.id === MAIN_PLAN && p.year === +start.slice(0, 4))) { openPlanner(true); return; }
  state.plans.push({ id: MAIN_PLAN, year: +start.slice(0, 4), start, added: Date.now() });
  save();
}

/** 읽기표 한 장을 바로 추가 (카드의 시작 단추) */
async function addPlan(id) {
  const now = today();
  if (!$('planStart').value.startsWith(year)) $('planStart').value = now.startsWith(year) ? now : `${year}-01-01`; // 날짜를 지웠으면 기본값으로
  const start = $('planStart').value;
  if (!isPlanId(id) || !start.startsWith(year) || state.plans.some(p => p.id === id && p.year === +year) || plansIn(state, year).length >= MAX_PLANS) return;
  state.plans.push({ id, year: +year, start, added: Date.now() });
  addOpen = false;
  save();
  await prepare(state.plans);
  render();
  const note = $('planNotice');
  note.textContent = t('planAdded');
  note.hidden = false;
  note.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
}

function renderAdd(now) {
  const mine = plansIn(state, year);
  const open = choices(state.church).filter(c => ![...mine, ...state.plans.filter(p => p.start > now)].some(p => p.id === c.id)); // 곧 시작할 읽기표도 겹쳐 권하지 않음
  $('planAddBox').hidden = mine.length >= MAX_PLANS || !open.length;
  $('planAddBox').open = !mine.length || addOpen; // 아직 없으면 펼쳐서, 있으면 눌렀을 때만 펼침
  $('planMax').hidden = mine.length < MAX_PLANS;
  $('planHow').hidden = mine.length > 0;
  $('planStart').min = `${year}-01-01`;
  $('planStart').max = `${year}-12-31`;
  if (!$('planStart').value.startsWith(year)) $('planStart').value = now.startsWith(year) ? now : `${year}-01-01`;
  $('planCards').replaceChildren(...open.map(c => {
    const info = planInfo(c.id);
    return el('div', { class: `plan-opt${c.id === MAIN_PLAN ? ' main' : ''}` },
      el('b', {}, c.name[state.lang], c.id === MAIN_PLAN ? el('span', { class: 'plan-main' }, t('planMain')) : null),
      info ? el('span', { class: 'plan-len' }, fill(t(info.days ? 'planPerDay' : 'planPerDayOpen'), { days: info.days, n: info.perDay })) : null,
      el('small', {}, t('planDesc_' + c.id.replace(/:.*/, '')) || ''),
      el('button', { type: 'button', class: 'primary plan-begin', onclick: () => addPlan(c.id) }, t('planBegin')));
  }));
}

function render() {
  const now = today();
  const list = years(state, now);
  if (!list.includes(year)) year = now.slice(0, 4);
  options($('planYear'), list.map(y => [y, y]), year);
  const mine = plansIn(state, year);
  $('planList').replaceChildren(...mine.map(p => card(p, now)));
  $('planEmpty').hidden = mine.length > 0;
  renderAdd(now);

  $('progSum').replaceChildren(...progressSummary(year, now, go));
  const churchPlan = mine.find(p => p.id.startsWith('church:'));
  if (churchPlan) churchTable($('churchTable'), year, now, go, churchPlan.id.slice(7)); else $('churchTable').hidden = true;
  const st = stats(state, year, now);
  const first = mine[0] && summary(state, mine[0], now);
  const tile = (label, value, sub) => el('div', { class: 'tile' }, el('span', { class: 'small' }, label), el('b', {}, value), sub ? el('span', { class: 'small' }, sub) : null);
  $('planStats').replaceChildren(...[
    first ? tile(t('progress'), `${first.total ? Math.round((first.done / first.total) * 100) : 0}%`, planName(mine[0].id, state.lang)) : null,
    tile(t('chaptersRead'), String(st.chapters), year),
    tile(t('streak'), fill(t('days'), { n: st.streak }), fill(t('best'), { n: st.best })),
    tile(t('thisWeek'), String(st.week), t('chapterUnit')),
    tile(t('thisMonth'), String(st.month), t('chapterUnit'))].filter(Boolean));
  $('planLine').replaceChildren(...mine.map(p => {
    const s = summary(state, p, now);
    return s.total ? el('div', {}, mine.length > 1 ? el('p', { class: 'small' }, planName(p.id, state.lang)) : null, lineChart({ ...s, now }, { plan: t('chartPlan'), actual: t('chartActual') })) : null;
  }).filter(Boolean));
  $('planLineBox').hidden = !$('planLine').childElementCount;
  $('planHeat').replaceChildren(heatmap(year, heat(state, year), now, t('heatCell')));
  const scroller = $('planHeat').firstChild; // 이번 달이 보이게
  requestAnimationFrame(() => { scroller.scrollLeft = now.startsWith(year) ? scroller.scrollWidth * ((+now.slice(5, 7) - 0.5) / 12) - scroller.clientWidth / 2 : 0; });
  $('planBooks').replaceChildren(bookGrid(bookMap(state, year), BOOKS.map((_, i) => short(i)), i => { go({ book: i, chapter: 1 }); }));
  $('planNote').textContent = t('planLocal');
  renderReview(now);
  renderRecords();
  renderChurch(now);
}

async function renderChurch(now) {
  const church = CHURCHES.find(c => c.id === state.church);
  const box = $('churchToday');
  if (!church || !state.churchCount || !churchCounter || !now.startsWith(year)) { box.hidden = true; return; }
  try {
    const n = await churchCounter(church.id, now);
    box.textContent = '⛪ ' + fill(t('churchToday'), { church: church.name[state.lang], n });
    box.hidden = false;
  } catch { box.hidden = true; }
}

/** 오늘 우리 교회에서 읽은 사람 (로그인 · 교회 · 세기를 켰을 때만) */
export async function churchLine(now = today()) {
  const church = CHURCHES.find(c => c.id === state.church);
  if (!church || !state.churchCount || !churchCounter) return '';
  try { return '⛪ ' + fill(t('churchToday'), { church: church.name[state.lang], n: await churchCounter(church.id, now) }); } catch { return ''; }
}

/** 최근 날짜별 교회 읽기 인원. 사용자가 이력을 펼칠 때만 조회합니다. */
export async function churchHistory(dates) {
  const church = CHURCHES.find(c => c.id === state.church);
  if (!church || !state.churchCount || !churchCounter) return [];
  return Promise.all(dates.map(async date => ({ date, count: await churchCounter(church.id, date) })));
}

const refOf = k => { const [book, chapter] = k.split('.').map(Number); return { book, chapter }; };
const open = r => () => { go(r); };

/** 연말 되돌아보기: 12월이거나 지난해를 볼 때 */
function renderReview(now) {
  const show = year < now.slice(0, 4) || (year === now.slice(0, 4) && now.slice(5, 7) === '12');
  const r = show && review(state, year, now);
  $('planReview').hidden = !r || !r.days;
  if (!r || !r.days) return;
  $('planReview').replaceChildren(...[el('h3', {}, fill(t('reviewTitle'), { y: year })),
    el('p', {}, fill(t('reviewDays'), { n: r.days, c: r.chapters })),
    el('p', {}, fill(t('reviewBest'), { n: r.best })),
    r.finished.length ? el('p', {}, fill(t('reviewFinished'), { list: r.finished.map(i => bookName(i)).join(', ') })) : null,
    r.opened ? el('p', {}, fill(t('reviewOpened'), { ref: refLabel(refOf(r.opened[0])) })) : null,
    r.term ? el('p', {}, fill(t('reviewTerm'), { w: r.term[0] })) : null].filter(Boolean));
}

/** 「내 말씀 기록」 */
function renderRecords() {
  const scope = $('recordsScope').value === 'all' ? null : year;
  options($('recordsScope'), [[year, year], ['all', t('recordsAll')]], scope ? year : 'all');
  const list = (title, rows) => rows.length ? el('div', { class: 'quick-row' }, el('span', { class: 'small' }, title), el('div', { class: 'chips' }, rows)) : null;
  const times = n => fill(t('times'), { n });
  const parts = [
    list(t('topChapters'), top(state, 'opens', scope).map(([k, n]) => el('button', { type: 'button', class: 'chip', onclick: open(refOf(k)) }, `${refLabel(refOf(k))} · ${times(n)}`))),
    list(t('topBooks'), topBooks(state, scope).map(([b, n]) => el('button', { type: 'button', class: 'chip', onclick: open({ book: b, chapter: 1 }) }, `${bookName(b)} · ${times(n)}`))),
    list(t('topTerms'), top(state, 'terms', scope).map(([w, n]) => el('span', { class: 'chip' }, `${w} · ${times(n)}`))),
    list(t('topIcons'), iconCounts(state.hl).slice(0, 8).map(([i, n]) => el('span', { class: 'chip' }, `${i} · ${times(n)}`))),
  ].filter(Boolean);
  const hl = Object.keys(state.hl).length, notes = noteCount();
  $('planRecords').replaceChildren(...(parts.length ? parts : [el('p', { class: 'small' }, t('recordsEmpty'))]),
    ...(hl || notes ? [el('p', { class: 'small' }, fill(t('recordsMarks'), { h: hl, n: notes }))] : []));
}

export async function openPlanner(focusAdd = false) {
  const now = today();
  // 올해 읽기표는 없고 새해에 시작할 것이 있으면 그 해를 보여 줌
  year ??= plansIn(state, now.slice(0, 4)).length ? now.slice(0, 4) : state.plans.map(p => p.start.slice(0, 4)).filter(y => y > now.slice(0, 4)).sort()[0] || now.slice(0, 4);
  $('planNotice').hidden = true;
  if (focusAdd === true) addOpen = true; // 「읽기표 시작하기」로 왔으면 추가 칸을 펼쳐 보여 줌
  showView('progress');
  render();
  if (focusAdd === true) requestAnimationFrame(() => $('planAddBox').scrollIntoView?.({ block: 'start' }));
  await prepare(state.plans); // 교회 일정표를 받은 뒤 다시 그림
  if (isView('progress')) render();
}
export const renderPlanner = () => { if (isView('progress')) render(); };

/** 오늘 읽을 곳 (성경 찾기 맨 위에 보임): 지금 하는 읽기표 모두 */
export async function todayItems() {
  const now = today();
  const active = state.plans.filter(p => now >= p.start);
  await prepare(active);
  const seen = new Set();
  return active.flatMap(p => itemsOn(p, now)).filter(r => { const k = `${r.book}.${r.chapter}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

export function initPlanner(onGo) {
  go = onGo;
  $('planYear').onchange = e => { year = e.target.value; render(); };
  $('recordsScope').onchange = renderRecords;
  $('planAddBox').ontoggle = e => { addOpen = e.target.open; };
}
