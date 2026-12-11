// 목사님 답변 사이트: 누가 무엇을 보는지 정합니다. 화면·Firebase 와 무관해 시험이 함께 씁니다.
// 실제 접근 통제는 firestore.rules 가 합니다. 여기서는 권한이 없어지면 화면에 남은 내용을 바로 비웁니다.
import { OWNER_UID } from '../js/config.js';
import { memberEmail } from '../js/tov-share.js';

export const CHURCH = 'lacc';

const blank = () => ({ user: null, admin: false, pastor: null, questions: [], pastors: [], error: '' }); // pastor: null=확인 중

/** api: watchPastor(email, next, fail) · watchQuestions(next, fail) · watchPastors(next, fail) 는 구독 해제 함수를 돌려줍니다 */
export function createGate(api, render) {
  let s = blank(), turn = 0, stops = [], stopQuestions = null;
  const closeQuestions = () => { stopQuestions?.(); stopQuestions = null; s.questions = []; };
  const emit = () => render({ ...s, view: view(s) });

  function setUser(user) {
    turn++;
    stops.forEach(stop => stop()); stops = [];
    closeQuestions();
    s = blank();
    s.user = user || null;
    const mine = turn, live = fn => value => { if (mine === turn) { fn(value); emit(); } };
    if (user) {
      s.admin = user.uid === OWNER_UID;
      if (s.admin) stops.push(api.watchPastors(live(list => { s.pastors = list; }), live(() => { s.error = 'admin'; })));
      const email = user.emailVerified ? memberEmail(user.email) : null;
      if (!email) s.pastor = false;
      else stops.push(api.watchPastor(email, live(registered => {
        s.pastor = registered;
        // null: 연결이 끊겨 확인할 수 없음. false: 등록 안 됨. 둘 다 질문을 비웁니다
        if (!registered) return closeQuestions();
        if (stopQuestions) return;
        // 구독을 닫은 뒤 늦게 도착한 응답은 버립니다
        let open = true;
        const stop = api.watchQuestions(
          live(list => { if (open) s.questions = sortQuestions(list); }),
          live(() => { if (open) { s.questions = []; s.error = 'questions'; } }));
        stopQuestions = () => { open = false; stop(); };
      }), live(() => { s.pastor = false; closeQuestions(); s.error = 'check'; })));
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
export const sortQuestions = list => [...list].sort((a, b) => Boolean(a.answer) - Boolean(b.answer) || b.createdAt - a.createdAt);
