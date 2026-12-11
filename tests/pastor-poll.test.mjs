// 앱을 열어 둔 채로도 목사님 답글을 받는지. 화면은 필요한 만큼만 흉내 냅니다.
import test from 'node:test';
import assert from 'node:assert/strict';

const nodes = {};
const node = () => ({ dataset: {}, setAttribute() {}, removeAttribute() {}, addEventListener() {}, querySelectorAll: () => [], replaceChildren() {} });
const memory = () => { const d = {}; return { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); } }; };
const define = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
define('document', { cookie: '', visibilityState: 'visible', getElementById: id => (nodes[id] ||= node()), querySelector: s => (nodes[s] ||= node()) });
define('localStorage', memory());
define('sessionStorage', memory());
define('location', { search: '' });
define('navigator', { onLine: true, language: 'ko' });

const { REPLY_POLL_MS, initPastor } = await import('../js/pastor-ui.js');
const { putQuestion, questions } = await import('../js/questions-store.js');
const settle = () => new Promise(r => setImmediate(r));

test('앱을 열어 둔 동안 주기적으로 답글을 받고, 안 보이거나 끊기면 쉼', async t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1e12 });
  const replies = [], toasts = [];
  let calls = 0;
  const pastorApi = { replies: async () => { calls++; return [...replies]; } };
  initPastor({ session: () => ({ user: { uid: 'u' }, auth: { pastorApi } }), login() {}, toast: m => toasts.push(m), rangeLabel: () => '' });
  const { id } = putQuestion({ q: '왜?', refs: [], status: 'waiting', answers: [], hist: [], sent: { at: 1, anon: true } });
  const tick = async () => { t.mock.timers.tick(REPLY_POLL_MS); await settle(); };

  await tick();
  assert.equal(calls, 1);
  assert.equal(questions[id].answers.length, 0);

  replies.push({ id: 'rrr1', by: '홍 목사', text: '답입니다', createdAt: 5 }); // 아무 조작 없이 목사님이 답을 닮
  await tick();
  assert.equal(questions[id].answers[0].x, '답입니다');
  assert.equal(nodes['#tabbar [data-view=mine]'].dataset.count, '1');
  assert.equal(toasts.length, 1);
  await tick();
  assert.equal(toasts.length, 1); // 같은 답은 다시 알리지 않음

  const before = calls;
  document.visibilityState = 'hidden';
  await tick();
  document.visibilityState = 'visible';
  navigator.onLine = false;
  await tick();
  assert.equal(calls, before);
});
