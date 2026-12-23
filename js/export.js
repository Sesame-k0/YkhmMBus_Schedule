/**
 * 出力・印刷・JSON入出力モジュール
 * - 印刷3モード: A4まとめ(最大4面/枚・実寸A6), A4(1面/枚・実寸A6), A6直接(148×105mm)
 * - SVG保存 / 300dpi PNG保存 / JSON保存・読込
 */
import { renderScheduleSVG } from './renderer.js';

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

function makeFilePrefix(doc, pageIndex = null) {
  const route = (doc.meta.routeNumber || 'route').replace(/[^\w-]/g, '');
  const run = (doc.meta.runNumber || 'run').replace(/[^\w-]/g, '');
  const code = (doc.meta.code || '').replace(/[^\w-]/g, '');
  const base = [route, run, code].filter(Boolean).join('_') || 'schedule';
  return pageIndex !== null ? `${base}_p${pageIndex + 1}` : base;
}

export function exportJson(doc) {
  const json = JSON.stringify(doc, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `${makeFilePrefix(doc)}.json`);
}

export function serializeSvg(doc, pageIndex, ui) {
  const svg = renderScheduleSVG(doc, pageIndex, {
    showHandwriting: ui.showHandwriting,
    showEstimated: ui.showEstimated,
    showGrid: false,
    hasMsPGothic: ui.hasMsPGothic,
    forExport: true,
  });
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const xml = new XMLSerializer().serializeToString(svg);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

export function exportSvg(doc, pageIndex, ui) {
  const xml = serializeSvg(doc, pageIndex, ui);
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${makeFilePrefix(doc, pageIndex)}_A6.svg`);
}

export async function exportPng300dpi(doc, pageIndex, ui) {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const xml = serializeSvg(doc, pageIndex, ui);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  // ISO A6 landscape @ 300dpi = 1748 x 1240 px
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
        triggerDownload(pngBlob, `${makeFilePrefix(doc, pageIndex)}_A6_300dpi.png`);
      }
    }, 'image/png');
  };
  img.src = url;
}

/**
 * 印刷用DOMと動的 @page ルールを構築して window.print() を実行
 */
export function printDocument(doc, ui, printContainer, styleNode) {
  const mode = ui.printMode || 'a4-multi';
  printContainer.innerHTML = '';

  if (mode === 'a6-direct') {
    styleNode.textContent = '@page { size: 148mm 105mm; margin: 0; }';
    doc.pages.forEach((_, idx) => {
      const sheet = document.createElement('div');
      sheet.className = 'print-a6-direct-sheet';
      sheet.appendChild(
        renderScheduleSVG(doc, idx, {
          showHandwriting: ui.showHandwriting,
          showEstimated: ui.showEstimated,
          showGrid: false,
          hasMsPGothic: ui.hasMsPGothic,
          forExport: true,
        })
      );
      printContainer.appendChild(sheet);
    });
  } else if (mode === 'a4-single') {
    styleNode.textContent = '@page { size: 297mm 210mm; margin: 0; }';
    doc.pages.forEach((_, idx) => {
      const sheet = document.createElement('div');
      sheet.className = 'print-a4-single-sheet';
      const cell = document.createElement('div');
      cell.className = 'print-a6-cell';
      cell.appendChild(
        renderScheduleSVG(doc, idx, {
          showHandwriting: ui.showHandwriting,
          showEstimated: ui.showEstimated,
          showGrid: false,
          hasMsPGothic: ui.hasMsPGothic,
          forExport: true,
        })
      );
      sheet.appendChild(cell);
      printContainer.appendChild(sheet);
    });
  } else {
    // a4-multi: A4横に実寸A6を最大4面 (2x2) まとめて配置
    styleNode.textContent = '@page { size: 297mm 210mm; margin: 0; }';
    for (let i = 0; i < doc.pages.length; i += 4) {
      const sheet = document.createElement('div');
      sheet.className = 'print-a4-multi-sheet';
      const chunk = doc.pages.slice(i, i + 4);
      chunk.forEach((_, offset) => {
        const cell = document.createElement('div');
        cell.className = 'print-a6-cell';
        cell.appendChild(
          renderScheduleSVG(doc, i + offset, {
            showHandwriting: ui.showHandwriting,
            showEstimated: ui.showEstimated,
            showGrid: false,
            hasMsPGothic: ui.hasMsPGothic,
            forExport: true,
          })
        );
        sheet.appendChild(cell);
      });
      printContainer.appendChild(sheet);
    }
  }

  window.print();
}
