// 궁금한 말씀 보관: 이 기기(localStorage)에 두고, 로그인했으면 질문마다 계정(users/{uid}/questions/{id})에도 저장합니다.
import { newId } from './study.js';
import { cleanQuestion, mergeQuestion, mergeQuestions } from './questions.js';

const KEY = 'dailybible.questions';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = read();
export const questions = {};
for (const n of Object.values(saved.items || {})) { const c = cleanQuestion(n); if (c) questions[c.id] = c; }
let owner = saved.owner || '';
let remote = null; // { pull, get, put } 로그인했을 때
const listeners = [];
export const onQuestions = fn => listeners.push(fn);
export async function shareQuestion(id, church) {
  if (!remote || !church || !questions[id]) throw new Error('unavailable');
  await remote.share(questions[id], church);
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify({ owner, items: questions })); } catch {}
  listeners.forEach(fn => fn());
}

// 올리기 전에 계정의 것을 읽어 합칩니다 → 다른 기기에서 그 사이 단 답을 덮어쓰지 않게
async function upload(id) {
  const api = remote;
  if (!api) return;
  const there = cleanQuestion(await api.get(id).catch(() => null)); // 끊겼으면 그대로 올리고, 다음에 합칩니다
  if (api !== remote || !questions[id]) return;
  const out = there ? mergeQuestion(there, questions[id]) : questions[id];
  if (JSON.stringify(out) !== JSON.stringify(questions[id])) { questions[id] = out; persist(); }
  await api.put(out);
}

/** 저장 (새 질문이면 id 를 만듭니다) → 저장한 질문 */
export function putQuestion(n) {
  const now = Date.now();
  const item = cleanQuestion({ ...n, id: n.id || newId(), created: n.created || now, updated: now });
  questions[item.id] = item;
  persist();
  upload(item.id).catch(() => {});
  return item;
}

export function deleteQuestion(id) {
  if (!questions[id]) return;
  questions[id] = { id, deleted: true, updated: Date.now() };
  persist();
  upload(id).catch(() => {});
}

/** 로그인했을 때: 계정의 질문과 합치고, 달라진 것은 계정에 올립니다. 다른 계정이 쓰던 것은 넘기지 않습니다. */
export async function syncQuestions(uid, api) {
  if (!uid || uid !== owner) remote = null; // 같은 계정이면 받는 동안에도 저장은 계속
  if (!uid) return;
  const fromAccount = {};
  for (const n of await api.pull()) { const c = cleanQuestion(n); if (c) fromAccount[c.id] = c; }
  if (owner && owner !== uid) for (const id of Object.keys(questions)) delete questions[id];
  const merged = mergeQuestions(fromAccount, questions);
  // 받는 사이에 이 기기에서 고친 것도 남도록 한 번 더 합칩니다
  for (const [id, n] of Object.entries(merged)) questions[id] = questions[id] ? mergeQuestion(n, questions[id]) : n;
  owner = uid;
  remote = api;
  persist();
  const up = Object.values(questions).filter(n => JSON.stringify(n) !== JSON.stringify(fromAccount[n.id]));
  await Promise.all(up.map(n => api.put(n)));
  // 목사님이 답한 글은 원래 질문 노트에도 표시합니다.
  for (const reply of await api.replies().catch(() => [])) {
    const n = questions[reply.questionId];
    if (!n || n.deleted || !reply.reply || n.answers.some(a => a.id === `p${reply.repliedAt}`)) continue;
    const answer = { id: `p${reply.repliedAt}`, by: '목사님', src: '목사님 답변', d: new Date(reply.repliedAt).toISOString().slice(0, 10), x: reply.reply, at: reply.repliedAt, up: reply.repliedAt };
    putQuestion({ ...n, status: 'answered', answers: [...n.answers, answer] });
  }
}

export const stopQuestionSync = () => { remote = null; };
