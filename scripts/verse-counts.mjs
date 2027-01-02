// 구절마다 형광펜을 칠한 사람 수 세기. GitHub Actions(.github/workflows/verse-counts.yml)가 하루 한 번 실행합니다.
// 계정마다 형광펜과 켜고 끈 설정만 읽어 더하고, 3명 이상인 구절의 숫자만 verseStats/all 에 씁니다. 누가 칠했는지는 어디에도 적지 않습니다.
// 공개 저장소라 로그도 공개입니다. 사람 수나 계정, 말씀은 로그에 남기지 않습니다.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { tally } from '../js/verse-counts.js';

const stop = why => { console.error(`${why} README 의 「매일 알림이 멈췄을 때」를 봐 주세요.`); process.exit(1); };
if (!process.env.FIRESTORE_EMULATOR_HOST) { // 시험(에뮬레이터)에서는 키가 필요 없습니다
  let credential;
  try { credential = cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)); } catch { stop('FIREBASE_SERVICE_ACCOUNT 비밀값이 없거나 서비스 계정 키 JSON 이 아닙니다.'); }
  initializeApp({ credential });
} else initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const db = getFirestore();

const snap = await db.collection('users').select('state.hl', 'state.verseCount').get().catch(err => {
  if (err.code === 16) stop('파이어베이스가 이 키를 받아 주지 않습니다 (지워졌거나 바뀐 키).');
  throw err;
});
const c = JSON.stringify(tally(snap.docs.map(d => d.data().state)));
if (c.length > 900000) stop('숫자 문서가 너무 큽니다 (문서 하나 1MB 제한). 책별로 나눠야 합니다.');
await db.doc('verseStats/all').set({ at: Date.now(), c });
console.log('done');
