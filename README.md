# bible

## 토브성경 개인 오프라인 사전
- 토브성경에 로그인한 브라우저에서 공식 사전 다운로드 주소 `https://bible.jbch.org/inc/api_bible.php?mode=download_dic`를 열어 JSON 파일을 저장합니다.
- 매일 성경의 한국어 사전 창에서 이 파일을 한 번 선택하면 해당 기기의 IndexedDB에 저장되어 이후 오프라인으로 뜻을 볼 수 있습니다.
- 파일과 사전 본문은 저장소·서버·계정 동기화에 올리지 않습니다. 다른 기기에서는 각 기기에서 별도로 가져와야 합니다.
- 공식 내려받기 JSON은 설명 본문만 포함합니다. 사진과 지도 좌표는 이 경로에서 제공되지 않습니다.

매일 성경(임시 이름) — https://ilhwan-moon.github.io/bible/ · 설계: [docs/SPEC.md](docs/SPEC.md)

## 1단계
- 성경 읽기: 개역한글 · KJV · WEB · Reina-Valera 1909 · 和合本(중국어 간체), 최대 3개 나란히. NKJV·RVR1960 은 Bible Gateway 링크
- 화면 언어 한국어 · English · Español
- 성경 찾기(한 줄 입력, 책→장→절), 이어 읽기·오늘 읽을 곳·최근·책갈피, 스와이프/←→
- 성경 검색: 범위·번역 선택, 책별 개수, 여러 낱말 AND, "따옴표" 정확히, 한국어는 띄어쓰기 무시
- 테마·대표 색·글꼴·글자 크기·줄 간격, 홈 화면 바로가기, 오프라인
- 교회: LA 중앙교회 / 교회 없음
- 구글 로그인·설정 저장: Firebase 설정을 넣으면 켜짐

검색의 "내 노트·형광펜·사전"은 그 기능이 생기는 3단계에서 더합니다.

## 2단계 (진행 중)
- 읽기표: 연도별 2개까지, 시작일 지정. 맥체인(기본) · 1년 통독(성경 순서) · 1년 통독(역사 순서) · 구약 3장+신약 1장 · 요일별 장르 · 신약 1년 주 5일 · 90일 · 10개 목록 · 시편·잠언 매달
  - 맥체인(1842, 퍼블릭 도메인) 목록은 `scripts/source/mcheyne.json`(github.com/willswire/mcheyne, Apache-2.0 에서 옮김) → `node scripts/mcheyne.mjs` → `js/mcheyne.js`
  - 그 밖의 출판사 표는 옮기지 않고 앱이 장 길이(`js/lengths.js`, `node scripts/lengths.mjs` 로 만듦)로 직접 나눔. 새 읽기표는 `js/plans.js` 의 `PLANS` 에 한 항목
- 체크: 읽을 곳 하나씩·하루 모두, 장을 끝까지 읽고 15초 넘게 머물면 자동(오늘 것 먼저, 없으면 밀린 날), 빠진 날·따라잡기 안내
- 통계: 진행률, 읽은 장, 연속 읽은 날 + 올해 최고, 이번 주(일요일부터)·이번 달
- 차트: 계획 대비 실제 누적선, 달력 히트맵, 66권 지도
- 「내 말씀 기록」: 자주 펼친 장·권, 많이 찾아본 낱말 (연도별/모든 해). 형광펜·노트는 3단계에서
- 연말 되돌아보기: 12월과 지난해에 읽은 날·장, 다 읽은 책, 가장 많이 펼친 장, 많이 찾은 낱말
- 교회별 「오늘 N명이 읽었어요」: 로그인하고 교회를 고른 사람이 그날 한 장이라도 끝까지 읽으면 한 번 셈. 설정에서 끌 수 있음(끄면 보이지도 세지도 않음). 숫자만 저장, 누가 읽었는지는 본인만 봄 → `firestore.rules` 의 `churches` 부분을 콘솔에 게시해야 켜짐
- 매일 알림: 설정에서 켜고 시간 고름(로그인 필요, iPhone은 홈 화면 앱에서). 오늘 읽을 곳, 일요일엔 내 교회의 이번 주 성구암송. 하루 한 번까지, 다 읽었으면 안 보냄
  - 기기 토큰·시간은 `users/{uid}/notify/settings`. 보내는 곳은 GitHub Actions(`.github/workflows/notify.yml` → `scripts/notify.mjs`, 15분마다)
  - 저장소 비밀값 `FIREBASE_SERVICE_ACCOUNT` 가 있어야 보냄 (Firebase 콘솔 → 프로젝트 설정 → 서비스 계정 → 새 비공개 키의 JSON 전체). 키 파일은 저장소에 넣지 않음
  - **매일 알림이 멈췄을 때**: 서비스 계정 키를 바꾸면(새로 만들고 이전 키를 지우면) 저장소 비밀값도 꼭 같이 바꾼다. 순서: ① Firebase 콘솔에서 새 비공개 키 만들기 ② GitHub 저장소 Settings → Secrets and variables → Actions → `FIREBASE_SERVICE_ACCOUNT` 를 새 JSON 전체로 바꾸기 ③ Actions → 매일 알림 → Run workflow (「키만 확인」을 켠 채로, 알림은 안 나감) ④ 성공하면 이전 키 지우기, 내려받은 키 파일 지우기
  - 실패하면 `scripts/ops/alert.sh` 가 이슈를 하나 만들어 주인에게 배정하고, 다시 되면 닫음. 저장소 비밀값 `NTFY_URL`(ntfy 주소 전체)을 넣으면 휴대폰으로도 알림. 공개 저장소라 주소를 코드에 적지 않음
  - 밀린 알림은 한꺼번에 나가지 않음: 읽기 알림은 그날 것만(정한 시각에서 3시간 안), 목사님 새 질문은 기기마다 "새 질문 N개" 한 번
- 구절마다 「N명」: 형광펜을 칠한 사람 수(모든 교회 합산, 3명 이상만, 로그인한 사람에게만). 첫 안내가 화면에 보인 계정부터 세고, 설정에서 끄면 보이지도 세지도 않음. 숫자는 하루 한 번 바뀜
  - 세는 곳은 GitHub Actions(`.github/workflows/verse-counts.yml` → `scripts/verse-counts.mjs`). 계정 문서에서 형광펜과 켜고 끈 설정만 읽어 더하고, 숫자만 `verseStats/all` 에 씀. 비밀값과 실패 알림은 매일 알림과 같은 것
  - 읽기 사용량: 하루에 계정 수만큼 + 여는 사람마다 한두 번. 3명 기준은 `js/verse-counts.js` 의 `MIN_PEOPLE`
  - 켜는 순서: Firebase 콘솔에 `firestore.rules` 게시 → 병합 → Actions 에서 한 번 실행. 규칙 시험은 `tests/rules/verse-stats.emulator.mjs`
- 아직: 로버트 로버츠 읽기표, 「우리 교회가 사랑한 구절」(형광펜이 생기는 3단계 뒤)

## 궁금한 말씀 (질문 노트)
- 절을 골라 「질문」, 읽는 화면에 작은 ? (답 기다림은 노랑), 내 기록 → 「궁금한 말씀」 탭에서 찾기·권별·상태
- 답은 여러 개(답한 사람·출처·날짜). 고치거나 지우기 전 내용은 수정 이력에 보관
- 저장: 이 기기 `dailybible.questions`, 로그인하면 `users/{uid}/questions/{id}` (기존 `firestore.rules` 의 본인 전용 규칙 안)
- 규칙은 `js/questions.js`, 저장 `js/questions-store.js`, 화면 `js/questions-ui.js`

## 목사님께 질문
- 비공개(익명)·공개로 보내고, 목사님이 답변. 새 질문은 목사님 기기에 푸시. 설계·켜는 순서: [docs/PASTOR_QA.md](docs/PASTOR_QA.md)
- `firestore.rules` 게시와 목사님 계정 등록을 해야 켜짐
- 코드: `js/pastor.js`, `js/pastor-ui.js`

## 목록 도구 (노트 · 궁금한 말씀 · 단어장)
- 좁은 화면: 제목 줄의 돋보기·걸러내기, 아래에서 올라오는 창, 적용 중일 때만 한 줄 표시, 내리면 제목 줄 숨김
- 넓은 화면: 목록 위에 펼친 모양. 기준은 `js/listbar.js` 의 `COMPACT` 와 `design.css` 의 같은 조건

## 양식 노트 (설교 · QT · 가정예배 · 성경공부 · 회의)
- 작성 화면은 제목 + 본문 하나. 본문에 「■ 항목」 양식과 오늘 날짜가 미리 들어가고, 빈 항목은 저장할 때 지움
- 날짜·장소·설교자·할 일 등은 저장할 때 본문에서 읽어 거르기·묶음·할 일 모아보기에 씀 (`js/form.js`)
- 예전에 칸마다 저장한 노트는 합쳐서 보여 주고, 고쳐 저장할 때 원래 내용을 `old` 에 함께 보관

## 의견 보내기
- 설정의 「사용법」 바로 아래, 사용법 화면 끝. 로그인해야 보낼 수 있음. 「내 의견」에서 상태(받음/검토 중/반영됨)와 답변 확인
- 앱 주인 계정(`OWNER_UID`)으로 로그인하면 같은 창에 「받은 의견」(목록·상태 변경·답변, 최근 200건), 설정에 「의견 관리」
- 숫자 배지(설정 아이콘과 메뉴): 관리자는 안 읽은 새 의견, 사용자는 안 본 답변. 로그인·앱으로 돌아올 때·설정 열 때 확인(1분에 한 번까지). 읽음은 `users/{uid}/seen/feedback`
- 저장: `feedback/{id}`, 화면 캡처는 `feedback/{id}/files/shot` (줄인 JPEG, Storage 안 씀)
- `firestore.rules` 의 `feedback` 부분을 콘솔에 게시해야 켜짐
- 코드: `js/feedback.js`, `js/feedback-ui.js` (버전 표시 `APP_VERSION` 은 `sw.js` 의 `CACHE` 번호와 함께 올림)

## 개발
- 앱 이름·로고·색·테마·글꼴: `js/brand.js` 수정 후 `node scripts/build.mjs`
- 시험: `node --test tests/app.test.mjs`
- 로컬 실행: `python3 -m http.server 8000`
- 화면 파일을 바꾸면 `sw.js` 의 `CACHE` 번호를 올립니다

## 본문 출처 (`scripts/convert_bible.py`)
| 번역 | 출처 |
| --- | --- |
| 개역한글(1961), 저작재산권 소멸 | ilhwan-moon/jungang-bulletin `bible/krv` (원자료 bluesaurel/Korean-Bible-1961-KRV). 본문 수정 없음 |
| KJV, Reina-Valera 1909 (퍼블릭 도메인) | scrollmapper/bible_databases. KJV 는 낱말 안 줄표(–)만 하이픈으로 |
| 和合本 1919 간체 (퍼블릭 도메인) | scrollmapper/bible_databases `sources/zh-hans/ChiUns.zip` (CrossWire ChiUns 3.1). `scripts/convert_cuv.py`. 글자는 고치지 않음 |
| World English Bible (퍼블릭 도메인, 이름은 eBible.org 상표) | https://ebible.org/Scriptures/engwebp_vpl.zip |

Reina-Valera 1909 는 일부 장(민 12–13, 욥 38–41, 욘 1–2 등)의 절 나눔이 다른 번역과 달라 나란히 볼 때 어긋날 수 있습니다.

## Firebase 연결
1. Firebase 콘솔에서 프로젝트 만들고 웹 앱 등록
2. Authentication → 로그인 방법 → Google 사용 설정, 설정 → 승인된 도메인에 `ilhwan-moon.github.io` 추가
3. Firestore 데이터베이스 만들기(지역은 나중에 못 바꿈), 규칙에 `firestore.rules` 내용 게시. `storage.rules` 는 4단계(Storage)에서
4. 웹 설정값을 `js/config.js` 의 `FIREBASE_CONFIG` 에 붙여 넣기

## 말씀 이해 가이드 (T-0035, v104)
- 절을 고른 뒤 「말씀 이해」: 고른 말씀·앞뒤 문맥(같은 장 앞뒤 2절)·책 갈래별 읽기 안내·`data/church/lacc-topics.json` 의 같은 주제 구절·책 배경. 코드 `js/understand.js`(계산, 시험 `tests/understand.test.mjs`), `js/understand-ui.js`(창).
- 새 해석을 만들지 않는다: 앞 네 가지는 앱 안 본문·목록에서만 나온다. 신학 문서 미확인 상태라 특정 교단 교리를 추정하지 않고 화면에 해석의 한계를 적는다.
- 책 배경(저자·시기·상황)은 `data/guide/background.json` 의 항목에 `reviewed: true` 가 있어야만 공개된다. 지금은 검토 완료 0건 → 「검토 후 공개」 안내만 보인다. 66권 모두 같은 구조로 채운다.
- 실시간 AI 생성은 쓰지 않는다(정확성 보장 불가, 키 노출·비용 위험). 선생성한 해설을 사람 검토 후 이 JSON에 넣는 방식이 기본이다.
- 롤백: 이 PR 병합을 되돌리면 된다(`git revert`). 서버·DB 변경 없음.
