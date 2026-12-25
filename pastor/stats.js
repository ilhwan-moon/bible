// 질문 분석 화면. 한 가지 색 막대와 숫자만 씁니다 (막대마다 숫자가 적혀 있어 색을 구분하지 못해도 읽힙니다).
import { topicName } from '../js/ask-topics.js';
import { el } from '../js/dom.js';
import { icon } from '../js/icons.js';
import { PERIODS, SCOPE_NAME, statsCsv, summarize, waitText } from './insight.js';

const view = { period: '90', church: '' };
export const resetStats = () => Object.assign(view, { period: '90', church: '' });
const tile = (value, label, note) => el('div', { class: 'tile' }, el('span', { class: 'small' }, label), el('b', {}, value), note ? el('span', { class: 'small' }, note) : null);
const bars = (rows, go) => {
  const top = Math.max(1, ...rows.map(r => r.n)), flat = rows.length > 1 && rows.every(r => r.n === top); // 모두 같으면 막대가 알려 주는 것이 없어 숫자만
  return el('ul', { class: 'bars' }, ...rows.map(r => el('li', {}, el(go ? 'button' : 'div', { type: go ? 'button' : null, class: 'bar', onclick: go ? () => go(r) : null },
    el('span', { class: 'bar-name' }, r.name), el('b', {}, `${r.n}개`), flat ? null : el('span', { class: 'track', 'aria-hidden': 'true' }, el('i', { style: `width:${Math.round((r.n / top) * 100)}%` })),
    r.note ? el('span', { class: 'small' }, r.note) : null, go ? icon('right', 20, 2) : null))));
};
const section = (title, text, ...body) => el('section', { class: 'plain panel' }, el('h3', {}, title), text ? el('p', { class: 'small' }, text) : null, ...body);

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function paintStats(box, s, ctx) {
  const again = () => paintStats(box, s, ctx), churches = [...new Set(s.questions.map(q => q.church))];
  if (!churches.includes(view.church)) view.church = '';
  const sum = summarize(s.questions, s.shares, view), before = document.activeElement?.id;
  const period = el('select', { id: 'statPeriod', 'aria-label': '기간' }, ...PERIODS.map(([v, t]) => el('option', { value: v }, t)));
  period.value = view.period; period.onchange = () => { view.period = period.value; again(); };
  const church = el('select', { id: 'statChurch', 'aria-label': '교회' }, el('option', { value: '' }, '모든 교회'), ...churches.map(id => el('option', { value: id }, ctx.churchName(id))));
  church.value = view.church; church.onchange = () => { view.church = church.value; again(); };
  const periodName = PERIODS.find(p => p[0] === view.period)[1], top = sum.topics[0];
  const csv = el('button', { type: 'button', class: 'soft', onclick: () => download(`목사님답변_분석_${new Date().toLocaleDateString('sv')}.csv`, statsCsv(sum, periodName, ctx.churchName)) }, icon('download', 22), '표로 내려받기');
  const most = Math.max(1, ...sum.months.map(m => m[1]));
  const parts = [
    el('div', { class: 'page-head' }, el('div', {}, el('h2', {}, '질문 분석'), el('p', { class: 'small' }, s.admin ? '모든 교회의 질문을 숫자로 봅니다.' : '우리 교회 질문을 숫자로 봅니다.'))),
    el('div', { class: 'filters' }, period, s.admin && churches.length > 1 ? church : null),
    s.failed.questions ? el('p', { class: 'warn-box', role: 'alert' }, '질문을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.') : null,
  ];
  if (!s.loaded) parts.push(el('p', { class: 'small', role: 'status' }, '불러오는 중…'), el('div', { class: 'skeleton' }));
  else if (!sum.received) parts.push(el('div', { class: 'empty' }, el('b', {}, '이 기간에 받은 질문이 없습니다'), el('p', {}, '기간을 넓혀 보세요.')));
  else {
    parts.push(
      top ? el('p', { class: 'lead-line' }, '가장 많이 묻는 주제는 ', el('b', {}, topicName(top.id)), `입니다. 받은 질문 ${sum.received}개 가운데 ${top.n}개입니다.`) : null,
      el('div', { class: 'tiles' }, tile(`${sum.received}개`, '받은 질문'), tile(`${sum.waiting}개`, '답할 질문'), tile(waitText(sum.wait), '첫 답까지', '보통 걸린 시간'), tile(`${sum.shared}개`, '나눈 문답')),
      el('div', { class: 'panels' },
        section('많이 묻는 주제', '누르면 그 질문들을 봅니다. 주제는 질문 화면에서 바꿀 수 있습니다.', bars(sum.topics.map(x => ({ ...x, name: topicName(x.id), note: x.waiting ? `답할 질문 ${x.waiting}개` : '' })), r => ctx.showTopic(r.id, view.church))),
        sum.books.length ? section('질문에 나온 성경', '질문이 많은 책부터 10권까지입니다. 설교나 성경공부 본문을 고를 때 참고하세요.', bars(sum.books.slice(0, 10))) : null,
        sum.months.length > 1 ? section('달마다 받은 질문', '', el('ol', { class: 'months' }, ...sum.months.map(([k, n]) => el('li', {}, el('b', {}, String(n)), el('i', { 'aria-hidden': 'true', style: `height:${Math.round((n / most) * 120)}px` }), el('span', { class: 'small' }, `${Number(k.slice(5))}월`))))) : null,
        section('나눔', '', el('ul', { class: 'lines flat' }, ...sum.scopes.map(([k, n]) => el('li', {}, SCOPE_NAME[k], el('b', {}, `${n}개`))), el('li', {}, '나눔에 동의한 질문', el('b', {}, `${sum.agreed}개`)))),
        s.admin && !view.church && sum.churches.length ? section('교회별', '', el('ul', { class: 'lines flat' }, ...sum.churches.map(c => el('li', { class: 'by-church' }, el('b', {}, ctx.churchName(c.id)), el('span', {}, `받은 질문 ${c.received}개, 답할 질문 ${c.waiting}개`), el('span', {}, `첫 답까지 ${waitText(c.wait)}, 나눔 ${c.shared}개`))))) : null),
      el('div', { class: 'acts' }, csv), el('p', { class: 'small' }, '표에는 숫자만 담기고 질문과 답변 내용은 들어가지 않습니다. 주제는 질문에 나온 낱말로 이 기기에서 나눈 것이라 틀릴 수 있습니다.'));
  }
  box.replaceChildren(...parts.filter(Boolean));
  if (before === 'statPeriod' || before === 'statChurch') document.getElementById(before)?.focus({ preventScroll: true });
}
