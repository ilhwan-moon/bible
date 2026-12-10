// 앱 주인 전용: 교인 전용 토브 사전 올리기와 승인할 교인 이메일 관리 (설정 → 「토브 사전 교인 관리」)
import { $, el } from './dom.js';
import { isAdmin } from './feedback.js';
import { readTovFile } from './tov-local.js';
import { groupTov, memberEmail } from './tov-share.js';

let session = () => ({});
const say = text => { $('tovStatus').textContent = text; };

async function paintMembers() {
  const api = session().auth?.tovApi;
  if (!api) return;
  try {
    const list = await api.members();
    $('tovMembers').replaceChildren(...(list.length ? list.map(email => el('li', {}, email, ' ',
      el('button', { type: 'button', class: 'link', onclick: async () => {
        if (!confirm(`${email} 의 토브 사전 보기를 끕니다.`)) return;
        await api.removeMember(email); paintMembers();
      } }, '빼기'))) : [el('li', { class: 'small' }, '아직 승인한 교인이 없습니다.')]));
  } catch (e) { say('목록을 읽지 못했습니다: ' + e.message); }
}

export function refreshTovAdmin() {
  $('openTovAdmin').hidden = !isAdmin(session().user);
}

export function initTovAdmin(getSession) {
  session = getSession;
  $('openTovAdmin').onclick = () => { say(''); $('tovDlg').showModal(); paintMembers(); };
  $('tovAddForm').onsubmit = async e => {
    e.preventDefault();
    const email = memberEmail($('tovEmail').value);
    if (!email) return say('이메일 형식을 확인해 주세요.');
    try { await session().auth.tovApi.addMember(email); $('tovEmail').value = ''; say(`${email} 을(를) 승인했습니다.`); paintMembers(); }
    catch (err) { say('승인하지 못했습니다: ' + err.message); }
  };
  $('tovFile').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const groups = groupTov(await readTovFile(file));
      say(`${groups.size}개 낱말을 올리는 중…`);
      await session().auth.tovApi.upload(groups, (done, all) => say(`${done} / ${all}개 낱말 올림`));
      say(`${groups.size}개 낱말을 올렸습니다. 승인한 교인은 이제 낱말을 누르면 토브 사전 뜻을 봅니다.`);
    } catch (err) { say('올리지 못했습니다: ' + err.message); }
    e.target.value = '';
  };
}
