const assert = require('node:assert/strict');
const {apply,sampleBackground}=require('../background.js');
const w=100,h=100;
function fixture(bg=[255,255,255]) {
 const data=new Uint8ClampedArray(w*h*4);
 function set(x,y,c,a=255){data.set([...c,a],(y*w+x)*4);}
 function rect(x1,y1,x2,y2,c,a=255){for(let y=y1;y<y2;y++)for(let x=x1;x<x2;x++)set(x,y,c,a);}
 rect(0,0,w,h,bg);
 return {data,set,rect};
}
const alpha=(r,x,y)=>r.data[(y*w+x)*4+3];
const opts={tolerance:32,feather:14,holeMode:'auto'};
{
 const f=fixture();f.rect(15,15,85,85,[220,22,22]);
 f.rect(22,22,45,43,[255,255,255]); // open white loop
 f.rect(48,48,78,77,[249,244,225]); // cream paint
 f.rect(57,57,66,65,[251,249,244]); // pale white highlight
 const r=apply(f.data,w,h,opts);
 assert.equal(alpha(r,0,0),0);assert.equal(alpha(r,32,30),0);
 assert.equal(alpha(r,60,60),255);assert.equal(alpha(r,72,72),255);
 assert.equal(alpha(r,17,17),255);assert(r.holesRemoved>0);
 const protectedMask=apply(f.data,w,h,{...opts,holeMode:'protect'});
 assert.equal(alpha(protectedMask,32,30),255);
 const rid=r.labels[30*w+32];
 const manual=apply(f.data,w,h,{...opts,overrides:{[rid]:'keep'}});
 assert.equal(alpha(manual,32,30),255);
}
{
 const f=fixture([26,125,255]);f.rect(20,20,80,80,[255,255,255]);f.rect(45,45,60,60,[26,125,255]);
 const r=apply(f.data,w,h,opts);
 assert.deepEqual(sampleBackground(f.data,w,h),[26,125,255]);assert.equal(alpha(r,0,0),0);
 assert.equal(alpha(r,35,35),255);assert.equal(alpha(r,50,50),0);
}
{
 const f=fixture();f.rect(0,0,w,h,[0,0,0],0);f.rect(20,20,80,80,[255,255,255]);f.rect(35,35,65,65,[200,20,20]);
 const r=apply(f.data,w,h,opts);
 assert(r.alreadyTransparent);assert.equal(alpha(r,24,24),255);assert.equal(alpha(r,0,0),0);
}
console.log('PASS: paper/white paint, pure holes, conservative mode, override, key color, existing alpha');
{
 const f=fixture();f.rect(25,25,75,75,[190,60,80]);f.rect(32,30,55,45,[185,185,186]); // gray artwork
 f.rect(17,17,83,19,[201,201,201]);f.rect(17,81,83,83,[201,201,201]);
 f.rect(17,19,19,81,[201,201,201]);f.rect(81,19,83,81,[201,201,201]);
 const r=apply(f.data,w,h,{...opts,removeCutline:true});
 assert.equal(r.cutlines,1);assert.equal(alpha(r,18,50),0);assert.equal(alpha(r,23,50),0);assert.equal(alpha(r,40,38),255);
 const unchanged=apply(f.data,w,h,{...opts,removeCutline:false});assert.equal(unchanged.cutlines,0);
 assert.equal(alpha(unchanged,18,50),255);
}
{
 const f=fixture();f.rect(20,20,80,80,[190,190,190]);f.rect(35,35,65,65,[100,100,100]);
 const r=apply(f.data,w,h,{...opts,removeCutline:true}); assert.equal(r.cutlines,0);assert.equal(alpha(r,21,21),255);
}
console.log('PASS: detached sticker contour, white band, gray subject preservation, per-item opt-out');
