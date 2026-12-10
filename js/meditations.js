// 단상은 제목·날짜만 보여 주고, 본문은 출처에서 읽습니다.
import { $, el } from './dom.js';

const remote = 'https://raw.githubusercontent.com/ilhwan-moon/bible/meditations-feed/data/meditations.json';
const list = 'https://jbch.org/ko/mcontent/list.php?cId=437';
const get = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

export async function renderMeditations() {
  const box = $('meditations');
  if (!box) return;
  let data;
  try { data = await get(`${remote}?day=${new Date().toISOString().slice(0, 10)}`); }
  catch { try { data = await get('data/meditations.json'); } catch { data = { items: [] }; } }
  const items = (data.items || []).filter(x => /^\d+$/.test(x.id) && /^\d{4}-\d{2}-\d{2}$/.test(x.date)).slice(0, 4);
  box.replaceChildren(
    el('div', { class: 'card-head' }, el('h3', {}, '단상'), el('a', { href: list, target: '_blank', rel: 'noopener' }, '전체 보기 ↗')),
    ...items.map(x => el('a', { class: 'meditation-item', href: `https://jbch.org/ko/mcontent/view.php?bbsUid=${x.id}&cId=437`, target: '_blank', rel: 'noopener' },
      el('span', {}, x.title), el('small', {}, x.date.replaceAll('-', '.')))),
    el('p', { class: 'small' }, '생명의말씀선교회 · 원문 사이트에서 읽기')
  );
  box.hidden = false;
}
