// 오늘 화면의 「교회 소식」 카드: 설교·암송·다음 일정 제목만 짧게, 자세한 것은 주보 앱·성구암송 앱에서 (이 앱의 중심은 성경 읽기)
//  일정 = 교회 공개 구글 캘린더를 GitHub Actions 가 받아 둔 data/church/<id>-events.json
//  설교 제목 = 주일 소식지 앱(jungang-bulletin), 암송 = 성구암송 앱 자료
import { CHURCHES } from './config.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { addDays, today } from './plans.js';
import { state, t } from './store.js';
import { memoryText, memoryWeek } from './memory.js';

export const churchOf = id => CHURCHES.find(c => c.id === id);
export const hasChurchFeed = id => Boolean(churchOf(id)?.events || churchOf(id)?.bulletin || churchOf(id)?.memoryVerses);

const cache = {};
const once = (key, make) => (cache[key] ||= make().catch(e => { delete cache[key]; throw e; }));
const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const hour = () => Math.floor(Date.now() / 36e5);

export const loadEvents = c => once('ev:' + c.id + hour(), () => json(`${c.events}?h=${hour()}`));
export const loadMemory = c => once('mv:' + c.id + hour(), () => json(`${c.memoryVerses}?h=${hour()}`));
export const loadBulletin = c => once('bl:' + c.id + hour(), () => json(`${c.bulletin.api}?t=${hour()}`));

/** 그날 걸쳐 있는 일정, 그 뒤 일정 (며칠짜리는 한 번만) */
export function eventsAround(events, now, days = 14) {
  const last = addDays(now, days);
  const on = events.filter(e => e.start <= now && e.end >= now);
  const next = events.filter(e => e.start > now && e.start <= last);
  return { on, next };
}

const LOCALE = { ko: 'ko-KR', en: 'en-US', es: 'es-US' };
const md = d => new Date(d + 'T12:00:00').toLocaleDateString(LOCALE[state.lang] || 'en-US', { month: 'short', day: 'numeric', weekday: 'short' });
/** 캘린더 「SUN-P EZRA」 = 그 주일 설교자 (일정 제목 줄에서는 뺌) */
const SUN_P = /^SUN-?P\s+/i;

/** 소식지의 「※ 말씀 주제 / 찬양 : 에베소서 5장 - 양육하여 보호하기를」 줄 → { scripture, title } (보는 언어 줄 먼저, 없으면 다른 언어) */
const TOPIC = { ko: /말씀\s*주제/, en: /sermon\s*topic/i, es: /tema\s*de\s*palabra/i };
export function sermonTopic(bulletin, lang) {
  const lines = ['ko', 'en', 'es'].flatMap(k => [...(bulletin?.[k]?.hymns || []), ...String(bulletin?.[k]?.raw || '').split('\n')]).map(l => l.trim());
  for (const L of [...new Set([lang, 'ko', 'en', 'es'])]) {
    const line = lines.find(l => TOPIC[L]?.test(l) && /[:：]/.test(l));
    const rest = line?.slice(line.search(/[:：]/) + 1).trim();
    if (!rest) continue;
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(rest);
    return m ? { scripture: m[1].trim(), title: m[2].trim() } : { scripture: '', title: rest };
  }
  return null;
}

/** 이번 주 설교 제목: 「말씀 주제」 줄 먼저, 없으면 소식지의 제목 칸 (칸 이름을 잘못 잡은 것은 뺌) */
export function sermonHeadline(bulletin, lang) {
  const topic = sermonTopic(bulletin, lang);
  if (topic) return topic.title;
  const title = String((bulletin?.[lang] || bulletin?.ko || bulletin?.en || bulletin?.es)?.sermonTitle || '').trim();
  return /^(preacher|sermon|title|dom|설교자?|설교 제목|predicador|serm[oó]n|t[ií]tulo)$/i.test(title) ? '' : title;
}

/** 오늘 걸쳐 있거나 다가오는 첫 일정 */
export function nextEvent(events, now) {
  const { on, next } = eventsAround(events, now);
  return [...on, ...next].find(e => !SUN_P.test(e.title.trim())) || null;
}

export function churchCard() {
  const c = churchOf(state.church);
  if (!c || !state.churchEvents || !hasChurchFeed(c.id)) return null;
  const now = today();
  // 줄 순서는 고정하고, 자료가 오는 대로 채웁니다 (없으면 그 줄은 숨김)
  const line = label => el('li', { hidden: true }, el('small', {}, t(label)), el('span', {}));
  const fill = (row, text) => { if (text) { row.lastChild.textContent = text; row.hidden = false; } };
  const sermon = line('bulletinSermon'), memory = line('mvTitle'), event = line('evTitle');
  const link = (href, ic, label) => el('a', { class: 'cf-open', href, target: '_blank', rel: 'noopener' }, icon(ic, 15), t(label), icon('right', 14));

  if (c.bulletin) loadBulletin(c).then(d => fill(sermon, sermonHeadline(d.bulletin, state.lang))).catch(() => {});
  if (c.memoryVerses) loadMemory(c).then(d => {
    const w = memoryWeek(d, now);
    if (w) fill(memory, memoryText(w.entry, state.lang).ref);
  }).catch(() => {});
  if (c.events) loadEvents(c).then(d => {
    const e = nextEvent(d.events || [], now);
    if (e) fill(event, `${md(e.start > now ? e.start : now)} · ${e.title}`);
  }).catch(() => {});

  return el('section', { class: 'card church-feed' },
    el('div', { class: 'cf-head' },
      el('span', { class: 'cf-badge' }, icon('church', 20)),
      el('div', { class: 'cf-name' }, el('h3', {}, c.name[state.lang]), el('small', {}, t('churchSub')))),
    el('ul', { class: 'cf-lines' }, sermon, memory, event),
    el('div', { class: 'cf-more' },
      c.bulletin ? link(`${c.bulletin.page}?lang=${state.lang}`, 'note', 'moreNews') : null,
      c.memoryApp ? link(`${c.memoryApp}?lang=${state.lang}`, 'bookmark', 'moreMemory') : null));
}
