// The user's own Tov Bible download stays in this browser's IndexedDB.
import { candidates } from './study.js';
const NAME = 'dailybible-tov';
let entriesPromise;

function db() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('dictionary');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function operation(database, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('dictionary', mode);
    const request = action(tx.objectStore('dictionary'));
    tx.oncomplete = () => { database.close(); resolve(request.result); };
    tx.onerror = () => { database.close(); reject(tx.error); };
    tx.onabort = () => { database.close(); reject(tx.error); };
  });
}

function plain(html) {
  const doc = new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?\s*>/gi, '\n'), 'text/html');
  return doc.body.textContent.replace(/\r/g, '').trim();
}

/** 토브성경 사전 다운로드 JSON → [{ id, word, english, description }] */
export async function readTovFile(file) {
  const data = JSON.parse(await file.text());
  if (data.status !== 'ok' || !Array.isArray(data.entries)) throw new Error('토브성경 사전 다운로드 JSON이 아닙니다.');
  const rows = data.entries.filter(e => e.word && e.descript).map(e => ({
    id: String(e.id), word: String(e.word).trim(), english: String(e.word_eng1 || '').trim(),
    description: plain(e.descript),
  }));
  if (!rows.length) throw new Error('사전 항목이 없습니다.');
  return rows;
}

export async function importTov(file) {
  const rows = await readTovFile(file);
  const database = await db();
  await operation(database, 'readwrite', store => store.put(rows, 'entries'));
  entriesPromise = Promise.resolve(rows);
  indexFor = null; // 본문 밑줄 목록도 새로
  return rows.length;
}

async function entries() {
  entriesPromise ||= db().then(database => operation(database, 'readonly', store => store.get('entries'))).then(rows => rows || []);
  return entriesPromise;
}

export async function findTov(words) {
  const rows = await entries();
  const names = new Set(words);
  return rows.filter(row => names.has(row.word));
}

// 교인 전용 토브 사전 (Firestore tov/{낱말}). 관리자가 승인한 계정만 한 낱말씩 읽습니다 (firestore.rules)
let remote = () => null; // () => { api: auth.tovApi, user } | null
let access = { uid: null, status: null }; // status: 'member' | 'pending' | 'none'
export function setTovRemote(get) { remote = get; access = { uid: null, status: null }; }

export async function findTovAll(words) {
  const local = await findTov(words).catch(() => []);
  if (local.length) return local;
  const r = remote();
  if (!r) return [];
  const found = await Promise.all([...new Set(words)].map(w => r.api.get(w).catch(() => null)));
  return found.flat().filter(Boolean);
}

/** 이 계정의 교인 사전 상태: 'login'(로그인 전) | 'member' | 'pending'(신청함) | 'none' */
export async function tovAccess(fresh = false) {
  const r = remote();
  if (!r) return 'login';
  if (!fresh && access.uid === r.user.uid && access.status) return access.status;
  let status = 'none';
  if (await r.api.isMember(r.user.email).catch(() => false)) status = 'member';
  else if (await r.api.myRequest(r.user.uid).catch(() => null)) status = 'pending';
  access = { uid: r.user.uid, status };
  return status;
}

export async function requestTov(form) {
  const r = remote();
  if (!r) throw new Error('먼저 로그인해 주세요.');
  const { makeTovRequest } = await import('./tov-share.js');
  const req = makeTovRequest({ ...form, uid: r.user.uid, email: r.user.email });
  if (!req) throw new Error('이름과 교회를 적어 주세요.');
  await r.api.request(req);
  access = { uid: r.user.uid, status: 'pending' };
}

/** 로그인할 때: 아직 승인·신청 전이면 실명·교회·소속을 묻는 창을 한 번 띄웁니다.
 *  ask(기본값) → { name, church, note, phone } | null(건너뜀). 건너뛰어도 구글 이름으로 신청은 들어갑니다 */
export async function autoRequestTov(churchName, ask) {
  const r = remote();
  if (!r || (await tovAccess(true)) !== 'none') return;
  const google = (r.user.displayName || String(r.user.email || '').split('@')[0] || '').trim();
  const base = { name: google, church: churchName || '' };
  const got = ask ? await ask(base) : null;
  await requestTov(got && got.name?.trim() ? { ...got, church: got.church?.trim() || churchName || '교회 미선택' }
    : { name: google, church: churchName || '교회 미선택' });
}

// 본문 표시용 낱말 목록 (뜻은 없이 낱말만, tovIndex/words). 승인 교인이나 기기에 사전을 넣은 사람만
let index = null, indexFor = null;
export function tovIndexLoaded() { return Boolean(index && index.size); }

/** 어절이 토브 사전에 있으면 그 낱말, 없으면 null (목록을 아직 안 받았으면 null) */
export function tovWordOf(token) {
  if (!index || !index.size) return null;
  for (const w of candidates(token)) if (index.has(w)) return w;
  return null;
}

/** 목록을 받아 둡니다. 새로 생기면 true (본문을 다시 그리라는 뜻) */
let triedAt = 0;
export async function loadTovIndex(force = false) {
  const r = remote(), key = r?.user.uid || 'local';
  // 받은 목록이 있으면 그대로. 비어 있으면(아직 승인 전·사전 올리기 전) 1분마다 다시 시도
  if (!force && indexFor === key && (tovIndexLoaded() || Date.now() - triedAt < 60000)) return false;
  indexFor = key; triedAt = Date.now();
  const local = await entries().catch(() => []);
  let words = local.map(x => x.word);
  if (!words.length && r) words = await r.api.index().catch(() => []);
  const had = tovIndexLoaded();
  index = new Set(words);
  return tovIndexLoaded() || had;
}
