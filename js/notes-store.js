// 노트 보관: 이 기기(localStorage)에 두고, 로그인했으면 노트마다 계정(users/{uid}/notes/{id})에도 저장합니다.
import { MAX_NOTES, cleanNote, mergeNotes, newId } from './study.js';

const KEY = 'dailybible.notes';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const saved = read();
export const notes = {};
for (const n of Object.values(saved.items || {})) { const c = cleanNote(n); if (c) notes[c.id] = c; }
let owner = saved.owner || '';
let remote = null; // { put(note) } 로그인했을 때
const listeners = [];
export const onNotes = fn => listeners.push(fn);

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify({ owner, items: notes })); } catch {}
  listeners.forEach(fn => fn());
}

/** 노트 저장 (새 노트면 id 를 만듭니다) → 저장한 노트 */
export function putNote(n) {
  const now = Date.now();
  const note = cleanNote({ ...n, id: n.id || newId(), created: n.created || now, updated: now });
  notes[note.id] = note;
  persist();
  remote?.put(note).catch(() => {});
  return note;
}

export function deleteNote(id) {
  if (!notes[id]) return;
  notes[id] = { id, deleted: true, updated: Date.now() };
  persist();
  remote?.put(notes[id]).catch(() => {});
}

/**
 * 로그인했을 때: 계정 노트와 합치고, 이 기기에서 더 새로 고친 것은 계정에 올립니다.
 * api: { pull() → [노트], put(노트) }. 다른 계정이 쓰던 노트는 넘기지 않습니다.
 */
export async function syncNotes(uid, api) {
  remote = null;
  if (!uid) return;
  if (owner && owner !== uid) for (const id of Object.keys(notes)) delete notes[id];
  const fromAccount = {};
  for (const n of await api.pull()) { const c = cleanNote(n); if (c) fromAccount[c.id] = c; }
  const merged = mergeNotes(fromAccount, notes);
  const up = Object.values(merged).filter(n => !fromAccount[n.id] || n.updated > fromAccount[n.id].updated);
  for (const id of Object.keys(notes)) delete notes[id];
  Object.assign(notes, merged);
  // 너무 많으면 오래된 것부터 (지운 표시는 한 달 뒤 정리)
  const month = Date.now() - 30 * 864e5;
  for (const n of Object.values(notes)) if (n.deleted && n.updated < month) delete notes[n.id];
  const live = Object.values(notes).filter(n => !n.deleted).sort((a, b) => b.updated - a.updated);
  for (const n of live.slice(MAX_NOTES)) delete notes[n.id];
  owner = uid;
  persist();
  await Promise.all(up.filter(n => notes[n.id]).map(n => api.put(n)));
  remote = api;
}

export const stopSync = () => { remote = null; };
