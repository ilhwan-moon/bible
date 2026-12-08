// 오늘 화면의 「교회 일정·소식지」 카드: 설정에서 고른 교회에 일정(events)·소식지(bulletin)가 있을 때만
//  일정 = 교회 공개 구글 캘린더를 GitHub Actions 가 받아 둔 data/church/<id>-events.json
//  소식지 = 주일 소식지 앱(jungang-bulletin)의 이번 주 설교·암송·소식, 「소식지 열기」로 그 앱에서 전체 보기
import { CHURCHES } from './config.js';
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { addDays, today } from './plans.js';
import { parseRef } from './ref.js';
import { save, state, t } from './store.js';
import { memoryStreak, memoryText, memoryWeek } from './memory.js';

export const churchOf = id => CHURCHES.find(c => c.id === id);
export const hasChurchFeed = id => Boolean(churchOf(id)?.events || churchOf(id)?.bulletin || churchOf(id)?.sermons || churchOf(id)?.memoryVerses);

const cache = {};
const once = (key, make) => (cache[key] ||= make().catch(e => { delete cache[key]; throw e; }));
const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
const hour = () => Math.floor(Date.now() / 36e5);

export const loadEvents = c => once('ev:' + c.id + hour(), () => json(`${c.events}?h=${hour()}`));
export const loadSermons = c => once('yt:' + c.id + hour(), () => json(`${c.sermons}?h=${hour()}`));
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
const loc = () => LOCALE[state.lang] || 'en-US';
const dt = d => new Date(d + 'T12:00:00');
const md = d => dt(d).toLocaleDateString(loc(), { month: 'short', day: 'numeric' });
const wk = d => dt(d).toLocaleDateString(loc(), { weekday: 'short' });

/** 캘린더 「SUN-P EZRA」 = 그 주일 설교자 → 「주일 설교 · Ezra」 */
const nameCase = s => s.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
const sunPreacher = e => (/^SUN-?P\s+(.+)$/i.exec(e.title.trim()) || [])[1];

function eventItem(e, now) {
  const who = sunPreacher(e);
  const range = e.start !== e.end ? `${md(e.start)} – ${md(e.end)}` : null;
  const time = e.time ? `${e.time}${e.until && e.until !== e.time ? '–' + e.until : ''}` : null;
  const meta = [range && el('span', { class: 'ev-tag' }, icon('cal', 13), range),
    time && el('span', {}, icon('clock', 13), time),
    e.location && el('span', {}, icon('pin', 13), e.location)].filter(Boolean);
  return el('li', { class: 'ev-item' + (who ? ' sermon' : '') },
    who ? el('b', {}, icon('user', 15), `${t('evSunP')} · ${nameCase(who)}`) : el('b', {}, e.title),
    meta.length ? el('div', { class: 'ev-meta' }, ...meta) : null);
}

/** 이번 주일 말씀 영상: 8일 안의 주일 영상(없으면 가장 최근) — 그 날 다른 영상은 「같은 날」 */
export function pickSermon(videos, now) {
  const recent = videos.filter(v => v.date >= addDays(now, -8));
  const main = recent.find(v => v.sun) || videos[0];
  return main ? { main, same: videos.filter(v => v !== main && v.date === main.date), past: videos.filter(v => v.date !== main.date) } : null;
}
const thumb = (id, q = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${q}.jpg`;
const watch = id => `https://www.youtube.com/watch?v=${id}`;
/** 썸네일을 누르면 그 자리에서 재생 (유튜브 nocookie 플레이어), 「유튜브에서 보기」는 앱·새 창 */
function ytPlayer(v) {
  const frame = el('div', { class: 'yt-frame' },
    el('img', { src: thumb(v.id), alt: '', loading: 'lazy', decoding: 'async' }),
    el('span', { class: 'yt-play' }, icon('play', 26)));
  frame.onclick = () => frame.replaceChildren(el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`, title: v.title,
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' }));
  frame.setAttribute('role', 'button'); frame.tabIndex = 0; frame.setAttribute('aria-label', `${t('ytPlay')}: ${v.title}`);
  frame.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); frame.onclick(); } };
  return frame;
}
function sermonVideo(pick, box, topic) {
  const show = v => {
    box.replaceChildren(...[
      el('div', { class: 'yt-eyebrow' }, el('span', {}, icon('play', 14), t('ytTitle')), el('time', {}, (v.sun ? t('ytSun') + ' · ' : '') + md(v.date))),
      ytPlayer(v),
      el('div', { class: 'yt-meta' }, el('div', { class: 'yt-titles' },
        topic && v.date === pick.main.date ? el('b', { class: 'yt-sermon' }, topic.title) : null,
        topic && v.date === pick.main.date && topic.scripture ? el('small', { class: 'yt-ref' }, icon('book', 13), topic.scripture) : null,
        el(topic && v.date === pick.main.date ? 'span' : 'b', { class: 'yt-vtitle' }, v.title)),
        el('a', { class: 'yt-open', href: watch(v.id), target: '_blank', rel: 'noopener' }, t('ytOpen'), icon('right', 14))),
      ...(pick.same.length || pick.past.length ? [el('div', { class: 'yt-more' }, el('small', {}, t('ytMore')),
        el('div', { class: 'yt-list' }, ...[pick.main, ...pick.same, ...pick.past].filter(x => x !== v).slice(0, 6).map(x =>
          el('button', { type: 'button', class: 'yt-item', onclick: () => show(x) },
            el('img', { src: thumb(x.id, 'mqdefault'), alt: '', loading: 'lazy', decoding: 'async' }),
            el('span', {}, x.title), el('small', {}, md(x.date))))))] : [])]);
  };
  show(pick.main);
  box.hidden = false;
}

/** 이번 주 성구암송 (성구암송 앱과 같은 구절) — 가리고 외우기, 외웠어요(계정에 저장), 앱에서 열기 */
function memoryBox(c, data, now, go, box) {
  let off = 0, hide = false;
  const draw = () => {
    const w = memoryWeek(data, addDays(now, off * 7));
    if (!w) return;
    const m = memoryText(w.entry, state.lang), done = state.memorized[w.week], streak = memoryStreak(state.memorized, now);
    const mask = txt => txt.split(/(\s+)/).map(x => (/^\s*$/.test(x) ? x : el('span', { class: 'mv-w' }, [...x][0], el('i', {}, [...x].slice(1).join('')))));
    const text = el('div', { class: 'mv-text' + (hide ? ' hide' : ''), onclick: e => { const w2 = e.target.closest('.mv-w'); if (hide && w2) w2.classList.toggle('show'); } },
      ...m.verses.map(v => el('p', {}, el('sup', {}, v.n), ...(hide ? mask(v.text) : [v.text]))));
    const rel = off === 0 ? t('mvThisWeek') : off < 0 ? t('mvLastWeek') : t('mvNextWeek');
    box.replaceChildren(
      el('div', { class: 'mv-head' },
        el('span', { class: 'mv-eyebrow' }, icon('bookmark', 14), t('mvTitle')),
        el('div', { class: 'mv-nav' },
          el('button', { type: 'button', class: 'mv-arrow', 'aria-label': t('mvLastWeek'), onclick: () => { off--; draw(); } }, icon('left', 15)),
          el('span', { class: 'mv-when' + (off ? ' other' : '') }, rel),
          el('button', { type: 'button', class: 'mv-arrow', 'aria-label': t('mvNextWeek'), onclick: () => { off++; draw(); } }, icon('right', 15)))),
      el('div', { class: 'mv-refrow' }, refChip(m.ref, go, 'mv-ref'), m.theme ? el('span', { class: 'mv-theme' }, m.theme) : null),
      text,
      el('div', { class: 'mv-actions' },
        el('button', { type: 'button', class: 'mv-btn' + (hide ? ' on' : ''), 'aria-pressed': String(hide), onclick: () => { hide = !hide; draw(); } }, icon(hide ? 'eye' : 'eyeOff', 15), t(hide ? 'mvShow' : 'mvHide')),
        el('button', { type: 'button', class: 'mv-btn done' + (done ? ' on' : ''), 'aria-pressed': String(Boolean(done)), onclick: () => {
          if (done) delete state.memorized[w.week]; else state.memorized = { ...state.memorized, [w.week]: today() };
          save(); draw();
        } }, icon('check', 15, 2.4), t(done ? 'mvDone' : 'mvMark')),
        c.memoryApp ? el('a', { class: 'mv-app', href: `${c.memoryApp}?lang=${state.lang}#${w.week}`, target: '_blank', rel: 'noopener' }, t('mvApp'), icon('right', 14)) : null),
      ...(streak ? [el('small', { class: 'mv-streak' }, icon('flame', 13), t('mvStreak').replace('{n}', streak))] : []));
  };
  draw();
  box.hidden = false;
}

/** 소식지(주보 앱)의 그 칸으로 바로: #sec-sermon·#sec-news·#sec-schedule·#sec-serve·#sec-prayer */
const bulletinAt = (c, sec) => `${c.bulletin.page}?lang=${state.lang}${sec ? '#sec-' + sec : ''}`;
const BL_SECS = [['news', 'bell', 'blNews'], ['schedule', 'cal', 'blSchedule'], ['serve', 'hand', 'blServe'], ['prayer', 'pray', 'blPrayer']];
/** 「일정·광고·봉사·기도제목은 소식지에서 자세히」 안내 + 칸 바로가기 */
function bulletinGuide(c) {
  return el('div', { class: 'bl-guide' },
    el('p', {}, icon('note', 16), el('span', {}, t('blGuide'))),
    el('div', { class: 'bl-jump' }, ...BL_SECS.map(([sec, ic, k]) =>
      el('a', { href: bulletinAt(c, sec), target: '_blank', rel: 'noopener' }, icon(ic, 15), t(k)))));
}

/** 날짜 하나 = 왼쪽 날짜 칸 + 그날 일정들 */
function dayGroup(day, list, now) {
  const rel = day === now ? t('evToday') : day === addDays(now, 1) ? t('evTomorrow') : null;
  return el('li', { class: 'ev-day' + (day === now ? ' today' : '') },
    el('div', { class: 'ev-tile' }, el('small', {}, wk(day)), el('b', {}, String(dt(day).getDate()))),
    el('div', { class: 'ev-body' },
      rel ? el('span', { class: 'ev-rel' }, rel) : null,
      el('ul', { class: 'ev-items' }, ...[...list].sort((a, b) => !!sunPreacher(b) - !!sunPreacher(a)).map(e => eventItem(e, now)))));
}

/** 「요한복음 5:39」 같은 글 → 누르면 그 말씀으로 가는 칩 (못 읽으면 글만) */
function refChip(text, go, cls = 'chip') {
  const [ref] = parseRef(String(text).split(/[;,]/)[0].replace(/\s*[-~–]\s*\d+\s*절?\s*$/, ''));
  return ref?.chapter ? el('button', { type: 'button', class: cls, onclick: () => go({ ...ref, verse: ref.verse || null }) }, icon('book', 15), el('span', {}, text), icon('right', 14)) : el('span', { class: cls + ' plain' }, text);
}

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

/** 소식지에서 이번 주 언어에 맞는 판 (없으면 있는 것) */
const pick = b => b?.[state.lang] || b?.ko || b?.en || b?.es || null;
const HYMN = { ko: /찬송가|찬송\s*\d/, en: /hymn/i, es: /himno/i };
const hymnOf = b => (b.hymns || []).map(h => h.trim()).filter(h => h && !h.startsWith('※'))
  .sort((x, y) => (HYMN[state.lang]?.test(y) || 0) - (HYMN[state.lang]?.test(x) || 0))[0];

export function churchCard(go) {
  const c = churchOf(state.church);
  if (!c || !state.churchEvents || !hasChurchFeed(c.id)) return null;
  const now = today();
  const evBox = el('div', { class: 'ev-box' }, el('div', { class: 'ev-skel' }, el('i'), el('i'), el('i')));
  const blBox = el('div', { class: 'bl-box', hidden: true });
  const ytBox = el('div', { class: 'yt-box', hidden: true });
  const mvBox = el('div', { class: 'mv-box', hidden: true });
  const box = el('section', { class: 'card church-feed' },
    el('div', { class: 'cf-head' },
      el('span', { class: 'cf-badge' }, icon('church', 20)),
      el('div', { class: 'cf-name' }, el('h3', {}, c.name[state.lang]), el('small', {}, t('churchSub'))),
      c.bulletin ? el('a', { class: 'cf-open', href: `${c.bulletin.page}?lang=${state.lang}`, target: '_blank', rel: 'noopener' }, icon('note', 15), t('bulletinOpen')) : null),
    ytBox, blBox, mvBox, evBox, c.bulletin ? bulletinGuide(c) : null);

  const mem = c.memoryVerses ? loadMemory(c).then(d => (memoryWeek(d, now) ? d : null)).catch(() => null) : Promise.resolve(null);
  mem.then(d => d && memoryBox(c, d, now, go, mvBox));

  if (c.sermons) loadSermons(c).then(async d => {
    const p = pickSermon(d.videos || [], now);
    if (!p) return;
    const bl = c.bulletin ? await loadBulletin(c).catch(() => null) : null;
    const tp = bl?.bulletin?.date === p.main.date ? sermonTopic(bl.bulletin, state.lang) : null;
    sermonVideo(p, ytBox, tp);
  }).catch(() => {});

  const evs = c.events ? loadEvents(c).then(d => d.events || []) : Promise.resolve(null);
  evs.then(all => {
    if (!all) return evBox.remove();
    const { on, next } = eventsAround(all, now);
    const days = new Map();
    for (const e of [...on.map(e => [now, e]), ...next.map(e => [e.start, e])]) days.set(e[0], [...(days.get(e[0]) || []), e[1]]);
    const groups = [...days].map(([d, l]) => dayGroup(d, l, now));
    if (!groups.length) return evBox.replaceChildren(el('p', { class: 'ev-empty' }, icon('cal', 18), t('evNone')));
    const SHOW = 4;
    const list = el('ol', { class: 'ev-days' }, ...groups.slice(0, SHOW));
    const more = groups.length > SHOW ? el('button', { type: 'button', class: 'ev-more', onclick: () => { list.append(...groups.slice(SHOW)); more.remove(); } },
      t('evMore').replace('{n}', groups.length - SHOW), icon('down', 14)) : null;
    evBox.replaceChildren(el('div', { class: 'cf-sec' }, icon('cal', 15), t('evTitle'),
      c.bulletin ? el('a', { class: 'cf-sec-more', href: bulletinAt(c, 'schedule'), target: '_blank', rel: 'noopener' }, t('blMore'), icon('right', 13)) : null), list, ...(more ? [more] : []));
  }).catch(() => { evBox.replaceChildren(el('p', { class: 'ev-empty' }, t('evFail'))); });

  if (c.bulletin) loadBulletin(c).then(async d => {
    const b = { ...pick(d.bulletin) };
    // 소식지 글 뽑기가 칸 이름(Preacher 등)을 제목으로 잘못 잡은 주가 있어 걸러 냅니다
    if (/^(preacher|sermon|title|dom|설교자?|설교 제목|predicador|serm[oó]n|t[ií]tulo)$/i.test((b.sermonTitle || '').trim())) b.sermonTitle = '';
    // 「말씀 주제」 줄이 있으면 그것이 이번 주 설교 제목·본문입니다 (소식지 글 뽑기의 scripture 칸은 암송 구절을 잡는 주가 있음)
    const tp = sermonTopic(d.bulletin, state.lang);
    if (tp) { b.sermonTitle = tp.title; if (tp.scripture) b.scripture = tp.scripture; }
    if (!b.sermonTitle && !b.scripture) return;
    const day = d.bulletin.date || '';
    // 설교자가 비면 교회 캘린더의 그 주일 「SUN-P …」에서 찾습니다
    if (!b.preacher && day) {
      const sp = (await evs.catch(() => null) || []).find(e => e.start === day && sunPreacher(e));
      if (sp) b.preacher = nameCase(sunPreacher(sp));
    }
    const hymn = hymnOf(b);
    if (await mem) b.memoryVerseRef = '';
    blBox.replaceChildren(...[
      el('div', { class: 'bl-eyebrow' }, el('span', {}, icon('sparkle', 14), t('bulletinSermon')), day ? el('time', {}, md(day)) : null),
      b.sermonTitle ? el('b', { class: 'bl-title' }, b.sermonTitle) : null,
      b.preacher ? el('div', { class: 'bl-preacher' }, icon('user', 15), b.preacher) : null,
      b.scripture ? refChip(b.scripture, go, 'bl-verse') : null,
      (b.memoryVerseRef || hymn) ? el('div', { class: 'bl-rows' },
        b.memoryVerseRef ? el('div', { class: 'bl-row' }, icon('bookmark', 16), el('small', {}, t('bulletinMemory')), refChip(b.memoryVerseRef, go, 'bl-link')) : null,
        hymn ? el('div', { class: 'bl-row' }, icon('music', 16), el('small', {}, t('bulletinHymn')), el('span', { class: 'bl-hymn' }, hymn)) : null) : null].filter(Boolean));
    blBox.hidden = false;
  }).catch(() => {});
  return box;
}
