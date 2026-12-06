// 오늘 화면의 「교회 일정·소식지」 카드: 설정에서 고른 교회에 일정(events)·소식지(bulletin)가 있을 때만
//  일정 = 교회 공개 구글 캘린더를 GitHub Actions 가 받아 둔 data/church/<id>-events.json
//  소식지 = 주일 소식지 앱(jungang-bulletin)의 이번 주 설교·암송·소식, 「소식지 열기」로 그 앱에서 전체 보기
import { CHURCHES } from './config.js';
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { addDays, today } from './plans.js';
import { parseRef } from './ref.js';
import { state, t } from './store.js';

export const churchOf = id => CHURCHES.find(c => c.id === id);
export const hasChurchFeed = id => Boolean(churchOf(id)?.events || churchOf(id)?.bulletin);

const cache = {};
const once = (key, make) => (cache[key] ||= make().catch(e => { delete cache[key]; throw e; }));
const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const hour = () => Math.floor(Date.now() / 36e5);

export const loadEvents = c => once('ev:' + c.id + hour(), () => json(`${c.events}?h=${hour()}`));
export const loadBulletin = c => once('bl:' + c.id + hour(), () => json(`${c.bulletin.api}?t=${hour()}`));

/** 그날 걸쳐 있는 일정, 그 뒤 일정 (며칠짜리는 한 번만) */
export function eventsAround(events, now, days = 14) {
  const last = addDays(now, days);
  const on = events.filter(e => e.start <= now && e.end >= now);
  const next = events.filter(e => e.start > now && e.start <= last);
  return { on, next };
}

const LOCALE = { ko: 'ko-KR', en: 'en-US', es: 'es-US' };
function dayLabel(d, now) {
  if (d === now) return t('evToday');
  if (d === addDays(now, 1)) return t('evTomorrow');
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString(LOCALE[state.lang] || 'en-US', { month: 'numeric', day: 'numeric', weekday: 'short' });
}
const when = (e, now) => [e.start === e.end || e.start <= now ? null : `${dayLabel(e.start, now)} – ${dayLabel(e.end, now)}`, e.time ? `${e.time}${e.until && e.until !== e.time ? '–' + e.until : ''}` : null].filter(Boolean).join(' · ');

function eventRow(e, now, same) {
  const d = new Date((e.start < now ? now : e.start) + 'T12:00:00');
  return el('li', { class: 'ev-row' + (e.start <= now ? ' now' : '') + (same ? ' same' : '') },
    el('div', { class: 'ev-date' }, same ? null : el('b', {}, String(d.getDate())), same ? null : el('small', {}, d.toLocaleDateString(LOCALE[state.lang] || 'en-US', { weekday: 'short' }))),
    el('div', { class: 'ev-what' }, el('b', {}, e.title),
      (when(e, now) || e.location) ? el('small', {}, [when(e, now), e.location].filter(Boolean).join(' · ')) : null));
}

/** 「요한복음 5:39」 같은 글 → 누르면 그 말씀으로 가는 칩 (못 읽으면 글만) */
function refChip(text, go) {
  const [ref] = parseRef(String(text).split(/[;,]/)[0].replace(/\s*[-~–]\s*\d+\s*절?\s*$/, ''));
  return ref?.chapter ? el('button', { type: 'button', class: 'chip', onclick: () => go({ ...ref, verse: ref.verse || null }) }, icon('book', 14), text) : el('span', {}, text);
}

/** 소식지에서 이번 주 언어에 맞는 판 (없으면 있는 것) */
const pick = b => b?.[state.lang] || b?.ko || b?.en || b?.es || null;

export function churchCard(go) {
  const c = churchOf(state.church);
  if (!c || !state.churchEvents || !hasChurchFeed(c.id)) return null;
  const now = today();
  const evBox = el('div', { class: 'ev-box' }, el('p', { class: 'small' }, t('loading')));
  const blBox = el('div', { class: 'bl-box', hidden: true });
  const box = el('section', { class: 'card church-feed' },
    el('div', { class: 'card-head' }, el('h3', {}, icon('church', 18), c.name[state.lang]),
      c.bulletin ? el('a', { class: 'link', href: `${c.bulletin.page}?lang=${state.lang}`, target: '_blank', rel: 'noopener' }, t('bulletinOpen'), icon('right', 14)) : null),
    blBox, evBox);

  if (c.events) loadEvents(c).then(d => {
    const { on, next } = eventsAround(d.events || [], now);
    const rows = [];
    if (on.length) rows.push(el('div', { class: 'ev-sec' }, t('evToday')), el('ul', { class: 'ev-list' }, ...on.map((e, i) => eventRow(e, now, i > 0))));
    if (next.length) rows.push(el('div', { class: 'ev-sec' }, t('evNext')), el('ul', { class: 'ev-list' }, ...next.slice(0, 6).map((e, i, a) => eventRow(e, now, i > 0 && a[i - 1].start === e.start))));
    evBox.replaceChildren(...(rows.length ? rows : [el('p', { class: 'small' }, t('evNone'))]));
  }).catch(() => { evBox.replaceChildren(el('p', { class: 'small' }, t('evFail'))); });
  else evBox.remove();

  if (c.bulletin) loadBulletin(c).then(d => {
    const b = { ...pick(d.bulletin) };
    // 소식지 글 뽑기가 칸 이름(Preacher 등)을 제목으로 잘못 잡은 주가 있어 걸러 냅니다
    if (/^(preacher|sermon|title|설교자?|설교 제목|predicador|serm[oó]n|t[ií]tulo)$/i.test((b.sermonTitle || '').trim())) b.sermonTitle = '';
    if (!b.sermonTitle && !b.scripture) return;
    blBox.replaceChildren(
      el('div', { class: 'bl-top' }, el('small', {}, `${t('bulletinSermon')} · ${(d.bulletin.date || '').slice(5).replace('-', '/')}`), b.sermonTitle ? el('b', { class: 'bl-title' }, b.sermonTitle) : null),
      el('div', { class: 'bl-meta' }, b.preacher ? el('span', {}, b.preacher) : null,
        b.scripture ? refChip(b.scripture, go) : null),
      b.memoryVerseRef ? el('div', { class: 'bl-memory' }, el('small', {}, t('bulletinMemory')), refChip(b.memoryVerseRef, go)) : null);
    blBox.hidden = false;
  }).catch(() => {});
  return box;
}
