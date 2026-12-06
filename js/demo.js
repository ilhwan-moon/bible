// 체험 모드 예시 데이터: 읽기표 2개·몇 달 읽은 기록·형광펜·노트·단어장·찾은 것
import { addDays, prepare, today } from './plans.js';
import { day, markRead, remember } from './progress.js';
import { save, state } from './store.js';
import { putNote } from './notes-store.js';
import { addFind } from './finds.js';

const V = (book, chapter, verse) => ({ book, chapter, verse });
const HL = [
  [V(42, 3, 16), 'yellow', '하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니', 0],
  [V(18, 23, 1), 'green', '여호와는 나의 목자시니 내가 부족함이 없으리로다', 1],
  [V(44, 8, 28), 'blue', '우리가 알거니와 하나님을 사랑하는 자 곧 그 뜻대로 부르심을 입은 자들에게는', 2],
  [V(19, 3, 5), 'pink', '너는 마음을 다하여 여호와를 의뢰하고 네 명철을 의지하지 말라', 3],
  [V(22, 40, 31), 'orange', '오직 여호와를 앙망하는 자는 새 힘을 얻으리니', 5],
  [V(49, 4, 13), 'yellow', '내게 능력 주시는 자 안에서 내가 모든 것을 할 수 있느니라', 6],
  [V(39, 11, 28), 'green', '수고하고 무거운 짐 진 자들아 다 내게로 오라', 8],
  [V(42, 14, 6), 'blue', '내가 곧 길이요 진리요 생명이니', 10],
];

export async function seedDemo() {
  const now = today(), year = +now.slice(0, 4), t0 = Date.now();
  Object.assign(state, { lang: 'ko', church: 'lacc', versions: ['krv'], book: 42, chapter: 3, verse: 1 });
  state.plans = [
    { id: 'church:lacc', year, start: `${year}-01-01`, added: t0 },
    { id: 'nt5', year, start: `${year}-01-01`, added: t0 },
  ];
  await prepare(state.plans).catch(() => {});
  // 지난 90일: 대부분 읽고, 가끔 빠진 날
  for (let k = 90; k >= 1; k--) {
    const d = addDays(now, -k);
    if (k % 9 === 4 || k % 13 === 7) continue;
    for (const p of state.plans) for (const it of day(state, p, d)) markRead(state, it, d);
  }
  // 오늘은 첫 곳만 읽은 상태
  const first = state.plans.flatMap(p => day(state, p, now))[0];
  if (first) markRead(state, first, now);
  for (const [r, c, x, ago] of HL) state.hl[`${r.book}.${r.chapter}.${r.verse}`] = { c, x, t: t0 - ago * 86400000 };
  state.marks = [V(18, 23, null), V(44, 8, null)].map(r => ({ book: r.book, chapter: r.chapter }));
  state.recent = [V(42, 3, 16), V(18, 23, 1), V(44, 8, 28), V(39, 5, 1)];
  state.words = [
    { w: '앙망', m: '우러러 바람. 하나님을 바라고 기다림.', s: '성경 낱말 풀이', ...V(22, 40, 31), x: '오직 여호와를 앙망하는 자는 새 힘을 얻으리니', memo: '기다림이 곧 믿음', t: t0 - 5 * 86400000 },
    { w: '명철', m: '사리에 밝고 지혜로움.', s: '성경 낱말 풀이', ...V(19, 3, 5), x: '네 명철을 의지하지 말라', memo: '', t: t0 - 3 * 86400000 },
    { w: '독생자', m: '하나밖에 없는 아들. 예수 그리스도.', s: '성경 낱말 풀이', ...V(42, 3, 16), x: '독생자를 주셨으니', memo: '', t: t0 - 86400000 },
  ];
  state.myVerses = [{ d: addDays(now, -1), ...V(18, 23, 1), to: 3 }, { d: addDays(now, -2), ...V(44, 8, 28) }];
  for (const [k, n] of [['42.3', 6], ['18.23', 4], ['44.8', 3], ['39.5', 2]]) for (let i = 0; i < n; i++) remember(state, 'opens', k, now);
  for (const w of ['사랑', '믿음', '평안']) remember(state, 'terms', w, now);
  save();
  const day1 = 86400000;
  putNote({ nb: 'sermon', title: '주일 설교 · 하나님의 큰 사랑', body: '요한복음 3:16 — 사랑은 주시는 것.\n· 세상을 이처럼\n· 독생자를 주심\n· 믿는 자마다 영생', refs: [{ book: 42, chapter: 3, verse: 16 }], created: t0 - 2 * day1 });
  putNote({ nb: 'qt', title: '시편 23편 묵상', body: '목자 되신 주님이 나를 쉴 만한 물가로 이끄신다. 오늘 하루도 부족함이 없다.', refs: [{ book: 18, chapter: 23, verse: 1, to: 3 }], created: t0 - day1 });
  putNote({ nb: 'prayer', title: '가족 건강', body: '부모님 건강을 위해', refs: [], status: 'praying', created: t0 - 7 * day1 });
  putNote({ nb: 'prayer', title: '새 직장', body: '길을 열어 주셨다. 감사!', refs: [{ book: 19, chapter: 3, verse: 5, to: 6 }], status: 'answered', created: t0 - 20 * day1 });
  for (const f of [{ q: '사랑' }, { q: '로마서 8장 28절', r: V(44, 8, 28) }, { q: '평안' }]) addFind(f);
  localStorage.setItem('dailybible.demoSeeded', '1');
}
