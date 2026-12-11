// 매일 알림 보내기. GitHub Actions(.github/workflows/notify.yml)가 15분마다 실행합니다.
// 필요한 것: 저장소 비밀값 FIREBASE_SERVICE_ACCOUNT (Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키). 키는 저장소에 절대 넣지 않습니다.
// 알림 설정: users/{uid}/notify/settings = { on, time, tz, lang, tokens, sentOn: {tokenHash: date}, replySent: {tokenHash: repliedAt} }
import { createHash } from 'node:crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { CHURCHES } from '../js/config.js';
import { due, message } from '../js/notify-text.js';
import { prepare } from '../js/plans.js';
import { unansweredReplies } from '../js/pastor-questions.js';
import { recordDelivery } from '../js/notify-delivery.js';

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore(), fcm = getMessaging();
const now = new Date();
const memoryCache = new Map();
const memory = url => { if (!memoryCache.has(url)) memoryCache.set(url, fetch(url).then(r => r.json()).catch(() => null)); return memoryCache.get(url); };
const tokenKey = token => createHash('sha256').update(token).digest('hex');

// 'on' 으로 거르려면 컬렉션 그룹 색인이 따로 필요해서, 모두 읽고 여기서 거릅니다 (알림 설정 문서는 사람마다 하나)
const snap = await db.collectionGroup('notify').get();
let sent = 0;
for (const doc of snap.docs) {
  const prefs = doc.data();
  if (doc.id !== 'settings' || prefs.on !== true) continue;
  if (!prefs.tokens?.length) continue;
  const targets = prefs.tokens.map(token => ({ token, key: tokenKey(token) }))
    .map(x => ({ ...x, due: due({ ...prefs, lastSent: prefs.sentOn?.[x.key] }, now) }))
    .filter(x => x.due.send);
  if (!targets.length) continue;
  const date = targets[0].due.date;
  const uid = doc.ref.parent.parent.id;
  const state = (await db.doc(`users/${uid}`).get()).data()?.state || {};
  const lang = ['ko', 'en', 'es'].includes(state.lang) ? state.lang : prefs.lang || 'ko';
  await prepare(state.plans || []).catch(() => {});
  const church = CHURCHES.find(c => c.id === state.church);
  const msg = message(state, date, lang, church?.memoryVerses && new Date(date + 'T12:00Z').getUTCDay() === 0 ? await memory(church.memoryVerses) : null);
  const replies = (await db.collection('pastorQuestions').where('uid', '==', uid).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const sentOn = { ...prefs.sentOn }, replySent = { ...prefs.replySent };
  const messages = [], pending = [];
  for (const target of targets) {
    const fresh = unansweredReplies(replies, Object.fromEntries(replies.map(q => [q.id, replySent[target.key] || 0])));
    const outgoing = fresh.length ? {
      title: lang === 'ko' ? '질문에 답변이 달렸습니다' : lang === 'es' ? 'Su pregunta tiene respuesta' : 'Your question has an answer',
      body: `${fresh.length} ${lang === 'ko' ? '건의 답변' : lang === 'es' ? 'respuestas' : 'answers'}${msg ? ` · ${msg.body}` : ''}`.slice(0, 400),
    } : msg;
    if (!outgoing) { sentOn[target.key] = date; continue; }
    pending.push({ ...target, fresh });
    messages.push({ token: target.token, webpush: { headers: { TTL: '43200', Urgency: 'high' }, data: { ...outgoing, url: 'https://ilhwan-moon.github.io/bible/' } } });
  }
  const gone = [];
  if (messages.length) {
    const res = await fcm.sendEach(messages);
    const recorded = recordDelivery(pending, res.responses, date, sentOn, replySent);
    Object.assign(sentOn, recorded.sentOn); Object.assign(replySent, recorded.replySent);
    gone.push(...recorded.gone); sent += recorded.successCount;
  }
  await doc.ref.update({ sentOn, replySent, ...(gone.length ? { tokens: FieldValue.arrayRemove(...gone) } : {}) });
}
// 목사님 화면에는 타 교회 질문 내용 대신 이 건수 문서만 공개합니다.
const allQuestions = await db.collection('pastorQuestions').get();
const churches = {};
for (const q of allQuestions.docs) {
  const { church, reply } = q.data();
  if (church && !reply) churches[church] = (churches[church] || 0) + 1;
}
await db.doc('pastorCounts/pending').set({ churches, updatedAt: Date.now() });
console.log(`checked ${snap.size}, sent ${sent}`);
