// 목사님 답변 사이트: 누가 무엇을 보는지 정합니다. 화면·Firebase 와 무관해 시험이 함께 씁니다.
// 실제 접근 통제는 firestore.rules 가 합니다. 여기서는 권한이 없어지면 화면에 남은 내용을 바로 비웁니다.
import { OWNER_UID } from '../js/config.js';
import { isWaiting } from '../js/pastor.js';
import { memberEmail } from '../js/tov-share.js';

const blank = () => ({ user: null, admin: false, pastor: null, questions: [], loaded: false, stars: [], pastors: [], trash: [], error: '' }); // pastor: null=확인 중, false=미등록, {name, church}

/** 최상위 관리자는 모든 교회의 질문을 보고 답합니다. church 'all' 은 필터 없음 */
export const ADMIN_ME = { name: '관리자', church: 'all', admin: true };

/** 관리자가 대화의 한 칸(index, -1 이면 질문 본문)을 고칠 때 보낼 변경분. 마지막 답을 고치면 답변 요약도 함께 고칩니다 */
export function editFields(item, index, text) {
  const t = String(text ?? '').trim();
  if (!t || t.length > (index < 0 ? 2000 : 4000)) return null;
  if (index < 0) return { text: t };
  const thread = (item.thread || []).map((m, i) => (i === index ? { ...m, text: t } : m));
  if (index >= thread.length) return null;
  const lastMsg = thread[thread.length - 1];
  const out = { thread };
  if (index === thread.length - 1 && lastMsg.from === 'pastor') out.answer = t;
  return out;
}

/** api: watchPastor(email, next, fail) · watchQuestions(church, next, fail) · watchStars(email, next, fail) · watchPastors(next, fail) 는 구독 해제 함수를 돌려줍니다 */
export function createGate(api, render) {
  let s = blank(), turn = 0, stops = [], inbox = []; // inbox: 등록이 확인된 동안의 구독
  let church = '';
  const closeInbox = () => { inbox.forEach(stop => stop()); inbox = []; church = ''; s.questions = []; s.loaded = false; s.stars = []; };
  const emit = () => render({ ...s, view: view(s) });

  function setUser(user) {
    turn++;
    stops.forEach(stop => stop()); stops = [];
    closeInbox();
    s = blank();
    s.user = user || null;
    const mine = turn, live = fn => value => { if (mine === turn) { fn(value); emit(); } };
    if (user) {
      s.admin = user.uid === OWNER_UID;
      if (s.admin) {
        stops.push(api.watchPastors(live(list => { s.pastors = list; }), live(() => { s.error = 'admin'; })));
        // 최상위 관리자: 목사님 등록과 상관없이 모든 질문과 휴지통을 봅니다
        s.pastor = ADMIN_ME;
        stops.push(api.watchAllQuestions(live(list => { s.questions = list; s.loaded = true; }), live(() => { s.questions = []; s.error = 'questions'; })));
        stops.push(api.watchTrash(live(list => { s.trash = list; }), live(() => { s.error = 'trash'; })));
        return emit();
      }
      const email = user.emailVerified ? memberEmail(user.email) : null;
      if (!email) s.pastor = false;
      else stops.push(api.watchPastor(email, live(me => {
        s.pastor = me && me.church ? me : me === null ? null : false;
        // null: 연결이 끊겨 확인할 수 없음. false: 등록 안 됨. 둘 다 질문을 비웁니다
        if (!s.pastor) return closeInbox();
        if (church === s.pastor.church) return;
        closeInbox(); // 처음이거나 관리자가 소속 교회를 바꿈
        church = s.pastor.church;
        // 구독을 닫은 뒤 늦게 도착한 응답은 버립니다
        let open = true;
        const keep = key => live(list => { if (open) { s[key] = list; if (key === 'questions') s.loaded = true; } }); // loaded: 첫 목록이 온 뒤부터 '질문 없음'을 말할 수 있음
        const fail = live(() => { if (open) { s.questions = []; s.error = 'questions'; } });
        const subs = [api.watchQuestions(church, keep('questions'), fail), api.watchStars(email, keep('stars'), live(() => { if (open) s.error = 'stars'; }))];
        inbox = [() => { open = false; subs.forEach(stop => stop()); }];
      }), live(() => { s.pastor = false; closeInbox(); s.error = 'check'; })));
    }
    emit();
  }
  return { setUser };
}

/** 'out' 로그인 전 · 'checking' 확인 중 · 'denied' 등록 안 됨 · 'in' 들어옴(목사님 또는 관리자) */
export function view(s) {
  if (!s.user) return 'out';
  if (s.pastor || s.admin) return 'in';
  return s.pastor === null ? 'checking' : 'denied';
}

/** 답을 기다리는 것부터, 그 안에서는 새 것부터 */
export const sortQuestions = list => [...list].sort((a, b) => isWaiting(b) - isWaiting(a) || b.createdAt - a.createdAt);

/** tab: 'waiting' | 'answered' | 'star' | 'all'. church: 'mine' | 'all' | 교회 id. 즐겨찾기는 교회와 상관없이 모읍니다 */
export function pick(list, { tab, church, mine, stars }) {
  const where = church === 'mine' ? mine : church;
  return sortQuestions(list.filter(q => (tab === 'star' ? stars.includes(q.id)
    : (where === 'all' || q.church === where) && (tab === 'all' || isWaiting(q) === (tab === 'waiting')))));
}
