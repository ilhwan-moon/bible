// 앱 이름·짧은 이름·로고·대표 색·테마·글꼴은 이 파일에서만 바꿉니다.
// 바꾼 뒤 `node scripts/build.mjs` 를 실행하면 manifest, 화면 제목, 공유 미리보기, 아이콘에 반영됩니다.
export const BRAND = {
  url: 'https://ilhwan-moon.github.io/bible/',
  name: { ko: '매일 성경', en: 'Daily Bible', es: 'Biblia Diaria' }, // 임시 이름
  shortName: { ko: '매일 성경', en: 'Daily Bible', es: 'Biblia' },
  description: { ko: '한국어 · English · Español 성경 읽기', en: 'Read the Bible in Korean, English and Spanish', es: 'Lea la Biblia en coreano, inglés y español' },
  defaultLang: 'ko',
  color: '#1f5492',
  background: '#f6f5f1',
  screenshots: { wide: 'img/install/wide.jpg', narrow: 'img/install/narrow.jpg' }, // 설치 창용 화면 (1280x720, 540x960)
  logo: { 180: 'icons/icon-180.png', 192: 'icons/icon-192.png', 512: 'icons/icon-512.png' },
};

export const THEMES = [
  { id: 'system', name: { ko: '휴대폰 따라', en: 'System', es: 'Sistema' } },
  { id: 'light', name: { ko: '밝게', en: 'Light', es: 'Claro' } },
  { id: 'dark', name: { ko: '어둡게', en: 'Dark', es: 'Oscuro' } },
  { id: 'paper', name: { ko: '종이', en: 'Paper', es: 'Papel' } },
];

// color: 밝은 화면, dark: 어두운 화면
export const ACCENTS = [
  { id: 'blue', color: BRAND.color, dark: '#93b9e8', name: { ko: '선교회 파랑', en: 'Mission blue', es: 'Azul misión' } },
  { id: 'green', color: '#2c5f44', dark: '#99cdaa', name: { ko: '숲 초록', en: 'Forest green', es: 'Verde bosque' } },
  { id: 'violet', color: '#56478a', dark: '#c0b2ea', name: { ko: '저녁 보라', en: 'Evening violet', es: 'Violeta' } },
  { id: 'gray', color: '#3a3f46', dark: '#d2d5d9', name: { ko: '회색', en: 'Gray', es: 'Gris' } },
];

// Google Fonts. 고른 글꼴만 불러옵니다. 첫 항목이 기본값입니다.
export const FONTS = {
  ko: [
    { id: 'notoserifkr', family: 'Noto Serif KR', name: '본명조', generic: 'serif' },
    { id: 'gowunbatang', family: 'Gowun Batang', name: '고운바탕', generic: 'serif' },
    { id: 'nanummyeongjo', family: 'Nanum Myeongjo', name: '나눔명조', generic: 'serif' },
    { id: 'notosanskr', family: 'Noto Sans KR', name: '본고딕', generic: 'sans-serif' },
    { id: 'nanumgothic', family: 'Nanum Gothic', name: '나눔고딕', generic: 'sans-serif' },
    { id: 'gowundodum', family: 'Gowun Dodum', name: '고운돋움', generic: 'sans-serif' },
  ],
  latin: [
    { id: 'notoserif', family: 'Noto Serif', name: 'Serif', generic: 'serif' },
    { id: 'notosans', family: 'Noto Sans', name: 'Sans', generic: 'sans-serif' },
    { id: 'literata', family: 'Literata', name: 'Literata', generic: 'serif' },
  ],
};

export const SIZES = [16, 18, 21, 25, 30]; // 마지막이 어르신용
export const LEADINGS = [1.5, 1.8, 2.15];
