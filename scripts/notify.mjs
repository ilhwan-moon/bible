// 매일 알림 보내기. GitHub Actions(.github/workflows/notify.yml)가 15분마다 실행합니다.
// 필요한 것: 저장소 비밀값 FIREBASE_SERVICE_ACCOUNT (Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키). 키는 저장소에 절대 넣지 않습니다.
// 알림 설정: users/{uid}/notify/settings = { on, time: 'HH:MM', tz, lang, tokens: [], lastSent }
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { CHURCHES } from '../js/config.js';
import { due, message } from '../js/notify-text.js';
import { askPush } from '../js/pastor.js';
import { prepare } from '../js/plans.js';

// 키가 없거나 깨졌을 때 오류에 키 내용이 섞여 나오지 않게, 정해 둔 글만 남깁니다 (공개 저장소라 로그도 공개)
const stop = why => { console.error(`${why} README 의 「매일 알림이 멈췄을 때」를 봐 주세요.`); process.exit(1); };
let credential;
try { credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)); } catch { stop('FIREBASE_SERVICE_ACCOUNT 비밀값이 없거나 서비스 계정 키 JSON 이 아닙니다.'); }
initializeApp({ credential });
const db = getFirestore(), fcm = getMessaging();
const now = new Date();
const APP_URL = 'https://ilhwan-moon.github.io/bible/';
const memoryCache = new Map();
const memory = url => { if (!memoryCache.has(url)) memoryCache.set(url, fetch(url).then(r => r.json()).catch(() => null)); return memoryCache.get(url); };

// 'on' 으로 거르려면 컬렉션 그룹 색인이 따로 필요해서, 모두 읽고 여기서 거릅니다 (알림 설정 문서는 사람마다 하나)
const snap = await db.collectionGroup('notify').get().catch(err => {
  if (err.code === 16) stop('파이어베이스가 이 키를 받아 주지 않습니다 (지워졌거나 바뀐 키).');
  throw err;
});
if (process.env.CHECK_ONLY === 'true') { console.log(`key ok, checked ${snap.size}, nothing sent`); process.exit(0); }
let sent = 0;
for (const doc of snap.docs) {
  const prefs = doc.data();
  if (doc.id !== 'settings' || prefs.on !== true) continue;
  const { date, send } = due(prefs, now);
  if (!send || !prefs.tokens?.length) continue;
  const uid = doc.ref.parent.parent.id;
  const state = (await db.doc(`users/${uid}`).get()).data()?.state || {};
  const lang = ['ko', 'en', 'es'].includes(state.lang) ? state.lang : prefs.lang || 'ko';
  await prepare(state.plans || []).catch(() => {});
  const church = CHURCHES.find(c => c.id === state.church);
  const msg = message(state, date, lang, church?.memoryVerses && new Date(date + 'T12:00Z').getUTCDay() === 0 ? await memory(church.memoryVerses) : null);
  await doc.ref.update({ lastSent: date }); // 하루 한 번까지
  if (!msg) continue;
  sent += await push(doc.ref, prefs.tokens, { ...msg, url: APP_URL });
}
console.log(`checked ${snap.size}, sent ${sent}`);

// 목사님께 새 질문 알림. 한 기기에도 못 보냈으면 notified 를 그대로 두어 다음에 다시 보냅니다
const asks = await db.collection('pastorQuestions').where('notified', '==', false).get();
const byChurch = Map.groupBy(asks.docs, d => d.data().church);
for (const [church, docs] of byChurch) {
  let reached = 0;
  for (const pastor of (await db.collection('pastors').where('church', '==', church).get()).docs) {
    const account = await getAuth().getUserByEmail(pastor.id).catch(() => null);
    if (!account?.emailVerified) continue; // 이메일 인증된 계정에만 (규칙의 pastorOf 와 같은 조건)
    const ref = db.doc(`users/${account.uid}/notify/settings`), prefs = (await ref.get()).data();
    if (!prefs?.tokens?.length) continue;
    reached += await push(ref, prefs.tokens, { ...askPush(docs.length, prefs.lang), url: `${APP_URL}pastor/` });
  }
  if (reached) await Promise.all(docs.map(d => d.ref.update({ notified: true }, { lastUpdateTime: d.updateTime }).catch(() => {}))); // 그 사이 지웠거나 추가 질문이 온 글은 넘어감 (다음에 다시 알림)
  console.log(`new questions ${docs.length}, pastor devices ${reached}`);
}

async function push(ref, tokens, data) {
  const res = await fcm.sendEachForMulticast({ tokens, webpush: { headers: { TTL: '43200', Urgency: 'high' }, data } });
  const gone = res.responses.flatMap((r, i) => (!r.success && /registration-token-not-registered|invalid-argument/.test(r.error?.code || '') ? [tokens[i]] : []));
  if (gone.length) await ref.update({ tokens: FieldValue.arrayRemove(...gone) });
  return res.successCount;
}
