// 읽기 ↔ 필기 모드를 오갈 때 "지금 보고 있던 절"을 찾는 순수 계산 (화면 크기·확대율과 무관하게 화면 비율로 잡습니다)
/**
 * rows: [{ v, top, bottom }] 화면 기준 좌표(getBoundingClientRect), 절 순서대로.
 * line: 기준선의 화면 y. 기준선이 걸친 절, 없으면 기준선 아래 첫 절, 모두 위쪽이면 마지막 절.
 * 맨 위에 있으면(scrollY≈0) 0 을 돌려 장 첫머리로 갑니다.
 */
export function anchorVerse(rows, line, atTop = false) {
  if (atTop || !rows.length) return 0;
  const hit = rows.find(r => r.top <= line && r.bottom > line) || rows.find(r => r.top > line);
  return (hit || rows[rows.length - 1]).v;
}
/** 기준선: 머리글 아래 보이는 영역의 위에서 1/4 지점 */
export const anchorLine = (headH, viewH) => headH + Math.max(0, viewH - headH) * 0.25;
/**
 * 본문을 다시 그리기 전에 지금 자리 기억: 방금 찾아온 절(flash)이 화면에 보이면 그 절, 없으면 기준선의 절과 화면 높이.
 * 본문이 아직 없거나 맨 위에 있으면 null.
 */
export function spotOf(rows, line, atTop = false, flash = 0, viewH = Infinity) {
  const seen = rows.some(r => r.v === flash && r.bottom > 0 && r.top < viewH);
  const v = seen ? flash : anchorVerse(rows, line, atTop), row = rows.find(r => r.v === v);
  return row ? { v, top: row.top } : null;
}
