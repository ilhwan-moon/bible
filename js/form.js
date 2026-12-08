// 양식 노트(설교·QT·가정예배·성경공부·회의): 제목 한 줄 + 본문 하나. 본문의 「■ 항목」이 양식입니다.
//  저장할 때 빈 항목은 지우고, 목록의 거르기·묶음·할 일에 쓰는 값은 본문에서 다시 읽어 냅니다.
//  예전에 칸마다 저장한 노트는 composeForm 으로 본문 하나에 합쳐 보여 줍니다 (저장하기 전에는 원래 자료 그대로).

const LANGS = ['ko', 'en', 'es'];
// 항목 제목 [한국어, English, Español]
const HEAD = {
  date: ['날짜', 'Date', 'Fecha'], datePlace: ['날짜·장소', 'Date · place', 'Fecha · lugar'], dateGroup: ['날짜·모임', 'Date · group', 'Fecha · grupo'],
  people: ['참석', 'Attendance', 'Asistencia'], agenda: ['말씀·안건', 'Word · agenda', 'Palabra · agenda'], discuss: ['논의', 'Discussion', 'Conversación'],
  decide: ['결정', 'Decisions', 'Acuerdos'], acts: ['할 일', 'To do', 'Tareas'],
  sermon: ['말씀 내용', 'Message', 'Mensaje'], apply: ['적용·결단', 'Application', 'Aplicación'], observe: ['말씀 관찰', 'Observation', 'Observación'],
  qt: ['묵상', 'Reflection', 'Meditación'], prayLine: ['기도', 'Prayer', 'Oración'], hymn: ['찬송', 'Hymn', 'Himno'], word: ['나눈 말씀', 'The word we shared', 'Palabra compartida'],
  share: ['나눔', 'Sharing', 'Compartir'], study: ['공부 내용', 'Study notes', 'Estudio'], questions: ['질문과 나눔', 'Questions & sharing', 'Preguntas'],
};
// 「라벨: 값」 줄
const META = {
  place: ['장소', 'Place', 'Lugar'], mtype: ['회의', 'Meeting', 'Reunión'], next: ['다음 회의', 'Next meeting', 'Próxima reunión'],
  leader: ['인도', 'Leader', 'Dirige'], chair: ['진행', 'Chair', 'Preside'], scribe: ['기록', 'Minutes', 'Acta'], absent: ['불참', 'Absent', 'Ausentes'],
  speaker: ['설교자', 'Preacher', 'Predicador'], series: ['시리즈', 'Series', 'Serie'], group: ['모임', 'Group', 'Grupo'], lesson: ['교재', 'Lesson', 'Lección'],
};
// 노트북마다의 항목: [제목, 담는 예전 칸('body' = 예전 본문), 라벨 줄, 새 노트에 미리 넣는 라벨]
const FORMS = {
  meeting: [['datePlace', 'date', ['mtype', 'place', 'next'], ['place']], ['people', 'people', ['chair:leader', 'scribe', 'absent']], ['agenda', 'agenda'], ['discuss', 'body'], ['decide', 'decide'], ['acts', 'acts']],
  sermon: [['datePlace', 'date', ['place', 'speaker', 'series'], ['place', 'speaker']], ['sermon', 'body'], ['apply', 'apply']],
  qt: [['date', 'date'], ['observe', 'observe'], ['qt', 'body'], ['apply', 'apply'], ['prayLine', 'prayLine']],
  family: [['date', 'date', ['leader'], ['leader']], ['people', 'people'], ['hymn', 'hymn'], ['word', 'body'], ['share', 'share']],
  study: [['dateGroup', 'date', ['group', 'leader', 'lesson'], ['group', 'lesson']], ['study', 'body'], ['questions', 'questions']],
};
export const isForm = nb => Object.hasOwn(FORMS, nb);
const li = lang => Math.max(0, LANGS.indexOf(lang));
const metaKey = m => { const [label, field = label] = m.split(':'); return [label, field]; };
const HEAD_KEY = new Map(Object.entries(HEAD).flatMap(([k, names]) => names.map(x => [x.toLowerCase(), k])));
const META_LABELS = new Set(Object.values(META).flat().map(x => x.toLowerCase()));

export const headName = (key, lang) => HEAD[key][li(lang)];
/** 「■ 결정」 → 'decide' (아는 항목이 아니면 '') */
export const headKey = line => { const m = /^\s*■\s*(.*?)\s*$/.exec(line); return m ? HEAD_KEY.get(m[1].toLowerCase()) || '' : ''; };
/** 적은 것이 없는 줄: 빈 줄, 「-」「☐」만, 값 없는 「장소:」 */
export function isBlankLine(line) {
  const s = line.replace(/ /g, ' ').trim();
  if (/^([-•·☐☑]|\[ ?\])?$/.test(s)) return true;
  const m = /^([^:：]+)[:：]$/.exec(s);
  return Boolean(m && META_LABELS.has(m[1].trim().toLowerCase()));
}
// 「■」 줄에서 나눔 → [{ head: 줄 또는 null, key, lines }]
function blocks(text) {
  const out = [{ head: null, key: '', lines: [] }];
  for (const l of String(text || '').split('\n')) {
    if (/^\s*■/.test(l)) out.push({ head: l, key: headKey(l), lines: [] });
    else out.at(-1).lines.push(l);
  }
  return out;
}
/** 항목 안의 글 */
export const sectionText = (text, key) => blocks(text).filter(b => b.key === key).flatMap(b => b.lines).filter(l => !isBlankLine(l)).join('\n').trim();

/** 저장할 때: 빈 항목과 빈 줄표·라벨을 지웁니다 (양식에 없는 「■」 제목과 그 아래는 그대로) */
export function pruneForm(text) {
  const bs = blocks(text);
  if (!bs.some(b => b.key)) return String(text || '').trim();
  return bs.map(b => {
    if (!b.key) return [b.head, ...b.lines].filter(l => l !== null).join('\n').trim();
    const body = b.lines.filter(l => !l.trim() || !isBlankLine(l)).join('\n').replace(/^\s*\n/, '').trimEnd();
    return body.trim() ? `${b.head.trim()}\n${body}` : '';
  }).filter(Boolean).join('\n\n');
}

const weekday = (day, lang) => new Date(day + 'T12:00:00').toLocaleDateString(lang, { weekday: 'short' });
const dayLine = (day, time, lang) => `${day} (${weekday(day, lang)})${time ? ' ' + time : ''}`;
export const actLine = a => `${a.done ? '☑' : '☐'} ${a.x}${a.who ? ' — ' + a.who : ''}${a.due ? ` (~${a.due})` : ''}`;

/** 새 노트의 본문: 오늘 날짜를 채운 양식. values 는 미리 넣을 라벨 값 */
export function formTemplate(nb, lang, today, values = {}) {
  const i = li(lang);
  return (FORMS[nb] || []).filter(([, from]) => from !== 'body' || nb !== 'meeting').map(([head, from, metas = [], preset = []]) => {
    const lines = ['■ ' + HEAD[head][i]];
    if (from === 'date') lines.push(dayLine(today, '', lang));
    for (const m of metas) {
      const [label, field] = metaKey(m);
      if (preset.includes(label) || values[field]) lines.push(`${META[label][i]}: ${values[field] || ''}`);
    }
    if (from === 'acts') lines.push('☐ ');
    else if (from !== 'date') lines.push('');
    return lines.join('\n');
  }).join('\n\n');
}

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toHtml = text => (text ? text.split('\n').map(l => `<div>${l ? esc(l) : '<br>'}</div>`).join('') : '');

/**
 * 칸마다 저장한 예전 노트 → 본문 하나 { body, html }. 이미 합친 노트나 칸을 쓰지 않은 노트는 그대로.
 * day 는 날짜 칸이 비었을 때 쓸 날짜.
 */
export function composeForm(n, lang, day) {
  const keep = { body: n.body || '', html: n.html || '' };
  const f = n.f || {}, acts = n.acts || [];
  if (!isForm(n.nb) || n.one || (!Object.keys(f).length && !acts.length)) return keep;
  const i = li(lang), before = [], after = [];
  let out = before, own = null;
  for (const [head, from, metas = []] of FORMS[n.nb]) {
    const lines = [];
    if (from === 'body') {
      const body = keep.body.trim();
      // 예전 양식처럼 「■」 제목으로 시작하면 그대로, 아니면 제목을 붙입니다
      if (body || keep.html) own = { head: /^■/.test(body) ? '' : '■ ' + HEAD[head][i], body };
      out = after;
      continue;
    }
    if (from === 'date') lines.push(dayLine(f.date || day, f.time, lang));
    else if (from === 'acts') lines.push(...(n.nb === 'meeting' ? acts.map(actLine) : []));
    else if (f[from]) lines.push(f[from].trim());
    for (const m of metas) { const [label, field] = metaKey(m); if (f[field]) lines.push(`${META[label][i]}: ${f[field]}`); }
    if (lines.length) out.push(`■ ${HEAD[head][i]}\n${lines.join('\n')}`);
  }
  const body = [...before, own && [own.head, own.body].filter(Boolean).join('\n'), ...after].filter(Boolean).join('\n\n');
  const gap = '<div><br></div>';
  const html = keep.html ? [toHtml(before.join('\n\n')), own && toHtml(own.head) + keep.html, toHtml(after.join('\n\n'))].filter(Boolean).join(gap) : '';
  return { body, html };
}

const findDay = s => { const m = /(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/.exec(s); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
// 할 일 한 줄 → { checked, x, who, due }
function readAct(line, year) {
  let s = line.trim().replace(/^[-•·]\s+/, '');
  const mark = /^(☐|☑|✅|\[[ xXvV]?\])\s*/.exec(s);
  const checked = Boolean(mark && !/^(☐|\[ ?\])/.test(mark[1]));
  if (mark) s = s.slice(mark[0].length);
  let due = '';
  const d = /\s*\(\s*~\s*([\d./-]+)\s*\)\s*$/.exec(s);
  if (d) {
    const short = /^(\d{1,2})[./-](\d{1,2})$/.exec(d[1]);
    due = short ? `${year}-${short[1].padStart(2, '0')}-${short[2].padStart(2, '0')}` : findDay(d[1]);
    if (due) s = s.slice(0, d.index);
  }
  const at = s.lastIndexOf(' — ');
  return { checked, x: (at > 0 ? s.slice(0, at) : s).trim(), who: at > 0 ? s.slice(at + 3).trim() : '', due };
}

/**
 * 본문에서 목록에 쓰는 값 읽기 → { f, acts }. 예전 칸 값 중 이 노트북 것은 본문이 기준이고,
 * 다른 노트북의 칸 값은 그대로 둡니다. prev = { f, acts }
 */
export function readForm(body, nb, prev = {}, today = '') {
  const f = { ...(prev.f || {}) };
  for (const [, from, metas = []] of FORMS[nb] || []) {
    if (from !== 'body' && from !== 'acts' && from !== 'date') delete f[from];
    for (const m of metas) delete f[metaKey(m)[1]];
  }
  delete f.time;
  const bs = blocks(body);
  const whenAt = bs.find(b => ['date', 'datePlace', 'dateGroup'].includes(b.key));
  const dayAt = whenAt?.lines.find(findDay);
  if (dayAt) {
    f.date = findDay(dayAt);
    const time = /(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(dayAt);
    if (time) f.time = `${time[1].padStart(2, '0')}:${time[2]}`;
  }
  for (const [head, , metas = []] of FORMS[nb] || []) {
    const same = head.startsWith('date') ? whenAt : bs.find(b => b.key === head);
    for (const m of metas) {
      const [label, field] = metaKey(m);
      for (const line of same?.lines || []) {
        const x = /^\s*([^:：]+)[:：]\s*(.+?)\s*$/.exec(line);
        if (x && META[label].some(name => name.toLowerCase() === x[1].trim().toLowerCase())) f[field] = field === 'next' ? findDay(x[2]) : x[2];
      }
    }
  }
  const acts = [];
  if (nb === 'meeting') {
    const left = [...(prev.acts || [])], year = (f.date || today).slice(0, 4);
    for (const line of bs.filter(b => b.key === 'acts').flatMap(b => b.lines).filter(l => !isBlankLine(l))) {
      const a = readAct(line, year);
      if (!a.x) continue;
      const k = left.findIndex(o => o.x === a.x);
      const old = k >= 0 ? left.splice(k, 1)[0] : {};
      acts.push({ ...(old.id ? { id: old.id } : {}), ...(old.from ? { from: old.from } : {}), x: a.x, who: a.who, due: a.due, done: a.checked ? old.done || today : '' });
    }
  }
  return { f, acts };
}

/** 목록에서 할 일을 마쳤을 때: 합친 노트는 본문의 그 줄도 ☑ 로 */
export function checkAct(n, id, day) {
  const a = n.acts?.find(x => x.id === id);
  if (!a) return n;
  a.done = day;
  if (!n.one) return n;
  let inActs = false, hit = null;
  n.body = (n.body || '').split('\n').map(line => {
    if (/^\s*■/.test(line)) inActs = headKey(line) === 'acts';
    else if (inActs && !hit) {
      const r = readAct(line, day.slice(0, 4));
      if (!r.checked && r.x === a.x) { hit = line; return '☑ ' + line.trim().replace(/^[-•·]\s+/, '').replace(/^(☐|\[ ?\])\s*/, ''); }
    }
    return line;
  }).join('\n');
  if (n.html && hit) {
    const old = esc(hit.trim()), next = '☑ ' + old.replace(/^[-•·]\s+/, '').replace(/^(☐|\[ ?\])\s*/, '');
    n.html = n.html.replace(old, () => next);
  }
  return n;
}

/** 제목 없는 노트의 이름·목록 미리 보기: 항목 제목·날짜를 건너뛴 첫 줄 */
export function summaryLine(body) {
  const bs = blocks(body);
  const lines = b => b.lines.map(l => l.trim()).filter(l => l && !isBlankLine(l));
  const main = bs.filter(b => !b.key.startsWith('date')).flatMap(lines)[0];
  return main || bs.flatMap(lines)[0] || '';
}
