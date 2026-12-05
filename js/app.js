import { LANGS, T } from './i18n.js';
import { BOOKS } from './books.js';
import { CHURCHES } from './config.js';
import { authReady, initAuth } from './auth.js';

const $ = id => document.getElementById(id);
const KEY = 'dailybible.v1';

function load() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const nav = (navigator.language || 'ko').slice(0, 2);
  const st = { lang: LANGS[nav] ? nav : 'en', second: '', book: 42, chapter: 1, church: '', churchOther: '', font: 19, ...s };
  if (!LANGS[st.lang]) st.lang = 'ko';
  if (!BOOKS[st.book]) st.book = 42;
  if (!(st.chapter >= 1 && st.chapter <= BOOKS[st.book][3])) st.chapter = 1;
  if (!LANGS[st.second] || st.second === st.lang) st.second = '';
  return st;
}
const state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
const t = k => T[state.lang][k];
const col = () => Object.keys(LANGS).indexOf(state.lang);
let auth = null, user = null, installEvent = null, request = 0;

function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => new Option(label, v)));
  select.value = String(value);
}

function renderUI() {
  document.documentElement.lang = LANGS[state.lang].html;
  document.documentElement.style.setProperty('--size', state.font + 'px');
  document.title = t('app');
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  options($('book'), BOOKS.map((b, i) => [i, b[col()]]), state.book);
  options($('chapter'), Array.from({ length: BOOKS[state.book][3] }, (_, i) => [i + 1, i + 1]), state.chapter);
  options($('second'), [['', t('secondNone')], ...Object.entries(LANGS).filter(([k]) => k !== state.lang).map(([k, l]) => [k, l.label])], state.second);
  options($('lang'), Object.entries(LANGS).map(([k, l]) => [k, l.label]), state.lang);
  options($('church'), [['', t('churchNone')], ...CHURCHES.map(c => [c.id, c.name[state.lang] || c.name.ko]), ['other', t('churchOther')]], state.church);
  $('churchOtherRow').hidden = state.church !== 'other';
  $('churchOther').value = state.churchOther;
  $('font').value = state.font;
  $('prev').disabled = state.book === 0 && state.chapter === 1;
  $('next').disabled = state.book === BOOKS.length - 1 && state.chapter === BOOKS[state.book][3];
  renderAuth();
}

function renderAuth(failed) {
  $('login').textContent = !authReady ? t('loginPending') : user ? t('logout') : t('login');
  $('login').disabled = !auth;
  $('who').textContent = failed ? t('loginFail') : user ? (user.displayName || user.email) : t('guest');
}

async function chapter(lang) {
  const r = await fetch(`https://api.getbible.net/v2/${LANGS[lang].bible}/${state.book + 1}/${state.chapter}.json`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()).verses;
}

function line(text, lang, cls) {
  const p = document.createElement('p');
  p.textContent = String(text).trim();
  p.lang = LANGS[lang].html;
  if (cls) p.className = cls;
  return p;
}

async function renderText() {
  const mine = ++request;
  const { lang, second } = state;
  $('text').replaceChildren();
  $('status').textContent = t('loading');
  $('source').textContent = '';
  try {
    const [main, other] = await Promise.all([chapter(lang), second ? chapter(second) : []]);
    if (mine !== request) return; // 그 사이 다른 장을 골랐으면 버립니다
    const by = new Map(other.map(v => [Number(v.verse), v.text]));
    $('text').replaceChildren(...main.map(v => {
      const row = document.createElement('div');
      row.className = 'verse';
      const n = document.createElement('b');
      n.textContent = v.verse;
      row.append(n, line(v.text, lang));
      if (by.has(Number(v.verse))) row.append(line(by.get(Number(v.verse)), second, 'second'));
      return row;
    }));
    $('status').textContent = '';
    $('source').textContent = `${t('source')}: ${[lang, second].filter(Boolean).map(l => LANGS[l].bibleName).join(' · ')} (getBible)`;
  } catch {
    if (mine === request) $('status').textContent = t('error');
  }
}

function update(patch, reload = true) {
  Object.assign(state, patch);
  if (state.second === state.lang) state.second = '';
  save();
  renderUI();
  if (reload) { renderText(); scrollTo(0, 0); }
}

function step(d) {
  let { book, chapter: c } = state;
  c += d;
  if (c < 1) { if (!book) return; book--; c = BOOKS[book][3]; }
  if (c > BOOKS[book][3]) { if (book === BOOKS.length - 1) return; book++; c = 1; }
  update({ book, chapter: c });
}

$('book').onchange = e => update({ book: Number(e.target.value), chapter: 1 });
$('chapter').onchange = e => update({ chapter: Number(e.target.value) });
$('second').onchange = e => update({ second: e.target.value });
$('lang').onchange = e => update({ lang: e.target.value });
$('church').onchange = e => update({ church: e.target.value }, false);
$('churchOther').oninput = e => { state.churchOther = e.target.value; save(); };
$('font').oninput = e => { state.font = Number(e.target.value); save(); document.documentElement.style.setProperty('--size', state.font + 'px'); };
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('openSettings').onclick = () => $('settings').showModal();
$('login').onclick = () => (user ? auth.logout() : auth.login()).catch(() => renderAuth(true));

addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
$('install').onclick = async () => {
  if (installEvent) { installEvent.prompt(); installEvent = null; return; }
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $('installHelp').textContent = t(standalone ? 'installed' : ios ? 'installIos' : 'installOther');
  $('installHelp').hidden = false;
};

renderUI();
renderText();
initAuth(u => { user = u; renderAuth(); }).then(a => { auth = a; renderAuth(); }).catch(() => renderAuth(true));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
