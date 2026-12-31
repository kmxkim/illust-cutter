'use strict';
const CHUNK=512*1024;
const send=msg=>new Promise((ok,no)=>chrome.runtime.sendMessage(msg,r=>{if(chrome.runtime.lastError)no(Error(chrome.runtime.lastError.message));else if(!r?.ok)no(Error(r?.error||'전송 실패'));else ok(r);}));
function uniqueInputs(selector){const list=Array.from(document.querySelectorAll(selector)).filter(e=>!e.disabled);if(list.length!==1)throw Error('업로드 입력란을 하나로 확인할 수 없어 중단했습니다.');return list[0];}
function attachFiles(input,files){if(input.files?.length)throw Error('이미 선택된 파일이 있습니다. 기존 업로드를 확인해 주세요.');const dt=new DataTransfer();for(const f of files)dt.items.add(f);input.files=dt.files;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
async function waitForInput(selector){for(let i=0;i<40;i++){const list=document.querySelectorAll(selector);if(list.length===1&&!list[0].disabled)return list[0];await new Promise(r=>setTimeout(r,250));}throw Error('CSV 입력란 확인 실패. 사이트에서 CSV 창을 열어 주세요.');}
let dispatched=false;
async function deliver(m){
 dispatched=false;
 const target=m.platform==='miri'?'https://designhub.miricanvas.com':'https://contributor.stock.adobe.com';if(location.origin!==target)throw Error('플랫폼 주소 불일치');
 if(m.phase==='images'){
   let input;
   if(m.platform==='miri'){if(!/\/element\/upload\/?$/.test(location.pathname)||!document.body.innerText.includes('단일 요소 업로드'))throw Error('미리캔버스 단일 요소 업로드 화면을 열어 주세요.');input=uniqueInputs('input[type="file"][multiple]');}
   else{if(!/업로드|Upload/i.test(document.body.innerText))throw Error('Adobe Stock 업로드 창을 열어 주세요.');input=uniqueInputs('input[type="file"][multiple][accept*="png" i],input[type="file"][multiple][accept*="image" i]');}
   const files=[];for(let i=0;i<m.files.length;i++){const f=m.files[i],parts=[];for(let offset=0;offset<f.size;offset+=CHUNK){const r=await send({type:'readPart',id:m.id,index:i,offset});parts.push(Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0)));}const file=new File(parts,f.name,{type:'image/png'});if(file.size!==f.size)throw Error('파일 크기 불일치: '+f.name);files.push(file);}
   dispatched=true;attachFiles(input,files);return {ok:true,notice:files.length+'개 PNG를 플랫폼 업로드 입력란에 전달했습니다. 업로드 성공 여부는 사이트에서 확인하세요.'};
 }
 if(m.phase==='csv'){
   if(m.platform==='miri'&&!/\/element\/to-do\/?$/.test(location.pathname))throw Error('파일 업로드 완료 후 제출 예정 화면을 열어 주세요.');
   let selector='input[type="file"][accept*=".csv" i]';
   if(m.platform==='miri'&&!document.querySelector(selector)){const btns=[...document.querySelectorAll('button')].filter(b=>!b.disabled&&b.textContent.trim()==='CSV 업로드');if(btns.length!==1)throw Error('CSV 업로드 버튼을 하나로 확인할 수 없습니다.');btns[0].click();}
   const input=await waitForInput(selector);dispatched=true;attachFiles(input,[new File([m.csv],m.platform==='miri'?'MiriCanvas_metadata_UTF8.csv':'AdobeStock_metadata_UTF8.csv',{type:'text/csv;charset=utf-8'})]);
   return {ok:true,notice:'CSV 파일을 전달했습니다. 사이트의 등록 결과를 확인하고, AI 제작 여부 등 필수 선언을 검토한 후 최종 심사를 제출하세요.'};
 }
 throw Error('지원하지 않는 전송');
}
chrome.runtime.onMessage.addListener((m,s,r)=>{if(m.type!=='stock-bridge-deliver'||s.id!==chrome.runtime.id)return;deliver(m).then(r,e=>r({ok:false,error:e.message,safeToRetry:!dispatched}));return true;});
