// 지원 언어. 번역본은 getBible(https://getbible.net)의 퍼블릭 도메인 본문입니다.
export const LANGS = {
  ko: { label: '한국어', bible: 'korean', bibleName: '개역한글', html: 'ko' },
  en: { label: 'English', bible: 'web', bibleName: 'World English Bible', html: 'en' },
  zh: { label: '中文', bible: 'cus', bibleName: '和合本 (简体)', html: 'zh-Hans' },
};

export const T = {
  ko: { app: '매일 성경', settings: '설정', language: '언어', church: '교회', churchName: '교회 이름', churchNone: '선택 안 함', churchOther: '직접 입력', fontSize: '글자 크기',
    login: '구글로 로그인', logout: '로그아웃', loginPending: '구글 로그인 준비 중', guest: '로그인하지 않아도 성경을 읽을 수 있습니다.', loginFail: '로그인하지 못했습니다.',
    install: '홈 화면에 추가', installIos: 'Safari의 공유 버튼을 누른 뒤 "홈 화면에 추가"를 선택하세요.', installOther: '브라우저 메뉴에서 "홈 화면에 추가" 또는 "앱 설치"를 선택하세요.', installed: '홈 화면에서 실행 중입니다.',
    close: '닫기', prev: '이전 장', next: '다음 장', loading: '말씀을 불러오는 중…', error: '말씀을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.', secondNone: '함께 보기 없음', source: '본문' },
  en: { app: 'Daily Bible', settings: 'Settings', language: 'Language', church: 'Church', churchName: 'Church name', churchNone: 'None', churchOther: 'Enter manually', fontSize: 'Text size',
    login: 'Sign in with Google', logout: 'Sign out', loginPending: 'Google sign-in coming soon', guest: 'You can read without signing in.', loginFail: 'Sign-in failed.',
    install: 'Add to Home Screen', installIos: 'In Safari, tap Share, then "Add to Home Screen".', installOther: 'In your browser menu, choose "Add to Home screen" or "Install app".', installed: 'Running from your Home Screen.',
    close: 'Close', prev: 'Previous', next: 'Next', loading: 'Loading…', error: 'Could not load the text. Check your connection.', secondNone: 'No parallel text', source: 'Text' },
  zh: { app: '每日圣经', settings: '设置', language: '语言', church: '教会', churchName: '教会名称', churchNone: '不选择', churchOther: '手动输入', fontSize: '字体大小',
    login: '使用 Google 登录', logout: '退出登录', loginPending: 'Google 登录准备中', guest: '不登录也可以阅读圣经。', loginFail: '登录失败。',
    install: '添加到主屏幕', installIos: '在 Safari 中点击分享按钮，然后选择“添加到主屏幕”。', installOther: '在浏览器菜单中选择“添加到主屏幕”或“安装应用”。', installed: '正在从主屏幕运行。',
    close: '关闭', prev: '上一章', next: '下一章', loading: '正在加载…', error: '无法加载经文，请检查网络连接。', secondNone: '不对照', source: '经文' },
};
