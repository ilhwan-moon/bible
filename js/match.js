// 검색 규칙: 여러 낱말은 모두 포함(AND), "따옴표"는 정확히. 한국어·중국어는 띄어쓰기를 무시합니다.
const marks = /[̀-ͯ]/g;
const lower = s => s.normalize('NFD').replace(marks, '').normalize('NFC').toLowerCase();

const packs = lang => lang === 'ko' || lang === 'zh-Hans'; // 띄어쓰기를 무시하는 언어

export function parseQuery(query, lang) {
  const terms = [];
  String(query).normalize('NFC').replace(/["“”]([^"“”]*)["“”]|([^\s"“”]+)/g, (_, exact, word) => {
    const text = lower(exact ?? word).trim();
    if (text) terms.push({ text: exact === undefined && packs(lang) ? text.replace(/\s/g, '') : text, exact: exact !== undefined });
  });
  return terms;
}

export function makeEntry(text, lang) {
  const plain = lower(text);
  return { plain, packed: packs(lang) ? plain.replace(/\s/g, '') : plain };
}

export const matches = (entry, terms) => terms.every(q => (q.exact ? entry.plain : entry.packed).includes(q.text));

/** 원문에서 강조할 [시작, 끝) 목록 */
export function ranges(text, terms, lang) {
  const out = [];
  for (const q of terms) {
    let norm = '';
    const at = [];
    for (let i = 0; i < text.length; i++) {
      if (!q.exact && packs(lang) && /\s/.test(text[i])) continue;
      for (const c of lower(text[i])) { norm += c; at.push(i); }
    }
    for (let p = norm.indexOf(q.text); p >= 0; p = norm.indexOf(q.text, p + q.text.length)) out.push([at[p], at[p + q.text.length - 1] + 1]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((m, r) => {
    const last = m[m.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else m.push([...r]);
    return m;
  }, []);
}
