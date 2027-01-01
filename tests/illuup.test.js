'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
function source(name){return fs.readFileSync('illuup/'+name,'utf8');}
const ids=[];
for(let i=1;i<=72;i++)ids.push(i);
const imgs=ids.concat(ids,ids,ids.slice(0,30)).map(id=>({getAttribute:()=>'/jpg/220_F_'+id+'_test.jpg'}));
const portal=vm.createContext({console,location:{origin:'https://contributor.stock.adobe.com',pathname:'/kr/uploads'},document:{body:{innerText:'파일 유형: 전체 (72)'},querySelectorAll:()=>imgs},chrome:{runtime:{onMessage:{addListener:()=>{}}}},DataTransfer:class{constructor(){this.files=[];this.items={add:x=>this.files.push(x)};}},Event:class{constructor(type){this.type=type;}}});
vm.runInContext(source('portal.js'),portal);
let status=vm.runInContext('adobeStatus()',portal);
assert.equal(status.count,72);assert.equal(status.unique,72);assert.equal(status.repeated,174);assert.equal(status.uploading,false);
portal.document.body.innerText='업로드를 진행 중입니다. 11개 업로드 남음... 파일 유형: 전체 (61)';
status=vm.runInContext('adobeStatus()',portal);assert.equal(status.uploading,true);assert.equal(status.remaining,11);
const events=[];portal.input={files:[],dispatchEvent:e=>events.push(e.type)};
vm.runInContext("attachFiles(input,[{name:'a.png'},{name:'b.png'}],'adobe')",portal);
assert.deepEqual(events,['change']);assert.equal(portal.input.files.length,2);
assert.throws(()=>vm.runInContext("attachFiles(input,[{name:'a.png'}],'adobe')",portal),/이미 선택된 파일/);
console.log('PASS: 246 displayed -> 72 unique, active queue detection, single Adobe change event, duplicate dispatch guard');

const calls=[],fields=new Map();
const button=()=>({textContent:'',disabled:false,replaceChildren(){},appendChild(){}});
const job={platform:'adobe',language:'ko',files:[{name:'a.png',width:4000,height:4000,title:'제목'}],total:1024,destinationTab:1};
let checks=0;
const review=vm.createContext({URLSearchParams,location:{search:'?id=job'},confirm:()=>true,setTimeout:fn=>queueMicrotask(fn),document:{getElementById(id){if(!fields.has(id))fields.set(id,button());return fields.get(id);},querySelectorAll(){return [...fields.values()];},createElement:button},chrome:{runtime:{sendMessage(m,cb){
 calls.push(m.type+(m.phase?':'+m.phase:''));
 if(m.type==='inspect')return cb({ok:true,job});
 if(m.type==='send'&&m.phase==='images'){job.imagesSent=true;job.adobeBaseline=0;return cb({ok:true});}
 if(m.type==='verifyAdobe'){checks++;return cb({ok:true,status:checks===1?{count:0,expected:1,unique:0,repeated:0,remaining:1,uploading:true,verified:false}:checks===2?{count:1,expected:1,unique:1,repeated:2,uploading:false,verified:false}:{count:1,expected:1,unique:1,repeated:0,uploading:false,verified:true}});}
 if(m.type==='refreshAdobe')return cb({ok:true});
 if(m.type==='send'&&m.phase==='csv'){job.csvSent=true;return cb({ok:true,notice:'CSV 전달 완료'});}
 throw Error('unexpected '+m.type);
}}}});
vm.runInContext(source('review.js'),review);
(async()=>{await new Promise(resolve=>setImmediate(resolve));fields.get('images').onclick();await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(calls,['inspect','send:images','verifyAdobe','verifyAdobe','refreshAdobe','verifyAdobe','send:csv','inspect']);assert.equal(job.csvSent,true);assert.equal(fields.get('images').disabled,true);console.log('PASS: send PNG once, wait for upload, refresh duplicate display once, then CSV once');})().catch(e=>{console.error(e);process.exitCode=1;});
const worker=vm.createContext({console,chrome:{runtime:{onMessageExternal:{addListener(){}},onMessage:{addListener(){}}}}});
vm.runInContext(source('worker.js'),worker);
const photoManifest={version:1,id:'00000000-0000-4000-8000-000000000001',platform:'adobe',language:'ko',contentKind:'photo',files:[{name:'test-photo.jpg',width:2400,height:1800,size:1234,sha256:'a'.repeat(64),title:'파란색 사진',keywords:['사진','파랑','배경','색상','테스트']}]};
worker.manifest=photoManifest;
photoManifest.csv=vm.runInContext('expectedCSV(manifest)',worker);
assert.equal(vm.runInContext('validateManifest(manifest)',worker),1234);
worker.manifest={...photoManifest,platform:'miri'};
assert.throws(()=>vm.runInContext('validateManifest(manifest)',worker),/콘텐츠 유형/);
worker.manifest={...photoManifest,files:[{...photoManifest.files[0],width:100,height:100}]};
assert.throws(()=>vm.runInContext('validateManifest(manifest)',worker),/Adobe 출력 규격/);
console.log('PASS: Adobe JPEG manifest accepted at 4.32MP, Miri JPEG and tiny photo blocked');
