/**
 * UI controller for the local browser-based Image Compressor.
 */
(function () {
  'use strict';

  const state = {
    format: 'image/webp',
    quality: 80,
    maxWidth: 0,
    jpegBg: '#ffffff',
    items: [],
    nextId: 1,
    activeCompareId: null,
    splitPercent: 50,
    recompressTimer: null,
    generation: 0,
  };

  // DOM Elements
  const btnFormatWebp = document.getElementById('btn-format-webp');
  const btnFormatJpeg = document.getElementById('btn-format-jpeg');
  const formatHint = document.getElementById('format-hint');
  const jpegBgPicker = document.getElementById('jpeg-bg-picker');
  const jpegBgInput = document.getElementById('jpeg-bg-input');
  const qualitySlider = document.getElementById('quality-slider');
  const qualityValue = document.getElementById('quality-value');
  const scaleStops = Array.from(document.querySelectorAll('.scale-stop'));
  const maxWidthSelect = document.getElementById('max-width-select');

  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const windowDropOverlay = document.getElementById('window-drop-overlay');
  const statusBanner = document.getElementById('status-banner');

  const queueSection = document.getElementById('queue-section');
  const summaryCount = document.getElementById('summary-count');
  const summarySizes = document.getElementById('summary-sizes');
  const summarySavings = document.getElementById('summary-savings');
  const btnClearAll = document.getElementById('btn-clear-all');
  const btnDownloadAll = document.getElementById('btn-download-all');
  const downloadAllLabel = document.getElementById('download-all-label');
  const imageList = document.getElementById('image-list');

  // Compare Modal Elements
  const compareModal = document.getElementById('compare-modal');
  const compareModalTitle = document.getElementById('compare-modal-title');
  const compareModalMeta = document.getElementById('compare-modal-meta');
  const compareDownloadBtn = document.getElementById('compare-download-btn');
  const compareCloseBtn = document.getElementById('compare-close-btn');
  const compareFrame = document.getElementById('compare-frame');
  const compareImgOriginal = document.getElementById('compare-img-original');
  const compareImgCompressed = document.getElementById('compare-img-compressed');
  const compareBeforeClip = document.getElementById('compare-before-clip');
  const compareDivider = document.getElementById('compare-divider');
  const compareLabelBefore = document.getElementById('compare-label-before');
  const compareLabelAfter = document.getElementById('compare-label-after');

  // Feature check: WebP encoding
  if (!window.ImageCompressor.supportsWebpEncoding()) {
    state.format = 'image/jpeg';
    btnFormatWebp.disabled = true;
    btnFormatWebp.classList.remove('active');
    btnFormatWebp.setAttribute('aria-checked', 'false');
    btnFormatJpeg.classList.add('active');
    btnFormatJpeg.setAttribute('aria-checked', 'true');
    jpegBgPicker.classList.remove('hidden');
    formatHint.textContent = 'Universal compatibility. Transparent areas use the fill color.';
    statusBanner.textContent =
      'Your browser does not support WebP encoding, so JPEG has been selected automatically.';
    statusBanner.classList.remove('hidden');
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
    const mb = kb / 1024;
    return `${mb.toFixed(mb >= 100 ? 0 : 2)} MB`;
  }

  function formatSavings(originalSize, compressedSize) {
    if (!originalSize || compressedSize == null) {
      return { text: '', isSaved: true };
    }
    const diff = originalSize - compressedSize;
    const pct = Math.round((Math.abs(diff) / originalSize) * 100);
    if (diff >= 0) {
      return { text: `-${pct}%`, isSaved: true };
    }
    return { text: `+${pct}%`, isSaved: false };
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function isLikelyImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico|heic|heif|tiff?)$/i.test(file.name || '');
  }

  function addFiles(fileList) {
    const incoming = Array.from(fileList || []).filter(isLikelyImageFile);
    if (incoming.length === 0) {
      if (fileList && fileList.length > 0) {
        statusBanner.textContent = 'No supported image files were found in that selection.';
        statusBanner.classList.remove('hidden');
      }
      return;
    }

    statusBanner.classList.add('hidden');

    const newItems = incoming.map((file) => {
      const id = state.nextId++;
      return {
        id,
        file,
        originalUrl: URL.createObjectURL(file),
        compressedUrl: null,
        compressedBlob: null,
        outputName: window.ImageCompressor.getOutputFilename(file.name, state.format),
        originalWidth: null,
        originalHeight: null,
        width: null,
        height: null,
        status: 'pending',
        error: null,
      };
    });

    state.items.push(...newItems);
    render();
    processItems(newItems, state.generation);
  }

  async function processItems(itemsToProcess, generation) {
    const concurrency = 3;
    let index = 0;

    async function worker() {
      while (index < itemsToProcess.length) {
        if (generation !== state.generation) return;
        const item = itemsToProcess[index++];
        if (!state.items.includes(item)) continue;

        item.status = 'processing';
        item.error = null;
        renderRow(item);

        try {
          const result = await window.ImageCompressor.compressImage(item.file, {
            format: state.format,
            quality: state.quality / 100,
            maxWidth: state.maxWidth,
            jpegBg: state.jpegBg,
          });

          if (generation !== state.generation || !state.items.includes(item)) {
            return;
          }

          if (item.compressedUrl) {
            URL.revokeObjectURL(item.compressedUrl);
          }

          item.compressedBlob = result.blob;
          item.compressedUrl = URL.createObjectURL(result.blob);
          item.outputName = result.outputName;
          item.originalWidth = result.originalWidth;
          item.originalHeight = result.originalHeight;
          item.width = result.width;
          item.height = result.height;
          item.status = 'done';
        } catch (err) {
          if (generation !== state.generation || !state.items.includes(item)) {
            return;
          }
          item.status = 'error';
          item.error = err && err.message ? err.message : 'Could not compress this image.';
        }

        renderRow(item);
        renderSummary();
        if (state.activeCompareId === item.id && item.status === 'done') {
          updateCompareModalContent(item);
        }
      }
    }

    const workers = [];
    for (let i = 0; i < Math.min(concurrency, itemsToProcess.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
  }

  function scheduleRecompressAll() {
    clearTimeout(state.recompressTimer);
    if (state.items.length === 0) return;

    state.recompressTimer = setTimeout(() => {
      state.generation += 1;
      const gen = state.generation;
      for (const item of state.items) {
        item.status = 'pending';
        item.error = null;
        item.outputName = window.ImageCompressor.getOutputFilename(item.file.name, state.format);
      }
      render();
      processItems([...state.items], gen);
    }, 160);
  }

  function removeItem(id) {
    const idx = state.items.findIndex((item) => item.id === id);
    if (idx === -1) return;
    const [removed] = state.items.splice(idx, 1);
    if (removed.originalUrl) URL.revokeObjectURL(removed.originalUrl);
    if (removed.compressedUrl) URL.revokeObjectURL(removed.compressedUrl);

    if (state.activeCompareId === id) {
      closeCompareModal();
    }
    render();
  }

  function clearAll() {
    state.generation += 1;
    for (const item of state.items) {
      if (item.originalUrl) URL.revokeObjectURL(item.originalUrl);
      if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
    }
    state.items = [];
    closeCompareModal();
    render();
  }

  // Rendering
  function render() {
    const hasItems = state.items.length > 0;
    queueSection.classList.toggle('hidden', !hasItems);
    dropZone.classList.toggle('compact', hasItems);

    imageList.innerHTML = '';
    for (const item of state.items) {
      const li = document.createElement('li');
      li.className = 'image-row';
      li.dataset.id = String(item.id);
      imageList.appendChild(li);
      populateRowElement(li, item);
    }

    renderSummary();
  }

  function renderRow(item) {
    const li = imageList.querySelector(`li[data-id="${item.id}"]`);
    if (li) {
      populateRowElement(li, item);
    }
  }

  function populateRowElement(li, item) {
    const thumbSrc = item.compressedUrl || item.originalUrl;
    const isDone = item.status === 'done' && item.compressedBlob;
    const isWorking = item.status === 'pending' || item.status === 'processing';

    let dimsText = '';
    if (item.width && item.height) {
      if (item.originalWidth !== item.width || item.originalHeight !== item.height) {
        dimsText = `${item.originalWidth} x ${item.originalHeight} to ${item.width} x ${item.height}`;
      } else {
        dimsText = `${item.width} x ${item.height}`;
      }
    }

    let sizeHtml = '';
    if (isWorking) {
      sizeHtml = `
        <span class="status-working">
          <span class="spinner" aria-hidden="true"></span>
          Compressing...
        </span>
      `;
    } else if (isDone) {
      const savings = formatSavings(item.file.size, item.compressedBlob.size);
      const deltaClass = savings.isSaved ? 'delta-text' : 'delta-text neutral';
      sizeHtml = `
        <span class="size-pair">${formatBytes(item.file.size)} to <strong>${formatBytes(item.compressedBlob.size)}</strong></span>
        <span class="${deltaClass}">${savings.text}</span>
      `;
    } else if (item.status === 'error') {
      sizeHtml = `<span class="delta-text neutral">Failed</span>`;
    }

    li.innerHTML = `
      <button type="button" class="thumb-trigger" data-action="compare" ${isDone ? '' : 'disabled'} aria-label="Compare ${escapeHtml(item.outputName)}">
        <img src="${thumbSrc}" alt="" loading="lazy">
      </button>
      <div class="file-info">
        <p class="file-name" title="${escapeHtml(item.outputName)}">${escapeHtml(item.outputName)}</p>
        <p class="file-meta">${dimsText ? `${dimsText}, ` : ''}source ${escapeHtml(item.file.name)}</p>
        ${item.error ? `<p class="file-error">${escapeHtml(item.error)}</p>` : ''}
      </div>
      <div class="size-col">${sizeHtml}</div>
      <div class="row-actions">
        <button type="button" class="row-link" data-action="compare" ${isDone ? '' : 'disabled'}>Compare</button>
        <button type="button" class="row-link row-link-primary" data-action="download" ${isDone ? '' : 'disabled'}>Download</button>
        <button type="button" class="close-btn danger" data-action="remove" aria-label="Remove ${escapeHtml(item.file.name)}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    `;
  }

  function renderSummary() {
    const total = state.items.length;
    const doneItems = state.items.filter((i) => i.status === 'done' && i.compressedBlob);
    const workingCount = state.items.filter(
      (i) => i.status === 'pending' || i.status === 'processing'
    ).length;

    summaryCount.textContent = `${total} ${total === 1 ? 'image' : 'images'}`;

    if (doneItems.length > 0) {
      const origTotal = doneItems.reduce((sum, i) => sum + i.file.size, 0);
      const compTotal = doneItems.reduce((sum, i) => sum + i.compressedBlob.size, 0);
      summarySizes.textContent = `${formatBytes(origTotal)} to ${formatBytes(compTotal)}`;

      const diff = origTotal - compTotal;
      const pct = origTotal > 0 ? Math.round((Math.abs(diff) / origTotal) * 100) : 0;
      summarySavings.classList.remove('hidden');
      if (diff >= 0) {
        summarySavings.classList.remove('neutral');
        summarySavings.textContent = `Saved ${formatBytes(diff)} (${pct}%)`;
      } else {
        summarySavings.classList.add('neutral');
        summarySavings.textContent = `+${formatBytes(Math.abs(diff))} (${pct}%)`;
      }
    } else {
      summarySizes.textContent = workingCount > 0 ? 'Compressing...' : '';
      summarySavings.classList.add('hidden');
    }

    btnDownloadAll.disabled = doneItems.length === 0 || workingCount > 0;
    downloadAllLabel.textContent =
      doneItems.length === 1 ? 'Download image' : `Download all (${doneItems.length}) as .zip`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Compare Modal
  function openCompareModal(item) {
    if (!item || item.status !== 'done' || !item.compressedBlob) return;
    state.activeCompareId = item.id;
    updateCompareModalContent(item);
    setSplitPercent(50);
    compareModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    compareDivider.focus();
  }

  function updateCompareModalContent(item) {
    compareModalTitle.textContent = item.outputName;
    const savings = formatSavings(item.file.size, item.compressedBlob.size);
    const formatLabel = state.format === 'image/webp' ? 'WebP' : 'JPEG';
    compareModalMeta.textContent = `${item.width} x ${item.height}, ${formatBytes(item.file.size)} to ${formatBytes(item.compressedBlob.size)} (${savings.text})`;
    compareImgOriginal.src = item.originalUrl;
    compareImgCompressed.src = item.compressedUrl;
    compareLabelBefore.textContent = `Original (${formatBytes(item.file.size)})`;
    compareLabelAfter.textContent = `${formatLabel} ${state.quality}% (${formatBytes(item.compressedBlob.size)})`;
  }

  function closeCompareModal() {
    state.activeCompareId = null;
    compareModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function setSplitPercent(pct) {
    const clamped = Math.min(100, Math.max(0, pct));
    state.splitPercent = clamped;
    compareBeforeClip.style.clipPath = `inset(0 ${100 - clamped}% 0 0)`;
    compareDivider.style.left = `${clamped}%`;
    compareDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
  }

  function updateSplitFromPointer(clientX) {
    const rect = compareFrame.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(pct);
  }

  // Event Listeners: Settings
  function setFormat(format) {
    if (state.format === format) return;
    state.format = format;
    const isWebp = format === 'image/webp';
    btnFormatWebp.classList.toggle('active', isWebp);
    btnFormatWebp.setAttribute('aria-checked', String(isWebp));
    btnFormatJpeg.classList.toggle('active', !isWebp);
    btnFormatJpeg.setAttribute('aria-checked', String(!isWebp));
    jpegBgPicker.classList.toggle('hidden', isWebp);
    formatHint.textContent = isWebp
      ? 'Smaller files with transparency support.'
      : 'Universal compatibility. Transparent areas use the fill color.';
    scheduleRecompressAll();
  }

  btnFormatWebp.addEventListener('click', () => setFormat('image/webp'));
  btnFormatJpeg.addEventListener('click', () => setFormat('image/jpeg'));

  jpegBgInput.addEventListener('input', () => {
    state.jpegBg = jpegBgInput.value;
    scheduleRecompressAll();
  });

  function updateQualityUI(val) {
    state.quality = Number(val);
    qualitySlider.value = String(state.quality);
    qualityValue.textContent = `${state.quality}%`;
    for (const stop of scaleStops) {
      stop.classList.toggle('active', Number(stop.dataset.quality) === state.quality);
    }
  }

  qualitySlider.addEventListener('input', () => {
    updateQualityUI(qualitySlider.value);
    scheduleRecompressAll();
  });

  for (const stop of scaleStops) {
    stop.addEventListener('click', () => {
      updateQualityUI(stop.dataset.quality);
      scheduleRecompressAll();
    });
  }

  maxWidthSelect.addEventListener('change', () => {
    state.maxWidth = Number(maxWidthSelect.value) || 0;
    scheduleRecompressAll();
  });

  // Event Listeners: Drop Zone & File Input
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files.length > 0) {
      addFiles(fileInput.files);
      fileInput.value = '';
    }
  });

  // Full-window drag and drop
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    dragDepth += 1;
    windowDropOverlay.classList.remove('hidden');
    dropZone.classList.add('drag-over');
  });

  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });

  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes('Files')) return;
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      windowDropOverlay.classList.add('hidden');
      dropZone.classList.remove('drag-over');
    }
  });

  window.addEventListener('drop', (e) => {
    if (!e.dataTransfer) return;
    e.preventDefault();
    dragDepth = 0;
    windowDropOverlay.classList.add('hidden');
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  });

  // Paste images from clipboard
  window.addEventListener('paste', (e) => {
    if (!e.clipboardData || !e.clipboardData.files || e.clipboardData.files.length === 0) return;
    addFiles(e.clipboardData.files);
  });

  // Queue Actions
  imageList.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn || actionBtn.disabled) return;
    const row = actionBtn.closest('.image-row');
    if (!row) return;
    const id = Number(row.dataset.id);
    const item = state.items.find((i) => i.id === id);
    if (!item) return;

    const action = actionBtn.dataset.action;
    if (action === 'download' && item.compressedBlob) {
      triggerDownload(item.compressedBlob, item.outputName);
    } else if (action === 'compare') {
      openCompareModal(item);
    } else if (action === 'remove') {
      removeItem(id);
    }
  });

  btnClearAll.addEventListener('click', clearAll);

  btnDownloadAll.addEventListener('click', async () => {
    const doneItems = state.items.filter((i) => i.status === 'done' && i.compressedBlob);
    if (doneItems.length === 0) return;

    if (doneItems.length === 1) {
      triggerDownload(doneItems[0].compressedBlob, doneItems[0].outputName);
      return;
    }

    btnDownloadAll.disabled = true;
    const prevLabel = downloadAllLabel.textContent;
    downloadAllLabel.textContent = 'Building .zip...';
    try {
      const zipBlob = await window.LocalZip.createZipBlob(
        doneItems.map((item) => ({
          name: item.outputName,
          blob: item.compressedBlob,
        }))
      );
      const formatTag = state.format === 'image/webp' ? 'webp' : 'jpeg';
      triggerDownload(zipBlob, `compressed-images-${formatTag}.zip`);
    } finally {
      downloadAllLabel.textContent = prevLabel;
      renderSummary();
    }
  });

  // Compare Modal Interactions
  compareCloseBtn.addEventListener('click', closeCompareModal);
  compareModal.addEventListener('click', (e) => {
    if (e.target === compareModal) closeCompareModal();
  });

  compareDownloadBtn.addEventListener('click', () => {
    const item = state.items.find((i) => i.id === state.activeCompareId);
    if (item && item.compressedBlob) {
      triggerDownload(item.compressedBlob, item.outputName);
    }
  });

  let isDraggingSplit = false;
  compareFrame.addEventListener('pointerdown', (e) => {
    isDraggingSplit = true;
    compareFrame.setPointerCapture(e.pointerId);
    updateSplitFromPointer(e.clientX);
  });

  compareFrame.addEventListener('pointermove', (e) => {
    if (!isDraggingSplit) return;
    updateSplitFromPointer(e.clientX);
  });

  compareFrame.addEventListener('pointerup', (e) => {
    isDraggingSplit = false;
    if (compareFrame.hasPointerCapture(e.pointerId)) {
      compareFrame.releasePointerCapture(e.pointerId);
    }
  });

  compareDivider.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPercent(state.splitPercent - 5);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPercent(state.splitPercent + 5);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.activeCompareId !== null) {
      closeCompareModal();
    }
  });
})();
