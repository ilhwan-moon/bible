// The user's own Tov Bible download stays in this browser's IndexedDB.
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

export async function importTov(file) {
  const data = JSON.parse(await file.text());
  if (data.status !== 'ok' || !Array.isArray(data.entries)) throw new Error('토브성경 사전 다운로드 JSON이 아닙니다.');
  const rows = data.entries.filter(e => e.word && e.descript).map(e => ({
    id: String(e.id), word: String(e.word).trim(), english: String(e.word_eng1 || '').trim(),
    description: plain(e.descript),
  }));
  if (!rows.length) throw new Error('사전 항목이 없습니다.');
  const database = await db();
  await operation(database, 'readwrite', store => store.put(rows, 'entries'));
  entriesPromise = Promise.resolve(rows);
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
