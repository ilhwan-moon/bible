// 실행: Firestore 에뮬레이터를 127.0.0.1:8924 에 띄운 뒤 node tests/rules/pastor-rules.emulator.mjs (npm test 에는 포함되지 않음)
// 목사님 질문 보안 규칙 부정·회귀 시험 (Firestore 에뮬레이터 127.0.0.1:8924, 가짜 데이터)
import { readFileSync } from 'node:fs';
import { contactsIn } from '../../js/shared.js';
const P='demo-sec', H='http://127.0.0.1:8924', R=`projects/${P}/databases/(default)/documents`, B=`${H}/v1/${R}`;
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const tok=(uid,email,v=true,name=uid)=>`${b64({alg:'none',typ:'JWT'})}.${b64({sub:uid,user_id:uid,email,email_verified:v,name,aud:P,iss:`https://securetoken.google.com/${P}`,iat:1,exp:9999999999})}.`;
const owner=tok('8KqGQJENsKbP3Bog4JYORSQn9qZ2','owner@example.com'), A=tok('A','a@example.com',true,'가상성도'), A2=tok('A2','a2@example.com',true,'동료'),
  U=tok('U','u@example.com',true,'미승인'), O=tok('O','o@example.com',true,'타교회성도'), pastor=tok('p','pastor@example.com'), far=tok('f','far@example.com'), unv=tok('V','v@example.com',false,'미인증');
const V=v=>typeof v==='string'?{stringValue:v}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(V)}}:{mapValue:{fields:F(v)}};
const F=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,V(v)]));
const call=async(t,m,url,body)=>{const r=await fetch(url,{method:m,headers:t?{authorization:'Bearer '+t}:{},body:body&&JSON.stringify(body)});return [r.status,await r.text()];};
const rules=async (f=0)=>{const [s]=await call('owner','PUT',`${H}/emulator/v1/projects/${P}:securityRules`,{rules:{files:[{name:'f',content:readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8')}]}});if(s!==200)throw new Error('rules '+s);};
const reset=()=>call('owner','DELETE',`${H}/emulator/v1/projects/${P}/databases/(default)/documents`);
const set=(t,path,d)=>call(t,'PATCH',`${B}/${path}`,{fields:F(d)});
const create=(t,uid,id,d)=>call(t,'POST',`${B}:commit`,{writes:[{update:{name:`${R}/pastorQuestions/${id}`,fields:F(d)}},{update:{name:`${R}/pastorQuestions/${id}/owner/${uid}`,fields:{}}}]});
const query=(t,church,vis)=>call(t,'POST',`${B}:runQuery`,{structuredQuery:{from:[{collectionId:'pastorQuestions'}],where:{compositeFilter:{op:'AND',filters:[{fieldFilter:{field:{fieldPath:'church'},op:'EQUAL',value:V(church)}},{fieldFilter:{field:{fieldPath:'visibility'},op:'EQUAL',value:V(vis)}}]}}}});
const q={church:'lacc',visibility:'private',showName:false,name:'',text:'가상 질문',passage:'',createdAt:1,thread:[],answer:'',answeredAt:0,answeredBy:'',notified:false};
let fail=0; const ok=(n,c,d='')=>{console.log(c?'PASS':'FAIL',n,d);if(!c)fail++;};
const st=r=>r[0], listed=r=>{try{return JSON.parse(r[1]).filter(x=>x.document).length}catch{return -1}};

await reset(); await rules();
await set(owner,'pastors/pastor@example.com',{name:'목사',church:'lacc',at:1});
await set(owner,'pastors/far@example.com',{name:'타교회',church:'other',at:1});
await set(owner,'askMembers/A',{church:'lacc',at:1}); await set(owner,'askMembers/A2',{church:'lacc',at:1}); await set(owner,'askMembers/O',{church:'other',at:1});
await set(owner,'askMembers/V',{church:'lacc',at:1});

// 승인 강제
ok('미승인 계정 질문 등록 거절', st(await create(U,'U','u1',q))!==200);
ok('비로그인 질문 등록 거절', st(await create(null,'U','u2',q))!==200);
ok('이메일 미인증(승인됨) 거절', st(await create(unv,'V','v1',q))!==200);
const call2=await call(tok('p2','pastor@example.com',false),'GET',`${B}/pastors/pastor@example.com`);
ok('이메일 미인증 계정은 목사 등록 문서 조회 거절', st(call2)!==200);
ok('승인 교회와 다른 교회로 등록 거절', st(await create(O,'O','o1',q))!==200);
ok('승인된 계정 비공개 질문 등록', st(await create(A,'A','p1',q))===200);
ok('승인된 계정 공개(이름 비동의) 등록', st(await create(A,'A','pub1',{...q,visibility:'public'}))===200);
ok('공개+이름 동의 등록', st(await create(A,'A','pub2',{...q,visibility:'public',showName:true,name:'가상성도'}))===200);
// 실명
ok('동의 없이 이름 넣기 거절', st(await create(A,'A','x1',{...q,visibility:'public',showName:false,name:'가상성도'}))!==200);
ok('비공개에 실명 동의 거절', st(await create(A,'A','x2',{...q,showName:true,name:'가상성도'}))!==200);
ok('타인 이름 사칭 거절', st(await create(A,'A','x3',{...q,visibility:'public',showName:true,name:'다른이름'}))!==200);
ok('uid 필드 삽입 거절', st(await create(A,'A','x4',{...q,uid:'A'}))!==200);
// 승인 상태 조작
ok('일반 사용자가 스스로 승인 거절', st(await set(U,'askMembers/U',{church:'lacc',at:1}))!==200);
ok('승인 목록 조회 거절(일반)', listed(await call(A,'GET',`${B}/askMembers`))<=0 && st(await call(A,'GET',`${B}/askMembers`))!==200);
ok('타인 승인 문서 읽기 거절', st(await call(A,'GET',`${B}/askMembers/A2`))!==200);
ok('본인 승인 문서 읽기', st(await call(A,'GET',`${B}/askMembers/A`))===200);
ok('신청: 본인 uid 로 교회·소개', st(await set(U,'askRequests/U',{church:'lacc',intro:'가상 소개',at:1}))===200);
ok('신청: 남의 uid 로 신청 거절', st(await set(U,'askRequests/A2',{church:'lacc',intro:'x',at:1}))!==200);
ok('신청: 이메일·이름 필드 거절', st(await set(U,'askRequests/U',{church:'lacc',intro:'x',at:1,email:'u@example.com'}))!==200);
ok('신청서 타인 읽기 거절', st(await call(A,'GET',`${B}/askRequests/U`))!==200);
ok('신청서 목록 일반 거절', st(await call(A,'GET',`${B}/askRequests`))!==200);
ok('신청서 관리자 읽기', st(await call(owner,'GET',`${B}/askRequests`))===200);
// 공개 범위
let r=await query(A,'lacc','public'); ok('승인 같은 교회: 공개 질문 목록', st(r)===200 && listed(r)>=2, `건수=${listed(r)}`);
r=await query(U,'lacc','public'); ok('미승인 계정 공개 목록 거절', st(r)!==200 || listed(r)===0);
r=await query(O,'lacc','public'); ok('타 교회 승인자의 공개 목록 거절', st(r)!==200 || listed(r)===0);
r=await query(far,'lacc','public'); ok('타 교회 목사 공개 목록 거절', st(r)!==200 || listed(r)===0);
r=await query(pastor,'lacc','public'); ok('그 교회 목사 공개 목록', st(r)===200 && listed(r)>=2);
ok('미승인 공개 단건 거절', st(await call(U,'GET',`${B}/pastorQuestions/pub2`))!==200);
ok('비로그인 공개 단건 거절', st(await call(null,'GET',`${B}/pastorQuestions/pub2`))!==200);
// 비공개 격리·신원
ok('같은 교회 다른 승인자 비공개 읽기 거절', st(await call(A2,'GET',`${B}/pastorQuestions/p1`))!==200);
ok('타 교회 목사 비공개 읽기 거절', st(await call(far,'GET',`${B}/pastorQuestions/p1`))!==200);
ok('그 교회 목사 비공개 읽기', st(await call(pastor,'GET',`${B}/pastorQuestions/p1`))===200);
ok('본인 비공개 읽기', st(await call(A,'GET',`${B}/pastorQuestions/p1`))===200);
ok('최상위 관리자 비공개 질문 읽기', st(await call(owner,'GET',`${B}/pastorQuestions/p1`))===200);
ok('목사 owner(질문자 신원) 읽기 거절', st(await call(pastor,'GET',`${B}/pastorQuestions/p1/owner/A`))!==200);
ok('앱 주인 owner 읽기 거절', st(await call(owner,'GET',`${B}/pastorQuestions/p1/owner/A`))!==200);
ok('타인 owner 읽기 거절', st(await call(A2,'GET',`${B}/pastorQuestions/p1/owner/A`))!==200);
ok('질문 문서에 신원 필드 없음', !(await call(pastor,'GET',`${B}/pastorQuestions/p1`))[1].includes('"A"'));
// 목사 권한(이메일 기반)
const ans=(t,id,by='목사')=>call(t,'PATCH',`${B}/pastorQuestions/${id}?updateMask.fieldPaths=thread&updateMask.fieldPaths=answer&updateMask.fieldPaths=answeredAt&updateMask.fieldPaths=answeredBy`,{fields:F({thread:[{from:'pastor',by,text:'답',at:5}],answer:'답',answeredAt:5,answeredBy:by})});
ok('그 교회 목사 답변', st(await ans(pastor,'p1'))===200);
ok('타 교회 목사 답변 거절', st(await ans(far,'pub1'))!==200);
ok('미인증 이메일 목사 계정 거절', st(await ans(tok('p','pastor@example.com',false),'pub1'))!==200);
ok('성도(승인자)가 목사로 답변 거절', st(await ans(A2,'pub1'))!==200);
// 관리 기록: 관리자가 질문·답을 지우거나 고치는 묶음에 함께 넣는 두 문서
let logs=0;
const logDoc=(action,id,church='lacc',d={})=>({at:Date.now(),by:'owner',action,target:id,church,actor:'최상위 관리자',targetType:action,targetId:church,summary:'가상 기록',...d});
const logTo=(logId,action,id,church,d)=>[{update:{name:`${R}/platformAudit/${logId}`,fields:F(logDoc(action,id,church,d))}},{update:{name:`${R}/pastorAuditLast/${id}`,fields:F({log:logId})}}];
const withLog=(action,id,church,d)=>logTo('g'+(++logs),action,id,church,d);
const many=(t,writes)=>call(t,'POST',`${B}:commit`,{writes});
const upd=(id,d)=>({update:{name:`${R}/pastorQuestions/${id}`,fields:F(d)},updateMask:{fieldPaths:Object.keys(d)}});
// 비공개 전환 / 삭제 / 관리자
const hide=(t,id)=>call(t,'PATCH',`${B}/pastorQuestions/${id}?updateMask.fieldPaths=visibility&updateMask.fieldPaths=name&updateMask.fieldPaths=showName`,{fields:F({visibility:'private',name:'',showName:false})});
ok('질문자 공개 글 비공개 전환', st(await hide(A,'pub2'))===200);
ok('타인이 비공개 전환 거절', st(await hide(A2,'pub1'))!==200);
ok('목사 공개 내리기', st(await hide(pastor,'pub1'))===200);
await create(A,'A','sp',{...q,visibility:'public'});
ok('앱 주인도 휴지통과 기록 없이 바로 삭제 거절', st(await call(owner,'DELETE',`${B}/pastorQuestions/sp`))!==200);
ok('타 승인자 삭제 거절', st(await call(A2,'DELETE',`${B}/pastorQuestions/p1`))!==200);

// 최상위 관리자(앱 주인 한 명)
const patch=(t,id,d,action,church)=>many(t,[upd(id,d),...(action?withLog(action,id,church):[])]);
const all=t=>call(t,'POST',`${B}:runQuery`,{structuredQuery:{from:[{collectionId:'pastorQuestions'}]}});
await create(A,'A','adm1',q); await create(O,'O','adm2',{...q,church:'other'});
ok('관리자 전체 질문 목록(다른 교회·비공개 포함)', listed(await all(owner))>=2);
ok('목사님은 전체 목록 거절', st(await all(pastor))!==200);
ok('질문자는 전체 목록 거절', st(await all(A))!==200);
ok('승인 안 된 로그인 사용자 전체 목록 거절', st(await all(U))!==200);
ok('비로그인 전체 목록 거절', st(await all(null))!==200);
ok('관리자 답하기(다른 교회)', st(await patch(owner,'adm2',{thread:[{from:'pastor',by:'관리자',text:'답',at:9}],answer:'답',answeredAt:9,answeredBy:'관리자'},'reply','other'))===200);
ok('관리자 질문 본문 고치기', st(await patch(owner,'adm1',{text:'고친 질문'},'edit-question'))===200);
{
const msg=(text,from='pastor')=>({from,by:from==='pastor'?'관리자':'',text,at:9}), th=(...m)=>({thread:m,answer:m.at(-1).text});
ok('기록 없이 질문 고치기·답하기·비공개 전환 거절', st(await patch(owner,'adm1',{text:'x'}))!==200 && st(await patch(owner,'adm2',{thread:[msg('답'),msg('둘')],answer:'둘'}))!==200 && st(await patch(owner,'adm1',{visibility:'public'}))!==200);
ok('한 일과 다른 기록 거절 (고치고 답변으로 적기)', st(await patch(owner,'adm1',{text:'x'},'reply'))!==200 && st(await patch(owner,'adm2',th(msg('바꾼 답')),'reply','other'))!==200 && st(await patch(owner,'adm2',th(msg('지운 답'),msg('둘')),'reply','other'))!==200);
ok('고치면서 답 수를 줄이기 거절', st(await patch(owner,'adm2',{thread:[],answer:''},'edit-message','other'))!==200);
ok('관리자 지난 답 고치기: 기록과 함께', st(await patch(owner,'adm2',th(msg('고친 답')),'edit-message','other'))===200);
ok('다른 질문·다른 교회·먼 때를 적은 기록 거절', st(await many(owner,[upd('adm1',{text:'x'}),...withLog('edit-question','adm2','other')]))!==200 && st(await patch(owner,'adm1',{text:'x'},'edit-question','other'))!==200 && st(await many(owner,[upd('adm1',{text:'x'}),...withLog('edit-question','adm1','lacc',{at:1})]))!==200);
ok('기록에 질문 내용 같은 칸 넣기 거절', st(await many(owner,[upd('adm1',{text:'x'}),...withLog('edit-question','adm1','lacc',{text:'질문 내용'})]))!==200);
ok('전에 쓴 기록으로 다시 고치기 거절', st(await many(owner,[upd('adm1',{text:'한 번'}),...logTo('once','edit-question','adm1')]))===200 && st(await patch(owner,'adm1',{text:'두 번'}))!==200 && st(await many(owner,[upd('adm1',{text:'두 번'}),logTo('once','edit-question','adm1')[1]]))!==200);
ok('기록 문서만 있고 가리키는 문서가 없으면 거절', st(await many(owner,[upd('adm1',{text:'x'}),logTo('lone','edit-question','adm1')[0]]))!==200);
ok('기록을 가리키는 문서는 관리자만', st(await call(pastor,'GET',`${B}/pastorAuditLast/adm1`))!==200 && st(await set(pastor,'pastorAuditLast/adm1',{log:'x'}))!==200 && st(await call(owner,'DELETE',`${B}/pastorAuditLast/adm1`))!==200 && st(await set(owner,'pastorAuditLast/adm1',{log:'a/b'}))!==200);
}
ok('관리자 질문자 정보(owner 문서) 읽기 거절', st(await call(owner,'GET',`${B}/pastorQuestions/adm1/owner/A`))!==200);
ok('관리자도 비공개 글에 이름 넣기 거절', st(await patch(owner,'adm1',{name:'노출',showName:true}))!==200);
ok('관리자가 대화를 두 개 이상 늘리기 거절', st(await patch(owner,'adm1',{thread:[{from:'pastor',by:'관',text:'a',at:1},{from:'pastor',by:'관',text:'b',at:2}]}))!==200);
ok('관리자 빈 질문 거절', st(await patch(owner,'adm1',{text:''}))!==200);
ok('관리자가 질문자 신원 필드 추가 거절', st(await patch(owner,'adm1',{notified:true}))!==200);
ok('목사님이 다른 교회 질문에 답 거절', st(await patch(pastor,'adm2',{thread:[{from:'pastor',by:'목사',text:'x',at:9}],answer:'x',answeredAt:9,answeredBy:'목사'}))!==200);
ok('질문자가 본문 고치기 거절', st(await patch(A,'adm1',{text:'바꿈'}))!==200);
// 휴지통(보관 후 삭제, 되돌리기)
const trashDoc=await call(owner,'GET',`${B}/pastorQuestions/adm1`); const data=JSON.parse(trashDoc[1]).fields;
const commit=(t,w)=>call(t,'POST',`${B}:commit`,{writes:w});
const toTrash=(t,l=withLog('trash','adm1'))=>commit(t,[{update:{name:`${R}/pastorTrash/adm1`,fields:data}},{delete:`${R}/pastorQuestions/adm1`},...l]);
ok('기록 없는 휴지통 이동 거절', st(await toTrash(owner,[]))!==200);
ok('보관하지 않고 기록만 남기는 삭제 거절', st(await commit(owner,[{delete:`${R}/pastorQuestions/adm1`},...withLog('trash','adm1')]))!==200);
ok('목사님 휴지통 이동 거절', st(await toTrash(pastor))!==200);
ok('질문자 휴지통 쓰기 거절', st(await call(A,'PATCH',`${B}/pastorTrash/zz`,{fields:F({a:'b'})}))!==200);
ok('관리자 휴지통 이동', st(await toTrash(owner))===200);
ok('이동 뒤 원본 없음', st(await call(owner,'GET',`${B}/pastorQuestions/adm1`))===404);
ok('목사님 휴지통 읽기 거절', st(await call(pastor,'GET',`${B}/pastorTrash/adm1`))!==200);
ok('비로그인 휴지통 읽기 거절', st(await call(null,'GET',`${B}/pastorTrash/adm1`))!==200);
ok('관리자 휴지통 읽기', st(await call(owner,'GET',`${B}/pastorTrash/adm1`))===200);
const restore=(t,l=withLog('restore','adm1'))=>commit(t,[{update:{name:`${R}/pastorQuestions/adm1`,fields:data}},{delete:`${R}/pastorTrash/adm1`},...l]);
ok('기록 없이 되돌리기·휴지통 비우기 거절', st(await restore(owner,[]))!==200 && st(await call(owner,'DELETE',`${B}/pastorTrash/adm1`))!==200);
ok('보관본을 남긴 채 되돌리기 거절', st(await commit(owner,[{update:{name:`${R}/pastorQuestions/adm1`,fields:data}},...withLog('restore','adm1')]))!==200);
ok('되돌림이라 적고 비우기만 하기 거절', st(await commit(owner,[{delete:`${R}/pastorTrash/adm1`},...withLog('restore','adm1')]))!==200);
const tampered={...data,visibility:{stringValue:'public'},showName:{booleanValue:true},name:{stringValue:'노출'}};
ok('관리자도 휴지통 내용과 다르게 되돌리기 거절', st(await commit(owner,[{update:{name:`${R}/pastorQuestions/adm1`,fields:tampered}},{delete:`${R}/pastorTrash/adm1`},...withLog('restore','adm1')]))!==200);
ok('목사님 되돌리기 거절', st(await restore(pastor))!==200);
ok('관리자 되돌리기', st(await restore(owner))===200);
ok('되돌린 뒤 원본 있음', st(await call(owner,'GET',`${B}/pastorQuestions/adm1`))===200);
ok('휴지통에 없는 글을 관리자가 새로 만들기 거절', st(await commit(owner,[{update:{name:`${R}/pastorQuestions/fake1`,fields:F(q)}},...withLog('restore','fake1')]))!==200);
await create(A,'A','pg',q);
ok('완전히 지우기도 기록과 함께만', st(await commit(owner,[{update:{name:`${R}/pastorTrash/pg`,fields:F({...q,trashedAt:1})}},{delete:`${R}/pastorQuestions/pg`},...withLog('trash','pg')]))===200 && st(await commit(owner,[{delete:`${R}/pastorTrash/pg`}]))!==200 && st(await commit(owner,[{delete:`${R}/pastorTrash/pg`},...withLog('purge','pg')]))===200);
// 관리자 기록(추가 전용)
const aud=await call(owner,'POST',`${B}/platformAudit`,{fields:F({at:1,by:'owner',action:'trash',target:'adm1',church:'lacc'})});
ok('관리자 기록 남기기', st(aud)===200);
ok('목사님 기록 쓰기 거절', st(await call(pastor,'POST',`${B}/platformAudit`,{fields:F({at:1})}))!==200);
ok('관리자 기록 읽기', st(await call(owner,'GET',`${B}/platformAudit`))===200);
ok('목사님 기록 읽기 거절', st(await call(pastor,'GET',`${B}/platformAudit`))!==200);
// 목사님 등록 관리(기존 기능 유지)
ok('관리자 목사님 추가', st(await set(owner,'pastors/new@example.com',{name:'새',church:'lacc',at:1}))===200);
ok('목사님이 목사님 추가 거절', st(await set(pastor,'pastors/evil@example.com',{name:'x',church:'lacc',at:1}))!==200);
ok('관리자 목사님 삭제', st(await call(owner,'DELETE',`${B}/pastors/new@example.com`))===200);
{
// 답변 사이트의 관리 화면(교회·승인·기록)이 쓰는 문서: 최상위 관리자만
await set(owner,'askRequests/N',{church:'lacc',intro:'가상 소개',at:1});
const batch=(t,writes)=>call(t,'POST',`${B}:commit`,{writes}), put=(path,d,mask)=>({update:{name:`${R}/${path}`,fields:F(d)},...(mask?{updateMask:{fieldPaths:mask}}:{})}), del=path=>({delete:`${R}/${path}`});
const log=id=>put(`platformAudit/${id}`,{at:1,by:'owner',action:'church-add',target:'sf',church:'sf',actor:'최상위 관리자',targetType:'church',targetId:'sf',summary:'교회 등록'});
const newChurch=id=>[put(`platformChurches/${id}`,{name:'가상 교회',region:'CA',status:'draft',apps:{},createdAt:1}),log('l-'+id)];
ok('목사님이 교회 추가 거절', st(await batch(pastor,newChurch('sf')))!==200);
ok('관리자 교회 추가+기록', st(await batch(owner,newChurch('sf')))===200);
ok('관리자 교회 이름 변경+목사님 문서 이름 함께', st(await batch(owner,[put('platformChurches/sf',{name:'새 이름'},['name']),put('pastors/far@example.com',{churchName:'새 이름'},['churchName']),log('l2')]))===200);
ok('목사님이 자기 등록 문서 고치기 거절', st(await batch(pastor,[put('pastors/pastor@example.com',{church:'other'},['church'])]))!==200);
ok('목사님이 신청 승인 거절', st(await batch(pastor,[put('askMembers/N',{church:'lacc',at:1}),del('askRequests/N')]))!==200);
ok('관리자 신청 승인: 승인 등록+신청서 삭제+기록', st(await batch(owner,[put('askMembers/N',{church:'lacc',at:1}),del('askRequests/N'),log('l3')]))===200 && st(await call(owner,'GET',`${B}/askRequests/N`))===404);
for (const col of ['platformChurches','platformAudit','askRequests','askMembers']) {
  ok(`목사님 ${col} 목록 거절`, st(await call(pastor,'GET',`${B}/${col}`))!==200);
  ok(`관리자 ${col} 목록`, st(await call(owner,'GET',`${B}/${col}`))===200);
}
ok('기록은 관리자도 고치거나 지우지 못함', st(await batch(owner,[put('platformAudit/l2',{summary:'x'},['summary'])]))!==200 && st(await batch(owner,[del('platformAudit/l2')]))!==200);
}
// 나눔: 목사님이 다듬은 사본만 나누고, 질문자 정보는 어디에도 없으며, 로그인한 분만 봅니다
{
const batch=(t,writes)=>call(t,'POST',`${B}:commit`,{writes}), put=(path,d,mask)=>({update:{name:`${R}/${path}`,fields:F(d)},...(mask?{updateMask:{fieldPaths:mask}}:{})}), del=path=>({delete:`${R}/${path}`});
const answered={thread:[{from:'pastor',by:'목사',text:'답',at:5}],answer:'답',answeredAt:5,answeredBy:'목사'};
const make=async(id,extra={},reply=true)=>{const a=st(await create(A,'A',id,{...q,...extra}));if(reply)await batch(pastor,[put('pastorQuestions/'+id,answered,Object.keys(answered))]);return a===200;};
const share={scope:'church',church:'lacc',question:'다듬은 질문',answer:'답',passage:'',refs:['42.3'],topic:'prayer',by:'목사',at:6,updatedAt:6};
const doShare=async(t,id,d={},l=t===owner)=>st(await batch(t,[put('pastorShared/'+id,{...share,...d}),...(l?withLog('share',id):[])]))===200;
const all={scope:'all',church:''}, peers={scope:'pastors',church:''};
const see=async(t,id)=>st(await call(t,'GET',`${B}/pastorShared/${id}`))===200;
const find=(t,scope,church)=>call(t,'POST',`${B}:runQuery`,{structuredQuery:{from:[{collectionId:'pastorShared'}],where:{compositeFilter:{op:'AND',filters:[['scope',scope],...(church?[['church',church]]:[])].map(([k,v])=>({fieldFilter:{field:{fieldPath:k},op:'EQUAL',value:V(v)}}))}}}});
const patch=(t,id,d)=>batch(t,[put('pastorQuestions/'+id,d,Object.keys(d))]);

ok('나눔 동의 칸을 넣은 질문 등록', await make('s1',{shareOk:true}));
ok('동의 칸이 참·거짓이 아니면 거절', !await make('sx',{shareOk:'yes'},false));
ok('비공개(동의 안 함) 질문', await make('s2')); ok('공개(동의 안 함) 질문', await make('s3',{visibility:'public'})); ok('답 없는 질문(동의함)', await make('s4',{shareOk:true},false));

ok('목사님: 동의한 질문 우리 교회에 나누기', await doShare(pastor,'s1'));
ok('목사님: 모든 성도로 넓히기', await doShare(pastor,'s1',all));
ok('동의 없는 비공개 질문 나누기 거절', !await doShare(pastor,'s2') && !await doShare(pastor,'s2',peers) && !await doShare(owner,'s2',all));
ok('동의 없는 공개 질문: 같은 교회에만', await doShare(pastor,'s3') && !await doShare(pastor,'s3',all) && !await doShare(pastor,'s3',peers));
ok('답 없는 질문 나누기 거절', !await doShare(pastor,'s4'));
ok('다른 교회 목사님·성도·비로그인은 나누지 못함', !await doShare(far,'s1') && !await doShare(A,'s1') && !await doShare(A2,'s1') && !await doShare(null,'s1'));
ok('없는 질문 id 로 나누기 거절', !await doShare(pastor,'nope'));
for (const [k,v] of Object.entries({uid:'A',name:'가상성도',createdAt:1,askedAt:1})) ok(`질문자를 짐작할 칸(${k}) 거절`, !await doShare(pastor,'s1',{...all,[k]:v}));
ok('넓은 나눔에 교회 적기 거절', !await doShare(pastor,'s1',{scope:'all'}) && !await doShare(pastor,'s1',{scope:'pastors'}));
ok('교회 나눔에 다른 교회 적기 거절', !await doShare(pastor,'s1',{church:'other'}));
ok('답한 목사님이 아닌 이름 거절', !await doShare(pastor,'s1',{by:'가상성도'}));
ok('너무 긴 글·없는 범위 거절', !await doShare(pastor,'s1',{question:'가'.repeat(2001)}) && !await doShare(pastor,'s1',{answer:'가'.repeat(8001)}) && !await doShare(pastor,'s1',{scope:'web',church:''}));
ok('관리자도 나눌 수 있음', await doShare(owner,'s1',all));

ok('모든 성도: 미승인·다른 교회 계정도 로그인하면 봄', await see(U,'s1') && await see(O,'s1') && listed(await find(U,'all'))===1);
ok('비로그인은 단건·목록 모두 거절', !await see(null,'s1') && st(await find(null,'all'))!==200);
ok('우리 교회: 승인 교인과 목사님만', await see(A2,'s3') && await see(pastor,'s3') && !await see(U,'s3') && !await see(O,'s3') && !await see(far,'s3'));
ok('우리 교회 목록 조회', listed(await find(A2,'church','lacc'))===1 && st(await find(U,'church','lacc'))!==200 && st(await find(O,'church','lacc'))!==200);
ok('범위를 정하지 않은 전체 목록 거절', st(await call(A2,'GET',`${B}/pastorShared`))!==200 && st(await call(owner,'GET',`${B}/pastorShared`))===200);
ok('목사님끼리: 등록된 목사님만', await doShare(pastor,'s1',peers) && await see(far,'s1') && !await see(A,'s1') && !await see(U,'s1') && listed(await find(far,'pastors'))===1 && st(await find(A,'pastors'))!==200);
ok('이메일 미인증 목사님 계정은 목사님 나눔 거절', st(await find(tok('p2','pastor@example.com',false),'pastors'))!==200);
ok('나눈 뒤에도 원래 비공개 질문은 다른 목사님·성도가 못 봄', st(await call(far,'GET',`${B}/pastorQuestions/s1`))!==200 && st(await call(A2,'GET',`${B}/pastorQuestions/s1`))!==200);
ok('나눈 글의 id 로 질문자 표시를 조회하지 못함', st(await call(far,'GET',`${B}/pastorQuestions/s1/owner/A`))!==200 && st(await call(pastor,'GET',`${B}/pastorQuestions/s1/owner`))!==200 && st(await call(owner,'GET',`${B}/pastorQuestions/s1/owner/A`))!==200);

ok('목사님·관리자·다른 성도는 동의를 대신 켜지 못함', st(await patch(pastor,'s2',{shareOk:true}))!==200 && st(await patch(owner,'s2',{shareOk:true}))!==200 && st(await patch(A2,'s2',{shareOk:true}))!==200);
ok('질문자가 나중에 동의하면 나눌 수 있음', st(await patch(A,'s2',{shareOk:true}))===200 && await doShare(pastor,'s2',all));
ok('나눈 글을 남긴 채 동의 거두기 거절', st(await patch(A,'s2',{shareOk:false}))!==200);
const off=(id,d)=>[put('pastorQuestions/'+id,d,Object.keys(d)),del('pastorShared/'+id)];
ok('동의를 거두면 나눈 글도 함께 사라짐', st(await batch(A,off('s2',{shareOk:false})))===200 && st(await call(owner,'GET',`${B}/pastorShared/s2`))===404);
ok('동의를 거둔 뒤 다시 나누기 거절', !await doShare(pastor,'s2',all));
const hidden={visibility:'private',name:'',showName:false};
ok('공개 글 내리기: 나눈 글이 남으면 거절, 함께 지우면 통과', st(await patch(pastor,'s3',hidden))!==200 && st(await batch(pastor,off('s3',hidden)))===200);
ok('나눈 글이 없어도 지우기를 함께 보낼 수 있음', st(await batch(A,off('s2',{shareOk:false})))===200);
ok('다른 교회 목사님·다른 성도는 나눈 글을 지우지 못함', st(await batch(far,[del('pastorShared/s1')]))!==200 && st(await batch(A2,[del('pastorShared/s1')]))!==200);
ok('목사님이 나눔 그만두기', st(await batch(pastor,[del('pastorShared/s1')]))===200 && await doShare(pastor,'s1',all));
ok('질문자가 질문을 지우면 나눈 글도 함께', st(await batch(A,[del('pastorQuestions/s1'),del('pastorQuestions/s1/owner/A')]))!==200 && st(await batch(A,[del('pastorShared/s1'),del('pastorQuestions/s1'),del('pastorQuestions/s1/owner/A')]))===200 && !await see(U,'s1'));
ok('주제 나누기: 그 교회 목사님·관리자만', st(await patch(pastor,'s4',{topic:'prayer'}))===200 && st(await patch(owner,'s4',{topic:'faith'}))!==200 && st(await batch(owner,[put('pastorQuestions/s4',{topic:'faith'},['topic']),...withLog('topic','s4')]))===200 && st(await patch(far,'s4',{topic:'x'}))!==200 && st(await patch(A,'s4',{topic:'x'}))!==200 && st(await patch(pastor,'s4',{topic:'가'.repeat(21)}))!==200);
await doShare(pastor,'s4'); await batch(pastor,[put('pastorQuestions/s4',answered,Object.keys(answered))]); await doShare(pastor,'s4',all);
ok('말씀 자리 칸에 다른 값 거절', !await doShare(pastor,'s4',{...all,refs:[{uid:'A'}]}) && !await doShare(pastor,'s4',{...all,refs:['가'.repeat(9999)]}) && await doShare(pastor,'s4',{...all,refs:[]}) && await doShare(pastor,'s4',{...all,refs:['0.1','65.22']}));
await make('t1'); const live={...q,...answered};
const bin=(id,d,...more)=>[put('pastorTrash/'+id,{...live,...d,trashedAt:1}),del('pastorQuestions/'+id),...more,...withLog('trash',id)];
ok('보관함을 거쳐 동의·내용 꾸미기 거절', st(await batch(owner,bin('t1',{shareOk:true})))!==200 && st(await batch(owner,bin('t1',{text:'바꾼 글'})))!==200);
ok('질문을 남긴 채 보관함 사본 만들기 거절', st(await batch(owner,[put('pastorTrash/t1',{...live,trashedAt:1}),...withLog('trash','t1')]))!==200);
ok('없는 책 번호 거절', !await doShare(pastor,'s4',{...all,refs:['99.1']}));
const back=d=>[put('pastorQuestions/t1',{...live,...d}),del('pastorTrash/t1'),...withLog('restore','t1')];
ok('있는 그대로 보관하고 되돌리기', st(await batch(owner,bin('t1')))===200 && st(await batch(owner,back({shareOk:true})))!==200 && st(await batch(owner,back()))===200);
ok('관리자 나눔 그만두기는 기록과 함께만', st(await batch(owner,[del('pastorShared/s4')]))!==200 && st(await batch(owner,[del('pastorShared/s4'),...withLog('unshare','s4')]))===200 && await doShare(pastor,'s4',all));
const s4={shareOk:true,topic:'faith'};
ok('관리자 휴지통: 나눈 글도 함께 지워야 통과', st(await batch(owner,bin('s4',s4)))!==200 && st(await batch(owner,bin('s4',s4,del('pastorShared/s4'))))===200);
await make('c1',{shareOk:true});
ok('관리자 나누기(덮어쓰기)도 기록과 함께만', !await doShare(owner,'c1',all,false) && await doShare(owner,'c1',all));
ok('휴지통·비공개로 적고 나눔만 지우기 거절', st(await batch(owner,[del('pastorShared/c1'),...withLog('trash','c1')]))!==200 && st(await batch(owner,[del('pastorShared/c1'),...withLog('unpublish','c1')]))!==200);
ok('관리자 비공개로 바꾸기: 나눈 글과 함께, 기록 하나로', await make('c2',{visibility:'public'}) && await doShare(pastor,'c2') && st(await batch(owner,off('c2',hidden)))!==200 && st(await batch(owner,[...off('c2',hidden),...withLog('unpublish','c2')]))===200);
// 관리자가 목사님·질문자로도 등록해 기록을 피하려는 경우
await set(owner,'pastors/owner@example.com',{name:'관리자목사',church:'lacc',at:1}); await set(owner,'askMembers/8KqGQJENsKbP3Bog4JYORSQn9qZ2',{church:'lacc',at:1});
await make('c3',{visibility:'public'}); await doShare(pastor,'c3');
const more={thread:[...answered.thread,{from:'pastor',by:'관리자목사',text:'덧',at:9}],answer:'덧',answeredAt:9,answeredBy:'관리자목사'};
ok('목사님으로도 등록된 관리자: 기록 없이 답·비공개·그만 나누기 거절', st(await patch(owner,'c3',more))!==200 && st(await batch(owner,off('c3',hidden)))!==200 && st(await batch(owner,[del('pastorShared/c3')]))!==200);
ok('목사님으로도 등록된 관리자: 기록과 함께는 됨', st(await batch(owner,[put('pastorQuestions/c3',more,Object.keys(more)),...withLog('reply','c3')]))===200);
ok('답변이라 적고 질문자 말을 꾸미거나 답 요약을 비우기 거절', st(await batch(owner,[put('pastorQuestions/c3',{thread:[...more.thread,{from:'asker',by:'',text:'꾸민 말',at:10}]},['thread']),...withLog('reply','c3')]))!==200 && st(await batch(owner,[put('pastorQuestions/c3',{thread:[...more.thread,{from:'pastor',by:'a',text:'b',at:10}],answer:''},['thread','answer']),...withLog('reply','c3')]))!==200);
const me='8KqGQJENsKbP3Bog4JYORSQn9qZ2'; await batch(owner,[del('pastorShared/c3'),...withLog('unshare','c3')]);
const c3={...q,visibility:'public',...more};
ok('휴지통에 있는 질문 자리에 새 질문 만들기 거절', st(await batch(owner,[put('pastorTrash/c3',{...c3,trashedAt:1}),del('pastorQuestions/c3'),...withLog('trash','c3')]))===200 && st(await create(owner,me,'c3',q))!==200 && st(await create(A,'A','c3',q))!==200);
ok('되돌리면서 관리자를 질문자로 붙이기 거절, 그냥 되돌리기는 됨', st(await batch(owner,[put('pastorQuestions/c3',c3),{update:{name:`${R}/pastorQuestions/c3/owner/${me}`,fields:{}}},del('pastorTrash/c3'),...withLog('restore','c3')]))!==200 && st(await batch(owner,[put('pastorQuestions/c3',c3),del('pastorTrash/c3'),...withLog('restore','c3')]))===200);
ok('되돌린 뒤 원래 질문자가 그대로 봄', st(await call(A,'GET',`${B}/pastorQuestions/c3`))===200 && st(await patch(A,'c3',{shareOk:true}))===200);
await call(owner,'DELETE',`${B}/pastors/owner@example.com`); await call(owner,'DELETE',`${B}/askMembers/${me}`);
for (const t of ['연락은 010-1234-5678 로','전화 (213) 555-1234 입니다','메일 a.b@example.com','a @ example.com','2135551234','+82 10 1234 5678','010–1234–5678','010/1234/5678','010~1234~5678','kim@naver .com','0502-123-4567','900101-1234567','첫 줄\n둘째 줄 010 1234 5678'])
  ok(`연락처가 든 질문 나누기 거절: ${t.slice(0,12)}`, contactsIn(t).length>0 && !await doShare(pastor,'c1',{...all,question:t}) && !await doShare(owner,'c1',{...all,passage:t}));
for (const t of ['요한복음 3:16, 시편 119:105 말씀','2026-12-25 예배 때 들은 144,000 이야기','2020-2025년, 1588-9191','다니엘 12장 1260 1290 1335 일','2023 2024 2025','@ 표시와 1-4장'])
  ok(`연락처가 아닌 글은 통과: ${t.slice(0,12)}`, contactsIn(t).length===0 && await doShare(pastor,'c1',{...all,question:t}));
ok('답변의 교회 전화는 규칙이 막지 않음', await doShare(pastor,'c1',{...all,answer:'교회 (213) 555-1234'}));
}
// 승인 취소 후
let n=0; const follow=()=>call(A,'PATCH',`${B}/pastorQuestions/p1?updateMask.fieldPaths=thread&updateMask.fieldPaths=notified`,{fields:F({thread:[{from:'pastor',by:'목사',text:'답',at:5},...Array.from({length:++n},(_,i)=>({from:'asker',by:'',text:'추가'+i,at:9+i}))],notified:false})});
ok('승인 중 질문자 추가 질문', st(await follow())===200);
await call(owner,'DELETE',`${B}/askMembers/A`);
ok('승인 취소 뒤 추가 질문 거절', st(await follow())!==200);
ok('승인 취소 뒤에도 본인 삭제 가능', st(await call(A,'DELETE',`${B}/pastorQuestions/p1`))===200);
ok('승인 취소 뒤 질문 등록 거절', st(await create(A,'A','late',q))!==200);
console.log(fail?`FAILED ${fail}`:'ALL PASS'); process.exit(fail?1:0);
