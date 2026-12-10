// 낱말 뜻 창과 단어장. 뜻은 앱에 든 '성경 낱말 풀이'(마이홈과 같음)에서 찾고, 없으면 국어사전·영어사전을 새 창으로 엽니다.
import { $, el } from './dom.js';
import { addWord, candidates, glossOf, hasWord, listWords } from './study.js';
import { refLabel, save, state, t } from './store.js';
import { findTovAll, importTov, requestTov, tovAccess } from './tov-local.js';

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
  return [['Merriam-Webster', `https://www.merriam-webster.com/dictionary/${q}`], ['네이버 영어사전', `https://en.dict.naver.com/#/search?query=${q}`]];
}

/** 고른 절: { book, chapter, verses: [{ n, text }], lang: 본문 언어 } */
export function openDict(p) {
  cur = { ...p, word: '', verse: null, rows: [] };
  $('dictText').replaceChildren(...p.verses.map(v => el('p', { class: 'dc-verse', lang: p.lang }, el('sup', {}, String(v.n)), ' ',
    v.text.split(/\s+/).filter(Boolean).flatMap((tok, i) => [i ? ' ' : null, el('button', { type: 'button', class: `dc-w${p.lang === 'ko' && glossOf(tok).length ? ' gl' : ''}`, onclick: () => look(tok, v) }, tok)]))));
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
      cur.rows.push(...rows.map(r => ({ w: r.word, m: r.description, s: '토브성경 사전' })));
      cur.tov = rows.length ? 'member' : await tovAccess();
      if (cur !== selected || cur.word !== word) return;
      paint();
    }).catch(() => {});
  }
}

function paint() {
  const base = { book: cur.book, chapter: cur.chapter, verse: cur.verse?.n };
  const row = r => {
    const entry = { ...r, ...base, x: cur.verse?.text || '' };
    const saved = hasWord(state.words, entry);
    return el('div', { class: 'dc-row' },
      el('div', {}, el('b', {}, r.w), el('div', { class: 'dc-meaning' }, r.m), el('div', { class: 'small' }, r.s)),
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
    cur.lang === 'ko' ? el('label', { class: 'small' }, '토브성경 사전 파일을 이 기기에 저장 (한 번만)',
      el('input', { type: 'file', accept: '.json,application/json', onchange: async e => {
        try { const count = await importTov(e.target.files[0]); alert(`${count}개 사전 항목을 이 기기에 저장했습니다.`); look(cur.word, cur.verse); }
        catch (error) { alert(error.message); }
      } })) : null,
    mine,
    cur.lang === 'ko' ? el('p', { class: 'small' }, t('dictCredit')) : null].flat().filter(Boolean));
}

// 교인 전용 토브 사전: 승인 전이면 신청서, 신청했으면 기다림 안내
function tovBox() {
  if (cur.tov === 'pending') return el('p', { class: 'small tov-box' }, '토브성경 사전(교인 전용) 신청을 받았습니다. 승인되면 낱말을 누를 때 토브 뜻이 함께 나옵니다.');
  if (cur.tov === 'login') return el('p', { class: 'small tov-box' }, '교인은 로그인 후 토브성경 사전(교인 전용)을 신청할 수 있습니다.');
  if (cur.tov !== 'none') return null;
  const box = el('details', { class: 'tov-box' }, el('summary', {}, '토브성경 사전 보기 신청 (교인 전용)'));
  const form = el('form', { class: 'tov-req', onsubmit: async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    try { await requestTov(d); cur.tov = 'pending'; paint(); }
    catch (err) { e.target.querySelector('.tov-msg').textContent = err.message; }
  } },
    el('p', { class: 'small' }, '관리자가 교인인지 확인한 뒤 승인합니다. 적어 주신 정보는 관리자만 봅니다.'),
    el('input', { name: 'name', placeholder: '이름 (필수)', maxlength: '50', required: true, autocomplete: 'name' }),
    el('input', { name: 'church', placeholder: '교회 (필수, 예: LA 중앙교회)', maxlength: '80', required: true }),
    el('input', { name: 'phone', placeholder: '연락처 (선택)', maxlength: '30', autocomplete: 'tel' }),
    el('input', { name: 'note', placeholder: '한마디 (선택, 예: 소속 부서)', maxlength: '300' }),
    el('button', { class: 'primary' }, '신청하기'),
    el('p', { class: 'small tov-msg', role: 'status' }));
  box.append(form);
  return box;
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
