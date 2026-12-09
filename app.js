const fileInput = document.getElementById('fileInput');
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
const downloadAllBtn = document.getElementById('downloadAllBtn');
const emptyState = document.getElementById('emptyState');
const resultsGrid = document.getElementById('resultsGrid');
const statusText = document.getElementById('statusText');

let sourceImage = null;
let sourceFileName = 'element';
let processedItems = []; // { name, blob, url, width, height, sizeBytes }
let currentBgClass = 'bg-checker';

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
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    loadImageFile(e.dataTransfer.files[0]);
  }
});

fileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    loadImageFile(e.target.files[0]);
  }
});

function loadImageFile(file) {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      sourceImage = img;
      sourceFileName = file.name.replace(/\.[^.]+$/, '');
      sourceInfo.classList.remove('hidden');
      sourceInfo.textContent = `원본: ${file.name} (${img.width} × ${img.height} px)`;
      processBtn.disabled = false;
      processAll();
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}

processBtn.addEventListener('click', processAll);

async function processAll() {
  if (!sourceImage) return;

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
  const prefix = (prefixInput.value || 'element').trim();

  const cellW = Math.floor(sourceImage.width / cols);
  const cellH = Math.floor(sourceImage.height / rows);

  statusText.textContent = `${cols * rows}개 요소 분리 및 ${outputFormat.toUpperCase()} 변환 중...`;
  processBtn.disabled = true;

  let index = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sx = c * cellW;
      const sy = r * cellH;
      const sw = c === cols - 1 ? sourceImage.width - sx : cellW;
      const sh = r === rows - 1 ? sourceImage.height - sy : cellH;

      const item = await processCell(
        sourceImage,
        sx,
        sy,
        sw,
        sh,
        { removeBg, tolerance, feather, targetSize, padding, outputFormat, svgColors },
        `${prefix}_${String(index).padStart(2, '0')}.${outputFormat}`
      );

      if (item) {
        processedItems.push(item);
      }
      index++;
    }
  }

  renderResults();
  processBtn.disabled = false;
  downloadAllBtn.disabled = processedItems.length === 0;
  downloadAllBtn.textContent = `전체 ZIP 다운로드 (${processedItems.length}개)`;
  statusText.textContent = `총 ${processedItems.length}개의 단일 PNG 요소가 미리캔버스 규격으로 준비되었습니다.`;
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

  if (opts.targetSize !== 'original') {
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
  const blob = await injectPngDpi(rawBlob, 120);
  const url = URL.createObjectURL(blob);

  return {
    name: fileName,
    format: 'png',
    blob,
    url,
    width: finalW,
    height: finalH,
    sizeBytes: blob.size,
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
    const isSvg = item.format === 'svg';
    const isSpecOk = isSvg
      ? item.sizeBytes <= 150 * 1024 && longSide <= 6000
      : longSide >= 700 && longSide <= 9800 && item.sizeBytes <= 50 * 1024 * 1024;
    const badgeText = isSpecOk
      ? '규격 충족'
      : isSvg
        ? '150KB 초과'
        : '700px 미만';
    const sizeKB = (item.sizeBytes / 1024).toFixed(1);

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
        <div class="item-dims">${item.width} × ${item.height} px · ${sizeKB} KB · ${isSvg ? '벡터 SVG' : '투명 PNG'}</div>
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
