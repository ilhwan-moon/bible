// 목사님 답변 사이트: 누가 무엇을 보는지 정합니다. 화면·Firebase 와 무관해 시험이 함께 씁니다.
// 실제 접근 통제는 firestore.rules 가 합니다. 여기서는 권한이 없어지면 화면에 남은 내용을 바로 비웁니다.
import { CHURCHES, OWNER_UID } from '../js/config.js';
import { topicOf } from '../js/ask-topics.js';
import { isWaiting } from '../js/pastor.js';
import { memberEmail } from '../js/tov-share.js';

const blank = () => ({ user: null, admin: false, pastor: null, questions: [], loaded: false, stars: [], shares: [], pastors: [], trash: [], churches: [], requests: [], members: [], audit: [], failed: {} }); // failed: 불러오지 못한 목록 이름. pastor: null=확인 중, false=미등록, {name, church}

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

/** api: watchPastor(email, next, fail) · watchQuestions(church, next, fail) · watchStars(email, next, fail) · watchPastors(next, fail) 등은 구독 해제 함수를 돌려줍니다 */
export function createGate(api, render) {
  let s = blank(), turn = 0, stops = [], inbox = []; // inbox: 등록이 확인된 동안의 구독
  let church = '';
  const closeInbox = () => { inbox.forEach(stop => stop()); inbox = []; church = ''; s.questions = []; s.loaded = false; s.stars = []; s.shares = []; };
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
        // 최상위 관리자: 목사님 등록과 상관없이 모든 질문과 관리 목록을 봅니다
        s.pastor = ADMIN_ME;
        const watch = (key, start) => stops.push(start(live(list => { s[key] = list; delete s.failed[key]; if (key === 'questions') s.loaded = true; }), live(() => { s[key] = []; s.failed[key] = true; })));
        watch('questions', api.watchAllQuestions);
        watch('trash', api.watchTrash);
        watch('shares', api.watchAllShares);
        watch('pastors', api.watchPastors);
        watch('churches', api.watchChurches);
        watch('requests', api.watchRequests);
        watch('members', api.watchMembers);
        watch('audit', api.watchAudit);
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
        const fail = live(() => { if (open) { s.questions = []; s.failed.questions = true; } });
        const subs = [api.watchQuestions(church, keep('questions'), fail), api.watchStars(email, keep('stars'), live(() => { if (open) s.failed.stars = true; })),
          api.watchShares(church, live(list => { if (open) { s.shares = list; delete s.failed.shares; } }), live(() => { if (open) s.failed.shares = true; }))];
        inbox = [() => { open = false; subs.forEach(stop => stop()); }];
      }), live(() => { s.pastor = false; closeInbox(); s.failed.check = true; })));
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

/** 마지막으로 질문자가 글을 남긴 때: 여기서부터 기다린 시간을 셉니다 */
export const waitingSince = q => { const m = (q.thread || []).at(-1); return m?.from === 'asker' ? m.at : q.createdAt; };
/** 가장 오래 기다린 질문. 없으면 undefined */
export const longestWaiting = list => list.filter(isWaiting).sort((a, b) => waitingSince(a) - waitingSince(b))[0];

/** '방금' · '5분' · '3시간' · '2일' */
export function span(ms) {
  const m = Math.floor(ms / 60000);
  return m < 1 ? '방금' : m < 60 ? `${m}분` : m < 1440 ? `${Math.floor(m / 60)}시간` : `${Math.floor(m / 1440)}일`;
}
export const ago = (at, now = Date.now()) => { const t = span(now - at); return t === '방금' ? t : `${t} 전`; };

/** 질문·대화·말씀에서 찾기. 띄어쓰기는 보지 않습니다 */
export function searchQuestions(list, words) {
  const flat = t => String(t || '').replace(/\s/g, '').toLowerCase(), key = flat(words);
  return key ? list.filter(q => [q.text, q.passage, ...(q.thread || []).map(m => m.text)].some(t => flat(t).includes(key))) : list;
}

// ── 최상위 관리자: 교회·목사님·기록 ──
export const CHURCH_STATUS = { draft: '준비 중', active: '운영 중', suspended: '비활성' }; // 교회 통합 관리자와 같은 값
export const AUDIT = {
  'pastor-add': '목사님 등록', 'pastor-edit': '목사님 정보 수정', 'pastor-remove': '목사님 등록 삭제', 'church-add': '교회 등록', 'church-edit': '교회 정보 수정',
  'ask-approve': '질문 승인', 'ask-reject': '질문 신청 거절', 'ask-revoke': '질문 승인 취소',
  reply: '관리자 답변', unpublish: '비공개로 바꿈', 'edit-question': '질문 수정', 'edit-message': '대화 수정', share: '문답 나누기', unshare: '나누기 그만둠', topic: '주제 바꿈', publish: '공개로 바꿈', trash: '휴지통으로 옮김', purge: '완전히 지움', restore: '휴지통에서 되돌림',
  'church.create': '교회 등록', 'church.update': '교회 설정 변경', 'inbox.create': '접수 등록', 'inbox.reviewing': '접수 검토', 'inbox.done': '접수 처리', 'inbox.rejected': '접수 반려', // 교회 통합 관리자에서 한 일
};

const APP_CHURCHES = CHURCHES.filter(c => c.askPastor); // 질문을 받는 교회만. 나머지는 관리자가 등록해야 나옵니다
/** 앱 설정·교회 목록 문서·목사님·질문에 나온 교회를 한 목록으로 합칩니다 */
export function churchRows({ churches = [], pastors = [], questions = [], members = [], requests = [] }) {
  const saved = new Map(churches.map(c => [c.id, c])), used = [...pastors, ...questions, ...members, ...requests].map(x => x.church).filter(Boolean);
  return [...new Set([...APP_CHURCHES.map(c => c.id), ...saved.keys(), ...used])].map(id => {
    const doc = saved.get(id), app = APP_CHURCHES.find(c => c.id === id), here = list => list.filter(x => x.church === id);
    return {
      id, name: app?.name.ko || doc?.name || id, region: doc?.region || '', status: doc?.status || '', registered: !!doc, fixedName: !!app,
      asking: !!app?.askPastor, // 매일 성경 앱에서 질문을 보낼 수 있는 교회인지
      pastors: here(pastors).length, waiting: here(questions).filter(isWaiting).length, total: here(questions).length, members: here(members).length,
    };
  });
}

/** 새 교회 확인. 문제가 있으면 안내 글, 없으면 '' */
export function churchProblem({ id, name, region }, existing) {
  if (name.length < 2 || name.length > 40) return '교회 이름은 2~40자로 적어 주세요.';
  if (!region) return '지역을 적어 주세요.';
  if (id === undefined) return '';
  if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(id)) return '영문 이름은 영어 소문자, 숫자, 하이픈(-)으로 2~30자 적어 주세요.';
  if (id === 'la') return 'LA 중앙교회의 영문 이름은 lacc 입니다.';
  return existing.includes(id) ? '이미 있는 교회입니다.' : '';
}

/** 목사님께 카톡 등으로 보낼 안내 글 */
export const inviteText = (pastor, url) => [`${pastor.name}님, 성도들의 질문에 답하시는 화면입니다.`, url, `위 주소를 열고 「구글로 로그인」을 누르신 뒤, 이 계정으로 들어오시면 됩니다.\n${pastor.email}`].join('\n\n');

/** 답을 기다리는 것부터(오래 기다린 순), 답한 것은 새 것부터 */
export const sortQuestions = list => [...list].sort((a, b) => isWaiting(b) - isWaiting(a) || (isWaiting(a) ? waitingSince(a) - waitingSince(b) : b.createdAt - a.createdAt));

/** topic: 주제 id 또는 '' (분석 화면에서 고른 주제) */
/** tab: 'waiting' | 'answered' | 'star' | 'all'. church: 'mine' | 'all' | 교회 id. 즐겨찾기는 교회와 상관없이 모읍니다 */
export function pick(list, { tab, church, mine, stars, topic = '' }) {
  const where = church === 'mine' ? mine : church;
  return sortQuestions(list.filter(q => (tab === 'star' ? stars.includes(q.id)
    : (where === 'all' || q.church === where) && (tab === 'all' || isWaiting(q) === (tab === 'waiting')))
    && (!topic || topicOf(q) === topic)));
}
