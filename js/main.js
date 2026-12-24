import { PRESETS } from './data/index.js';
import { createBlankDocument, createBlankPage, normalizeDocument } from './schema.js';
import { detectMsPGothic } from './fontDetect.js';
import { createStore } from './store.js';
import { renderScheduleSVG } from './renderer.js';
import { createEditor } from './editor.js';
import { attachSvgInteraction } from './interaction.js';
import { exportJson, exportSvg, exportPng300dpi, printDocument } from './export.js';

const params = new URLSearchParams(window.location.search);
const forceNoMsPGothic = params.get('forceNoMsPGothic') === '1';
const hasMsPGothic = detectMsPGothic(forceNoMsPGothic);

// Bare rendering mode for automated pixel-overlay verification (?bare=1&preset=...)
if (params.get('bare') === '1') {
  const presetId = params.get('preset');
  const doc =
    presetId === 'blank'
      ? createBlankDocument()
      : PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const pageIdx = Math.max(0, parseInt(params.get('page') || '0', 10) || 0);
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.background = '#ffffff';
  document.body.style.overflow = 'hidden';
  const svg = renderScheduleSVG(doc, pageIdx, {
    showHandwriting: params.get('handwriting') !== '0',
    showEstimated: params.get('estimated') !== '0',
    showGrid: false,
    hasMsPGothic,
    forExport: true,
  });
  svg.style.width = '1480px';
  svg.style.height = '1050px';
  svg.style.display = 'block';
  document.body.appendChild(svg);
} else {
  initApp();
}

function initApp() {
  const store = createStore(PRESETS[0]);
  store.setUi({ hasMsPGothic });

  // Preset query parameter or restore saved doc
  const presetParam = params.get('preset');
  if (presetParam === 'blank') {
    store.loadDocument(createBlankDocument(), { save: false });
  } else if (presetParam) {
    const found = PRESETS.find((p) => p.id === presetParam);
    if (found) store.loadDocument(found, { save: false });
  } else {
    store.tryRestoreSaved();
  }
  const tabParam = params.get('tab');
  if (['meta', 'stations', 'trips', 'turnarounds', 'boxes'].includes(tabParam)) {
    store.setActiveTab(tabParam);
  }

  const els = {
    presetSelect: document.getElementById('presetSelect'),
    btnNew: document.getElementById('btnNew'),
    btnUndo: document.getElementById('btnUndo'),
    pageSwitcher: document.getElementById('pageSwitcher'),
    jsonFileInput: document.getElementById('jsonFileInput'),
    btnImportJson: document.getElementById('btnImportJson'),
    btnExportJson: document.getElementById('btnExportJson'),
    btnDownloadSvg: document.getElementById('btnDownloadSvg'),
    btnDownloadPng: document.getElementById('btnDownloadPng'),
    printModeSelect: document.getElementById('printModeSelect'),
    btnPrint: document.getElementById('btnPrint'),
    fontWarning: document.getElementById('fontWarning'),
    btnCloseFontWarning: document.getElementById('btnCloseFontWarning'),
    paperSheet: document.getElementById('paperSheet'),
    cardShell: document.getElementById('cardShell'),
    toggleHandwriting: document.getElementById('toggleHandwriting'),
    toggleCase: document.getElementById('toggleCase'),
    toggleEstimated: document.getElementById('toggleEstimated'),
    estimatedToggleWrap: document.getElementById('estimatedToggleWrap'),
    toggleGrid: document.getElementById('toggleGrid'),
    zoomOut: document.getElementById('zoomOut'),
    zoomIn: document.getElementById('zoomIn'),
    zoomFit: document.getElementById('zoomFit'),
    zoomLabel: document.getElementById('zoomLabel'),
    editorTabs: document.getElementById('editorTabs'),
    editorContent: document.getElementById('editorContent'),
    dragHint: document.getElementById('dragHint'),
    printContainer: document.getElementById('printContainer'),
    dynamicPrintPage: document.getElementById('dynamicPrintPage'),
  };

  attachSvgInteraction(els.paperSheet, store, els.dragHint);

  // Populate preset selector
  els.presetSelect.innerHTML =
    `<option value="">プリセット読込...</option>` +
    PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('');

  const editor = createEditor(els.editorContent, store);

  function renderFontWarning() {
    const ui = store.getUi();
    const shouldShow = !ui.hasMsPGothic && !ui.dismissedFontWarning;
    els.fontWarning.classList.toggle('hidden', !shouldShow);
  }

  function renderPageSwitcher() {
    const doc = store.getDoc();
    const cur = store.getPageIndex();
    const total = doc.pages.length;
    els.pageSwitcher.innerHTML = '';

    doc.pages.forEach((_, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `page-btn${idx === cur ? ' active' : ''}`;
      btn.textContent = `${idx + 1}/${total}`;
      btn.addEventListener('click', () => store.setPageIndex(idx));
      els.pageSwitcher.appendChild(btn);
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'page-btn';
    addBtn.textContent = '+';
    addBtn.title = '面を追加';
    addBtn.addEventListener('click', () => {
      store.mutate((d, p) => {
        const blank = createBlankPage(p.stations);
        d.pages.push(blank);
        if (d.pages.length === 2 && d.pages[0].backArrow) {
          d.pages[0].backArrow.enabled = true;
        }
      });
      store.setPageIndex(store.getDoc().pages.length - 1);
    });
    els.pageSwitcher.appendChild(addBtn);
  }

  function renderPreview() {
    const doc = store.getDoc();
    const ui = store.getUi();
    const activeTab = store.getActiveTab();
    const svg = renderScheduleSVG(doc, store.getPageIndex(), {
      showHandwriting: ui.showHandwriting,
      showEstimated: ui.showEstimated,
      showGrid: ui.showGrid,
      hasMsPGothic: ui.hasMsPGothic,
      selectedTripId: activeTab === 'trips' ? store.getSelectedTripId() : null,
      selectedStationId: activeTab === 'stations' ? store.getSelectedStationId() : null,
      selectedTurnaroundId: activeTab === 'turnarounds' ? store.getSelectedTurnaroundId() : null,
      selectedBoxId: activeTab === 'boxes' ? store.getSelectedBoxId() : null,
      forExport: false,
    });
    els.paperSheet.innerHTML = '';
    els.paperSheet.appendChild(svg);
    els.cardShell.classList.toggle('with-case', ui.showCase);
    els.cardShell.style.transform = `scale(${ui.zoom})`;
    els.zoomLabel.textContent = `${Math.round(ui.zoom * 100)}%`;

    const hasEst = (doc.meta.estimatedFields || []).length > 0;
    els.estimatedToggleWrap.classList.toggle('hidden', !hasEst);
    els.btnUndo.disabled = !store.canUndo();
  }

  function renderTabs() {
    const active = store.getActiveTab();
    els.editorTabs.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === active);
    });
  }

  store.subscribe((reason) => {
    renderFontWarning();
    renderPreview();
    renderPageSwitcher();
    renderTabs();
    // Skip re-rendering editor DOM on live text input to keep cursor focus intact
    if (reason !== 'live' && reason !== 'ui') {
      editor.render();
    }
  });

  // Topbar bindings
  els.presetSelect.addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) return;
    const found = PRESETS.find((p) => p.id === id);
    if (found) store.loadDocument(found);
    e.target.value = '';
  });

  els.btnNew.addEventListener('click', () => {
    store.loadDocument(createBlankDocument());
  });

  els.btnUndo.addEventListener('click', () => store.undo());

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        store.undo();
      }
    }
  });

  els.btnImportJson.addEventListener('click', () => els.jsonFileInput.click());
  els.jsonFileInput.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      store.loadDocument(normalizeDocument(parsed));
    } catch (err) {
      window.alert(`JSON読込エラー: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  });

  els.btnExportJson.addEventListener('click', () => exportJson(store.getDoc()));
  els.btnDownloadSvg.addEventListener('click', () => exportSvg(store.getDoc(), store.getPageIndex(), store.getUi()));
  els.btnDownloadPng.addEventListener('click', () => exportPng300dpi(store.getDoc(), store.getPageIndex(), store.getUi()));

  els.printModeSelect.addEventListener('change', (e) => {
    store.setUi({ printMode: e.target.value });
  });

  els.btnPrint.addEventListener('click', () => {
    printDocument(store.getDoc(), store.getUi(), els.printContainer, els.dynamicPrintPage);
  });

  els.btnCloseFontWarning.addEventListener('click', () => {
    store.setUi({ dismissedFontWarning: true });
  });

  // Statusbar bindings
  els.toggleHandwriting.addEventListener('change', (e) => store.setUi({ showHandwriting: e.target.checked }));
  els.toggleCase.addEventListener('change', (e) => store.setUi({ showCase: e.target.checked }));
  els.toggleEstimated.addEventListener('change', (e) => store.setUi({ showEstimated: e.target.checked }));
  els.toggleGrid.addEventListener('change', (e) => store.setUi({ showGrid: e.target.checked }));

  els.zoomIn.addEventListener('click', () => {
    const z = Math.min(2.0, +(store.getUi().zoom + 0.1).toFixed(2));
    store.setUi({ zoom: z });
  });
  els.zoomOut.addEventListener('click', () => {
    const z = Math.max(0.5, +(store.getUi().zoom - 0.1).toFixed(2));
    store.setUi({ zoom: z });
  });
  els.zoomFit.addEventListener('click', () => store.setUi({ zoom: 1 }));

  // Editor tab bindings
  els.editorTabs.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => store.setActiveTab(btn.dataset.tab));
  });

  // Initial render
  renderFontWarning();
  renderPageSwitcher();
  renderTabs();
  renderPreview();
  editor.render();
}
