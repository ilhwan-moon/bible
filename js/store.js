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

/** 처음 여는 사람의 언어: 주보·성구암송에서 고른 언어 → 브라우저 언어 목록 중 되는 것 → 카카오톡이면 한국어 → 한국어 */
function firstLang() {
  const ok = l => l && LANG_COL[l] !== undefined;
  let shared = null;
  try { shared = localStorage.getItem('bb_lang'); } catch {}
  if (!shared && typeof document !== 'undefined') shared = (document.cookie.match(/(?:^|; )bb_lang=([a-z]{2})/) || [])[1];
  if (ok(shared)) return shared;
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  for (const l of nav.languages?.length ? nav.languages : [nav.language]) { const c = (l || '').slice(0, 2).toLowerCase(); if (ok(c)) return c; }
  return 'ko';
}

/** 저장된 값이나 계정에서 받은 값을 안전한 상태로 바꿉니다. */
export function clean(s) {
  const st = { lang: firstLang(), versions: null, book: 42, chapter: 1, verse: 1, church: 'lacc', theme: 'paper', accent: 'blue',
    fontKo: FONTS.ko[0].id, fontLatin: FONTS.latin[0].id, size: 1, leading: 1, recent: [], marks: [], hl: {}, words: [], myVerses: [], inkBooks: [], inkPages: {}, updatedAt: 0, churchCount: true, churchEvents: true, pane: '', memorized: {}, notify: false, notifyTime: '07:00', ...s };
  if (!T[st.lang]) st.lang = 'ko';
  const valid = r => r && BOOKS[r.book] && r.chapter >= 1 && r.chapter <= BOOKS[r.book][3];
  if (!valid(st)) { st.book = 42; st.chapter = 1; st.verse = 1; }
  st.versions = [...new Set(Array.isArray(st.versions) ? st.versions.filter(v => VERSIONS[v]) : [])].slice(0, 3);
  if (!st.versions.length) st.versions = [DEFAULT_VERSION[st.lang]];
  if (!VERSIONS[st.pane] && st.pane !== 'notes') st.pane = '';
  if (!CHURCHES.some(c => c.id === st.church)) st.church = '';
  st.churchCount = st.churchCount !== false;
  st.churchEvents = st.churchEvents !== false;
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
  return old ? { lang: old.lang, book: old.book, chapter: old.chapter } : {};
}

export const state = clean(initial());
const listeners = [];
export const onSave = fn => listeners.push(fn);
export function save({ touch = true } = {}) {
  if (touch) state.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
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
