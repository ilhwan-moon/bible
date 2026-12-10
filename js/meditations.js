// 오늘 화면의 단상 카드. 사진은 원본 사이트에서 표시하고 본문은 출처에서 읽습니다.
import { el } from './dom.js';

const remote = 'https://raw.githubusercontent.com/ilhwan-moon/bible/meditations-feed/data/meditations.json';
const list = 'https://jbch.org/ko/mcontent/list.php?cId=437';
const get = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

let loaded;
const load = () => loaded ||= get(`${remote}?day=${new Date().toISOString().slice(0, 10)}`)
  .catch(() => get('data/meditations.json'));

export function meditationsCard() {
  const grid = el('div', { class: 'meditation-grid' }, el('p', { class: 'small' }, '불러오는 중…'));
  const box = el('section', { class: 'card meditations' },
    el('div', { class: 'card-head' }, el('h3', {}, '단상'), el('a', { href: list, target: '_blank', rel: 'noopener' }, '전체 보기 ↗')),
    grid,
    el('p', { class: 'small meditation-source' }, '생명의말씀선교회 · 누르면 원문 열기'));
  load().then(data => {
    const items = (data.items || []).filter(x => /^\d+$/.test(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(x.date)).slice(0, 4);
    if (!items.length) throw new Error('단상 없음');
    grid.replaceChildren(...items.map(x => {
      const image = /^https:\/\/common\.jbch\.org\//.test(x.image || '') ? x.image : '';
      return el('a', { class: 'meditation-card', href: `https://jbch.org/ko/mcontent/view.php?bbsUid=${x.id}&cId=437`, target: '_blank', rel: 'noopener' },
        image ? el('img', { src: image, alt: '', loading: 'eager', decoding: 'async' }) : el('span', { class: 'meditation-image-empty' }),
        el('span', { class: 'meditation-card-body' }, el('b', {}, x.title), el('small', {}, x.date.replaceAll('-', '.'))));
    }));
  }).catch(() => { grid.replaceChildren(el('a', { href: list, target: '_blank', rel: 'noopener' }, '단상 원본 사이트에서 보기 ↗')); });
  return box;
}
