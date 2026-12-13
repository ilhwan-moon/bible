// 말씀 이해 가이드의 계산 부분. 앱 안의 본문·목록만 쓰고 새 해석을 만들어 내지 않는다.
import { genre } from './books.js';

/** 고른 절 앞뒤 문맥: 같은 장의 앞 n절과 뒤 n절 (고른 절 제외) */
export function contextOf(verses, selected, n = 2) {
  const sel = [...new Set(selected)].filter(v => v >= 1 && v <= verses.length).sort((a, b) => a - b);
  if (!sel.length) return { before: [], after: [] };
  const lo = sel[0], hi = sel[sel.length - 1];
  const pick = (from, to) => { const out = []; for (let v = from; v <= to; v++) if (!sel.includes(v) && verses[v - 1]) out.push({ n: v, text: verses[v - 1] }); return out; };
  return { before: pick(Math.max(1, lo - n), lo - 1), after: pick(hi + 1, Math.min(verses.length, hi + n)) };
}

/** 주제 목록(lacc-topics)에서 고른 절이 들어 있는 주제와 같은 주제의 다른 구절. 해석이 아니라 교회가 묶은 참고 목록이다. */
export function relatedFromTopics(catalog, book, chapter, selected, limit = 6) {
  const sel = new Set(selected), out = [], seen = new Set();
  for (const g of Array.isArray(catalog) ? catalog : []) {
    const hit = (g.refs || []).some(r => r.book === book && r.chapter === chapter && sel.size && [...sel].some(v => v >= r.verse && v <= (r.to || r.verse)));
    if (!hit) continue;
    for (const r of g.refs) {
      if (r.book === book && r.chapter === chapter && [...sel].some(v => v >= r.verse && v <= (r.to || r.verse))) continue;
      const k = `${r.book}.${r.chapter}.${r.verse}.${r.to || ''}`;
      if (seen.has(k)) continue;
      seen.add(k); out.push({ ref: r, topic: g.title });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/** 책 배경: 사람 검토를 마친(reviewed === true) 항목만 돌려준다. 없으면 null */
export function backgroundFor(data, book) {
  const b = data?.books?.[String(book)];
  return b && b.reviewed === true && b.summary ? b : null;
}

const TIPS = {
  law: { ko: '율법서: 이스라엘 백성과 맺은 언약의 이야기와 규례가 함께 나옵니다. 규례는 당시 이스라엘의 상황에서 주어졌음을 먼저 살핍니다.', en: 'Law: narrative and instructions within Israel’s covenant story. Read each instruction first in its original setting.', es: 'Ley: relato e instrucciones dentro del pacto con Israel. Lea cada instrucción primero en su contexto original.' },
  history: { ko: '역사서: 일어난 일을 이야기로 전합니다. 인물의 행동이 모두 본받을 모범이라는 뜻은 아니므로 글쓴이가 어떻게 평가하는지 살핍니다.', en: 'History: events told as narrative. A character’s action is not automatically a model; notice how the narrator evaluates it.', es: 'Historia: hechos narrados. La acción de un personaje no es siempre un modelo; observe cómo la evalúa el narrador.' },
  poetry: { ko: '시가·지혜서: 비유와 평행 표현이 많습니다. 낱말 그대로보다 노래·잠언의 표현 방식으로 읽습니다.', en: 'Poetry and wisdom: rich in imagery and parallelism. Read as song or proverb, not as flat statements.', es: 'Poesía y sabiduría: imágenes y paralelismos. Léase como canto o proverbio, no como afirmaciones planas.' },
  prophets: { ko: '예언서: 당시 백성에게 주어진 말씀이 중심입니다. 누구에게, 어떤 상황에서 한 말인지 먼저 확인합니다.', en: 'Prophets: messages first addressed to people of that time. Ask who was addressed and in what situation.', es: 'Profetas: mensajes dirigidos primero a la gente de entonces. Pregunte a quién y en qué situación.' },
  gospel: { ko: '복음서: 예수님의 말씀과 행적을 전합니다. 앞뒤 이야기와 듣는 사람이 누구인지 함께 봅니다.', en: 'Gospels: the words and deeds of Jesus. Read with the surrounding scenes and the listeners in view.', es: 'Evangelios: palabras y obras de Jesús. Léalos con las escenas cercanas y los oyentes en mente.' },
  letters: { ko: '서신서: 특정 교회나 사람에게 보낸 편지입니다. 편지를 쓴 상황과 앞뒤 논리의 흐름을 따라 읽습니다.', en: 'Letters: written to particular churches or people. Follow the situation and the flow of the argument.', es: 'Cartas: escritas a iglesias o personas concretas. Siga la situación y el hilo del argumento.' },
  revelation: { ko: '요한계시록: 환상과 상징이 많은 글입니다. 상징은 문맥과 성경 전체의 쓰임을 살피며, 해석이 나뉘는 부분이 있습니다.', en: 'Revelation: visions and symbols. Weigh symbols by context and wider biblical use; interpretations differ in places.', es: 'Apocalipsis: visiones y símbolos. Pese los símbolos por el contexto; hay interpretaciones diversas.' },
};
export const genreTip = (book, lang) => TIPS[genre(book)]?.[lang] || TIPS[genre(book)]?.ko || '';
