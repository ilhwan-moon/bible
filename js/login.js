// 구글 로그인 공용: 인앱 브라우저(카카오톡 등) 감지·외부 브라우저 열기, 팝업 → 안 되면 이동(redirect) 방식.
// 구글은 인앱 브라우저의 로그인을 막고(disallowed_useragent), 아이폰 사파리·인앱에서는 로그인 창과 앱 사이의 저장소가 갈려
// 'Unable to process request due to missing initial state' 오류가 납니다.

const APPS = [['kakao', /KAKAOTALK/i], ['instagram', /Instagram/i], ['facebook', /FBAN|FBAV|FB_IAB/i], ['line', /\bLine\//i], ['naver', /NAVER\(inapp|NAVER\/|naver\(inapp/i], ['band', /\bBAND\//i], ['daum', /DaumApps/i]];

/** 인앱 브라우저 종류. 아니면 '' */
export function inAppKind(ua = navigator.userAgent) {
  for (const [kind, re] of APPS) if (re.test(ua)) return kind;
  // 안드로이드 웹뷰(wv) 표시. (아이폰은 홈 화면 앱도 사파리 표시가 없어 구분하지 않음)
  if (/Android/.test(ua) && /; wv\)/.test(ua)) return 'webview';
  return '';
}

/** 외부 브라우저로 여는 주소. 자동으로 열 방법이 없으면 ''(안내 + 주소 복사로 대신) */
export function externalUrl(kind, ua, url) {
  if (kind === 'kakao') return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
  if (kind === 'line') { const u = new URL(url); u.searchParams.set('openExternalBrowser', '1'); return u.href; }
  if (/Android/.test(ua)) { const u = new URL(url); return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.slice(0, -1)};package=com.android.chrome;end`; }
  return '';
}

const REDIRECT_CODES = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'];
/** 팝업이 안 되는 환경이면 이동 방식으로 바꿔야 하는 오류인지 */
export const shouldRedirect = e => REDIRECT_CODES.includes(e?.code) || /initial state/i.test(e?.message || '');

/** 팝업 우선, 안 되면 이동 방식. 사용자가 창을 닫은 경우는 그대로 오류를 돌려줌 */
export async function signIn(a, auth) {
  const provider = new a.GoogleAuthProvider();
  try { return await a.signInWithPopup(auth, provider); }
  catch (e) { if (shouldRedirect(e)) return a.signInWithRedirect(auth, provider); throw e; }
}

/** 이동 방식으로 돌아온 로그인을 마무리 (실패해도 앱은 계속) */
export const finishRedirect = (a, auth) => a.getRedirectResult(auth).catch(() => null);

/** 인앱 브라우저면 외부 브라우저 열기를 시도하고, 안내(큰 글씨 + 주소 복사)를 띄운다. 인앱이 아니면 false */
export function guardInApp({ auto = false, ua = navigator.userAgent, url = location.href, doc = document } = {}) {
  const kind = inAppKind(ua);
  if (!kind) return false;
  const target = externalUrl(kind, ua, url);
  if (target && (auto || kind !== 'webview')) location.href = target;
  if (doc.getElementById('inAppGuide')) return true;
  const box = doc.createElement('div');
  box.id = 'inAppGuide'; box.setAttribute('role', 'alert');
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff;color:#111;padding:28px 22px;overflow:auto;font-size:20px;line-height:1.6';
  const h = doc.createElement('p'); h.style.cssText = 'font-size:26px;font-weight:700;margin:0 0 12px'; h.textContent = '인터넷 앱(사파리·크롬)에서 열어 주세요';
  const p = doc.createElement('p'); p.textContent = '지금 보시는 화면에서는 구글 로그인이 막혀 있습니다. 아래 순서로 해 주세요.';
  const ol = doc.createElement('ol'); ol.style.paddingLeft = '1.2em';
  for (const t of ['아래 「주소 복사」 버튼을 누르세요.', '사파리나 크롬 앱을 여세요.', '주소 칸에 붙여 넣고 열어 주세요.']) { const li = doc.createElement('li'); li.textContent = t; ol.append(li); }
  const copy = doc.createElement('button'); copy.type = 'button'; copy.textContent = '주소 복사';
  copy.style.cssText = 'font-size:22px;padding:14px 24px;border-radius:12px;border:0;background:#2a5bd7;color:#fff;margin-top:8px';
  const note = doc.createElement('p'); note.setAttribute('role', 'status');
  copy.onclick = async () => { try { await navigator.clipboard.writeText(url); note.textContent = '복사했습니다. 사파리나 크롬에 붙여 넣어 주세요.'; } catch { note.textContent = `복사가 안 되면 이 주소를 눌러 길게 누르고 복사해 주세요: ${url}`; } };
  const close = doc.createElement('button'); close.type = 'button'; close.textContent = '닫기';
  close.style.cssText = 'font-size:16px;margin:12px 0 0 12px;padding:10px 16px;border-radius:10px;border:1px solid #888;background:#fff;color:#111';
  close.onclick = () => box.remove();
  box.append(h, p, ol, copy, close, note);
  doc.body.append(box);
  return true;
}
