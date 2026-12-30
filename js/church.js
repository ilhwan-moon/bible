// 오늘 화면의 「교회 소식」 카드: 설교·암송·다음 일정 제목 세 줄 + 말씀 영상 2개, 자세한 것은 주보 앱·성구암송 앱에서 (이 앱의 중심은 성경 읽기)
//  일정 = 교회 공개 구글 캘린더를 GitHub Actions 가 받아 둔 data/church/<id>-events.json
//  설교 제목 = 주일 소식지 앱(jungang-bulletin), 암송 = 말씀은 보이지 않고 성구암송 앱 링크만 (내 교회 것으로 열림)
//  영상 = 교회 유튜브를 GitHub Actions 가 받아 둔 data/church/<id>-sermons.json
import { CHURCHES } from './config.js';
import { el } from './dom.js';
import { icon } from './icons.js';
import { addDays, today } from './plans.js';
import { sharedChurch, sharedLang, state, t } from './store.js';

export const churchOf = id => CHURCHES.find(c => c.id === id);
export const hasChurchFeed = id => Boolean(churchOf(id)?.events || churchOf(id)?.bulletin || churchOf(id)?.memoryVerses);

const cache = {};
const once = (key, make) => (cache[key] ||= make().catch(e => { delete cache[key]; throw e; }));
const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const hour = () => Math.floor(Date.now() / 36e5);

export const loadEvents = c => once('ev:' + c.id + hour(), () => json(`${c.events}?h=${hour()}`));
export const loadSermons = c => once('yt:' + c.id + hour(), () => json(`${c.sermons}?h=${hour()}`));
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

/** 보여 줄 말씀 영상 2개: 8일 안의 주일 설교 먼저(없으면 가장 최근), 그다음 최신 영상.
 *  같은 설교가 이틀 안에 다시 올라오면 하나로: 나중에 올린 영상을 쓰고 날짜는 처음 올린 날 */
export function pickSermons(videos, now) {
  const key = v => v.title.replace(/\s*[-–—]\s*(pastor|p\.|목사|전도사)[^-–—]*$/i, '').trim().toLowerCase();
  const list = [];
  for (const v of videos) { // 새것부터
    const same = list.find(x => key(x) === key(v) && addDays(v.date, 2) >= x.date);
    if (same) { same.date = v.date; same.sun ||= v.sun; } else list.push({ ...v });
  }
  const main = list.find(v => v.sun && v.date >= addDays(now, -8)) || list[0];
  return main ? [main, ...list.filter(v => v !== main).slice(0, 1)] : [];
}

const thumb = (id, q) => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
/** 큰 썸네일은 누르면 그 자리에서 재생, 작은 줄을 누르면 위로 올라가 바로 재생 */
function sermonVideos(videos, box) {
  const show = (v, playing) => {
    const frame = el('div', { class: 'yt-frame' });
    const play = () => {
      frame.replaceChildren(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`, title: v.title,
        allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' }));
      for (const a of ['role', 'tabindex', 'aria-label']) frame.removeAttribute(a);
      frame.onclick = frame.onkeydown = null;
    };
    if (playing) play();
    else {
      frame.append(el('img', { src: thumb(v.id, 'hqdefault'), alt: '', loading: 'lazy', decoding: 'async' }), el('span', { class: 'yt-play' }, icon('play', 26)));
      frame.setAttribute('role', 'button'); frame.tabIndex = 0; frame.setAttribute('aria-label', `${t('ytPlay')}: ${v.title}`);
      frame.onclick = play;
      frame.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } };
    }
    box.replaceChildren(
      el('div', { class: 'yt-eyebrow' }, el('span', {}, icon('play', 14), t('ytTitle')), el('time', {}, md(v.date))),
      frame,
      el('div', { class: 'yt-meta' }, el('div', { class: 'yt-titles' }, el('b', {}, v.title)),
        el('a', { class: 'yt-open', href: `https://www.youtube.com/watch?v=${v.id}`, target: '_blank', rel: 'noopener' }, t('ytOpen'), icon('right', 14))),
      ...videos.filter(x => x !== v).map(x => el('button', { type: 'button', class: 'yt-next', onclick: () => show(x, true) },
        el('img', { src: thumb(x.id, 'mqdefault'), alt: '', loading: 'lazy', decoding: 'async' }),
        el('span', {}, el('b', {}, x.title), el('small', {}, md(x.date))))));
  };
  show(videos[0]);
  box.hidden = false;
}

/** 소식지·성구암송 앱을 이 카드의 교회로 여는 주소. 처음 값(LA)이고 소식지에서 정한 교회도 없으면 적지 않습니다 (적으면 소식지에 LA 가 내 교회로 남음) */
export function churchLink(base, c) {
  const lang = c.zh && state.lang === 'en' && sharedLang() === 'zh' ? 'zh' : state.lang; // 이 앱 화면에는 중국어가 없어 영어로 보는 사람
  return `${base}?${c.id !== 'lacc' || state.churchSet || sharedChurch() ? `church=${c.id}&` : ''}lang=${lang}`;
}

/** 처음 값(LA)으로 쓰고 있는데 소식지에서 정한 내 교회가 다르면 그 교회. 한 번 고르면 다시 묻지 않습니다 */
export function churchToAsk() {
  const id = sharedChurch();
  return state.church === 'lacc' && !state.churchSet && id && id !== 'lacc' && ![...state.plans.map(p => p.id), ...Object.keys(state.planGone)].some(k => k.endsWith('church:lacc')) ? churchOf(id) : null;
}

/** pickChurch(id): 설정에서 고른 것과 같게 저장 */
export function churchCard(pickChurch) {
  const c = churchOf(state.church);
  if (!c || !state.churchEvents || !hasChurchFeed(c.id)) return null;
  const now = today(), other = pickChurch && churchToAsk();
  // 줄 순서는 고정하고, 자료가 오는 대로 채웁니다 (없으면 그 줄은 숨김)
  const line = label => el('li', { hidden: true }, el('small', {}, t(label)), el('span', {}));
  const fill = (row, text) => { if (text) { row.lastChild.textContent = text; row.hidden = false; } };
  const sermon = line('bulletinSermon'), event = line('evTitle');
  const link = (href, ic, label) => el('a', { class: 'cf-open', href, target: '_blank', rel: 'noopener' }, icon(ic, 15), t(label), icon('right', 14));

  const videos = el('div', { class: 'yt-box', hidden: true });
  if (c.sermons) loadSermons(c).then(d => {
    const list = pickSermons(d.videos || [], now);
    if (list.length) sermonVideos(list, videos);
  }).catch(() => {});

  if (c.bulletin?.api) loadBulletin(c).then(d => fill(sermon, sermonHeadline(d.bulletin, state.lang))).catch(() => {});
  if (c.events) loadEvents(c).then(d => {
    const e = nextEvent(d.events || [], now);
    if (e) fill(event, `${md(e.start > now ? e.start : now)} · ${e.title}`);
  }).catch(() => {});

  return el('section', { class: 'card church-feed' },
    el('div', { class: 'cf-head' },
      el('span', { class: 'cf-badge' }, icon('church', 20)),
      el('div', { class: 'cf-name' }, el('h3', {}, c.name[state.lang]), el('small', {}, t('churchSub')))),
    other ? el('div', { class: 'cf-ask' }, el('p', {}, t('churchAsk').replace('{church}', other.name[state.lang])),
      el('div', { class: 'cf-more' }, [other, c].map(x => el('button', { type: 'button', class: 'cf-open', onclick: () => pickChurch(x.id) }, x.name[state.lang])))) : null,
    el('ul', { class: 'cf-lines' }, sermon, event),
    videos,
    el('div', { class: 'cf-more' },
      c.bulletin ? link(churchLink(c.bulletin.page, c), 'note', 'moreNews') : null,
      c.memoryApp ? link(churchLink(c.memoryApp, c), 'bookmark', 'moreMemory') : null));
}
