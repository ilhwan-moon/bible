// 매일 알림 보내기. GitHub Actions(.github/workflows/notify.yml)가 15분마다 실행합니다.
// 필요한 것: 저장소 비밀값 FIREBASE_SERVICE_ACCOUNT (Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키). 키는 저장소에 절대 넣지 않습니다.
// 알림 설정: users/{uid}/notify/settings = { on, time: 'HH:MM', tz, lang, tokens: [], lastSent }
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { CHURCHES } from '../js/config.js';
import { due, message } from '../js/notify-text.js';
import { prepare } from '../js/plans.js';
import { unansweredReplies } from '../js/pastor-questions.js';

initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore(), fcm = getMessaging();
const now = new Date();
const memoryCache = new Map();
const memory = url => { if (!memoryCache.has(url)) memoryCache.set(url, fetch(url).then(r => r.json()).catch(() => null)); return memoryCache.get(url); };

// 'on' 으로 거르려면 컬렉션 그룹 색인이 따로 필요해서, 모두 읽고 여기서 거릅니다 (알림 설정 문서는 사람마다 하나)
const snap = await db.collectionGroup('notify').get();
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
  const replies = (await db.collection('pastorQuestions').where('uid', '==', uid).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const fresh = unansweredReplies(replies, Object.fromEntries(replies.map(q => [q.id, prefs.lastReplyAt || 0])));
  const outgoing = fresh.length ? {
    title: lang === 'ko' ? '질문에 답변이 달렸습니다' : lang === 'es' ? 'Su pregunta tiene respuesta' : 'Your question has an answer',
    body: `${fresh.length} ${lang === 'ko' ? '건의 답변' : lang === 'es' ? 'respuestas' : 'answers'}${msg ? ` · ${msg.body}` : ''}`.slice(0, 400),
  } : msg;
  if (!outgoing) { await doc.ref.update({ lastSent: date }); continue; }
  const res = await fcm.sendEachForMulticast({
    tokens: prefs.tokens,
    webpush: { headers: { TTL: '43200', Urgency: 'high' }, data: { ...outgoing, url: 'https://ilhwan-moon.github.io/bible/' } },
  });
  if (res.successCount) await doc.ref.update({ lastSent: date, ...(fresh.length ? { lastReplyAt: Math.max(...fresh.map(q => q.repliedAt)) } : {}) });
  const gone = res.responses.flatMap((r, i) => (!r.success && /registration-token-not-registered|invalid-argument/.test(r.error?.code || '') ? [prefs.tokens[i]] : []));
  if (gone.length) await doc.ref.update({ tokens: FieldValue.arrayRemove(...gone) });
  sent += res.successCount;
}
console.log(`checked ${snap.size}, sent ${sent}`);
