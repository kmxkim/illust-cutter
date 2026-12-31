'use strict';
const id=new URLSearchParams(location.search).get('id'),$=id=>document.getElementById(id);
const call=msg=>new Promise((ok,no)=>chrome.runtime.sendMessage({...msg,id},r=>{if(chrome.runtime.lastError)no(Error(chrome.runtime.lastError.message));else if(!r?.ok)no(Error(r?.error||'응답 없음'));else ok(r);}));
let job,busy=false;
function refresh(){return call({type:'inspect'}).then(({job:j})=>{job=j;$('platform').textContent=j.platform==='miri'?'미리캔버스 DesignHub':'Adobe Stock';$('count').textContent=j.files.length+'개 · '+(j.total/1048576).toFixed(0)+'MB · '+(j.imagesSent?'PNG 전달 완료':'PNG 전달 전')+' · '+(j.csvSent?'CSV 전달 완료':'CSV 전달 전');$('files').replaceChildren(...j.files.map(f=>{const li=document.createElement('li');li.textContent=f.name+' · '+f.width+'×'+f.height+' · '+f.title;return li;}));$('images').disabled=busy||!j.destinationTab||j.imagesSent;$('csv').disabled=busy||!j.imagesSent||j.csvSent;$('open').disabled=busy;$('clear').disabled=busy;});}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const r=await fn();$('status').textContent=r.notice||'완료. 지정한 플랫폼 탭을 확인하세요.';}catch(e){$('status').textContent='중단: '+e.message;}finally{busy=false;await refresh().catch(e=>{$('status').textContent=e.message;});}}
$('open').onclick=()=>run(()=>call({type:'openPortal'}));
$('images').onclick=()=>{if(confirm(job.files.length+'개 PNG를 현재 로그인한 '+$('platform').textContent+'에 업로드할까요?'))run(()=>call({type:'send',phase:'images'}));};
$('csv').onclick=()=>{if(confirm('사이트에서 이번 작업의 파일이 모두 업로드되었음을 확인했나요? 이 CSV를 현재 계정에 전달합니다.'))run(()=>call({type:'send',phase:'csv'}));};
$('clear').onclick=async()=>{if(!confirm('이 업로드 작업의 로컬 캐시만 삭제할까요? 플랫폼에 등록된 파일에는 영향이 없습니다.'))return;try{await call({type:'clear'});document.querySelectorAll('button').forEach(b=>b.disabled=true);$('status').textContent='작업 캐시 삭제 완료';}catch(e){$('status').textContent=e.message;}};
refresh().catch(e=>{$('status').textContent=e.message;document.querySelectorAll('button').forEach(b=>b.disabled=true);});
