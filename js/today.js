// 오늘: 오늘의 말씀 · 이어 읽기 · 오늘 읽을 곳 · 이번 주 · 최근 기록
import { BOOKS } from './books.js';
import { VERSIONS, loadBook } from './data.js';
import { $, el } from './dom.js';
import { churchLine, openPlanner } from './planner.js';
import { addDays, planEnd, prepare, today, weekday } from './plans.js';
import { day, readOn, setDone, stats } from './progress.js';
import { itemLabel, refLabel, save, state, t } from './store.js';
import { listMarks, listNotes } from './study.js';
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

export async function renderToday() {
  const now = today(), picked = state.myVerses.find(x => x.d === now), r = picked || verseOfDay(now), [v1, v2] = state.versions;
  const label = rangeLabel(r);
  const text = el('p', { class: 'votd-text', lang: VERSIONS[v1].lang }, '…');
  const second = el('p', { class: 'votd-2', lang: v2 ? VERSIONS[v2].lang : '' });
  const share = async () => {
    const body = `${text.textContent}\n— ${label} (${VERSIONS[v1].short})`;
    if (navigator.share) { try { await navigator.share({ title: label, text: body }); } catch {} } else { try { await navigator.clipboard.writeText(body); } catch {} }
  };
  const photo = photoOfDay(now);
  const votd = card('votd votd-photo',
    el('div', { class: 'eyebrow' }, `${new Date(now + 'T12:00').toLocaleDateString(state.lang, { month: 'long', day: 'numeric', weekday: 'long' })} · ${t(picked ? 'votdMine' : 'votd')}`),
    text, second, el('div', { class: 'votd-ref' }, `${label} · ${VERSIONS[v1].short}`),
    el('div', { class: 'chips' },
      el('button', { type: 'button', class: 'chip', onclick: () => go(r) }, '📖 ' + t('readChapter')),
      el('button', { type: 'button', class: 'chip', onclick: () => openImageFor(text.textContent, `${label} · ${VERSIONS[v1].short}`, VERSIONS[v1].lang.slice(0, 2), 'verse.png', photo) }, '🖼 ' + t('image')),
      el('button', { type: 'button', class: 'chip', onclick: share }, t('share')),
      el('button', { type: 'button', class: 'chip bg-next', title: t('bgNext'), 'aria-label': t('bgNext'), onclick: () => { localStorage.setItem(BG_KEY, JSON.stringify({ d: now, p: PHOTOS[(PHOTOS.indexOf(photo) + 1) % PHOTOS.length] })); renderToday(); } }, '🔄')));
  votd.style.backgroundImage = `url(img/bg/${photo}.jpg)`;
  votdText(r, v1).then(s => { text.textContent = s; }, () => { text.textContent = t('error'); });
  if (v2) votdText(r, v2).then(s => { second.textContent = s; }, () => {});

  const here = { book: state.book, chapter: state.chapter, verse: state.verse > 1 ? state.verse : null };
  const resume = card('row-card', el('div', { class: 'grow' }, el('small', {}, t('resume')), el('b', {}, refLabel(here))),
    el('button', { type: 'button', class: 'primary', onclick: () => go(here) }, t('tabRead') + ' ›'));

  // 이번 주 읽을 곳: 고른 읽기표의 날짜별 본문 (일~토), 읽었으면 ✓
  const start = addDays(now, -weekday(now)), st = stats(state, now.slice(0, 4), now);
  const foot = el('p', { class: 'small' }, `🔥 ${t('streak')} ${fill(t('days'), { n: st.streak })} · ${t('thisWeek')} ${st.week}${t('chapterUnit')}`);
  const week = card('', el('h3', {}, t('weekReading')), el('p', { class: 'small' }, t('loading')));
  const active = state.plans.filter(p => p.start <= addDays(start, 6) && planEnd(p) >= start);
  if (!active.length) {
    week.replaceChildren(el('h3', {}, t('weekReading')), el('p', { class: 'small' }, t('todayNoPlan')),
      el('button', { type: 'button', class: 'primary', onclick: openPlanner }, t('planChoose') + ' ›'), foot);
  } else prepare(active).then(() => {
    const rows = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(start, i);
      const items = active.flatMap(p => day(state, p, d).map(it => ({ ...it, plan: p })));
      const done = items.length && items.every(it => it.done || readOn(state, it, d));
      return el('div', { class: `wk-row${d === now ? ' now' : ''}${d < now ? ' past' : ''}${done ? ' done' : ''}` },
        el('div', { class: 'wk-d' }, el('b', {}, new Date(d + 'T12:00').toLocaleDateString(state.lang, { weekday: 'short' })), el('small', {}, `${+d.slice(5, 7)}/${+d.slice(8)}`)),
        el('div', { class: 'wk-items' }, items.length ? items.map(it => {
          const ok = it.done || readOn(state, it, d);
          return el('span', { class: `wk-item${ok ? ' ok' : ''}` },
            el('button', { type: 'button', class: 'check-dot', 'aria-pressed': String(ok), 'aria-label': `${itemLabel(it)} ${t('readMark')}`, onclick: () => { setDone(state, it.plan, d, it.i, !it.done, now); save(); renderToday(); } }, ok ? '✓' : ''),
            el('button', { type: 'button', class: 'link', onclick: () => go({ book: it.book, chapter: it.chapter, verse: it.from || null, day: d }) }, itemLabel(it)));
        }) : el('span', { class: 'small' }, t('noToday'))));
    });
    week.replaceChildren(el('div', { class: 'card-head' }, el('h3', {}, t('weekReading')), el('button', { type: 'button', class: 'link', onclick: openPlanner }, t('plans') + ' ›')), ...rows, foot);
  }, () => week.lastChild.replaceWith(el('p', { class: 'small' }, t('error'))));
  const church = el('p', { class: 'small church-line' });
  churchLine(now).then(s => { church.textContent = s; church.hidden = !s; });

  // 최근 기록
  const marks = listMarks(state.hl).filter(m => m.t).sort((a, b) => b.t - a.t).slice(0, 3);
  const recent = listNotes(notes).slice(0, 2);
  const mine = marks.length || recent.length ? card('', el('div', { class: 'card-head' }, el('h3', {}, t('recentMine')), el('button', { type: 'button', class: 'link', onclick: () => openNotes({ tab: 'marks' }) }, t('showAll') + ' ›')),
    ...marks.map(m => el('button', { type: 'button', class: `mark-row${m.c || m.p ? ' hl-' + (m.c || m.p[0][2]) : ''}`, onclick: () => go(m) },
      el('span', { class: 'mark-ref' }, `${m.i ? m.i + ' ' : ''}${refLabel(m)}`), el('span', { class: 'mark-text' }, m.c || !m.p ? m.x || '' : m.p.map(p => `“${p[4]}”`).join(' · ')))),
    ...recent.map(n => el('button', { type: 'button', class: 'row-btn', onclick: () => editNote(n) }, '📝 ', el('span', { class: 'grow' }, el('b', {}, n.title || t('noteUntitled')))))) : null;

  // 내가 고른 오늘의 말씀들
  const chosen = state.myVerses.slice(0, 10);
  const verses = card('', el('h3', {}, t('myVerses')), chosen.length
    ? el('div', { class: 'chips' }, chosen.map(x => el('button', { type: 'button', class: 'chip', onclick: () => go(x) }, `${x.d.slice(5).replace('-', '/')} · ${rangeLabel(x)}`)))
    : el('p', { class: 'small' }, t('myVersesEmpty')));

  $('todayBox').replaceChildren(...[votd, resume, church, week, mine, verses].filter(Boolean));
}

export function initToday(goTo) { go = goTo; }
export const DAILY_COUNT = DAILY.length;
export const dailyRefs = () => DAILY;
