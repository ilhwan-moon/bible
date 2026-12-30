import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { BOOKS, ZH_BOOKS } from '../js/books.js';
import { groupChurchWeeks } from '../js/progress-sum.js';
import { addBookmarks, MAX_BOOKMARKS } from '../js/bookmarks.js';
import { parsePlanEntry, parseRef, matchBooks } from '../js/ref.js';
import { reconcile } from '../js/sync.js';
import { switchVersions } from '../js/data.js';
import { makeEntry, matches, parseQuery, ranges } from '../js/match.js';
import { PLANS, addDays, itemsOn, planEnd, setChurchData, split, weekday } from '../js/plans.js';
import { bookMap, cleanProgress, day, markRead, mergeProgress, remember, review, setDone, stats, summary, top, topBooks, unmarkRead } from '../js/progress.js';
import { isDate, isPlanId } from '../js/plans.js';

const one = s => parseRef(s)[0];
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('교회 묵상 날짜를 일요일 시작 주로 묶고 월 경계에서도 유지한다', () => {
  assert.deepEqual(groupChurchWeeks(['2026-12-01', '2026-12-05', '2026-12-06']).map(g => [g.start, g.days.length]),
    [['2026-11-29', 2], ['2026-12-06', 1]]);
});

test('설계의 입력 예시', () => {
  for (const s of ['마 8:23', '마태 8 23', '마태복음 8장 23절', 'Matt 8:23', 'Mateo 8:23']) {
    assert.deepEqual(parseRef(s), [{ book: 39, chapter: 8, verse: 23 }], s);
  }
  assert.deepEqual(parseRef('ㅁㅌ'), [{ book: 39, chapter: null, verse: null }]);
});

test('그 밖의 입력', () => {
  assert.deepEqual(one('고전13:4'), { book: 45, chapter: 13, verse: 4 });
  assert.deepEqual(one('1 Cor 13'), { book: 45, chapter: 13, verse: null });
  assert.deepEqual(one('I Juan 1:9'), { book: 61, chapter: 1, verse: 9 });
  assert.deepEqual(one('시 119:9-11'), { book: 18, chapter: 119, verse: 9 });
  assert.deepEqual(one('시편 23편'), { book: 18, chapter: 23, verse: null });
  assert.deepEqual(one('요한일서 1장 9절'), { book: 61, chapter: 1, verse: 9 });
  assert.deepEqual(one('génesis 1'), { book: 0, chapter: 1, verse: null });
  assert.deepEqual(one('유 5'), { book: 64, chapter: 1, verse: 5 });
  assert.deepEqual(one('요 3:16'), { book: 42, chapter: 3, verse: 16 });
  assert.deepEqual(parseRef('마 99'), []);
  assert.deepEqual(parseRef('없는책 1'), []);
  assert.deepEqual(parseRef(''), []);
});

test('모든 책은 이름과 약자로 찾힌다', () => {
  BOOKS.forEach((b, i) => { for (const n of [b[0], b[1], b[2], b[4]]) assert.deepEqual(matchBooks(n), [i], n); });
});

test('교회 묵상 일정표', () => {
  assert.deepEqual(parsePlanEntry('호세아 14장 / 요엘 1장').map(r => [r.book, r.chapter]), [[27, 14], [28, 1]]);
  assert.deepEqual(parsePlanEntry('호세아 12-13장').map(r => r.chapter), [12, 13]);
  assert.deepEqual(parsePlanEntry('(복습/묵상)'), []);
});

test('검색 규칙', () => {
  const ko = makeEntry('하나님이 세상을 이처럼 사랑하사', 'ko');
  assert.ok(matches(ko, parseQuery('이처럼사랑', 'ko')));
  assert.ok(matches(ko, parseQuery('사랑 하나님', 'ko')));
  assert.ok(!matches(ko, parseQuery('사랑 믿음', 'ko')));
  assert.ok(!matches(ko, parseQuery('"이처럼사랑"', 'ko')));
  assert.ok(matches(ko, parseQuery('"이처럼 사랑"', 'ko')));
  assert.ok(matches(makeEntry('Porque de tal manera amó Dios', 'es'), parseQuery('AMO dios', 'es')));
  const text = '이처럼 사랑하사';
  assert.deepEqual(ranges(text, parseQuery('이처럼사랑', 'ko'), 'ko').map(([a, b]) => text.slice(a, b)), ['이처럼 사랑']);
});

test('로그인할 때 기록 합치기', () => {
  const mark = chapter => ({ book: 0, chapter, verse: null });
  const local = { updatedAt: 20, marks: [mark(1)], recent: [] };
  const remote = { updatedAt: 10, marks: [mark(2)], recent: [], owner: 'a' };
  assert.deepEqual(reconcile(local, remote, 'a').marks.map(m => m.chapter), [2, 1]); // 새 기기: 계정 기록을 지우지 않음
  assert.deepEqual(reconcile({ ...local, owner: 'a' }, remote, 'a').marks.map(m => m.chapter), [1]); // 같은 기기: 새 것
  assert.deepEqual(reconcile({ ...local, owner: 'b' }, remote, 'a').marks.map(m => m.chapter), [2]);
  assert.deepEqual(reconcile({ ...local, owner: 'b' }, null, 'a').marks, []);
  assert.deepEqual(reconcile(local, null, 'a').marks.map(m => m.chapter), [1]);
});

test('책갈피는 4개까지 추가하고 초과 시 기존 항목을 보존한다', () => {
  const mark = chapter => ({ book: 0, chapter, verse: null });
  const three = [mark(1), mark(2), mark(3)];
  assert.equal(MAX_BOOKMARKS, 4);
  assert.deepEqual(addBookmarks(three, [mark(2), mark(4)]).map(m => m.chapter), [4, 1, 2, 3]);
  assert.equal(addBookmarks(three, [mark(4), mark(5)]), null);
  assert.deepEqual(three.map(m => m.chapter), [1, 2, 3]);
});

test('언어를 바꿔도 나란히 보는 번역 수는 그대로', () => {
  assert.deepEqual(switchVersions(['krv', 'web', 'rvr'], 'ko', 'es'), ['rvr', 'web', 'krv']);
  assert.deepEqual(switchVersions(['krv', 'kjv'], 'ko', 'en'), ['web', 'kjv']);
  assert.deepEqual(switchVersions(['kjv', 'krv'], 'ko', 'es'), ['kjv', 'krv']);
});

test('본문 파일: 5개 번역 × 66권, 장 수 일치', () => {
  for (const v of ['krv', 'kjv', 'web', 'rvr', 'cuv']) BOOKS.forEach((b, i) => {
    const chapters = JSON.parse(read(`data/${v}/${i + 1}.json`));
    assert.equal(chapters.length, b[3], `${v} ${b[1]}`);
    assert.ok(chapters.every(c => c.some(Boolean)), `${v} ${b[1]}`);
  });
});

test('화면이 쓰는 id·글·저장 파일이 모두 있다', async () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/id="(\w+)"/g)].map(m => m[1]));
  for (const f of ['app', 'finder', 'search', 'settings', 'planner']) for (const m of read(`js/${f}.js`).matchAll(/\$\('(\w+)'\)/g)) assert.ok(ids.has(m[1]), `${f}: #${m[1]}`);
  const { T } = await import('../js/i18n.js');
  for (const lang of ['en', 'es']) assert.deepEqual(Object.keys(T[lang]), Object.keys(T.ko));
  for (const m of html.matchAll(/data-(?:t|label)="(\w+)"/g)) assert.ok(T.ko[m[1]], m[1]);
  for (const m of read('sw.js').match(/\[('app'[^\]]*)\]/)[1].matchAll(/'(\w+)'/g)) assert.ok(existsSync(new URL(`../js/${m[1]}.js`, import.meta.url)), m[1]);
});

const chaptersOf = plan => { const out = []; for (let d = plan.start; d <= planEnd(plan); d = addDays(d, 1)) out.push(...itemsOn(plan, d)); return out; };
const key = r => `${r.book}.${r.chapter}`;

test('통독 읽기표는 성경 1189장을 빠짐없이 한 번씩, 차례대로', () => {
  for (const id of ['canon', 'bible90', 'ot3nt1', 'genre', 'chrono']) {
    const all = chaptersOf({ id, start: '2027-01-01' });
    assert.equal(all.length, 1189, id);
    assert.equal(new Set(all.map(key)).size, 1189, id);
  }
  const canon = chaptersOf({ id: 'canon', start: '2027-01-01' });
  assert.deepEqual(canon.slice(0, 2), [{ book: 0, chapter: 1 }, { book: 0, chapter: 2 }]);
  assert.equal(planEnd({ id: 'canon', start: '2027-01-01' }), '2027-12-31');
  assert.ok(Array.from({ length: 365 }, (_, i) => itemsOn({ id: 'canon', start: '2027-01-01' }, addDays('2027-01-01', i)).length).every(n => n >= 1 && n <= 12));
});

test('신약 주 5일: 평일만, 260장', () => {
  const plan = { id: 'nt5', start: '2027-01-03' }; // 일요일
  assert.deepEqual(itemsOn(plan, '2027-01-03'), []);
  assert.deepEqual(itemsOn(plan, '2027-01-04'), [{ book: 39, chapter: 1 }]);
  const all = chaptersOf(plan);
  assert.equal(all.length, 260);
  assert.ok(weekday(planEnd(plan)) % 6);
});

test('시편·잠언 매달, 10개 목록', () => {
  const plan = { id: 'psprov', start: '2027-01-01' };
  assert.deepEqual(itemsOn(plan, '2027-01-05').map(key), ['18.5', '18.35', '18.65', '18.95', '18.125', '19.5']);
  assert.ok(itemsOn(plan, '2027-02-28').map(key).includes('19.31')); // 짧은 달 마지막 날에 남은 날까지
  const ps = new Set(); for (let d = '2027-03-01'; d <= '2027-03-31'; d = addDays(d, 1)) itemsOn(plan, d).filter(r => r.book === 18).forEach(r => ps.add(r.chapter));
  assert.equal(ps.size, 150);
  assert.equal(itemsOn({ id: 'lists10', start: '2027-01-01' }, '2027-01-01').length, 10);
});

test('교회 일정표 (지금은 꺼 둠: config 의 readingPlan 을 살리면 다시 켜짐)', () => {
  setChurchData('lacc', { '2026-12-05': [{ book: 27, chapter: 14 }, { book: 28, chapter: 1 }] });
  const plan = { id: 'church:lacc', start: '2026-12-01' };
  assert.equal(itemsOn(plan, '2026-12-05').length, 2);
  assert.deepEqual(itemsOn(plan, '2026-12-06'), []);
  assert.ok(!isPlanId('church:lacc') && !isPlanId('church:none') && !isPlanId('x'));
});

test('나누기는 하루 분량을 고르게', () => {
  const days = split(chaptersOf({ id: 'canon', start: '2027-01-01' }), 10);
  assert.equal(days.flat().length, 1189);
  assert.ok(days.every(d => d.length));
});

test('끝까지 읽으면 체크: 오늘 것 먼저, 없으면 밀린 날', () => {
  const s = { plans: [{ id: 'canon', year: 2027, start: '2027-01-01' }], done: {}, log: {} };
  const plan = s.plans[0];
  const [d1] = itemsOn(plan, '2027-01-01'), [d3] = itemsOn(plan, '2027-01-03');
  assert.ok(markRead(s, d3, '2027-01-03'));
  assert.ok(day(s, plan, '2027-01-03')[0].done);
  markRead(s, d1, '2027-01-03');
  assert.ok(day(s, plan, '2027-01-01')[0].done);
  assert.deepEqual(s.log['2027-01-03'], [key(d3), key(d1)]);
  assert.equal(markRead(s, d1, '2027-01-03'), false);
  const sum = summary(s, plan, '2027-01-03');
  assert.equal(sum.done, 2);
  assert.ok(sum.missed.includes('2027-01-01') && sum.missed.includes('2027-01-02'));
  assert.equal(sum.actual.at(-1)[1], 2);
  assert.equal(sum.planned.at(-1)[1], 1189);
});

test('읽음 취소: 그날 기록과 그날 한 체크만 풀기', () => {
  const s = { plans: [{ id: 'canon', year: 2027, start: '2027-01-01' }], done: {}, log: {} };
  const plan = s.plans[0];
  const [d1] = itemsOn(plan, '2027-01-01');
  markRead(s, d1, '2027-01-01');
  const [d2] = itemsOn(plan, '2027-01-02');
  markRead(s, d2, '2027-01-02');
  assert.ok(unmarkRead(s, d2, '2027-01-02'));
  assert.equal(s.log['2027-01-02'], undefined);
  assert.equal(day(s, plan, '2027-01-02')[0].done, false);
  assert.ok(day(s, plan, '2027-01-01')[0].done);
  assert.equal(unmarkRead(s, d2, '2027-01-02'), false);
});

test('통계: 연속 읽은 날·이번 주·66권', () => {
  const s = { plans: [], done: {}, log: { '2027-01-01': ['0.1'], '2027-01-02': ['0.2', '0.3'], '2027-01-04': ['0.4'], '2027-01-05': ['30.1'] } };
  const st = stats(s, '2027', '2027-01-05');
  assert.equal(st.chapters, 5);
  assert.equal(st.streak, 2);
  assert.equal(st.best, 2);
  assert.equal(st.week, 2); // 1월 3일(일)부터
  assert.equal(bookMap(s, '2027')[30], 1);
  assert.equal(bookMap(s, '2027')[0], 4 / 50);
});

test('기록 정리와 두 기기 합치기', () => {
  const bad = { plans: [{ id: 'canon', year: 2027, start: '2027-01-01' }, { id: 'nope', year: 2027, start: '2027-01-01' }, { id: 'bible90', year: 2027, start: '2027-02-01' }, { id: 'nt5', year: 2027, start: '2027-03-01' }],
    done: { '2027:canon': { '2027-01-01': { 0: '2027-01-01', x: 'y' } } }, log: { '2027-01-01': ['0.1', '0.99', '0.1'], bad: ['0.1'] } };
  const c = cleanProgress(bad, isPlanId, isDate);
  assert.deepEqual(c.plans.map(p => p.id), ['canon', 'bible90']);
  assert.deepEqual(c.done, { '2027:canon': { '2027-01-01': { 0: '2027-01-01' } } });
  assert.deepEqual(c.log, { '2027-01-01': ['0.1'] });
  const m = mergeProgress(c, { plans: [{ id: 'canon', year: 2027, start: '2027-01-01' }], done: {}, log: { '2027-01-01': ['0.2'] } });
  assert.deepEqual(m.log['2027-01-01'], ['0.1', '0.2']);
  assert.equal(m.plans.length, 2);
  const s = { done: {} };
  setDone(s, { id: 'canon', year: 2027 }, '2027-01-01', 0, true, '2027-01-01');
  setDone(s, { id: 'canon', year: 2027 }, '2027-01-01', 0, false);
  assert.deepEqual(s.done, {});
  assert.equal(PLANS.length, 9);
});

test('맥체인: 365일, 하루 4곳, 성경 전체를 덮음', () => {
  const plan = { id: 'mcheyne', start: '2027-01-01' };
  assert.deepEqual(itemsOn(plan, '2027-01-01').map(key), ['0.1', '39.1', '14.1', '43.1']);
  const all = chaptersOf(plan);
  assert.equal(new Set(all.map(key)).size, 1189);
  assert.ok(all.some(r => r.book === 18 && r.chapter === 119 && r.from === 25 && r.to === 48));
  const chrono = chaptersOf({ id: 'chrono', start: '2027-01-01' });
  assert.ok(chrono.findIndex(r => r.book === 17) < chrono.findIndex(r => r.book === 0 && r.chapter === 12)); // 욥기는 창세기 12장 전에
});

test('내 말씀 기록과 되돌아보기', () => {
  const s = { plans: [], done: {}, log: { '2027-03-01': ['30.1'] }, history: {} };
  for (const k of ['42.3', '42.3', '0.1']) remember(s, 'opens', k, '2027-03-01');
  remember(s, 'terms', '사랑', '2027-03-01');
  remember(s, 'opens', '42.3', '2026-12-01');
  assert.deepEqual(top(s, 'opens', '2027'), [['42.3', 2], ['0.1', 1]]);
  assert.deepEqual(top(s, 'opens', null)[0], ['42.3', 3]);
  assert.deepEqual(topBooks(s, '2027'), [[42, 2], [0, 1]]);
  const r = review(s, '2027', '2027-12-31');
  assert.equal(r.days, 1);
  assert.deepEqual(r.finished, [30]);
  assert.deepEqual(r.term, ['사랑', 1]);
  const c = cleanProgress({ history: { 2027: { opens: { '42.3': 2, '0.999': 1 }, terms: { x: 1.5 } }, bad: {} } }, isPlanId, isDate);
  assert.deepEqual(c.history, { 2027: { opens: { '42.3': 2 } } });
});

test('매일 알림 글과 보낼 때', async () => {
  const { message, due, weekVerse, label } = await import('../js/notify-text.js');
  const state = { plans: [{ id: 'canon', year: 2027, start: '2027-01-01' }], done: {} };
  const m = message(state, '2027-01-01', 'ko', null);
  assert.equal(m.title, '매일 성경');
  assert.match(m.body, /^오늘 읽을 곳: 창세기 1장/);
  const all = { ...state, done: { '2027:canon': { '2027-01-01': Object.fromEntries(itemsOn(state.plans[0], '2027-01-01').map((_, i) => [i, '2027-01-01'])) } } };
  assert.equal(message(all, '2027-01-01', 'ko', null), null); // 다 읽었으면 보내지 않음
  assert.equal(message({ plans: [] }, '2027-01-01', 'en', null).body, 'Spend a moment in the Word today.');
  assert.equal(label({ book: 18, chapter: 119, from: 25, to: 48 }, 'ko'), '시편 119편 25–48절');
  const memory = { anchors: [{ week: '2026-09-06', index: 1 }], entries: [{ r: ['a'], v: [] }, { r: ['살후 1:7~9', 'x', 'y'], v: [{ ko: '가' }] }, { r: ['다음', 'n', 'n'], v: [{ ko: '나' }] }] };
  assert.equal(weekVerse(memory, '2026-09-06', 'ko').ref, '살후 1:7~9');
  assert.equal(weekVerse(memory, '2026-09-12', 'ko').ref, '살후 1:7~9'); // 같은 주 토요일
  assert.equal(weekVerse(memory, '2026-09-13', 'ko').ref, '다음');
  assert.match(message({ plans: [] }, '2026-09-13', 'ko', memory).body, /이번 주 성구암송: 다음 나/);
  // 기준 주가 둘이면(주보가 한 주 건너뜀) 새 기준을 따르고, 교회마다 자기 순서를 쓴다
  const multi = { ...memory, anchors: [...memory.anchors, { week: '2026-09-20', index: 1 }], churches: { sf: [{ week: '2026-09-20', index: 2 }] } };
  assert.equal(weekVerse(multi, '2026-09-20', 'ko').ref, '살후 1:7~9');
  assert.match(message({ plans: [], church: 'sf' }, '2026-09-20', 'ko', multi).body, /이번 주 성구암송: 다음 나/);
  assert.equal(weekVerse(multi, '2026-09-20', 'ko', 'corona'), null); // 순서를 모르는 교회에는 다른 교회 말씀을 보내지 않음
  const at = iso => new Date(iso);
  assert.deepEqual(due({ time: '07:00', tz: 'America/Los_Angeles' }, at('2026-12-06T15:10:00Z')), { date: '2026-12-06', send: true });
  assert.equal(due({ time: '07:00', tz: 'America/Los_Angeles' }, at('2026-12-06T14:50:00Z')).send, false);
  assert.equal(due({ time: '07:00', tz: 'America/Los_Angeles', lastSent: '2026-12-06' }, at('2026-12-06T15:10:00Z')).send, false);
  assert.equal(due({ time: '07:00', tz: 'Asia/Seoul' }, at('2026-12-06T22:30:00Z')).date, '2026-12-07');
  // 오래 멈췄다 다시 돌아도 밀린 날은 보내지 않고, 오늘 것 하나만
  assert.deepEqual(due({ time: '07:00', tz: 'America/Los_Angeles', lastSent: '2026-12-12' }, at('2026-12-25T15:10:00Z')), { date: '2026-12-25', send: true });
  assert.equal(due({ time: '07:00', tz: 'America/Los_Angeles', lastSent: '2026-12-12' }, at('2026-12-25T19:00:00Z')).send, false);
});

test('형광펜·아이콘: 칠하기, 지우기, 정리, 합치기', async () => {
  const { cleanMarks, iconCounts, listMarks, marksIn, mergeMarks, setMarks } = await import('../js/study.js');
  const hl = {};
  setMarks(hl, { book: 42, chapter: 3 }, [16, 17], { c: 'yellow' }, { 16: '하나님이 세상을 이처럼 사랑하사' }, 100);
  assert.deepEqual(marksIn(hl, 42, 3)[16], { c: 'yellow', x: '하나님이 세상을 이처럼 사랑하사', t: 100 });
  setMarks(hl, { book: 42, chapter: 3 }, [16], { i: '❤️' }, {}, 200);
  assert.equal(hl['42.3.16'].c, 'yellow');
  assert.equal(hl['42.3.16'].i, '❤️');
  setMarks(hl, { book: 42, chapter: 3 }, [17], { c: null }, {}, 300);
  assert.equal(hl['42.3.17'], undefined, '색도 아이콘도 없으면 지움');
  assert.deepEqual(iconCounts(hl), [['❤️', 1]]);
  assert.equal(listMarks(hl, { color: 'green' }).length, 0);
  assert.equal(listMarks(hl, { icon: '❤️' })[0].verse, 16);
  assert.deepEqual(cleanMarks({ '42.3.16': { c: 'magenta' }, '99.1.1': { c: 'yellow' }, '42.99.1': { c: 'yellow' }, '0.1.1': { c: 'blue', i: '🙏', x: 1, t: 5 } }), { '0.1.1': { c: 'blue', i: '🙏', t: 5 } });
  assert.deepEqual(mergeMarks({ a: { c: 'yellow', t: 1 } }, { a: { c: 'blue', t: 2 }, b: { c: 'pink', t: 1 } }), { a: { c: 'blue', t: 2 }, b: { c: 'pink', t: 1 } });
});

test('노트: 정리, 구절 연결, 목록, 합치기', async () => {
  const { cleanNote, listNotes, mergeNotes, notebooksOf, notesIn, rangesOf } = await import('../js/study.js');
  assert.deepEqual(rangesOf({ book: 42, chapter: 3 }, new Set([18, 16, 17, 20])), [{ book: 42, chapter: 3, verse: 16, to: 18 }, { book: 42, chapter: 3, verse: 20 }]);
  assert.equal(cleanNote({ id: 'x' }), null, 'id 가 짧으면 버림');
  const a = cleanNote({ id: 'aaaa1', nb: 'prayer', title: '기도', body: '가족 건강', refs: [{ book: 42, chapter: 3, verse: 16, to: 18 }, { book: 99, chapter: 1 }], status: 'praying', updated: 10 });
  assert.equal(a.refs.length, 1);
  const b = cleanNote({ id: 'bbbb2', nb: '수요 성경공부', title: '', body: '요한복음 3장 전체', refs: [{ book: 42, chapter: 3 }], updated: 20 });
  assert.equal(b.refs[0].verse, null);
  const notes = { [a.id]: a, [b.id]: b };
  const inCh = notesIn(notes, 42, 3);
  assert.deepEqual(Object.keys(inCh).map(Number).sort((x, y) => x - y), [0, 16, 17, 18]);
  assert.deepEqual(listNotes(notes, { ref: { book: 42, chapter: 3, verse: 17 } }).map(n => n.id), ['bbbb2', 'aaaa1']);
  assert.deepEqual(listNotes(notes, { q: '건강' }).map(n => n.id), ['aaaa1']);
  assert.deepEqual(listNotes(notes, { nb: '수요 성경공부' }).map(n => n.id), ['bbbb2']);
  assert.ok(notebooksOf(notes).includes('수요 성경공부'));
  const merged = mergeNotes(notes, { aaaa1: { id: 'aaaa1', deleted: true, updated: 30 } });
  assert.equal(merged.aaaa1.deleted, true, '다른 기기에서 지운 것');
  assert.equal(listNotes(merged).length, 1);
});

test('마이홈 기록 옮기기: 글자 위치 맞추기, 노트북, 구절', async () => {
  const { convertMyHome, locate, toTime } = await import('../js/myhome.js');
  const { segments } = await import('../js/study.js');
  assert.deepEqual(locate('태초에 말씀이 계셨으니 이 말씀이', '말씀이', 13), [15, 18]);
  assert.deepEqual(locate('벨사살왕 삼년에', '벨사살 왕', 0), [0, 4], '띄어쓰기가 달라도');
  assert.equal(locate('가나다', '라마', 0), null);
  assert.equal(toTime('12/1/2026 9:00:00'), Date.UTC(2026, 11, 1, 12));
  const text = { '18.28.1': '여호와여 내가 주께 부르짖으오니 나의 반석이여 내게 귀를 막지 마소서', '42.3.16': '하나님이 세상을 이처럼 사랑하사' };
  const r = convertMyHome({ app: 'myhome', highlights: [
    { book: '18', chap: '28', verse: '1', color: 'yellow', text: '반석이여', date: '12/4/2026', start: '21', end: '25' },
    { book: '42', chap: '3', verse: '16', color: 'pink', text: '하나님이 세상을 이처럼 사랑하사', date: '12/5/2026' },
    { book: '1', chap: '1', verse: '1', color: 'blue', text: '없음', date: '' },
  ], notes: [
    { id: 'bi_1_ab', title: '기도', body: '응답', notebook: '기도제목', passage: '빌2', date: '12/1/2026' },
    { id: 'bi_2_cd', title: '', body: '', notebook: '' },
  ] }, (b, c, v) => text[`${b}.${c}.${v}`] || '');
  assert.deepEqual(r.counts, { whole: 1, parts: 1, notes: 1, words: 0, skipped: 1 });
  assert.equal(r.hl['42.3.16'].c, 'pink');
  const p = r.hl['18.28.1'].p[0];
  assert.equal(text['18.28.1'].slice(p[0], p[1]), '반석이여');
  assert.deepEqual(segments(text['18.28.1'], r.hl['18.28.1'].p, 'krv').filter(s => s[1]), [['반석이여', 'yellow']]);
  assert.equal(r.notes[0].nb, 'prayer');
  assert.equal(r.notes[0].status, 'praying');
  assert.deepEqual(r.notes[0].refs, [{ book: 49, chapter: 2, verse: null }]);
});

test('낱말 뜻·단어장', async () => {
  const { addWord, candidates, cleanWords, glossOf, hasWord, mergeWords } = await import('../js/study.js');
  assert.deepEqual(glossOf('긍휼히').map(g => g[1]), ['긍휼']);
  assert.equal(glossOf('객사').length, 0, '흔한 짧은 앞부분은 토씨가 올 때만');
  assert.equal(glossOf('객이').length, 1);
  assert.equal(candidates('상고하여')[0], '상고하다');
  assert.equal(candidates('은혜를')[0], '은혜');
  assert.deepEqual(candidates('Grace,'), ['grace']);
  const words = [];
  const e = { w: '긍휼', m: '불쌍히 여겨 돌보아 줌.', s: '성경 낱말 풀이', book: 39, chapter: 5, verse: 7, x: '', memo: '' };
  addWord(words, e, 1); addWord(words, e, 2);
  assert.equal(words.length, 1);
  assert.ok(hasWord(words, e));
  assert.equal(cleanWords([{ w: '', m: 'x' }, { w: '은혜', book: 99, chapter: 1, verse: 1 }])[0].book, undefined);
  assert.equal(mergeWords(words, [{ ...e, t: 5 }, { ...e, w: '은혜', t: 3 }]).length, 2);
});

test('기도제목: 연도·대상·응답·이력 정리와 거르기', async () => {
  const { cleanNote, listNotes, prayStats, prayYear, setPrayStatus } = await import('../js/study.js');
  const a = cleanNote({ id: 'aaaa1', nb: 'prayer', title: '건강', status: 'praying', created: Date.UTC(2025, 3, 1), updated: 1,
    pray: { year: 'x', who: '어머니', on: 'bad', log: [{ d: '2025-04-02', x: '둘' }, { d: '2025-04-01', x: '하나' }, { d: 'no', x: '버림' }] } });
  assert.equal(a.pray.year, null);
  assert.equal(prayYear(a), 2025);
  assert.equal(a.pray.on, '');
  assert.deepEqual(a.pray.log.map(e => e.x), ['하나', '둘']);
  setPrayStatus(a, 'answered', '2026-01-05', '상태: 응답됨');
  assert.equal(a.pray.on, '2026-01-05');
  assert.equal(a.pray.log.at(-1).x, '상태: 응답됨');
  const b = cleanNote({ id: 'bbbb2', nb: 'prayer', title: '교회', status: 'closed', updated: 2, pray: { year: 2026, who: '교회' } });
  const c = cleanNote({ id: 'cccc3', nb: 'qt', title: 'x', status: 'weird', updated: 3 });
  assert.equal(c.status, ''); assert.equal(c.pray, undefined);
  const notes = { [a.id]: a, [b.id]: b, [c.id]: c };
  assert.deepEqual(listNotes(notes, { nb: 'prayer', year: 2026 }).map(n => n.id), ['bbbb2']);
  assert.deepEqual(listNotes(notes, { nb: 'prayer', who: '어머니' }).map(n => n.id), ['aaaa1']);
  assert.deepEqual(listNotes(notes, { nb: 'prayer', status: 'answered' }).map(n => n.id), ['aaaa1']);
  assert.deepEqual(listNotes(notes, { q: '응답됨' }).map(n => n.id), ['aaaa1'], '이력도 검색');
  const st = prayStats(listNotes(notes, { nb: 'prayer' }));
  assert.deepEqual(st.years, [2026, 2025]); assert.deepEqual(st.st, { praying: 0, answered: 1, closed: 1 });
});

test('노트북마다 칸: 정리·날짜순·설교자로 거르기', async () => {
  const { cleanNote, listNotes, nbStats, noteDay, fieldsOf } = await import('../js/study.js');
  for (const nb of ['sermon', 'qt', 'family', 'study']) assert.ok(fieldsOf(nb).some(([k]) => k === 'date'), nb);
  assert.deepEqual(fieldsOf('memo'), []);
  const a = cleanNote({ id: 'sss01', nb: 'sermon', title: 'A', updated: 5, f: { date: '2026-11-29', speaker: ' 이재준 목사 ', bogus: 'x', place: '', apply: '감사' } });
  assert.deepEqual(a.f, { date: '2026-11-29', speaker: '이재준 목사', apply: '감사' });
  const b = cleanNote({ id: 'sss02', nb: 'sermon', title: 'B', updated: 9, f: { date: '2025-10-05', speaker: '김목사' } });
  const c = cleanNote({ id: 'sss03', nb: 'sermon', title: 'C', updated: 1, f: { date: 'nope' } , created: Date.UTC(2026, 11, 6) });
  assert.equal(c.f, undefined === c.f ? undefined : c.f); assert.equal(noteDay(c), '2026-12-06');
  const notes = { a, b, c };
  assert.deepEqual(listNotes(notes, { nb: 'sermon' }).map(n => n.title), ['C', 'A', 'B'], '설교 날짜순');
  assert.deepEqual(listNotes(notes, { nb: 'sermon', tags: { speaker: '김목사' } }).map(n => n.title), ['B']);
  assert.deepEqual(listNotes(notes, { nb: 'sermon', year: 2025 }).map(n => n.title), ['B']);
  assert.deepEqual(listNotes(notes, { q: '감사' }).map(n => n.title), ['A'], '칸 내용도 검색');
  assert.deepEqual(nbStats(Object.values(notes), 'sermon').tags.speaker, ['이재준 목사', '김목사']);
});

test('기도 횟수: 날마다 더하고 주·달·전체로', async () => {
  const { cleanNote, addPrayed, prayTally, prayDays } = await import('../js/study.js');
  const n = cleanNote({ id: 'ppp01', nb: 'prayer', title: 'x', updated: 1, pray: { cnt: { '2026-11-30': 2, bad: 3, '2026-12-01': 0 } } });
  assert.deepEqual(n.pray.cnt, { '2026-11-30': 2 });
  assert.equal(addPrayed(n, '2026-12-06'), 1);
  assert.equal(addPrayed(n, '2026-12-06'), 2);
  addPrayed(n, '2026-12-03');
  // 2026-12-06 은 주일 → 이번 주는 그날부터
  assert.deepEqual(prayTally(n, '2026-12-06'), { total: 5, week: 2, month: 3, last: '2026-12-06', today: 2 });
  assert.deepEqual(prayTally(n, '2026-12-09'), { total: 5, week: 2, month: 3, last: '2026-12-06', today: 0 });
  assert.equal(prayDays([n, n])['2026-12-06'], 4);
  assert.equal(cleanNote(JSON.parse(JSON.stringify(n))).pray.cnt['2026-12-06'], 2, '저장했다 다시 읽어도');
});

test('회의 노트: 할 일 정리·지난 회의 할 일 이어 가기·회의록 글', async () => {
  const { cleanNote, carryActs, meetingText, actsDone } = await import('../js/study.js');
  const a = cleanNote({ id: 'mta1', nb: 'meeting', title: '임원회의', f: { date: '2026-12-06', mtype: '임원회의', time: '7pm', decide: '성탄 예배' }, acts: [{ x: '순서지', who: '김' }, { x: '음향', done: '2026-12-06' }, { x: ' ' }], updated: 1 });
  assert.equal(a.acts.length, 2); assert.ok(a.acts[0].id); assert.equal(a.f.time, undefined);
  assert.deepEqual(actsDone(a), { done: 1, total: 2 });
  const b = { id: 'mtb1', nb: 'meeting', f: { date: '2026-12-13', mtype: '임원회의' }, acts: [] };
  const c = carryActs({ mta1: a }, b);
  assert.equal(c.length, 1); assert.equal(c[0].x, '순서지'); assert.equal(c[0].from, a.acts[0].id);
  assert.equal(carryActs({ mta1: a }, { ...b, acts: c }).length, 0); // 이미 가져온 것은 다시 안 나옴
  assert.equal(carryActs({ mta1: a }, { ...b, f: { ...b.f, mtype: '교사 회의' } }).length, 0);
  const { composeForm } = await import('../js/form.js');
  const txt = meetingText({ ...a, ...composeForm(a, 'ko', '2026-12-06') }, k => k, () => '');
  assert.match(txt, /■ 결정\n성탄 예배/); assert.match(txt, /☐ 순서지 — 김/); assert.match(txt, /☑ 음향/);
});

test('글 속 말씀 찾기: 요 3:16 · 요한복음 3장 16-18절 · 시 23편 · John 3:16 (날짜·시간은 아님)', async () => {
  const { findRefs } = await import('../js/ref.js');
  const r = findRefs('오늘 요 3:16 과 요한복음 3장 16-18절, 시 23편. 1 Cor 13:4-7 끝');
  assert.deepEqual(r.map(f => f.text), ['요 3:16', '요한복음 3장 16-18절', '시 23편', '1 Cor 13:4-7']);
  assert.deepEqual(r[1].ref, { book: 42, chapter: 3, verse: 16, to: 18 });
  assert.deepEqual(findRefs('2026년 12월 6일 3:30에 회의, 예배 3:00'), []);
  assert.deepEqual(findRefs('창 51:1'), []); // 창세기는 50장까지
});

test('notes: sort, group and search by verse', async () => {
  const { sortNotes, groupNotes, noteGroups, noteViewDefault, listNotes } = await import('../js/study.js');
  const mk = (id, date, f = {}, refs = [], extra = {}) => ({ id, nb: 'sermon', title: id, body: '', refs, f: { date, ...f }, created: 1, updated: Number(date.replace(/-/g, '')), ...extra });
  const ns = [mk('b', '2026-11-02', { speaker: '김' }, [{ book: 42, chapter: 3, verse: 16 }]), mk('a', '2026-12-01', { speaker: '이' }), mk('c', '2026-12-05', { speaker: '이' }, [{ book: 0, chapter: 1 }])];
  assert.deepEqual(sortNotes(ns, 'date').map(n => n.id), ['c', 'a', 'b']);
  assert.deepEqual(sortNotes(ns, 'old').map(n => n.id), ['b', 'a', 'c']);
  assert.deepEqual(sortNotes(ns, 'title').map(n => n.id), ['a', 'b', 'c']);
  assert.deepEqual(sortNotes(ns, 'bible').map(n => n.id), ['c', 'b', 'a']);
  const byMonth = groupNotes(sortNotes(ns, 'date'), 'month');
  assert.deepEqual(byMonth.map(g => [g.key, g.items.length]), [['2026-12', 2], ['2026-11', 1]]);
  assert.deepEqual(groupNotes(ns, 'speaker').map(g => g.key), ['이', '김']);
  assert.deepEqual(groupNotes(ns, 'book').map(g => g.key), ['0', '42', '']); // 말씀 없는 노트는 끝
  assert.deepEqual(groupNotes(ns, '')[0].items.length, 3);
  assert.ok(noteGroups('meeting').includes('mtype') && noteViewDefault('meeting').group === 'day');
  const db = Object.fromEntries(ns.map(n => [n.id, n]));
  assert.deepEqual(listNotes(db, { q: '요한복음' }).map(n => n.id), ['b']);
  assert.deepEqual(listNotes(db, { q: '요 3:16' }).map(n => n.id), ['b']);
  assert.deepEqual(listNotes(db, { q: 'genesis' }).map(n => n.id), ['c']);
});

test('church: sermon topic line from the bulletin', async () => {
  const { sermonTopic, sermonHeadline, nextEvent } = await import('../js/church.js');
  const bl = { date: '2026-12-06', ko: null,
    en: { hymns: ['※ Sermon Topic/Ending Praise : Ephesians 5 - Nourishes and Cherishes', 'Hymn 470'] },
    es: { hymns: ['※ 말씀 주제 / 찬양 : 에베소서 5장 - 양육하여 보호하기를', '찬송가 470장', '※Tema de Palabra /Alabanza : Efesios cap. 5 - La sustenta y la cuida'] } };
  assert.deepEqual(sermonTopic(bl, 'ko'), { scripture: '에베소서 5장', title: '양육하여 보호하기를' });
  assert.deepEqual(sermonTopic(bl, 'en'), { scripture: 'Ephesians 5', title: 'Nourishes and Cherishes' });
  assert.deepEqual(sermonTopic(bl, 'es'), { scripture: 'Efesios cap. 5', title: 'La sustenta y la cuida' });
  assert.equal(sermonTopic({ en: { hymns: ['Hymn 1'] } }, 'ko'), null);
  assert.equal(sermonHeadline(bl, 'en'), 'Nourishes and Cherishes');
  assert.equal(sermonHeadline({ en: { sermonTitle: 'Preacher' } }, 'en'), '');
  const ev = [{ title: 'SUN-P EZRA', start: '2026-12-13', end: '2026-12-13' }, { title: 'Meeting', start: '2026-12-13', end: '2026-12-13' }];
  assert.equal(nextEvent(ev, '2026-12-07').title, 'Meeting');
  assert.equal(nextEvent([], '2026-12-07'), null);
});

test('sermon videos: this Sunday first, re-upload of the same sermon shown once', async () => {
  const { pickSermons } = await import('../js/church.js');
  const vs = [{ id: 'full', title: 'Care - pastor Ezra Lee', date: '2026-12-07', sun: false },
    { id: 'live', title: 'Care - P. Ezra Lee', date: '2026-12-06', sun: true },
    { id: 'r4', title: 'Retreat Sermon 4 - P. Lee', date: '2026-11-30', sun: false },
    { id: 'r3', title: 'Retreat Sermon 3 - P. Lee', date: '2026-11-29', sun: true }];
  assert.deepEqual(pickSermons(vs, '2026-12-07').map(v => [v.id, v.date]), [['full', '2026-12-06'], ['r4', '2026-11-30']]);
  assert.deepEqual(pickSermons([{ id: 'wed', title: 'Wed', date: '2026-12-09', sun: false }, ...vs], '2026-12-09').map(v => v.id), ['full', 'wed']);
  assert.deepEqual(pickSermons([], '2026-12-07'), []);
});

test('verse of the day: one translation in the chosen language', async () => {
  const { verseVersion } = await import('../js/data.js');
  assert.equal(verseVersion(['krv', 'web'], 'ko'), 'krv');
  assert.equal(verseVersion(['krv', 'kjv'], 'en'), 'kjv');
  assert.equal(verseVersion(['krv'], 'es'), 'rvr');
});

test('memory verse: same week as the memory app, streak, sync keeps the newer side', async () => {
  const { memoryWeek, memoryText, memoryStreak, cleanMemorized } = await import('../js/memory.js');
  const { mergeRemote } = await import('../js/sync.js');
  const entries = Array.from({ length: 10 }, (_, i) => ({ c: ['성경', 'The Bible', 'La Biblia'], r: [`요 ${i + 1}:1`, `John ${i + 1}:1`, `Juan ${i + 1}:1`], v: [{ v: `${i + 1}:1`, ko: '가나 다라', en: 'a b', es: 'c d' }] }));
  const data = { anchors: [{ week: '2026-09-06', index: 7 }], entries };
  assert.equal(memoryWeek(data, '2026-09-06').index, 7);
  assert.equal(memoryWeek(data, '2026-09-12').index, 7); // 토요일도 같은 주
  assert.equal(memoryWeek(data, '2026-09-13').index, 8);
  assert.equal(memoryWeek(data, '2026-12-07').week, '2026-12-06');
  assert.equal(memoryWeek(data, '2026-12-07').index, (7 + 13) % 10);
  assert.deepEqual(memoryText(entries[0], 'en'), { ref: 'John 1:1', theme: 'The Bible', verses: [{ n: '1', text: 'a b' }] });
  const m = cleanMemorized({ '2026-12-06': '2026-12-07', '2026-11-29': '2026-11-30', '2026-11-15': '2026-11-16', bad: 1 });
  assert.equal(Object.keys(m).length, 3);
  assert.equal(memoryStreak(m, '2026-12-08'), 2);
  assert.equal(memoryStreak({ '2026-11-29': '2026-11-30' }, '2026-12-08'), 1); // 이번 주는 아직
  const merged = mergeRemote({ memorized: { '2026-12-06': '2026-12-07' }, updatedAt: 2 }, { memorized: { '2026-11-29': '2026-11-30' }, updatedAt: 1 });
  assert.deepEqual(merged.memorized, { '2026-12-06': '2026-12-07' });
});

test('양식 노트: 오늘 날짜가 든 본문, 저장 때 빈 항목 지우기, 본문에서 날짜·장소·할 일 읽기', async () => {
  const { formTemplate, pruneForm, readForm } = await import('../js/form.js');
  const tpl = formTemplate('meeting', 'ko', '2026-12-07');
  assert.equal(tpl, '■ 날짜·장소\n2026-12-07 (월)\n장소: \n\n■ 참석\n\n\n■ 말씀·안건\n\n\n■ 결정\n\n\n■ 할 일\n☐ ');
  assert.equal(pruneForm(tpl), '■ 날짜·장소\n2026-12-07 (월)');
  assert.equal(pruneForm('■ 내 제목\n\n■ 결정\n- \n\n■ 할 일\n☐ 순서지'), '■ 내 제목\n\n■ 할 일\n☐ 순서지');
  assert.equal(pruneForm('그냥 쓴 글'), '그냥 쓴 글');
  const r = readForm('■ 날짜·장소\n2026.12.9 19:30\n장소: 교육관\n회의: 임원회의\n\n■ 할 일\n☐ 순서지 — 김 (~12/20)\n☑ 음향\n간식', 'meeting',
    { f: { date: '2026-12-01', decide: '옛 값', speaker: '다른 노트북' }, acts: [{ id: 'abc1', x: '음향', done: '2026-12-02' }] }, '2026-12-07');
  assert.deepEqual(r.f, { date: '2026-12-09', time: '19:30', place: '교육관', mtype: '임원회의', speaker: '다른 노트북' });
  assert.deepEqual(r.acts.map(a => [a.id, a.x, a.who, a.due, a.done]), [[undefined, '순서지', '김', '2026-12-20', ''], ['abc1', '음향', '', '', '2026-12-02'], [undefined, '간식', '', '', '']]);
});

test('양식 노트: 예전 칸 내용은 모두 본문 하나로, 다시 읽어도 값이 같음', async () => {
  const { cleanNote, NOTE_FIELDS } = await import('../js/study.js');
  const { composeForm, readForm, checkAct } = await import('../js/form.js');
  for (const [nb, fields] of Object.entries(NOTE_FIELDS)) for (const lang of ['ko', 'en', 'es']) {
    const f = Object.fromEntries(fields.map(([k, kind]) => [k, kind === 'date' ? '2026-12-06' : kind === 'time' ? '19:30' : `값-${k}`]));
    if (f.next) f.next = '2026-12-20';
    const n = cleanNote({ id: 'form1', nb, body: '원래 본문', f, acts: nb === 'meeting' ? [{ x: '순서지', who: '김', due: '2026-12-10' }] : [], updated: 1 });
    const { body } = composeForm(n, lang, '2026-12-01');
    for (const v of ['원래 본문', ...Object.values(n.f).filter(v => v !== '2026-12-06'), '2026-12-06']) assert.ok(body.includes(v), `${nb} ${lang} ${v}`);
    const r = readForm(body, nb, n, '2026-12-07');
    for (const k of ['date', 'time', 'next', 'speaker', 'place', 'mtype', 'leader', 'group', 'series', 'lesson']) assert.equal(r.f[k], n.f[k], `${nb} ${lang} ${k}`);
    if (nb === 'meeting') assert.deepEqual(r.acts.map(a => [a.id, a.x, a.who, a.due]), [[n.acts[0].id, '순서지', '김', '2026-12-10']]);
    const saved = cleanNote({ ...n, body, one: 1, old: { body: n.body, f: n.f, acts: n.acts } });
    assert.equal(composeForm(saved, lang, '').body, body, '두 번 합치지 않음');
    assert.equal(saved.old.body, '원래 본문');
    if (nb === 'meeting') { checkAct(saved, saved.acts[0].id, '2026-12-07'); assert.match(saved.body, /☑ 순서지 — 김/); }
  }
  const html = composeForm({ nb: 'sermon', body: '굵게', html: '<b>굵게</b>', f: { date: '2026-12-06', apply: '<적용>' } }, 'ko', '');
  assert.ok(html.html.includes('<b>굵게</b>') && html.html.includes('&lt;적용&gt;'));
  assert.equal(composeForm({ nb: 'meeting', body: '칸 없이 쓴 글' }, 'ko', '2026-12-07').body, '칸 없이 쓴 글');
});

test('도구 막대 「말씀」: 절까지 적은 구절 읽기', async () => {
  const { verseRef } = await import('../js/ref.js');
  assert.deepEqual(verseRef('요 3:16'), { book: 42, chapter: 3, verse: 16 });
  for (const s of ['요 3:16-18', '요 3 16-18', '요한복음 3장 16-18절']) assert.deepEqual(verseRef(s), { book: 42, chapter: 3, verse: 16, to: 18 }, s);
  assert.equal(verseRef('요 3'), null);
  assert.equal(verseRef('아무 말'), null);
});

test('notes: archive hides from lists, archive view shows them, restore brings back', async () => {
  const { listNotes, cleanNote, setArchived } = await import('../js/study.js');
  const a = cleanNote({ id: 'aaaa1', nb: 'prayer', title: 'A', updated: 1 }), b = cleanNote({ id: 'bbbb2', nb: 'prayer', title: 'B', updated: 2 });
  const arc = cleanNote(setArchived(b, '2026-12-07'));
  assert.equal(arc.archived, '2026-12-07');
  assert.equal(cleanNote({ ...a, archived: 'x' }).archived, undefined);
  const db = { [a.id]: a, [b.id]: arc };
  assert.deepEqual(listNotes(db, { nb: 'prayer' }).map(n => n.id), ['aaaa1']);
  assert.deepEqual(listNotes(db, { nb: 'prayer', archived: true }).map(n => n.id), ['bbbb2']);
  assert.equal(cleanNote(setArchived(arc, '')).archived, undefined);
});

test('memory verse: 주보가 한 주 건너뛴 뒤 새 기준 주(anchors)를 따라 주차·구절이 맞는다 (2026-12 실제 사례)', async () => {
  const { memoryWeek } = await import('../js/memory.js');
  const entries = Array.from({ length: 8 }, (_, i) => ({ c: ['', '', ''], r: [`r${i}`, `r${i}`, `r${i}`], v: [] }));
  // 11-22 = 4 (요 1:1), 추수감사절 주(11-29)에는 주보가 없어 다음 주(12-06)가 5, 12-13 = 6
  const before = { anchors: [{ week: '2026-11-22', index: 4 }], entries };
  assert.equal(memoryWeek(before, '2026-12-06').index, 6); // 기준 주 갱신 전: 한 주 밀림(실제로 겪은 증상)
  const after = { anchors: [{ week: '2026-11-22', index: 4 }, { week: '2026-12-06', index: 5 }], entries };
  assert.equal(memoryWeek(after, '2026-12-06').index, 5);
  assert.equal(memoryWeek(after, '2026-12-12').index, 5); // 토요일은 같은 주
  assert.equal(memoryWeek(after, '2026-12-13').index, 6);
  assert.equal(memoryWeek(after, '2026-11-29').index, 5); // 지난 주도 앞 기준 주로 계산
  assert.equal(memoryWeek(after, '2026-11-22').index, 4);
});

test('형광펜 날짜: 올해는 월·일, 다른 해는 연도까지, 날짜 없으면 빈칸', async () => {
  const { markDate } = await import('../js/study.js');
  const now = Date.UTC(2026, 11, 14, 12);
  assert.equal(markDate(Date.UTC(2026, 11, 13, 20), 'ko', now), '12월 13일');
  assert.match(markDate(Date.UTC(2025, 2, 3, 20), 'ko', now), /^2025년 3월 3일$/);
  assert.equal(markDate(undefined, 'ko', now), '');
});

test('형광펜 묶기: 적으면 날짜별, 많으면 연·월별, 날짜 없는 것은 맨 끝', async () => {
  const { groupMarks, GROUP_DAY_MAX } = await import('../js/study.js');
  const now = new Date(2026, 11, 14, 12).getTime(), at = (m, d, h = 9) => new Date(2026, m, d, h).getTime();
  const few = [{ t: at(11, 13, 20) }, { t: at(11, 13, 8) }, {}, { t: at(11, 2) }];
  const g = groupMarks(few, 'ko', now);
  assert.deepEqual(g.map(x => [x.label, x.items.length, x.month]), [['12월 13일', 2, false], ['', 1, false], ['12월 2일', 1, false]].sort((a, b) => (a[0] === '') - (b[0] === '')));
  const many = Array.from({ length: GROUP_DAY_MAX + 1 }, (_, i) => ({ t: at(i < 30 ? 11 : 10, 1 + (i % 28)) }));
  const gm = groupMarks(many, 'ko', now);
  assert.deepEqual(gm.map(x => [x.label, x.items.length, x.month]), [['2026년 12월', 30, true], ['2026년 11월', 11, true]]);
});

test('노트 날짜별 묶기: 같은 날끼리, 많으면 연·월별', async () => {
  const { groupNotes, noteGroups, noteViewDefault, GROUP_DAY_MAX } = await import('../js/study.js');
  const n = (d, i) => ({ id: String(i), nb: 'memo', f: { date: d }, updated: i, body: '' });
  const few = [n('2026-12-13', 1), n('2026-12-13', 2), n('2026-12-10', 3)];
  assert.deepEqual(groupNotes(few, 'day').map(g => [g.key, g.items.length]), [['2026-12-13', 2], ['2026-12-10', 1]]);
  const many = Array.from({ length: GROUP_DAY_MAX + 1 }, (_, i) => n(i < 30 ? '2026-12-01' : '2026-11-02', i));
  assert.deepEqual(groupNotes(many, 'day').map(g => [g.key, g.items.length]), [['2026-12', 30], ['2026-11', 11]]);
  assert.ok(noteGroups('sermon').includes('day'));
  assert.equal(noteViewDefault('memo').group, 'day');
  assert.equal(noteViewDefault('study').group, 'group');
  assert.equal(noteViewDefault('prayer').group, '');
});

test('읽기표 카드: 기간과 하루 분량을 보여 주고 교회 일정표는 null', async () => {
  const { planInfo } = await import('../js/plans.js');
  assert.deepEqual(planInfo('canon'), { days: 365, perDay: 3 });
  assert.equal(planInfo('bible90').days, 90);
  assert.equal(planInfo('bible90').perDay, 13);
  assert.equal(planInfo('church:x'), null);
  for (const p of PLANS) { const i = planInfo(p.id); assert.ok(i.days > 0 && i.perDay >= 1, p.id); }
});

test('읽기표 도움말·안내 문구가 한·영·스 모두 있다', async () => {
  const { T } = await import('../js/i18n.js');
  for (const l of ['ko', 'en', 'es']) for (const k of ['planStartBtn', 'planBegin', 'planAddMore', 'planHow', 'planAdded', 'planRemoveAsk2', 'todayNoPlan2', 'planPerDay', 'planPerDayOpen']) assert.ok(T[l][k], `${l}.${k}`);
  assert.ok(T.ko.planRemoveAsk2.includes('{name}') && T.ko.planRemoveAsk2.includes('기록'));
});

test('중국어 성경: 절 번호가 KJV와 맞고, 태그·원본 찌꺼기가 없고, 중국어로 찾을 수 있다', () => {
  BOOKS.forEach((b, i) => {
    const [cuv, kjv] = ['cuv', 'kjv'].map(v => JSON.parse(read(`data/${v}/${i + 1}.json`)));
    cuv.forEach((c, n) => {
      const extra = c.length - kjv[n].length;
      assert.ok(extra === 0 || (extra === 1 && ['63.0', '65.11'].includes(`${i}.${n}`)), `${b[1]} ${n + 1}`); // 요삼 15절, 계 12:18
      assert.ok(!c.some(t => /[A-Za-z0-9&<>\u3000]|\s$/.test(t.replace('29-30两节', ''))), `${b[1]} ${n + 1}`);
    });
  });
  const verse = (b, c, v) => JSON.parse(read(`data/cuv/${b}.json`))[c - 1][v - 1];
  assert.match(verse(45, 8, 22), /^我们知道，一切受造之物一同叹息/);
  assert.equal(verse(43, 7, 53), '于是各人都回家去了；');
  assert.match(verse(43, 8, 1), /^耶稣却往橄榄山去/);
  const text = verse(1, 1, 1), q = parseQuery('神创造', 'zh-Hans');
  assert.ok(matches(makeEntry(text, 'zh-Hans'), q));
  assert.equal(ZH_BOOKS.length, 66);
});

test('맥체인이 기본: 목록 맨 앞, 교회 일정표는 어느 교회에서도 안 나옴, 달력대로의 오늘 분량', async () => {
  const { MAIN_PLAN, choices, mainItemsOn } = await import('../js/plans.js');
  for (const c of ['lacc', 'sf', 'corona', '']) { const ids = choices(c).map(p => p.id); assert.equal(ids[0], MAIN_PLAN); assert.ok(!ids.some(i => i.startsWith('church:'))); assert.equal(ids.length, 9); }
  assert.deepEqual(mainItemsOn('2027-01-01').map(r => [r.book, r.chapter]), [[0, 1], [39, 1], [14, 1], [43, 1]]); // 창1 마1 스1 행1
  for (const y of ['2026', '2027', '2028']) assert.equal(mainItemsOn(`${y}-12-30`).length, 4);
  const { T } = await import('../js/i18n.js');
  for (const l of ['ko', 'en', 'es']) for (const k of ['planMain', 'planStartMain', 'planOthers', 'planFrom']) assert.ok(T[l][k], `${l}.${k}`);
});

test('교회 일정표를 쓰던 사람: 2027-01-01 맥체인으로 이어지고 읽은 기록은 그대로', async () => {
  const { message } = await import('../js/notify-text.js');
  const { mergeProgress } = await import('../js/progress.js');
  const go = s => cleanProgress(s, isPlanId, isDate);
  const old = { plans: [{ id: 'church:lacc', year: 2026, start: '2026-01-01', added: 5 }, { id: 'nt5', year: 2026, start: '2026-03-01', added: 6 }],
    done: { '2026:church:lacc': { '2026-12-05': { 0: '2026-12-05' } } }, log: { '2026-12-05': ['27.14'] } };
  const c = go(old);
  assert.deepEqual(c.plans, [old.plans[1], { id: 'mcheyne', year: 2027, start: '2027-01-01', added: 5 }]);
  assert.deepEqual([c.done, c.log], [old.done, old.log]);
  assert.deepEqual(go(c), c); // 여러 번 열어도 같음
  assert.deepEqual(go(go(old)), go(old));
  // 다른 기기의 옛 기록과 합쳐도 하나뿐, 되살아나지 않음
  const both = go(mergeProgress(old, c));
  assert.deepEqual(both.plans.map(p => p.id).sort(), ['mcheyne', 'nt5']);
  // 바뀐 뒤 맥체인을 뺐으면 옛 기기가 다시 보내도 안 돌아옴
  const removed = { ...c, plans: [c.plans[0]], planGone: { ...c.planGone, '2027:mcheyne': 99 } };
  assert.deepEqual(go(mergeProgress(old, removed)).plans.map(p => p.id), ['nt5']);
  assert.deepEqual(go({ ...old, planGone: { '2027:mcheyne': 99 } }).plans.map(p => p.id), ['nt5']);
  // 교회 일정표를 이미 뺀 사람에게는 넣지 않음, 이미 맥체인을 쓰면 겹치지 않음, added 가 없는 옛 기록
  assert.deepEqual(go({ plans: [old.plans[0]], planGone: { '2026:church:lacc': 7 } }).plans, []);
  assert.deepEqual(go({ plans: [old.plans[0], { id: 'mcheyne', year: 2026, start: '2026-06-01', added: 1 }] }).plans.map(p => p.start), ['2026-06-01']);
  assert.equal(go({ plans: [old.plans[0], { id: 'mcheyne', year: 2026, start: '2026-01-01', added: 1 }] }).plans.length, 2); // 올해로 끝나는 맥체인이면 새해 것도
  assert.deepEqual(go(go({ plans: [{ id: 'church:lacc', year: 2027, start: '2027-01-01' }] })).plans, [{ id: 'mcheyne', year: 2027, start: '2027-01-01' }]);
  // 새해 읽기표를 이미 골라 둔 사람: 그 읽기표를 밀어내거나 시작일을 바꾸지 않음 (순서·기기 합치기와 무관)
  const P = (id, start, added) => ({ id, year: +start.slice(0, 4), start, added }), ch = old.plans[0];
  const two = [P('canon', '2027-01-01', 8), P('nt5', '2027-01-01', 9)], late = P('mcheyne', '2027-01-10', 9);
  for (const l of [[ch, ...two], [...two, ch]]) assert.deepEqual(go({ plans: l }).plans, two);
  for (const l of [[ch, late], [late, ch]]) assert.deepEqual(go({ plans: l }).plans, [late]);
  assert.deepEqual(go({ plans: [ch, P('canon', '2026-12-01', 8), two[1]] }).plans.map(p => p.id), ['canon', 'nt5']);
  for (const [x, y] of [[[ch], two], [two, [ch]]]) assert.deepEqual(go(mergeProgress(go({ plans: x }), go({ plans: y }))).plans.map(p => p.id).sort(), ['canon', 'nt5']);
  // 앱을 아직 안 연 사람의 매일 알림도 맥체인
  assert.match(message(old, '2027-01-01', 'ko', null).body, /창세기 1장.*마태복음 1장/);
  assert.doesNotThrow(() => message({}, '2027-01-01', 'ko', null));
});
