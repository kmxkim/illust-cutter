'use strict';
const SOURCE='https://illust-cutter.kmxkim.workers.dev';
const PORTALS={miri:'https://designhub.miricanvas.com/ko/element/upload',adobe:'https://contributor.stock.adobe.com/kr/uploads'};
const CHUNK=512*1024, MAX_COUNT=100, MAX_TOTAL=1000*1024*1024;
const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('illust-stock-bridge',1);r.onupgradeneeded=()=>{r.result.createObjectStore('jobs',{keyPath:'id'});r.result.createObjectStore('parts',{keyPath:['job','index','offset']});};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
async function transact(names,mode,fn){const d=await openDB(),t=d.transaction(names,mode),done=new Promise((ok,no)=>{t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error||Error('저장 취소'));});try{const v=await fn(t);await done;return v;}catch(e){try{t.abort();}catch(_){}await done.catch(()=>{});throw e;}finally{d.close();}}
const readJob=id=>transact(['jobs'],'readonly',t=>req(t.objectStore('jobs').get(id)));
const putJob=j=>transact(['jobs'],'readwrite',t=>req(t.objectStore('jobs').put(j)));
const origin=url=>{try{return new URL(url).origin;}catch{return '';}};
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(x=>x.toString(16).padStart(2,'0')).join('');
const safeName=(n,photo=false)=>typeof n==='string'&&n.length<=200&&/^[\p{L}\p{N} _.-]+\.(?:png|jpg)$/u.test(n)&&(photo?n.endsWith('.jpg'):n.endsWith('.png'))&&!n.startsWith('.')&&!n.includes('..');
const validId=s=>typeof s==='string'&&/^[0-9a-f-]{36}$/.test(s);
const csvCell=x=>'"'+String(x??'').replace(/"/g,'""')+'"';
function expectedCSV(m){const rows=[m.platform==='miri'?['fileName','uniqueId','elementName','keywords','tier','contentType']:['Filename','Title','Keywords','Category','Releases']];for(const f of m.files){if(typeof f.title!=='string'||!f.title.trim()||Array.from(f.title).length>(m.platform==='miri'?100:70)||!Array.isArray(f.keywords)||f.keywords.length<(m.platform==='adobe'?5:1)||f.keywords.length>(m.platform==='miri'?25:49)||f.keywords.some(k=>typeof k!=='string'||!k.trim()||k.length>50||/[,\r\n]/.test(k)))throw Error('제목·키워드 규격 오류: '+f.name);if(m.platform==='miri'&&!/^[\p{L}\p{N} ]+$/u.test(f.title)||m.platform==='adobe'&&f.title.includes(','))throw Error('제목 규격 오류: '+f.name);
if(m.platform==='adobe'&&m.language==='ko'&&!/[가-힣]/.test(f.title))throw Error('한국어 제목 확인: '+f.name);if(m.platform==='adobe'&&m.language==='en'&&/[가-힣]/.test(f.title+' '+f.keywords.join(' ')))throw Error('영어 제목·키워드 확인: '+f.name);
rows.push(m.platform==='miri'?[f.name.replace(/\.png$/i,''),'',f.title,f.keywords.join(','),'Premium','PNG element']:[f.name,f.title,f.keywords.join(','),'','']);}return rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';}
function validateManifest(m){if(m&&m.language!==undefined&&(!['ko','en'].includes(m.language)||(m.platform==='miri'&&m.language!=='ko')))throw Error('메타데이터 언어 확인 필요');if(!m||m.version!==1||!validId(m.id)||!PORTALS[m.platform]||!Array.isArray(m.files)||!m.files.length||m.files.length>MAX_COUNT||typeof m.csv!=='string'||m.csv.length>1000000)throw Error('잘못된 업로드 묶음');const photo=m.contentKind==='photo';if((m.contentKind&&!['photo','illustration'].includes(m.contentKind))||(photo&&m.platform!=='adobe'))throw Error('지원하지 않는 콘텐츠 유형');const seen=new Set(),hashes=new Set();let total=0;for(const f of m.files){if(!safeName(f.name,photo)||seen.has(f.name.toLowerCase())||!Number.isSafeInteger(f.size)||f.size<1||f.size>(m.platform==='adobe'?45000000:50*1024*1024)||!/^([a-f0-9]{64})$/.test(f.sha256)||!Number.isSafeInteger(f.width)||!Number.isSafeInteger(f.height)||f.width<1||f.height<1)throw Error('파일 규격 또는 이름 확인 필요');if(m.platform==='adobe'&&(f.name.length>30||(f.width*f.height<(photo?4000000:5000000)||f.width*f.height>100000000)))throw Error('Adobe 출력 규격 미충족');if(hashes.has(f.sha256))throw Error('동일한 이미지가 이번 작업에 두 번 포함되어 있습니다: '+f.name);hashes.add(f.sha256);seen.add(f.name.toLowerCase());total+=f.size;}if(total>MAX_TOTAL)throw Error('1GB 이하 단위로 나눠 주세요.');if(expectedCSV(m)!==m.csv)throw Error('CSV 파일명·제목·키워드가 이미지 목록과 일치하지 않습니다.');return total;}
function bytes(s){if(typeof s!=='string'||s.length>Math.ceil(CHUNK/3)*4+4)throw Error('파일 조각이 너무 큼');const b=atob(s);return Uint8Array.from(b,c=>c.charCodeAt(0));}
const partRange=(job,index)=>IDBKeyRange.bound([job,index,0],[job,index,Number.MAX_SAFE_INTEGER]);
async function readParts(job,index){return transact(['parts'],'readonly',t=>req(t.objectStore('parts').getAll(partRange(job,index))));}
async function external(msg,sender){
 if(origin(sender.url)!==SOURCE||!sender.tab?.id)throw Error('일러컷 사이트에서만 전달 가능');
 if(msg.type==='ping')return {ok:true,metadataLanguage:true,stockPhoto:true};
 if(msg.type==='begin'){const m=msg.manifest,total=validateManifest(m);if(await readJob(m.id))throw Error('이미 존재하는 작업');const job={...m,language:m.language||(m.platform==='miri'?'ko':'en'),total,sourceTab:sender.tab.id,status:'staging',received:m.files.map(()=>0),createdAt:Date.now()};await putJob(job);return {ok:true};}
 const j=await readJob(msg.id);if(!j||j.sourceTab!==sender.tab.id||j.status!=='staging')throw Error('작업 상태 확인 필요');
 if(msg.type==='part'){const i=msg.index,off=msg.offset,data=bytes(msg.base64);if(!Number.isSafeInteger(i)||!j.files[i]||off!==j.received[i]||data.length<1||data.length>CHUNK||off+data.length>j.files[i].size)throw Error('파일 조각 순서 또는 크기 오류');
 await transact(['jobs','parts'],'readwrite',async t=>{const jobs=t.objectStore('jobs'),fresh=await req(jobs.get(j.id));if(fresh.status!=='staging'||fresh.received[i]!==off)throw Error('중복 또는 잘못된 파일 조각');await req(t.objectStore('parts').put({job:j.id,index:i,offset:off,data}));fresh.received[i]+=data.length;await req(jobs.put(fresh));});return {ok:true};}
 if(msg.type==='complete'){for(let i=0;i<j.files.length;i++){const f=j.files[i];if(j.received[i]!==f.size)throw Error('파일 전송 누락: '+f.name);const parts=await readParts(j.id,i),buffer=new Uint8Array(f.size);let off=0;for(const p of parts){if(p.offset!==off)throw Error('파일 조각 누락: '+f.name);buffer.set(p.data,off);off+=p.data.length;}if(off!==f.size||await hash(buffer)!==f.sha256)throw Error('파일 무결성 불일치: '+f.name);if(j.contentKind==='photo'&&(buffer[0]!==255||buffer[1]!==216))throw Error('JPEG 파일 형식 불일치: '+f.name);}
 j.status='ready';await putJob(j);await chrome.tabs.create({url:chrome.runtime.getURL('review.html?id='+encodeURIComponent(j.id))});return {ok:true};}
 throw Error('지원하지 않는 작업');
}
function checkReview(sender){return sender.url?.startsWith(chrome.runtime.getURL('review.html'));}
async function checkAdobeJob(j){
 if(j.platform!=='adobe'||!j.imagesSent||!Number.isSafeInteger(j.adobeBaseline))throw Error('이번 작업의 Adobe 초기 개수를 확인할 수 없습니다. 기존 작업은 사이트에서 직접 확인하세요.');
 const tab=await chrome.tabs.get(j.destinationTab);
 if(origin(tab.url)!==origin(PORTALS.adobe))throw Error('Adobe 업로드 탭을 확인하세요.');
 const r=await chrome.tabs.sendMessage(j.destinationTab,{type:'stock-bridge-deliver',id:j.id,platform:'adobe',phase:'verify'});
 if(!r?.ok)throw Error(r?.error||'Adobe 목록 확인 실패');
 const st=r.status,expected=j.adobeBaseline+j.files.length;
 return {...st,expected,verified:!st.uploading&&st.count===expected&&st.unique===expected&&st.repeated===0};
}

async function internal(msg,sender){
 const j=await readJob(msg.id);if(!j)throw Error('작업을 찾을 수 없음');
 if(checkReview(sender)){
   if(msg.type==='inspect')return {ok:true,job:j};
   if(msg.type==='openPortal'){if(j.status==='staging')throw Error('파일 전달 미완료');const tab=await chrome.tabs.create({url:PORTALS[j.platform]});j.destinationTab=tab.id;await putJob(j);return {ok:true,tab:tab.id};}
   if(msg.type==='verifyAdobe'){
     const st=await checkAdobeJob(j);
     if(st.verified&&!j.imagesVerified){j.imagesVerified=true;await putJob(j);}
     return {ok:true,status:st};
   }
   if(msg.type==='refreshAdobe'){
     const st=await checkAdobeJob(j);
     if(st.uploading||st.count!==st.expected||st.unique!==st.expected||!st.repeated)throw Error('업로드 중 또는 등록 수 불일치 상태에서는 새로고침하지 않습니다.');
     await chrome.tabs.reload(j.destinationTab);
     return {ok:true};
   }
   if(msg.type==='send'){if(j.phase)throw Error('이미 전송 중입니다.');if(j.status==='staging'||!j.destinationTab)throw Error('먼저 플랫폼 페이지를 열어 주세요.');if(msg.phase!=='images'&&msg.phase!=='csv')throw Error('알 수 없는 전달 방식');if(msg.phase==='images'&&j.imagesSent)throw Error('이미 이미지 전달함. 중복 업로드 방지를 위해 사이트에서 확인하세요.');if(j.uncertainPhase===msg.phase)throw Error('이전 전달 결과를 확인할 수 없습니다. 사이트에서 중복 여부를 확인한 뒤 새 작업으로 진행하세요.');if(msg.phase==='csv'&&!j.imagesSent)throw Error('이미지를 먼저 전달하세요.');if(msg.phase==='csv'&&j.csvSent)throw Error('이미 CSV를 전달했습니다. 사이트에서 확인하세요.');if(msg.phase==='csv'&&j.platform==='adobe'&&Number.isSafeInteger(j.adobeBaseline)&&!(await checkAdobeJob(j)).verified)throw Error('등록 개수 또는 중복 표시 확인이 끝나지 않았습니다.');const tab=await chrome.tabs.get(j.destinationTab);if(origin(tab.url)!==origin(PORTALS[j.platform]))throw Error('올바른 로그인·업로드 페이지가 필요합니다.');await transact(['jobs'],'readwrite',async t=>{const jobs=t.objectStore('jobs'),fresh=await req(jobs.get(j.id));if(fresh.phase||fresh.uncertainPhase===msg.phase||fresh[msg.phase==='images'?'imagesSent':'csvSent'])throw Error('이미 진행했거나 처리 중인 전송입니다.');fresh.phase=msg.phase;fresh.uncertainPhase=msg.phase;await req(jobs.put(fresh));});
   try{const r=await chrome.tabs.sendMessage(j.destinationTab,{type:'stock-bridge-deliver',id:j.id,platform:j.platform,phase:msg.phase,language:j.language,contentKind:j.contentKind,files:j.files,csv:msg.phase==='csv'?j.csv:undefined});if(!r?.ok){if(r?.safeToRetry){const x=await readJob(j.id);x.uncertainPhase=null;await putJob(x);}throw Error(r?.error||'플랫폼 화면 응답 없음');}const latest=await readJob(j.id);latest[msg.phase==='images'?'imagesSent':'csvSent']=true;if(msg.phase==='images'&&j.platform==='adobe')latest.adobeBaseline=r.baseline;latest.phase=null;latest.uncertainPhase=null;await putJob(latest);return r;}catch(e){const latest=await readJob(j.id);latest.phase=null;await putJob(latest);throw e;}}
   if(msg.type==='clear'){if(j.phase)throw Error('전송 중에는 비울 수 없습니다.');await transact(['jobs','parts'],'readwrite',async t=>{for(let i=0;i<j.files.length;i++)await req(t.objectStore('parts').delete(partRange(j.id,i)));await req(t.objectStore('jobs').delete(j.id));});return {ok:true};}
 }
 if(msg.type==='readPart'&&sender.tab?.id===j.destinationTab&&origin(sender.url)===origin(PORTALS[j.platform])&&j.phase==='images'){
 const p=await transact(['parts'],'readonly',t=>req(t.objectStore('parts').get([j.id,msg.index,msg.offset])));if(!p)throw Error('파일 조각 누락');let raw='';for(let i=0;i<p.data.length;i+=8192)raw+=String.fromCharCode(...p.data.subarray(i,i+8192));return {ok:true,base64:btoa(raw)};
 }
 throw Error('권한 없는 요청');
}
const respond=fn=>(msg,sender,sendResponse)=>{Promise.resolve().then(()=>fn(msg,sender)).then(sendResponse,e=>sendResponse({ok:false,error:e.message}));return true;};
chrome.runtime.onMessageExternal.addListener(respond(external));chrome.runtime.onMessage.addListener(respond(internal));
