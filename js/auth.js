import { tidyShare } from './shared.js';
import { FIREBASE_CONFIG, VAPID_KEY } from './config.js';
import { finishRedirect, guardInApp, signIn } from './login.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const authReady = Boolean(FIREBASE_CONFIG);

/** Firebase 설정이 있을 때만 SDK를 불러옵니다. onChange(user | null) */
export async function initAuth(onChange) {
  if (!authReady) return null;
  const [{ initializeApp }, a, f] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(m => import(SDK + m)));
  const app = initializeApp(FIREBASE_CONFIG);
  const auth = a.getAuth(app);
  const db = f.getFirestore(app);
  const ref = uid => f.doc(db, 'users', uid); // 본인만 읽고 씀 (firestore.rules)
  const api = {
    login: () => (guardInApp() ? Promise.resolve() : signIn(a, auth)),
    logout: () => a.signOut(auth),
    pull: async uid => (await f.getDoc(ref(uid))).data()?.state || null,
    push: (uid, state) => f.setDoc(ref(uid), { state }),
    listen: () => { finishRedirect(a, auth); return a.onAuthStateChanged(auth, onChange); },
    // 교회별 「오늘 N명이 읽었어요」: 사람마다 하루 한 번만 셉니다. 누가 읽었는지는 본인만 볼 수 있습니다 (firestore.rules)
    join: (church, date, uid) => f.runTransaction(db, async tx => {
      const dayRef = f.doc(db, 'churches', church, 'days', date), me = f.doc(dayRef, 'readers', uid);
      if ((await tx.get(me)).exists()) return;
      const day = await tx.get(dayRef);
      tx.set(me, {});
      tx.set(dayRef, { readers: (day.data()?.readers || 0) + 1 });
    }),
    // 구절마다 형광펜을 칠한 사람 수 (숫자만, 하루 한 번 셈)
    verseCounts: async () => (await f.getDocFromServer(f.doc(db, 'verseStats', 'all'))).data() || null,
    // 매일 알림: 이 기기의 푸시 토큰과 시간을 users/{uid}/notify/settings 에 둡니다 (본인만 읽고 씀)
    notify: async (uid, prefs, subscribe) => {
      const ref = f.doc(db, 'users', uid, 'notify', 'settings');
      if (!subscribe) return f.setDoc(ref, prefs, { merge: true });
      const m = await import(SDK + 'firebase-messaging.js');
      if (!(await m.isSupported())) throw new Error('unsupported');
      const token = await m.getToken(m.getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: await navigator.serviceWorker.ready });
      return f.setDoc(ref, { ...prefs, tokens: f.arrayUnion(token) }, { merge: true });
    },
    // 노트: 노트마다 users/{uid}/notes/{id} (본인만 읽고 씀)
    notesApi: uid => ({
      pull: async () => (await f.getDocs(f.collection(db, 'users', uid, 'notes'))).docs.map(d => d.data()),
      put: n => f.setDoc(f.doc(db, 'users', uid, 'notes', n.id), n),
    }),
    // 궁금한 말씀: 질문마다 users/{uid}/questions/{id} (본인만 읽고 씀)
    questionsApi: uid => ({
      pull: async () => (await f.getDocs(f.collection(db, 'users', uid, 'questions'))).docs.map(d => d.data()),
      get: async id => (await f.getDoc(f.doc(db, 'users', uid, 'questions', id))).data() || null,
      put: n => f.setDoc(f.doc(db, 'users', uid, 'questions', n.id), n),
    }),
    // 성경 필기: 장마다 users/{uid}/ink/{성경책_권_장} (본인만 읽고 씀)
    inkApi: uid => ({
      get: async key => (await f.getDoc(f.doc(db, 'users', uid, 'ink', key))).data() || null,
      put: (key, data) => f.setDoc(f.doc(db, 'users', uid, 'ink', key), data),
    }),
    // 의견 보내기: feedback/{id}, 화면 캡처는 feedback/{id}/files/shot (목록을 가볍게). 쓴 사람과 관리자만 읽음 (firestore.rules)
    feedbackApi: {
      send: (item, shot) => {
        const doc = f.doc(f.collection(db, 'feedback')), batch = f.writeBatch(db);
        batch.set(doc, item);
        if (shot) batch.set(f.doc(doc, 'files', 'shot'), { data: shot });
        return batch.commit();
      },
      mine: async uid => (await f.getDocsFromServer(f.query(f.collection(db, 'feedback'), f.where('uid', '==', uid)))).docs.map(d => ({ ...d.data(), id: d.id })),
      all: async () => (await f.getDocsFromServer(f.query(f.collection(db, 'feedback'), f.orderBy('createdAt', 'desc'), f.limit(200)))).docs.map(d => ({ ...d.data(), id: d.id })),
      shot: async id => (await f.getDoc(f.doc(db, 'feedback', id, 'files', 'shot'))).data()?.data,
      answer: (id, patch) => f.updateDoc(f.doc(db, 'feedback', id), patch),
      // 어디까지 읽었는지: users/{uid}/seen/feedback (본인만 읽고 씀, 다른 기기와 함께)
      seen: async uid => (await f.getDoc(f.doc(db, 'users', uid, 'seen', 'feedback'))).data() || {},
      markSeen: (uid, patch) => f.setDoc(f.doc(db, 'users', uid, 'seen', 'feedback'), patch, { merge: true }),
    },
    // 목사님께 질문 (firestore.rules). 질문 문서에는 UID 가 없고, 내 질문 목록은 users/{uid}/asked 에 둡니다
    pastorApi: {
      pastor: async email => (await f.getDocFromServer(f.doc(db, 'pastors', String(email).toLowerCase()))).data() || null,
      // 질문 승인: 본인은 신청·확인, 앱 주인은 신청 목록·승인·취소 (firestore.rules askRequests·askMembers)
      approved: async uid => (await f.getDocFromServer(f.doc(db, 'askMembers', uid))).data() || null,
      myAskRequest: async uid => (await f.getDocFromServer(f.doc(db, 'askRequests', uid))).data() || null,
      requestAsk: (uid, req) => f.setDoc(f.doc(db, 'askRequests', uid), req),
      askRequests: async () => (await f.getDocsFromServer(f.collection(db, 'askRequests'))).docs.map(d => ({ ...d.data(), uid: d.id })).sort((a, b) => a.at - b.at),
      approveAsk: req => {
        const batch = f.writeBatch(db);
        batch.set(f.doc(db, 'askMembers', req.uid), { church: req.church, at: Date.now() });
        batch.delete(f.doc(db, 'askRequests', req.uid)); // 소개 글은 승인·거절 뒤 남기지 않습니다
        return batch.commit();
      },
      rejectAsk: uid => f.deleteDoc(f.doc(db, 'askRequests', uid)),
      revokeAsk: uid => f.deleteDoc(f.doc(db, 'askMembers', uid)),
      send: (item, uid) => {
        const doc = f.doc(f.collection(db, 'pastorQuestions')), batch = f.writeBatch(db);
        batch.set(doc, item);
        batch.set(f.doc(doc, 'owner', uid), {});
        batch.set(f.doc(db, 'users', uid, 'asked', doc.id), { at: item.createdAt });
        return batch.commit();
      },
      mine: async uid => {
        const ids = (await f.getDocsFromServer(f.collection(db, 'users', uid, 'asked'))).docs.map(d => d.id);
        // 지워진 질문은 규칙에서 거절되므로 건너뜁니다
        const docs = await Promise.all(ids.map(id => f.getDocFromServer(f.doc(db, 'pastorQuestions', id)).catch(e => { if (e.code === 'permission-denied') return null; throw e; })));
        return docs.filter(d => d?.exists()).map(d => ({ ...d.data(), id: d.id }));
      },
      published: async church => (await f.getDocsFromServer(f.query(f.collection(db, 'pastorQuestions'), f.where('church', '==', church), f.where('visibility', '==', 'public')))).docs.map(d => ({ ...d.data(), id: d.id })),
      follow: (id, message) => f.updateDoc(f.doc(db, 'pastorQuestions', id), { thread: f.arrayUnion(message), notified: false }),
      remove: (id, uid) => {
        const doc = f.doc(db, 'pastorQuestions', id), run = shared => {
          const batch = f.writeBatch(db);
          if (shared) batch.delete(f.doc(db, 'pastorShared', id)); // 나눈 글도 함께 (없어도 됩니다)
          batch.delete(doc);
          batch.delete(f.doc(doc, 'owner', uid));
          batch.delete(f.doc(db, 'users', uid, 'asked', id));
          return batch.commit();
        };
        // 나눔 규칙이 아직 게시되지 않았으면 예전 방식으로. 게시된 뒤에는 나눈 글이 남으면 규칙이 거절하므로 몰래 남지 않습니다
        return run(true).catch(e => { if (e.code === 'permission-denied') return run(false); throw e; });
      },
      // 이름 없이 나눠도 좋다는 동의. 거두면 이미 나눈 글도 같이 지웁니다
      setShareOk: (id, ok) => {
        const batch = f.writeBatch(db);
        batch.update(f.doc(db, 'pastorQuestions', id), { shareOk: ok });
        if (!ok) batch.delete(f.doc(db, 'pastorShared', id));
        return batch.commit();
      },
    },
    // 나눈 문답(pastorShared): 모든 성도에게 나눈 글과, 질문 승인을 받은 교회에 나눈 글만. 한 번에 300개까지
    sharedApi: {
      list: async uid => {
        const shared = f.collection(db, 'pastorShared'), rows = async (...w) => (await f.getDocsFromServer(f.query(shared, ...w, f.limit(300)))).docs.map(d => ({ ...d.data(), id: d.id }));
        const church = (await f.getDocFromServer(f.doc(db, 'askMembers', uid))).data()?.church;
        return (await Promise.all([rows(f.where('scope', '==', 'all')), church ? rows(f.where('scope', '==', 'church'), f.where('church', '==', church)) : []])).flat().map(tidyShare);
      },
      get: async id => { const d = await f.getDocFromServer(f.doc(db, 'pastorShared', id)); return d.exists() ? tidyShare({ ...d.data(), id }) : null; },
    },
    // 교인 전용 토브 사전: tov/{낱말} 은 승인된 계정만 한 낱말씩 읽고, 목록·쓰기는 관리자만 (firestore.rules)
    tovApi: {
      get: async word => ((await f.getDoc(f.doc(db, 'tov', word))).data()?.items || []).map(x => ({ word: x.w, english: x.e, description: x.m })),
      upload: async (groups, progress = () => {}) => {
        const list = [...groups];
        for (let i = 0; i < list.length; i += 400) {
          const batch = f.writeBatch(db);
          for (const [id, items] of list.slice(i, i + 400)) batch.set(f.doc(db, 'tov', id), { items });
          await batch.commit();
          progress(Math.min(i + 400, list.length), list.length);
        }
        await f.setDoc(f.doc(db, 'tovIndex', 'words'), { w: list.map(([id]) => id).join('|') }); // 본문 밑줄용 낱말 목록
      },
      index: async () => String((await f.getDoc(f.doc(db, 'tovIndex', 'words'))).data()?.w || '').split('|').filter(Boolean),
      members: async () => (await f.getDocsFromServer(f.collection(db, 'tovMembers'))).docs.map(d => ({ email: d.id, ...d.data() })).sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)),
      addMember: (email, info = {}) => f.setDoc(f.doc(db, 'tovMembers', email), { ...info, at: Date.now() }),
      removeMember: email => f.deleteDoc(f.doc(db, 'tovMembers', email)),
      // 본인: 승인됐는지, 낸 신청서, 신청하기 / 앱 주인: 신청 목록, 승인(목록에 넣고 신청서 지움), 거절
      isMember: async email => (await f.getDoc(f.doc(db, 'tovMembers', String(email).toLowerCase()))).exists(),
      myRequest: async uid => (await f.getDoc(f.doc(db, 'tovRequests', uid))).data() || null,
      request: req => f.setDoc(f.doc(db, 'tovRequests', req.uid), req),
      requests: async () => (await f.getDocsFromServer(f.collection(db, 'tovRequests'))).docs.map(d => d.data()).sort((a, b) => a.at - b.at),
      approve: req => {
        const batch = f.writeBatch(db);
        batch.set(f.doc(db, 'tovMembers', req.email), { name: req.name, church: req.church, ...(req.phone ? { phone: req.phone } : {}), at: Date.now() });
        batch.delete(f.doc(db, 'tovRequests', req.uid));
        return batch.commit();
      },
      reject: uid => f.deleteDoc(f.doc(db, 'tovRequests', uid)),
    },
    count: async (church, date) => (await f.getDoc(f.doc(db, 'churches', church, 'days', date))).data()?.readers || 0,
  };
  return api;
}
