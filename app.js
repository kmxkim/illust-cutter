const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const dropzone = document.getElementById('dropzone');
const sourceInfo = document.getElementById('sourceInfo');
const colsInput = document.getElementById('colsInput');
const rowsInput = document.getElementById('rowsInput');
const removeBgCheck = document.getElementById('removeBgCheck');
const holeModeSelect = document.getElementById('holeModeSelect');
const removeCutlineCheck = document.getElementById('removeCutlineCheck');
const toleranceRange = document.getElementById('toleranceRange');
const toleranceVal = document.getElementById('toleranceVal');
const featherRange = document.getElementById('featherRange');
const featherVal = document.getElementById('featherVal');
const targetSizeSelect = document.getElementById('targetSizeSelect');
const targetSizeGroup = document.getElementById('targetSizeGroup');
const outputFormatSelect = document.getElementById('outputFormatSelect');
const svgColorsGroup = document.getElementById('svgColorsGroup');
const svgColorsRange = document.getElementById('svgColorsRange');
const svgColorsVal = document.getElementById('svgColorsVal');
const paddingVal = document.getElementById('paddingVal');
const platformPadding = platform => platform === 'adobe' ? 2 : 0;
const prefixInput = document.getElementById('prefixInput');
const processBtn = document.getElementById('processBtn');
const saveToFolderBtn = document.getElementById('saveToFolderBtn');
const downloadAllBtn = document.getElementById('downloadAllBtn');
const emptyState = document.getElementById('emptyState');
const resultsGrid = document.getElementById('resultsGrid');
const statusText = document.getElementById('statusText');
const specPills = document.getElementById('specPills');
const outputSectionTitle = document.getElementById('outputSectionTitle');
const targetSizeLabel = document.getElementById('targetSizeLabel');

let sourceImages = []; // { img, baseName }
let processedItems = []; // { name, format, blob, url, width, height, sizeBytes, dpi, platform }
let currentBgClass = 'bg-dark';
let currentPlatform = 'miri';
let inputMode = 'sheet';
let sourceMode = 'sheet';
let processing = false;
let pendingWork = 0;
function trackWork(handler) {
  return async function(...args) {
    pendingWork++;
    try { return await handler.apply(this, args); }
    finally { pendingWork--; }
  };
}
document.getElementById('clearWorkBtn').addEventListener('click', () => {
  if (processing || pendingWork || document.querySelector('dialog[open]')) {
    alert('진행 중인 작업이 끝난 뒤 캐시를 비워 주세요.');
    return;
  }
  if (!confirm('현재 불러온 이미지와 변환 결과를 비우고 새 작업을 시작할까요?\n저장하지 않은 이미지 작업은 사라집니다. 저장된 파일과 제목·키워드는 유지됩니다.')) return;
  processedItems.forEach(item => URL.revokeObjectURL(item.url));
  // Reload releases decoded source images, canvases, blob references, and File objects.
  // Persistent metadata and downloaded files are intentionally untouched.
  location.reload();
});
const sheetEmptyMarkup = emptyState.innerHTML;
const clarityCheck = document.getElementById('clarityCheck');

const PLATFORM_CONFIG = {
  miri: {
    title: '3. 미리캔버스 규격 출력',
    pngLabel: 'PNG (300dpi · 수채화/일러스트)',
    sizeLabel: '출력 짧은 변 (크롭 후 최소 기준)',
    dpi: 300,
    pills: ['짧은 변 1,500px+', '투명 PNG · 300dpi', 'RGB · 50MB 이하'],
    sizes: [
      { value: '700', label: '짧은 변 700 px (아이콘·캐릭터 최소)' },
      { value: '1500', label: '짧은 변 1,500 px (일러스트 권장)', selected: true },
      { value: '2000', label: '짧은 변 2,000 px (고해상도)' },
      { value: '3000', label: '짧은 변 3,000 px (초고해상도)' },
      { value: 'original', label: '원본 크기 유지' },
    ],
  },
  adobe: {
    title: '3. Adobe Stock 업스케일 출력',
    pngLabel: 'PNG (300dpi · Adobe Stock 권장)',
    sizeLabel: '출력 해상도 (5MP 이상)',
    dpi: 300,
    pills: ['출력 최소 5MP (공식 최소 4MP)', '투명 PNG · 300dpi', '45MB 이하'],
    sizes: [
      { value: 'mp:5.0', label: '5.0 MP 자동 업스케일 (최소 출력 기준)', selected: true },
      { value: 'mp:6.0', label: '6.0 MP 고화질 업스케일' },
      { value: 'mp:8.0', label: '8.0 MP 초고화질 업스케일' },
      { value: 'long:4000', label: '긴 변 4,000px 이상 · 최소 5MP' },
    ],
  },
};

function applyPlatformMode(platform, reprocess = true) {
  if (processing) return;
  currentPlatform = platform === 'adobe' ? 'adobe' : 'miri';
  if(inputMode==='photo'&&currentPlatform!=='adobe'){setInputMode('sheet');return;}
  const cfg = PLATFORM_CONFIG[currentPlatform];
  paddingVal.textContent = `${platformPadding(currentPlatform)} px`;

  document.querySelectorAll('.platform-tab').forEach((tab) => {
    const isActive = tab.dataset.platform === currentPlatform;
    tab.classList.toggle('active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  if (specPills) {
    specPills.innerHTML = cfg.pills.map((p) => `<span class="pill ok">${p}</span>`).join('');
  }
  if (outputSectionTitle) outputSectionTitle.textContent = cfg.title;
  if (targetSizeLabel) targetSizeLabel.textContent = cfg.sizeLabel;
  if (outputFormatSelect && outputFormatSelect.options[0]) {
    outputFormatSelect.options[0].textContent = cfg.pngLabel;
  }
  if (targetSizeSelect) {
    targetSizeSelect.innerHTML = cfg.sizes
      .map((s) => `<option value="${s.value}"${s.selected ? ' selected' : ''}>${s.label}</option>`)
      .join('');
  }

  const smPlatform = document.getElementById('smPlatform');
  if (smPlatform && smPlatform.value !== currentPlatform) {
    smPlatform.value = currentPlatform;
    smPlatform.dispatchEvent(new Event('change'));
  }

  if(inputMode==='photo'){
    outputFormatSelect.value='jpg';outputFormatSelect.disabled=true;
    outputSectionTitle.textContent='2. Adobe Stock 사진 규격 준비';
    targetSizeGroup.classList.add('hidden');svgColorsGroup.classList.add('hidden');
    specPills.innerHTML='<span class="pill ok">4–100MP</span><span class="pill ok">JPEG · sRGB</span><span class="pill ok">45MB 이하</span>';
  }else if (inputMode === 'element') {
    outputFormatSelect.value = 'png';
    outputFormatSelect.options[0].textContent = 'PNG (투명 · sRGB)';
    outputFormatSelect.disabled = true;
    outputSectionTitle.textContent = currentPlatform === 'adobe' ? '2. Adobe Stock 규격 출력' : '2. 미리캔버스 규격 출력';
    targetSizeGroup.classList.remove('hidden');
    svgColorsGroup.classList.add('hidden');
    targetSizeLabel.textContent = currentPlatform === 'adobe' ? '출력 해상도 (짧은 변 1,600px · 5MP 이상)' : '출력 짧은 변';
    if (currentPlatform === 'adobe') {
      targetSizeSelect.options[0].textContent = '5MP · 짧은 변 1,600px (필요한 경우만 확대)';
      targetSizeSelect.value = 'long:4000';
      specPills.innerHTML = '<span class="pill ok">최소 5MP 출력</span><span class="pill ok">짧은 변 1,600px+</span><span class="pill ok">투명 PNG · sRGB</span><span class="pill ok">45MB 이하</span>';
    }
  }
  if (reprocess && sourceImages.length > 0 && sourceMode === inputMode) processAll();
}

document.querySelectorAll('.platform-tab').forEach((tab) => {
  tab.addEventListener('click', () => applyPlatformMode(tab.dataset.platform));
});

function setInputMode(mode) {
  if (processing || mode === inputMode) return;
  inputMode = ['element','photo'].includes(mode) ? mode : 'sheet';
  const isPhoto=inputMode==='photo',isElement=inputMode==='element';
  document.querySelectorAll('.input-mode').forEach(btn => {
    const active = btn.dataset.inputMode === inputMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.getElementById('splitSettings').classList.toggle('hidden', isElement||isPhoto);
  document.querySelectorAll('.sheet-only').forEach(el => el.classList.toggle('hidden', isElement || isPhoto));
  document.getElementById('elementSettings').classList.toggle('hidden', !isElement);
  document.getElementById('photoSettings').classList.toggle('hidden', !isPhoto);
  document.getElementById('elementGuide').classList.toggle('hidden', !isElement);
  document.getElementById('photoGuide').classList.toggle('hidden', !isPhoto);
  outputFormatSelect.querySelector('option[value=jpg]').hidden=!isPhoto;
  outputFormatSelect.querySelector('option[value=png]').hidden=isPhoto;
  outputFormatSelect.querySelector('option[value=svg]').hidden=isPhoto;
  if(!isPhoto&&outputFormatSelect.value==='jpg')outputFormatSelect.value='png';
  if(!isPhoto)targetSizeGroup.classList.remove('hidden');
  document.getElementById('inputModeHint').textContent = isPhoto ? '실사·AI 사진을 JPEG로 규격 변환합니다.' : isElement
    ? '이미 분리한 투명 PNG를 1파일 → 1파일 규격 변환합니다.'
    : '원본 이미지 세트를 낱개 요소로 분리합니다.';
  document.getElementById('dropTitle').textContent = isPhoto ? '사진 선택' : isElement ? 'PNG 선택' : '이미지 선택';
  document.getElementById('previewTitle').textContent = isPhoto ? '사진 스톡 미리보기' : isElement ? '규격 변환 결과 미리보기' : '분리된 단일 요소 미리보기';
  emptyState.innerHTML = isPhoto ? '<h3>Adobe 사진 스톡 준비</h3><ul><li>원본 구도와 비율 유지 · 최대 4배 확대</li><li>4–100MP · 45MB 이하 · JPEG sRGB</li><li>제목·키워드 및 일러업 자동 전달</li></ul>' : isElement
    ? '<div class="empty-icon">🖼️</div><h3>분리한 PNG를 그대로 다른 규격으로 변환</h3><ul><li>한 파일당 한 요소, 완전 투명한 여백만 크롭</li><li>부족한 해상도만 확대, 고품질 리샘플링</li><li>Adobe 규격에 맞는 파일명 및 내보내기</li></ul>'
    : sheetEmptyMarkup;
  fileInput.accept = isPhoto ? 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp' : isElement ? 'image/png' : 'image/png,image/jpeg,image/webp';
  processBtn.textContent = isPhoto ? '사진 규격 확인 및 준비' : isElement ? '낱개 PNG 규격 변환' : '요소 분리 및 규격 변환';
  outputFormatSelect.disabled = isElement||isPhoto;
  if(isPhoto){applyPlatformMode('adobe',false);}
  else if (isElement) {
    outputFormatSelect.value = 'png';
    applyPlatformMode('adobe', false);
  } else applyPlatformMode(currentPlatform, false);
  processBtn.disabled = sourceImages.length === 0 || sourceMode !== inputMode;
  if (sourceMode !== inputMode || !sourceImages.length) {
    sourceInfo.classList.add('hidden');
    statusText.textContent = isPhoto ? '사진 JPG/PNG/WebP 또는 사진 폴더를 선택하세요.' : isElement ? '분리 완료 PNG 또는 miri 폴더를 선택하세요. 기존 결과는 새 파일 선택 전까지 유지됩니다.' : '그리드 원본 이미지를 선택하세요.';
  } else sourceInfo.classList.remove('hidden');
}
document.querySelectorAll('.input-mode').forEach(btn => btn.addEventListener('click', () => setInputMode(btn.dataset.inputMode)));

// Range UI bindings
toleranceRange.addEventListener('input', () => {
  toleranceVal.textContent = toleranceRange.value;
});
featherRange.addEventListener('input', () => {
  featherVal.textContent = featherRange.value;
});
svgColorsRange.addEventListener('input', () => {
  svgColorsVal.textContent = `${svgColorsRange.value} 색`;
});
outputFormatSelect.addEventListener('change', () => {
  const isSvg = outputFormatSelect.value === 'svg';
  targetSizeGroup.classList.toggle('hidden', isSvg);
  svgColorsGroup.classList.toggle('hidden', !isSvg);
});

// Background preview toggle
document.querySelectorAll('.bg-toggle .chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bg-toggle .chip').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const mode = btn.dataset.bg;
    currentBgClass = mode === 'dark' ? 'bg-dark' : mode === 'light' ? 'bg-light' : 'bg-checker';
    document.querySelectorAll('.item-preview').forEach((el) => {
      el.classList.remove('bg-checker', 'bg-dark', 'bg-light');
      el.classList.add(currentBgClass);
    });
  });
});

// Prevent browser from opening dropped files outside dropzone
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// Drag & Drop
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => {
  dropzone.classList.remove('dragover');
});
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
    loadImageFiles(e.dataTransfer.files);
  }
});

fileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files.length > 0) {
    loadImageFiles(e.target.files);
    e.target.value = '';
  }
});

folderInput.addEventListener('change', trackWork(async (e) => {
  if (processing) return;
  if (inputMode === 'element'||inputMode==='photo') {
    const files = Array.from(e.target.files || []).filter(f => f.webkitRelativePath.split('/').length <= 2);
    e.target.value = '';
    return loadImageFiles(files);
  }
  const files = Array.from(e.target.files || [])
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (files.length === 0) {
    alert('선택한 폴더에 이미지 파일(PNG/JPG/WEBP)이 없습니다.');
    return;
  }

  statusText.textContent = `${files.length}개 이미지 파일 불러오는 중...`;
  const loaded = [];
  for (const file of files) {
    const img = await readFileAsImage(file);
    loaded.push({ img, baseName: file.name.replace(/\.[^.]+$/, '') });
  }
  sourceImages = loaded; sourceMode = 'sheet';
  sourceInfo.classList.remove('hidden');
  sourceInfo.textContent = `폴더 배치: ${files.length}개 이미지 로드됨`;
  processBtn.disabled = false;
  processAll();
}));

function readFileAsImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const loadImageFiles = trackWork(async function(fileList) {
  if (processing) return;
  if(inputMode==='photo'){
    const photos=Array.from(fileList).filter(f=>/\.(?:jpe?g|png|webp)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    if(!photos.length){alert('JPG/PNG/WebP 사진을 선택하세요.');return;}
    sourceImages=photos.map(file=>({file,baseName:file.name.replace(/\.(?:jpe?g|png|webp)$/i,'')}));sourceMode='photo';
    sourceInfo.classList.remove('hidden');sourceInfo.textContent='사진: '+photos.length+'개 · 원본 구도 유지';processBtn.disabled=false;
    return processAll();
  }
  if (inputMode === 'element') {
    const pngs = Array.from(fileList).filter(f => /\.png$/i.test(f.name))
      .sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
    if (!pngs.length) { alert('이미 분리한 PNG 파일을 선택하세요.'); return; }
    sourceImages = pngs.map(file => ({file,baseName:file.name.replace(/\.png$/i,'')}));
    sourceMode = 'element';
    sourceInfo.classList.remove('hidden');
    sourceInfo.textContent = `낱개 PNG: ${pngs.length}개 · 분할 및 배경 제거 생략`;
    processBtn.disabled = false;
    return processAll();
  }
  sourceMode = 'sheet';
  const files = Array.from(fileList)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (files.length === 0) {
    alert('이미지 파일(PNG/JPG/WEBP)을 선택해 주세요.');
    return;
  }

  if (files.length === 1) {
    const img = await readFileAsImage(files[0]);
    const baseName = files[0].name.replace(/\.[^.]+$/, '');
    sourceImages = [{ img, baseName }];
    sourceInfo.classList.remove('hidden');
    sourceInfo.textContent = `원본: ${files[0].name} (${img.width} × ${img.height} px)`;
  } else {
    statusText.textContent = `${files.length}개 이미지 파일 불러오는 중...`;
    const loaded = [];
    for (const file of files) {
      const img = await readFileAsImage(file);
      loaded.push({ img, baseName: file.name.replace(/\.[^.]+$/, '') });
    }
    sourceImages = loaded;
    sourceInfo.classList.remove('hidden');
    sourceInfo.textContent = `다중 선택: ${files.length}개 이미지 로드됨`;
  }
  processBtn.disabled = false;
  processAll();
});

processBtn.addEventListener('click', processAll);

async function processAll() {
  if (sourceImages.length === 0 || sourceMode !== inputMode || processing) return;
  if (processBtn.disabled) return;
  if(inputMode==='photo')return processStockPhotos();
  if (inputMode === 'element') return processExistingElements();
  processing = true;

  // Revoke old URLs
  processedItems.forEach((item) => URL.revokeObjectURL(item.url));
  processedItems = [];
  document.getElementById('folderSaveStatus').textContent='';

  const cols = Math.max(1, Math.min(10, parseInt(colsInput.value, 10) || 3));
  const rows = Math.max(1, Math.min(10, parseInt(rowsInput.value, 10) || 3));
  const removeBg = removeBgCheck.checked;
  const holeMode = holeModeSelect.value;
  const removeCutline = removeCutlineCheck.checked;
  const tolerance = parseInt(toleranceRange.value, 10);
  const feather = parseInt(featherRange.value, 10);
  const targetSize = targetSizeSelect.value;
  const outputFormat = outputFormatSelect.value;
  const svgColors = parseInt(svgColorsRange.value, 10);
  const padding = platformPadding(currentPlatform);
  const platform = currentPlatform;
  const dpi = PLATFORM_CONFIG[platform].dpi;
  const customPrefix = (prefixInput.value || '').trim();
  const sources = sourceImages.slice();
  const isBatch = sources.length > 1;

  processBtn.disabled = true;
  saveToFolderBtn.disabled = true;
  downloadAllBtn.disabled = true;

  try {
  for (let fIdx = 0; fIdx < sources.length; fIdx++) {
    const { img, baseName } = sources[fIdx];
    const filePrefix = isBatch ? baseName : (customPrefix || baseName || 'element');
    const { yCuts, xCutsPerRow } = findSmartGridCuts(img, cols, rows, tolerance);

    statusText.textContent = `[${fIdx + 1}/${sources.length}] ${baseName} 분리 및 ${outputFormat.toUpperCase()} (${dpi}dpi) 변환 중...`;

    let index = 1;
    for (let r = 0; r < rows; r++) {
      const sy = yCuts[r];
      const sh = yCuts[r + 1] - sy;
      const xCuts = xCutsPerRow[r];
      for (let c = 0; c < cols; c++) {
        const sx = xCuts[c];
        const sw = xCuts[c + 1] - sx;

        const item = await processCell(
          img,
          sx,
          sy,
          sw,
          sh,
          { removeBg, holeMode, removeCutline, tolerance, feather, targetSize, padding, outputFormat, svgColors, dpi, platform },
          `${filePrefix}_${String(index).padStart(2, '0')}.${outputFormat}`
        );

        if (item) {
          processedItems.push(item);
        }
        index++;
      }
    }
  }

  } catch (err) {
    console.error(err);
    statusText.textContent = '처리 중 오류: ' + err.message;
    renderResults();
    processing = false;
    processBtn.disabled = false;
    saveToFolderBtn.disabled = downloadAllBtn.disabled = processedItems.length === 0;
    return;
  }
  renderResults();
  processing = false;
  processBtn.disabled = false;
  saveToFolderBtn.disabled = processedItems.length === 0;
  downloadAllBtn.disabled = processedItems.length === 0;
  downloadAllBtn.textContent = `이미지 ZIP (${processedItems.length}개)`;
  const review = processedItems.filter(item => item.quality?.ambiguous || item.quality?.touchesEdge).length;
  statusText.textContent = `총 ${processedItems.length}개의 단일 ${outputFormat.toUpperCase()} 요소가 준비되었습니다.` + (review ? ` 정밀 검수 권장 ${review}개.` : '');
}

// Resize existing PNGs without segmentation or masking; trim only fully transparent margins.
function existingOutputDimensions(w,h,platform,target) {
  let scale=1;
  if(platform==='adobe'){
    const targetMP=target.startsWith('mp:') ? Math.max(5,Number(target.slice(3))) : 5;
    scale=Math.max(1,1600/Math.min(w,h),Math.sqrt(targetMP*1000000/(w*h)));
    if(target.startsWith('long:'))scale=Math.max(scale,Number(target.slice(5))/Math.max(w,h));
  } else if(target!=='original') scale=Math.max(1,Number(target)/Math.min(w,h));
  const width=Math.ceil(w*scale),height=Math.ceil(h*scale);
  const border=platformPadding(platform)*2;
  if((width+border)*(height+border)>100000000 || Math.max(width,height)+border>10000 || (platform==='miri'&&Math.max(width,height)>9800))
    throw Error('해상도 상한을 초과합니다. 원본 비율과 투명도를 유지하려면 더 작은 규격을 선택하세요.');
  return {width,height};
}
function existingOutputName(fileName,platform,used) {
  const stem=fileName.replace(/\.png$/i,'');
  const chars=Array.from(stem), limit=platform==='adobe'?26:200;
  const suffix=stem.match(/_\d+$/)?.[0]||'';
  let head=suffix?stem.slice(0,-suffix.length):stem;
  const shorten=(s,n)=>{
    const part=Array.from(s).slice(0,n).join('').trimEnd();
    if(part.length<s.length && s[part.length] && !/\s/.test(s[part.length])){
      const clean=part.replace(/\s+[^\s]+$/,'').trimEnd();
      if(clean.length>=Math.min(10,n))return clean;
    }
    return part;
  };
  let name=(chars.length>limit ? shorten(head,Math.max(1,limit-Array.from(suffix).length))+suffix : stem)+'.png';
  for(let i=2;used.has(name.normalize('NFC').toLowerCase());i++){
    const extra='_'+i;
    name=shorten(head,Math.max(1,limit-suffix.length-extra.length))+suffix+extra+'.png';
  }
  used.add(name.normalize('NFC').toLowerCase());
  return name;
}
function sharpenOpaqueCenter(ctx,w,h) {
  // Weak, bounded local contrast. Never alter alpha or pixels adjacent to transparency.
  const img=ctx.getImageData(0,0,w,h),d=img.data,orig=new Uint8ClampedArray(d);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const p=(y*w+x)*4;
    if(orig[p+3]!==255||orig[p-1]!==255||orig[p+7]!==255||orig[p-w*4+3]!==255||orig[p+w*4+3]!==255)continue;
    for(let c=0;c<3;c++){
      const v=orig[p+c],avg=(orig[p-4+c]+orig[p+4+c]+orig[p-w*4+c]+orig[p+w*4+c])/4;
      const diff=v-avg;
      if(Math.abs(diff)>=3)d[p+c]=v+Math.max(-8,Math.min(8,diff*.22));
    }
  }
  ctx.putImageData(img,0,0);
}
// Standard sRGB chunk. The canvas decodes input color profiles into sRGB.
async function markPngSrgb(blob) {
  const data=new Uint8Array(await blob.arrayBuffer()),view=new DataView(data.buffer);
  const chunk=new Uint8Array(13),cv=new DataView(chunk.buffer);
  cv.setUint32(0,1);chunk.set([115,82,71,66],4);chunk[8]=0;cv.setUint32(9,crc32(chunk.subarray(4,9)));
  const parts=[data.subarray(0,8)];
  for(let p=8;p+12<=data.length;){
    const count=view.getUint32(p),end=p+count+12;
    if(end>data.length)throw Error('잘못된 PNG 파일');
    const type=String.fromCharCode(...data.subarray(p+4,p+8));
    if(!['sRGB','iCCP','gAMA','cHRM'].includes(type))parts.push(data.subarray(p,end));
    if(type==='IHDR')parts.push(chunk);
    p=end;
  }
  return new Blob(parts,{type:'image/png'});
}
async function convertExistingPng(file,platform,target,clarity,name) {
  const img=await createImageBitmap(file);
  const w=img.width,h=img.height;
  const canvas=document.createElement('canvas');
  try{
    canvas.width=w;canvas.height=h;
    const sourceCtx=canvas.getContext('2d',{alpha:true,colorSpace:'srgb',willReadFrequently:true});
    sourceCtx.drawImage(img,0,0);
    const bounds=alphaBounds(sourceCtx.getImageData(0,0,w,h).data,w,h);
    if(!bounds)throw Error('완전 투명한 이미지');
    const {x,y,width:cropW,height:cropH}=bounds;
    const {width:contentW,height:contentH}=existingOutputDimensions(cropW,cropH,platform,target);
    const padding=platformPadding(platform),width=contentW+padding*2,height=contentH+padding*2;
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:true,colorSpace:'srgb',willReadFrequently:true});
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    ctx.drawImage(img,x,y,cropW,cropH,padding,padding,contentW,contentH);
    if(clarity)sharpenOpaqueCenter(ctx,width,height);
    const pixels=ctx.getImageData(padding,padding,contentW,contentH).data;
    let transparent=false,visible=false;
    for(let i=3;i<pixels.length;i+=4){if(pixels[i]===0)transparent=true;if(pixels[i]>0)visible=true;if(transparent&&visible)break;}
    if(!visible)throw Error('완전 투명한 이미지');
    const raw=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG 저장 실패')),'image/png'));
    const blob=await markPngSrgb(await injectPngDpi(raw,PLATFORM_CONFIG[platform].dpi));
    return {name,sourceName:file.name,format:'png',blob,url:URL.createObjectURL(blob),width,height,sizeBytes:blob.size,dpi:await readPngDpi(blob),platform,
      quality:{resizeOnly:true,originalW:w,originalH:h,cropW,cropH,padding,upscaled:contentW>cropW||contentH>cropH,transparent,clarity,minSide:platform==='adobe'?1600:target==='original'?700:Math.max(700,Number(target))}};
  }finally{img.close();canvas.width=canvas.height=0;}
}
async function processExistingElements(){
  processing=true;processBtn.disabled=true;saveToFolderBtn.disabled=downloadAllBtn.disabled=true;
  const platform=currentPlatform,target=targetSizeSelect.value,clarity=clarityCheck.checked;
  processedItems.forEach(i=>URL.revokeObjectURL(i.url));processedItems=[];
  document.getElementById('folderSaveStatus').textContent='';
  const used=new Set(),errors=[];
  for(let i=0;i<sourceImages.length;i++){
    const file=sourceImages[i].file;
    statusText.textContent=`[${i+1}/${sourceImages.length}] ${file.name} 규격 변환 중…`;
    try{processedItems.push(await convertExistingPng(file,platform,target,clarity,existingOutputName(file.name,platform,used)));}
    catch(err){errors.push(file.name+': '+err.message);}
  }
  renderResults();
  processing=false;processBtn.disabled=false;
  saveToFolderBtn.disabled=downloadAllBtn.disabled=!processedItems.length;
  downloadAllBtn.textContent=`이미지 ZIP (${processedItems.length}개)`;
  const up=processedItems.filter(i=>i.quality.upscaled).length;
  const warnings=resultsGrid.querySelectorAll('.spec-badge.warn').length;
  statusText.textContent=`완료 ${processedItems.length}/${sourceImages.length}개 · 확대 ${up}개 · 크롭 크기 유지 ${processedItems.length-up}개`+
    (warnings?` · 규격 검수 ${warnings}개`:'')+(errors.length?` · 실패 ${errors.length}개: ${errors.join(' / ')}`:'');
}

// Stock photo output: never crop or upscale. Keep compressed JPEG scan data when
// the source is already sRGB and upright; otherwise convert through an sRGB canvas.
const photoSRGB=Uint8Array.from(atob('AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+sAAQABAAUABgAEYWNzcEFQUEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hhZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAgZ1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMAAAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFlaIAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPcAADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcAALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAAVHsAAEzNAACZmgAAJmYAAA9c'),c=>c.charCodeAt(0));
const jpegText=a=>new TextDecoder('latin1').decode(a);
function jpegSegments(bytes) {
 if(bytes[0]!==255||bytes[1]!==216)throw Error('정상 JPEG 파일이 아닙니다.');
 let pos=2,segments=[],width=0,height=0;
 while(pos+4<=bytes.length){
  const start=pos;
  if(bytes[pos++]!==255)throw Error('JPEG 헤더 오류');
  while(bytes[pos]===255)pos++;
  const marker=bytes[pos++];
  if(marker===218)return {segments,scan:bytes.subarray(start),width,height};
  const len=(bytes[pos]<<8)|bytes[pos+1],end=pos+len;
  if(len<2||end>bytes.length)throw Error('JPEG 헤더 길이 오류');
  const data=bytes.subarray(pos+2,end);
  if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){height=(data[1]<<8)|data[2];width=(data[3]<<8)|data[4];}
  segments.push({marker,data,raw:bytes.subarray(start,end)});pos=end;
 }
 throw Error('JPEG 이미지 데이터 없음');
}
function jpegExif(data) {
 if(jpegText(data.subarray(0,6))!=='Exif\x00\x00')return {};
 try{
   const v=new DataView(data.buffer,data.byteOffset+6,data.byteLength-6),le=v.getUint16(0)===0x4949;
   if(v.getUint16(2,le)!==42)return {};
   function tags(off){const n=v.getUint16(off,le),out={};for(let i=0;i<n;i++){const p=off+2+i*12,tag=v.getUint16(p,le),type=v.getUint16(p+2,le),count=v.getUint32(p+4,le);if(count===1&&(type===3||type===4))out[tag]=type===3?v.getUint16(p+8,le):v.getUint32(p+8,le);}return out;}
   const a=tags(v.getUint32(4,le)),b=a[0x8769]?tags(a[0x8769]):{};
   return {orientation:a[0x112]||1,srgb:b[0xA001]===1};
 }catch(e){return {orientation:0,srgb:false};}
}
function jpegICC(segments){
 const chunks=segments.filter(s=>s.marker===226&&jpegText(s.data.subarray(0,12))==='ICC_PROFILE\x00').map(s=>s.data);
 if(!chunks.length)return null;
 chunks.sort((a,b)=>a[12]-b[12]);
 if(chunks.length!==chunks[0][13]||chunks.some((a,i)=>a[12]!==i+1||a[13]!==chunks.length))return new Uint8Array();
 const p=new Uint8Array(chunks.reduce((n,a)=>n+a.length-14,0));let off=0;for(const a of chunks){p.set(a.subarray(14),off);off+=a.length-14;}return p;
}
function iccIsSRGB(p){
 if(!p||p.length<132)return false;
 try{
  const v=new DataView(p.buffer,p.byteOffset,p.byteLength),n=v.getUint32(128);
  for(let i=0;i<n;i++){const off=132+i*12;if(jpegText(p.subarray(off,off+4))!=='desc')continue;const a=v.getUint32(off+4),size=v.getUint32(off+8);if(a+size>p.length)return false;
   let label='';
   if(jpegText(p.subarray(a,a+4))==='desc')label=jpegText(p.subarray(a+12,a+12+v.getUint32(a+8)));
   if(jpegText(p.subarray(a,a+4))==='mluc')label=new TextDecoder('utf-16be').decode(p.subarray(a+v.getUint32(a+24),a+v.getUint32(a+24)+v.getUint32(a+20)));
   return /^sRGB(?:\s|$|[-_])/i.test(label.trim());
  }
 }catch(e){}
 return false;
}
function withPhotoICC(parsed,profile=photoSRGB){
 // JPEG APP2 ICC chunks: retain the compressed scan, strip EXIF/XMP/IPTC/GPS.
 const parts=[Uint8Array.of(255,216),...parsed.segments.filter(s=>s.marker===224).map(s=>s.raw)],chunkSize=65519,count=Math.ceil(profile.length/chunkSize);
 for(let i=0;i<count;i++){const payload=profile.subarray(i*chunkSize,(i+1)*chunkSize),len=16+payload.length,head=new Uint8Array(18);head.set([255,226,len>>8,len&255]);head.set(new TextEncoder().encode('ICC_PROFILE\x00'),4);head[16]=i+1;head[17]=count;parts.push(head,payload);}
 for(const s of parsed.segments)if(s.marker===238||s.marker<224||s.marker>239&&s.marker!==254)parts.push(s.raw);
 parts.push(parsed.scan);return new Blob(parts,{type:'image/jpeg'});
}
function stockPhotoDimensions(w,h,target){
 if(!w||!h||w*h>100000000)throw Error('원본 100MP 이하 필요');
 let scale=1;
 if(target!=='original'){
  const base=Math.sqrt(5000000/(w*h));
  if(target.startsWith('long:'))scale=Math.max(1,Number(target.split(':')[1])/Math.max(w,h),base);
  else if(target.startsWith('mp:'))scale=Math.max(1,base);
  else if(target==='scale:4')scale=4;
  scale=Math.min(4,scale,Math.sqrt(100000000/(w*h)),10000/Math.max(w,h));
  scale=Math.max(1,scale);
 }
 const width=Math.round(w*scale),height=Math.round(h*scale);
 if(width*height<4000000||width*height>100000000)throw Error('4–100MP 규격 미충족 · 원본 '+(w*h/1000000).toFixed(2)+'MP (확대 최대 4배)');
 return {width,height,scale};
}
async function prepareStockPhoto(file,name,target='original') {
 const isJpeg=/\.jpe?g$/i.test(file.name);
 const original=isJpeg?jpegSegments(new Uint8Array(await file.arrayBuffer())):null;
 const image=await createImageBitmap(file),originalW=image.width,originalH=image.height;
 let blob,converted=false;
 try{
  const {width,height,scale}=stockPhotoDimensions(originalW,originalH,target);
  const exif=original?jpegExif(original.segments.find(s=>s.marker===225&&jpegText(s.data.subarray(0,6))==='Exif\x00\x00')?.data||new Uint8Array()):{};
  const icc=original?jpegICC(original.segments):null,known=original&&(icc?iccIsSRGB(icc):exif.srgb);
  if(known&&width===originalW&&height===originalH&&original.width===originalW&&original.height===originalH&&(exif.orientation===undefined||exif.orientation===1))blob=withPhotoICC(original,icc||photoSRGB);
  else{
   const canvas=document.createElement('canvas');
   try{
    if(!isJpeg){
     canvas.width=originalW;canvas.height=originalH;const alphaCtx=canvas.getContext('2d',{alpha:true,colorSpace:'srgb',willReadFrequently:true});alphaCtx.drawImage(image,0,0);
     for(let y=0;y<originalH;y+=128){const a=alphaCtx.getImageData(0,y,originalW,Math.min(128,originalH-y)).data;for(let i=3;i<a.length;i+=4)if(a[i]!==255)throw Error('투명 그림은 낱개 PNG 모드를 사용하세요.');}
    }
    // A fresh canvas ensures no residual alpha or source EXIF in the JPEG.
    const output=document.createElement('canvas');try{
     output.width=width;output.height=height;const ctx=output.getContext('2d',{alpha:false,colorSpace:'srgb'});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,width,height);
     const raw=await new Promise((ok,no)=>output.toBlob(b=>b?ok(b):no(Error('JPEG 변환 실패')),'image/jpeg',0.98));blob=withPhotoICC(jpegSegments(new Uint8Array(await raw.arrayBuffer())));converted=true;
    }finally{output.width=output.height=0;}
   }finally{canvas.width=canvas.height=0;}
  }
  if(blob.size>45000000)throw Error('45MB 초과 · 더 작은 출력 또는 원본 보정 후 다시 선택하세요.');
  return {name,sourceName:file.name,format:'jpg',blob,url:URL.createObjectURL(blob),width,height,sizeBytes:blob.size,platform:'adobe',quality:{photo:true,srgb:true,converted,upscaled:scale>1,scale,originalW,originalH}};
 }finally{image.close();}
}
async function processStockPhotos(){
 processing=true;processBtn.disabled=saveToFolderBtn.disabled=downloadAllBtn.disabled=true;
 processedItems.forEach(i=>URL.revokeObjectURL(i.url));processedItems=[];document.getElementById('folderSaveStatus').textContent='';
 const used=new Set(),errors=[];
 for(let n=0;n<sourceImages.length;n++){
  const file=sourceImages[n].file;statusText.textContent='['+(n+1)+'/'+sourceImages.length+'] '+file.name+' 사진 규격 확인 중…';
  const stem=file.name.replace(/\.(?:jpe?g|png|webp)$/i,'').replace(/[^\p{L}\p{N} _.-]/gu,' ').trim()||'photo';let name=stem.slice(0,26)+'.jpg',i=2;while(used.has(name.toLowerCase())){const suffix='_'+i++;name=stem.slice(0,26-suffix.length)+suffix+'.jpg';}used.add(name.toLowerCase());
  try{processedItems.push(await prepareStockPhoto(file,name,document.getElementById('photoTarget').value));}catch(e){errors.push(file.name+': '+e.message);}
 }
 renderResults();processing=false;processBtn.disabled=false;saveToFolderBtn.disabled=downloadAllBtn.disabled=!processedItems.length;
 downloadAllBtn.textContent='이미지 ZIP ('+processedItems.length+'개)';
 statusText.textContent='사진 '+processedItems.length+'/'+sourceImages.length+'개 준비 완료 · 확대 '+processedItems.filter(i=>i.quality.upscaled).length+'개 · 구도 유지'+(errors.length?' · 규격 미충족 '+errors.length+'개: '+errors.join(' / '):'');
}
function findSmartGridCuts(img, cols, rows, tolerance) {
  const w = img.width;
  const h = img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const [bgR, bgG, bgB] = sampleBackgroundColor(data, w, h);

  const isForeground = (x, y) => {
    const p = (y * w + x) * 4;
    if (data[p + 3] <= 20) return false;
    const dr = data[p] - bgR;
    const dg = data[p + 1] - bgG;
    const db = data[p + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db) > tolerance;
  };

  const yCuts = [0];
  const yMargin = Math.floor((h / rows) * 0.35);
  for (let r = 1; r < rows; r++) {
    const nominal = Math.round((h * r) / rows);
    const start = Math.max(yCuts[r - 1] + 20, nominal - yMargin);
    const end = Math.min(h - 20, nominal + yMargin);
    let bestY = nominal;
    let minHits = Infinity;
    for (let y = start; y <= end; y++) {
      let hits = 0;
      for (let x = 0; x < w; x += 2) {
        if (isForeground(x, y)) hits++;
      }
      if (hits < minHits || (hits === minHits && Math.abs(y - nominal) < Math.abs(bestY - nominal))) {
        minHits = hits;
        bestY = y;
      }
    }
    yCuts.push(bestY);
  }
  yCuts.push(h);

  // Find X cuts independently for each row so other rows don't interfere
  const xCutsPerRow = [];
  const xMargin = Math.floor((w / cols) * 0.35);
  for (let r = 0; r < rows; r++) {
    const yStart = yCuts[r];
    const yEnd = yCuts[r + 1];
    const xCuts = [0];
    for (let c = 1; c < cols; c++) {
      const nominal = Math.round((w * c) / cols);
      const start = Math.max(xCuts[c - 1] + 20, nominal - xMargin);
      const end = Math.min(w - 20, nominal + xMargin);
      let bestX = nominal;
      let minHits = Infinity;
      for (let x = start; x <= end; x++) {
        let hits = 0;
        for (let y = yStart; y < yEnd; y += 2) {
          if (isForeground(x, y)) hits++;
        }
        if (hits < minHits || (hits === minHits && Math.abs(x - nominal) < Math.abs(bestX - nominal))) {
          minHits = hits;
          bestX = x;
        }
      }
      xCuts.push(bestX);
    }
    xCuts.push(w);
    xCutsPerRow.push(xCuts);
  }

  return { yCuts, xCutsPerRow };
}

function sampleBackgroundColor(data, width, height) {
  return IllustMask.sampleBackground(data, width, height);
}

function alphaBounds(data,w,h) {
  let minX=w,minY=h,maxX=-1,maxY=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    if(data[(y*w+x)*4+3]===0)continue;
    if(x<minX)minX=x;if(x>maxX)maxX=x;
    if(y<minY)minY=y;if(y>maxY)maxY=y;
  }
  return maxX<minX||maxY<minY?null:{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1};
}

async function processCell(img, sx, sy, sw, sh, opts, fileName) {
  const workCanvas = document.createElement('canvas');
  workCanvas.width = sw;
  workCanvas.height = sh;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const imgData = ctx.getImageData(0, 0, sw, sh);
  const data = imgData.data;

  let maskReport = null;
  if (opts.removeBg) {
    maskReport = IllustMask.apply(data, sw, sh, opts);
    data.set(maskReport.data);
    ctx.putImageData(imgData, 0, 0);
  }

  // Include even the faintest nonzero alpha so artwork edges are not clipped.
  const bounds=alphaBounds(data,sw,sh);
  if(!bounds)return null;
  const {x:minX,y:minY,width:cropW,height:cropH}=bounds;

  // Calculate output dimensions
  let outContentW = cropW;
  let outContentH = cropH;

  if (opts.platform === 'adobe' && opts.outputFormat !== 'svg') {
    const dims=existingOutputDimensions(cropW,cropH,'adobe',opts.targetSize);
    outContentW=dims.width;outContentH=dims.height;
  } else if (opts.targetSize && opts.targetSize.startsWith('mp:')) {
    const targetMP = parseFloat(opts.targetSize.slice(3)) * 1000000;
    const scale = Math.sqrt(targetMP / (cropW * cropH));
    outContentW = Math.ceil(cropW * scale);
    outContentH = Math.ceil(cropH * scale);
  } else if (opts.targetSize && opts.targetSize.startsWith('long:')) {
    const targetLong = parseInt(opts.targetSize.slice(5), 10);
    const scale = targetLong / Math.max(cropW, cropH);
    outContentW = Math.round(cropW * scale);
    outContentH = Math.round(cropH * scale);
  } else if (opts.targetSize !== 'original') {
    const targetShort = parseInt(opts.targetSize, 10);
    const scale = Math.max(1, targetShort / Math.min(cropW, cropH));
    outContentW = Math.round(cropW * scale);
    outContentH = Math.round(cropH * scale);
  }

  const maxSide = opts.outputFormat === 'svg' ? 6000 : opts.platform === 'miri' ? 9800 : 10000;
  const maxContent = Math.max(1, maxSide - opts.padding * 2);
  if (Math.max(outContentW, outContentH) > maxContent) {
    const shrink = maxContent / Math.max(outContentW, outContentH);
    outContentW = Math.max(1, Math.floor(outContentW * shrink));
    outContentH = Math.max(1, Math.floor(outContentH * shrink));
  }
  const quality = {
    ambiguous: maskReport?.ambiguousCount || 0,
    holesRemoved: maskReport?.holesRemoved || 0,
    cutlines: maskReport?.cutlines || 0,
    touchesEdge: maskReport?.touchesEdge || false,
    transparent: maskReport ? maskReport.alphaCount > 0 : data.some((v,i)=>i%4===3&&v<255),
    minSide: opts.platform === 'adobe' && opts.outputFormat !== 'svg' ? 1600 : opts.platform === 'miri' && /^\d+$/.test(opts.targetSize) ? Math.max(700, Number(opts.targetSize)) : 700,
  };
  const source = { img, sx, sy, sw, sh, opts: {...opts} };
  const finalW = outContentW + opts.padding * 2;
  const finalH = outContentH + opts.padding * 2;
  if (opts.platform==='adobe'&&opts.outputFormat!=='svg'&&(outContentW*outContentH<5000000||Math.min(outContentW,outContentH)<1600||finalW*finalH>100000000)) throw Error('Adobe 5MP 출력 기준과 최대 해상도를 동시에 충족할 수 없습니다.');

  const outCanvas = document.createElement('canvas');
  outCanvas.width = finalW;
  outCanvas.height = finalH;
  const outCtx = outCanvas.getContext('2d');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(
    workCanvas,
    minX,
    minY,
    cropW,
    cropH,
    opts.padding,
    opts.padding,
    outContentW,
    outContentH
  );

  if (opts.outputFormat === 'svg') {
    const outImgData = outCtx.getImageData(0, 0, finalW, finalH);
    const svgStr = ImageTracer.imagedataToSVG(outImgData, {
      numberofcolors: opts.svgColors,
      mincolorratio: 0.01,
      colorquantcycles: 3,
      ltres: 1.5,
      qtres: 1.5,
      pathomit: 12,
      rightangleenhance: false,
      strokewidth: 0,
      viewbox: true,
      desc: false,
    });
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    return {
      name: fileName,
      format: 'svg',
      blob,
      url,
      width: finalW,
      height: finalH,
      sizeBytes: blob.size,
      source, quality,
    };
  }

  const rawBlob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
  const dpi = opts.dpi || 300;
  const blob = await injectPngDpi(rawBlob, dpi);
  const url = URL.createObjectURL(blob);

  return {
    name: fileName,
    format: 'png',
    blob,
    url,
    width: finalW,
    height: finalH,
    sizeBytes: blob.size,
    dpi: await readPngDpi(blob),
    source, quality,
    platform: opts.platform || 'miri',
  };
}

function renderResults() {
  if (processedItems.length === 0) {
    emptyState.classList.remove('hidden');
    resultsGrid.classList.add('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  resultsGrid.classList.remove('hidden');
  resultsGrid.innerHTML = '';

  processedItems.forEach((item) => {
    const longSide = Math.max(item.width, item.height);
    const shortSide = Math.min(item.width, item.height);
    const mp = (item.width * item.height) / 1000000;
    const isSvg = item.format === 'svg';
    const isAdobe = (item.platform || currentPlatform) === 'adobe';
    const isPhoto=item.format==='jpg';
    const isSpecOk = isPhoto ? mp>=4&&mp<=100&&item.sizeBytes<=45000000&&item.quality?.srgb : isSvg
      ? item.sizeBytes <= 150 * 1024 && longSide <= 6000
      : isAdobe
        ? mp >= 5.0 && mp <= 100.0 && item.sizeBytes <= 45000000 && shortSide >= (item.quality?.minSide || 1) && item.quality?.transparent
        : shortSide >= (item.quality?.minSide || 700) && longSide <= 9800 && item.sizeBytes <= 50 * 1024 * 1024 && item.dpi >= 120 && item.quality?.transparent;
    const badgeText = isSpecOk
      ? (isAdobe && !isSvg ? `${mp.toFixed(1)} MP · 규격 충족` : '규격 충족')
      : isPhoto ? '사진 규격 확인' : isSvg
        ? '150KB 초과'
        : isAdobe
          ? !item.quality?.transparent ? '투명도 확인' : shortSide < (item.quality?.minSide || 1) ? '짧은 변 부족' : mp < 5 ? `5MP 미만 (${mp.toFixed(1)} MP)` : '규격 확인'
          : shortSide < (item.quality?.minSide || 700) ? '짧은 변 부족' : item.dpi < 120 ? 'DPI 부족' : !item.quality?.transparent ? '투명도 확인' : '규격 확인';
    const sizeKB = (item.sizeBytes / 1024).toFixed(1);
    const dpiLabel = item.dpi || 0;

    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-preview ${currentBgClass}">
        <img src="${item.url}" alt="" />
      </div>
      <div class="item-meta">
        <div class="item-title-row">
          <span class="item-filename"></span>
          <span class="spec-badge ${isSpecOk ? 'pass' : 'warn'}">${badgeText}</span>
        </div>
        <div class="item-dims">${item.width} × ${item.height} px · ${sizeKB} KB · ${isPhoto?'JPEG · sRGB':isSvg ? '벡터 SVG' : `${dpiLabel}dpi 투명 PNG`}</div>
        <div class="review-flags"></div>
        <div class="item-actions">
          ${item.source?.opts.removeBg ? '<button class="btn-sm refine-one">정밀 보정</button>' : ''}
          <button class="btn-sm download-one">${isPhoto?'JPEG':isSvg ? 'SVG' : 'PNG'} 다운로드</button>
        </div>
      </div>
    `;

    card.querySelector('.item-filename').textContent = item.name;
    card.querySelector('img').alt = item.name;
    const notes = [];
    if(isPhoto){notes.push(item.quality.upscaled?'원본 '+item.quality.originalW+'×'+item.quality.originalH+'px · '+item.quality.scale.toFixed(1)+'배 확대 · 100% 품질 검수':item.quality.converted?'원본 구도·해상도 유지 · sRGB 고화질 변환':'JPEG 압축 이미지 데이터 유지 · sRGB · 위치 메타 제거');if(item.width*item.height<5000000)notes.push('5MP 목표 미만 · Adobe 공식 4MP 충족 여부 확인');}
    if (item.quality?.resizeOnly) {
      notes.push(`원본 ${item.quality.originalW}×${item.quality.originalH}px · 크롭 ${item.quality.cropW}×${item.quality.cropH}px · 여백 ${item.quality.padding}px · ${item.quality.upscaled ? '필요 해상도 확대' : '크롭 크기 유지'}`);
      if (item.sourceName !== item.name) notes.push('원본 파일명: ' + item.sourceName);
      if (item.quality.clarity) notes.push('미세 선명도 보정');
      if (!item.quality.transparent) notes.push('⚠ 투명 배경 없음');
    }
    if (item.quality?.cutlines) notes.push('칼선 제거 완료');
    if (item.quality?.touchesEdge) notes.push('⚠ 원본 분할 경계 확인');
    if (item.quality?.ambiguous) notes.push('⚠ 보존된 흰 영역 ' + item.quality.ambiguous + '개 확인');
    if (item.quality?.holesRemoved) notes.push('내부 빈 공간 ' + item.quality.holesRemoved + '개 제거');
    card.querySelector('.review-flags').textContent = notes.join(' · ');
    card.querySelector('.refine-one')?.addEventListener('click', () => openRefiner(item));
    card.querySelector('.download-one').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = item.url;
      a.download = item.name;
      a.click();
    });

    resultsGrid.appendChild(card);
  });
}

// The chosen output directory is scoped to this batch; never touch the source folder.
let savedOutput = null;
let saveMetadataCheckpoint = async () => {};
const folderHash = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');
async function existingFile(dir,name) {
  try { return await (await dir.getFileHandle(name)).getFile(); }
  catch(e) { if(e.name==='NotFoundError')return null; throw e; }
}
async function writeFolderFile(dir,name,data) {
  const writable=await (await dir.getFileHandle(name,{create:true})).createWritable();
  try { await writable.write(data); await writable.close(); }
  catch(e) { await writable.abort().catch(()=>{}); throw e; }
}
async function saveOutputFiles(items,platform,notify=()=>{},reuse=true) {
  if(!items.length||items.some(i=>i.platform!==platform))throw Error('현재 플랫폼의 규격으로 먼저 변환해 주세요.');
  let dir=savedOutput?.batch===processedItems&&savedOutput.platform===platform&&reuse?savedOutput.dir:null;
  if(!dir){
    if(!window.showDirectoryPicker)throw Error('Chrome 또는 Edge에서 작업 폴더를 선택해 주세요.');
    const parent=await window.showDirectoryPicker({mode:'readwrite'});
    if(['miri','adobe'].includes(parent.name.toLowerCase())&&parent.name.toLowerCase()!==platform)
      throw Error('다른 플랫폼의 원본 폴더는 보호합니다. 상위 작업 폴더 또는 '+platform+' 폴더를 선택하세요.');
    dir=parent.name.toLowerCase()===platform?parent:await parent.getDirectoryHandle(platform,{create:true});
  }
  const files=[];
  // Preflight the entire batch before writing anything. Identical files are reused.
  for(let n=0;n<items.length;n++){
    const i=items[n];notify('파일 확인 중 '+(n+1)+'/'+items.length);
    const hash=await folderHash(i.blob),old=await existingFile(dir,i.name);
    if(old&&(old.size!==i.blob.size||await folderHash(old)!==hash))
      throw Error('다른 내용의 파일이 이미 있습니다: '+i.name+' · 원본 보호를 위해 다른 작업 폴더를 선택하세요.');
    files.push({item:i,hash,old});
  }
  for(let n=0;n<files.length;n++){
    const f=files[n];notify('폴더 저장 중 '+(n+1)+'/'+files.length);
    if(!f.old)await writeFolderFile(dir,f.item.name,f.item.blob);
    f.file=await (await dir.getFileHandle(f.item.name)).getFile();
    if(f.file.size!==f.item.blob.size||(!f.old&&await folderHash(f.file)!==f.hash))throw Error('저장 파일 확인 실패: '+f.item.name);
  }
  if(processedItems.length!==items.length||items.some((i,n)=>processedItems[n]!==i)||currentPlatform!==platform)throw Error('작업이 바뀌었습니다. 현재 결과를 다시 저장하세요.');
  savedOutput={batch:processedItems,dir,platform,files};
  document.getElementById('folderSaveStatus').textContent='✓ '+files.length+'개 저장 확인 · '+dir.name;
  return savedOutput;
}
saveToFolderBtn.addEventListener('click', trackWork(async () => {
  if(processing||pendingWork>1||!processedItems.length)return;
  saveToFolderBtn.disabled=true;
  try {
    const saved=await saveOutputFiles(processedItems.slice(),currentPlatform,s=>saveToFolderBtn.textContent=s,false);
    await saveMetadataCheckpoint(saved);
  } catch(err) { if(err.name!=='AbortError')alert('폴더 저장 중 오류: '+err.message); }
  finally {saveToFolderBtn.textContent='개별 파일 폴더 저장';saveToFolderBtn.disabled=!processedItems.length;}
}));

downloadAllBtn.addEventListener('click', trackWork(async () => {
  if (processedItems.length === 0) return;
  downloadAllBtn.disabled = true;
  downloadAllBtn.textContent = 'ZIP 압축 중...';

  const zip = new JSZip();
  processedItems.forEach((item) => {
    zip.file(item.name, item.blob);
  });

  const content = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = processedItems.every(i=>i.format==='jpg')?'adobe_stock_photos.zip':processedItems.some(i=>i.quality?.resizeOnly)
    ? `${processedItems[0]?.platform || 'stock'}_converted_elements.zip`
    : `${(sourceImages.length === 1 ? (prefixInput.value.trim() || sourceImages[0].baseName || 'stock_elements') : 'stock_elements')}_png_set.zip`;
  a.click();
  URL.revokeObjectURL(url);

  downloadAllBtn.disabled = false;
  downloadAllBtn.textContent = `이미지 ZIP (${processedItems.length}개)`;
}));

// Set exactly one pHYs chunk without re-encoding image data.
async function injectPngDpi(blob, dpi) {
  const data = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(data.buffer);
  const ppm = Math.round(dpi / .0254);
  const chunk = new Uint8Array(21);
  const cv = new DataView(chunk.buffer);
  cv.setUint32(0,9);
  chunk.set([112,72,89,115],4);
  cv.setUint32(8,ppm); cv.setUint32(12,ppm); chunk[16]=1;
  cv.setUint32(17,crc32(chunk.subarray(4,17)));
  const parts=[data.subarray(0,8)];
  for(let pos=8;pos+12<=data.length;){
    const size=view.getUint32(pos), end=pos+size+12;
    if(end>data.length)throw Error('잘못된 PNG 파일');
    const type=String.fromCharCode(...data.subarray(pos+4,pos+8));
    if(type!=='pHYs')parts.push(data.subarray(pos,end));
    if(type==='IHDR')parts.push(chunk);
    pos=end;
  }
  return new Blob(parts,{type:'image/png'});
}
async function readPngDpi(blob){
  const data=new Uint8Array(await blob.arrayBuffer()), view=new DataView(data.buffer);
  for(let p=8;p+12<=data.length;){
    const len=view.getUint32(p); if(p+len+12>data.length)break;
    if(String.fromCharCode(...data.subarray(p+4,p+8))==='pHYs'&&len===9&&data[p+16]===1)
      return Math.round(Math.min(view.getUint32(p+8),view.getUint32(p+12))*.0254);
    p+=len+12;
  }
  return 0;
}

// Per-cell non-destructive review: click the source background region to toggle
// removal/protection. A fresh PNG and DPI metadata are produced only on Apply.
function openRefiner(item) {
  const {img,sx,sy,sw,sh,opts}=item.source;
  const dialog=document.createElement('dialog');
  dialog.className='refine-dialog';
  dialog.innerHTML='<h2>원본 비교 · 정밀 보정</h2><p class="hint">왼쪽 원본에서 흰색/배경색 영역을 클릭하면 해당 연결 영역을 제거 또는 복원합니다. 오른쪽 어두운 미리보기로 결과를 확인하세요.</p><div class="refine-grid"><figure><figcaption>원본 (영역 선택)</figcaption><canvas class="refine-original"></canvas></figure><figure><figcaption>보정 결과</figcaption><canvas class="refine-result"></canvas></figure></div><label class="checkbox-row"><input type="checkbox" class="refine-cutline" /> 이 요소의 스티커 칼선 제거</label><p class="refine-status" role="status"></p><div class="refine-actions"><button class="btn-sm refine-reset">자동 상태 복원</button><button class="btn-sm refine-undo">실행 취소</button><button class="btn-sm refine-cancel">닫기</button><button class="btn-sm refine-apply">보정 적용</button></div>';
  document.body.append(dialog);
  const original=dialog.querySelector('.refine-original'), preview=dialog.querySelector('.refine-result');
  for(const c of [original,preview]){c.width=sw;c.height=sh;}
  const ctx=original.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(img,sx,sy,sw,sh,0,0,sw,sh);
  const raw=ctx.getImageData(0,0,sw,sh);
  let overrides={...(opts.overrides||{})}, history=[], result;
  let removeCutline=opts.removeCutline!==false;
  const contourToggle=dialog.querySelector(".refine-cutline");contourToggle.checked=removeCutline;
  const status=dialog.querySelector('.refine-status');
  const update=()=>{
    result=IllustMask.apply(raw.data,sw,sh,{...opts,overrides,removeCutline});
    preview.getContext('2d').putImageData(new ImageData(result.data,sw,sh),0,0);
    status.textContent=(result.cutlines?'칼선 제거 완료 · ':'')+'자동 제거된 내부 공간 '+result.holesRemoved+'개 · 보호된 불확실 영역 '+result.ambiguousCount+'개 · 수동 지정 '+Object.keys(overrides).length+'개';
  };
  original.onclick=e=>{
    const rect=original.getBoundingClientRect();
    const x=Math.min(sw-1,Math.max(0,Math.floor((e.clientX-rect.left)*sw/rect.width)));
    const y=Math.min(sh-1,Math.max(0,Math.floor((e.clientY-rect.top)*sh/rect.height)));
    const id=result.labels[y*sw+x],region=result.regions[id];
    if(!region){status.textContent='배경색 후보가 아닙니다. 그림 색상은 보호됩니다.';return;}
    if(region.outside&&region.area>sw*sh*.2){status.textContent='큰 외곽 배경입니다. 내부 빈 공간만 클릭해 보정하세요.';return;}
    history.push({...overrides});
    overrides[id]=region.decision==='remove'?'keep':'remove';
    update();
  };
  contourToggle.onchange=()=>{removeCutline=contourToggle.checked;overrides={};history=[];update();};
  dialog.querySelector('.refine-reset').onclick=()=>{history.push({...overrides});overrides={};update();};
  dialog.querySelector('.refine-undo').onclick=()=>{if(history.length){overrides=history.pop();update();}};
  dialog.querySelector('.refine-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.querySelector('.refine-apply').onclick=async()=>{
    const btn=dialog.querySelector('.refine-apply');btn.disabled=true;
    try {
      const next=await processCell(img,sx,sy,sw,sh,{...opts,overrides,removeCutline},item.name);
      if(!next)throw Error('이미지가 모두 제거되었습니다. 이전 상태를 유지합니다.');
      const i=processedItems.indexOf(item);
      if(i>=0){URL.revokeObjectURL(item.url);processedItems[i]=next;renderResults();}
      dialog.close();
    }catch(err){status.textContent=err.message;btn.disabled=false;}
  };
  update(); dialog.showModal();
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}


// Metadata library: browser-local, indexed by exact output filename.
(() => {
 const $=id=>document.getElementById(id), E=(tag,t)=>{const e=document.createElement(tag);if(t!==undefined)e.textContent=t;return e;};
 const storageKey='illust-cutter-stock-v1';
 let library=Object.create(null);
 try{Object.assign(library,JSON.parse(localStorage.getItem(storageKey)||'{}'));}catch(e){}
 const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(library));}catch(e){msg('브라우저 저장 실패: JSON 백업을 사용하세요.');}};
 const base=s=>String(s).replace(/\.(png|svg|jpe?g|webp)$/i,'');
 const words=s=>(Array.isArray(s)?s.join(','):String(s||'')).split(/[,，\n]/).map(s=>s.trim()).filter(Boolean);
 const uniq=a=>[...new Map(a.map(s=>[s.toLowerCase(),s])).values()];
 const q=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
 const panel=E('section');panel.className='card stock-panel';
 panel.innerHTML=`
  <select hidden id="smPlatform"><option value="miri">미리캔버스</option><option value="adobe">Adobe Stock</option></select>
  <div class="stock-toolbar">
    <h2>제목·키워드</h2><span id="smProgress" class="stock-count" title="제목·키워드 입력 완료 / 전체">0 / 0</span>
    <label class="stock-language"><span id="smPlatformLabel" class="stock-sr-only">미리캔버스 · 언어</span><select id="smLanguage" aria-label="제목 및 키워드 언어"><option value="ko">한국어</option><option value="en">English</option></select></label>
    <button type="button" class="btn secondary compact" id="smImportBtn" title="ChatGPT가 작성한 제목·키워드 JSON 불러오기">AI 결과 불러오기</button>
    <input hidden type="file" id="smImport" accept=".json">
    <button type="button" class="btn secondary compact" id="smReuse" title="같은 원본 파일의 기존 미리캔버스 한국어 메타데이터 가져오기" hidden>한글 재사용</button>
    <div class="stock-toolbar-end"><span id="smBridgeStatus" class="stock-connection" role="status">연결 확인 중…</span><button type="button" class="btn primary compact" id="smSendUpload" title="PNG와 메타데이터를 일러업으로 전달">일러업 전달</button></div>
  </div>
  <div class="stock-keyword-toolbar"><span class="stock-row-label">키워드 도구</span><input type="text" id="smCommon" aria-label="공통 키워드 (쉼표 구분)" placeholder="공통 키워드"><button type="button" class="btn secondary compact" id="smApply">전체 적용</button><button type="button" class="btn secondary compact" id="smPrompt" title="미입력 요소의 AI 제목·키워드 요청서를 복사합니다. ChatGPT에 붙여넣어 요청하세요.">AI 키워드 생성 요청</button><button type="button" class="btn secondary compact" id="smSheet">미리보기 ZIP</button></div>
  <div class="stock-backup-toolbar"><span class="stock-row-label">CSV · 백업</span><button type="button" class="btn secondary compact" id="smCsvBtn">받은 CSV 채우기</button><input hidden type="file" id="smCsv" accept=".csv"><button type="button" class="btn secondary compact" id="smExport">새 CSV 저장</button><button type="button" class="btn secondary compact" id="smSaveFolder">폴더에 메타 저장</button><button type="button" class="btn secondary compact" id="smBackup">메타데이터 JSON 백업</button><button type="button" class="btn secondary compact" id="smZip">이미지 + JSON ZIP</button></div>
  <p id="smStatus" class="stock-status" role="status" aria-live="polite"></p>`;
 resultsGrid.before(panel);
 panel.querySelector('.stock-backup-toolbar').appendChild(downloadAllBtn);
 downloadAllBtn.classList.remove('hidden');
 const msg=(s,kind='info')=>{const el=$('smStatus');el.textContent=s;el.dataset.kind=kind;};
 $('smImportBtn').onclick=()=>$('smImport').click();
 $('smCsvBtn').onclick=()=>$('smCsv').click();
 const mode=()=>$('smPlatform').value;
 let adobeLanguage='en';try{if(localStorage.getItem('illuyo-adobe-language')==='ko')adobeLanguage='ko';}catch(e){}
 const language=(m=mode())=>m==='miri'?'ko':adobeLanguage;
 const slot=(m=mode(),lang=language(m))=>m==='adobe'&&lang==='ko'?'adobe-ko':m;
 const cap=m=>m==='miri'?25:49;
 const get=(name,m=mode(),lang=language(m))=>library[name]?.[slot(m,lang)]||{title:'',keywords:[]};
 const put=(name,m,v,lang=language(m))=>{if(!Object.prototype.hasOwnProperty.call(library,name))library[name]={};library[name][slot(m,lang)]=v;};
 const validate=(v,m,lang=language(m))=>{if(!v.title.trim()||!v.keywords.length)return '제목 또는 키워드 누락';if(m==='adobe'&&v.keywords.length<5)return 'Adobe 키워드 최소 5개 필요';if(v.keywords.length>cap(m))return '키워드 최대 '+cap(m)+'개 초과';if(v.keywords.some(k=>k.length>50||/[,\r\n]/.test(k)))return '키워드 길이 또는 쉼표 확인';if(m==='miri'&&(Array.from(v.title).length>100||!/^[\p{L}\p{N} ]+$/u.test(v.title)))return '제목 100자 이내, 특수기호 제외';if(m==='adobe'&&(Array.from(v.title).length>70||/[,\r\n]/.test(v.title)))return '제목 70자 이내, 쉼표 제외';if(m==='adobe'&&lang==='en'&&/[가-힣]/.test(v.title+' '+v.keywords.join(' ')))return '영어 선택 상태 · 한국어 메타데이터 확인';if(m==='adobe'&&lang==='ko'&&!/[가-힣]/.test(v.title))return '한국어 선택 상태 · 제목 언어 확인';return '';};
 const progress=()=>{const n=processedItems.length,ready=processedItems.filter(i=>!validate(get(i.name),mode())).length;const el=$('smProgress');el.textContent=ready+'/'+n+'개'+(n>ready?' · '+(n-ready)+'개 누락':'');el.setAttribute('aria-label',ready+' / '+n+'개 메타데이터 완료');el.dataset.ready=String(n>0&&ready===n);el.dataset.incomplete=String(n>ready);return {ready,n};};
 const syncLanguage=()=>{const m=mode(),l=$('smLanguage');l.value=language(m);l.disabled=m==='miri';$('smPlatformLabel').textContent=(m==='miri'?'미리캔버스':'Adobe Stock')+' · 메타데이터 언어';$('smReuse').hidden=!(m==='adobe'&&language(m)==='ko');};
  const download=(data,name,type)=>{const b=data instanceof Blob?data:new Blob([data],{type}),u=URL.createObjectURL(b),a=E('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 const oldRender=renderResults;
 renderResults=function(){
  oldRender();
  processBtn.classList.toggle('primary',!processedItems.length);processBtn.classList.toggle('secondary',!!processedItems.length);
  [...resultsGrid.querySelectorAll('.item-card')].forEach((card,i)=>{
   const item=processedItems[i],m=mode(),lang=language(m),v=get(item.name,m,lang),wrap=E('div'),t=E('input'),k=E('textarea'),n=E('small');
   wrap.style.cssText='padding:10px;display:grid;gap:6px';t.placeholder='요소 제목';t.value=v.title;k.placeholder='검색 키워드 (쉼표 구분)';k.rows=4;k.value=v.keywords.join(', ');
   t.setAttribute('aria-label',item.name+' 제목');k.setAttribute('aria-label',item.name+' 키워드');
   [t,k].forEach(x=>x.style.cssText='width:100%;box-sizing:border-box;padding:6px;border:1px solid #aaa;border-radius:6px;font:inherit');
   const update=()=>{const v={title:t.value.trim(),keywords:uniq(words(k.value))};put(item.name,m,v,lang);save();n.textContent=v.keywords.length+'/'+cap(m)+' · '+(validate(v,m)||'입력 완료');progress();};
   t.oninput=k.oninput=update;n.textContent=v.keywords.length+'/'+cap(m)+' · '+(validate(v,m)||'입력 완료');wrap.append(t,k,n);card.append(wrap);
  });
  const {ready,n}=progress();msg(n?(ready===n?'메타데이터 준비 완료. 일러업으로 전달하세요.':(n-ready)+'개 제목 또는 키워드를 입력하세요.'):'먼저 요소를 분리하거나 규격을 변환하세요.','summary');
 };
 $('smPlatform').onchange=()=>{syncLanguage();renderResults();};
 $('smLanguage').onchange=()=>{adobeLanguage=$('smLanguage').value==='ko'?'ko':'en';try{localStorage.setItem('illuyo-adobe-language',adobeLanguage);}catch(e){}syncLanguage();renderResults();};
 $('smReuse').onclick=()=>{let count=0;for(const i of processedItems){const target=get(i.name,'adobe','ko');if(target.title||target.keywords.length)continue;const v=library[i.name]?.miri||library[i.sourceName]?.miri;if(v&&!validate(v,'adobe','ko')){put(i.name,'adobe',{title:v.title,keywords:[...v.keywords]},'ko');count++;}}save();renderResults();const {ready,n}=progress();msg(count+'개 한글 재사용 · '+(n-ready)+'개 미완성'+(n>ready?' (AI 키워드 생성 요청 또는 결과 불러오기)':' · 전체 준비 완료'),n>ready?'info':'ok');};
 syncLanguage();
 $('smApply').onclick=()=>{const m=mode(),common=words($('smCommon').value);for(const i of processedItems){const v=get(i.name,m);put(i.name,m,{title:v.title,keywords:uniq([...common,...v.keywords])});}save();renderResults();};
 $('smBackup').onclick=()=>download(JSON.stringify({version:1,library},null,2),'illust_metadata_library.json','application/json');
 $('smImport').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const d=JSON.parse(await f.text());const m=mode(),lang=language(m);let count=0;const staging=[];
  if(Array.isArray(d)){for(const x of d){const name=String(x.fileName||'');const item=processedItems.find(i=>i.name===name)||(()=>{const matches=processedItems.filter(i=>base(i.name)===name||i.sourceName===name);return matches.length===1?matches[0]:null;})();if(!item)throw Error('파일명 불일치: '+name);const v={title:String(x.elementName||x.title||'').trim(),keywords:uniq(words(x.keywords))};const err=validate(v,m,lang);if(err)throw Error(name+': '+err);staging.push([item.name,m,v,lang]);}}
  else if(d.version===1&&d.library&&typeof d.library==='object'){for(const [name,entry] of Object.entries(d.library)){if(!/\.(png|svg|jpe?g|webp)$/i.test(name))throw Error('잘못된 파일명: '+name);for(const p of ['miri','adobe','adobe-ko'])if(entry[p]){const v={title:String(entry[p].title||''),keywords:uniq(words(entry[p].keywords))};staging.push([name,p==='adobe-ko'?'adobe':p,v,p==='adobe'?'en':'ko']);}}}else throw Error('지원하지 않는 JSON 형식');
  for(const [name,p,v,lang] of staging){put(name,p,v,lang);count++;}save();renderResults();msg(count+'개 메타데이터 가져오기 완료','ok');
 }catch(err){msg(err.message,'error');}finally{e.target.value='';}};
 $('smPrompt').onclick=async()=>{try{
  const m=mode(),lang=language(m),items=processedItems.filter(i=>!!validate(get(i.name,m,lang),m,lang));
  if(!processedItems.length)throw Error('먼저 요소 분리 또는 규격 변환을 완료하세요.');
  if(!items.length){msg('전체 '+processedItems.length+'개 제목·키워드가 이미 준비됐어요.','ok');return;}
  const prompt='현재 열린 일러컷(IlluCut) 화면의 아래 미완성 요소 '+items.length+'개를 각각 확인하고 실제 소재, 색상, 형태, 스타일, 판매 포인트를 분석해 제목과 키워드를 작성해 주세요. '+(m==='miri'?'한국어 제목 100자 이내 특수기호 제외, 최대 25개 키워드':(lang==='ko'?'한국어':'영어')+' 제목 70자 이내, 최대 49개 키워드 (언어 혼합 금지)')+'. 구매자 검색 의도 중심, 중복 및 무관한 키워드 제외. 공통 키워드: '+$('smCommon').value+'. 파일명은 바꾸지 말고 JSON 배열만 반환: [{"fileName":"element_01.png","elementName":"제목","keywords":["키워드"]}]. 다음 파일만 작성하고 기존 입력은 유지하세요: '+items.map(i=>i.name).join(', ');
  await navigator.clipboard.writeText(prompt);msg('AI 요청서 복사됨 · '+items.length+'개 미완성 요소 · ChatGPT에 붙여넣어 요청한 후 AI 결과 불러오기','info');
 }catch(e){msg(e.message,'error');}};
 $('smSheet').onclick=async()=>{try{if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');const z=new JSZip();for(let o=0;o<processedItems.length;o+=18){const batch=processedItems.slice(o,o+18),c=E('canvas');c.width=1050;c.height=300*Math.ceil(batch.length/3);const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);for(let j=0;j<batch.length;j++){const i=batch[j],im=new Image();im.src=i.url;await im.decode();const x=j%3*350,y=Math.floor(j/3)*300,s=Math.min(320/im.width,250/im.height);ctx.drawImage(im,x+(350-im.width*s)/2,y+8,im.width*s,im.height*s);ctx.fillStyle='#222';ctx.font='14px sans-serif';ctx.fillText(i.name,x+8,y+280,334);}z.file('analysis_'+(o/18+1)+'.png',await new Promise(r=>c.toBlob(r,'image/png')));}download(await z.generateAsync({type:'blob'}),'stock_analysis.zip');msg('AI 분석 이미지 모음 완료');}catch(e){msg(e.message);}};
 function parse(s){let rows=[],row=[],v='',quoted=false;s=s.replace(/^\uFEFF/,'');for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===','){row.push(v);v='';}else if(!quoted&&(c==='\r'||c==='\n')){if(c==='\r'&&s[i+1]==='\n')i++;row.push(v);rows.push(row);row=[];v='';}else v+=c;}if(quoted)throw Error('CSV 따옴표 오류');if(row.length||v){row.push(v);rows.push(row);}return rows;}
 const encode=rows=>rows.map(r=>r.map(q).join(',')).join('\r\n')+'\r\n';
 function match(name,m){const n=String(name).trim(),key=slot(m);if(Object.prototype.hasOwnProperty.call(library,n)&&library[n][key])return library[n][key];if(/\.(png|svg|jpe?g|webp)$/i.test(n))return null;const candidates=Object.keys(library).filter(k=>base(k)===n&&library[k][key]);return candidates.length===1?library[candidates[0]][key]:null;}
 saveMetadataCheckpoint=async(saved,lang=language(saved.platform),snapshot=null)=>{
  const m=saved.platform,subset=Object.create(null),rows=[m==='miri'?['fileName','uniqueId','elementName','keywords','tier','contentType']:['Filename','Title','Keywords','Category','Releases']];
  let ready=0;
  for(const [n,{item:i}] of saved.files.entries()){
    const v=snapshot?.[n]||get(i.name,m,lang);
    subset[i.name]={[slot(m,lang)]:{title:v.title,keywords:[...v.keywords]}};
    if(validate(v,m,lang))continue;
    ready++;
    rows.push(m==='miri'?[base(i.name),'',v.title,v.keywords.join(','),'Premium','PNG element']:[i.name,v.title,v.keywords.join(','),'','']);
  }
  const fingerprint=(await folderHash(new Blob([JSON.stringify(saved.files.map(f=>[f.item.name,f.hash]))]))).slice(0,12);
  const stem='illuyo_'+m+'_'+lang+'_'+fingerprint, jsonName=stem+'.json', csvName=stem+'.csv';
  const prior=await existingFile(saved.dir,jsonName);
  if(prior){let priorData;try{priorData=JSON.parse(await prior.text());}catch(e){}if(priorData?.illuyo?.batch!==fingerprint||priorData?.illuyo?.platform!==m||priorData?.illuyo?.language!==lang)throw Error('기존 메타데이터 파일을 보호합니다: '+jsonName);}
  const oldCsv=await existingFile(saved.dir,csvName);
  if(oldCsv&&!prior)throw Error('기존 CSV 보호: '+csvName);
  const complete=ready===saved.files.length&&saved.files.every(f=>f.item.format==='png'||m==='adobe'&&f.item.format==='jpg');
  const record={version:1,library:subset,illuyo:{batch:fingerprint,platform:m,language:lang,ready,total:saved.files.length,files:saved.files.map(f=>({name:f.item.name,sha256:f.hash})),csv:complete?csvName:null}};
  // A partial checkpoint remains usable via JSON import; don't create misleading partial upload CSVs.
  await writeFolderFile(saved.dir,jsonName,JSON.stringify(record,null,2));
  if(complete)await writeFolderFile(saved.dir,csvName,encode(rows));
  document.getElementById('folderSaveStatus').textContent='✓ '+saved.files.length+'개 파일 · 메타 '+ready+'/'+saved.files.length+' · '+saved.dir.name+(complete?' · CSV 저장':' · JSON 저장');
  return {ready,complete};
 };
 $('smSaveFolder').onclick=trackWork(async()=>{
  if(processing||pendingWork>1)return msg('진행 중인 작업을 먼저 마쳐 주세요.');
  $('smSaveFolder').disabled=true;
  try{
    const m=mode(),lang=language(m),saved=await saveOutputFiles(processedItems.slice(),m,s=>msg(s,'busy'));
    const result=await saveMetadataCheckpoint(saved,lang);
    msg(saved.dir.name+' 폴더 · 메타 '+result.ready+'/'+saved.files.length+'개 저장'+(result.complete?' · CSV 완료':' · JSON 중간 저장'),'ok');
  }catch(e){if(e.name!=='AbortError')msg(e.message,'error');}finally{$('smSaveFolder').disabled=false;}
 });
 $('smCsv').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()),rows=parse(s),h=rows[0]||[],m=h.includes('elementName')?'miri':'adobe',fi=h.indexOf(m==='miri'?'fileName':'Filename'),ti=h.indexOf(m==='miri'?'elementName':'Title'),ki=h.indexOf(m==='miri'?'keywords':'Keywords');if([fi,ti,ki].some(i=>i<0))throw Error('플랫폼 CSV 헤더를 확인하세요.');let count=0,miss=[];for(const r of rows.slice(1)){if(!r[fi])continue;const v=match(r[fi],m);if(!v||validate(v,m)){miss.push(r[fi]);continue;}r[ti]=v.title;r[ki]=v.keywords.join(',');count++;}if(!count)throw Error('유효한 파일명 매칭 없음');download(encode(rows),f.name.replace(/\.csv$/i,'')+'_updated_UTF8.csv','text/csv;charset=utf-8');msg(count+'개 업데이트 · 미매칭/미완성 '+miss.length+'개'+(miss.length?' ('+miss.slice(0,10).join(', ')+')':'')+' · 기존 ID 및 기타 열 유지');}catch(err){msg(err.message,'error');}finally{e.target.value='';}};
 $('smExport').onclick=()=>{try{const m=mode(),rows=[m==='miri'?['fileName','uniqueId','elementName','keywords','tier','contentType']:['Filename','Title','Keywords','Category','Releases']];if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');for(const i of processedItems){const v=get(i.name,m),err=validate(v,m);if(err)throw Error(i.name+': '+err);if(m==='miri'&&i.format!=='png')throw Error('미리캔버스 신규 CSV는 PNG만 지원합니다.');rows.push(m==='miri'?[base(i.name),'',v.title,v.keywords.join(','),'Premium','PNG element']:[i.name,v.title,v.keywords.join(','),'','']);}download(encode(rows),m==='miri'?'MiriCanvas_metadata_UTF8.csv':'AdobeStock_metadata_'+language(m).toUpperCase()+'_UTF8.csv','text/csv;charset=utf-8');msg('CSV 저장 완료 · UTF-8 BOM 없음');}catch(e){msg(e.message);}};
 $('smZip').onclick=async()=>{try{if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');const z=new JSZip(),subset=Object.create(null);for(const i of processedItems){z.file(i.name,i.blob);if(library[i.name])subset[i.name]=library[i.name];}z.file('illust_metadata_library.json',JSON.stringify({version:1,library:subset},null,2));download(await z.generateAsync({type:'blob'}),'stock_elements.zip');msg('이미지 + 메타데이터 JSON 다운로드 완료');}catch(e){msg(e.message);}};

 // Package a single platform batch for a private, user-confirmed uploader.
 const bridgeId='adlmcahbgfcdhpoiolghfedhkmobpfnk';
 const bridgeSend=msg=>new Promise((resolve,reject)=>{
  const runtime=window.chrome?.runtime;
  if(!runtime?.sendMessage){reject(Error('일러업 크롬 확장을 설치하고 같은 프로필에서 열어 주세요.'));return;}
  try{runtime.sendMessage(bridgeId,msg,r=>{if(runtime.lastError){reject(Error('업로더 연결 실패: 같은 Chrome 프로필의 확장 설치 상태를 확인하세요.'));return;}if(!r?.ok)reject(Error(r?.error||'업로더 응답 없음'));else resolve(r);});}catch(e){reject(e);}
 });
 bridgeSend({type:'ping'}).then(()=>{const e=$('smBridgeStatus');e.textContent='● 연결됨';e.dataset.connected='true';e.title='일러업 연결됨';},()=>{const e=$('smBridgeStatus');e.textContent='● 미연결';e.dataset.connected='false';e.title='Chrome 일러업 확장 설치 상태 확인';});
 const base64Chunk=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);};
 function uploadName(original,sha256,platform,format='png'){
   let stem=base(original).normalize('NFKC').replace(/[^\p{L}\p{N} _.-]+/gu,' ').replace(/\.{2,}/g,' ').trim().replace(/^\.+/,'').trim();
   if(platform==='adobe')stem=stem.replace(/[^A-Za-z0-9 _.-]/g,' ').trim();
   stem=stem||'element';const suffix='-'+sha256.slice(0,8)+(format==='jpg'?'.jpg':'.png');
   return Array.from(stem).slice(0,(platform==='adobe'?30:160)-suffix.length).join('').trimEnd()+suffix;
 }
 $('smSendUpload').onclick=async()=>{
  if(processing||pendingWork>1)return msg('진행 중인 작업을 먼저 마쳐 주세요.');
  $('smSendUpload').disabled=true;
  $('smLanguage').disabled=true;msg('파일 및 메타데이터 확인 중…','busy');
  try{
   const m=mode(),lang=language(m),items=processedItems.slice(),metadata=items.map(i=>get(i.name,m,lang));if(!items.length)throw Error('먼저 요소 분리 및 규격 변환을 완료하세요.');if(items.length>100)throw Error('한 번에 100개 이하로 나누어 주세요.');
   const invalid=items.map((i,n)=>({name:i.name,error:validate(metadata[n],m,lang)})).filter(i=>i.error);
   if(invalid.length)throw Error(invalid.length+'개 메타데이터 확인 필요 · '+invalid[0].name+': '+invalid[0].error);
   const photo=items.every(i=>i.format==='jpg');if(items.some(i=>i.format==='jpg')&&!photo)throw Error('사진과 PNG 요소는 별도 작업으로 전달하세요.');
   for(const i of items){const w=i.width,h=i.height,short=Math.min(w,h),long=Math.max(w,h);
    if(photo){if(m!=='adobe'||i.platform!=='adobe'||!i.quality?.srgb||w*h<4000000||w*h>100000000||i.blob.size>45000000)throw Error(i.name+': 사진 JPEG 규격 미충족');continue;}
    if(i.platform!==m||i.format!=='png'||!i.quality?.transparent)throw Error(i.name+': 선택 플랫폼의 투명 PNG로 다시 변환하세요.');
    if(m==='adobe'&&(w*h<5000000||w*h>100000000||short<1600||i.blob.size>45000000))throw Error(i.name+': Adobe 출력 규격 미충족');
    if(m==='miri'&&(short<700||long>9800||i.dpi<120||i.blob.size>50*1024*1024))throw Error(i.name+': 미리캔버스 출력 규격 미충족');
   }
   const saved=await saveOutputFiles(items,m,s=>msg(s,'busy'));
   if(items.some((i,n)=>JSON.stringify(get(i.name,m,lang))!==JSON.stringify(metadata[n])))throw Error('메타데이터가 변경되었습니다. 일러업 전달을 다시 눌러 주세요.');
   const checkpoint=await saveMetadataCheckpoint(saved,lang,metadata);if(!checkpoint.complete)throw Error('메타데이터 파일 저장을 완료해 주세요.');
   const ping=await bridgeSend({type:'ping'});
   if(photo&&!ping.stockPhoto)throw Error('사진 업로드는 일러업 0.1.3 이상이 필요합니다.');
   if(m==='adobe'&&lang==='ko'&&!ping.metadataLanguage)throw Error('한국어 Adobe 업로드는 일러업 0.1.1 이상이 필요해요. IceCream Pull 후 확장을 새로고침해 주세요.');
   const rows=[m==='miri'?['fileName','uniqueId','elementName','keywords','tier','contentType']:['Filename','Title','Keywords','Category','Releases']];
   const files=[],seen=new Set(),hashes=new Set();
   for(let n=0;n<items.length;n++){const i=items[n],v=metadata[n];msg('업로드 파일 확인 중 '+(n+1)+'/'+items.length,'busy');const sha256=saved.files[n].hash,name=uploadName(i.name,sha256,m,i.format);if(seen.has(name.toLowerCase())||hashes.has(sha256))throw Error('중복 이미지 파일: '+i.name);seen.add(name.toLowerCase());hashes.add(sha256);
    files.push({name,sourceName:i.name,width:i.width,height:i.height,size:i.blob.size,sha256,title:v.title,keywords:v.keywords});
    rows.push(m==='miri'?[base(name),'',v.title,v.keywords.join(','),'Premium','PNG element']:[name,v.title,v.keywords.join(','),'','']);
   }
   const id=crypto.randomUUID();await bridgeSend({type:'begin',manifest:{version:1,id,platform:m,language:lang,contentKind:photo?'photo':'illustration',files,csv:encode(rows)}});const chunk=512*1024;
   for(let n=0;n<items.length;n++){const i=items[n];msg('일러업 전달 중 '+(n+1)+'/'+items.length+' · '+i.name,'busy');
    const file=saved.files[n].file;for(let offset=0;offset<file.size;offset+=chunk){const data=new Uint8Array(await file.slice(offset,offset+chunk).arrayBuffer());await bridgeSend({type:'part',id,index:n,offset,base64:base64Chunk(data)});}
   }
   await bridgeSend({type:'complete',id});msg('일러업 전달 완료 · 새 창에서 파일과 계정을 확인하세요.','ok');
  }catch(e){if(e.name!=='AbortError')msg(e.message,'error');else msg('폴더 선택 취소 · 전달하지 않았어요.');}finally{$('smSendUpload').disabled=false;syncLanguage();}
 };
 for(const id of ['smSheet','smZip','smPrompt','smSendUpload']) $(id).onclick=trackWork($(id).onclick);
 for(const id of ['smImport','smCsv']) $(id).onchange=trackWork($(id).onchange);
 progress();msg('먼저 요소를 분리하거나 규격을 변환하세요.','summary');
})();
