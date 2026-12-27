import { BOOKS } from './books.js';
import { VERSIONS } from './data.js';

/** 외부 앱이 지정한 장·절만 수락한다. 잘못된 주소는 저장된 읽기 위치를 유지한다. */
export function passageFromSearch(search) {
  const q = new URLSearchParams(search);
  if (!q.has('book') || !q.has('chapter')) return null;
  const book = Number(q.get('book'));
  const chapter = Number(q.get('chapter'));
  const verse = q.has('verse') ? Number(q.get('verse')) : 1;
  if (!Number.isInteger(book) || !Number.isInteger(chapter) || !Number.isInteger(verse)) return null;
  if (!BOOKS[book] || chapter < 1 || chapter > BOOKS[book][3] || verse < 1 || verse > 200) return null;
  return { book, chapter, verse };
}

/** 링크가 함께 보낸 번역(&version=cuv). 이 앱에 없는 번역이면 null. */
export function versionFromSearch(search) {
  const v = new URLSearchParams(search).get('version');
  return v && Object.hasOwn(VERSIONS, v) ? v : null;
}
