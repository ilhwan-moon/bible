import { FIREBASE_CONFIG } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const authReady = Boolean(FIREBASE_CONFIG);

/** Firebase 설정이 있을 때만 SDK를 불러옵니다. onChange(user | null) */
export async function initAuth(onChange) {
  if (!authReady) return null;
  const [{ initializeApp }, a] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js')]);
  const auth = a.getAuth(initializeApp(FIREBASE_CONFIG));
  a.onAuthStateChanged(auth, onChange);
  return {
    login: () => a.signInWithPopup(auth, new a.GoogleAuthProvider()),
    logout: () => a.signOut(auth),
  };
}
