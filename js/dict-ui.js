// 낱말 뜻 창과 단어장. 뜻은 앱에 든 '성경 낱말 풀이'(마이홈과 같음)에서 찾고, 없으면 국어사전·영어사전을 새 창으로 엽니다.
import { $, el } from './dom.js';
import { addWord, candidates, glossOf, hasWord, listWords } from './study.js';
import { refLabel, save, state, t } from './store.js';
import { findTovAll, tovAccess } from './tov-local.js';

let cur = null; // { ref, verses: [{ n, text }], lang, word, verse, rows }
let go = () => {};
const GLOSS_SOURCE = { ko: '성경 낱말 풀이', en: 'Bible glossary', es: 'Glosario bíblico' };
const TOV_DICTIONARY = 'https://bible.jbch.org/dic.php';

function links(word, lang) {
  const q = encodeURIComponent(word);
  if (lang === 'ko') return [
    ['우리말샘', `https://opendict.korean.go.kr/search/searchResult?query=${q}`],
    ['표준국어대사전', `https://stdict.korean.go.kr/search/searchResult.do?searchKeyword=${q}`],
    ['토브성경 사전 열기', TOV_DICTIONARY],
  ];
  if (lang === 'es') return [['RAE', `https://dle.rae.es/${q}`], ['WordReference', `https://www.wordreference.com/es/en/translation.asp?spen=${q}`]];
  if (lang === 'zh') return [['汉典', `https://www.zdic.net/hans/${q}`]];
  return [['Merriam-Webster', `https://www.merriam-webster.com/dictionary/${q}`], ['네이버 영어사전', `https://en.dict.naver.com/#/search?query=${q}`]];
}

// 중국어는 띄어쓰기가 없어 브라우저의 낱말 나누기를 씁니다 (없으면 글자마다)
function tokens(text, lang) {
  if (lang !== 'zh') return text.split(/\s+/).filter(Boolean);
  if (!Intl.Segmenter) return [...text];
  return [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)].map(s => s.segment);
}

/** 고른 절: { book, chapter, verses: [{ n, text }], lang: 본문 언어 } */
export function openDict(p) {
  cur = { ...p, word: '', verse: null, rows: [] };
  $('dictText').replaceChildren(...p.verses.map(v => el('p', { class: 'dc-verse', lang: p.lang }, el('sup', {}, String(v.n)), ' ',
    tokens(v.text, p.lang).flatMap((tok, i) => p.lang === 'zh' && /^[\p{P}\s]+$/u.test(tok) ? [tok] : [i && p.lang !== 'zh' ? ' ' : null, el('button', { type: 'button', class: `dc-w${p.lang === 'ko' && glossOf(tok).length ? ' gl' : ''}`, onclick: () => look(tok, v) }, tok)]))));
  $('dictOut').replaceChildren(el('p', { class: 'small' }, t('dictHelp')));
  $('dictDlg').showModal();
  if (p.word && p.verses[0]) look(p.word, p.verses[0]); // 본문의 어려운 낱말을 눌렀을 때 바로 그 뜻
}

function look(token, verse) {
  const words = candidates(token);
  cur.word = words[0] || token;
  cur.verse = verse;
  cur.rows = cur.lang === 'ko' ? glossOf(token).map(g => ({ w: g[1], m: g[2], s: GLOSS_SOURCE[state.lang] })) : [];
  paint();
  if (cur.lang === 'ko') {
    const selected = cur;
    const word = cur.word;
    findTovAll(words).then(async rows => {
      if (cur !== selected || cur.word !== word) return;
      cur.rows.push(...rows.map(r => ({ w: r.word, e: r.english, m: r.description, s: '토브성경 사전', tov: true })));
      cur.tov = rows.length ? 'member' : await tovAccess();
      if (cur !== selected || cur.word !== word) return;
      paint();
    }).catch(() => {});
  }
}

// 토브성경 사전 뜻: 제목(낱말·영문) + 문단 나누기, 성경 구절 표시는 굵게
const REF = /([가-힣]{1,3}\s?\d+:\d+(?:[-~,]\s?\d+)*(?::\d+)?)/g;
function rich(line) {
  const out = [];
  let at = 0, m;
  REF.lastIndex = 0;
  while ((m = REF.exec(line))) { if (m.index > at) out.push(line.slice(at, m.index)); out.push(el('b', { class: 'dc-ref' }, m[0])); at = REF.lastIndex; }
  if (at < line.length) out.push(line.slice(at));
  return out;
}
function tovEntry(r) {
  const paras = String(r.m || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  return el('div', { class: 'tov-entry' },
    el('div', { class: 'tov-head' }, el('b', { class: 'tov-word' }, r.w), r.e ? el('span', { class: 'tov-eng' }, r.e) : null, el('span', { class: 'tov-src' }, r.s)),
    ...paras.map((p, i) => {
      // '아론의 업적: …' 처럼 앞에 짧은 소제목이 있으면 따로 굵게
      const h = /^([^:：(“"]{2,20})[:：]\s*(.+)$/.exec(p);
      return el('p', { class: i ? 'tov-p' : 'tov-p tov-lead' }, h ? [el('strong', { class: 'tov-sub' }, h[1]), el('br'), rich(h[2])] : rich(p));
    }));
}

function paint() {
  const base = { book: cur.book, chapter: cur.chapter, verse: cur.verse?.n };
  const row = r => {
    const entry = { ...r, ...base, x: cur.verse?.text || '' };
    const saved = hasWord(state.words, entry);
    return el('div', { class: `dc-row${r.tov ? ' dc-tov' : ''}` },
      r.tov ? tovEntry(r) : el('div', {}, el('b', {}, r.w), el('div', { class: 'dc-meaning' }, r.m), el('div', { class: 'small' }, r.s)),
      el('button', { type: 'button', disabled: saved, onclick: () => { addWord(state.words, { ...entry, memo: '' }); save(); paint(); } }, saved ? '✓ ' + t('wordSaved') : '⭐ ' + t('wordSave')));
  };
  const form = el('form', { class: 'row', onsubmit: e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) look(q, cur.verse); } },
    el('input', { name: 'q', value: cur.word, enterkeyhint: 'search', 'aria-label': t('dictFind') }), el('button', { class: 'primary' }, t('dictFind')));
  const mine = el('form', { class: 'dc-own', onsubmit: e => { e.preventDefault(); const m = e.target.m.value.trim(); if (!m) return; addWord(state.words, { w: cur.word, m, s: t('wordMine'), ...base, x: cur.verse?.text || '', memo: '' }); save(); e.target.reset(); paint(); } },
    el('input', { name: 'm', placeholder: t('wordOwn'), autocomplete: 'off' }), el('button', {}, '⭐ ' + t('wordSave')));
  $('dictOut').replaceChildren(...[form,
    ...cur.rows.map(row),
    cur.rows.length ? null : el('p', { class: 'small' }, t(cur.lang === 'ko' ? 'dictNone' : 'dictLinks')),
    el('div', { class: 'chips' }, links(cur.word, cur.lang).map(([name, href]) => el('a', { class: 'chip', href, target: '_blank', rel: 'noopener' }, name + ' ↗'))),
    cur.lang === 'ko' ? tovBox() : null,
    mine,
    cur.lang === 'ko' ? el('p', { class: 'small' }, t('dictCredit')) : null].flat().filter(Boolean));
}

// 교인 전용 토브 사전: 신청은 로그인할 때 자동으로 들어갑니다. 여기서는 상태만 한 줄로
function tovBox() {
  if (cur.tov === 'pending' || cur.tov === 'none') return el('p', { class: 'small tov-box' }, '토브성경 사전(교인 전용)은 관리자 승인 후 낱말 뜻이 함께 나옵니다.');
  if (cur.tov === 'login') return el('p', { class: 'small tov-box' }, '로그인하면 토브성경 사전(교인 전용)도 신청되어, 승인 후 낱말 뜻이 함께 나옵니다.');
  return null;
}

/** 단어장 (노트 화면의 세 번째 칸) */
export function renderWords(box, find = {}) {
  const words = listWords(state.words, find, state.lang);
  box.replaceChildren(...(words.length ? words.map(w => el('article', { class: 'note-card word-card' },
    el('div', { class: 'note-top' }, el('h3', {}, w.w), el('button', { type: 'button', class: 'link', 'aria-label': t('noteDelete'), onclick: () => { if (!confirm(t('wordDeleteAsk'))) return; state.words.splice(state.words.indexOf(w), 1); save(); renderWords(box, find); box.dispatchEvent(new Event('words', { bubbles: true })); } }, '✕')),
    el('p', {}, w.m),
    w.book !== undefined ? el('button', { type: 'button', class: 'chip', onclick: () => { go({ book: w.book, chapter: w.chapter, verse: w.verse }); } }, refLabel(w)) : null,
    w.x ? el('p', { class: 'note-snippet' }, w.x) : null,
    el('p', { class: 'small' }, w.s))) : [el('p', { class: 'small' }, t(state.words.length ? 'nlNone' : 'wordsEmpty'))]));
  return words.length;
}

export function initDict(goTo) { go = goTo; }
