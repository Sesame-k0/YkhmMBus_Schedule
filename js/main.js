import { PRESETS } from './data/index.js';
import { renderScheduleSVG } from './renderer.js';

const state = {
  presetId: PRESETS[0].id,
  showHandwriting: true,
  showCase: false,
  showEstimated: true,
  showGrid: false,
  zoom: 1,
};

const els = {
  presetTabs: document.getElementById('presetTabs'),
  paperSheet: document.getElementById('paperSheet'),
  cardShell: document.getElementById('cardShell'),
  toggleHandwriting: document.getElementById('toggleHandwriting'),
  toggleCase: document.getElementById('toggleCase'),
  toggleEstimated: document.getElementById('toggleEstimated'),
  estimatedToggleWrap: document.getElementById('estimatedToggleWrap'),
  toggleGrid: document.getElementById('toggleGrid'),
  zoomIn: document.getElementById('zoomIn'),
  zoomOut: document.getElementById('zoomOut'),
  zoomFit: document.getElementById('zoomFit'),
  zoomLabel: document.getElementById('zoomLabel'),
  btnPrint: document.getElementById('btnPrint'),
  btnDownloadSvg: document.getElementById('btnDownloadSvg'),
  btnDownloadPng: document.getElementById('btnDownloadPng'),
  infoGrid: document.getElementById('infoGrid'),
  infoNote: document.getElementById('infoNote'),
};

function currentPreset() {
  return PRESETS.find((p) => p.id === state.presetId) || PRESETS[0];
}

function decodeCode(code) {
  if (!/^\d{8}$/.test(code)) return code;
  const dayMap = { '1': '平日', '2': '土曜', '3': '休日' };
  const day = dayMap[code[0]] || code[0];
  const route = parseInt(code.slice(1, 4), 10);
  const group = code.slice(4, 6);
  const run = parseInt(code.slice(6, 8), 10);
  return `${code}（${day} / ${route}系統 / 区分${group} / No.${run}）`;
}

function renderTabs() {
  els.presetTabs.innerHTML = '';
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `preset-tab${p.id === state.presetId ? ' active' : ''}`;
    btn.innerHTML = `<span>${p.tabLabel}</span><span class="preset-pill ${p.dayBadgeClass}">${p.dayBadgeText}</span>`;
    btn.addEventListener('click', () => {
      state.presetId = p.id;
      renderAll();
    });
    els.presetTabs.appendChild(btn);
  }
}

function renderInfo(preset) {
  const m = preset.meta;
  const hasEstimated = (m.estimatedFields || []).length > 0;
  els.estimatedToggleWrap.classList.toggle('hidden', !hasEstimated);

  const items = [
    ['担当営業所', preset.depot],
    ['代表系統 / 行路', `${m.routeNumber}系統 / ${m.runNumber}（${m.dayType}）`],
    ['管理番号', decodeCode(m.code)],
    ['改正 / 実施', m.effectiveDate ? m.effectiveDate.text : '-'],
    ['出勤 − 退庁', `${m.clockIn} − ${m.clockOut || '不明'}${hasEstimated && state.showEstimated ? '（推定）' : ''}`],
    ['労働 / 総距離', `${m.workMinutes}分 / ${m.totalDistance}km`],
  ];

  els.infoGrid.innerHTML = items
    .map(
      ([label, val]) =>
        `<div class="info-item"><span class="info-label">${label}</span><span class="info-value">${val}</span></div>`
    )
    .join('');

  els.infoNote.textContent = `${preset.description}${preset.note ? ' ' + preset.note : ''}`;
}

function applyZoom() {
  els.cardShell.style.transform = `scale(${state.zoom})`;
  els.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
}

function renderCard() {
  const preset = currentPreset();
  const svg = renderScheduleSVG(preset, {
    showHandwriting: state.showHandwriting,
    showEstimated: state.showEstimated,
    showGrid: state.showGrid,
  });
  els.paperSheet.innerHTML = '';
  els.paperSheet.appendChild(svg);
  els.cardShell.classList.toggle('with-case', state.showCase);
  applyZoom();
}

function renderAll() {
  renderTabs();
  renderCard();
  renderInfo(currentPreset());
}

function serializeCurrentSvg() {
  const svg = els.paperSheet.querySelector('svg');
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const xml = new XMLSerializer().serializeToString(clone);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportPng300dpi() {
  const preset = currentPreset();
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const svgText = serializeCurrentSvg();
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  // A6 landscape at 300dpi = 148mm / 25.4 * 300 = 1748px x 1240px
  const width = 1748;
  const height = 1240;
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    canvas.toBlob((pngBlob) => {
      if (pngBlob) {
        triggerDownload(pngBlob, `${preset.id}_A6_300dpi.png`);
      }
    }, 'image/png');
  };
  img.src = url;
}

// Event bindings
els.toggleHandwriting.addEventListener('change', (e) => {
  state.showHandwriting = e.target.checked;
  renderCard();
});

els.toggleCase.addEventListener('change', (e) => {
  state.showCase = e.target.checked;
  renderCard();
});

els.toggleEstimated.addEventListener('change', (e) => {
  state.showEstimated = e.target.checked;
  renderCard();
  renderInfo(currentPreset());
});

els.toggleGrid.addEventListener('change', (e) => {
  state.showGrid = e.target.checked;
  renderCard();
});

els.zoomIn.addEventListener('click', () => {
  state.zoom = Math.min(2.0, +(state.zoom + 0.1).toFixed(2));
  applyZoom();
});

els.zoomOut.addEventListener('click', () => {
  state.zoom = Math.max(0.5, +(state.zoom - 0.1).toFixed(2));
  applyZoom();
});

els.zoomFit.addEventListener('click', () => {
  state.zoom = 1;
  applyZoom();
});

els.btnPrint.addEventListener('click', () => window.print());

els.btnDownloadSvg.addEventListener('click', () => {
  const preset = currentPreset();
  const blob = new Blob([serializeCurrentSvg()], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${preset.id}_A6.svg`);
});

els.btnDownloadPng.addEventListener('click', exportPng300dpi);

// Support query parameter ?preset=...&bare=1&handwriting=0 for direct/inspection rendering
const params = new URLSearchParams(window.location.search);
if (params.get('preset')) {
  const found = PRESETS.find((p) => p.id === params.get('preset'));
  if (found) state.presetId = found.id;
}
if (params.get('handwriting') === '0') {
  state.showHandwriting = false;
  els.toggleHandwriting.checked = false;
}
if (params.get('estimated') === '0') {
  state.showEstimated = false;
  els.toggleEstimated.checked = false;
}
if (params.get('bare') === '1') {
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.background = '#ffffff';
  const svg = renderScheduleSVG(currentPreset(), {
    showHandwriting: state.showHandwriting,
    showEstimated: state.showEstimated,
    showGrid: false,
  });
  svg.style.width = '1480px';
  svg.style.height = '1050px';
  svg.style.display = 'block';
  document.body.appendChild(svg);
} else {
  renderAll();
}
