// [한국어, English, Español, 장 수, 한글 약자, 그 밖의 줄임말]
export const BOOKS = [
  ['창세기', 'Genesis', 'Génesis', 50, '창', 'gen gn ge'],
  ['출애굽기', 'Exodus', 'Éxodo', 40, '출', 'exod exo ex'],
  ['레위기', 'Leviticus', 'Levítico', 27, '레', 'lev lv'],
  ['민수기', 'Numbers', 'Números', 36, '민', 'num nm nu'],
  ['신명기', 'Deuteronomy', 'Deuteronomio', 34, '신', 'deut dt'],
  ['여호수아', 'Joshua', 'Josué', 24, '수', 'josh jos'],
  ['사사기', 'Judges', 'Jueces', 21, '삿', 'judg jdg jue'],
  ['룻기', 'Ruth', 'Rut', 4, '룻', 'ru rt'],
  ['사무엘상', '1 Samuel', '1 Samuel', 31, '삼상', '1sam 1sa 1s'],
  ['사무엘하', '2 Samuel', '2 Samuel', 24, '삼하', '2sam 2sa 2s'],
  ['열왕기상', '1 Kings', '1 Reyes', 22, '왕상', '1kgs 1ki 1re 1r'],
  ['열왕기하', '2 Kings', '2 Reyes', 25, '왕하', '2kgs 2ki 2re 2r'],
  ['역대상', '1 Chronicles', '1 Crónicas', 29, '대상', '1chr 1ch 1cr'],
  ['역대하', '2 Chronicles', '2 Crónicas', 36, '대하', '2chr 2ch 2cr'],
  ['에스라', 'Ezra', 'Esdras', 10, '스', 'ezr esd'],
  ['느헤미야', 'Nehemiah', 'Nehemías', 13, '느', 'neh ne'],
  ['에스더', 'Esther', 'Ester', 10, '에', 'esth est'],
  ['욥기', 'Job', 'Job', 42, '욥', 'jb'],
  ['시편', 'Psalms', 'Salmos', 150, '시', 'psalm ps psa sal slm'],
  ['잠언', 'Proverbs', 'Proverbios', 31, '잠', 'prov pr prv'],
  ['전도서', 'Ecclesiastes', 'Eclesiastés', 12, '전', 'eccl ecc ec'],
  ['아가', 'Song of Songs', 'Cantares', 8, '아', 'song songofsolomon sos sng cnt cant'],
  ['이사야', 'Isaiah', 'Isaías', 66, '사', 'isa is'],
  ['예레미야', 'Jeremiah', 'Jeremías', 52, '렘', 'jer jr'],
  ['예레미야애가', 'Lamentations', 'Lamentaciones', 5, '애', 'lam lm 애가'],
  ['에스겔', 'Ezekiel', 'Ezequiel', 48, '겔', 'ezek eze ez'],
  ['다니엘', 'Daniel', 'Daniel', 12, '단', 'dan dn'],
  ['호세아', 'Hosea', 'Oseas', 14, '호', 'hos os'],
  ['요엘', 'Joel', 'Joel', 3, '욜', 'jl'],
  ['아모스', 'Amos', 'Amós', 9, '암', 'am'],
  ['오바댜', 'Obadiah', 'Abdías', 1, '옵', 'obad ob abd'],
  ['요나', 'Jonah', 'Jonás', 4, '욘', 'jon jnh'],
  ['미가', 'Micah', 'Miqueas', 7, '미', 'mic miq mi'],
  ['나훔', 'Nahum', 'Nahúm', 3, '나', 'nah na'],
  ['하박국', 'Habakkuk', 'Habacuc', 3, '합', 'hab'],
  ['스바냐', 'Zephaniah', 'Sofonías', 3, '습', 'zeph zep sof'],
  ['학개', 'Haggai', 'Hageo', 2, '학', 'hag hg'],
  ['스가랴', 'Zechariah', 'Zacarías', 14, '슥', 'zech zec zac'],
  ['말라기', 'Malachi', 'Malaquías', 4, '말', 'mal ml'],
  ['마태복음', 'Matthew', 'Mateo', 28, '마', 'matt mat mt'],
  ['마가복음', 'Mark', 'Marcos', 16, '막', 'mk mrk mr mar mc'],
  ['누가복음', 'Luke', 'Lucas', 24, '눅', 'lk luk lc luc'],
  ['요한복음', 'John', 'Juan', 21, '요', 'jn jhn joh'],
  ['사도행전', 'Acts', 'Hechos', 28, '행', 'act ac hch hech'],
  ['로마서', 'Romans', 'Romanos', 16, '롬', 'rom ro rm'],
  ['고린도전서', '1 Corinthians', '1 Corintios', 16, '고전', '1cor 1co'],
  ['고린도후서', '2 Corinthians', '2 Corintios', 13, '고후', '2cor 2co'],
  ['갈라디아서', 'Galatians', 'Gálatas', 6, '갈', 'gal ga'],
  ['에베소서', 'Ephesians', 'Efesios', 6, '엡', 'eph ef efe'],
  ['빌립보서', 'Philippians', 'Filipenses', 4, '빌', 'phil php flp fil'],
  ['골로새서', 'Colossians', 'Colosenses', 4, '골', 'col'],
  ['데살로니가전서', '1 Thessalonians', '1 Tesalonicenses', 5, '살전', '1thess 1th 1ts 1tes'],
  ['데살로니가후서', '2 Thessalonians', '2 Tesalonicenses', 3, '살후', '2thess 2th 2ts 2tes'],
  ['디모데전서', '1 Timothy', '1 Timoteo', 6, '딤전', '1tim 1ti'],
  ['디모데후서', '2 Timothy', '2 Timoteo', 4, '딤후', '2tim 2ti'],
  ['디도서', 'Titus', 'Tito', 3, '딛', 'tit'],
  ['빌레몬서', 'Philemon', 'Filemón', 1, '몬', 'phlm phm flm'],
  ['히브리서', 'Hebrews', 'Hebreos', 13, '히', 'heb he'],
  ['야고보서', 'James', 'Santiago', 5, '약', 'jas jm stg sant'],
  ['베드로전서', '1 Peter', '1 Pedro', 5, '벧전', '1pet 1pe 1pt 1p'],
  ['베드로후서', '2 Peter', '2 Pedro', 3, '벧후', '2pet 2pe 2pt 2p'],
  ['요한일서', '1 John', '1 Juan', 5, '요일', '1jn 1jo 요1 요한1서'],
  ['요한이서', '2 John', '2 Juan', 1, '요이', '2jn 2jo 요2 요한2서'],
  ['요한삼서', '3 John', '3 Juan', 1, '요삼', '3jn 3jo 요3 요한3서'],
  ['유다서', 'Jude', 'Judas', 1, '유', 'jud jd'],
  ['요한계시록', 'Revelation', 'Apocalipsis', 22, '계', 'rev rv ap apoc 계시록'],
];

export const OT_COUNT = 39;
export const LANG_COL = { ko: 0, en: 1, es: 2 };

/** 책 갈래: law history poetry prophets gospel letters revelation */
export function genre(i) {
  if (i < 5) return 'law';
  if (i < 17) return 'history';
  if (i < 22) return 'poetry';
  if (i < 39) return 'prophets';
  if (i < 43) return 'gospel';
  if (i === 43) return 'history';
  if (i < 65) return 'letters';
  return 'revelation';
}
export const GENRES = ['law', 'history', 'poetry', 'prophets', 'gospel', 'letters', 'revelation'];
/** 중국어 본문을 볼 때 장 제목에 쓰는 책 이름 (간체) */
export const ZH_BOOKS = '创世记 出埃及记 利未记 民数记 申命记 约书亚记 士师记 路得记 撒母耳记上 撒母耳记下 列王纪上 列王纪下 历代志上 历代志下 以斯拉记 尼希米记 以斯帖记 约伯记 诗篇 箴言 传道书 雅歌 以赛亚书 耶利米书 耶利米哀歌 以西结书 但以理书 何西阿书 约珥书 阿摩司书 俄巴底亚书 约拿书 弥迦书 那鸿书 哈巴谷书 西番雅书 哈该书 撒迦利亚书 玛拉基书 马太福音 马可福音 路加福音 约翰福音 使徒行传 罗马书 哥林多前书 哥林多后书 加拉太书 以弗所书 腓立比书 歌罗西书 帖撒罗尼迦前书 帖撒罗尼迦后书 提摩太前书 提摩太后书 提多书 腓利门书 希伯来书 雅各书 彼得前书 彼得后书 约翰一书 约翰二书 约翰三书 犹大书 启示录'.split(' ');
