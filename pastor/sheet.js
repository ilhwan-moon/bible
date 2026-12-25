// 아래에서 올라오는 창(휴대폰) · 가운데 창(넓은 화면). prompt·confirm 대신 씁니다: 글씨가 크고, 여러 줄 글의 줄바꿈이 지워지지 않습니다.
import { el } from '../js/dom.js';

/** 창을 열고 닫힌 뒤 값을 돌려줍니다. build(close) 는 창에 넣을 요소 목록 */
export function sheet(title, build) {
  return new Promise(done => {
    let value = null;
    const dlg = el('dialog', { class: 'sheet', 'aria-label': title });
    const close = v => { value = v ?? null; dlg.close(); };
    dlg.append(el('h2', {}, title), ...build(close).flat().filter(Boolean));
    dlg.addEventListener('close', () => { dlg.remove(); done(value); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

const buttons = (close, okLabel, danger) => el('div', { class: 'pair' },
  el('button', { type: 'button', class: 'soft', onclick: () => close(null) }, '취소'),
  el('button', { type: 'submit', class: danger ? 'danger' : 'primary' }, okLabel));

/** 한 번 더 묻기 → true/false */
export const confirmSheet = (title, text, okLabel, danger = false) => sheet(title, close => {
  const form = el('form', { class: 'stack' }, ...[text].flat().map(t => el('p', {}, t)), buttons(close, okLabel, danger));
  form.onsubmit = e => { e.preventDefault(); close(true); };
  return [form];
}).then(Boolean);

/** 여러 줄 글 고치기 → 바뀐 글 또는 null */
export const editSheet = (title, text, max) => sheet(title, close => {
  const area = el('textarea', { rows: '8', maxlength: String(max), 'aria-label': title });
  area.value = text;
  const form = el('form', { class: 'stack' }, area, buttons(close, '저장'));
  form.onsubmit = e => { e.preventDefault(); close(area.value); };
  return [form];
});

/**
 * 칸이 여러 개인 창. fields: [{ name, label, value, type, options:[[값,글]], hint, readonly }]
 * submit(values) 가 글을 돌려주면 창을 닫지 않고 그 글을 보여 줍니다
 */
export const formSheet = (title, fields, okLabel, submit) => sheet(title, close => {
  const inputs = {};
  const rows = fields.map(x => {
    const node = x.options ? el('select', {}, ...x.options.map(([v, label]) => el('option', { value: v }, label)))
      : el('input', { type: x.type || 'text', maxlength: x.max, placeholder: x.placeholder, readonly: x.readonly, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    node.value = x.value ?? '';
    inputs[x.name] = node;
    return el('label', { class: 'labelled' }, el('span', {}, x.label), node, x.hint ? el('span', { class: 'small' }, x.hint) : null);
  });
  const error = el('p', { class: 'error', role: 'alert' });
  const form = el('form', { class: 'stack', novalidate: true }, ...rows, error, buttons(close, okLabel));
  form.onsubmit = async e => {
    e.preventDefault();
    const send = form.querySelector('[type=submit]');
    send.disabled = true; error.textContent = '';
    const problem = await submit(Object.fromEntries(Object.entries(inputs).map(([k, n]) => [k, n.value.trim()])));
    send.disabled = false;
    if (problem) error.textContent = problem; else close(true);
  };
  return [form];
}).then(Boolean);

/** 계정이 바뀌면 열려 있던 창을 모두 닫습니다 (이전 계정의 내용이 남지 않게) */
export const closeSheets = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
