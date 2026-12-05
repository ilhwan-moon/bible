// 읽기표 차트 (SVG). 색은 테마 변수(--accent, --muted, --line)를 따릅니다.
import { BOOKS, genre } from './books.js';
import { el } from './dom.js';
import { addDays, daysBetween, weekday } from './plans.js';

const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) node.setAttribute(k, v);
  node.append(...children.flat(Infinity).filter(Boolean));
  return node;
}
const text = (s, attrs) => { const n = svg('text', attrs); n.textContent = s; return n; };
const title = s => { const n = svg('title'); n.textContent = s; return n; };

/** 계획 대비 실제 누적선. planned/actual = [[날짜, 누적]] */
export function lineChart({ planned, actual, total, now }, labels) {
  const W = 640, H = 190, L = 40, R = 12, T = 12, B = 26;
  const days = Math.max(1, planned.length - 1);
  const x = d => L + (daysBetween(planned[0][0], d) / days) * (W - L - R);
  const y = n => T + (1 - n / Math.max(1, total)) * (H - T - B);
  const path = pts => pts.map(([d, n], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)},${y(n).toFixed(1)}`).join('');
  const grid = [0, 0.5, 1].map(f => [svg('line', { x1: L, x2: W - R, y1: y(total * f), y2: y(total * f), class: 'grid-line' }), text(String(Math.round(total * f)), { x: L - 6, y: y(total * f) + 4, 'text-anchor': 'end', class: 'axis' })]);
  const nowX = now >= planned[0][0] && now <= planned.at(-1)[0] ? x(now) : null;
  return el('figure', { class: 'chart' },
    svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${labels.plan} ${planned.at(-1)[1]}, ${labels.actual} ${actual.at(-1)?.[1] || 0}` },
      grid,
      nowX && svg('line', { x1: nowX, x2: nowX, y1: T, y2: H - B, class: 'now-line' }),
      svg('path', { d: path(planned), class: 'plan-line' }),
      actual.length && svg('path', { d: path(actual), class: 'actual-line' }),
      text(planned[0][0].slice(5).replace('-', '/'), { x: L, y: H - 6, class: 'axis' }),
      text(planned.at(-1)[0].slice(5).replace('-', '/'), { x: W - R, y: H - 6, 'text-anchor': 'end', class: 'axis' })),
    el('figcaption', { class: 'legend small' }, el('span', { class: 'key plan' }, labels.plan), el('span', { class: 'key actual' }, labels.actual)));
}

/** 달력 히트맵: 그해 1월 1일부터 주(일~토) 단위 칸 */
export function heatmap(year, counts, now, label) {
  const first = `${year}-01-01`, last = `${year}-12-31`;
  const start = addDays(first, -weekday(first));
  const S = 12, G = 2, top = 4;
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
  const cells = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const i = daysBetween(start, d), n = counts[d] || 0;
    const level = n ? Math.min(4, n) : 0;
    cells.push(svg('rect', { x: Math.floor(i / 7) * (S + G), y: top + (i % 7) * (S + G), width: S, height: S, rx: 2, class: `heat h${level}${d === now ? ' today' : ''}` }, title(`${d} · ${label.replace('{n}', n)}`)));
  }
  return el('figure', { class: 'chart scroll' }, svg('svg', { viewBox: `0 0 ${weeks * (S + G)} ${top + 7 * (S + G)}`, width: weeks * (S + G), role: 'img', 'aria-label': year }, cells));
}

/** 66권 지도: 권마다 칸 하나, 읽은 비율만큼 채움 */
export function bookGrid(ratios, names, onPick) {
  return el('div', { class: 'book-map' }, BOOKS.map((b, i) => {
    const pct = Math.round(ratios[i] * 100);
    return el('button', { type: 'button', class: 'g-' + genre(i), style: `--fill:${pct}%`, title: `${names[i]} ${pct}%`, 'aria-label': `${names[i]} ${pct}%`, onclick: () => onPick(i) }, el('span', {}, names[i]));
  }));
}
