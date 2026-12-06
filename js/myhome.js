// 마이홈(우리집 앱)의 성경 기록을 이 앱 모양으로 바꿉니다. 화면과 무관한 순수 함수만 둡니다.
// 마이홈 내보내기 파일: { app: 'myhome', highlights: [Highlights 행], notes: [BibleNotes 행], words: [BibleWords 행] }
//  Highlights: { book, chap, verse, color, text, date, start, end, icon }  (book 0 = 창세기, start/end 는 개역한글 글자 위치)
//  BibleNotes: { id, date, passage, title, body, notebook, series, status }
import { parseRef } from './ref.js';
import { HL_COLORS, cleanMarks, cleanNote, cleanRef, cleanWords, mergeMarks, vkey } from './study.js';

const NB = { '설교 노트': 'sermon', 'QT 묵상': 'qt', '기도제목': 'prayer', '가정예배': 'family', '성경공부': 'study' };
const VERSION = 'krv'; // 마이홈 본문 = 개역한글

/** '12/1/2026 9:00:00' · '2026-12-01' · 숫자 → ms */
export function toTime(d) {
  if (typeof d === 'number') return d;
  const s = String(d || '').trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return Date.UTC(+m[3], +m[1] - 1, +m[2], 12);
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : 0;
}

/** 칠한 글자가 이 앱 본문에서 어디인지: 같은 글자를 마이홈 위치에 가장 가까운 곳에서 찾습니다 */
export function locate(verseText, text, start) {
  if (!text || !verseText) return null;
  let best = -1;
  for (let i = verseText.indexOf(text); i >= 0; i = verseText.indexOf(text, i + 1)) if (best < 0 || Math.abs(i - start) < Math.abs(best - start)) best = i;
  if (best < 0) { // 띄어쓰기가 다른 본문: 공백을 빼고 맞춥니다
    const squeeze = text.replace(/\s+/g, '');
    const map = [];
    let flat = '';
    [...verseText].forEach((ch, i) => { if (!/\s/.test(ch)) { map.push(i); flat += ch; } });
    const j = flat.indexOf(squeeze);
    if (j < 0 || !squeeze) return null;
    return [map[j], map[j + squeeze.length - 1] + 1];
  }
  return [best, best + text.length];
}

/**
 * data: 마이홈 내보내기, verse(book, chapter, verse) → 개역한글 본문(없으면 '')
 * → { hl: state.hl 에 합칠 것, notes: [노트], counts }
 */
export function convertMyHome(data, verse) {
  const hl = {};
  let parts = 0, whole = 0, skipped = 0;
  for (const r of data.highlights || []) {
    const book = Number(r.book), chapter = Number(r.chap), v = Number(r.verse);
    const key = vkey(book, chapter, v), t = toTime(r.date);
    const color = HL_COLORS.includes(r.color) ? r.color : '';
    const text = verse(book, chapter, v);
    if (!text) { skipped++; continue; }
    const m = (hl[key] ||= { t: 0, x: text.slice(0, 120) });
    m.t = Math.max(m.t, t);
    if (r.icon) m.i = r.icon;
    if (!color) continue;
    const s = r.start === '' || r.start === undefined ? null : Number(r.start), e = r.end === '' || r.end === undefined ? null : Number(r.end);
    const isWhole = s === null || e === null || (s <= 0 && e >= text.length) || String(r.text || '').trim() === text.trim();
    if (isWhole) { m.c = color; whole++; continue; }
    const at = locate(text, String(r.text || ''), s);
    if (!at) { skipped++; continue; }
    const list = (m.p ||= []).filter(([a, b]) => b <= at[0] || a >= at[1]);
    list.push([at[0], at[1], color, VERSION, text.slice(at[0], at[1])]);
    m.p = list.sort((a, b) => a[0] - b[0]);
    parts++;
  }
  for (const m of Object.values(hl)) if (m.c) delete m.p; // 절 전체를 칠했으면 그것만
  const notes = [];
  for (const r of data.notes || []) {
    const id = String(r.id || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
    const nbName = String(r.notebook || '').trim() || '성경공부';
    const refs = String(r.passage || '').split(/[,;·]/).flatMap(p => parseRef(p.trim()).filter(x => x.chapter).slice(0, 1))
      .map(x => cleanRef({ book: x.book, chapter: x.chapter || 1, verse: x.verse || null })).filter(Boolean);
    const t = toTime(r.date);
    const n = cleanNote({ id: id.length >= 4 ? id : 'mh' + id.padEnd(4, '0'), nb: NB[nbName] || nbName, title: r.title, body: String(r.body || ''),
      refs, status: NB[nbName] === 'prayer' ? r.status || 'praying' : '', created: t, updated: t });
    if (n && (n.title || n.body)) notes.push(n);
  }
  const words = cleanWords((data.words || []).map(r => ({ w: r.word, m: r.meaning, s: r.source, book: Number(r.book), chapter: Number(r.chap), verse: Number(r.verse),
    x: r.verseText, memo: r.memo, t: toTime(r.createdAt) })));
  return { hl: cleanMarks(hl), notes, words, counts: { whole, parts, notes: notes.length, words: words.length, skipped } };
}

/** 이미 있는 표시와 합치기 (이 앱에서 칠한 것이 더 나중이면 그대로) */
export const mergeImported = (mine, imported) => mergeMarks(imported, mine);
