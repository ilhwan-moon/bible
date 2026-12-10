// 앱 주인 전용: 교인 전용 토브 사전 신청 확인·승인, 승인한 교인 관리, 사전 올리기 (설정 → 「토브 사전 교인 관리」)
import { $, el } from './dom.js';
import { isAdmin } from './feedback.js';
import { loadTovIndex, readTovFile } from './tov-local.js';
import { paintStudy } from './study-ui.js';
import { groupTov, memberEmail } from './tov-share.js';

let session = () => ({});
const say = text => { $('tovStatus').textContent = text; };
const api = () => session().auth?.tovApi;
const when = ms => new Date(ms).toLocaleDateString('ko-KR');

function badge(n) {
  $('openTovAdmin').textContent = n ? `토브 사전 교인 관리 (신청 ${n})` : '토브 사전 교인 관리';
}

async function paint() {
  const a = api();
  if (!a) return;
  try {
    const [reqs, members] = await Promise.all([a.requests(), a.members()]);
    badge(reqs.length);
    $('tovRequests').replaceChildren(...(reqs.length ? reqs.map(r => el('li', { class: 'tov-card' },
      el('b', {}, r.name), ` · ${r.church}`, el('div', { class: 'small' }, `${r.email}${r.phone ? ' · ' + r.phone : ''} · ${when(r.at)} 신청`),
      r.note ? el('div', { class: 'small' }, '소속: ' + r.note) : null,
      el('div', { class: 'row' },
        el('button', { type: 'button', class: 'primary', onclick: async () => { await a.approve(r); say(`${r.name}님을 승인했습니다.`); paint(); } }, '승인'),
        el('button', { type: 'button', onclick: async () => { if (!confirm(`${r.name}님의 신청을 거절(삭제)할까요?`)) return; await a.reject(r.uid); paint(); } }, '거절')))) :
      [el('li', { class: 'small' }, '새 신청이 없습니다.')]));
    $('tovMembers').replaceChildren(...(members.length ? members.map(m => el('li', {},
      m.name ? el('b', {}, m.name) : null, m.church ? ` · ${m.church}` : '', el('div', { class: 'small' }, m.email),
      el('button', { type: 'button', class: 'link', onclick: async () => {
        if (!confirm(`${m.name || m.email}님의 토브 사전 보기를 끕니다.`)) return;
        await a.removeMember(m.email); paint();
      } }, '빼기'))) : [el('li', { class: 'small' }, '아직 승인한 교인이 없습니다.')]));
  } catch (e) { say('목록을 읽지 못했습니다: ' + e.message); }
}

export async function refreshTovAdmin() {
  const admin = isAdmin(session().user);
  $('openTovAdmin').hidden = !admin;
  if (admin) badge((await api()?.requests().catch(() => []))?.length || 0);
}

export function initTovAdmin(getSession) {
  session = getSession;
  $('openTovAdmin').onclick = () => { say(''); $('tovDlg').showModal(); paint(); };
  $('openSettings').addEventListener('click', () => { if (isAdmin(session().user)) refreshTovAdmin(); });
  $('tovAddForm').onsubmit = async e => {
    e.preventDefault();
    const email = memberEmail($('tovEmail').value);
    if (!email) return say('이메일 형식을 확인해 주세요.');
    const name = $('tovName').value.trim().slice(0, 50);
    try { await api().addMember(email, name ? { name } : {}); e.target.reset(); say(`${name || email}님을 승인했습니다.`); paint(); }
    catch (err) { say('승인하지 못했습니다: ' + err.message); }
  };
  $('tovFile').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const groups = groupTov(await readTovFile(file));
      say(`${groups.size}개 낱말을 올리는 중…`);
      await api().upload(groups, (done, all) => say(`${done} / ${all}개 낱말 올림`));
      say(`${groups.size}개 낱말을 올렸습니다. 승인한 교인은 이제 낱말을 누르면 토브 사전 뜻을 봅니다.`);
      if (await loadTovIndex(true)) paintStudy(); // 내 화면 밑줄도 바로
    } catch (err) { say('올리지 못했습니다: ' + err.message); }
    e.target.value = '';
  };
}
