// 최상위 관리자 화면: 교회 · 목사님 · 질문 승인 · 기록. 목사님 계정에는 보이지 않고, 규칙(firestore.rules)도 막습니다.
import { el } from '../js/dom.js';
import { icon } from '../js/icons.js';
import { memberEmail } from '../js/tov-share.js';
import { AUDIT, CHURCH_STATUS, ago, churchProblem, churchRows, inviteText } from './core.js';
import { confirmSheet, formSheet } from './sheet.js';

export const ADMIN_PAGES = [
  { id: 'churches', name: '교회', icon: 'church' }, { id: 'pastors', name: '목사님', icon: 'user' }, { id: 'asks', name: '승인', icon: 'users' }, { id: 'log', name: '기록', icon: 'clock' },
];
const PORTAL = 'https://ilhwan-moon.github.io/church-admin/'; // 교회 통합 관리자: 교회별 쓰는 앱, 처리함
const btn = (name, text, onclick, cls = 'soft') => el('button', { type: 'button', class: cls, onclick }, name ? icon(name, 22) : null, text);
const head = (title, text, action) => el('div', { class: 'page-head' }, el('div', {}, el('h2', {}, title), el('p', { class: 'small' }, text)), action);
const blank = text => el('div', { class: 'empty' }, el('p', {}, text));
const failedNote = (s, ...keys) => (keys.some(k => s.failed[k]) ? el('p', { class: 'warn-box', role: 'alert' }, '일부 내용을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침해 주세요.') : null);
const churchOptions = s => churchRows(s).filter(c => c.status !== 'suspended').map(c => [c.id, c.name]);
const online = () => (navigator.onLine ? '' : '인터넷 연결을 확인해 주세요.');
const attempt = async job => { try { await job(); return ''; } catch (e) { return e?.message === 'exists' ? '이미 있는 교회입니다.' : '저장하지 못했습니다. 다시 시도해 주세요.'; } };

// ── 교회 ──
function churches(s, ctx) {
  const rows = churchRows(s), ids = rows.map(c => c.id);
  const add = async () => {
    const ok = await formSheet('교회 추가', [
      { name: 'name', label: '교회 이름', placeholder: '예: 샌프란시스코 교회', max: 40 },
      { name: 'region', label: '지역', placeholder: '예: San Francisco, CA', max: 60 },
      { name: 'id', label: '영문 이름', placeholder: '예: sf', max: 30, hint: '교회를 구분하는 이름이라 나중에 바꿀 수 없습니다. 교회 소식 등 다른 앱에서 쓰는 이름이 있으면 같게 적어 주세요.' },
    ], '추가', v => { const c = { ...v, id: v.id.toLowerCase() }; return churchProblem(c, ids) || online() || attempt(() => ctx.api.addChurch(c)); });
    if (ok) ctx.say('교회를 추가했습니다.');
  };
  const edit = async c => {
    const ok = await formSheet('교회 정보 고치기', [
      { name: 'name', label: '교회 이름', value: c.name, max: 40, readonly: c.fixedName, hint: c.fixedName ? '매일 성경 앱에 정해 둔 이름이라 여기서 바꿀 수 없습니다.' : '' },
      { name: 'region', label: '지역', value: c.region, max: 60 },
      { name: 'status', label: '상태', value: c.status || 'draft', options: Object.entries(CHURCH_STATUS), hint: '관리용 표시입니다. 비활성으로 바꿔도 등록된 목사님의 접속은 막히지 않습니다.' },
    ], '저장', v => {
      const problem = churchProblem({ name: v.name, region: v.region }, ids) || online();
      if (problem) return problem;
      const { name, region, status } = v;
      if (!c.registered) return attempt(() => ctx.api.addChurch({ id: c.id, name, region, status })); // 앱에는 있지만 교회 목록 문서가 없던 교회
      const patch = c.fixedName ? { region, status } : { name, region, status };
      return attempt(() => ctx.api.updateChurch(c.id, patch, patch.name && patch.name !== c.name ? s.pastors.filter(p => p.church === c.id).map(p => p.email) : []));
    });
    if (ok) ctx.say('교회 정보를 고쳤습니다.');
  };
  const num = (n, label) => el('div', {}, el('b', {}, String(n)), el('span', { class: 'small' }, label));
  return [
    head('교회', '교회마다 목사님, 질문, 승인된 교인을 한눈에 봅니다.', btn('plus', '교회 추가', add, 'primary')),
    failedNote(s, 'churches', 'pastors', 'questions', 'members'),
    el('div', { class: 'cards' }, ...rows.map(c => el('article', { class: 'plain' },
      el('div', { class: 'card-head' }, el('h3', {}, c.name), el('b', { class: `badge ${c.asking ? 'answered' : 'quiet'}` }, c.asking ? '질문 받는 중' : '질문 안 받음')),
      el('p', { class: 'small' }, [c.region, CHURCH_STATUS[c.status] || '교회 목록에 없음'].filter(Boolean).join(' · ')),
      el('div', { class: 'nums' }, num(c.waiting, '답할 질문'), num(c.pastors, '목사님'), num(c.members, '승인 교인')),
      c.asking && !c.pastors && !s.failed.pastors ? el('p', { class: 'warn-box' }, '답할 목사님이 없습니다. 목사님을 등록해 주세요.') : null,
      c.asking ? null : el('p', { class: 'small' }, '매일 성경 앱에서 이 교회로는 아직 질문을 보낼 수 없습니다.'),
      el('div', { class: 'acts' }, btn('ask', '질문 보기', () => ctx.showChurch(c.id)),
        s.failed.churches ? null : btn('pen', '고치기', () => edit(c)))))),
    el('p', { class: 'small foot' }, '교회마다 쓰는 앱은 ', el('a', { href: PORTAL, target: '_blank', rel: 'noopener' }, '교회 통합 관리자'), '에서 정합니다.'),
  ];
}

// ── 목사님 ──
function pastors(s, ctx) {
  const rows = churchRows(s), byId = new Map(rows.map(c => [c.id, c]));
  const store = (email, v, at) => {
    const c = byId.get(v.church);
    return attempt(() => ctx.api.savePastor(email, { name: v.name, church: v.church, churchName: c && !c.fixedName ? c.name : '', at }));
  };
  const add = async () => {
    const ok = await formSheet('목사님 등록', [
      { name: 'name', label: '목사님 이름', placeholder: '예: 홍길동 목사', max: 50, hint: '답변에 이 이름이 보입니다.' },
      { name: 'email', label: '구글 이메일', type: 'email', hint: '로그인할 때 쓰시는 구글 계정이어야 합니다.' },
      { name: 'church', label: '소속 교회', options: churchOptions(s), value: churchOptions(s)[0]?.[0] },
    ], '등록', v => {
      const email = memberEmail(v.email);
      if (!v.name) return '목사님 이름을 적어 주세요.';
      if (!email) return '이메일 주소를 확인해 주세요.';
      if (s.pastors.some(p => p.email === email)) return '이미 등록된 이메일입니다. 목록에서 고치기를 눌러 주세요.';
      return online() || store(email, v, 0);
    });
    if (ok) ctx.say('목사님을 등록했습니다. 안내 글을 복사해 보내 주세요.');
  };
  const edit = async p => {
    const options = churchOptions(s);
    if (!options.some(([id]) => id === p.church)) options.push([p.church, byId.get(p.church)?.name || p.church]);
    const ok = await formSheet('목사님 정보 고치기', [
      { name: 'name', label: '목사님 이름', value: p.name, max: 50, hint: '이미 보낸 답변의 이름은 그대로 남습니다.' },
      { name: 'email', label: '구글 이메일', value: p.email, readonly: true, hint: '이메일이 바뀌었으면 새로 등록한 뒤 이전 이메일을 삭제해 주세요.' },
      { name: 'church', label: '소속 교회', value: p.church, options },
    ], '저장', v => (v.name ? online() || store(p.email, v, p.at || Date.now()) : '목사님 이름을 적어 주세요.'));
    if (ok) ctx.say('목사님 정보를 고쳤습니다.');
  };
  const remove = async (p, button) => {
    if (await confirmSheet('등록을 삭제할까요?', [`${p.name} (${p.email})`, '바로 질문을 볼 수 없게 됩니다. 이미 보낸 답변은 남습니다.'], '삭제', true)) ctx.save(button, () => ctx.api.removePastor(p.email, p.church), '등록을 삭제했습니다.');
  };
  const url = new URL('./', location.href).href.split('#')[0];
  return [
    head('목사님', '등록된 구글 이메일로만 들어와 자기 교회 질문을 보고 답합니다.', btn('plus', '목사님 등록', add, 'primary')),
    failedNote(s, 'pastors'),
    s.pastors.length ? el('div', { class: 'cards' }, ...s.pastors.map(p => el('article', { class: 'plain' },
      el('h3', {}, p.name || '이름 없음'),
      el('p', {}, byId.get(p.church)?.name || p.church),
      el('p', { class: 'small wrap' }, p.email),
      el('div', { class: 'acts lead' }, btn('copy', '안내 글 복사하기', () => ctx.copy(inviteText(p, url), '안내 글을 복사했습니다. 카톡에 붙여 넣어 보내 주세요.')),
        btn('pen', '고치기', () => edit(p)), btn('trash', '삭제하기', e => remove(p, e.currentTarget), 'soft bad')))))
      : s.failed.pastors ? null : blank('등록된 목사님이 없습니다. 위의 「목사님 등록」을 눌러 주세요.'),
  ];
}

// ── 질문 승인 ──
function asks(s, ctx) {
  const name = id => churchRows(s).find(c => c.id === id)?.name || id;
  const requests = [...s.requests].sort((a, b) => a.at - b.at), members = [...s.members].sort((a, b) => b.at - a.at);
  return [
    head('질문 승인', '승인한 교인만 목사님께 질문할 수 있습니다.'),
    failedNote(s, 'requests', 'members'),
    el('h3', {}, `기다리는 신청 ${requests.length}건`),
    requests.length ? el('div', { class: 'cards' }, ...requests.map(r => el('article', { class: 'plain' },
      el('p', { class: 'small' }, `${name(r.church)} · ${ago(r.at)}`), el('p', { class: 'body' }, r.intro),
      el('div', { class: 'pair' },
        btn('', '거절하기', async e => { const b = e.currentTarget; if (await confirmSheet('이 신청을 거절할까요?', '신청서가 지워집니다. 본인이 다시 신청할 수 있습니다.', '거절', true)) ctx.save(b, () => ctx.api.rejectAsk(r), '신청을 거절했습니다.'); }),
        btn('check', '승인하기', e => ctx.save(e.currentTarget, () => ctx.api.approveAsk(r), '승인했습니다.'), 'primary')))))
      : s.failed.requests ? null : blank('기다리는 신청이 없습니다.'),
    el('h3', {}, `승인된 교인 ${members.length}명`),
    el('p', { class: 'small' }, '익명 약속을 지키려고 승인한 뒤에는 이름과 소개 글을 남기지 않습니다. 그래서 교회와 승인한 날만 보입니다.'),
    members.length ? el('ul', { class: 'lines' }, ...members.map(m => el('li', {}, el('span', {}, name(m.church), el('span', { class: 'small' }, ` ${ctx.when(m.at)}`)),
      btn('', '승인 취소', async e => { const b = e.currentTarget; if (await confirmSheet('승인을 취소할까요?', [`${name(m.church)}, ${ctx.when(m.at)}에 승인한 교인입니다.`, '새 질문을 보낼 수 없게 됩니다. 이미 보낸 질문은 남습니다.'], '승인 취소', true)) ctx.save(b, () => ctx.api.revokeAsk(m), '승인을 취소했습니다.'); })))) : null,
  ];
}

// ── 기록 ──
function log(s, ctx) {
  const names = new Map(churchRows(s).map(c => [c.id, c.name]));
  const about = a => [names.get(a.church || a.targetId), a.targetType !== 'church' && /@/.test(a.target || '') ? a.target : ''].filter(Boolean).join(' · ');
  return [
    head('기록', '관리자가 한 일을 최근 것부터 100건까지 보여 줍니다. 질문과 답변 내용은 기록하지 않습니다.'),
    failedNote(s, 'audit'),
    s.audit.length ? el('ul', { class: 'lines' }, ...s.audit.map(a => el('li', {}, el('span', {}, el('b', {}, AUDIT[a.action] || a.action), el('br'), el('span', { class: 'small wrap' }, about(a))), el('span', { class: 'small' }, ctx.when(a.at)))))
      : s.failed.audit ? null : blank('아직 기록이 없습니다.'),
  ];
}

const VIEWS = { churches, pastors, asks, log };
/** ctx: { api, save, say, copy, when, showChurch } */
export function paintAdmin(box, page, s, ctx) {
  // 새 자료가 와서 다시 그려도 누르려던 단추를 잃지 않게 합니다
  const at = box.contains(document.activeElement) ? [...box.querySelectorAll('button, a')].indexOf(document.activeElement) : -1, label = document.activeElement?.textContent;
  const tabs = el('nav', { class: 'sub', 'aria-label': '관리' }, ...ADMIN_PAGES.map(p => el('a', { href: `#admin=${p.id}`, 'aria-current': p.id === page ? 'page' : null }, p.name, p.id === 'asks' && s.requests.length ? el('b', { class: 'count', 'aria-label': `기다리는 신청 ${s.requests.length}건` }, String(s.requests.length)) : null)));
  box.replaceChildren(tabs, ...VIEWS[page](s, ctx).flat().filter(Boolean));
  const next = at < 0 ? null : box.querySelectorAll('button, a')[at];
  if (next?.textContent === label) next.focus({ preventScroll: true });
}
