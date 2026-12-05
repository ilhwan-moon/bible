# bible

매일 성경 앱 — https://ilhwan-moon.github.io/bible/

## 1단계
- 성경 읽기 (한국어 개역한글 · English WEB · 中文 和合本, 두 언어 함께 보기). 본문은 getBible 에서 받습니다.
- 교회 선택 (이 기기에 저장), 홈 화면 바로가기
- 구글 로그인: `js/config.js` 에 Firebase 웹 설정을 넣으면 켜집니다.

## Firebase 연결
1. Firebase 콘솔에서 프로젝트 만들고 웹 앱 등록
2. Authentication → 로그인 방법 → Google 사용 설정
3. Authentication → 설정 → 승인된 도메인에 `ilhwan-moon.github.io` 추가
4. 웹 설정값을 `js/config.js` 의 `FIREBASE_CONFIG` 에 붙여 넣기
