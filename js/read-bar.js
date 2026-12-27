// 읽기 화면(휴대폰): 위쪽은 한 줄(‹ 장 ›  도구  설정)만 두고, 책갈피·찾기·글자 크기 같은 도구는
// '도구' 단추로 여는 패널에 모읍니다. 아래로 읽으면 패널을 닫고 아래 탭도 내려 본문을 넓게 보여 주고,
// 위로 올리면 탭이 다시 나옵니다.
// 넓은 화면(아이패드·PC): 책갈피·최근 읽은 장·찾기는 도구 줄 끝의 단추 두 개로 두고, 누를 때만 펼칩니다.
import { $ } from './dom.js';

const COMPACT = matchMedia('(max-width:560px)');
let last = 0, turn = 0;

const isRead = () => document.body.dataset.view === 'read';
export const toolsOpen = () => document.body.classList.contains('tools-open');

export function setTools(open) {
  const on = Boolean(open) && isRead() && COMPACT.matches;
  document.body.classList.toggle('tools-open', on);
  $('readToolsBtn').setAttribute('aria-expanded', String(on));
}

/** 넓은 화면에서 펼칠 것: 'nav'(책갈피·최근 목록) · 'find'(찾기 칸) · ''(닫기) */
export function setWide(what) {
  const on = isRead() && !COMPACT.matches ? what : '';
  if (wideOpen('find') && on !== 'find') { $('quickInput').value = ''; $('quickInput').blur(); $('quickSuggest').hidden = true; } // 찾기 칸 없이 추천만 남지 않게
  document.body.classList.toggle('nav-open', on === 'nav');
  document.body.classList.toggle('find-open', on === 'find');
  $('navBtn').setAttribute('aria-expanded', String(on === 'nav'));
  $('findBtn').setAttribute('aria-expanded', String(on === 'find'));
}
const wideOpen = what => document.body.classList.contains(what + '-open');

function initWide() {
  const nav = $('navBtn'), find = $('findBtn'), input = $('quickInput');
  if (!nav) return; // 예전 화면(HTML)이 저장돼 있으면 건너뜁니다
  nav.onclick = e => {
    setWide(wideOpen('nav') ? '' : 'nav');
    if (e.detail === 0 && wideOpen('nav')) $('navPop').querySelector('button')?.focus(); // 키보드로 열면 목록 안으로
  };
  find.onclick = () => { setWide('find'); input.focus(); };
  const closeFind = () => { setWide(''); find.focus(); };
  $('findClose').onclick = closeFind;
  // 목록에서 고르면 닫습니다. '이 장 책갈피'는 달린 것을 볼 수 있게 열어 둡니다
  $('navPop').addEventListener('click', e => { if (e.target.closest('.bookmark-tab,.recent-link')) setWide(''); });
  document.addEventListener('pointerdown', e => {
    if (wideOpen('nav') && !e.target.closest('#navPop,#navBtn')) setWide('');
  });
  // 찾기 칸은 누르기가 끝난 뒤에 닫습니다 (누르는 도중 줄 높이가 바뀌면 옆 절이 눌림)
  document.addEventListener('click', e => { if (wideOpen('find') && !input.value.trim() && !e.target.closest('header')) setWide(''); }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]:not(.docked)')) return;
    if (wideOpen('nav')) { setWide(''); nav.focus(); } else if (wideOpen('find')) closeFind();
  });
  COMPACT.addEventListener('change', () => setWide(''));
  new MutationObserver(() => { if (!isRead()) setWide(''); }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
}

function showTabs() { document.body.classList.remove('tabs-away'); turn = 0; }

function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight, y = Math.max(0, Math.min(scrollY, max)), d = y - last;
  last = y;
  if (!isRead() || !COMPACT.matches) { showTabs(); return; }
  // 도구 패널은 아래로 읽기 시작하면 닫습니다 (입력 중이면 그대로)
  if (toolsOpen() && d > 40 && !$('readMore').contains(document.activeElement)) setTools(false);
  if (y < 60 || y > max - 80) { showTabs(); return; } // 맨 위·맨 아래(이전/다음 장 단추)에서는 늘 보임
  turn = d > 0 === turn > 0 ? turn + d : d; // 같은 방향으로 움직인 거리 (손 떨림 무시)
  if (turn > 28) document.body.classList.add('tabs-away');
  else if (turn < -14) showTabs();
}

export function initReadBar() {
  initWide();
  const btn = $('readToolsBtn');
  btn.onclick = () => setTools(!toolsOpen());
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && toolsOpen() && $('quickSuggest').hidden) { setTools(false); btn.focus(); } });
  // 패널 밖(본문·아래 탭)을 누르거나, 패널 안에서 책갈피·최근 장·찾기 결과를 고르거나 필기로 바꾸면 닫습니다 (필기 도구막대를 가리지 않게)
  document.addEventListener('pointerdown', e => { if (toolsOpen() && !e.target.closest('header')) setTools(false); });
  $('readMore').addEventListener('click', e => { if (e.target.closest('.bookmark-tab,.recent-link,.quick-suggest .chip,#inkToggle')) setTools(false); });
  COMPACT.addEventListener('change', () => { setTools(false); showTabs(); });
  new MutationObserver(() => { if (!isRead()) { setTools(false); showTabs(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-view'] });
}
