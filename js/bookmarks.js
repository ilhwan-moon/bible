export const MAX_BOOKMARKS = 4;

const key = ref => `${ref.book}.${ref.chapter}.${ref.verse || ''}`;

// 이미 저장된 책갈피는 건드리지 않고, 새 책갈피가 한도를 넘으면 추가하지 않습니다.
export function addBookmarks(marks, refs) {
  const existing = new Set(marks.map(key));
  const additions = [];
  for (const ref of refs) {
    const id = key(ref);
    if (!existing.has(id)) { additions.push(ref); existing.add(id); }
  }
  if (marks.length + additions.length > MAX_BOOKMARKS) return null;
  return [...additions.reverse(), ...marks];
}
