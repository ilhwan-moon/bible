// 이 장 관련 말씀: 생명의말씀선교회 설교 중 본문이 이 장인 것 (data/sermons/b{권}.json, scripts/sermons/collect.mjs 가 만듦)
// 영상은 유튜브 링크로만 엽니다 (내려받기·복사 없음)
import { BOOKS } from './books.js';
import { $, el } from './dom.js';
import { icon } from './icons.js';
import { bookName, t } from './store.js';

const cache = {};
const load = b => cache[b] ||= fetch(`data/sermons/b${b}.json`).then(r => (r.ok ? r.json() : { s: [] })).then(j => j.s, () => (delete cache[b], []));
// 구글 드라이브에 올린 MP3 말씀 (data/sermons/audio.json). 이 장에 맞는 것을 맨 위에 보여 준다.
let audioAll;
const loadAudio = () => audioAll ||= fetch('data/sermons/audio.json').then(r => (r.ok ? r.json() : { s: [] })).then(j => j.s, () => (audioAll = null, []));
const SHOW = 3;
let open = false, last = '';

/** 이 장을 본문으로 한 설교 → { chapter: [...], book: [...] } (book: 권 전체 개요) */
export function pick(list, book, chapter) {
  const max = BOOKS[book][3];
  const chapterHits = [], bookHits = [];
  for (const s of list) {
    const rs = s.refs.filter(r => r[0] === book && r[1] <= chapter && chapter <= r[2]);
    if (!rs.length) continue;
    const whole = rs.every(r => r[1] === 1 && r[2] === max && !r[3] && max > 1);
    (whole ? bookHits : chapterHits).push({ ...s, v: rs.find(r => r[3])?.[3] || 0 });
  }
  return { chapter: chapterHits, book: bookHits };
}

const kindName = k => t('sermonKind_' + k) || '';
const ytUrl = id => `https://www.youtube.com/watch?v=${id}`;
const jbchUrl = s => `https://www.jbch.org/ko/sermon/view.php?psId=${s.id}&cId=${s.cat}`;
const driveUrl = id => `https://drive.google.com/file/d/${id}/view`;

function row(s) {
  const href = s.gd ? driveUrl(s.gd) : s.yt ? ytUrl(s.yt) : jbchUrl(s);
  return el('a', { class: 'sermon' + (s.gd ? ' audio' : ''), href, target: '_blank', rel: 'noopener' },
    el('span', { class: 'thumb', style: s.yt ? `background-image:url(https://i.ytimg.com/vi/${s.yt}/mqdefault.jpg)` : '' },
      s.gd ? el('span', { class: 'audio-mark' }, icon('music', 26, 1.8)) : null, el('i', {}, icon(s.gd ? 'play' : 'right', 14, 2.2))),
    el('span', { class: 'info' },
      el('b', {}, s.t),
      el('small', {}, [s.r, s.by].filter(Boolean).join(' · ')),
      el('small', { class: 'when' }, [kindName(s.k), (s.d || '').replace(/-/g, '.')].filter(Boolean).join(' · '))));
}

export async function renderSermons(book, chapter) {
  const box = $('sermons');
  if (!box) return;
  const key = `${book}:${chapter}`;
  if (key !== last) open = false;
  last = key;
  const [list, audio] = await Promise.all([load(book), loadAudio()]);
  if (last !== key) return;
  const { chapter: found, book: overview } = pick(list, book, chapter);
  const hits = [...pick(audio, book, chapter).chapter, ...found];
  if (!hits.length && !overview.length) { box.hidden = true; box.replaceChildren(); return; }
  const shown = open ? hits : hits.slice(0, SHOW);
  box.hidden = false;
  box.replaceChildren(...[
    el('div', { class: 'card-head' }, el('h3', {}, icon('church', 18), t('sermonsTitle')), el('small', {}, hits.length ? t('sermonsCount').replace('{n}', hits.length) : '')),
    ...shown.map(row),
    hits.length > SHOW ? el('button', { type: 'button', class: 'link more', onclick: () => { open = !open; renderSermons(book, chapter); } },
      open ? t('sermonsLess') : t('sermonsMore').replace('{n}', hits.length - SHOW)) : null,
    overview.length ? el('div', { class: 'sermon-book' }, el('small', { class: 'label' }, t('sermonsBook').replace('{b}', bookName(book))), ...overview.slice(0, 2).map(row)) : null,
    el('p', { class: 'small src' }, t('sermonsSource'))].filter(Boolean));
}
