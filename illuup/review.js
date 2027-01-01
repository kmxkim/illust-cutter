'use strict';
const id=new URLSearchParams(location.search).get('id'),$=id=>document.getElementById(id);
const call=msg=>new Promise((ok,no)=>chrome.runtime.sendMessage({...msg,id},r=>{if(chrome.runtime.lastError)no(Error(chrome.runtime.lastError.message));else if(!r?.ok)no(Error(r?.error||'응답 없음'));else ok(r);}));
let job,busy=false;
function refresh(){return call({type:'inspect'}).then(({job:j})=>{job=j;$('platform').textContent=j.platform==='miri'?'미리캔버스 DesignHub':'Adobe Stock';$('count').textContent=(j.platform==='adobe'?'메타데이터 '+(j.language==='ko'?'한국어':'English')+' · ':'')+j.files.length+'개 · '+(j.total/1048576).toFixed(0)+'MB · '+(j.imagesSent?(j.contentKind==='photo'?'JPEG':'PNG')+' 전달 완료':(j.contentKind==='photo'?'JPEG':'PNG')+' 전달 전')+' · '+(j.csvSent?'CSV 전달 완료':'CSV 전달 전');$('files').replaceChildren(...j.files.map(f=>{const li=document.createElement('li');li.textContent=f.name+' · '+f.width+'×'+f.height+' · '+f.title;return li;}));$('images').textContent=j.platform==='adobe'?'② '+(j.contentKind==='photo'?'JPEG':'PNG')+'·CSV 자동 전달':'② PNG 전달';$('images').disabled=busy||!j.destinationTab||j.imagesSent;$('csv').textContent=j.platform==='adobe'?'③ 자동 이어가기':'③ CSV 전달';$('csv').disabled=busy||!j.imagesSent||j.csvSent;$('open').disabled=busy;$('clear').disabled=busy;});}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const r=await fn();$('status').textContent=r.notice||'완료. 지정한 플랫폼 탭을 확인하세요.';}catch(e){$('status').textContent='중단: '+e.message;}finally{busy=false;await refresh().catch(e=>{$('status').textContent=e.message;});}}
$('open').onclick=()=>run(()=>call({type:'openPortal'}));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function finishAdobe(){
 let refreshed=false;
 const deadline=Date.now()+30*60*1000;
 while(Date.now()<deadline){
   let st;
   try{({status:st}=await call({type:'verifyAdobe'}));}
   catch(e){if(!refreshed)throw e;await pause(3000);continue;}
   if(st.verified){$('status').textContent='✓ 실제 등록 '+st.count+'개 확인 · CSV 전달 중';return call({type:'send',phase:'csv'});}
   if(!st.uploading&&st.count===st.expected&&st.unique===st.expected&&st.repeated>0&&!refreshed){
     $('status').textContent='✓ 실제 '+st.unique+'개 · Adobe 화면 중복 표시 정리 중';
     await call({type:'refreshAdobe'});refreshed=true;await pause(3000);continue;
   }
   $('status').textContent='Adobe 등록 '+(st.count===null?'확인 중':st.count)+'/'+st.expected+' · 고유 '+st.unique+'개'+(st.remaining!==null?' · '+st.remaining+'개 업로드 남음':'')+(st.repeated?' · 화면 중복 표시 '+st.repeated+'개':'');
   if(!st.uploading&&st.count!==null&&st.count>st.expected)throw Error('예상보다 많은 파일이 등록되었습니다. 중복 여부를 확인하세요.');
   await pause(4000);
 }
 throw Error('등록 완료를 확인하지 못했습니다. Adobe 상태 확인 후 자동 이어가기를 눌러 주세요. 이미지는 다시 전달하지 않습니다.');
}
$('images').onclick=()=>{
 const adobe=job.platform==='adobe';
 if(confirm(job.files.length+'개 '+(job.contentKind==='photo'?'JPEG':'PNG')+'를 현재 로그인한 '+$('platform').textContent+'에 업로드할까요?'+(adobe?' 등록 완료 및 고유 파일 수를 확인한 뒤 화면 중복 표시가 있으면 한 번 새로고침하고 CSV도 자동 전달합니다. 최종 심사 제출은 하지 않습니다.':'')))
   run(async()=>{const r=await call({type:'send',phase:'images'});if(!adobe)return r;return finishAdobe();});
};
$('csv').onclick=()=>{
 const automatic=job.platform==='adobe'&&Number.isSafeInteger(job.adobeBaseline);
 if(confirm(automatic?'이미 전달한 이미지의 등록 상태를 다시 확인한 뒤 CSV를 전달합니다. 이미지는 재전송하지 않습니다.':'사이트에서 이번 작업의 파일이 모두 업로드되었음을 확인했나요? '+(job.platform==='adobe'?'Adobe의 제목·키워드 언어를 '+(job.language==='ko'?'한국어':'English')+'로 맞춰 주세요. ':'')+'이 CSV를 현재 계정에 전달합니다.'))
   run(()=>automatic?finishAdobe():call({type:'send',phase:'csv'}));
};
$('clear').onclick=async()=>{if(!confirm('이 업로드 작업의 로컬 캐시만 삭제할까요? 플랫폼에 등록된 파일에는 영향이 없습니다.'))return;try{await call({type:'clear'});document.querySelectorAll('button').forEach(b=>b.disabled=true);$('status').textContent='작업 캐시 삭제 완료';}catch(e){$('status').textContent=e.message;}};
refresh().catch(e=>{$('status').textContent=e.message;document.querySelectorAll('button').forEach(b=>b.disabled=true);});
