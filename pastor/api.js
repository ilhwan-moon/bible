// 목사님 답변 사이트의 Firestore 읽기·쓰기. 접근 통제는 firestore.rules 가 합니다. (이 파일은 규칙이 이미 허용한 일만 합니다)
import { memberEmail } from '../js/tov-share.js';
import { tidyShare } from '../js/shared.js';
import { AUDIT, editFields } from './core.js';

const AUDIT_SHOWN = 100;

/** f: firebase-firestore 모듈, isAdmin: 지금 화면이 최상위 관리자인지 */
export function createApi(f, db, auth, isAdmin) {
  const col = name => f.collection(db, name);
  const pastors = col('pastors'), questions = col('pastorQuestions'), trash = col('pastorTrash'), shares = col('pastorShared');
  const doc = id => f.doc(questions, id);
  const stars = () => f.collection(pastors, memberEmail(auth.currentUser.email), 'stars');
  const rows = q => q.docs.map(d => ({ ...d.data(), id: d.id }));
  const list = (source, next, fail) => f.onSnapshot(source, q => next(rows(q)), fail);
  // 관리자가 한 일은 platformAudit 에 남깁니다 (무엇을·어디에·언제만. 질문·답변 내용은 적지 않음)
  // actor·summary 는 교회 통합 관리자(church-admin)의 「작업 기록」 화면이 읽는 칸입니다. 이메일·질문 내용은 summary 에 넣지 않습니다
  const audit = (batch, action, target, church) => {
    const ref = f.doc(col('platformAudit'));
    batch.set(ref, {
      at: Date.now(), by: 'owner', action, target, church: church || '',
      actor: '최상위 관리자', targetType: action.split('-')[0], targetId: church || '', summary: `목사님 답변 사이트: ${AUDIT[action] || action}`,
    });
    return ref.id;
  };
  // 질문에 한 일: 규칙이 기록을 확인할 수 있게 방금 만든 기록의 id 를 pastorAuditLast/{질문 id} 에도 적습니다. 빠지면 규칙이 거절합니다
  const record = (batch, action, item) => batch.set(f.doc(col('pastorAuditLast'), item.id), { log: audit(batch, action, item.id, item.church) });
  const batch = fill => { const b = f.writeBatch(db); fill(b); return b.commit(); };

  return {
    // 서버에서 확인한 값만 믿습니다
    watchPastor: (email, next, fail) => f.onSnapshot(f.doc(pastors, email), { includeMetadataChanges: true }, d => next(d.metadata.fromCache ? null : d.data() || false), fail),
    // 우리 교회 질문 전부. 다른 교회 공개 글은 규칙이 막습니다 (승인 교인·그 교회 목사만)
    watchQuestions: (church, next, fail) => list(f.query(questions, f.where('church', '==', church)), next, fail),
    watchStars: (email, next, fail) => f.onSnapshot(f.collection(pastors, email, 'stars'), q => next(q.docs.map(d => d.id)), fail),
    // 나눈 문답: 우리 교회 것 · 모든 성도 것 · 목사님끼리 것을 따로 구독해 하나로 합칩니다 (규칙이 범위를 정한 조회만 허용)
    watchShares: (church, next, fail) => {
      const parts = [], put = i => rowsNow => { parts[i] = rowsNow; if (parts.filter(Boolean).length === 3) next(parts.flat().map(tidyShare)); };
      const stops = [[f.where('scope', '==', 'church'), f.where('church', '==', church)], [f.where('scope', '==', 'all')], [f.where('scope', '==', 'pastors')]]
        .map((w, i) => list(f.query(shares, ...w), put(i), fail));
      return () => stops.forEach(stop => stop());
    },
    // 최상위 관리자만
    watchAllShares: (next, fail) => list(shares, x => next(x.map(tidyShare)), fail),
    watchPastors: (next, fail) => list(pastors, x => next(x.map(({ id, ...p }) => ({ ...p, email: id })).sort((a, b) => a.email.localeCompare(b.email))), fail),
    watchAllQuestions: (next, fail) => list(questions, next, fail),
    watchTrash: (next, fail) => list(trash, next, fail),
    watchChurches: (next, fail) => list(col('platformChurches'), next, fail),
    watchRequests: (next, fail) => list(col('askRequests'), next, fail),
    watchMembers: (next, fail) => list(col('askMembers'), next, fail),
    watchAudit: (next, fail) => list(f.query(col('platformAudit'), f.orderBy('at', 'desc'), f.limit(AUDIT_SHOWN)), next, fail),

    /** churchName: 앱 설정에 없는 교회는 목사님 화면이 이름을 알 수 없어 함께 적어 둡니다 */
    savePastor: (email, { name, church, churchName, at }) => batch(b => {
      b.set(f.doc(pastors, email), { name, church, at: at || Date.now(), ...(churchName ? { churchName } : {}) });
      audit(b, at ? 'pastor-edit' : 'pastor-add', email, church);
    }),
    removePastor: (email, church) => batch(b => { b.delete(f.doc(pastors, email)); audit(b, 'pastor-remove', email, church); }),

    // 교회 목록은 교회 통합 관리자(church-admin)와 같은 문서·같은 모양을 씁니다
    // 이미 있는 교회를 새 문서로 덮어쓰지 않게 서버의 최신 문서를 먼저 확인합니다
    addChurch: ({ id, name, region, status = 'draft' }) => f.runTransaction(db, async tx => {
      const ref = f.doc(col('platformChurches'), id);
      if ((await tx.get(ref)).exists()) throw new Error('exists');
      tx.set(ref, { name, region, status, apps: {}, createdAt: Date.now() });
      audit(tx, 'church-add', id, id);
    }),
    /** renamed: 이름을 함께 고쳐야 하는 목사님 이메일 목록 */
    updateChurch: (id, patch, renamed = []) => batch(b => {
      b.update(f.doc(col('platformChurches'), id), patch);
      for (const email of renamed) b.update(f.doc(pastors, email), { churchName: patch.name });
      audit(b, 'church-edit', id, id);
    }),

    // 승인하면 소개 글이 든 신청서는 지웁니다 (매일 성경 앱의 승인과 같은 동작)
    approveAsk: r => batch(b => { b.set(f.doc(col('askMembers'), r.id), { church: r.church, at: Date.now() }); b.delete(f.doc(col('askRequests'), r.id)); audit(b, 'ask-approve', '', r.church); }),
    rejectAsk: r => batch(b => { b.delete(f.doc(col('askRequests'), r.id)); audit(b, 'ask-reject', '', r.church); }),
    revokeAsk: m => batch(b => { b.delete(f.doc(col('askMembers'), m.id)); audit(b, 'ask-revoke', '', m.church); }),

    star: (id, on) => (on ? f.setDoc(f.doc(stars(), id), { at: Date.now() }) : f.deleteDoc(f.doc(stars(), id))),
    reply: (item, message) => {
      const fields = { thread: f.arrayUnion(message), answer: message.text, answeredAt: message.at, answeredBy: message.by }; // 덧붙이기라 그 사이 온 추가 질문을 지우지 않음
      if (!isAdmin()) return f.updateDoc(doc(item.id), fields);
      return batch(b => { b.update(doc(item.id), fields); record(b, 'reply', item); });
    },
    /** shared: 이미 나눈 글이면 함께 지웁니다 (남기면 규칙이 거절) */
    hide: (item, shared) => batch(b => {
      b.update(doc(item.id), { visibility: 'private', name: '', showName: false });
      if (shared) b.delete(f.doc(shares, item.id));
      if (isAdmin()) record(b, 'unpublish', item);
    }),
    share: (item, data) => batch(b => { b.set(f.doc(shares, item.id), data); if (isAdmin()) record(b, 'share', item); }),
    unshare: item => batch(b => { b.delete(f.doc(shares, item.id)); if (isAdmin()) record(b, 'unshare', item); }),
    setTopic: (item, topic) => batch(b => { b.update(doc(item.id), { topic }); if (isAdmin()) record(b, 'topic', item); }),
    // 고치기·휴지통은 서버의 최신 글을 다시 읽어 처리합니다 (그 사이 온 추가 질문을 덮어쓰거나 빠뜨리지 않게)
    edit: (item, index, text) => f.runTransaction(db, async tx => {
      const ref = doc(item.id), snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('gone');
      const fields = editFields({ ...snap.data(), id: item.id }, index, text);
      if (!fields) throw new Error('invalid');
      tx.update(ref, fields); record(tx, index < 0 ? 'edit-question' : 'edit-message', item);
    }),
    trash: (item, shared) => f.runTransaction(db, async tx => {
      const ref = doc(item.id), snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('gone');
      tx.set(f.doc(trash, item.id), { ...snap.data(), trashedAt: Date.now() }); tx.delete(ref); if (shared) tx.delete(f.doc(shares, item.id)); record(tx, 'trash', item);
    }),
    restore: item => {
      const { id, trashedAt, shareOk, ...data } = item; // 나눔 동의는 되돌리지 않습니다 (그 사이 질문자가 거두려 했을 수 있어 다시 묻는 쪽으로)
      return batch(b => { b.set(doc(id), data); b.delete(f.doc(trash, id)); record(b, 'restore', item); });
    },
  };
}
