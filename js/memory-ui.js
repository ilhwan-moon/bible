// 오늘 화면의 「이번 주 암송」 카드: 이번 주 구절 본문만 크게 보여 주고, 외우기는 성구암송 앱으로 연결합니다.
//  (가리고 외우기·외웠어요 같은 외우기 기능은 성구암송 앱에서 합니다)
//  자료·주 계산은 성구암송 앱과 같음(memory.js). 구절 이름은 글자만 보여 주고 성경 본문으로 연결하지 않는다.
import { el } from './dom.js';
import { icon } from './icons.js';
import { state, t } from './store.js';
import { memoryText, memoryWeek } from './memory.js';

export function memoryBox(c, data, now, box) {
  const w = memoryWeek(data, now);
  if (!w) return;
  const m = memoryText(w.entry, state.lang);
  box.replaceChildren(
    el('div', { class: 'mv-head' }, el('span', { class: 'mv-eyebrow' }, icon('bookmark', 14), t('mvTitle'))),
    el('div', { class: 'mv-refrow' }, el('b', { class: 'mv-ref plain' }, m.ref), m.theme ? el('span', { class: 'mv-theme' }, m.theme) : null),
    el('div', { class: 'mv-text' }, ...m.verses.map(v => el('p', {}, el('sup', {}, v.n), v.text))),
    c.memoryApp ? el('a', { class: 'mv-go', href: `${c.memoryApp}?lang=${state.lang}#${w.week}`, target: '_blank', rel: 'noopener' }, t('mvGo'), icon('right', 15)) : null);
  box.hidden = false;
}
