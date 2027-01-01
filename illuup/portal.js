'use strict';
const CHUNK=512*1024;
const send=msg=>new Promise((ok,no)=>chrome.runtime.sendMessage(msg,r=>{if(chrome.runtime.lastError)no(Error(chrome.runtime.lastError.message));else if(!r?.ok)no(Error(r?.error||'전송 실패'));else ok(r);}));
function uniqueInputs(selector){const list=Array.from(document.querySelectorAll(selector)).filter(e=>!e.disabled);if(list.length!==1)throw Error('업로드 입력란을 하나로 확인할 수 없어 중단했습니다.');return list[0];}
function attachFiles(input,files,platform){if(input.files?.length)throw Error('이미 선택된 파일이 있습니다. 기존 업로드를 확인해 주세요.');const dt=new DataTransfer();for(const f of files)dt.items.add(f);input.files=dt.files;if(platform!=='adobe')input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
async function waitForInput(selector){for(let i=0;i<40;i++){const list=document.querySelectorAll(selector);if(list.length===1&&!list[0].disabled)return list[0];await new Promise(r=>setTimeout(r,250));}throw Error('CSV 입력란 확인 실패. 사이트에서 CSV 창을 열어 주세요.');}
function adobeStatus(){
 const text=document.body.innerText;
 const countText=text.match(/파일 유형:\s*전체\s*\(([\d,]+)\)/)||text.match(/File type:\s*All\s*\(([\d,]+)\)/i);
 const remainingText=text.match(/([\d,]+)개 업로드 남음/)||text.match(/([\d,]+) uploads? remaining/i);
 const ids=[...document.querySelectorAll('img[alt="thumbnail"]')].map(x=>x.getAttribute('src')?.match(/_F_(\d+)_/)?.[1]).filter(Boolean);
 let count=countText?Number(countText[1].replaceAll(',','')):null;
 if(count===null&&ids.length===0&&/판매를 개시하려면 파일을 업로드|Upload files to start selling/i.test(text))count=0;
 return {count,remaining:remainingText?Number(remainingText[1].replaceAll(',','')):null,uploading:!!remainingText||/업로드를 진행 중입니다|Upload in progress|Uploading files/i.test(text),unique:new Set(ids).size,repeated:ids.length-new Set(ids).size};
}
async function findAdobeInput(selector){
 if(!document.querySelector(selector)){
   const btns=[...document.querySelectorAll('button')].filter(b=>!b.disabled&&['업로드','Upload'].includes(b.textContent.trim()));
   if(btns.length!==1)throw Error('Adobe 업로드 창을 먼저 열어 주세요.');
   btns[0].click();
 }
 return waitForInput(selector);
}
let dispatched=false,handling=false;

async function deliver(m){
 dispatched=false;
 const target=m.platform==='miri'?'https://designhub.miricanvas.com':'https://contributor.stock.adobe.com';if(location.origin!==target)throw Error('플랫폼 주소 불일치');
 if(m.phase==='verify'&&m.platform==='adobe')return {ok:true,status:adobeStatus()};
 if(m.phase==='images'){
   let input,baseline=null;
   if(m.platform==='miri'){if(!/\/element\/upload\/?$/.test(location.pathname)||!document.body.innerText.includes('단일 요소 업로드'))throw Error('미리캔버스 단일 요소 업로드 화면을 열어 주세요.');input=uniqueInputs('input[type="file"][multiple]');}
   else{const st=adobeStatus();if(st.uploading)throw Error('Adobe에서 현재 업로드가 진행 중입니다. 완료 후 다시 확인하세요.');input=await findAdobeInput('input[type="file"][multiple][accept*="png" i],input[type="file"][multiple][accept*="image" i]');const opened=adobeStatus();if(opened.uploading||opened.count===null)throw Error('Adobe 신규 목록에서 파일 유형 전체를 선택해 주세요.');baseline=opened.count;}
   const files=[];for(let i=0;i<m.files.length;i++){const f=m.files[i],parts=[];for(let offset=0;offset<f.size;offset+=CHUNK){const r=await send({type:'readPart',id:m.id,index:i,offset});parts.push(Uint8Array.from(atob(r.base64),c=>c.charCodeAt(0)));}const file=new File(parts,f.name,{type:m.contentKind==='photo'?'image/jpeg':'image/png'});if(file.size!==f.size)throw Error('파일 크기 불일치: '+f.name);files.push(file);}
   if(!input.isConnected||input.files?.length)throw Error('업로드 입력란이 변경되었습니다. 다시 확인하세요.');
   if(m.platform==='adobe'){const current=adobeStatus();if(current.uploading||current.count!==baseline)throw Error('다른 업로드 작업이 시작됐습니다. 기존 작업 확인 후 다시 진행하세요.');}
   dispatched=true;attachFiles(input,files,m.platform);return {ok:true,baseline,notice:files.length+'개 '+(m.contentKind==='photo'?'JPEG':'PNG')+' 전달 · 사이트 등록 완료 확인 중'};
 }
 if(m.phase==='csv'){
   if(m.platform==='miri'&&!/\/element\/to-do\/?$/.test(location.pathname))throw Error('파일 업로드 완료 후 제출 예정 화면을 열어 주세요.');
   if(m.platform==='adobe'){const selectors=[...document.querySelectorAll('button[aria-label], [role="combobox"]')].filter(e=>/제목 및 키워드 언어|Title and keyword language/i.test(e.getAttribute('aria-label')||''));if(selectors.length===1){const value=selectors[0].innerText;if(m.language==='ko'&&/English/i.test(value)||m.language==='en'&&/한국/i.test(value))throw Error('Adobe 제목·키워드 언어를 '+(m.language==='ko'?'한국어':'English')+'로 맞춰 주세요.');}}
   let selector='input[type="file"][accept*="csv" i]';
   if(!document.querySelector(selector)){const btns=[...document.querySelectorAll('button')].filter(b=>!b.disabled&&['CSV 업로드','Upload CSV'].includes(b.textContent.trim()));if(btns.length!==1)throw Error('CSV 업로드 버튼을 하나로 확인할 수 없습니다.');btns[0].click();}
   const input=await waitForInput(selector);dispatched=true;attachFiles(input,[new File([m.csv],m.platform==='miri'?'MiriCanvas_metadata_UTF8.csv':'AdobeStock_metadata_UTF8.csv',{type:'text/csv;charset=utf-8'})],m.platform);
   return {ok:true,notice:'CSV 파일을 전달했습니다. 사이트의 등록 결과를 확인하고, AI 제작 여부 등 필수 선언을 검토한 후 최종 심사를 제출하세요.'};
 }
 throw Error('지원하지 않는 전송');
}
chrome.runtime.onMessage.addListener((m,s,r)=>{if(m.type!=='stock-bridge-deliver'||s.id!==chrome.runtime.id)return;if(handling){r({ok:false,error:'현재 작업을 처리 중입니다.',safeToRetry:false});return;}handling=true;deliver(m).then(r,e=>r({ok:false,error:e.message,safeToRetry:!dispatched})).finally(()=>{handling=false;});return true;});
