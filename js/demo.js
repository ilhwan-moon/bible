// 체험 모드 예시 데이터: 읽기표 2개·몇 달 읽은 기록·형광펜·노트·단어장·찾은 것
import { addDays, prepare, today } from './plans.js';
import { day, markRead, remember } from './progress.js';
import { save, state } from './store.js';
import { putNote } from './notes-store.js';
import { composeForm, isForm } from './form.js';
import { putQuestion } from './questions-store.js';
import { addFind } from './finds.js';
import { DEMO_SEED } from './demo-boot.js';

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
  const day1 = 86400000, D = k => addDays(now, -k);
  // 노트북마다 칸을 채운 예시 노트
  const cnt = days => Object.fromEntries(days.map(([k, n]) => [D(k), n]));
  for (const n of [
    { nb: 'sermon', title: '하나님의 큰 사랑', body: '1. 세상을 이처럼 사랑하사\n2. 독생자를 주셨으니\n3. 믿는 자마다 멸망하지 않고 영생을', refs: [{ book: 42, chapter: 3, verse: 16, to: 18 }], f: { date: D(0), speaker: '김은혜 목사', place: '주일 2부 예배', series: '요한복음 강해', apply: '이번 주 감사한 일 세 가지를 날마다 적기' }, created: t0 - day1 },
    { nb: 'sermon', title: '거듭남의 은혜', body: '니고데모의 질문 — 사람이 늙으면 어떻게 날 수 있사옵나이까\n물과 성령으로 나는 것', html: '<h2>거듭남의 은혜</h2><blockquote>사람이 거듭나지 아니하면 하나님의 나라를 볼 수 없느니라 (요 3:3)</blockquote><h3>1. 니고데모의 질문</h3><div>사람이 늙으면 <b>어떻게</b> 날 수 있사옵나이까 — 우리도 같은 질문을 합니다.</div><h3>2. 물과 성령으로 나는 것</h3><ul><li><span style="background-color:#fff3a3">위로부터 나는 생명</span></li><li>바람처럼 보이지 않지만 분명한 변화</li></ul><table><tbody><tr><th>옛 사람</th><th>새 사람</th></tr><tr><td>내 힘으로</td><td>성령으로</td></tr><tr><td>땅의 일</td><td>하늘의 일</td></tr></tbody></table><div style="text-align:center"><span style="color:#2f6fdb;font-weight:bold">오늘 나는 위로부터 난 사람으로 삽니다</span></div>', refs: [{ book: 42, chapter: 3, verse: 1, to: 8 }], f: { date: D(7), speaker: '김은혜 목사', place: '주일 2부 예배', series: '요한복음 강해', apply: '말씀 앞에 솔직하게 묻기' }, created: t0 - 7 * day1 },
    { nb: 'sermon', title: '목자 되신 주님', body: '부족함이 없는 삶은 가진 것이 많아서가 아니라 목자가 계셔서', refs: [{ book: 18, chapter: 23, verse: 1, to: 6 }], f: { date: D(14), speaker: '박소망 전도사', place: '수요 예배' }, created: t0 - 14 * day1 },
    { nb: 'qt', title: '쉴 만한 물가', body: '목자 되신 주님이 나를 쉴 만한 물가로 이끄신다. 오늘 하루도 부족함이 없다.', refs: [{ book: 18, chapter: 23, verse: 1, to: 3 }], f: { date: D(1), observe: '인도하시는 분은 주님, 나는 따라가는 양', apply: '바쁜 중에 10분 조용히 머물기', prayLine: '오늘도 주님 뒤를 따라가게 하소서' }, created: t0 - day1 },
    { nb: 'qt', title: '모든 것이 합력하여', body: '지금 이해되지 않는 일도 선을 이루시는 하나님', refs: [{ book: 44, chapter: 8, verse: 28 }], f: { date: D(3), observe: '「우리가 알거니와」 — 믿음은 아는 것', apply: '걱정을 적고 하나님께 맡기기' }, created: t0 - 3 * day1 },
    { nb: 'family', title: '사랑의 계명', body: '아이들과 서로 사랑하는 법 나누기', refs: [{ book: 42, chapter: 13, verse: 34, to: 35 }], f: { date: D(2), leader: '아빠', people: '아빠, 엄마, 하은, 하준', hymn: '찬송 304장', share: '하은: 친구에게 먼저 인사하기\n하준: 동생에게 양보하기' }, created: t0 - 2 * day1 },
    { nb: 'study', title: '믿음장 공부', body: '믿음의 정의와 믿음의 선진들', refs: [{ book: 57, chapter: 11, verse: 1, to: 6 }], f: { date: D(4), group: '수요 성경공부', leader: '이믿음 집사', lesson: '히브리서 5과', questions: '믿음은 바라는 것들의 실상 — 내가 바라는 것은?' }, created: t0 - 4 * day1 },
    { nb: 'prayer', title: '부모님 건강', body: '어머니 무릎 수술 회복과 아버지 혈압', refs: [], status: 'praying', pray: { year, who: '부모님', log: [{ d: D(30), x: '기도 시작' }, { d: D(10), x: '수술 날짜가 잡힘' }], cnt: cnt([[0, 1], [1, 2], [2, 1], [3, 1], [5, 2], [6, 1], [8, 1], [9, 1], [12, 2], [15, 1], [20, 1]]) }, created: t0 - 30 * day1 },
    { nb: 'prayer', title: '교회 겨울 수련회', body: '참석하는 모든 가정이 은혜 받도록', refs: [], status: 'praying', pray: { year, who: '교회', log: [{ d: D(12), x: '기도 시작' }], cnt: cnt([[0, 1], [2, 1], [4, 1], [7, 1], [11, 1]]) }, created: t0 - 12 * day1 },
    { nb: 'prayer', title: '하은이 친구 관계', body: '새 학교에서 좋은 친구를 만나도록', refs: [{ book: 19, chapter: 17, verse: 17 }], status: 'praying', pray: { year, who: '하은', log: [{ d: D(20), x: '기도 시작' }], cnt: cnt([[1, 1], [3, 1], [6, 1], [13, 1], [19, 1]]) }, created: t0 - 20 * day1 },
    { nb: 'prayer', title: '새 직장', body: '길을 열어 주시기를', refs: [{ book: 19, chapter: 3, verse: 5, to: 6 }], status: 'answered', pray: { year, who: '나', on: D(15), answer: '원하던 곳에서 연락이 와 첫 출근했습니다. 감사!', log: [{ d: D(60), x: '기도 시작' }, { d: D(25), x: '면접을 봄' }, { d: D(15), x: '상태: 응답됨' }], cnt: cnt([[16, 2], [18, 1], [22, 2], [25, 3], [27, 1]]) }, created: t0 - 60 * day1 },
    { nb: 'meeting', title: `${+D(2).slice(5, 7)}월 임원회의`, body: '■ 재정 보고\n- 11월 헌금 보고, 연말 결산 준비\n\n■ 부서별 보고\n- 청년부: 겨울 수련회 신청 32명\n- 교육부: 성탄 발표회 연습 중', refs: [{ book: 51, chapter: 3, verse: 23 }], f: { date: D(2), time: '19:30', mtype: '임원회의', place: '교육관 2층', leader: '김은혜 목사', scribe: '박서기', people: '김은혜 목사, 이장로, 박집사, 최권사, 정집사', absent: '한집사 (출장)', next: D(-12), agenda: '1. 개회 기도\n2. 지난 회의록 확인\n3. 재정 보고\n4. 부서별 보고\n5. 성탄 예배 준비\n6. 폐회 기도', decide: '성탄 예배는 12/24 저녁 7시에 드린다\n청년부 수련회 지원금 승인' }, acts: [{ x: '성탄 예배 순서지 만들기', who: '박집사', due: D(-5), done: '' }, { x: '음향·영상 장비 점검', who: '정집사', due: D(-3), done: '' }, { x: '수련회 지원금 집행', who: '최권사', due: '', done: D(1) }], created: t0 - 2 * day1 },
    { nb: 'meeting', title: `${+D(30).slice(5, 7)}월 임원회의`, body: '■ 논의\n- 성탄 행사 일정 정하기', refs: [], f: { date: D(30), time: '19:30', mtype: '임원회의', place: '교육관 2층', leader: '김은혜 목사', people: '김은혜 목사, 이장로, 박집사, 최권사', decide: '성탄 예배 준비 위원회를 만든다' }, acts: [{ x: '성탄 준비 위원 명단 받기', who: '이장로', due: D(20), done: D(18) }], created: t0 - 30 * day1 },
    // 구절 메모 (읽기 화면 절 아래에 보임)
    { nb: 'memo', title: '', body: '사랑은 주시는 것. 오늘 내가 줄 수 있는 것은?', refs: [{ book: 42, chapter: 3, verse: 16 }], created: t0 - day1 },
    { nb: 'memo', title: '', body: '하나님 나라를 보려면 다시 나야 한다', refs: [{ book: 42, chapter: 3, verse: 3 }], created: t0 - 2 * day1 },
  ]) putNote(isForm(n.nb) ? { ...n, ...composeForm(n, 'ko', n.f.date), one: 1 } : n); // 지금 작성 화면과 같은 「■ 항목」 본문
  // 궁금한 말씀 예시
  putQuestion({ q: '니고데모는 왜 밤에 찾아왔을까?', refs: [{ book: 42, chapter: 3, verse: 2 }], status: 'waiting', answers: [], hist: [], created: t0 - day1 });
  putQuestion({ q: '「물과 성령으로」에서 물은 무엇을 말할까?', refs: [{ book: 42, chapter: 3, verse: 5 }], status: 'answered', hist: [], created: t0 - 7 * day1,
    answers: [{ id: 'demoans1', by: '김은혜 목사', src: '주일 설교', d: D(6), x: '말씀으로 씻어 새롭게 하심으로 들었다.', at: t0 - 6 * day1 }, { id: 'demoans2', by: '이믿음 집사', src: '성경공부', d: D(3), x: '에스겔 36장 25-27절과 함께 읽어 보면 좋다고 함.', at: t0 - 3 * day1 }] });
  for (const f of [{ q: '사랑' }, { q: '로마서 8장 28절', r: V(44, 8, 28) }, { q: '평안' }]) addFind(f);
  localStorage.setItem('dailybible.demoSeeded', DEMO_SEED);
}
