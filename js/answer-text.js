// 답변 글의 서식. 저장은 지금처럼 글자 그대로이고, 줄 첫머리와 글 사이의 짧은 표시만 약속합니다 (그래서 서식 없는 예전 답도 그대로 보입니다).
//   **굵게** · 「- 」목록 · 「> 」인용(말씀) · [이름](https://…) 링크. https 주소만 적어도 링크가 됩니다
// 화면에는 요소를 직접 만들어 넣습니다. HTML 로 해석하지 않으므로 글에 태그나 스크립트를 적어도 글자로만 보입니다.
import { el } from './dom.js';

const INLINE = /(?<!\*)\*\*(?=[^\s*])([^\n]+?)(?<=[^\s*])\*\*(?!\*)|\[([^\]\n]{1,200})\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>"')\]]+)/g;

/** https 주소만 받습니다. 아이디를 끼워 다른 곳으로 속이는 주소(https://a@b)도 거절. 아니면 '' */
export function safeUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
}
export const urlHost = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

/** 한 줄 → [{ text, bold?, url? }] */
export function inline(line, bold = false) {
  const out = [], push = (text, extra) => { if (text) out.push({ text, ...(bold ? { bold } : {}), ...extra }); };
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    push(line.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) { if (bold) push(m[1]); else out.push(...inline(m[1], true)); continue; }
    const tail = m[4] ? /(?:(?<=[\x21-\x2e\x30-\x7e])(?:에서[는도요]?|에[는도]?|으로|이나|까지|부터|입니다|이에요|예요|[을를은는이가로의와과도]))?[.,!?;:]*$/.exec(m[4])[0] : ''; // 붙여 쓴 조사와 문장 끝의 마침표는 주소에서 뺍니다
    const url = safeUrl(m[3] || m[4].slice(0, m[4].length - tail.length));
    if (!url) push(m[0]);
    else { push(m[2] || m[4].slice(0, m[4].length - tail.length), { url }); push(tail); }
  }
  push(line.slice(at));
  return out;
}

/** 글 → [{ type: 'p'|'ul'|'quote', lines: [글…] }]. 문단 안의 줄바꿈과 빈 줄은 그대로 둡니다 */
export function blocks(text) {
  const out = [];
  for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const [type, body] = /^\s*[-•]\s+\S/.test(line) ? ['ul', line.replace(/^\s*[-•]\s+/, '')] : /^\s*>\s?/.test(line) ? ['quote', line.replace(/^\s*>\s?/, '')] : ['p', line];
    const last = out.at(-1);
    if (last?.type === type) last.lines.push(body); else out.push({ type, lines: [body] });
  }
  for (const b of out) if (b.type === 'p') { while (b.lines.length && !b.lines[0].trim()) b.lines.shift(); while (b.lines.length && !b.lines.at(-1).trim()) b.lines.pop(); }
  return out.filter(b => b.lines.length);
}

const span = p => {
  const node = p.url ? el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer nofollow' }, p.text, p.text.includes(urlHost(p.url)) ? null : el('span', { class: 'host' }, ` (${urlHost(p.url)})`)) : p.text;
  return p.bold ? el('strong', {}, node) : node;
};
const spans = line => inline(line).map(span);
const joined = lines => lines.flatMap((line, i) => (i ? ['\n', ...spans(line)] : spans(line)));

/** 서식을 살린 요소. class 는 바깥 상자 */
export function answerView(text, cls = 'answer-text') {
  return el('div', { class: cls }, ...blocks(text).map(b => (b.type === 'ul' ? el('ul', {}, ...b.lines.map(x => el('li', {}, ...spans(x))))
    : el(b.type === 'quote' ? 'blockquote' : 'p', {}, ...joined(b.lines)))));
}

/** 표시를 뺀 글: 복사·공유·찾기에 씁니다. 링크는 「이름 (주소)」 */
export const plainText = text => blocks(text).map(b => b.lines.map(line => {
  const body = inline(line).map(p => (p.url && !p.url.startsWith(p.text) ? `${p.text} (${p.url})` : p.text)).join('');
  return b.type === 'ul' ? `• ${body}` : body;
}).join('\n')).join('\n\n');
