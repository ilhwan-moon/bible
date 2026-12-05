import { FIREBASE_CONFIG } from './config.js';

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
    login: () => a.signInWithPopup(auth, new a.GoogleAuthProvider()),
    logout: () => a.signOut(auth),
    pull: async uid => (await f.getDoc(ref(uid))).data()?.state || null,
    push: (uid, state) => f.setDoc(ref(uid), { state }),
    listen: () => a.onAuthStateChanged(auth, onChange),
  };
  return api;
}
