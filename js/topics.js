import { VERSIONS, loadBook, verseVersion } from './data.js';
import { el } from './dom.js';
import { ownState, state, t } from './store.js';
import { rangeLabel } from './study-ui.js';

const labels = {
  ko: ['주제별 말씀', '주제 고르기', '이전 구절', '다음 구절', 'LA 중앙교회 성구암송', '생명의말씀선교회 주제연구'],
  en: ['Scripture by topic', 'Choose a topic', 'Previous passage', 'Next passage', 'LA Central Church Scripture Memory', 'Life Word Mission topical studies'],
  es: ['Escrituras por tema', 'Elige un tema', 'Pasaje anterior', 'Pasaje siguiente', 'Memorización bíblica de la Iglesia Central de LA', 'Estudios temáticos de Life Word Mission'],
};

const source = 'https://ilhwan-moon.github.io/jungang-bulletin/memory/';
const studies = 'https://www.jbch.org/ko/sermon/kind.php?cId=224';
const external = (href, label) => el('a', { href, target: '_blank', rel: 'noopener' }, label);
let catalog;

export function topicsCard(go) {
  const lang = state.lang;
  const [title, choose, previous, next, credit, study] = labels[lang] || labels.ko;
  const content = el('div', {});
  const panel = el('details', { class: 'card topics-card' },
    el('summary', {}, title), content, el('p', { class: 'small' }, external(studies, study)));
  let loading = false;
  panel.addEventListener('toggle', async () => {
    if (!panel.open || loading || content.firstChild?.tagName === 'SELECT') return;
    loading = true;
    content.replaceChildren(el('p', { role: 'status' }, t('loading')));
    try {
      catalog ||= fetch('data/church/lacc-topics.json').then(res => {
        if (!res.ok) throw new Error(res.status);
        return res.json();
      }).catch(error => { catalog = null; throw error; });
      const groups = await catalog;
      const column = ['ko', 'en', 'es'].indexOf(lang);
      const select = el('select', { 'aria-label': choose }, groups.map((group, i) =>
        el('option', { value: i }, group.title[column] || group.title[0])));
      const passage = el('div', { class: 'topic-passage' });
      content.replaceChildren(select, passage);
      let index = 0;
      const render = async () => {
        const refs = groups[Number(select.value)].refs;
        const ref = refs[index];
        const version = verseVersion(ownState().versions, lang);
        const text = el('p', { 'aria-live': 'polite', lang: VERSIONS[version].lang }, t('loading'));
        const nav = (label, offset) => el('button', {
          type: 'button', class: 'btn', disabled: !refs[index + offset],
          onclick: event => {
            const button = event.currentTarget;
            index += offset;
            render();
            (passage.querySelector(`button[data-step="${button.dataset.step}"]:enabled`) || passage.querySelector('button:enabled')).focus();
          },
          'data-step': offset,
        }, label);
        passage.replaceChildren(
          el('strong', {}, `${rangeLabel(ref)} · ${VERSIONS[version].short}`),
          text,
          el('small', {}, external(source, credit)),
          el('div', { class: 'topic-controls' },
            nav(previous, -1), el('span', {}, `${index + 1} / ${refs.length}`), nav(next, 1),
            el('button', { type: 'button', class: 'btn pri', onclick: () => go(ref) }, t('readChapter'))));
        try {
          const book = await loadBook(version, ref.book);
          text.textContent = book[ref.chapter - 1].slice(ref.verse - 1, ref.to || ref.verse).filter(Boolean).join(' ') || t('error');
        } catch { text.textContent = t('error'); }
      };
      select.onchange = () => { index = 0; render(); };
      render();
    } catch {
      content.replaceChildren(el('p', { role: 'status' }, t('error')));
    } finally {
      loading = false;
    }
  });
  return panel;
}
