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

const webFontCssCache = new Map();
const webFontDataUrlCache = new Map();

function unicodeRangeMatchesCodePoints(rangeStr, codePoints) {
  if (!rangeStr) return true;
  const parts = rangeStr.split(',');
  for (const raw of parts) {
    const token = raw.trim().replace(/^U\+/i, '');
    if (!token) continue;
    let lo, hi;
    if (token.includes('-')) {
      const [a, b] = token.split('-');
      lo = parseInt(a, 16);
      hi = parseInt(b, 16);
    } else if (token.includes('?')) {
      lo = parseInt(token.replace(/\?/g, '0'), 16);
      hi = parseInt(token.replace(/\?/g, 'F'), 16);
    } else {
      lo = hi = parseInt(token, 16);
    }
    if (Number.isNaN(lo) || Number.isNaN(hi)) continue;
    for (const cp of codePoints) {
      if (cp >= lo && cp <= hi) return true;
    }
  }
  return false;
}

async function fetchDataUrl(url) {
  if (webFontDataUrlCache.has(url)) return webFontDataUrlCache.get(url);
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const buf = await resp.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const mime = resp.headers.get('content-type') || 'font/woff2';
  const dataUrl = `data:${mime};base64,${btoa(bin)}`;
  webFontDataUrlCache.set(url, dataUrl);
  return dataUrl;
}

/**
 * <img> 経由のSVGラスタライズでは外部CSS Webフォントが読み込まれないため、
 * 必要な場合（MS Pゴシック非搭載端末や手書きフォント使用時）のみ使用文字に該当する
 * @font-face サブセットを Base64 でインライン化する。
 */
async function buildEmbeddedFontCss(svg, ui, page) {
  const urls = [];
  if (!ui.hasMsPGothic) {
    urls.push('https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&display=swap');
  }
  if (ui.showHandwriting && page?.handwriting?.length > 0) {
    urls.push('https://fonts.googleapis.com/css2?family=Klee+One:wght@600&display=swap');
  }
  if (urls.length === 0) return '';

  const usedText = svg.textContent || '';
  const codePoints = new Set();
  for (const ch of usedText) {
    codePoints.add(ch.codePointAt(0));
  }
  if (codePoints.size === 0) return '';

  const embeddedRules = [];
  for (const cssUrl of urls) {
    try {
      let cssText = webFontCssCache.get(cssUrl);
      if (!cssText) {
        const res = await fetch(cssUrl);
        if (!res.ok) continue;
        cssText = await res.text();
        webFontCssCache.set(cssUrl, cssText);
      }
      const blocks = cssText.match(/@font-face\s*\{[^}]+\}/g) || [];
      const matching = [];
      for (const block of blocks) {
        const rangeMatch = block.match(/unicode-range\s*:\s*([^;]+);/i);
        if (rangeMatch && !unicodeRangeMatchesCodePoints(rangeMatch[1], codePoints)) {
          continue;
        }
        const urlMatch = block.match(/url\((['"]?)(https?:[^)'"]+)\1\)/i);
        if (!urlMatch) continue;
        matching.push({ block, fontUrl: urlMatch[2] });
      }
      const resolved = await Promise.all(
        matching.map(async ({ block, fontUrl }) => {
          try {
            const dataUrl = await fetchDataUrl(fontUrl);
            return block.replace(fontUrl, dataUrl);
          } catch {
            return '';
          }
        })
      );
      for (const rule of resolved) {
        if (rule) embeddedRules.push(rule);
      }
    } catch {
      // オフライン時はローカルフォールバックへ任せる
    }
  }
  return embeddedRules.join('\n');
}

export function serializeSvg(doc, pageIndex, ui, options = {}) {
  const { widthAttr = null, heightAttr = null, embeddedFontCss = '' } = options;
  const svg = renderScheduleSVG(doc, pageIndex, {
    showHandwriting: ui.showHandwriting,
    showEstimated: ui.showEstimated,
    showGrid: false,
    hasMsPGothic: ui.hasMsPGothic,
    forExport: true,
  });
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svg.setAttribute('text-rendering', 'geometricPrecision');
  if (widthAttr) svg.setAttribute('width', String(widthAttr));
  if (heightAttr) svg.setAttribute('height', String(heightAttr));

  if (embeddedFontCss) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const defs = document.createElementNS(SVG_NS, 'defs');
    const style = document.createElementNS(SVG_NS, 'style');
    style.textContent = embeddedFontCss;
    defs.appendChild(style);
    svg.insertBefore(defs, svg.firstChild);
  }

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

  // ISO A6 landscape @ 300dpi = 1748 x 1240 px
  // SVG自体のwidth/heightを物理mm(148mm≒559px)のままにすると、Windows版Chromeの
  // MS Pゴシック太字(合成ボールド)が小サイズ用メトリクスで字間を過剰に広げてから
  // 3.125倍拡大されてしまうため、出力解像度と同一のピクセル寸法(1748×1240)で描画する。
  const width = 1748;
  const height = 1240;

  const page = doc.pages[pageIndex] || doc.pages[0];
  const probeSvg = renderScheduleSVG(doc, pageIndex, {
    showHandwriting: ui.showHandwriting,
    showEstimated: ui.showEstimated,
    showGrid: false,
    hasMsPGothic: ui.hasMsPGothic,
    forExport: true,
  });
  const embeddedFontCss = await buildEmbeddedFontCss(probeSvg, ui, page);

  const xml = serializeSvg(doc, pageIndex, ui, {
    widthAttr: width,
    heightAttr: height,
    embeddedFontCss,
  });
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  await new Promise((resolve) => {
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
        resolve();
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    img.src = url;
  });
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
