import { ACCENTS, BRAND, FONTS, LEADINGS, SIZES, THEMES } from './brand.js';
import { hasChurchFeed } from './church.js';
import { CHURCHES } from './config.js';
import { VERSIONS, loadAll, loadBook, switchVersions } from './data.js';
import { $, el, options } from './dom.js';
import { LANGS } from './i18n.js';
import { refLabel, state, t } from './store.js';

const dark = matchMedia('(prefers-color-scheme: dark)');
const font = (list, id) => list.find(f => f.id === id);

function loadFont(f) {
  if ($('font-' + f.id)) return;
  document.head.append(el('link', { id: 'font-' + f.id, rel: 'stylesheet', crossorigin: 'anonymous', href: `https://fonts.googleapis.com/css2?family=${f.family.replaceAll(' ', '+')}:wght@400;700&display=swap` }));
}

/** 테마·색·글꼴·크기를 화면에 적용 */
export function applyLook() {
  const root = document.documentElement;
  const theme = state.theme === 'system' ? (dark.matches ? 'dark' : 'light') : state.theme;
  root.dataset.theme = theme;
  const accent = ACCENTS.find(a => a.id === state.accent);
  root.style.setProperty('--accent', theme === 'dark' ? accent.dark : accent.color);
  const ko = font(FONTS.ko, state.fontKo), latin = font(FONTS.latin, state.fontLatin);
  loadFont(ko); loadFont(latin);
  root.style.setProperty('--font-ko', `"${ko.family}", ${ko.generic}`);
  root.style.setProperty('--font-latin', `"${latin.family}", ${latin.generic}`);
  root.style.setProperty('--size', SIZES[state.size] + 'px');
  root.style.setProperty('--leading', LEADINGS[state.leading]);
  document.querySelector('meta[name="theme-color"]').content = accent.color;
}
dark.addEventListener('change', applyLook);

let previewRequest = 0;
async function preview() {
  const mine = ++previewRequest;
  const list = await Promise.all(state.versions.map(async v => {
    try { return el('p', { lang: VERSIONS[v].lang }, (await loadBook(v, 42))[2][15]); } catch { return null; }
  }));
  if (mine === previewRequest) $('preview').replaceChildren(el('span', { class: 'small' }, `${t('preview')} · ${refLabel({ book: 42, chapter: 3, verse: 16 })}`), ...list.filter(Boolean));
}

export function renderSettings() {
  const names = list => list.map(x => [x.id, x.name[state.lang]]);
  options($('lang'), Object.entries(LANGS), state.lang);
  options($('church'), [['', t('churchNone')], ...CHURCHES.map(c => [c.id, c.name[state.lang]])], state.church);
  $('churchCount').checked = state.churchCount;
  $('churchCount').disabled = !state.church;
  $('churchEventsBox').hidden = !hasChurchFeed(state.church);
  $('churchEvents').checked = state.churchEvents;
  const versions = Object.entries(VERSIONS).map(([k, v]) => [k, v.short]);
  ['v1', 'v2', 'v3'].forEach((id, i) => options($(id), i ? [['', t('none')], ...versions] : versions, state.versions[i] || ''));
  options($('pane'), [['', t('none')], ['notes', t('notes')], ...versions], state.pane);
  options($('theme'), names(THEMES), state.theme);
  options($('accent'), names(ACCENTS), state.accent);
  options($('fontKo'), FONTS.ko.map(f => [f.id, f.name]), state.fontKo);
  options($('fontLatin'), FONTS.latin.map(f => [f.id, f.name]), state.fontLatin);
  options($('size'), t('sizes').split('|').map((s, i) => [i, s]), state.size);
  options($('leading'), t('leadings').split('|').map((s, i) => [i, s]), state.leading);
  if ($('settings').open) preview();
}

export function openSettings() {
  $('settings').showModal();
  $('offlineStatus').textContent = '';
  renderSettings();
}

export function initSettings(update) {
  const on = (id, fn) => { $(id).onchange = e => update(fn(e.target.value), false); };
  $('lang').onchange = e => {
    const lang = e.target.value;
    update({ lang, versions: switchVersions(state.versions, state.lang, lang) }, true);
  };
  on('church', church => ({ church }));
  $('churchCount').onchange = e => update({ churchCount: e.target.checked }, false);
  $('churchEvents').onchange = e => update({ churchEvents: e.target.checked }, false);
  for (const id of ['v1', 'v2', 'v3']) $(id).onchange = () => update({ versions: [...new Set(['v1', 'v2', 'v3'].map(x => $(x).value).filter(Boolean))] }, true);
  $('pane').onchange = e => update({ pane: e.target.value }, true);
  for (const id of ['theme', 'accent', 'fontKo', 'fontLatin']) on(id, v => ({ [id]: v }));
  for (const id of ['size', 'leading']) on(id, v => ({ [id]: Number(v) }));

  $('offline').onclick = async () => {
    $('offline').disabled = true;
    try {
      if (!('caches' in self)) throw new Error('no cache');
      for (const v of state.versions) await loadAll(v, (n, all) => { $('offlineStatus').textContent = `${t('saving')} ${VERSIONS[v].short} ${n}/${all}`; });
      navigator.storage?.persist?.();
      for (const v of state.versions) localStorage.setItem('dailybible.saved.' + v, '1');
      $('offlineStatus').textContent = t('saved');
    } catch { $('offlineStatus').textContent = t('error'); }
    $('offline').disabled = false;
  };

  let installEvent = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
  $('install').onclick = () => {
    if (installEvent) { installEvent.prompt(); installEvent = null; return; }
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    $('installHelp').textContent = t(standalone ? 'installed' : ios ? 'installIos' : 'installOther');
    $('installHelp').hidden = false;
  };
}

export function applyBrand() {
  const name = BRAND.name[state.lang];
  document.title = (document.documentElement.classList.contains('is-demo') ? '[DEMO] ' : '') + name;
  const manifest = state.lang === BRAND.defaultLang ? 'manifest.webmanifest' : `manifest.${state.lang}.webmanifest`;
  const link = document.querySelector('link[rel="manifest"]');
  if (link.getAttribute('href') !== manifest) link.setAttribute('href', manifest);
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = BRAND.shortName[state.lang];
  $('appName').textContent = name;
}
