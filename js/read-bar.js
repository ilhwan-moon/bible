// 읽기 화면(휴대폰): 위쪽은 한 줄(‹ 장 ›  도구  설정)만 두고, 책갈피·찾기·글자 크기 같은 도구는
// '도구' 단추로 여는 패널에 모읍니다. 아래로 읽으면 패널을 닫고 아래 탭도 내려 본문을 넓게 보여 주고,
// 위로 올리면 탭이 다시 나옵니다. (넓은 화면은 예전처럼 모두 펼쳐 둠)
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
