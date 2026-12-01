(() => {
  'use strict';

  const DEFAULT_PALETTE = [
    '#a4f46b', '#10131c', '#252b38', '#414b5c', '#626f82', '#8998a9', '#b8c5d2', '#e1e8e8',
    '#481c2d', '#7b2638', '#b2384b', '#e45b62', '#ff8580', '#ffb5a5', '#ffd4c5', '#fff0e8',
    '#542b25', '#8a3e2e', '#bd5a36', '#e77a3f', '#ffa34e', '#ffc06d', '#ffda96', '#fff0c2',
    '#51402b', '#83602e', '#b18a3b', '#d7b94c', '#f1d96b', '#fff09a', '#d6ed9a',
    '#31523d', '#3a805a', '#49a878', '#77c99a', '#a5e3b8', '#d2f3d7', '#245e63', '#2f9290',
    '#c0fa82', '#50bdb1', '#77d8c5', '#a7eee1', '#d8fff5', '#244a70', '#326fa4', '#438fce', '#73a7ff',
    '#9bbdff', '#cbdcff', '#40366f', '#6350a0', '#876dca', '#a98de8', '#bd91ff', '#dfc7ff',
    '#6a3d6d', '#994e83', '#c76c9c', '#ed91ac', '#ffb6c9', '#ffd5e0', '#e8c8a8', '#bca28d'
  ];
  const STORAGE_KEY = 'pixelforge.project.v1';
  const MAX_HISTORY = 60;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const dom = {
    canvas: $('#artCanvas'),
    canvasStage: $('#canvasStage'),
    canvasWrap: $('#canvasWrap'),
    canvasChecker: $('#canvasChecker'),
    pixelGridOverlay: $('#pixelGridOverlay'),
    framesStrip: $('#framesStrip'),
    frameTemplate: $('#frameTemplate'),
    projectName: $('#projectName'),
    saveStatus: $('#saveStatus'),
    toastRegion: $('#toastRegion'),
    canvasSizeSelect: $('#canvasSizeSelect'),
    startScreen: $('#startScreen'),
    startSizeInput: $('#startSizeInput'),
    startSizeEcho: $('#startSizeEcho'),
    resumeProjectBtn: $('#resumeProjectBtn'),
    onionOpacityInput: $('#onionOpacityInput'),
    copyPreviousFrameInput: $('#copyPreviousFrameInput'),
    onionSkinInput: $('#onionSkinInput'),
    onionOpacityValue: $('#onionOpacityValue'),
    canvasDimensions: $('#canvasDimensions'),
    statusCanvas: $('#statusCanvas'),
    zoomValue: $('#zoomValue'),
    statusZoom: $('#statusZoom'),
    statusTool: $('#statusTool'),
    cursorPosition: $('#cursorPosition'),
    paletteGrid: $('#paletteGrid'),
    paletteCount: $('#paletteCount'),
    colorPicker: $('#colorPicker'),
    activeColorHex: $('#activeColorHex'),
    frameDurationInput: $('#frameDurationInput'),
    fpsInput: $('#fpsInput'),
    frameCountLabel: $('#frameCountLabel'),
    exportDialog: $('#exportDialog'),
    exportFrameInfo: $('#exportFrameInfo'),
    gridOpacityInput: $('#gridOpacityInput'),
    gridOpacityValue: $('#gridOpacityValue'),
    filledShapeToggle: $('#filledShapeToggle'),
    gridToggleBtn: $('#gridToggleBtn'),
    playBtn: $('#playBtn'),
    brushSizeInput: $('#brushSizeInput'),
    brushSizeValue: $('#brushSizeValue'),
    importDialog: $('#importDialog'),
    sizeChoiceDialog: $('#sizeChoiceDialog'),
    singlePngInput: $('#singlePngInput'),
    sequencePngInput: $('#sequencePngInput'),
    sizeChoiceDescription: $('#sizeChoiceDescription')
  };

  const state = {
    size: 32,
    height: 32,
    zoom: 12,
    brushSize: 1,
    tool: 'pencil',
    color: DEFAULT_PALETTE[0],
    palette: [...DEFAULT_PALETTE],
    frames: [],
    selectedFrame: 0,
    gridVisible: true,
    gridOpacity: 14,
    onionSkin: true,
    copyPreviousFrame: false,
    onionOpacity: 24,
    filledShapes: false,
    drawing: false,
    dragStart: null,
    lastPoint: null,
    previewEnd: null,
    undoStack: [],
    redoStack: [],
    isPlaying: false,
    playbackTimer: null,
    playbackIndex: 0,
    saveTimer: null,
    pendingImport: null
  };

  const ctx = dom.canvas.getContext('2d', { alpha: true });
  ctx.imageSmoothingEnabled = false;

  function createFrame(pixels = null, duration = 120) {
    return {
      pixels: pixels ? new Uint8ClampedArray(pixels) : new Uint8ClampedArray(state.size * state.height * 4),
      duration,
      undo: [],
      redo: []
    };
  }

  function currentFrame() { return state.frames[state.selectedFrame]; }

  function hexToRgba(hex) {
    const normalized = hex.replace('#', '');
    return [parseInt(normalized.slice(0, 2), 16), parseInt(normalized.slice(2, 4), 16), parseInt(normalized.slice(4, 6), 16), 255];
  }

  function rgbaToHex(r, g, b) {
    return `#${[r, g, b].map(value => value.toString(16).padStart(2, '0')).join('')}`;
  }

  function scheduleSave() {
    dom.saveStatus.textContent = 'SAVING…';
    window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(saveProject, 350);
  }

  function saveProject() {
    const payload = {
      version: 1,
      name: dom.projectName.value,
      size: state.size,
      height: state.height,
      brushSize: state.brushSize,
      zoom: state.zoom,
      color: state.color,
      palette: state.palette,
      onionSkin: state.onionSkin,
      copyPreviousFrame: state.copyPreviousFrame,
      onionOpacity: state.onionOpacity,
      selectedFrame: state.selectedFrame,
      frames: state.frames.map(frame => ({ pixels: Array.from(frame.pixels), duration: frame.duration }))
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      dom.saveStatus.textContent = 'SAVED LOCALLY';
    } catch (error) {
      dom.saveStatus.textContent = 'SAVE UNAVAILABLE';
      console.warn('Pixel Forge: local save unavailable.', error);
    }
  }

  function loadProject() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !Array.isArray(data.frames) || !data.frames.length) return false;
      const size = Number(data.size);
      const height = Number(data.height || data.size);
      if (!Number.isInteger(size) || !Number.isInteger(height) || size < 1 || height < 1 || size > 512 || height > 512) return false;
      state.size = size;
      state.height = height;
      state.brushSize = clamp(Number(data.brushSize) || 1, 1, 16);
      state.zoom = Math.min(24, Math.max(3, Number(data.zoom) || 12));
      const savedPalette = Array.isArray(data.palette) ? data.palette.filter(color => /^#[0-9a-f]{6}$/i.test(color)) : [];
      state.palette = [...DEFAULT_PALETTE, ...savedPalette.filter(color => !DEFAULT_PALETTE.includes(color.toLowerCase()))].slice(0, 64);
      state.color = /^#[0-9a-f]{6}$/i.test(data.color) ? data.color : state.palette[0];
      state.onionSkin = data.onionSkin === undefined ? true : Boolean(data.onionSkin);
      state.copyPreviousFrame = Boolean(data.copyPreviousFrame);
      state.onionOpacity = clamp(Number(data.onionOpacity) || 24, 5, 45);
      state.frames = data.frames.slice(0, 120).map(item => {
        const source = Array.isArray(item.pixels) ? item.pixels : [];
        const expected = size * height * 4;
        const pixels = new Uint8ClampedArray(expected);
        pixels.set(source.slice(0, expected));
        return createFrame(pixels, Math.min(2000, Math.max(20, Number(item.duration) || 120)));
      });
      if (!state.frames.length) state.frames = [createFrame()];
      state.selectedFrame = Math.min(state.frames.length - 1, Math.max(0, Number(data.selectedFrame) || 0));
      dom.projectName.value = typeof data.name === 'string' ? data.name.slice(0, 40) : 'untitled_sprite';
      syncCanvasSizeSelect();
      return true;
    } catch (error) {
      console.warn('Pixel Forge: could not restore saved project.', error);
      return false;
    }
  }

  function sortPngFiles(files) {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return [...files].filter(file => /\.png$/i.test(file.name)).sort((a, b) => collator.compare(a.webkitRelativePath || a.name, b.webkitRelativePath || b.name));
  }

  async function getPngDimensions(file) {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      const dimensions = { width: bitmap.width, height: bitmap.height };
      bitmap.close?.();
      return dimensions;
    }
    const image = await loadImageElement(file);
    const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
    URL.revokeObjectURL(image.dataset.objectUrl);
    return dimensions;
  }

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => { image.dataset.objectUrl = objectUrl; resolve(image); };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error(`Не удалось прочитать ${file.name}`)); };
      image.src = objectUrl;
    });
  }

  async function loadPngPixels(file, targetWidth, targetHeight) {
    let source;
    let sourceWidth;
    let sourceHeight;
    let release = () => {};
    if (typeof createImageBitmap === 'function') {
      source = await createImageBitmap(file);
      sourceWidth = source.width;
      sourceHeight = source.height;
      release = () => source.close?.();
    } else {
      source = await loadImageElement(file);
      sourceWidth = source.naturalWidth;
      sourceHeight = source.naturalHeight;
      release = () => URL.revokeObjectURL(source.dataset.objectUrl);
    }
    const buffer = document.createElement('canvas');
    buffer.width = targetWidth;
    buffer.height = targetHeight;
    const bufferCtx = buffer.getContext('2d', { willReadFrequently: true });
    bufferCtx.clearRect(0, 0, targetWidth, targetHeight);
    bufferCtx.imageSmoothingEnabled = false;
    const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
    const drawWidth = Math.max(1, Math.round(sourceWidth * scale));
    const drawHeight = Math.max(1, Math.round(sourceHeight * scale));
    const drawX = Math.floor((targetWidth - drawWidth) / 2);
    const drawY = Math.floor((targetHeight - drawHeight) / 2);
    bufferCtx.drawImage(source, drawX, drawY, drawWidth, drawHeight);
    release();
    return new Uint8ClampedArray(bufferCtx.getImageData(0, 0, targetWidth, targetHeight).data);
  }

  function openImportSizeChoice(pending) {
    state.pendingImport = pending;
    const countText = pending.kind === 'sequence' ? `${pending.files.length} кадров` : 'Один PNG-файл';
    const sizeText = `${pending.sourceWidth} × ${pending.sourceHeight} px`;
    const currentText = `${state.size} × ${state.height} px`;
    const extra = pending.mixedDimensions ? ' В папке есть кадры с разными исходными размерами — они будут вписаны в общий холст с сохранением пропорций.' : '';
    dom.sizeChoiceDescription.textContent = `${countText}: исходный размер ${sizeText}. Текущий холст: ${currentText}.${extra} Выбери способ импорта.`;
    const nativeButton = $('#nativeSizeImportBtn');
    const tooLarge = pending.sourceWidth < 1 || pending.sourceHeight < 1 || pending.sourceWidth > 512 || pending.sourceHeight > 512;
    nativeButton.disabled = tooLarge;
    nativeButton.title = tooLarge ? 'Исходный размер превышает лимит 512 px по стороне' : '';
    if (tooLarge) dom.sizeChoiceDescription.textContent += ' Исходный размер превышает лимит редактора 512 px по стороне; доступна только подгонка.';
    dom.sizeChoiceDialog.showModal();
  }

  async function importPngFiles(files, kind) {
    const pngFiles = sortPngFiles(files);
    if (!pngFiles.length) { toast('В выбранном источнике не найдено PNG-файлов'); return; }
    if (kind === 'sequence' && state.frames.length >= 120) { toast('Таймлайн достиг лимита 120 кадров'); return; }
    const cappedFiles = kind === 'sequence' ? pngFiles.slice(0, Math.max(0, 120 - state.frames.length)) : [pngFiles[0]];
    if (!cappedFiles.length) { toast('Нет свободного места для новых кадров'); return; }
    try {
      const entries = [];
      for (const file of cappedFiles) {
        const dimensions = await getPngDimensions(file);
        if (!dimensions.width || !dimensions.height) throw new Error(`Некорректные размеры у ${file.name}`);
        entries.push({ file, ...dimensions });
      }
      const first = entries[0];
      const mixedDimensions = entries.some(entry => entry.width !== first.width || entry.height !== first.height);
      const differsFromCanvas = entries.some(entry => entry.width !== state.size || entry.height !== state.height);
      const pending = {
        kind,
        files: entries,
        sourceWidth: first.width,
        sourceHeight: first.height,
        mixedDimensions
      };
      if (differsFromCanvas || mixedDimensions) openImportSizeChoice(pending);
      else await performPngImport(pending, state.size, state.height);
    } catch (error) {
      console.error('PNG import failed:', error);
      toast(error.message || 'Не удалось прочитать PNG-файл');
    } finally {
      if (!dom.sizeChoiceDialog.open) { dom.singlePngInput.value = ''; dom.sequencePngInput.value = ''; }
    }
  }

  async function performPngImport(pending, targetWidth, targetHeight) {
    if (!pending) return;
    if (targetWidth > 512 || targetHeight > 512) { toast('Максимальный размер холста — 512 px по каждой стороне'); return; }
    try {
      if (targetWidth !== state.size || targetHeight !== state.height) resizeProject(targetWidth, targetHeight);
      if (pending.kind === 'single') {
        const pixels = await loadPngPixels(pending.files[0].file, state.size, state.height);
        snapshot();
        currentFrame().pixels = pixels;
        renderAll(); scheduleSave();
        toast(`PNG импортирован: ${pending.files[0].width} × ${pending.files[0].height} px`);
      } else {
        const duration = Math.round(1000 / clamp(Number(dom.fpsInput.value) || 8, 1, 24));
        const importedFrames = [];
        for (const entry of pending.files) {
          const pixels = await loadPngPixels(entry.file, state.size, state.height);
          importedFrames.push(createFrame(pixels, duration));
        }
        const insertionIndex = state.selectedFrame + 1;
        state.frames.splice(insertionIndex, 0, ...importedFrames);
        state.selectedFrame = insertionIndex;
        state.undoStack = []; state.redoStack = [];
        renderAll(); scheduleSave();
        const mismatchCount = pending.files.filter(entry => entry.width !== targetWidth || entry.height !== targetHeight).length;
        toast(`Импортировано кадров: ${importedFrames.length}${mismatchCount ? ` · адаптировано: ${mismatchCount}` : ''}`);
      }
    } catch (error) {
      console.error('PNG import failed:', error);
      toast(error.message || 'Ошибка при импорте PNG');
    } finally {
      state.pendingImport = null;
      if (dom.sizeChoiceDialog.open) dom.sizeChoiceDialog.close();
      dom.singlePngInput.value = '';
      dom.sequencePngInput.value = '';
    }
  }

  function cancelPngImport() {
    state.pendingImport = null;
    if (dom.sizeChoiceDialog.open) dom.sizeChoiceDialog.close();
    dom.singlePngInput.value = '';
    dom.sequencePngInput.value = '';
  }

  function setCanvasDimensions() {
    dom.canvas.width = state.size;
    dom.canvas.height = state.height;
    ctx.imageSmoothingEnabled = false;
    dom.canvasDimensions.textContent = `${state.size} × ${state.height} PX`;
    dom.statusCanvas.textContent = `${state.size} × ${state.height}`;
    dom.brushSizeInput.value = String(state.brushSize);
    dom.brushSizeValue.textContent = `${state.brushSize} px`;
    fitCanvas(false);
  }

  function fitCanvas(showToast = false) {
    const bounds = dom.canvasStage.getBoundingClientRect();
    const availableWidth = Math.max(100, bounds.width - 94);
    const availableHeight = Math.max(100, bounds.height - 112);
    const fitZoom = Math.min(28, Math.min(availableWidth / state.size, availableHeight / state.height));
    state.zoom = Math.max(0.2, Math.floor(fitZoom * 10) / 10);
    applyZoom();
    if (showToast) toast('Масштаб холста подогнан');
  }

  function applyZoom() {
    const canvasWidth = state.size * state.zoom;
    const canvasHeight = state.height * state.zoom;
    dom.canvas.style.width = `${canvasWidth}px`;
    dom.canvas.style.height = `${canvasHeight}px`;
    dom.canvasChecker.style.width = `${canvasWidth}px`;
    dom.canvasChecker.style.height = `${canvasHeight}px`;
    dom.pixelGridOverlay.style.setProperty('--grid-cell-size', `${state.zoom}px`);
    dom.pixelGridOverlay.style.setProperty('--grid-major-cell-size', `${state.zoom * 8}px`);
    dom.pixelGridOverlay.style.opacity = state.gridVisible ? String(state.gridOpacity / 100) : '0';
    dom.pixelGridOverlay.hidden = !state.gridVisible || state.zoom < 4;
    dom.zoomValue.textContent = `${state.zoom}×`;
    dom.statusZoom.textContent = `${state.zoom}× ZOOM`;
    scheduleSave();
  }

  function getCompositePixels(frame, previousFrame = null) {
    const composite = new Uint8ClampedArray(frame.pixels);
    if (!previousFrame || !state.onionSkin) return composite;
    const ghost = previousFrame.pixels;
    const ghostAlpha = Math.round(255 * state.onionOpacity / 100);
    for (let i = 0; i < composite.length; i += 4) {
      if (composite[i + 3] === 0 && ghost[i + 3] > 0) {
        // Soft magenta ghost makes the previous silhouette visible without competing with the current frame.
        composite[i] = 255;
        composite[i + 1] = 112;
        composite[i + 2] = 158;
        composite[i + 3] = ghostAlpha;
      }
    }
    return composite;
  }

  function renderCanvas(frame = currentFrame(), preview = false) {
    if (!frame) return;
    ctx.clearRect(0, 0, state.size, state.height);
    const previous = state.onionSkin && !state.isPlaying && state.selectedFrame > 0 ? state.frames[state.selectedFrame - 1] : null;
    let displayFrame = frame;
    if (preview && state.dragStart && state.previewEnd) {
      const temporary = new Uint8ClampedArray(frame.pixels);
      if (state.tool === 'line') drawLineInto(temporary, state.dragStart, state.previewEnd, state.color);
      if (state.tool === 'rect') drawRectInto(temporary, state.dragStart, state.previewEnd, state.color, state.filledShapes);
      if (state.tool === 'ellipse') drawEllipseInto(temporary, state.dragStart, state.previewEnd, state.color, state.filledShapes);
      displayFrame = { pixels: temporary };
    }
    const pixels = getCompositePixels(displayFrame, previous);
    ctx.putImageData(new ImageData(pixels, state.size, state.height), 0, 0);

  }

  function renderFrameThumb(frame, canvas) {
    const thumbCtx = canvas.getContext('2d');
    thumbCtx.imageSmoothingEnabled = false;
    const temp = document.createElement('canvas');
    temp.width = state.size;
    temp.height = state.height;
    temp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(frame.pixels), state.size, state.height), 0, 0);
    thumbCtx.clearRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / state.size, canvas.height / state.height);
    const drawWidth = Math.max(1, Math.round(state.size * scale));
    const drawHeight = Math.max(1, Math.round(state.height * scale));
    thumbCtx.drawImage(temp, Math.floor((canvas.width - drawWidth) / 2), Math.floor((canvas.height - drawHeight) / 2), drawWidth, drawHeight);
  }

  function renderTimeline() {
    $$('.frame-card', dom.framesStrip).forEach(node => node.remove());
    state.frames.forEach((frame, index) => {
      const card = dom.frameTemplate.content.firstElementChild.cloneNode(true);
      card.dataset.frameIndex = String(index);
      card.setAttribute('aria-label', `Кадр ${index + 1}`);
      card.classList.toggle('selected', index === state.selectedFrame);
      $('.frame-number', card).textContent = String(index + 1).padStart(2, '0');
      $('.frame-duration', card).textContent = `${frame.duration}ms`;
      renderFrameThumb(frame, $('canvas', card));
      dom.framesStrip.insertBefore(card, $('#addFrameCardBtn'));
    });
    dom.frameCountLabel.textContent = `${String(state.frames.length).padStart(2, '0')} FRAME${state.frames.length === 1 ? '' : 'S'}`;
    dom.frameDurationInput.value = String(currentFrame().duration);
    dom.exportFrameInfo.textContent = `${state.frames.length} FRAME${state.frames.length === 1 ? '' : 'S'} · ${state.size} × ${state.height}`;
    const nextMode = state.copyPreviousFrame ? 'копия прошлого' : (state.onionSkin ? 'пустой · призрак включён' : 'пустой · без призрака');
    $('#timelineHint').textContent = `${state.frames.length > 1 ? `Кадр ${state.selectedFrame + 1}/${state.frames.length} · ` : ''}Следующий: ${nextMode}`;
  }

  function renderPalette() {
    $$('.swatch', dom.paletteGrid).forEach(node => node.remove());
    state.palette.forEach(color => {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'swatch';
      swatch.dataset.color = color;
      swatch.setAttribute('aria-label', `Цвет ${color}`);
      swatch.style.setProperty('--swatch', color);
      swatch.classList.toggle('selected', color.toLowerCase() === state.color.toLowerCase());
      dom.paletteGrid.append(swatch);
    });
    dom.paletteCount.textContent = `${String(state.palette.length).padStart(2, '0')} COLORS`;
  }

  function selectColor(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    state.color = color.toLowerCase();
    dom.colorPicker.value = state.color;
    dom.activeColorHex.textContent = state.color.toUpperCase();
    renderPalette();
    scheduleSave();
  }

  function setTool(tool) {
    state.tool = tool;
    $$('.tool-button[data-tool]').forEach(button => button.classList.toggle('active', button.dataset.tool === tool));
    const toolNames = { pencil: 'PENCIL TOOL', eraser: 'ERASER TOOL', spray: 'SPRAY TOOL', fill: 'FILL TOOL', eyedropper: 'EYEDROPPER TOOL', replace: 'COLOR REPLACE TOOL', line: 'LINE TOOL', rect: 'RECTANGLE TOOL', ellipse: 'ELLIPSE TOOL', lighten: 'LIGHTEN TOOL', darken: 'DARKEN TOOL' };
    dom.statusTool.textContent = toolNames[tool] || 'PENCIL TOOL';
    dom.canvas.style.cursor = tool === 'eyedropper' ? 'copy' : tool === 'fill' || tool === 'replace' ? 'cell' : 'crosshair';
  }

  function snapshot() {
    state.undoStack.push(new Uint8ClampedArray(currentFrame().pixels));
    if (state.undoStack.length > MAX_HISTORY) state.undoStack.shift();
    state.redoStack = [];
  }

  function undo() {
    if (!state.frames.length || !state.undoStack.length) return;
    state.redoStack.push(new Uint8ClampedArray(currentFrame().pixels));
    currentFrame().pixels = state.undoStack.pop();
    renderCanvas(); renderTimeline(); scheduleSave();
  }

  function redo() {
    if (!state.frames.length || !state.redoStack.length) return;
    state.undoStack.push(new Uint8ClampedArray(currentFrame().pixels));
    currentFrame().pixels = state.redoStack.pop();
    renderCanvas(); renderTimeline(); scheduleSave();
  }

  function writePixel(pixels, x, y, color) {
    if (x < 0 || y < 0 || x >= state.size || y >= state.height) return;
    const offset = (y * state.size + x) * 4;
    if (color === null) {
      pixels[offset] = 0; pixels[offset + 1] = 0; pixels[offset + 2] = 0; pixels[offset + 3] = 0;
    } else {
      const rgba = hexToRgba(color);
      pixels[offset] = rgba[0]; pixels[offset + 1] = rgba[1]; pixels[offset + 2] = rgba[2]; pixels[offset + 3] = 255;
    }
  }

  function stampBrush(pixels, centerX, centerY, color, brushSize = state.brushSize) {
    const size = clamp(Math.round(brushSize) || 1, 1, 16);
    const startX = Math.floor(centerX - (size - 1) / 2);
    const startY = Math.floor(centerY - (size - 1) / 2);
    for (let y = startY; y < startY + size; y++) {
      for (let x = startX; x < startX + size; x++) writePixel(pixels, x, y, color);
    }
  }

  function drawLineInto(pixels, from, to, color, brushSize = state.brushSize) {
    let x0 = from.x, y0 = from.y, x1 = to.x, y1 = to.y;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    while (true) {
      stampBrush(pixels, x0, y0, color, brushSize);
      if (x0 === x1 && y0 === y1) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x0 += sx; }
      if (twice <= dx) { error += dx; y0 += sy; }
    }
  }

  function drawRectInto(pixels, from, to, color, filled) {
    const left = Math.min(from.x, to.x), right = Math.max(from.x, to.x);
    const top = Math.min(from.y, to.y), bottom = Math.max(from.y, to.y);
    if (filled) {
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) writePixel(pixels, x, y, color);
      return;
    }
    drawLineInto(pixels, { x: left, y: top }, { x: right, y: top }, color);
    drawLineInto(pixels, { x: right, y: top }, { x: right, y: bottom }, color);
    drawLineInto(pixels, { x: right, y: bottom }, { x: left, y: bottom }, color);
    drawLineInto(pixels, { x: left, y: bottom }, { x: left, y: top }, color);
  }

  function drawEllipseInto(pixels, from, to, color, filled) {
    const left = Math.min(from.x, to.x), right = Math.max(from.x, to.x);
    const top = Math.min(from.y, to.y), bottom = Math.max(from.y, to.y);
    if (left === right && top === bottom) { stampBrush(pixels, left, top, color); return; }
    const rx = Math.max(0.5, (right - left) / 2);
    const ry = Math.max(0.5, (bottom - top) / 2);
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const innerScale = Math.max(0, 1 - (state.brushSize / Math.max(1, Math.min(rx, ry))));
    const innerLimit = innerScale * innerScale;
    for (let y = Math.max(0, top - state.brushSize); y <= Math.min(state.height - 1, bottom + state.brushSize); y++) {
      for (let x = Math.max(0, left - state.brushSize); x <= Math.min(state.size - 1, right + state.brushSize); x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const distance = dx * dx + dy * dy;
        if (filled ? distance <= 1.08 : distance <= 1.18 && distance >= innerLimit) writePixel(pixels, x, y, color);
      }
    }
  }

  function sprayAt(point) {
    const pixels = currentFrame().pixels;
    const radiusLimit = Math.max(1, state.brushSize * 1.55);
    const drops = Math.max(12, state.brushSize * state.brushSize * 3);
    for (let i = 0; i < drops; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * radiusLimit;
      if (Math.random() > 0.78) continue;
      writePixel(pixels, Math.round(point.x + Math.cos(angle) * radius), Math.round(point.y + Math.sin(angle) * radius), state.color);
    }
  }

  function shadePixel(pixels, x, y, amount) {
    if (x < 0 || y < 0 || x >= state.size || y >= state.height) return;
    const size = state.brushSize;
    const startX = Math.floor(x - (size - 1) / 2);
    const startY = Math.floor(y - (size - 1) / 2);
    for (let py = startY; py < startY + size; py++) {
      for (let px = startX; px < startX + size; px++) {
        if (px < 0 || py < 0 || px >= state.size || py >= state.height) continue;
        const offset = (py * state.size + px) * 4;
        if (pixels[offset + 3] === 0) continue;
        pixels[offset] = clamp(pixels[offset] + amount, 0, 255);
        pixels[offset + 1] = clamp(pixels[offset + 1] + amount, 0, 255);
        pixels[offset + 2] = clamp(pixels[offset + 2] + amount, 0, 255);
      }
    }
  }

  function shadeLineInto(pixels, from, to, amount) {
    let x0 = from.x, y0 = from.y, x1 = to.x, y1 = to.y;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    while (true) {
      shadePixel(pixels, x0, y0, amount);
      if (x0 === x1 && y0 === y1) break;
      const twice = 2 * error;
      if (twice >= dy) { error += dy; x0 += sx; }
      if (twice <= dx) { error += dx; y0 += sy; }
    }
  }

  function replaceColorAt(point) {
    const pixels = currentFrame().pixels;
    const start = (point.y * state.size + point.x) * 4;
    const target = [pixels[start], pixels[start + 1], pixels[start + 2], pixels[start + 3]];
    if (target[3] === 0) return false;
    const replacement = hexToRgba(state.color);
    if (target.every((value, index) => value === replacement[index])) return false;
    let changed = false;
    const size = state.brushSize;
    const startX = Math.floor(point.x - (size - 1) / 2);
    const startY = Math.floor(point.y - (size - 1) / 2);
    for (let y = startY; y < startY + size; y++) {
      for (let x = startX; x < startX + size; x++) {
        if (x < 0 || y < 0 || x >= state.size || y >= state.height) continue;
        const offset = (y * state.size + x) * 4;
        if (pixels[offset] === target[0] && pixels[offset + 1] === target[1] && pixels[offset + 2] === target[2] && pixels[offset + 3] === target[3]) {
          pixels.set(replacement, offset);
          changed = true;
        }
      }
    }
    return changed;
  }

  function sampleBrushColor(point) {
    const pixels = currentFrame().pixels;
    const size = state.brushSize;
    const startX = Math.floor(point.x - (size - 1) / 2);
    const startY = Math.floor(point.y - (size - 1) / 2);
    const counts = new Map();
    for (let y = startY; y < startY + size; y++) {
      for (let x = startX; x < startX + size; x++) {
        if (x < 0 || y < 0 || x >= state.size || y >= state.height) continue;
        const offset = (y * state.size + x) * 4;
        if (pixels[offset + 3] === 0) continue;
        const color = rgbaToHex(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
        counts.set(color, (counts.get(color) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  }

  function floodFill(startX, startY, targetColor) {
    const pixels = currentFrame().pixels;
    const size = state.brushSize;
    const brushStartX = Math.floor(startX - (size - 1) / 2);
    const brushStartY = Math.floor(startY - (size - 1) / 2);
    const matchesTarget = (x, y, target) => {
      if (x < 0 || y < 0 || x >= state.size || y >= state.height) return false;
      const offset = (y * state.size + x) * 4;
      return pixels[offset] === target[0] && pixels[offset + 1] === target[1] && pixels[offset + 2] === target[2] && pixels[offset + 3] === target[3];
    };
    let changed = false;
    const visited = new Uint8Array(state.size * state.height);
    for (let seedY = brushStartY; seedY < brushStartY + size; seedY++) {
      for (let seedX = brushStartX; seedX < brushStartX + size; seedX++) {
        if (seedX < 0 || seedY < 0 || seedX >= state.size || seedY >= state.height) continue;
        const seedIndex = seedY * state.size + seedX;
        if (visited[seedIndex]) continue;
        const seedOffset = seedIndex * 4;
        const target = [pixels[seedOffset], pixels[seedOffset + 1], pixels[seedOffset + 2], pixels[seedOffset + 3]];
        const replacement = targetColor ? [...hexToRgba(targetColor)] : [0, 0, 0, 0];
        if (target.every((value, index) => value === replacement[index])) { visited[seedIndex] = 1; continue; }
        const stack = [[seedX, seedY]];
        while (stack.length) {
          const [x, y] = stack.pop();
          if (x < 0 || y < 0 || x >= state.size || y >= state.height) continue;
          const index = y * state.size + x;
          if (visited[index] || !matchesTarget(x, y, target)) continue;
          visited[index] = 1;
          writePixel(pixels, x, y, targetColor);
          changed = true;
          stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
      }
    }
    return changed;
  }

  function canvasPoint(event) {
    const rect = dom.canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / rect.width * state.size);
    const y = Math.floor((event.clientY - rect.top) / rect.height * state.height);
    return { x: Math.min(state.size - 1, Math.max(0, x)), y: Math.min(state.height - 1, Math.max(0, y)) };
  }

  function updateCursor(point) {
    dom.cursorPosition.textContent = `X: ${String(point.x + 1).padStart(2, '0')} / Y: ${String(point.y + 1).padStart(2, '0')}`;
  }

  function onCanvasPointerDown(event) {
    if (state.isPlaying || event.button !== 0) return;
    event.preventDefault();
    const point = canvasPoint(event);
    updateCursor(point);
    state.drawing = true;
    state.dragStart = point;
    state.lastPoint = point;
    try { dom.canvas.setPointerCapture(event.pointerId); } catch (_) { /* Capture is optional. */ }

    if (state.tool === 'eyedropper') {
      const sampledColor = sampleBrushColor(point);
      if (sampledColor) selectColor(sampledColor);
      state.drawing = false;
      return;
    }
    if (state.tool === 'fill') {
      snapshot();
      if (!floodFill(point.x, point.y, state.color)) state.undoStack.pop();
      renderCanvas(); renderTimeline(); scheduleSave();
      state.drawing = false;
      return;
    }
    if (state.tool === 'replace') {
      snapshot();
      if (!replaceColorAt(point)) state.undoStack.pop();
      renderCanvas(); renderTimeline(); scheduleSave();
      state.drawing = false;
      return;
    }
    snapshot();
    if (state.tool === 'pencil' || state.tool === 'eraser') {
      stampBrush(currentFrame().pixels, point.x, point.y, state.tool === 'eraser' ? null : state.color);
      renderCanvas();
    } else if (state.tool === 'spray') {
      sprayAt(point);
      renderCanvas();
    } else if (state.tool === 'lighten' || state.tool === 'darken') {
      shadePixel(currentFrame().pixels, point.x, point.y, state.tool === 'lighten' ? 28 : -28);
      renderCanvas();
    } else {
      state.previewEnd = point;
      renderCanvas(currentFrame(), true);
    }
  }

  function onCanvasPointerMove(event) {
    const point = canvasPoint(event);
    updateCursor(point);
    if (!state.drawing || state.isPlaying) return;
    if (state.tool === 'pencil' || state.tool === 'eraser') {
      drawLineInto(currentFrame().pixels, state.lastPoint, point, state.tool === 'eraser' ? null : state.color);
      state.lastPoint = point;
      renderCanvas();
    } else if (state.tool === 'spray') {
      sprayAt(point); state.lastPoint = point; renderCanvas();
    } else if (state.tool === 'lighten' || state.tool === 'darken') {
      shadeLineInto(currentFrame().pixels, state.lastPoint, point, state.tool === 'lighten' ? 28 : -28);
      state.lastPoint = point; renderCanvas();
    } else if (state.tool === 'line' || state.tool === 'rect' || state.tool === 'ellipse') {
      state.previewEnd = point;
      renderCanvas(currentFrame(), true);
    }
  }

  function onCanvasPointerUp(event) {
    if (!state.drawing) return;
    if (state.tool === 'line') drawLineInto(currentFrame().pixels, state.dragStart, state.previewEnd || state.dragStart, state.color);
    if (state.tool === 'rect') drawRectInto(currentFrame().pixels, state.dragStart, state.previewEnd || state.dragStart, state.color, state.filledShapes);
    if (state.tool === 'ellipse') drawEllipseInto(currentFrame().pixels, state.dragStart, state.previewEnd || state.dragStart, state.color, state.filledShapes);
    state.drawing = false;
    state.dragStart = null;
    state.lastPoint = null;
    state.previewEnd = null;
    renderCanvas();
    renderTimeline();
    scheduleSave();
    try { dom.canvas.releasePointerCapture(event.pointerId); } catch (_) { /* Pointer may already be released. */ }
  }

  function addFrame(copyCurrent = state.copyPreviousFrame) {
    if (!currentFrame()) return;
    const source = copyCurrent ? currentFrame().pixels : null;
    const frame = createFrame(source, Math.round(1000 / clamp(Number(dom.fpsInput.value) || 8, 1, 24)));
    state.frames.splice(state.selectedFrame + 1, 0, frame);
    state.selectedFrame += 1;
    state.undoStack = []; state.redoStack = [];
    renderAll(); scheduleSave();
    toast(copyCurrent
      ? 'Новый кадр создан как полная копия предыдущего'
      : (state.onionSkin ? 'Пустой кадр создан · прошлый кадр виден призраком' : 'Создан пустой кадр'));
  }

  function deleteFrame() {
    if (state.frames.length === 1) { toast('В проекте должен остаться хотя бы один кадр'); return; }
    state.frames.splice(state.selectedFrame, 1);
    state.selectedFrame = Math.min(state.selectedFrame, state.frames.length - 1);
    state.undoStack = []; state.redoStack = [];
    renderAll(); scheduleSave();
    toast('Кадр удалён');
  }

  function selectFrame(index) {
    if (state.isPlaying || index < 0 || index >= state.frames.length) return;
    state.selectedFrame = index;
    state.undoStack = []; state.redoStack = [];
    renderAll(); scheduleSave();
  }

  function resizeProject(newWidth, newHeight = newWidth) {
    if (!Number.isInteger(newWidth) || !Number.isInteger(newHeight) || newWidth < 1 || newHeight < 1 || newWidth > 512 || newHeight > 512 || (newWidth === state.size && newHeight === state.height)) return;
    const oldWidth = state.size;
    const oldHeight = state.height;
    state.frames.forEach(frame => {
      const next = new Uint8ClampedArray(newWidth * newHeight * 4);
      for (let y = 0; y < newHeight; y++) {
        for (let x = 0; x < newWidth; x++) {
          const oldX = Math.min(oldWidth - 1, Math.floor(x * oldWidth / newWidth));
          const oldY = Math.min(oldHeight - 1, Math.floor(y * oldHeight / newHeight));
          const oldOffset = (oldY * oldWidth + oldX) * 4;
          const newOffset = (y * newWidth + x) * 4;
          next.set(frame.pixels.subarray(oldOffset, oldOffset + 4), newOffset);
        }
      }
      frame.pixels = next;
      frame.undo = []; frame.redo = [];
    });
    state.size = newWidth;
    state.height = newHeight;
    state.undoStack = []; state.redoStack = [];
    syncCanvasSizeSelect();
    setCanvasDimensions();
    renderAll(); scheduleSave();
    toast(`Размер холста изменён: ${newWidth} × ${newHeight}`);
  }

  function syncCanvasSizeSelect() {
    const existingCustom = $('option[data-custom-size="true"]', dom.canvasSizeSelect);
    if (existingCustom) existingCustom.remove();
    const isSquarePreset = state.size === state.height && [...dom.canvasSizeSelect.options].some(option => Number(option.value) === state.size);
    if (isSquarePreset) {
      dom.canvasSizeSelect.value = String(state.size);
      return;
    }
    const custom = document.createElement('option');
    custom.value = `${state.size}x${state.height}`;
    custom.textContent = `${state.size} × ${state.height} (импорт)`;
    custom.dataset.customSize = 'true';
    dom.canvasSizeSelect.append(custom);
    dom.canvasSizeSelect.value = custom.value;
  }

  function renderAll() {
    renderCanvas();
    renderTimeline();
    renderPalette();
    dom.colorPicker.value = state.color;
    dom.activeColorHex.textContent = state.color.toUpperCase();
    syncCanvasSizeSelect();
    dom.frameDurationInput.value = String(currentFrame().duration);
    dom.gridToggleBtn.setAttribute('aria-pressed', String(state.gridVisible));
    dom.onionSkinInput.checked = state.onionSkin;
    dom.copyPreviousFrameInput.checked = state.copyPreviousFrame;
    dom.onionOpacityInput.value = String(state.onionOpacity);
    dom.onionOpacityValue.textContent = `${state.onionOpacity}%`;
    dom.gridOpacityInput.value = String(state.gridOpacity);
    dom.gridOpacityValue.textContent = `${state.gridOpacity}%`;
    dom.filledShapeToggle.checked = state.filledShapes;
    applyZoom();
  }

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  function toast(message) {
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    dom.toastRegion.append(node);
    window.setTimeout(() => node.remove(), 2600);
  }

  function safeFilename(extension) {
    const base = (dom.projectName.value.trim() || 'pixel_forge').replace(/[^a-z0-9а-яё_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'pixel_forge';
    return `${base}.${extension}`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function makeCanvasFromPixels(pixels, width, height) {
    const output = document.createElement('canvas');
    output.width = width; output.height = height;
    const outputCtx = output.getContext('2d');
    outputCtx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
    return output;
  }

  function exportPng() {
    const canvas = makeCanvasFromPixels(currentFrame().pixels, state.size, state.height);
    canvas.toBlob(blob => {
      if (!blob) { toast('Не удалось создать PNG'); return; }
      downloadBlob(blob, safeFilename('png'));
      toast('PNG экспортирован');
    }, 'image/png');
  }

  function exportSpriteSheet() {
    const sheet = document.createElement('canvas');
    sheet.width = state.size * state.frames.length;
    sheet.height = state.height;
    const sheetCtx = sheet.getContext('2d');
    state.frames.forEach((frame, index) => {
      const tile = makeCanvasFromPixels(frame.pixels, state.size, state.height);
      sheetCtx.drawImage(tile, index * state.size, 0);
    });
    sheet.toBlob(blob => {
      if (!blob) { toast('Не удалось создать спрайтшит'); return; }
      downloadBlob(blob, safeFilename('spritesheet.png'));
      toast('Sprite sheet экспортирован');
    }, 'image/png');
  }

  function quantizedPaletteIndex(r, g, b) {
    const quantized = (r >> 5) * 32 + (g >> 5) * 4 + (b >> 6);
    return 1 + Math.round(quantized * 254 / 255);
  }

  function buildGifPalette() {
    const table = new Uint8Array(256 * 3);
    for (let index = 1; index < 256; index++) {
      const q = Math.round((index - 1) * 255 / 254);
      table[index * 3] = Math.round(((q >> 5) & 7) * 255 / 7);
      table[index * 3 + 1] = Math.round(((q >> 2) & 7) * 255 / 7);
      table[index * 3 + 2] = Math.round((q & 3) * 255 / 3);
    }
    return table;
  }

  function lzwCompress(indexedPixels) {
    const clearCode = 256;
    const endCode = 257;
    let codeSize = 9;
    let nextCode = 258;
    let dictionary = new Map();
    const output = [];
    let bitBuffer = 0;
    let bitCount = 0;

    const writeCode = code => {
      bitBuffer |= code << bitCount;
      bitCount += codeSize;
      while (bitCount >= 8) {
        output.push(bitBuffer & 255);
        bitBuffer >>>= 8;
        bitCount -= 8;
      }
    };
    const resetDictionary = () => { dictionary = new Map(); codeSize = 9; nextCode = 258; };

    writeCode(clearCode);
    if (!indexedPixels.length) {
      writeCode(endCode);
    } else {
      let prefix = indexedPixels[0];
      for (let i = 1; i < indexedPixels.length; i++) {
        const value = indexedPixels[i];
        const key = prefix * 256 + value;
        const found = dictionary.get(key);
        if (found !== undefined) {
          prefix = found;
        } else {
          writeCode(prefix);
          if (nextCode < 4096) {
            dictionary.set(key, nextCode);
            nextCode += 1;
            if (nextCode > (1 << codeSize) && codeSize < 12) codeSize += 1;
          } else {
            writeCode(clearCode);
            resetDictionary();
          }
          prefix = value;
        }
      }
      writeCode(prefix);
      writeCode(endCode);
    }
    if (bitCount > 0) output.push(bitBuffer & 255);
    return output;
  }

  function pushWord(target, value) { target.push(value & 255, (value >> 8) & 255); }
  function pushAscii(target, value) { for (let i = 0; i < value.length; i++) target.push(value.charCodeAt(i)); }

  function encodeGif() {
    const bytes = [];
    pushAscii(bytes, 'GIF89a');
    pushWord(bytes, state.size); pushWord(bytes, state.height);
    bytes.push(0xF7, 0, 0);
    bytes.push(...buildGifPalette());
    // Netscape loop extension: repeat forever.
    bytes.push(0x21, 0xFF, 0x0B);
    pushAscii(bytes, 'NETSCAPE2.0');
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

    const fps = clamp(Number(dom.fpsInput.value) || 8, 1, 24);
    state.frames.forEach(frame => {
      const delay = clamp(Math.round(frame.duration * (8 / fps) / 10), 2, 65535);
      bytes.push(0x21, 0xF9, 0x04, 0x09);
      pushWord(bytes, delay);
      bytes.push(0x00, 0x00);
      bytes.push(0x2C);
      pushWord(bytes, 0); pushWord(bytes, 0); pushWord(bytes, state.size); pushWord(bytes, state.height);
      bytes.push(0x00);

      const indexed = new Uint8Array(state.size * state.height);
      for (let pixel = 0; pixel < indexed.length; pixel++) {
        const offset = pixel * 4;
        indexed[pixel] = frame.pixels[offset + 3] < 128 ? 0 : quantizedPaletteIndex(frame.pixels[offset], frame.pixels[offset + 1], frame.pixels[offset + 2]);
      }
      const compressed = lzwCompress(indexed);
      bytes.push(8);
      for (let offset = 0; offset < compressed.length; offset += 255) {
        const chunk = compressed.slice(offset, offset + 255);
        bytes.push(chunk.length, ...chunk);
      }
      bytes.push(0x00);
    });
    bytes.push(0x3B);
    return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
  }

  function exportGif() {
    try {
      const blob = encodeGif();
      downloadBlob(blob, safeFilename('gif'));
      toast('Animated GIF экспортирован');
    } catch (error) {
      console.error('GIF export failed:', error);
      toast('Ошибка при создании GIF');
    }
  }

  function stopPlayback() {
    state.isPlaying = false;
    window.clearTimeout(state.playbackTimer);
    state.playbackTimer = null;
    dom.playBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 11 7-11 7V5Z"/></svg>';
    dom.playBtn.title = 'Воспроизвести анимацию';
    dom.playBtn.setAttribute('aria-label', 'Воспроизвести анимацию');
    renderCanvas(currentFrame());
    dom.statusTool.textContent = `${state.tool.toUpperCase()} TOOL`;
  }

  function playNextFrame() {
    if (!state.isPlaying) return;
    const frame = state.frames[state.playbackIndex];
    renderCanvas(frame);
    const fps = clamp(Number(dom.fpsInput.value) || 8, 1, 24);
    const delay = Math.max(20, frame.duration * (8 / fps));
    state.playbackIndex = (state.playbackIndex + 1) % state.frames.length;
    state.playbackTimer = window.setTimeout(playNextFrame, delay);
  }

  function togglePlayback() {
    if (state.isPlaying) { stopPlayback(); return; }
    if (state.frames.length < 2) { toast('Добавьте ещё один кадр для предпросмотра анимации'); return; }
    state.isPlaying = true;
    state.playbackIndex = state.selectedFrame;
    dom.playBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM15 5h4v14h-4z"/></svg>';
    dom.playBtn.title = 'Остановить анимацию';
    dom.playBtn.setAttribute('aria-label', 'Остановить анимацию');
    dom.statusTool.textContent = 'ANIMATION PREVIEW';
    playNextFrame();
  }

  function hasArtwork() {
    return state.frames.some(frame => frame.pixels.some((value, index) => index % 4 === 3 && value > 0));
  }

  function enterStudio() {
    document.body.classList.add('editor-ready');
    dom.startScreen.hidden = true;
    setCanvasDimensions();
    renderAll();
    setTool('pencil');
    window.setTimeout(() => fitCanvas(false), 60);
  }

  function createNewProject(size) {
    const requestedSize = clamp(Math.round(Number(size) || 32), 8, 128);
    if (state.frames.length && hasArtwork() && !window.confirm('Создать новый проект? Текущий локальный проект будет заменён.')) return;
    stopPlayback();
    state.size = requestedSize;
    state.height = requestedSize;
    state.brushSize = 1;
    state.frames = [createFrame()];
    state.selectedFrame = 0;
    state.undoStack = []; state.redoStack = [];
    state.onionSkin = true;
    state.copyPreviousFrame = false;
    state.onionOpacity = 24;
    state.palette = [...DEFAULT_PALETTE];
    state.color = DEFAULT_PALETTE[0];
    dom.projectName.value = 'untitled_sprite';
    enterStudio();
    scheduleSave();
    toast(`Новый холст ${requestedSize} × ${requestedSize} px создан`);
  }

  function openStartScreen() {
    if (state.isPlaying) stopPlayback();
    dom.startSizeInput.value = String(state.size || 32);
    dom.startSizeEcho.textContent = `${state.startSize || state.size || 32} PX`;
    updateResolutionSelection(Number(dom.startSizeInput.value));
    dom.resumeProjectBtn.hidden = !state.frames.length;
    document.body.classList.remove('editor-ready');
    dom.startScreen.hidden = false;
  }

  function updateResolutionSelection(size) {
    $$('.resolution-chip').forEach(button => button.classList.toggle('selected', Number(button.dataset.startSize) === size));
    dom.startSizeEcho.textContent = `${size} PX`;
  }

  // Project start screen
  $$('.resolution-chip').forEach(button => button.addEventListener('click', () => {
    dom.startSizeInput.value = button.dataset.startSize;
    updateResolutionSelection(Number(button.dataset.startSize));
  }));
  dom.startSizeInput.addEventListener('input', () => {
    const value = clamp(Math.round(Number(dom.startSizeInput.value) || 32), 8, 128);
    updateResolutionSelection(value);
  });
  $('#createProjectBtn').addEventListener('click', () => createNewProject(clamp(Math.round(Number(dom.startSizeInput.value) || 32), 8, 128)));
  dom.resumeProjectBtn.addEventListener('click', () => {
    if (!state.frames.length) return;
    enterStudio();
    selectColor(state.color);
    toast('Последний проект восстановлен');
  });

  // Tool rail
  $$('.tool-button[data-tool]').forEach(button => button.addEventListener('click', () => setTool(button.dataset.tool)));
  $('#undoBtn').addEventListener('click', undo);
  $('#redoBtn').addEventListener('click', redo);

  // Canvas interactions
  dom.canvas.addEventListener('pointerdown', onCanvasPointerDown);
  dom.canvas.addEventListener('pointermove', onCanvasPointerMove);
  dom.canvas.addEventListener('pointerup', onCanvasPointerUp);
  dom.canvas.addEventListener('pointercancel', onCanvasPointerUp);
  dom.canvas.addEventListener('pointerleave', () => { if (!state.drawing) dom.cursorPosition.textContent = 'X: 00 / Y: 00'; });

  // Palette controls
  dom.paletteGrid.addEventListener('click', event => {
    const swatch = event.target.closest('.swatch');
    if (swatch) selectColor(swatch.dataset.color);
  });
  dom.colorPicker.addEventListener('input', event => selectColor(event.target.value));
  $('#addColorBtn').addEventListener('click', () => {
    if (!state.palette.some(color => color.toLowerCase() === state.color.toLowerCase())) {
      if (state.palette.length >= 64) { toast('Палитра уже заполнена: 64 цвета'); return; }
      state.palette.push(state.color);
      renderPalette(); scheduleSave(); toast('Цвет добавлен в палитру');
    } else toast('Этот цвет уже есть в палитре');
  });
  $('#resetPaletteBtn').addEventListener('click', () => { state.palette = [...DEFAULT_PALETTE]; selectColor(DEFAULT_PALETTE[0]); toast('Палитра восстановлена'); });

  // Canvas and frame properties
  dom.canvasSizeSelect.addEventListener('change', event => {
    const parts = String(event.target.value).split(/[x×]/).map(Number);
    resizeProject(parts[0], parts[1] || parts[0]);
  });
  dom.gridOpacityInput.addEventListener('input', event => {
    state.gridOpacity = Number(event.target.value);
    dom.gridOpacityValue.textContent = `${state.gridOpacity}%`;
    applyZoom(); scheduleSave();
  });
  dom.gridToggleBtn.addEventListener('click', () => {
    state.gridVisible = !state.gridVisible;
    dom.gridToggleBtn.setAttribute('aria-pressed', String(state.gridVisible));
    applyZoom();
  });
  function setOnionSkin(enabled) {
    state.onionSkin = Boolean(enabled);
    dom.onionSkinInput.checked = state.onionSkin;
    renderCanvas();
    renderTimeline();
    scheduleSave();
  }
  dom.onionSkinInput.addEventListener('change', event => {
    setOnionSkin(event.target.checked);
    toast(state.onionSkin ? 'Призрак предыдущего кадра включён' : 'Призрак предыдущего кадра скрыт');
  });
  dom.copyPreviousFrameInput.addEventListener('change', event => {
    state.copyPreviousFrame = event.target.checked;
    renderTimeline();
    scheduleSave();
    toast(state.copyPreviousFrame ? 'Следующий кадр будет скопирован полностью' : 'Следующий кадр будет пустым');
  });

  dom.onionOpacityInput.addEventListener('input', event => {
    state.onionOpacity = clamp(Number(event.target.value) || 24, 5, 45);
    dom.onionOpacityValue.textContent = `${state.onionOpacity}%`;
    renderCanvas(); scheduleSave();
  });
  dom.brushSizeInput.addEventListener('input', event => {
    state.brushSize = clamp(Math.round(Number(event.target.value) || 1), 1, 16);
    dom.brushSizeValue.textContent = `${state.brushSize} px`;
    scheduleSave();
  });
  dom.filledShapeToggle.addEventListener('change', event => { state.filledShapes = event.target.checked; });
  dom.frameDurationInput.addEventListener('change', event => {
    currentFrame().duration = clamp(Number(event.target.value) || 120, 20, 2000);
    event.target.value = String(currentFrame().duration);
    renderTimeline(); scheduleSave();
  });
  dom.fpsInput.addEventListener('change', event => { event.target.value = String(clamp(Number(event.target.value) || 8, 1, 24)); });

  // Timeline
  dom.framesStrip.addEventListener('click', event => {
    if (event.target.closest('#addFrameCardBtn')) { addFrame(); return; }
    const card = event.target.closest('.frame-card');
    if (card) selectFrame(Number(card.dataset.frameIndex));
  });
  $('#addFrameBtn').addEventListener('click', () => addFrame());
  $('#duplicateFrameBtn').addEventListener('click', () => addFrame(true));
  $('#deleteFrameBtn').addEventListener('click', deleteFrame);
  dom.playBtn.addEventListener('click', togglePlayback);

  // Zoom and document actions
  $('#zoomInBtn').addEventListener('click', () => { state.zoom = clamp(state.zoom + (state.zoom < 1 ? 0.1 : state.zoom < 2 ? 0.25 : 1), 0.2, 28); applyZoom(); });
  $('#zoomOutBtn').addEventListener('click', () => { state.zoom = clamp(state.zoom - (state.zoom <= 1 ? 0.1 : state.zoom <= 2 ? 0.25 : 1), 0.2, 28); applyZoom(); });
  $('#fitCanvasBtn').addEventListener('click', () => fitCanvas(true));
  $('#resetProjectBtn').addEventListener('click', openStartScreen);
  dom.projectName.addEventListener('input', scheduleSave);

  // PNG import: single image replaces the active frame; folder sequence appends ordered frames.
  $('#openImportBtn').addEventListener('click', () => dom.importDialog.showModal());
  $('#closeImportBtn').addEventListener('click', () => dom.importDialog.close());
  $('#importSingleBtn').addEventListener('click', () => { dom.importDialog.close(); dom.singlePngInput.click(); });
  $('#importSequenceBtn').addEventListener('click', () => { dom.importDialog.close(); dom.sequencePngInput.click(); });
  dom.singlePngInput.addEventListener('change', event => importPngFiles(event.target.files, 'single'));
  dom.sequencePngInput.addEventListener('change', event => importPngFiles(event.target.files, 'sequence'));
  dom.importDialog.addEventListener('click', event => { if (event.target === dom.importDialog) dom.importDialog.close(); });
  $('#keepCanvasImportBtn').addEventListener('click', () => performPngImport(state.pendingImport, state.size, state.height));
  $('#nativeSizeImportBtn').addEventListener('click', () => {
    const pending = state.pendingImport;
    if (pending) performPngImport(pending, pending.sourceWidth, pending.sourceHeight);
  });
  $('#cancelSizeChoiceBtn').addEventListener('click', cancelPngImport);
  $('#cancelSizeChoiceTextBtn').addEventListener('click', cancelPngImport);
  dom.sizeChoiceDialog.addEventListener('cancel', () => { state.pendingImport = null; });

  // Export dialog
  $('#openExportBtn').addEventListener('click', () => dom.exportDialog.showModal());
  $('#closeExportBtn').addEventListener('click', () => dom.exportDialog.close());
  $('#exportPngBtn').addEventListener('click', () => { exportPng(); dom.exportDialog.close(); });
  $('#exportGifBtn').addEventListener('click', () => { exportGif(); dom.exportDialog.close(); });
  $('#exportSheetBtn').addEventListener('click', () => { exportSpriteSheet(); dom.exportDialog.close(); });
  dom.exportDialog.addEventListener('click', event => {
    if (event.target === dom.exportDialog) dom.exportDialog.close();
  });

  // Keyboard shortcuts: capture phase prevents the browser from swallowing editor shortcuts.
  const toolShortcuts = {
    KeyB: 'pencil', KeyE: 'eraser', KeyS: 'spray', KeyG: 'fill', KeyI: 'eyedropper',
    KeyC: 'replace', KeyL: 'line', KeyR: 'rect', KeyO: 'ellipse', KeyU: 'lighten', KeyJ: 'darken'
  };
  function isTextEntry(target) {
    return Boolean(target && (target.isContentEditable || target.closest?.('textarea, select, input:not([type]), input[type="text"], input[type="search"], input[type="number"], input[type="email"], input[type="url"], input[type="password"], input[type="tel"], input[type="date"], input[type="time"], [contenteditable="true"], [role="textbox"]')));
  }
  document.addEventListener('keydown', event => {
    const typing = isTextEntry(event.target);
    const key = String(event.key || '').toLowerCase();
    const code = event.code || '';
    const modifier = event.ctrlKey || event.metaKey;

    if (modifier && (key === 'z' || code === 'KeyZ') && !typing) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && document.body.classList.contains('editor-ready')) event.shiftKey ? redo() : undo();
      return;
    }
    if (modifier && (key === 'y' || code === 'KeyY') && !typing) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && document.body.classList.contains('editor-ready')) redo();
      return;
    }
    if (typing || dom.exportDialog.open || dom.importDialog.open || dom.sizeChoiceDialog.open || !document.body.classList.contains('editor-ready')) return;

    const selected = toolShortcuts[code] || ({
      b: 'pencil', e: 'eraser', s: 'spray', g: 'fill', i: 'eyedropper', c: 'replace',
      l: 'line', r: 'rect', o: 'ellipse', u: 'lighten', j: 'darken'
    })[key];
    if (selected) {
      event.preventDefault();
      setTool(selected);
      return;
    }
    if (code === 'Space' || key === ' ') { event.preventDefault(); togglePlayback(); }
    if (key === 'escape' && state.isPlaying) stopPlayback();
  }, { capture: true });

  window.addEventListener('resize', () => {
    const currentWidth = state.size * state.zoom;
    const currentHeight = state.height * state.zoom;
    const bounds = dom.canvasStage.getBoundingClientRect();
    if (currentWidth > bounds.width - 50 || currentHeight > bounds.height - 75) fitCanvas(false);
  });
  window.addEventListener('beforeunload', () => {
    window.clearTimeout(state.saveTimer);
    saveProject();
  });

  // Restore project data silently, but always show the project launcher first.
  const restored = loadProject();
  if (restored) {
    dom.resumeProjectBtn.hidden = false;
    dom.startSizeInput.value = String(state.size);
    updateResolutionSelection(state.size);
    dom.saveStatus.textContent = 'RESTORED LOCALLY';
  } else {
    state.frames = [];
    dom.resumeProjectBtn.hidden = true;
    dom.saveStatus.textContent = 'READY TO CREATE';
  }
  dom.startSizeEcho.textContent = `${Number(dom.startSizeInput.value) || 32} PX`;
  document.body.classList.remove('editor-ready');
  dom.startScreen.hidden = false;

  // PWA installation: Chromium uses the native install prompt; iOS Safari uses Share → Add to Home Screen.
  const installAppButton = $('#installAppBtn');
  let deferredInstallPrompt = null;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isAppleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (installAppButton && !isStandalone && isAppleMobile) installAppButton.hidden = false;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installAppButton) installAppButton.hidden = false;
  });

  installAppButton?.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') toast('PIXEL FORGE добавлен на устройство');
      else toast('Установка отменена');
      installAppButton.hidden = true;
      return;
    }
    if (isAppleMobile) {
      toast('В Safari нажмите «Поделиться», затем «На экран Домой»');
    } else {
      toast('Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран»');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installAppButton) installAppButton.hidden = true;
    toast('PIXEL FORGE успешно установлен');
  });

  // Service workers require HTTPS or localhost; file:// preview remains usable without offline install support.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js', { scope: './', updateViaCache: 'none' })
        .catch(error => console.warn('PIXEL FORGE: service worker registration failed', error));
    }, { once: true });
  }
})();
