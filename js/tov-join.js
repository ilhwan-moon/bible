// 로그인 직후 한 번: 토브성경 사전(교인 전용) 신청 창. 실명·교회·소속·연락처를 받아 돌려줍니다
import { $ } from './dom.js';

/** base: { name, church } 미리 채울 값 → { name, church, note, phone } | null(나중에) */
export function askTovJoin(base) {
  const dlg = $('tovJoinDlg'), form = $('tovJoinForm'), f = form.elements; // form.name 은 폼 자체 이름이라 elements 로
  f.name.value = base.name || '';
  f.church.value = base.church || '';
  f.note.value = ''; f.phone.value = '';
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (done) return; done = true; if (dlg.open) dlg.close(); resolve(v); };
    form.onsubmit = e => { e.preventDefault(); finish(Object.fromEntries(new FormData(form))); };
    $('tovJoinSkip').onclick = () => finish(null);
    dlg.onclose = () => finish(null);
    dlg.showModal();
  });
}
