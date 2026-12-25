// 질문 주제. 목사님이 고른 주제가 있으면 그것을, 없으면 낱말로 어림잡습니다. 질문 내용을 밖으로 보내지 않고 이 기기에서만 셉니다.
export const ASK_TOPICS = [
  { id: 'salvation', name: { ko: '구원과 믿음', en: 'Salvation and faith', es: 'Salvación y fe' }, words: /구원|거듭|중생|영접|믿음|확신|의롭|십자가|보혈|물과 성령|침례|세례/g },
  { id: 'prayer', name: { ko: '기도와 말씀 생활', en: 'Prayer and devotion', es: 'Oración y devoción' }, words: /기도|묵상|큐티|성경 읽|통독|암송|응답/g },
  { id: 'god', name: { ko: '하나님·예수님·성령', en: 'God, Jesus, the Spirit', es: 'Dios, Jesús, el Espíritu' }, words: /삼위|성령|하나님의 (?:뜻|사랑|성품|주권)|예수님(?:은|이|의)|방언|은사/g },
  { id: 'sin', name: { ko: '죄와 회개', en: 'Sin and repentance', es: 'Pecado y arrepentimiento' }, words: /죄(?!송)|회개|유혹|율법|자백|음란|(?<![가-힣])술|담배|중독/g },
  { id: 'suffering', name: { ko: '고난과 마음', en: 'Suffering and the heart', es: 'Sufrimiento y corazón' }, words: /고난|아픔|(?<![가-힣])병(?!행)|질병|우울|불안|두려|걱정|염려|외로|슬픔|위로|시험에 들/g },
  { id: 'family', name: { ko: '가정과 결혼', en: 'Family and marriage', es: 'Familia y matrimonio' }, words: /결혼|이혼|남편|아내|부부|부모|자녀|(?<![가-힣])아이(?!디)|가정|가족|연애|교제하/g },
  { id: 'relation', name: { ko: '관계와 용서', en: 'Relationships and forgiveness', es: 'Relaciones y perdón' }, words: /용서|미움|미워|원수|다툼|갈등|친구|이웃|관계|화해|판단|비판/g },
  { id: 'church', name: { ko: '예배와 교회', en: 'Worship and church', es: 'Adoración e iglesia' }, words: /예배|교회|주일|안식일|헌금|십일조|봉사|직분|찬송|찬양|성찬|만찬/g },
  { id: 'mission', name: { ko: '전도와 선교', en: 'Evangelism and mission', es: 'Evangelismo y misión' }, words: /전도|선교|복음을 전|다른 종교|이단|불신|안 믿는/g },
  { id: 'work', name: { ko: '일과 돈', en: 'Work and money', es: 'Trabajo y dinero' }, words: /직장|직업|사업|(?<![가-힣])돈|재물|빚|진로|공부|학교|투자/g },
  { id: 'end', name: { ko: '죽음과 천국·종말', en: 'Death, heaven, the end', es: 'Muerte, cielo, el fin' }, words: /죽음|죽으면|죽은|장례|천국|지옥|부활|재림|종말|휴거|심판|천년/g },
  { id: 'verse', name: { ko: '말씀의 뜻', en: 'Meaning of a passage', es: 'Significado de un pasaje' }, words: /무슨 뜻|무슨 의미|어떤 의미|어떻게 이해|해석|구절|말씀은/g },
  { id: 'etc', name: { ko: '그 밖의 질문', en: 'Other', es: 'Otras' }, words: null },
];
const byId = new Map(ASK_TOPICS.map(x => [x.id, x]));
export const topicName = (id, lang = 'ko') => { const n = (byId.get(id) || byId.get('etc')).name; return n[lang] || n.ko; };

/** 낱말로 어림잡은 주제. 「말씀의 뜻」은 다른 주제가 없을 때만 */
export function guessTopic(text) {
  let best = 'etc', most = 0;
  for (const x of ASK_TOPICS) {
    if (!x.words || x.id === 'verse') continue;
    const n = (String(text || '').match(x.words) || []).length;
    if (n > most) { best = x.id; most = n; }
  }
  return best === 'etc' && String(text || '').search(byId.get('verse').words) >= 0 ? 'verse' : best;
}
/** 목사님이 고른 주제가 먼저 */
export const topicOf = q => (byId.has(q.topic) ? q.topic : guessTopic(q.text));
