import { ACCENTS, FONTS, LEADINGS, SIZES, THEMES } from './brand.js';
import { BOOKS, LANG_COL } from './books.js';
import { CHURCHES } from './config.js';
import { DEFAULT_VERSION, VERSIONS } from './data.js';
import { T } from './i18n.js';
import { isDate, isPlanId } from './plans.js';
import { cleanProgress } from './progress.js';
import { cleanMarks, cleanMyVerses, cleanWords } from './study.js';
import { cleanInkBooks, cleanInkPages } from './ink-model.js';
import { cleanMemorized } from './memory.js';

const KEY = 'dailybible.v2';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

/** 주보·성구암송에서 고른 언어 (같은 주소를 씁니다) */
export function sharedLang() {
  let shared = null;
  try { shared = localStorage.getItem('bb_lang'); } catch {}
  if (!shared && typeof document !== 'undefined') shared = (document.cookie.match(/(?:^|; )bb_lang=([a-z]{2})/) || [])[1];
  return shared;
}

/** 주일 소식지에서 정한 「내 교회」 (같은 주소를 씁니다). 이 앱에 없는 교회면 '' */
export function sharedChurch() {
  try { const id = localStorage.getItem('bb_church'); return CHURCHES.some(c => c.id === id) ? id : ''; } catch { return ''; }
}

/** 처음 여는 사람의 언어: 주보·성구암송에서 고른 언어 → 브라우저 언어 목록 중 되는 것 → 중국어면 영어 화면 → 한국어 */
function firstLang() {
  const ok = l => l && LANG_COL[l] !== undefined;
  const shared = sharedLang();
  if (ok(shared)) return shared;
  if (shared === 'zh') return 'en'; // 화면 글은 아직 중국어가 없습니다
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  for (const l of nav.languages?.length ? nav.languages : [nav.language]) { const c = (l || '').slice(0, 2).toLowerCase(); if (ok(c)) return c; if (c === 'zh') return 'en'; }
  return 'ko';
}

/** 저장된 값이나 계정에서 받은 값을 안전한 상태로 바꿉니다. */
export function clean(s) {
  const st = { lang: firstLang(), versions: null, book: 42, chapter: 1, verse: 1, church: 'lacc', churchSet: false, theme: 'paper', accent: 'blue',
    fontKo: FONTS.ko[0].id, fontLatin: FONTS.latin[0].id, size: 1, leading: 1, recent: [], marks: [], hl: {}, words: [], myVerses: [], inkBooks: [], inkPages: {}, updatedAt: 0, churchCount: true, churchEvents: true, pane: '', memorized: {}, notify: false, notifyTime: '07:00', verseCount: null, verseCountAt: 0, ...s };
  if (!T[st.lang]) st.lang = 'ko';
  const valid = r => r && BOOKS[r.book] && r.chapter >= 1 && r.chapter <= BOOKS[r.book][3];
  if (!valid(st)) { st.book = 42; st.chapter = 1; st.verse = 1; }
  st.versions = [...new Set(Array.isArray(st.versions) ? st.versions.filter(v => VERSIONS[v]) : [])].slice(0, 3);
  if (!st.versions.length) st.versions = [sharedLang() === 'zh' ? 'cuv' : DEFAULT_VERSION[st.lang]]; // 주보를 중국어로 보던 사람이 처음 열면 중국어 본문
  if (!VERSIONS[st.pane] && st.pane !== 'notes') st.pane = '';
  if (!CHURCHES.some(c => c.id === st.church)) st.church = '';
  st.churchSet = st.churchSet === true; // 설정에서 교회를 직접 골랐는지
  st.churchCount = st.churchCount !== false;
  st.churchEvents = st.churchEvents !== false;
  if (typeof st.verseCount !== 'boolean') st.verseCount = null; // 구절마다 칠한 사람 수: null 이면 아직 안내 전
  if (!Number.isFinite(st.verseCountAt)) st.verseCountAt = 0;
  st.notify = st.notify === true;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(st.notifyTime)) st.notifyTime = '07:00';
  if (!THEMES.some(x => x.id === st.theme)) st.theme = 'paper';
  if (!ACCENTS.some(x => x.id === st.accent)) st.accent = 'blue';
  if (!FONTS.ko.some(x => x.id === st.fontKo)) st.fontKo = FONTS.ko[0].id;
  if (!FONTS.latin.some(x => x.id === st.fontLatin)) st.fontLatin = FONTS.latin[0].id;
  if (!SIZES[st.size]) st.size = 1;
  if (!LEADINGS[st.leading]) st.leading = 1;
  st.recent = (Array.isArray(st.recent) ? st.recent : []).filter(valid).slice(0, 12);
  st.marks = (Array.isArray(st.marks) ? st.marks : []).filter(valid).slice(0, 500);
  st.hl = cleanMarks(st.hl);
  st.words = cleanWords(st.words);
  st.myVerses = cleanMyVerses(st.myVerses);
  st.memorized = cleanMemorized(st.memorized);
  st.inkBooks = cleanInkBooks(st.inkBooks);
  st.inkPages = cleanInkPages(st.inkPages, st.inkBooks);
  Object.assign(st, cleanProgress(st, isPlanId, isDate));
  return st;
}

function initial() {
  const saved = read(KEY);
  if (saved) return saved;
  const old = read('dailybible.v1'); // 첫 버전에서 읽던 곳 이어받기
  if (old) return { lang: old.lang, book: old.book, chapter: old.chapter };
  return { church: sharedChurch() || 'lacc' }; // 처음 여는 사람은 소식지의 내 교회로. 쓰던 사람은 말없이 바꾸지 않고 교회 소식 카드에서 묻습니다
}

export const state = clean(initial());

// 링크가 고른 번역으로 잠깐 여는 동안: 화면에는 그 번역을, 기기와 계정에는 본인이 고른 번역을 남깁니다.
let lent = null; // { shown, own }
export const lending = () => Boolean(lent) && state.versions.join() === lent.shown.join();
const show = list => { lent.shown = list; state.versions = [...list]; };
export function lendVersion(v) {
  if (!VERSIONS[v]) return;
  const own = state.versions; // 이미 이 번역이 본문이어도: 로그인해 받은 설정이 화면을 바꾸지 않게
  lent = { shown: [], own };
  show(own[0] === v ? own : [v]);
}
/** 잠깐 연 번역 옆에 다른 번역을 나란히: 이 화면에서만. 잠깐 연 것이 아니면 false */
export function lendBeside(list) { if (!lending() || lent.own[0] === lent.shown[0]) return false; show(list); return true; }
/** 저장·동기화에 쓸 상태 */
export const ownState = () => (lending() ? { ...state, versions: lent.own } : state);
/** 계정에서 받은 상태를 넣습니다. 잠깐 연 번역은 화면에 그대로 둡니다. */
export function adopt(next) {
  const on = lending();
  Object.assign(state, next);
  if (on) { lent.own = state.versions; show(lent.shown); }
}
/** 본인이 번역을 고름. byLang: 화면 언어를 바꿔 따라 바뀐 것이면 잠깐 연 번역은 화면에 그대로 둡니다. */
export function setVersions(versions, byLang) {
  if (byLang && lending()) { lent.own = versions; return; }
  lent = null;
  state.versions = versions;
}
const listeners = [];
export const onSave = fn => listeners.push(fn);
export function save({ touch = true } = {}) {
  if (touch) state.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(ownState())); } catch {}
  if (touch) listeners.forEach(fn => fn(state));
}

export const t = k => T[state.lang][k];
export const bookName = (i, lang = state.lang) => BOOKS[i][LANG_COL[lang]];
/** 읽기표 한 곳: 「시편 119편 25–48절」「Psalms 119:25–48」 */
export function itemLabel(it, lang = state.lang) {
  if (!it.from && !it.to) return refLabel(it, lang);
  const base = refLabel({ book: it.book, chapter: it.chapter }, lang);
  if (!it.to) return base + (lang === 'ko' ? ` ${it.from}절부터` : `:${it.from}–`);
  return base + (lang === 'ko' ? ` ${it.from || 1}–${it.to}절` : `:${it.from || 1}–${it.to}`);
}

export function refLabel({ book, chapter, verse }, lang = state.lang) {
  let s = bookName(book, lang);
  if (chapter) {
    if (lang === 'ko') s += ` ${chapter}${book === 18 ? '편' : '장'}${verse ? ` ${verse}절` : ''}`;
    else s += ` ${chapter}${verse ? ':' + verse : ''}`;
  }
  return s;
}
