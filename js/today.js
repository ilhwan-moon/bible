// 오늘: 오늘의 말씀 · 이어 읽기 · 이번 주 읽을 곳 · 최근 기록 · 교회 소식 · 교회학교 공과
import { BOOKS } from './books.js';
import { VERSIONS, loadBook, verseVersion } from './data.js';
import { $, el } from './dom.js';
import { churchHistory, churchLine, openPlanner } from './planner.js';
import { addDays, planEnd, planName, prepare, today, weekday } from './plans.js';
import { icon } from './icons.js';
import { topicsCard } from './topics.js';
import { schoolCard } from './school.js';
import { churchCard } from './church.js';
import { meditationsCard } from './meditations.js';
import { churchOf, loadMemory, loadSermons } from './church.js';
import { memoryWeek, memoryText } from './memory.js';
import { recommendation } from './recommend.js';
import { day, readOn, setDone, stats, summary } from './progress.js';
import { bookName, itemLabel, refLabel, save, state, t } from './store.js';
import { listMarks, listNotes, noteLabel } from './study.js';
import { notes } from './notes-store.js';
import { PHOTOS, editNote, openImageFor, openNotes, rangeLabel } from './study-ui.js';
// 오늘의 말씀 카드 배경: 날마다 바뀌는 자연 풍경 (🔄 로 오늘 배경만 바꿀 수 있음)
const BG_KEY = 'dailybible.votdBg';
function photoOfDay(d) {
  try { const s = JSON.parse(localStorage.getItem(BG_KEY)); if (s?.d === d && PHOTOS.includes(s.p)) return s.p; } catch {}
  const n = Math.round(Date.parse(d + 'T12:00Z') / 86400000);
  return PHOTOS[((n * 5) % PHOTOS.length + PHOTOS.length) % PHOTOS.length];
}

// 날마다 돌아가며 보이는 말씀 (책 번호는 BOOKS 순서)
const CODES = 'gen exo lev num deu jos jdg rut 1sa 2sa 1ki 2ki 1ch 2ch ezr neh est job psa pro ecc sng isa jer lam ezk dan hos jol amo oba jon mic nam hab zep hag zec mal mat mrk luk jhn act rom 1co 2co gal eph php col 1th 2th 1ti 2ti tit phm heb jas 1pe 2pe 1jn 2jn 3jn jud rev'.split(' ');
const DAILY = ('jhn 3:16|psa 23:1-2|rom 8:28|php 4:13|php 4:6-7|pro 3:5-6|isa 40:31|jer 29:11|mat 11:28|jos 1:9|' +
  'psa 46:1|psa 119:105|2ti 1:7|heb 11:1|gal 5:22-23|eph 2:8-9|1co 13:4-5|mat 6:33|lam 3:22-23|psa 37:4|' +
  'isa 41:10|rom 12:2|1pe 5:7|jhn 14:6|jhn 14:27|mat 5:14|psa 121:1-2|psa 139:14|2co 5:17|1jn 4:19|' +
  'rom 5:8|psa 34:8|psa 103:2|isa 26:3|mic 6:8|zep 3:17|col 3:23|1th 5:16-18|jas 1:5|heb 12:2|' +
  'psa 16:11|psa 27:1|psa 62:1-2|deu 31:8|num 6:24-26|mat 28:20|jhn 15:5|jhn 16:33|rom 15:13|2co 12:9|' +
  'eph 3:20|php 1:6|col 3:15|heb 13:8|1jn 1:9|rev 21:4|psa 1:1-2|psa 19:14|psa 91:1-2|pro 16:3|' +
  'pro 18:10|ecc 3:1|isa 43:2|isa 53:5|mat 7:7|luk 1:37|jhn 1:14|jhn 11:25|act 1:8|rom 10:9|' +
  '1co 10:13|gal 2:20|eph 6:10|php 4:19|2ti 3:16|jas 4:8|1pe 2:9|psa 118:24|psa 32:8|psa 55:22|' +
  'isa 30:15|hab 3:17-18|mat 5:16|mrk 10:27|luk 6:31|jhn 13:34|rom 8:38-39|1co 16:14|gal 6:9|heb 4:16|' +
  '1jn 4:18|psa 100:4|psa 145:18|pro 22:6|isa 9:6|jhn 10:10').split('|').map(s => {
  const m = /^(\w+) (\d+):(\d+)(?:-(\d+))?$/.exec(s);
  return { book: CODES.indexOf(m[1]), chapter: +m[2], verse: +m[3], to: m[4] ? +m[4] : null };
});
export const verseOfDay = (d = today()) => DAILY[Math.floor(Date.parse(d + 'T00:00Z') / 86400000) % DAILY.length];

let go = () => {};
const fill = (s, vars) => Object.entries(vars).reduce((x, [k, v]) => x.replaceAll(`{${k}}`, v), s);
const card = (cls, ...kids) => el('section', { class: `card ${cls}` }, ...kids);

async function votdText(r, version) {
  const book = await loadBook(version, r.book);
  return book[r.chapter - 1].slice(r.verse - 1, r.to || r.verse).filter(Boolean).join(' ');
}

let pickDay = ''; // 이번 주에서 고른 날 (없으면 오늘)
function miniRing(v) {
  const r = 21, c = 2 * Math.PI * r, NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', 48); svg.setAttribute('height', 48);
  svg.innerHTML = `<circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="4"/><circle cx="24" cy="24" r="${r}" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v)}"/>`;
  return el('div', { class: 'mini-ring' }, svg, el('b', {}, Math.round(v * 100) + '%'));
}

export async function renderToday() {
  const now = today(), picked = state.myVerses.find(x => x.d === now), r = picked || verseOfDay(now), v1 = verseVersion(state.versions, state.lang);
  const label = rangeLabel(r);
  const recommended = card('recommendation');
  const churchConfig = state.churchEvents ? churchOf(state.church) : null;
  let recRun = 0;
  const renderRecommendation = () => {
    const run = ++recRun;
    const plan = state.plans.flatMap(p => p.start <= now && planEnd(p) >= now ? day(state, p, now).map(it => ({ ...it, done: it.done || readOn(state, it, now) })) : []);
    const rec = recommendation(now, verseOfDay(now), { plan });
    // 읽기표가 없으면 위의 오늘의 말씀과 같은 본문을 다시 보여주지 않는다.
    if (rec?.kind !== 'plan') { recommended.hidden = true; return; }
    recommended.hidden = false;
    recommended.replaceChildren(el('h3', {}, t('recTitle')), el('p', {}, t(rec.reasonKey)),
      el('button', { type: 'button', class: 'link', onclick: () => go(rec.ref) }, `${rangeLabel(rec.ref)} · ${t('recRead')}`));
    if (!churchConfig) return;
    Promise.all([
      churchConfig.memoryVerses ? loadMemory(churchConfig).catch(() => null) : null,
      churchConfig.sermons ? loadSermons(churchConfig).catch(() => null) : null,
    ]).then(([memoryData, sermonData]) => {
      if (run !== recRun || !recommended.isConnected || !state.churchEvents) return;
      const memory = memoryData && memoryWeek(memoryData, now);
      const extra = recommendation(now, verseOfDay(now), { plan, memory, sermons: sermonData?.videos });
      const links = [];
      if (extra?.memory && churchConfig.memoryApp) {
        const m = memoryText(extra.memory, state.lang);
        links.push(el('a', { href: `${churchConfig.memoryApp}?lang=${state.lang}#${memory.week}`, target: '_blank', rel: 'noopener' }, `${t('recMemory')}: ${m.ref} ↗`));
      }
      if (extra?.sermon) links.push(el('a', { href: `https://www.youtube.com/watch?v=${extra.sermon.id}`, target: '_blank', rel: 'noopener' }, `${t('recSermon')}: ${extra.sermon.title} ↗`));
      if (links.length) recommended.append(...links, el('small', {}, t('recSeparate')));
    }).catch(() => {});
  };
  renderRecommendation();
  if (state.plans.some(p => p.id.startsWith('church:'))) prepare(state.plans).then(renderRecommendation, () => {});
  const text = el('p', { class: 'hero-verse', lang: VERSIONS[v1].lang }, '…');
  const share = async () => {
    const body = `${text.textContent}\n— ${label} (${VERSIONS[v1].short})`;
    if (navigator.share) { try { await navigator.share({ title: label, text: body }); } catch {} } else { try { await navigator.clipboard.writeText(body); } catch {} }
  };
  const photo = photoOfDay(now);
  const nextBg = () => { localStorage.setItem(BG_KEY, JSON.stringify({ d: now, p: PHOTOS[(PHOTOS.indexOf(photo) + 1) % PHOTOS.length] })); renderToday(); };
  const votd = el('section', { class: 'hero' },
    el('div', { class: 'hero-img', style: `background-image:url(img/bg/${photo}.jpg)` }),
    el('div', { class: 'hero-top' }, el('span', { class: 'pill-tag' }, t(picked ? 'votdMine' : 'votd')),
      el('button', { type: 'button', class: 'ibtn bg-next', title: t('bgNext'), 'aria-label': t('bgNext'), onclick: nextBg }, icon('refresh', 17))),
    text,
    el('div', { class: 'hero-ref' }, `${label} · ${VERSIONS[v1].short}`),
    el('div', { class: 'hero-actions' },
      el('button', { type: 'button', class: 'btn white', onclick: () => go(r) }, icon('book', 18), t('readChapter')),
      el('button', { type: 'button', class: 'btn glass round', 'aria-label': t('image'), title: t('image'), onclick: () => openImageFor(text.textContent, `${label} · ${VERSIONS[v1].short}`, VERSIONS[v1].lang.slice(0, 2), 'verse.png', photo) }, icon('image', 19)),
      el('button', { type: 'button', class: 'btn glass round', 'aria-label': t('share'), title: t('share'), onclick: share }, icon('share', 19))));
  votdText(r, v1).then(s => { text.textContent = s; }, () => { text.textContent = t('error'); });

  // 이어 읽기 (읽기표 진행률 고리)
  const here = { book: state.book, chapter: state.chapter, verse: state.verse > 1 ? state.verse : null };
  const ringBox = el('div', {});
  const resume = card('resume', ringBox, el('div', { class: 'grow' }, el('small', {}, t('resume')), el('strong', {}, refLabel(here))),
    el('button', { type: 'button', class: 'btn pri', onclick: () => go(here) }, t('tabRead')));

  // 이번 주: 요일 동그라미(다 읽은 날 ✓) → 고른 날의 읽을 곳
  const start = addDays(now, -weekday(now)), st = stats(state, now.slice(0, 4), now);
  if (!pickDay || pickDay < start || pickDay > addDays(start, 6)) pickDay = now;
  const foot = el('div', { class: 'streak' }, icon('flame', 16), el('span', {}, el('b', {}, fill(t('days'), { n: st.streak })), ` ${t('streak')} · ${t('thisWeek')} `, el('b', {}, `${st.week}${t('chapterUnit')}`)));
  const head = el('div', { class: 'cf-head rd-head' }, el('span', { class: 'cf-badge' }, icon('cal', 20)),
    el('div', { class: 'cf-name' }, el('h3', {}, t('weekReading')), el('small', { class: 'rd-plans' })),
    el('button', { type: 'button', class: 'cf-open', onclick: openPlanner }, t('plans'), icon('right', 14)));
  const week = card('', head, el('p', { class: 'small' }, t('loading')));
  const active = state.plans.filter(p => p.start <= addDays(start, 6) && planEnd(p) >= start);
  if (!active.length) {
    ringBox.replaceWith(miniRing(Math.min(1, st.chapters / 1189)));
    week.replaceChildren(head, el('div', { class: 'empty-plan' }, el('p', {}, t('todayNoPlan')),
      el('button', { type: 'button', class: 'btn pri', onclick: openPlanner }, t('planChoose'))), foot);
  } else prepare(active).then(() => {
    head.querySelector('.rd-plans').textContent = active.map(p => planName(p.id, state.lang)).join(' · ');
    const sm = summary(state, active[0], now);
    ringBox.replaceWith(miniRing(sm.total ? sm.done / sm.total : 0));
    const itemsOf = d => active.flatMap(p => day(state, p, d).map(it => ({ ...it, plan: p })));
    const okOf = (it, d) => it.done || readOn(state, it, d);
    const days = el('div', { class: 'days' }, Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i), items = itemsOf(d), done = items.length > 0 && items.every(it => okOf(it, d));
      return el('button', { type: 'button', class: `day${done ? ' done' : ''}${d === now ? ' now' : ''}`, 'aria-pressed': String(d === pickDay && d !== now), onclick: () => { pickDay = d; renderToday(); } },
        el('span', {}, new Date(d + 'T12:00').toLocaleDateString(state.lang, { weekday: 'short' })),
        el('i', {}, done ? icon('check', 15, 2.2) : String(+d.slice(8))));
    }));
    const items = itemsOf(pickDay), doneN = items.filter(it => okOf(it, pickDay)).length;
    const when = pickDay === now ? t('guideToday') : t('guideDay').replace('{d}', `${+pickDay.slice(5, 7)}/${+pickDay.slice(8)}`);
    const pct = items.length ? Math.round(doneN / items.length * 100) : 0;
    const allDone = items.length > 0 && doneN === items.length;
    const prog = el('div', { class: 'rd-prog' + (allDone ? ' done' : '') },
      el('div', { class: 'rd-prog-top' }, el('span', {}, allDone ? icon('check', 14, 2.4) : null, allDone ? t('readAllDone') : when), el('b', {}, `${doneN}/${items.length}`)),
      el('div', { class: 'rd-bar' }, el('i', { style: `width:${pct}%` })));
    // 읽을 곳 = 책·장 칸 (두 줄 바둑판), 칸을 누르면 읽기, 동그라미는 읽음 표시
    const tile = it => {
      const ok = okOf(it, pickDay), name = bookName(it.book), full = refLabel({ book: it.book, chapter: it.chapter });
      const vs = it.from || it.to ? itemLabel(it).slice(full.length).trim() : '';
      return el('div', { class: `rd-tile${ok ? ' ok' : ''}` },
        el('button', { type: 'button', class: 'rd-go', onclick: () => go({ book: it.book, chapter: it.chapter, verse: it.from || null, day: pickDay }) },
          el('small', {}, name), el('b', {}, full.slice(name.length).trim() || full), vs ? el('span', { class: 'rd-vs' }, vs) : null,
          null),
        el('button', { type: 'button', class: 'chk' + (ok ? ' on' : ''), 'aria-pressed': String(ok), 'aria-label': `${itemLabel(it)} ${t('readMark')}`, onclick: () => { setDone(state, it.plan, pickDay, it.i, !it.done, now); save(); renderToday(); } }, icon('check', 14, 2.4)));
    };
    const grid = list => el('div', { class: 'rd-grid' + (list.length === 1 ? ' one' : '') }, ...list.map(tile));
    // 읽기표가 여럿이면 읽기표마다 이름을 달고 따로 묶습니다
    const groups = active.map(p => [p, items.filter(it => it.plan === p)]).filter(g => g[1].length);
    const todos = items.length ? (groups.length > 1
      ? groups.map(([p, list]) => el('div', { class: 'rd-group' }, el('div', { class: 'rd-plan' }, el('span', {}, planName(p.id, state.lang)), el('small', {}, `${list.filter(it => okOf(it, pickDay)).length}/${list.length}`)), grid(list)))
      : [grid(items)]) : [el('p', { class: 'rd-rest' }, icon('sun', 18), t('noToday'))];
    week.replaceChildren(head, days, ...(items.length ? [prog] : []), ...todos, foot);
  }, () => week.lastChild.replaceWith(el('p', { class: 'small' }, t('error'))));
  const churchLineText = el('span', { class: 'church-line' });
  const history = el('div', { class: 'church-history', hidden: true });
  const historyBtn = el('button', { type: 'button', class: 'link church-history-toggle', 'aria-expanded': 'false', onclick: async () => {
    const opening = history.hidden;
    history.hidden = !opening;
    historyBtn.setAttribute('aria-expanded', String(opening));
    historyBtn.textContent = t(opening ? 'churchHistoryClose' : 'churchHistoryOpen');
    if (!opening || history.dataset.loaded) return;
    history.replaceChildren(el('p', { class: 'small' }, t('loading')));
    try {
      const dates = Array.from({ length: 14 }, (_, i) => addDays(now, i - 13));
      const rows = await churchHistory(dates);
      const max = Math.max(1, ...rows.map(r => r.count));
      history.replaceChildren(...rows.map(r => el('div', { class: 'church-history-day', 'aria-label': `${r.date} · ${r.count}` },
        el('b', {}, String(r.count)), el('i', { style: `height:${Math.max(3, r.count / max * 72)}px` }),
        el('small', {}, `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8))}`))));
      history.dataset.loaded = 'true';
    } catch { history.replaceChildren(el('p', { class: 'small' }, t('error'))); }
  } }, t('churchHistoryOpen'));
  const church = card('church-readers', el('div', { class: 'church-readers-head' }, churchLineText, historyBtn), history);
  church.hidden = true;
  churchLine(now).then(s => { churchLineText.textContent = s; church.hidden = !s; });

  // 최근 형광펜 · 노트
  const marks = listMarks(state.hl).filter(m => m.t).sort((a, b) => b.t - a.t).slice(0, 3);
  const recent = listNotes(notes).slice(0, 2);
  const mine = marks.length || recent.length ? card('', el('div', { class: 'card-head' }, el('h3', {}, t('recentMine')), el('button', { type: 'button', class: 'link', onclick: () => openNotes({ tab: 'marks' }) }, t('showAll'), icon('right', 14))),
    ...marks.map(m => el('button', { type: 'button', class: `hl-row${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: () => go(m) },
      el('i', { class: 'dot' }), el('div', {}, el('div', { class: 'ref' }, `${m.i ? m.i + ' ' : ''}${refLabel(m)}`), el('p', {}, m.c || !m.p ? m.x || '' : m.p.map(p => `“${p[4]}”`).join(' · '))))),
    ...recent.map(n => el('button', { type: 'button', class: 'hl-row', onclick: () => editNote(n) }, icon('note', 18), el('div', {}, el('div', { class: 'ref' }, t('notes')), el('p', {}, noteLabel(n, t('noteUntitled'))))))) : null;

  // 내가 고른 오늘의 말씀들
  const chosen = state.myVerses.slice(0, 10);
  const verses = chosen.length ? card('today-chosen', el('h3', {}, t('myVerses')),
    el('div', { class: 'chips' }, chosen.map(x => el('button', { type: 'button', class: 'chip', onclick: () => go(x) }, `${x.d.slice(5).replace('-', '/')} · ${rangeLabel(x)}`)))) : null;

  const school = state.church === 'lacc' ? schoolCard() : null; // 미주 교회학교 이번 주 공과
  const feed = churchCard(); // 교회 소식 제목 몇 줄 (설정에서 켜고 끔)
  $('todayBox').replaceChildren(...[votd, recommended, ...(chosen.length ? [verses] : []), resume, church, week, mine, feed, meditationsCard(), school, topicsCard(go), ...(!chosen.length ? [verses] : [])].filter(Boolean));
}

export function initToday(goTo) { go = goTo; }
export const DAILY_COUNT = DAILY.length;
export const dailyRefs = () => DAILY;
