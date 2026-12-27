// 말씀 이해 가이드 창: 고른 절 → 본문, 앞뒤 문맥, 책 갈래 읽기 안내, 주제 목록의 관련 구절, (검토된) 책 배경. 해석은 새로 만들지 않는다.
import { VERSIONS, loadBook, verseVersion } from './data.js';
import { $, el } from './dom.js';
import { ownState, refLabel, state } from './store.js';
import { backgroundFor, contextOf, genreTip, relatedFromTopics } from './understand.js';

const L = {
  ko: { sel: '고른 말씀', ctx: '앞뒤 문맥', before: '앞 내용', after: '뒤 내용', none: '같은 장에 앞뒤 절이 없습니다.', kind: '이 책을 읽는 방법', rel: '함께 볼 구절', relSrc: 'LA 중앙교회 성구암송 주제 목록에서 같은 주제로 묶인 구절입니다. 해석이 아니라 참고 목록입니다.', relNone: '이 구절과 같은 주제로 묶인 목록이 없습니다.', bg: '책 배경', bgHeld: '이 책의 시대·저자 배경 해설은 사람 검토가 끝난 뒤 공개합니다. (검토 전 내용은 보여 드리지 않습니다.)', limit: '이 화면은 성경 본문과 문맥을 중심으로 한 중립적 안내입니다. 특정 교단의 해석이 아니며 신학적 결론을 대신하지 않습니다. 해석이 갈리는 부분은 목회자와 상의하세요.', src: '출처', read: '이 장 읽기', err: '불러오지 못했어요.' },
  en: { sel: 'Selected passage', ctx: 'Surrounding context', before: 'Before', after: 'After', none: 'No neighboring verses in this chapter.', kind: 'How to read this book', rel: 'Verses to read alongside', relSrc: 'Verses grouped under the same topic in the LA Central Church memory-verse list. A reference list, not an interpretation.', relNone: 'No topic list includes this verse.', bg: 'Book background', bgHeld: 'Background on this book’s era and author will appear after human review. (Unreviewed text is not shown.)', limit: 'A neutral guide based on the Bible text and its context. It is not any denomination’s interpretation and does not replace theological conclusions. Ask a pastor about disputed points.', src: 'Source', read: 'Read chapter', err: 'Could not load.' },
  es: { sel: 'Pasaje elegido', ctx: 'Contexto', before: 'Antes', after: 'Después', none: 'No hay versículos vecinos en este capítulo.', kind: 'Cómo leer este libro', rel: 'Versículos para leer juntos', relSrc: 'Versículos agrupados bajo el mismo tema en la lista de memorización de la Iglesia Central de LA. Es una lista de referencia, no una interpretación.', relNone: 'Ninguna lista temática incluye este versículo.', bg: 'Trasfondo del libro', bgHeld: 'El trasfondo de la época y el autor se publicará tras revisión humana. (No se muestra texto sin revisar.)', limit: 'Guía neutral basada en el texto bíblico y su contexto. No es la interpretación de ninguna denominación ni sustituye conclusiones teológicas. Consulte a un pastor en los puntos discutidos.', src: 'Fuente', read: 'Leer capítulo', err: 'No se pudo cargar.' },
};

let go = () => {}, label = r => refLabel(r, state.lang), topics, background, req = 0;
export const initUnderstand = (goTo, rangeLabel) => { go = goTo; if (rangeLabel) label = rangeLabel; };
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const section = (title, ...kids) => el('section', { class: 'card' }, el('h3', {}, title), ...kids);

/** p: { book, chapter, verses: 전체 절 글 배열, selected: 고른 절 번호들, lang } */
export async function openUnderstand(p) {
  const my = ++req, lang = state.lang, s = L[lang] || L.ko, out = $('understandOut');
  const sel = [...p.selected].sort((a, b) => a - b);
  if (!sel.length) return;
  const first = sel[0];
  const groups = [];
  for (const n of sel) { const g = groups[groups.length - 1]; if (g && n === (g.to || g.verse) + 1) g.to = n; else groups.push({ book: p.book, chapter: p.chapter, verse: n }); }
  const tail = g => `${g.verse}${g.to ? '–' + g.to : ''}${lang === 'ko' ? '절' : ''}`;
  const title = [label(groups[0]), ...groups.slice(1).map(tail)].join(', ');
  const { before, after } = contextOf(p.verses, sel);
  const verseLine = v => el('p', { class: 'dc-verse', lang: p.lang }, el('sup', {}, String(v.n)), ' ', v.text);
  const ctx = [];
  if (before.length) ctx.push(el('strong', {}, s.before), ...before.map(verseLine));
  if (after.length) ctx.push(el('strong', {}, s.after), ...after.map(verseLine));
  const relBox = el('div', {}, el('p', { class: 'small', role: 'status' }, '…'));
  const bgBox = el('div', {});
  out.replaceChildren(
    el('h3', {}, title),
    section(s.sel, ...sel.map(n => verseLine({ n, text: p.verses[n - 1] || '' }))),
    section(s.ctx, ...(ctx.length ? ctx : [el('p', { class: 'small' }, s.none)]), el('button', { type: 'button', class: 'btn', onclick: () => { $('understandDlg').close(); go({ book: p.book, chapter: p.chapter, verse: first }); } }, s.read)),
    section(s.kind, el('p', {}, genreTip(p.book, lang))),
    section(s.rel, relBox, el('p', { class: 'small' }, s.relSrc)),
    section(s.bg, bgBox),
    el('p', { class: 'small' }, s.limit));
  $('understandDlg').showModal();
  try {
    background ||= json('data/guide/background.json').catch(e => { background = null; throw e; });
    const b = backgroundFor(await background, p.book);
    if (my !== req) return;
    bgBox.replaceChildren(b ? el('p', {}, b[lang] || b.ko || b.summary) : el('p', { class: 'small' }, s.bgHeld),
      ...(b && b.source ? [el('p', { class: 'small' }, `${s.src}: ${b.source}`)] : []));
  } catch { if (my === req) bgBox.replaceChildren(el('p', { class: 'small' }, s.bgHeld)); }
  try {
    topics ||= json('data/church/lacc-topics.json').catch(e => { topics = null; throw e; });
    const rel = relatedFromTopics(await topics, p.book, p.chapter, sel);
    if (my !== req) return;
    if (!rel.length) { relBox.replaceChildren(el('p', { class: 'small' }, s.relNone)); return; }
    const col = ['ko', 'en', 'es'].indexOf(lang), version = verseVersion(ownState().versions, lang);
    const rows = await Promise.all(rel.map(async ({ ref: r, topic }) => {
      let text = '';
      try { text = (await loadBook(version, r.book))[r.chapter - 1].slice(r.verse - 1, r.to || r.verse).filter(Boolean).join(' '); } catch {}
      return el('div', { class: 'topic-passage' }, el('strong', {}, `${label(r)} · ${VERSIONS[version].short}`), el('small', {}, ` · ${topic[col] || topic[0]}`),
        el('p', { lang: VERSIONS[version].lang }, text || s.err),
        el('button', { type: 'button', class: 'btn', onclick: () => { $('understandDlg').close(); go(r); } }, s.read));
    }));
    if (my === req) relBox.replaceChildren(...rows);
  } catch { if (my === req) relBox.replaceChildren(el('p', { class: 'small' }, s.err)); }
}
