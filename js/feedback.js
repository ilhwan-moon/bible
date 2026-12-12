// 의견 보내기: 보낼 내용 정리와 관리자 확인. 저장은 Firestore feedback/{id} (firestore.rules)
import { OWNER_UID } from './config.js';

export const APP_VERSION = 'v101'; // sw.js 의 CACHE 번호와 같게 (시험에서 확인)
export const FB_TYPES = ['inconvenient', 'improve', 'feature', 'bug'];
export const FB_STATUSES = ['received', 'reviewing', 'done'];
export const FB_TEXT_MAX = 4000;
export const FB_SHOT_MAX = 700000; // 줄인 화면 캡처(data URL) 글자 수. Firestore 문서 한도(1MB) 안

// 관리자 = 앱 주인 계정. 화면 표시용이고, 실제 권한은 firestore.rules 가 지킵니다
export const isAdmin = user => user?.uid === OWNER_UID;

/** 안 읽은 의견 id. 관리자 받은 의견: 처음 보는 남의 글 / 내 의견: 아직 안 본 답변. seen = { all: {id: true}, mine: {id: repliedAt} } */
export const unreadAll = (list, seen, uid) => list.filter(x => x.uid !== uid && !seen?.all?.[x.id]).map(x => x.id);
export const unreadMine = (list, seen) => list.filter(x => x.reply && seen?.mine?.[x.id] !== (x.repliedAt || 0)).map(x => x.id);

/** 보낼 문서. 내용이 없거나 종류가 틀리면 null. 칸을 바꾸면 firestore.rules 도 함께 */
export function makeFeedback({ type, text, uid, name, device, screen, hasShot }, now = Date.now()) {
  const body = String(text || '').trim().slice(0, FB_TEXT_MAX);
  if (!body || !uid || !FB_TYPES.includes(type)) return null;
  return {
    uid, name: String(name || '').slice(0, 100), type, text: body, status: 'received', createdAt: now,
    version: APP_VERSION, device: String(device || '').slice(0, 400), screen: String(screen || '').slice(0, 200), hasShot: Boolean(hasShot),
  };
}
