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

// 매일 알림(웹 푸시) 공개 키. Firebase 콘솔 → 프로젝트 설정 → 클라우드 메시징 → 웹 푸시 인증서. 공개되어도 되는 값입니다.
export const VAPID_KEY = 'BKqD7YOOQdQ-9T0lLQyZ8eCxzQZd8gCdkbuxTwyHxGXo7Zp_qtnPNOmNt1ASEonl9o5uBtbtwPcbwFElfjO3TWg';

// 앱 주인 계정(Firebase 사용자 UID). 이 계정으로 로그인했을 때만 '마이홈 기록 가져오기'가 보입니다. (마이홈은 주인 가족만 쓰는 앱)
export const OWNER_UID = '8KqGQJENsKbP3Bog4JYORSQn9qZ2';

// 성구암송 앱은 모든 교회가 하나를 함께 씁니다. 교회마다 다른 것은 순서(자료의 anchors / churches.<id>)뿐입니다.
const MEMORY = {
  memoryVerses: 'https://ilhwan-moon.github.io/jungang-bulletin/memory/data.json', // 일요일 알림의 「이번 주 성구암송」
  memoryApp: 'https://ilhwan-moon.github.io/jungang-bulletin/memory/', // 성구암송 앱 (?church=sf&lang=ko#YYYY-MM-DD 로 그 교회의 그 주)
};
const BULLETIN = 'https://ilhwan-moon.github.io/jungang-bulletin/';

// 선택할 수 있는 교회. "교회 없음"은 항상 함께 나옵니다. id 는 주일 소식지 앱(churches.js)과 같아야 합니다.
export const CHURCHES = [
  {
    id: 'lacc',
    askPastor: true, // 「목사님께 질문」. 목사님 계정 등록은 docs/PASTOR_QA.md
    name: { ko: 'LA 중앙교회', en: 'LA Central Church', es: 'Iglesia Central de LA' },
    // 교회 묵상 일정표(readingPlan)는 쓰지 않습니다: 2026-12-30 일환님 결정으로 맥체인이 기본. 다시 켜려면 아래 줄을 살리면 됩니다
    // readingPlan: 'https://ilhwan-moon.github.io/jungang-bulletin/data/reading-plan.json',
    ...MEMORY,
    sermons: 'data/church/lacc-sermons.json', // 교회 유튜브(@jbchlacentral) 최근 설교 영상 → GitHub Actions 가 3시간마다 받아 둠
    youtube: 'https://www.youtube.com/@jbchlacentral/streams',
    events: 'data/church/lacc-events.json', // 교회 구글 캘린더(laccc0691) → GitHub Actions 가 3시간마다 받아 둠
    bulletin: { // 주일 소식지 앱 (jungang-bulletin)
      api: 'https://script.google.com/macros/s/AKfycby_bK84XkJNhSuO4eb6KMV1RGGuZdv7bPvbfh4ZxMVkhE87T1g9Ux0Fs92ZjfNJ4XMhYw/exec',
      page: BULLETIN,
    },
  },
  { id: 'sf', name: { ko: '샌프란시스코 교회', en: 'San Francisco Church', es: 'Iglesia de San Francisco' }, ...MEMORY, bulletin: { page: BULLETIN } },
  { id: 'corona', name: { ko: '코로나교회', en: 'Corona Church', es: 'Iglesia de Corona' }, zh: true, ...MEMORY, bulletin: { page: BULLETIN } }, // zh: 소식지·성구암송 앱에 중국어가 있음
];
