// 화면 파일은 네트워크 우선(끊기면 저장본), 글꼴은 저장본 우선. 성경 본문은 js/data.js 가 따로 저장합니다.
const CACHE = 'dailybible-v127';
const DATA = 'bible-data-v1';
const SHELL = ['./', 'index.html', 'style.css', 'design.css', 'manifest.webmanifest', 'manifest.en.webmanifest', 'manifest.es.webmanifest',
  ...['app', 'answer-text', 'ask-topics', 'shared', 'shared-ui', 'auth', 'login', 'books', 'bookmarks', 'brand', 'charts', 'config', 'data', 'deep-link', 'dom', 'finder', 'i18n', 'lengths', 'match', 'mcheyne', 'notes-store', 'notify-text', 'planner', 'plans', 'progress', 'ref', 'search', 'settings', 'store', 'study', 'study-ui', 'sync', 'sermon-mode', 'sermon-logic', 'note-pick', 'myhome', 'glossary', 'dict-ui', 'tov-local', 'tov-share', 'tov-admin', 'tov-join', 'ink', 'ink-model', 'views', 'today', 'recommend', 'mine', 'progress-sum', 'guide', 'icons', 'sermons', 'meditations', 'sidepane', 'school', 'memo', 'finds', 'church', 'meeting', 'rich', 'memory', 'demo-boot', 'demo', 'help', 'help-text', 'questions', 'questions-store', 'questions-ui', 'feedback', 'feedback-ui', 'listbar', 'read-bar', 'period', 'form', 'topics', 'pastor', 'pastor-ui', 'understand', 'understand-ui', 'view-anchor', 'verse-counts'].map(n => `js/${n}.js`),
  'data/church/lacc-topics.json', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
  await (await caches.open(DATA)).add('data/krv/43.json'); // 첫 화면(요한복음)·설정 미리보기
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // 같은 주소의 다른 앱 저장본은 건드리지 않습니다
  for (const k of await caches.keys()) if (k.startsWith('dailybible-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const keep = (e, res) => {
  if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
  return res;
};

// 매일 알림 (scripts/notify.mjs 가 보냄)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch {}
  const n = d.data || d.notification || {};
  e.waitUntil(self.registration.showNotification(n.title || '매일 성경', { body: n.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: n.tag || 'daily', data: { url: n.url || './' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(self.registration.scope));
    return open ? open.focus() : self.clients.openWindow(e.notification.data?.url || './');
  }));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const base = new URL('./', location).pathname;
  // 글꼴과 로그인·동기화 프로그램(Firebase, 주소에 버전이 들어 있음)은 한 번 받으면 저장본을 씁니다 → 인터넷 없이도 로그인 상태 유지
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));
  const ours = url.origin === location.origin && url.pathname.startsWith(base) && !url.pathname.startsWith(base + 'data/') && !url.pathname.startsWith(base + 'video/');
  const plan = url.pathname.endsWith('/jungang-bulletin/data/reading-plan.json');
  const topics = url.href === new URL('data/church/lacc-topics.json', location.href).href;
  if (font) e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => keep(e, res))));
  // 화면 파일은 브라우저 캐시(최대 10분)를 건너뛰고 확인해, 새 버전의 파일이 섞이지 않게 합니다
  else if (ours || plan || topics) e.respondWith(fetch(e.request, { cache: 'reload' }).then(res => keep(e, res)).catch(async () => (await caches.match(e.request)) || Response.error()));
});
