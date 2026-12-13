// 오늘 화면의 「이번 주 암송」 카드: 구절 본문을 크게 보여 주고, 가리고 외우기·외웠어요·지난 주 넘겨 보기를 한 곳에서.
//  자료·주 계산은 성구암송 앱과 같음(memory.js). 구절 이름은 글자만 보여 주고 성경 본문으로 연결하지 않는다.
import { el } from './dom.js';
import { icon } from './icons.js';
import { addDays, today } from './plans.js';
import { save, state, t } from './store.js';
import { memoryStreak, memoryText, memoryWeek } from './memory.js';

const WEEKS = 8; // 최근 몇 주의 외움 기록을 점으로 보일지

/** 첫 글자만 남기고 가림: 눌러서 그 낱말만 보기 */
const mask = txt => txt.split(/(\s+)/).map(x => (/^\s*$/.test(x) ? x : el('span', { class: 'mv-w' }, [...x][0], el('i', {}, [...x].slice(1).join('')))));

export function memoryBox(c, data, now, box) {
  let off = 0, hide = false;
  const draw = () => {
    const w = memoryWeek(data, addDays(now, off * 7));
    if (!w) return;
    const m = memoryText(w.entry, state.lang), done = state.memorized[w.week], streak = memoryStreak(state.memorized, now);
    const thisWeek = memoryWeek(data, now).week;
    const text = el('div', { class: 'mv-text' + (hide ? ' hide' : ''), onclick: e => { const x = e.target.closest('.mv-w'); if (hide && x) x.classList.toggle('show'); } },
      ...m.verses.map(v => el('p', {}, el('sup', {}, v.n), ...(hide ? mask(v.text) : [v.text]))));
    const rel = off === 0 ? t('mvThisWeek') : off < 0 ? t('mvLastWeek') : t('mvNextWeek');
    const dots = Array.from({ length: WEEKS }, (_, i) => {
      const wk = addDays(thisWeek, -7 * (WEEKS - 1 - i));
      return el('i', { class: 'mv-dot' + (state.memorized[wk] ? ' on' : '') + (wk === w.week ? ' cur' : '') });
    });
    box.replaceChildren(
      el('div', { class: 'mv-head' },
        el('span', { class: 'mv-eyebrow' }, icon('bookmark', 14), t('mvTitle')),
        el('div', { class: 'mv-nav' },
          el('button', { type: 'button', class: 'mv-arrow', 'aria-label': t('mvLastWeek'), onclick: () => { off--; draw(); } }, icon('left', 15)),
          el('span', { class: 'mv-when' + (off ? ' other' : '') }, rel),
          el('button', { type: 'button', class: 'mv-arrow', 'aria-label': t('mvNextWeek'), onclick: () => { off++; draw(); } }, icon('right', 15)))),
      el('div', { class: 'mv-refrow' }, el('b', { class: 'mv-ref plain' }, m.ref), m.theme ? el('span', { class: 'mv-theme' }, m.theme) : null),
      text,
      el('div', { class: 'mv-actions' },
        el('button', { type: 'button', class: 'mv-btn' + (hide ? ' on' : ''), 'aria-pressed': String(hide), onclick: () => { hide = !hide; draw(); } }, icon(hide ? 'eye' : 'eyeOff', 15), t(hide ? 'mvShow' : 'mvHide')),
        el('button', { type: 'button', class: 'mv-btn done' + (done ? ' on' : ''), 'aria-pressed': String(Boolean(done)), onclick: () => {
          if (done) { const { [w.week]: _, ...rest } = state.memorized; state.memorized = rest; } else state.memorized = { ...state.memorized, [w.week]: today() };
          save(); draw();
        } }, icon('check', 15, 2.4), t(done ? 'mvDone' : 'mvMark'))),
      el('div', { class: 'mv-foot' },
        el('span', { class: 'mv-dots', 'aria-hidden': 'true' }, ...dots),
        streak ? el('small', { class: 'mv-streak' }, icon('flame', 13), t('mvStreak').replace('{n}', streak)) : null,
        c.memoryApp ? el('a', { class: 'mv-app', href: `${c.memoryApp}?lang=${state.lang}#${w.week}`, target: '_blank', rel: 'noopener' }, t('mvApp'), icon('right', 14)) : null));
  };
  draw();
  box.hidden = false;
}
