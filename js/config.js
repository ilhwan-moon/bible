// Firebase 웹 설정. 콘솔에서 웹 앱을 등록한 뒤 firebaseConfig 객체를 붙여 넣으면 구글 로그인과 설정 저장이 켜집니다.
// 예: { apiKey: '…', authDomain: '…firebaseapp.com', projectId: '…', appId: '…' }
// (웹 설정값은 공개되어도 되는 값입니다. 서비스 계정 키는 절대 넣지 마세요.)
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCXSeH6ORkBgNxHuJ3BIETdFDdkq88Yfmc',
  authDomain: 'bible-app-c778a.firebaseapp.com',
  projectId: 'bible-app-c778a',
  storageBucket: 'bible-app-c778a.firebasestorage.app',
  messagingSenderId: '145911716463',
  appId: '1:145911716463:web:632fa80100bf3e9c348b9a'
};

// 선택할 수 있는 교회. "교회 없음"은 항상 함께 나옵니다.
export const CHURCHES = [
  {
    id: 'lacc',
    name: { ko: 'LA 중앙교회', en: 'LA Central Church', es: 'Iglesia Central de LA' },
    readingPlan: 'https://ilhwan-moon.github.io/jungang-bulletin/data/reading-plan.json',
  },
];
