// 이번 주 교회학교 공과 (미주 교회학교 school.jbchusa.org 의 공개 주간 공과)
// 앱에는 제목·영상 링크·공과 PDF 링크만 보여 주고, 내용은 원래 사이트(유튜브·구글 드라이브)에서 엽니다
import { el } from './dom.js';
import { icon } from './icons.js';
import { t } from './store.js';

const API = 'https://api.jbchusa.org/api/school/lesson?week=';
const DEPTS = ['kindergarten', 'elementary', 'youthgroup'];

/** 공과 사이트와 같은 주 번호: 주일에 시작하는 주, 1월 1일이 든 주가 1주 (16시간 늦춰 셈) */
export function lessonWeek(now = new Date()) {
  const d = new Date(now.getTime() - 16 * 3600e3);
  const y = d.getFullYear();
  const jan1 = new Date(y, 0, 1), start = new Date(y, 0, 1 - jan1.getDay()); // 1주의 주일
  const day0 = new Date(y, d.getMonth(), d.getDate());
  const next = new Date(y + 1, 0, 1); // 12월 끝 주가 다음 해 1주에 들면 1
  if (day0 >= new Date(y + 1, 0, 1 - next.getDay())) return 1;
  return Math.floor(Math.round((day0 - start) / 864e5) / 7) + 1;
}

const cache = {};
const load = w => cache[w] ||= fetch(API + w).then(r => (r.ok ? r.json() : null)).catch(() => (delete cache[w], null));

const DEPT_STYLE = { kindergarten: ['amber', 'sun'], elementary: ['green', 'sparkle'], youthgroup: ['purple', 'users'] };

export function schoolCard() {
  const week = lessonWeek();
  const box = el('section', { class: 'card school', hidden: true });
  load(week).then(data => {
    const rows = DEPTS.filter(k => data?.[k]?.title).map(k => {
      const l = data[k], [color, ic] = DEPT_STYLE[k];
      return el('article', { class: `sc-dept nb-${color}` },
        el('div', { class: 'sc-top' }, el('span', { class: 'sc-pill' }, icon(ic, 14), t('school_' + k))),
        el('b', { class: 'sc-title' }, l.title),
        el('div', { class: 'sc-acts' },
          l.sermon ? el('a', { class: 'sc-play', href: l.sermon, target: '_blank', rel: 'noopener' }, el('span', { class: 'sc-play-ic' }, icon('play', 12)), t('schoolVideo')) : null,
          ...(l.books || []).map(b => el('a', { class: 'sc-book', href: b.link, target: '_blank', rel: 'noopener' }, icon('note', 14), b.grade))));
    });
    if (!rows.length) return;
    box.replaceChildren(
      el('div', { class: 'cf-head' },
        el('span', { class: 'cf-badge sc-badge' }, icon('school', 20)),
        el('div', { class: 'cf-name' }, el('h3', {}, t('schoolTitle')), el('small', {}, t('schoolOrg'))),
        el('span', { class: 'sc-week' }, t('schoolWeek').replace('{n}', week))),
      el('div', { class: 'sc-list' }, ...rows),
      el('p', { class: 'sc-src' }, icon('link', 13), t('schoolSource')));
    box.hidden = false;
  });
  return box;
}
