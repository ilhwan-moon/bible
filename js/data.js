// 성경 본문: 저장소의 data/<번역>/<책>.json. 한 번 받으면 기기에 저장해 오프라인에서도 읽고 검색합니다.
export const VERSIONS = {
  krv: { lang: 'ko', short: '개역한글', name: '성경전서 개역한글판 (1961) · 대한성서공회' },
  kjv: { lang: 'en', short: 'KJV', name: 'King James Version' },
  web: { lang: 'en', short: 'WEB', name: 'World English Bible' },
  rvr: { lang: 'es', short: 'RV1909', name: 'Reina-Valera 1909' },
  cuv: { lang: 'zh-Hans', short: '和合本', name: '和合本 (Chinese Union Version, 1919)' },
};
export const DEFAULT_VERSION = { ko: 'krv', en: 'web', es: 'rvr' };
export const EXTERNAL = [{ id: 'NKJV' }, { id: 'RVR1960' }];

const CACHE = 'bible-data-v1'; // 본문 파일을 바꾸면 번호를 올립니다 (sw.js 의 DATA 도 함께)
const memory = new Map();

async function request(url) {
  const cache = 'caches' in self ? await caches.open(CACHE).catch(() => null) : null;
  const hit = cache && await cache.match(url);
  if (hit) return hit.json();
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  if (cache) await cache.put(url, res.clone()).catch(() => {});
  return res.json();
}

/** 오늘의 말씀에 쓸 번역 하나: 설정에서 고른 언어의 번역 (고른 번역 중에 있으면 그것, 없으면 그 언어의 기본 번역) */
export const verseVersion = (versions, lang) => versions.find(v => VERSIONS[v]?.lang === lang) || DEFAULT_VERSION[lang];

/** 언어를 바꿀 때: 본문이 이전 언어의 기본 번역이면 새 기본 번역으로. 나란히 보던 번역 수는 그대로 둡니다. */
export function switchVersions(versions, from, to) {
  const [main, next] = [DEFAULT_VERSION[from], DEFAULT_VERSION[to]];
  if (versions[0] !== main) return versions;
  if (!versions.includes(next)) return [next, ...versions.slice(1)];
  return versions.map(v => (v === next ? main : v === main ? next : v));
}

/** 책 한 권: chapters[장-1][절-1]. 빈 문자열은 그 번역에 없는 절입니다. */
/** root: 다른 폴더의 화면(pastor/)에서 부를 때 '../' */
export function loadBook(version, book, root = '') {
  const url = `${root}data/${version}/${book + 1}.json`;
  if (!memory.has(url)) memory.set(url, request(url).catch(e => { memory.delete(url); throw e; }));
  return memory.get(url);
}

/** 번역 하나 전체(66권)를 받습니다. */
export async function loadAll(version, onProgress) {
  const books = new Array(66);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < 66) {
      const i = next++;
      books[i] = await loadBook(version, i);
      onProgress?.(++done, 66);
    }
  }));
  return books;
}

/** 번역 하나 전체를 기기에만 저장합니다(메모리에 올리지 않음). 이미 저장된 권은 건너뜁니다. */
export async function saveAll(version, onProgress) {
  const cache = await caches.open(CACHE);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (next < 66) {
      const url = `data/${version}/${++next}.json`;
      if (!(await cache.match(url))) {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        await cache.put(url, res);
      }
      onProgress?.(++done, 66);
    }
  }));
}
