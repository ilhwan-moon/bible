// 교인 전용 토브 사전: Firestore 에 올릴 모양 만들기 (화면·SDK 없이 시험할 수 있게 따로 둡니다)

/** Firestore 문서 이름으로 쓸 수 있는 낱말인지 ('/' 와 '.', '..' 은 문서 이름이 될 수 없음) */
export const tovId = word => {
  const w = String(word || '').trim();
  return w && !w.includes('/') && w !== '.' && w !== '..' && w.length <= 100 ? w : null;
};

/** [{ word, english, description }] → Map(낱말 → [{ w, e, m }]). 같은 낱말은 한 문서에 모읍니다 */
export function groupTov(rows) {
  const out = new Map();
  for (const r of rows) {
    const id = tovId(r.word);
    if (!id || !r.description) continue;
    if (!out.has(id)) out.set(id, []);
    out.get(id).push({ w: id, e: r.english || '', m: String(r.description).slice(0, 20000) });
  }
  return out;
}

/** 승인 목록에 넣을 이메일 (소문자, 형식 확인). 틀리면 null */
export const memberEmail = text => {
  const e = String(text || '').trim().toLowerCase();
  return /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(e) ? e : null;
};

/** 교인 사전 신청서. 이름·교회가 없으면 null. 칸을 바꾸면 firestore.rules 도 함께 */
export function makeTovRequest({ uid, email, name, church, phone, note }, now = Date.now()) {
  const clip = (v, n) => String(v || '').trim().slice(0, n);
  const out = { uid, email: String(email || '').toLowerCase(), name: clip(name, 50), church: clip(church, 80), at: now };
  if (!uid || !out.email || !out.name || !out.church) return null;
  if (clip(phone, 30)) out.phone = clip(phone, 30);
  if (clip(note, 300)) out.note = clip(note, 300);
  return out;
}
