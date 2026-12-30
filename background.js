/* Conservative, local-only background masking for stock illustration.
 * No ML/API calls. Region toggles are deterministic for a given source cell. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IllustMask = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function sampleBackground(data, w, h) {
    const samples = [], step = Math.max(1, Math.floor(Math.max(w, h) / 180));
    const add = (x, y) => {
      const i = (y * w + x) * 4;
      if (data[i + 3] >= 220) samples.push([data[i], data[i + 1], data[i + 2]]);
    };
    for (let x = 0; x < w; x += step) { add(x, 0); if (h > 1) add(x, h - 1); }
    for (let y = 1; y < h - 1; y += step) { add(0, y); if (w > 1) add(w - 1, y); }
    if (!samples.length) return [255, 255, 255];
    const buckets = new Map();
    for (const s of samples) {
      const key = (s[0] >> 4) * 256 + (s[1] >> 4) * 16 + (s[2] >> 4);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(s);
    }
    const dominant = [...buckets.values()].sort((a, b) => b.length - a.length)[0];
    return [0, 1, 2].map(c => dominant.map(s => s[c]).sort((a,b)=>a-b)[Math.floor(dominant.length/2)]);
  }
  function morph(src, w, h, radius, max) {
    if (!radius) return src.slice();
    const tmp = new Uint8Array(src.length), dst = new Uint8Array(src.length);
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      let v=max?0:255;
      for(let k=Math.max(0,x-radius);k<=Math.min(w-1,x+radius);k++) v=max?Math.max(v,src[y*w+k]):Math.min(v,src[y*w+k]);
      tmp[y*w+x]=v;
    }
    for (let y=0; y<h; y++) for (let x=0; x<w; x++) {
      let v=max?0:255;
      for(let k=Math.max(0,y-radius);k<=Math.min(h-1,y+radius);k++) v=max?Math.max(v,tmp[k*w+x]):Math.min(v,tmp[k*w+x]);
      dst[y*w+x]=v;
    }
    return dst;
  }
  function eachNeighbor(i,w,h,fn) {
    const x=i%w;
    if(x>0)fn(i-1); if(x<w-1)fn(i+1);
    if(i>=w)fn(i-w); if(i<(h-1)*w)fn(i+w);
  }
  function exteriorFlood(ink,w,h) {
    const n=w*h, dst=new Uint8Array(n), q=new Int32Array(n);
    let end=0, start=0;
    const visit=i=>{if(!ink[i]&&!dst[i]) {dst[i]=1;q[end++]=i;}};
    for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
    for(let y=1;y<h-1;y++){visit(y*w);visit(y*w+w-1);}
    while(start<end)eachNeighbor(q[start++],w,h,visit);
    return dst;
  }
  // Detect the light, thin, neutral-gray cut contour as a separate 8-connected
  // component around a substantially larger painted subject. Do not treat
  // neutral color alone as a cutline: gray hair, wool, and lettering are art.
  function removeStickerContour(data,w,h) {
    const background=sampleBackground(data,w,h);
    const [br,bg,bb]=background;
    const n=w*h, result={data,cutlines:0,contourPixels:0,background};
    if(Math.min(br,bg,bb)<238||Math.max(br,bg,bb)-Math.min(br,bg,bb)>18)return result;
    const ink=new Uint8Array(n),labels=new Int32Array(n),q=new Int32Array(n),parts=[null];
    let transparentEdge=0,edgeCount=0;
    for(let i=0;i<n;i++){
      const p=i*4;
      if(i<w||i>=n-w||i%w===0||i%w===w-1){edgeCount++;if(data[p+3]<=8)transparentEdge++;}
      ink[i]=data[p+3]>8&&Math.max(Math.abs(data[p]-br),Math.abs(data[p+1]-bg),Math.abs(data[p+2]-bb))>11?1:0;
    }
    if(transparentEdge>edgeCount*.55)return result;
    for(let i=0;i<n;i++){
      if(!ink[i]||labels[i])continue;
      const id=parts.length;
      let head=0,tail=0,neutral=0,strong=0,x0=w,y0=h,x1=0,y1=0;
      labels[i]=id;q[tail++]=i;
      while(head<tail){
        const j=q[head++],x=j%w,y=(j-x)/w,p=j*4;
        const lo=Math.min(data[p],data[p+1],data[p+2]),hi=Math.max(data[p],data[p+1],data[p+2]);
        if(hi-lo<=16&&lo>=145)neutral++;
        if(hi-lo>=18||lo<145)strong++;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          if(!(dx||dy)||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
          const k=(y+dy)*w+x+dx;
          if(ink[k]&&!labels[k]){labels[k]=id;q[tail++]=k;}
        }
      }
      parts.push({id,area:tail,neutral:neutral/tail,strong:strong/tail,
        box:[x0,y0,x1,y1],density:tail/((x1-x0+1)*(y1-y0+1))});
    }
    const minArea=Math.max(50,n*.00025);
    // The main artwork may itself be gray (hair or an entirely gray subject).
    // Size and solidity identify the subject independently of color.
    const art=parts.slice(1).filter(c=>c.area>=minArea&&c.density>.20)
      .sort((a,b)=>b.area-a.area)[0];
    if(!art||art.area<n*.025)return result;
    const [ax0,ay0,ax1,ay1]=art.box;
    const aw=ax1-ax0+1,ah=ay1-ay0+1;
    const nearNeutral=c=>c.neutral>=.92&&c.strong<=.045;
    const encloses=c => {
      const [x0,y0,x1,y1]=c.box;
      const sides=[x0<=ax0+2,y0<=ay0+2,x1>=ax1-2,y1>=ay1-2].filter(Boolean).length;
      return sides>=3 && x1-x0+1>=aw*.82 && y1-y0+1>=ah*.82 &&
        (x0<ax0-2||y0<ay0-2||x1>ax1+2||y1>ay1+2);
    };
    const rings=parts.slice(1).filter(c=>c.id!==art.id&&c.area>=minArea&&c.area<art.area*.27&&
      nearNeutral(c)&&c.density<=.14&&encloses(c));
    if(!rings.length)return result;
    const ids=new Set(rings.map(c=>c.id));
    // Cropped fragments of the same gray stroke may remain near the edge of
    // the split cell. Remove only detached, light neutral fragments outside the
    // main subject bounding rectangle, and only after confirming a real ring.
    for(const c of parts.slice(1)){
      if(c.id===art.id||ids.has(c.id)||!nearNeutral(c)||c.area>art.area*.08)continue;
      const [x0,y0,x1,y1]=c.box;
      if(x1<ax0-1||x0>ax1+1||y1<ay0-1||y0>ay1+1)ids.add(c.id);
    }
    const stroke=new Uint8Array(n),protectedInk=new Uint8Array(n);
    for(let i=0;i<n;i++){if(ids.has(labels[i]))stroke[i]=1;else if(ink[i])protectedInk[i]=1;}
    const expanded=morph(stroke,w,h,2,true),protect=morph(protectedInk,w,h,1,true);
    const out=new Uint8ClampedArray(data);let count=0;
    for(let i=0;i<n;i++){
      if(!expanded[i]||protect[i])continue;
      const p=i*4,lo=Math.min(data[p],data[p+1],data[p+2]),hi=Math.max(data[p],data[p+1],data[p+2]);
      if(stroke[i]||(lo>=145&&hi-lo<=18)){
        out[p]=br;out[p+1]=bg;out[p+2]=bb;count++;
      }
    }
    return {data:out,cutlines:rings.length,contourPixels:count,background};
  }
  function analyze(data,w,h,opts={}) {
    const n=w*h, background=opts.background || sampleBackground(data,w,h);
    const [br,bg,bb]=background;
    const tol=Math.max(5,Math.min(100,Number(opts.tolerance)||32));
    const white=Math.min(br,bg,bb)>=235&&Math.max(br,bg,bb)-Math.min(br,bg,bb)<=20;
    // A tighter border test avoids treating ivory/watercolor paint as white paper.
    const strict=white?Math.min(32,Math.max(9,tol*.53)):Math.min(90,tol);
    const pure=white?8:Math.min(15,strict*.40);
    const candidate=new Uint8Array(n), ink=new Uint8Array(n), dist=new Float32Array(n), strength=new Uint8Array(n);
    let edgeTransparent=0,edgeCount=0,paint=0,saturated=0,palePaint=0;
    for(let i=0;i<n;i++){
      const p=i*4, dr=data[p]-br,dg=data[p+1]-bg,db=data[p+2]-bb;
      dist[i]=Math.hypot(dr,dg,db);strength[i]=Math.max(Math.abs(dr),Math.abs(dg),Math.abs(db));
      const clear=data[p+3]<=8;
      if(i<w||i>=n-w||i%w===0||i%w===w-1){edgeCount++;if(clear)edgeTransparent++;}
      const lo=Math.min(data[p],data[p+1],data[p+2]);
      const hi=Math.max(data[p],data[p+1],data[p+2]);
      // Paper is near-neutral AND bright; avoid leaking into the pale, warm
      // painted snow, face or fabric through a weak contour.
      const near=white ? lo>=Math.min(br,bg,bb)-Math.max(5,Math.min(19,tol*.32)) && hi-lo<=Math.max(4,Math.min(16,tol*.38)) : dist[i]<=strict;
      candidate[i]=clear||near?1:0;ink[i]=candidate[i]?0:1;
      if(!clear&&!near){paint++;if(hi-lo>=55)saturated++;if(lo>=210&&hi-lo<35)palePaint++;}

    }
    const alreadyTransparent=edgeTransparent>edgeCount*.55;
    // Crayon-style vivid artwork has almost no neutral-white paint; paper
    // wedges can be removed more confidently than in a white watercolor face.
    const colorRich=white&&paint>100&&saturated/paint>.85&&palePaint/paint<.04;
    // Seal tiny discontinuities in silhouettes, restoring white beards/white clothing
    // that would otherwise connect with the page through a one-pixel brush gap.
    const closeRadius=Math.min(3,Math.max(2,Math.round(Math.min(w,h)/220)));
    const closed=morph(morph(ink,w,h,closeRadius,true),w,h,closeRadius,false);
    const exterior=exteriorFlood(closed,w,h);
    const nearExterior=morph(exterior,w,h,4,true);
    const labels=new Int32Array(n), q=new Int32Array(n), regions=[null];
    const mode=opts.holeMode||'auto';
    for(let i=0;i<n;i++){
      if(!candidate[i]||labels[i]||data[i*4+3]<=8)continue;
      const id=regions.length;
      let head=0,tail=0,ext=0,edge=0,exact=0,absolute=0,distSum=0,ring=0,contrast=0,adjacentExterior=0,closeExterior=0;
      const exteriorGroup=!!exterior[i];
      let x0=w,y0=h,x1=0,y1=0;
      const visit=j=>{
        if(candidate[j]&&data[j*4+3]>8){if(!!exterior[j]===exteriorGroup){if(!labels[j]){labels[j]=id;q[tail++]=j;}}else if(exterior[j])adjacentExterior++;}
        else if(!candidate[j]&&data[j*4+3]>8){ring++;if(dist[j]>(white?48:strict*1.8))contrast++;}
        else if(data[j*4+3]<=8)edge++;
      };
      labels[i]=id;q[tail++]=i;
      while(head<tail){
        const j=q[head++],x=j%w,y=(j-x)/w;
        if(exterior[j])ext++;
        if(nearExterior[j])closeExterior++;
        if(x===0||x===w-1||y===0||y===h-1)edge++;
        if(dist[j]<=pure)exact++;
        if(dist[j]<=3)absolute++;
        distSum+=dist[j];
        x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
        eachNeighbor(j,w,h,visit);
      }
      const flat=exact/tail>=.62&&distSum/tail<=pure*1.5;
      const outside=ext>0||edge>0;
      const strongRing=ring>0&&contrast/ring>=.45;
      const veryFlat=absolute/tail>=.52&&distSum/tail<=6;
      const boundaryWedge=(adjacentExterior>0||closeExterior/tail>=.20)&&absolute/tail>=.22&&distSum/tail<=8.5&&exact/tail>=.52;
      const autoHole=tail>=3&&tail<=n*.20&&(
        (tail>=60&&veryFlat) || (flat&&strongRing&&absolute/tail>=.42&&tail>=9) ||
        (boundaryWedge&&tail<=n*.08) ||
        (colorRich&&exact/tail>=.44&&distSum/tail<=10)
      );
      // Large/untextured white details can be indistinguishable: retain and flag
      // non-flat or weakly outlined holes for review instead of deleting them.
      const automatic=outside ? 'outer' : mode==='all'?'remove':mode==='auto'&&autoHole?'remove':'keep';
      const decision=alreadyTransparent?'keep':automatic;
      const ambiguous=!outside&&decision==='keep'&&tail>=3&&exact/tail>=.20;
      regions.push({id,area:tail,outside,flat,decision,ambiguous,box:[x0,y0,x1,y1]});
    }
    const overrides=opts.overrides||{};
    const removed=new Uint8Array(n);
    let ambiguousCount=0,holesRemoved=0,foregroundCount=0;
    for(const r of regions.slice(1)){
      if(overrides[r.id])r.decision=overrides[r.id];
      if(r.ambiguous&&r.decision==='keep')ambiguousCount++;
      if(!r.outside&&r.decision==='remove')holesRemoved++;
    }
    for(let i=0;i<n;i++){
      const region=regions[labels[i]];
      removed[i]=data[i*4+3]<=8||region?.decision==='remove'||(region?.decision==='outer'&&exterior[i])?1:0;
      if(!removed[i])foregroundCount++;
    }
    if(!alreadyTransparent){
      const near=morph(removed,w,h,2,true);
      for(let i=0;i<n;i++){
        const r=regions[labels[i]];
        // Clear tiny bright wedges right beside an open background gap.
        if(!removed[i] && near[i] && r?.outside && r.decision==='outer' && dist[i]<=3) removed[i]=1;
      }
    }
    return {background,alreadyTransparent,labels,regions,removed,dist,strength,ambiguousCount,holesRemoved,foregroundCount};
  }
  function apply(data,w,h,opts={}) {
    const contour=opts.removeCutline===false ? {data,cutlines:0,contourPixels:0} : removeStickerContour(data,w,h);
    data=contour.data;
    const masks=analyze(data,w,h,opts), out=new Uint8ClampedArray(data);
    const [br,bg,bb]=masks.background;
    const r=Math.min(4,Math.max(0,Math.ceil((Number(opts.feather)||0)/8)));
    const near=r?morph(masks.removed,w,h,r,true):null;
    const local=r?morph(masks.strength,w,h,r+1,true):null;
    let alphaCount=0,touchesEdge=false;
    for(let i=0;i<w*h;i++){
      const p=i*4;
      if(masks.removed[i]){out[p]=out[p+1]=out[p+2]=out[p+3]=0;}
      else if(!masks.alreadyTransparent&&r&&near[i]&&out[p+3]){
        // Only decontaminate pixels right next to actual background.
        // Keep protected enclosed pale components exactly as drawn.
        const region=masks.regions[masks.labels[i]];
        if(!region||region.outside||region.decision!=='keep'){
          const a=Math.min(1,masks.strength[i]/Math.max(1,local[i]*.82));
          if(a<.98){
            if(a<.04){out[p]=out[p+1]=out[p+2]=out[p+3]=0;}
            else{
              out[p]=Math.round(Math.max(0,Math.min(255,(data[p]-br*(1-a))/a)));
              out[p+1]=Math.round(Math.max(0,Math.min(255,(data[p+1]-bg*(1-a))/a)));
              out[p+2]=Math.round(Math.max(0,Math.min(255,(data[p+2]-bb*(1-a))/a)));
              out[p+3]=Math.round(data[p+3]*a);
            }
          }
        }
      }
      if(out[p+3]<255)alphaCount++;
      if(out[p+3]>8&&(i<w||i>=w*(h-1)||i%w===0||i%w===w-1))touchesEdge=true;
    }
    return {...masks,data:out,alphaCount,touchesEdge,cutlines:contour.cutlines,contourPixels:contour.contourPixels};
  }
  return {sampleBackground,removeStickerContour,analyze,apply};
});
