// 선 아이콘 한 벌 (24 그리드, 1.6px). 디자인 시안 icons.jsx 와 같은 모양
const P = {
  sun: "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4\"/>",
  book: "<path d=\"M12 6.5C10.3 5.2 7.8 4.5 4 4.5v14c3.8 0 6.3.7 8 2 1.7-1.3 4.2-2 8-2v-14c-3.8 0-6.3.7-8 2z\"/><path d=\"M12 6.5v14\"/>",
  chart: "<path d=\"M4 20V10M10 20V4M16 20v-7M21 20H3\"/>",
  pen: "<path d=\"M4 20h4L19 9a2.8 2.8 0 00-4-4L4 16v4z\"/><path d=\"M13.5 6.5l4 4\"/>",
  filter: "<path d=\"M4 6h16M7 12h10M10 18h4\"/>",
  search: "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"M20 20l-4.2-4.2\"/>",
  gear: "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-2.7 1.1V21a2 2 0 11-4 0v-.1a1.6 1.6 0 00-2.7-1.1l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.6 1.6 0 003 15.4H3a2 2 0 110-4h.1a1.6 1.6 0 001.1-2.7l-.1-.1A2 2 0 117 5.8l.1.1a1.6 1.6 0 002.7-1.1V3a2 2 0 114 0v.1a1.6 1.6 0 002.7 1.1l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 001.1 2.7H21a2 2 0 110 4h-.1a1.6 1.6 0 00-1.5 1z\"/>",
  left: "<path d=\"M15 5l-7 7 7 7\"/>",
  right: "<path d=\"M9 5l7 7-7 7\"/>",
  down: "<path d=\"M6 9l6 6 6-6\"/>",
  close: "<path d=\"M6 6l12 12M18 6L6 18\"/>",
  check: "<path d=\"M5 12.5l4.5 4.5L19 7.5\"/>",
  share: "<path d=\"M12 3v12M7.5 7.5L12 3l4.5 4.5\"/><path d=\"M5 12v6.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V12\"/>",
  image: "<rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"3\"/><circle cx=\"9\" cy=\"9\" r=\"1.6\"/><path d=\"M20.5 15.5l-4.5-4.5-9 9\"/>",
  refresh: "<path d=\"M20 11a8 8 0 00-14.3-4.3L4 8.5M4 4v4.5h4.5\"/><path d=\"M4 13a8 8 0 0014.3 4.3l1.7-1.8M20 20v-4.5h-4.5\"/>",
  bookmark: "<path d=\"M6.5 3.5h11v17L12 16l-5.5 4.5z\"/>",
  note: "<path d=\"M14 3.5H6.5a2 2 0 00-2 2v13a2 2 0 002 2h11a2 2 0 002-2V9z\"/><path d=\"M14 3.5V9h5.5M8.5 13h7M8.5 16.5h4.5\"/>",
  copy: "<rect x=\"8.5\" y=\"8.5\" width=\"12\" height=\"12\" rx=\"2.5\"/><path d=\"M15.5 8.5V6a2.5 2.5 0 00-2.5-2.5H6A2.5 2.5 0 003.5 6v7A2.5 2.5 0 006 15.5h2.5\"/>",
  ask: "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.4 9.3a2.7 2.7 0 015.2 1c0 1.8-2.6 2.2-2.6 4\"/><path d=\"M12 17.4h.01\"/>",
  dict: "<path d=\"M4 19.5V5a1.5 1.5 0 011.5-1.5H20v15H5.5A1.5 1.5 0 004 20a1.5 1.5 0 001.5 1.5H20\"/><path d=\"M9 8h7M9 11.5h5\"/>",
  star: "<path d=\"M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z\"/>",
  text: "<path d=\"M4 7V5h11v2M9.5 5v14M7.5 19h4\"/><path d=\"M14 12v-1.5h7V12M17.5 10.5V19M16 19h3\"/>",
  columns: "<rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"15\" rx=\"2.5\"/><path d=\"M12 4.5v15\"/>",
  flame: "<path d=\"M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.5-5.4 3.7-8.3.5 1.8 1.6 2.9 2.6 3.4.3-2.7 1.6-5.1 3.6-6.4-.2 3 1.2 4.6 2.4 6.3 1 1.4 1.7 3 1.7 5 0 3.6-3.6 6.2-7.5 6.2z\"/>",
  plus: "<path d=\"M12 5v14M5 12h14\"/>",
  sparkle: "<path d=\"M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6\"/>",
  aa: "<path d=\"M3 18l4.5-12L12 18M4.6 14h5.8\"/><path d=\"M14 18l3-8 3 8M15 15.5h4\"/>",
  globe: "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5S9.7 5.9 12 3.5z\"/>",
  bell: "<path d=\"M6 16.5V11a6 6 0 0112 0v5.5l1.5 2h-15z\"/><path d=\"M10 20.5a2 2 0 004 0\"/>",
  download: "<path d=\"M12 4v11M7.5 10.5L12 15l4.5-4.5\"/><path d=\"M4.5 19.5h15\"/>",
  church: "<path d=\"M12 2.5v4M10 4.5h4M12 6.5l-6 5v9h12v-9z\"/><path d=\"M10 20.5v-4a2 2 0 014 0v4\"/>",
  marker: "<path d=\"M14.5 4.5l5 5-8.5 8.5H6v-5z\"/><path d=\"M4 20.5h9\"/>",
  underline: "<path d=\"M7 4v7a5 5 0 0010 0V4\"/><path d=\"M5 20.5h14\"/>",
  undo: "<path d=\"M9 14L4.5 9.5 9 5\"/><path d=\"M4.5 9.5H14a5.5 5.5 0 010 11h-3\"/>",
  redo: "<path d=\"M15 14l4.5-4.5L15 5\"/><path d=\"M19.5 9.5H10a5.5 5.5 0 000 11h3\"/>",
  eraser: "<path d=\"M8.5 19.5L3.9 14.9a1.6 1.6 0 010-2.3l8.7-8.7a1.6 1.6 0 012.3 0l5.2 5.2a1.6 1.6 0 010 2.3L12 19.5z\"/><path d=\"M8 9l7 7M8.5 19.5h11\"/>",
  eye: "<path d=\"M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  eyeOff: "<path d=\"M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M4 4l16 16\"/>",
  hand: "<path d=\"M9 11.5V5a1.5 1.5 0 013 0v6M12 10V4a1.5 1.5 0 013 0v7M15 10.5V6.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1a6 6 0 01-4.6-2.2L4 14.5a1.5 1.5 0 012.3-1.9L9 15v-3.5\"/>",
  trash: "<path d=\"M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13.5h9l1-13.5\"/>",
  cal: "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"2.5\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/>",
  archive: "<rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"4.5\" rx=\"1.2\"/><path d=\"M5 9v9.5a1.5 1.5 0 001.5 1.5h11a1.5 1.5 0 001.5-1.5V9M10 13h4\"/>",
  link: "<path d=\"M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1\"/><path d=\"M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1\"/>",
  home: "<path d=\"M4 10.5L12 4l8 6.5V20H4z\"/><path d=\"M9.5 20v-5.5h5V20\"/>",
  logout: "<path d=\"M14 4.5h4a1.5 1.5 0 011.5 1.5v12a1.5 1.5 0 01-1.5 1.5h-4\"/><path d=\"M10 16l-4-4 4-4M6 12h9\"/>",
  pray: "<path d=\"M12 4v9.5\"/><path d=\"M12 4c-1.6 1.3-3 4-3.4 7.3L7.2 15.5 4 18l2 2.5 4.2-2.6L12 13.5\"/><path d=\"M12 4c1.6 1.3 3 4 3.4 7.3l1.4 4.2L20 18l-2 2.5-4.2-2.6L12 13.5\"/>",
  users: "<circle cx=\"9\" cy=\"8\" r=\"3.2\"/><path d=\"M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5\"/><circle cx=\"17\" cy=\"9\" r=\"2.5\"/><path d=\"M16.5 14.6c2.2.2 3.6 1.7 4 4.4\"/>",
  user: "<circle cx=\"12\" cy=\"8\" r=\"3.6\"/><path d=\"M5 20c.8-3.8 3.6-5.8 7-5.8s6.2 2 7 5.8\"/>",
  quote: "<path d=\"M10 7.5C6.8 8.6 5 10.8 5 14v2.5h5V12H7.6c.2-1.4 1-2.4 2.4-3.1zM19 7.5c-3.2 1.1-5 3.3-5 6.5v2.5h5V12h-2.4c.2-1.4 1-2.4 2.4-3.1z\"/>",
  listUl: "<path d=\"M9 6.5h11M9 12h11M9 17.5h11\"/><circle cx=\"4.8\" cy=\"6.5\" r=\"1.1\" fill=\"currentColor\"/><circle cx=\"4.8\" cy=\"12\" r=\"1.1\" fill=\"currentColor\"/><circle cx=\"4.8\" cy=\"17.5\" r=\"1.1\" fill=\"currentColor\"/>",
  listOl: "<path d=\"M10 6.5h10M10 12h10M10 17.5h10\"/><path d=\"M4 5l1.5-1v5M3.8 14.2c.3-.8 2.4-.9 2.4.3 0 1-2.4 1.8-2.4 3h2.6\"/>",
  alignL: "<path d=\"M4 6h16M4 10h10M4 14h16M4 18h10\"/>",
  alignC: "<path d=\"M4 6h16M7 10h10M4 14h16M7 18h10\"/>",
  alignR: "<path d=\"M4 6h16M10 10h10M4 14h16M10 18h10\"/>",
  table: "<rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"15\" rx=\"2\"/><path d=\"M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M15 4.5v15\"/>",
  indent: "<path d=\"M4 5h16M11 10h9M11 14h9M4 19h16\"/><path d=\"M4 9l3 3-3 3\"/>",
  outdent: "<path d=\"M4 5h16M11 10h9M11 14h9M4 19h16\"/><path d=\"M7 9l-3 3 3 3\"/>",
  hr: "<path d=\"M4 12h16\"/><path d=\"M8 7h8M8 17h8\" opacity=\".35\"/>",
  clearFmt: "<path d=\"M6 5h12M12 5l-3 14\"/><path d=\"M15 14l5 5M20 14l-5 5\"/>",
  clipboard: "<rect x=\"5\" y=\"4.5\" width=\"14\" height=\"16.5\" rx=\"2.5\"/><path d=\"M9 4.5V3.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3v.7M8.5 10h7M8.5 13.5h7M8.5 17h4\"/>",
  play: "<path d=\"M7 4.8v14.4a.8.8 0 001.2.7l11.3-7.2a.8.8 0 000-1.4L8.2 4.1A.8.8 0 007 4.8z\" fill=\"currentColor\" stroke=\"none\"/>",
  clock: "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5V12l3 2\"/>",
  pin: "<path d=\"M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0C18.5 15.4 12 21 12 21z\"/><circle cx=\"12\" cy=\"10\" r=\"2.3\"/>",
  music: "<path d=\"M9 18V5.5l10-2V16\"/><circle cx=\"6.8\" cy=\"18\" r=\"2.2\"/><circle cx=\"16.8\" cy=\"16\" r=\"2.2\"/>",
  school: "<path d=\"M3 9l9-4.5L21 9l-9 4.5z\"/><path d=\"M7 11v4.5c1.4 1.3 3 2 5 2s3.6-.7 5-2V11M21 9v5\"/>",
  zoomIn: "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"M15.5 15.5L20 20M10.5 7.5v6M7.5 10.5h6\"/>",
  zoomOut: "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"M15.5 15.5L20 20M7.5 10.5h6\"/>",
  fit: "<path d=\"M4 9V5.5A1.5 1.5 0 015.5 4H9M15 4h3.5A1.5 1.5 0 0120 5.5V9M20 15v3.5a1.5 1.5 0 01-1.5 1.5H15M9 20H5.5A1.5 1.5 0 014 18.5V15\"/>",
  tally: "<path d=\"M5 5v14M9 5v14M13 5v14M17 5v14M3.5 15.5L19.5 8\"/>",
  bulb: "<path d=\"M9 17.5h6M10 20.5h4M12 3.5a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2v1.1h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0012 3.5z\"/>",
};
const NS = 'http://www.w3.org/2000/svg';
/** 아이콘 svg 요소 */
export function icon(name, size = 22, width = 1.6) {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', 'ic'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', width);
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = P[name] || '';
  return s;
}
/** data-icon="이름" 이 붙은 요소 앞에 아이콘을 넣습니다 (글자를 다시 쓴 뒤에도 불러도 됨) */
export function paintIcons(root = document) {
  for (const n of root.querySelectorAll('[data-icon]')) {
    const want = n.dataset.icon, first = n.firstElementChild;
    if (first?.classList.contains('ic') && first.dataset.n === want) continue;
    if (first?.classList.contains('ic')) first.remove();
    const s = icon(want, +n.dataset.iconSize || 20); s.dataset.n = want; n.prepend(s);
  }
}
export const ICON_NAMES = Object.keys(P);
