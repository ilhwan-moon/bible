import test from 'node:test';
import assert from 'node:assert/strict';
import { externalUrl, finishRedirect, guardInApp, inAppKind, shouldRedirect, signIn } from '../js/login.js';

const KAKAO_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.0';
const KAKAO_AND = 'Mozilla/5.0 (Linux; Android 13; SM-S918N Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36;KAKAOTALK 2510130';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const PWA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const CHROME_AND = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15';
const INSTA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 300.0';
const URL0 = 'https://ilhwan-moon.github.io/bible/pastor/?x=1';

test('인앱 감지: 카톡·인스타·안드로이드 웹뷰만, 사파리·크롬·PC·홈 화면 앱은 아님', () => {
  assert.equal(inAppKind(KAKAO_IOS), 'kakao');
  assert.equal(inAppKind(KAKAO_AND), 'kakao');
  assert.equal(inAppKind(INSTA), 'instagram');
  assert.equal(inAppKind('Mozilla/5.0 (Linux; Android 13; wv) Chrome/120'), 'webview');
  for (const ua of [SAFARI, PWA, CHROME_AND, DESKTOP]) assert.equal(inAppKind(ua), '');
});

test('외부 브라우저 주소: 카톡은 openExternal, 라인은 파라미터, 안드로이드는 크롬 intent, 아이폰 기타는 없음', () => {
  assert.equal(externalUrl('kakao', KAKAO_IOS, URL0), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(URL0));
  assert.match(externalUrl('line', '', URL0), /openExternalBrowser=1/);
  assert.equal(externalUrl('instagram', 'Android Instagram', URL0), 'intent://ilhwan-moon.github.io/bible/pastor/?x=1#Intent;scheme=https;package=com.android.chrome;end');
  assert.equal(externalUrl('instagram', INSTA, URL0), '');
});

test('팝업 실패 중 이동 방식으로 바꿀 오류만 고름', () => {
  assert.ok(shouldRedirect({ code: 'auth/popup-blocked' }));
  assert.ok(shouldRedirect({ message: 'Unable to process request due to missing initial state.' }));
  assert.ok(!shouldRedirect({ code: 'auth/popup-closed-by-user' }));
  assert.ok(!shouldRedirect(null));
});

const fakeA = (popup) => {
  const calls = [];
  return { calls, GoogleAuthProvider: class {}, signInWithPopup: async () => { calls.push('popup'); return popup(); }, signInWithRedirect: async () => { calls.push('redirect'); return 'r'; }, getRedirectResult: async () => { throw new Error('x'); } };
};

test('로그인: 팝업 성공이면 이동 안 함, 막히면 이동, 창 닫기는 오류 그대로', async () => {
  const ok = fakeA(() => 'u'); assert.equal(await signIn(ok, {}), 'u'); assert.deepEqual(ok.calls, ['popup']);
  const blocked = fakeA(() => { throw { code: 'auth/popup-blocked' }; }); assert.equal(await signIn(blocked, {}), 'r'); assert.deepEqual(blocked.calls, ['popup', 'redirect']);
  const state = fakeA(() => { throw new Error('missing initial state'); }); await signIn(state, {}); assert.deepEqual(state.calls, ['popup', 'redirect']);
  const closed = fakeA(() => { throw { code: 'auth/popup-closed-by-user' }; });
  await assert.rejects(signIn(closed, {}), e => e.code === 'auth/popup-closed-by-user'); assert.deepEqual(closed.calls, ['popup']);
  assert.equal(await finishRedirect(fakeA(), {}), null);
});

test('인앱이 아니면 안내를 띄우지 않음', () => {
  assert.equal(guardInApp({ ua: SAFARI, url: URL0, doc: {} }), false);
});
