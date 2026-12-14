const fileInput = document.getElementById('fileInput');
const folderInput = document.getElementById('folderInput');
const dropzone = document.getElementById('dropzone');
const sourceInfo = document.getElementById('sourceInfo');
const colsInput = document.getElementById('colsInput');
const rowsInput = document.getElementById('rowsInput');
const removeBgCheck = document.getElementById('removeBgCheck');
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
const paddingRange = document.getElementById('paddingRange');
const paddingVal = document.getElementById('paddingVal');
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
let currentBgClass = 'bg-checker';
let currentPlatform = 'miri';

const PLATFORM_CONFIG = {
  miri: {
    title: '3. 미리캔버스 규격 출력',
    pngLabel: 'PNG (120dpi · 수채화/일러스트)',
    sizeLabel: '출력 가로 크기 (크롭 후 최소 기준)',
    dpi: 120,
    pills: ['투명 PNG · 120dpi', '가로 1,500px+', 'RGB · 50MB 이하'],
    sizes: [
      { value: '700', label: '가로 700 px (아이콘·캐릭터 최소)' },
      { value: '1500', label: '가로 1,500 px (일러스트 권장)', selected: true },
      { value: '2000', label: '가로 2,000 px (고해상도)' },
      { value: '3000', label: '가로 3,000 px (초고해상도)' },
      { value: 'original', label: '원본 크기 유지' },
    ],
  },
  adobe: {
    title: '3. Adobe Stock 업스케일 출력',
    pngLabel: 'PNG (300dpi · Adobe Stock 권장)',
    sizeLabel: '업스케일 해상도 (크롭 후 최소 4MP 보장)',
    dpi: 300,
    pills: ['투명 PNG · 300dpi', '최소 4MP (400만 화소)+', '45MB 이하'],
    sizes: [
      { value: 'mp:4.2', label: '4.2 MP 자동 업스케일 (4MP 최소 충족 · 권장)', selected: true },
      { value: 'mp:6.0', label: '6.0 MP 고화질 업스케일' },
      { value: 'mp:8.0', label: '8.0 MP 초고화질 업스케일' },
      { value: 'long:4000', label: '긴 변 4,000 px (초대형)' },
    ],
  },
};

function applyPlatformMode(platform) {
  currentPlatform = platform === 'adobe' ? 'adobe' : 'miri';
  const cfg = PLATFORM_CONFIG[currentPlatform];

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

  if (sourceImages.length > 0) {
    processAll();
  }
}

document.querySelectorAll('.platform-tab').forEach((tab) => {
  tab.addEventListener('click', () => applyPlatformMode(tab.dataset.platform));
});

// Range UI bindings
toleranceRange.addEventListener('input', () => {
  toleranceVal.textContent = toleranceRange.value;
});
featherRange.addEventListener('input', () => {
  featherVal.textContent = featherRange.value;
});
paddingRange.addEventListener('input', () => {
  paddingVal.textContent = `${paddingRange.value} px`;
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

folderInput.addEventListener('change', async (e) => {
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
  sourceImages = loaded;
  sourceInfo.classList.remove('hidden');
  sourceInfo.textContent = `폴더 배치: ${files.length}개 이미지 로드됨`;
  processBtn.disabled = false;
  processAll();
});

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

async function loadImageFiles(fileList) {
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
}

processBtn.addEventListener('click', processAll);

async function processAll() {
  if (sourceImages.length === 0) return;

  // Revoke old URLs
  processedItems.forEach((item) => URL.revokeObjectURL(item.url));
  processedItems = [];

  const cols = Math.max(1, Math.min(10, parseInt(colsInput.value, 10) || 3));
  const rows = Math.max(1, Math.min(10, parseInt(rowsInput.value, 10) || 3));
  const removeBg = removeBgCheck.checked;
  const tolerance = parseInt(toleranceRange.value, 10);
  const feather = parseInt(featherRange.value, 10);
  const targetSize = targetSizeSelect.value;
  const outputFormat = outputFormatSelect.value;
  const svgColors = parseInt(svgColorsRange.value, 10);
  const padding = parseInt(paddingRange.value, 10);
  const dpi = PLATFORM_CONFIG[currentPlatform].dpi;
  const customPrefix = (prefixInput.value || '').trim();
  const isBatch = sourceImages.length > 1;

  processBtn.disabled = true;
  saveToFolderBtn.disabled = true;
  downloadAllBtn.disabled = true;

  for (let fIdx = 0; fIdx < sourceImages.length; fIdx++) {
    const { img, baseName } = sourceImages[fIdx];
    const filePrefix = isBatch ? baseName : (customPrefix || 'element');
    const { yCuts, xCutsPerRow } = findSmartGridCuts(img, cols, rows, tolerance);

    statusText.textContent = `[${fIdx + 1}/${sourceImages.length}] ${baseName} 분리 및 ${outputFormat.toUpperCase()} (${dpi}dpi) 변환 중...`;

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
          { removeBg, tolerance, feather, targetSize, padding, outputFormat, svgColors, dpi, platform: currentPlatform },
          `${filePrefix}_${String(index).padStart(2, '0')}.${outputFormat}`
        );

        if (item) {
          processedItems.push(item);
        }
        index++;
      }
    }
  }

  renderResults();
  processBtn.disabled = false;
  saveToFolderBtn.disabled = processedItems.length === 0;
  downloadAllBtn.disabled = processedItems.length === 0;
  downloadAllBtn.textContent = `전체 ZIP 다운로드 (${processedItems.length}개)`;
  statusText.textContent = `총 ${processedItems.length}개의 단일 ${outputFormat.toUpperCase()} 요소가 준비되었습니다.`;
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
  // Sample 4 corners of the cell
  const points = [
    [1, 1],
    [width - 2, 1],
    [1, height - 2],
    [width - 2, height - 2],
  ];
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (const [x, y] of points) {
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const idx = (y * width + x) * 4;
    if (data[idx + 3] > 200) {
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      count++;
    }
  }
  if (count === 0) return [255, 255, 255];
  return [Math.round(rSum / count), Math.round(gSum / count), Math.round(bSum / count)];
}

async function processCell(img, sx, sy, sw, sh, opts, fileName) {
  const workCanvas = document.createElement('canvas');
  workCanvas.width = sw;
  workCanvas.height = sh;
  const ctx = workCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  const imgData = ctx.getImageData(0, 0, sw, sh);
  const data = imgData.data;

  if (opts.removeBg) {
    const [bgR, bgG, bgB] = sampleBackgroundColor(data, sw, sh);
    const tol = opts.tolerance;
    const feather = opts.feather;
    const maxDist = tol + feather;

    const total = sw * sh;
    const visited = new Uint8Array(total);
    const isBg = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const colorDist = (idx) => {
      const p = idx * 4;
      const dr = data[p] - bgR;
      const dg = data[p + 1] - bgG;
      const db = data[p + 2] - bgB;
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };

    // Seed flood-fill from all 4 outer edges of the cell
    for (let x = 0; x < sw; x++) {
      const top = x;
      const bottom = (sh - 1) * sw + x;
      if (!visited[top] && colorDist(top) <= tol) {
        visited[top] = 1;
        isBg[top] = 1;
        queue[tail++] = top;
      }
      if (!visited[bottom] && colorDist(bottom) <= tol) {
        visited[bottom] = 1;
        isBg[bottom] = 1;
        queue[tail++] = bottom;
      }
    }
    for (let y = 1; y < sh - 1; y++) {
      const left = y * sw;
      const right = y * sw + (sw - 1);
      if (!visited[left] && colorDist(left) <= tol) {
        visited[left] = 1;
        isBg[left] = 1;
        queue[tail++] = left;
      }
      if (!visited[right] && colorDist(right) <= tol) {
        visited[right] = 1;
        isBg[right] = 1;
        queue[tail++] = right;
      }
    }

    // BFS: only remove background connected to the outer boundary
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % sw;
      const y = (idx - x) / sw;

      const neighbors = [];
      if (x > 0) neighbors.push(idx - 1);
      if (x < sw - 1) neighbors.push(idx + 1);
      if (y > 0) neighbors.push(idx - sw);
      if (y < sh - 1) neighbors.push(idx + sw);

      for (let n = 0; n < neighbors.length; n++) {
        const nIdx = neighbors[n];
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        if (colorDist(nIdx) <= tol) {
          isBg[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      }
    }

    // Apply transparency to outer background + soft feathering only on boundary pixels
    for (let idx = 0; idx < total; idx++) {
      const p = idx * 4;
      if (isBg[idx]) {
        data[p + 3] = 0;
      } else if (feather > 0) {
        const x = idx % sw;
        const y = (idx - x) / sw;
        const touchesBg =
          (x > 0 && isBg[idx - 1]) ||
          (x < sw - 1 && isBg[idx + 1]) ||
          (y > 0 && isBg[idx - sw]) ||
          (y < sh - 1 && isBg[idx + sw]);
        if (touchesBg) {
          const dist = colorDist(idx);
          if (dist < maxDist) {
            const alphaRatio = Math.max(0, (dist - tol) / feather);
            data[p + 3] = Math.round(data[p + 3] * alphaRatio);
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  // Find bounding box of non-transparent pixels
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const alpha = data[(y * sw + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null; // Empty cell
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  // Calculate output dimensions
  let outContentW = cropW;
  let outContentH = cropH;

  if (opts.targetSize && opts.targetSize.startsWith('mp:')) {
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
    const targetWidth = parseInt(opts.targetSize, 10);
    const scale = targetWidth / cropW;
    outContentW = Math.round(cropW * scale);
    outContentH = Math.round(cropH * scale);
  }

  const finalW = outContentW + opts.padding * 2;
  const finalH = outContentH + opts.padding * 2;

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
    };
  }

  const rawBlob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
  const dpi = opts.dpi || 120;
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
    dpi,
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
    const mp = (item.width * item.height) / 1000000;
    const isSvg = item.format === 'svg';
    const isAdobe = (item.platform || currentPlatform) === 'adobe';
    const isSpecOk = isSvg
      ? item.sizeBytes <= 150 * 1024 && longSide <= 6000
      : isAdobe
        ? mp >= 4.0 && mp <= 100.0 && item.sizeBytes <= 45 * 1024 * 1024
        : longSide >= 700 && longSide <= 9800 && item.sizeBytes <= 50 * 1024 * 1024;
    const badgeText = isSpecOk
      ? (isAdobe && !isSvg ? `${mp.toFixed(1)} MP · 규격 충족` : '규격 충족')
      : isSvg
        ? '150KB 초과'
        : isAdobe
          ? `4MP 미만 (${mp.toFixed(1)} MP)`
          : '700px 미만';
    const sizeKB = (item.sizeBytes / 1024).toFixed(1);
    const dpiLabel = item.dpi || 120;

    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="item-preview ${currentBgClass}">
        <img src="${item.url}" alt="${item.name}" />
      </div>
      <div class="item-meta">
        <div class="item-title-row">
          <span>${item.name}</span>
          <span class="spec-badge ${isSpecOk ? 'pass' : 'warn'}">${badgeText}</span>
        </div>
        <div class="item-dims">${item.width} × ${item.height} px · ${sizeKB} KB · ${isSvg ? '벡터 SVG' : `${dpiLabel}dpi 투명 PNG`}</div>
        <div class="item-actions">
          <button class="btn-sm download-one">${isSvg ? 'SVG' : 'PNG'} 다운로드</button>
        </div>
      </div>
    `;

    card.querySelector('.download-one').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = item.url;
      a.download = item.name;
      a.click();
    });

    resultsGrid.appendChild(card);
  });
}

saveToFolderBtn.addEventListener('click', async () => {
  if (processedItems.length === 0) return;
  if (!window.showDirectoryPicker) {
    alert('이 브라우저는 폴더 직접 저장을 지원하지 않습니다. Chrome 또는 Edge를 사용하거나 ZIP 다운로드를 이용해 주세요.');
    return;
  }

  try {
    const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
    saveToFolderBtn.disabled = true;
    for (let i = 0; i < processedItems.length; i++) {
      const item = processedItems[i];
      saveToFolderBtn.textContent = `저장 중... (${i + 1}/${processedItems.length})`;
      const fileHandle = await dirHandle.getFileHandle(item.name, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(item.blob);
      await writable.close();
    }
    saveToFolderBtn.textContent = `✅ ${processedItems.length}개 저장 완료`;
    setTimeout(() => {
      saveToFolderBtn.textContent = '📁 폴더에 낱개 파일 저장';
      saveToFolderBtn.disabled = false;
    }, 2500);
  } catch (err) {
    if (err.name !== 'AbortError') {
      alert(`폴더 저장 중 오류가 발생했습니다: ${err.message}`);
    }
    saveToFolderBtn.textContent = '📁 폴더에 낱개 파일 저장';
    saveToFolderBtn.disabled = false;
  }
});

downloadAllBtn.addEventListener('click', async () => {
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
  a.download = `${(prefixInput.value || 'miricanvas_elements').trim()}_png_set.zip`;
  a.click();
  URL.revokeObjectURL(url);

  downloadAllBtn.disabled = false;
  downloadAllBtn.textContent = `전체 ZIP 다운로드 (${processedItems.length}개)`;
});

// Inject PNG pHYs chunk for 120 DPI metadata
async function injectPngDpi(blob, dpi) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  // PNG signature (8 bytes) + IHDR chunk (25 bytes) = 33 bytes
  const insertPos = 33;
  const ppm = Math.round(dpi / 0.0254); // pixels per meter (120 DPI -> 4724)

  const chunk = new Uint8Array(21);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9); // data length
  chunk[4] = 0x70; // 'p'
  chunk[5] = 0x48; // 'H'
  chunk[6] = 0x59; // 'Y'
  chunk[7] = 0x73; // 's'
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit: meter
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  const out = new Uint8Array(buf.length + chunk.length);
  out.set(buf.subarray(0, insertPos), 0);
  out.set(chunk, insertPos);
  out.set(buf.subarray(insertPos), insertPos + chunk.length);
  return new Blob([out], { type: 'image/png' });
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
 const panel=E('section');panel.className='card';panel.style.marginBottom='16px';
 panel.innerHTML='<h2>4. 스톡 메타데이터 라이브러리</h2><p>파일명별 제목과 키워드를 저장하고, 플랫폼에서 받은 CSV에 나중에 자동 매칭합니다. 브라우저에 저장되며 JSON 백업으로 다른 기기에서 복원할 수 있습니다.</p><div class="control-group"><label for="smPlatform">편집 언어 및 플랫폼</label><select id="smPlatform"><option value="miri">미리캔버스 · 한국어</option><option value="adobe">Adobe Stock · 영어</option></select></div><div class="control-group"><label for="smCommon">공통 키워드 (쉼표 구분)</label><input id="smCommon" placeholder="크리스마스, 겨울, 수채화"></div><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn secondary" id="smApply">현재 이미지에 공통 키워드 저장</button><button class="btn secondary" id="smSheet">AI 분석 이미지 모음</button><button class="btn secondary" id="smPrompt">AI 분석 지침 복사</button><label class="btn secondary" style="cursor:pointer">AI JSON / 백업 가져오기<input hidden type="file" id="smImport" accept=".json"></label><button class="btn secondary" id="smBackup">전체 JSON 백업</button><label class="btn secondary" style="cursor:pointer">플랫폼 CSV 업데이트<input hidden type="file" id="smCsv" accept=".csv"></label><button class="btn secondary" id="smExport">현재 이미지 CSV</button><button class="btn secondary" id="smZip">이미지 + JSON ZIP</button></div><p id="smStatus" role="status" style="margin-top:10px"></p>';
 resultsGrid.before(panel);
 const msg=s=>$('smStatus').textContent=s;
 const mode=()=>$('smPlatform').value;
 const cap=m=>m==='miri'?25:49;
 const get=(name,m=mode())=>library[name]?.[m]||{title:'',keywords:[]};
 const put=(name,m,v)=>{if(!Object.prototype.hasOwnProperty.call(library,name))library[name]={};library[name][m]=v;};
 const validate=(v,m)=>{if(!v.title.trim()||!v.keywords.length)return '제목 또는 키워드 누락';if(v.keywords.length>cap(m))return '키워드 최대 '+cap(m)+'개 초과';if(m==='miri'&&(Array.from(v.title).length>100||!/^[\p{L}\p{N} ]+$/u.test(v.title)))return '제목 100자 이내, 특수기호 제외';return '';};
 const download=(data,name,type)=>{const b=data instanceof Blob?data:new Blob([data],{type}),u=URL.createObjectURL(b),a=E('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 const oldRender=renderResults;
 renderResults=function(){
  oldRender();
  [...resultsGrid.querySelectorAll('.item-card')].forEach((card,i)=>{
   const item=processedItems[i],m=mode(),v=get(item.name,m),wrap=E('div'),t=E('input'),k=E('textarea'),n=E('small');
   wrap.style.cssText='padding:10px;display:grid;gap:6px';t.placeholder='요소 제목';t.value=v.title;k.placeholder='검색 키워드 (쉼표 구분)';k.rows=4;k.value=v.keywords.join(', ');
   t.setAttribute('aria-label',item.name+' 제목');k.setAttribute('aria-label',item.name+' 키워드');
   [t,k].forEach(x=>x.style.cssText='width:100%;box-sizing:border-box;padding:6px;border:1px solid #aaa;border-radius:6px;font:inherit');
   const update=()=>{const v={title:t.value.trim(),keywords:uniq(words(k.value))};put(item.name,m,v);save();n.textContent=v.keywords.length+'/'+cap(m)+' · '+(validate(v,m)||'입력 완료');};
   t.oninput=k.oninput=update;n.textContent=v.keywords.length+'/'+cap(m)+' · '+(validate(v,m)||'입력 완료');wrap.append(t,k,n);card.append(wrap);
  });
  msg('저장된 파일 '+Object.keys(library).length+'개 · 현재 '+processedItems.length+'개');
 };
 $('smPlatform').onchange=()=>renderResults();
 $('smApply').onclick=()=>{const m=mode(),common=words($('smCommon').value);for(const i of processedItems){const v=get(i.name,m);put(i.name,m,{title:v.title,keywords:uniq([...common,...v.keywords])});}save();renderResults();};
 $('smBackup').onclick=()=>download(JSON.stringify({version:1,library},null,2),'illust_metadata_library.json','application/json');
 $('smImport').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const d=JSON.parse(await f.text());const m=mode();let count=0;const staging=[];
  if(Array.isArray(d)){for(const x of d){const name=String(x.fileName||'');const item=processedItems.find(i=>i.name===name)||processedItems.filter(i=>base(i.name)===name).reduce((a,b)=>a===undefined?b:null,undefined);if(!item)throw Error('파일명 불일치: '+name);const v={title:String(x.elementName||x.title||'').trim(),keywords:uniq(words(x.keywords))};const err=validate(v,m);if(err)throw Error(name+': '+err);staging.push([item.name,m,v]);}}
  else if(d.version===1&&d.library&&typeof d.library==='object'){for(const [name,entry] of Object.entries(d.library)){if(!/\.(png|svg|jpe?g|webp)$/i.test(name))throw Error('잘못된 파일명: '+name);for(const p of ['miri','adobe'])if(entry[p]){const v={title:String(entry[p].title||''),keywords:uniq(words(entry[p].keywords))};staging.push([name,p,v]);}}}else throw Error('지원하지 않는 JSON 형식');
  for(const [name,p,v] of staging){put(name,p,v);count++;}save();renderResults();msg(count+'개 메타데이터 가져오기 완료');
 }catch(err){msg(err.message);}finally{e.target.value='';}};
 $('smPrompt').onclick=async()=>{const m=mode();const prompt='첨부 이미지의 정확한 파일명별 실제 소재, 색상, 형태, 스타일, 판매 포인트를 분석하세요. '+(m==='miri'?'한국어 제목 100자 이내 특수기호 제외, 최대 25개 키워드':'영어 제목, 최대 49개 키워드')+'. 구매자 검색 의도 중심, 중복 및 무관한 키워드 제외. 공통 키워드: '+$('smCommon').value+'. JSON 배열만 반환: [{"fileName":"element_01.png","elementName":"제목","keywords":["키워드"]}]. 파일 목록: '+processedItems.map(i=>i.name).join(', ');try{await navigator.clipboard.writeText(prompt);msg('AI 분석 지침 복사 완료');}catch(e){msg(e.message);}};
 $('smSheet').onclick=async()=>{try{if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');const z=new JSZip();for(let o=0;o<processedItems.length;o+=18){const batch=processedItems.slice(o,o+18),c=E('canvas');c.width=1050;c.height=300*Math.ceil(batch.length/3);const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);for(let j=0;j<batch.length;j++){const i=batch[j],im=new Image();im.src=i.url;await im.decode();const x=j%3*350,y=Math.floor(j/3)*300,s=Math.min(320/im.width,250/im.height);ctx.drawImage(im,x+(350-im.width*s)/2,y+8,im.width*s,im.height*s);ctx.fillStyle='#222';ctx.font='14px sans-serif';ctx.fillText(i.name,x+8,y+280,334);}z.file('analysis_'+(o/18+1)+'.png',await new Promise(r=>c.toBlob(r,'image/png')));}download(await z.generateAsync({type:'blob'}),'stock_analysis.zip');msg('AI 분석 이미지 모음 완료');}catch(e){msg(e.message);}};
 function parse(s){let rows=[],row=[],v='',quoted=false;s=s.replace(/^\uFEFF/,'');for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===','){row.push(v);v='';}else if(!quoted&&(c==='\r'||c==='\n')){if(c==='\r'&&s[i+1]==='\n')i++;row.push(v);rows.push(row);row=[];v='';}else v+=c;}if(quoted)throw Error('CSV 따옴표 오류');if(row.length||v){row.push(v);rows.push(row);}return rows;}
 const encode=rows=>rows.map(r=>r.map(q).join(',')).join('\r\n')+'\r\n';
 function match(name,m){const n=String(name).trim();if(Object.prototype.hasOwnProperty.call(library,n)&&library[n][m])return library[n][m];if(/\.(png|svg|jpe?g|webp)$/i.test(n))return null;const candidates=Object.keys(library).filter(k=>base(k)===n&&library[k][m]);return candidates.length===1?library[candidates[0]][m]:null;}
 $('smCsv').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;const s=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()),rows=parse(s),h=rows[0]||[],m=h.includes('elementName')?'miri':'adobe',fi=h.indexOf(m==='miri'?'fileName':'Filename'),ti=h.indexOf(m==='miri'?'elementName':'Title'),ki=h.indexOf(m==='miri'?'keywords':'Keywords');if([fi,ti,ki].some(i=>i<0))throw Error('플랫폼 CSV 헤더를 확인하세요.');let count=0,miss=[];for(const r of rows.slice(1)){if(!r[fi])continue;const v=match(r[fi],m);if(!v||validate(v,m)){miss.push(r[fi]);continue;}r[ti]=v.title;r[ki]=v.keywords.join(',');count++;}if(!count)throw Error('유효한 파일명 매칭 없음');download(encode(rows),f.name.replace(/\.csv$/i,'')+'_updated_UTF8.csv','text/csv;charset=utf-8');msg(count+'개 업데이트 · 미매칭/미완성 '+miss.length+'개'+(miss.length?' ('+miss.slice(0,10).join(', ')+')':'')+' · 기존 ID 및 기타 열 유지');}catch(err){msg(err.message);}finally{e.target.value='';}};
 $('smExport').onclick=()=>{try{const m=mode(),rows=[m==='miri'?['fileName','uniqueId','elementName','keywords','tier','contentType']:['Filename','Title','Keywords','Category','Releases']];if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');for(const i of processedItems){const v=get(i.name,m),err=validate(v,m);if(err)throw Error(i.name+': '+err);if(m==='miri'&&i.format!=='png')throw Error('미리캔버스 신규 CSV는 PNG만 지원합니다.');rows.push(m==='miri'?[base(i.name),'',v.title,v.keywords.join(','),'Premium','PNG element']:[i.name,v.title,v.keywords.join(','),'','']);}download(encode(rows),m==='miri'?'MiriCanvas_metadata_UTF8.csv':'AdobeStock_metadata_UTF8.csv','text/csv;charset=utf-8');msg('CSV 저장 완료 · UTF-8 BOM 없음');}catch(e){msg(e.message);}};
 $('smZip').onclick=async()=>{try{if(!processedItems.length)throw Error('먼저 이미지를 분리하세요.');const z=new JSZip(),subset=Object.create(null);for(const i of processedItems){z.file(i.name,i.blob);if(library[i.name])subset[i.name]=library[i.name];}z.file('illust_metadata_library.json',JSON.stringify({version:1,library:subset},null,2));download(await z.generateAsync({type:'blob'}),'stock_elements.zip');msg('이미지 + 메타데이터 JSON 다운로드 완료');}catch(e){msg(e.message);}};
 msg('저장된 파일 '+Object.keys(library).length+'개');
})();
