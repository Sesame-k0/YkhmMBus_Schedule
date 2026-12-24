/**
 * 横浜市営バス 行路表（港北営業所ベース）SVGレンダリングエンジン v2.1
 * - 複数面（pages[]）構造・構造化便（trips[]）対応
 * - 行路番号の縦横比維持オートフィット（全角3文字以上対応）
 * - 線下部・線上部の時刻マージン改善
 * - 折返し図形: 白丸・黄丸・赤三角(上下)・黒三角(上下)
 * - ビューワ上の軸固定ドラッグ用ヒット領域・ハンドル出力（forExport時は除外）
 * - 座標系: viewBox="0 0 1480 1050" (ISO A6横 148.0mm × 105.0mm, 10 units = 1mm)
 */
import { getDiagramFontFamily } from './fontDetect.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let measureCtx = null;

function getMeasureCtx() {
  if (!measureCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    measureCtx = c.getContext('2d');
  }
  return measureCtx;
}

/**
 * 行路番号文字列の横幅を実測し、枠内に収まるフォントサイズを縦横比不変で算出
 */
function computeRunNumberMetrics(text, diagramFont, boxW = 228, boxY = 55, boxH = 76) {
  const str = String(text ?? '');
  const baseSize = 78;
  const baseScaleX = 1.05;
  const baseSpacing = 3;
  const maxInnerW = boxW - 18; // 左右9px余白

  if (!str) {
    return { size: baseSize, scaleX: baseScaleX, letterSpacing: baseSpacing, y: 121 };
  }

  let measuredW = 0;
  const ctx = getMeasureCtx();
  if (ctx) {
    ctx.font = `400 ${baseSize}px ${diagramFont}`;
    measuredW = ctx.measureText(str).width;
  } else {
    // Fallback heuristic if canvas unavailable
    for (const ch of [...str]) {
      measuredW += ch.charCodeAt(0) > 0x7f ? baseSize : baseSize * 0.56;
    }
  }

  const charCount = [...str].length;
  const totalBaseW = (measuredW + Math.max(0, charCount - 1) * baseSpacing) * baseScaleX;

  if (totalBaseW <= maxInnerW) {
    return { size: baseSize, scaleX: baseScaleX, letterSpacing: baseSpacing, y: 121, isFitted: false };
  }

  const ratio = maxInnerW / totalBaseW;
  const fittedSize = Math.max(18, Math.floor(baseSize * ratio * 10) / 10);
  const fittedSpacing = +(baseSpacing * ratio).toFixed(2);
  const centerY = boxY + boxH / 2;
  const fittedY = +(centerY + fittedSize * 0.36).toFixed(1);
  return { size: fittedSize, scaleX: baseScaleX, letterSpacing: fittedSpacing, y: fittedY, isFitted: true };
}

function el(tag, attrs = {}, textContent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  if (textContent !== null) {
    node.textContent = textContent;
  }
  return node;
}

function createTextFactory(diagramFont) {
  function scaledText(opts) {
    const {
      text,
      x,
      y,
      size = 28,
      weight = 700,
      color = '#111417',
      scaleX = 1,
      anchor = 'middle',
      font = 'gothic',
      letterSpacing = 0,
      opacity = 1,
      strokeWidth = 0,
    } = opts;

    const fontFamily =
      font === 'handwriting'
        ? "'Klee One', 'Yu Kyo', cursive, sans-serif"
        : diagramFont;

    const g = el('g', {
      transform: `translate(${x}, ${y}) scale(${scaleX}, 1)`,
      opacity: opacity !== 1 ? opacity : undefined,
    });

    const t = el(
      'text',
      {
        x: 0,
        y: 0,
        'font-family': fontFamily,
        'font-size': size,
        'font-weight': weight,
        fill: color,
        stroke: strokeWidth > 0 ? color : undefined,
        'stroke-width': strokeWidth > 0 ? strokeWidth : undefined,
        'paint-order': strokeWidth > 0 ? 'stroke fill' : undefined,
        'text-anchor': anchor,
        'letter-spacing': letterSpacing || undefined,
      },
      text
    );
    g.appendChild(t);
    return g;
  }

  function verticalText(opts) {
    const {
      text,
      x,
      yStart,
      step,
      size = 27,
      weight = 700,
      color = '#111417',
      scaleX = 1,
    } = opts;

    const g = el('g');
    const chars = [...String(text || '')];
    chars.forEach((ch, idx) => {
      g.appendChild(
        scaledText({
          text: ch,
          x,
          y: yStart + idx * step,
          size,
          weight,
          color,
          scaleX,
          anchor: 'middle',
        })
      );
    });
    return g;
  }

  return { scaledText, verticalText };
}

function drawDoubleSegment(seg, color, lineWidth = 4.5, gap = 10.2, color2 = null) {
  const g = el('g');
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const off = gap / 2;

  for (const sign of [-1, 1]) {
    g.appendChild(
      el('line', {
        x1: (seg.x1 + nx * off * sign).toFixed(1),
        y1: (seg.y1 + ny * off * sign).toFixed(1),
        x2: (seg.x2 + nx * off * sign).toFixed(1),
        y2: (seg.y2 + ny * off * sign).toFixed(1),
        stroke: sign === -1 ? color : color2 || color,
        'stroke-width': lineWidth,
        'stroke-linecap': 'butt',
      })
    );
  }
  return g;
}

function drawTriangle(tri, scaledText) {
  const {
    dir = 'up',
    x,
    y,
    w = 42,
    h = 44,
    text = '2',
    stroke = '#d2322d',
    textColor = null,
    fill = '#ffffff',
    strokeWidth = 2.2,
    fontSize = null,
    scaleX = 0.9,
  } = tri;

  const g = el('g');
  const hw = w / 2;
  const hh = h / 2;
  const sz = fontSize ?? Math.max(16, Math.round(h * 0.54));
  let points;
  let textY;

  if (dir === 'up') {
    points = `${x},${y - hh} ${x + hw},${y + hh} ${x - hw},${y + hh}`;
    textY = y + hh - Math.round(h * 0.16);
  } else {
    points = `${x - hw},${y - hh} ${x + hw},${y - hh} ${x},${y + hh}`;
    textY = y - hh + Math.round(h * 0.55);
  }

  g.appendChild(
    el('polygon', {
      points,
      fill,
      'fill-opacity': 0.94,
      stroke,
      'stroke-width': strokeWidth,
      'stroke-linejoin': 'miter',
    })
  );

  if (text !== undefined && text !== null && String(text) !== '') {
    g.appendChild(
      scaledText({
        text: String(text),
        x,
        y: textY,
        size: sz,
        weight: 400,
        color: textColor || stroke,
        scaleX,
      })
    );
  }
  return g;
}

function buildGridOverlay() {
  const g = el('g', { id: 'grid-overlay', opacity: 0.45, 'pointer-events': 'none' });
  for (let x = 0; x <= 1480; x += 50) {
    const major = x % 100 === 0;
    g.appendChild(
      el('line', {
        x1: x,
        y1: 0,
        x2: x,
        y2: 1050,
        stroke: major ? '#cc0000' : '#f0a0a0',
        'stroke-width': major ? 1.1 : 0.6,
      })
    );
    if (major && x > 0 && x < 1480) {
      g.appendChild(
        el(
          'text',
          { x: x + 3, y: 16, 'font-size': 13, fill: '#cc0000', 'font-family': 'monospace' },
          `${x / 10}mm`
        )
      );
    }
  }
  for (let y = 0; y <= 1050; y += 50) {
    const major = y % 100 === 0;
    g.appendChild(
      el('line', {
        x1: 0,
        y1: y,
        x2: 1480,
        y2: y,
        stroke: major ? '#0055cc' : '#a0c0f0',
        'stroke-width': major ? 1.1 : 0.6,
      })
    );
    if (major && y > 0 && y < 1050) {
      g.appendChild(
        el(
          'text',
          { x: 4, y: y + 14, 'font-size': 13, fill: '#0055cc', 'font-family': 'monospace' },
          `${y / 10}`
        )
      );
    }
  }
  return g;
}

export function computeTripSegments(trip, stationMap) {
  const fromSt = stationMap.get(trip.fromStationId);
  const toSt = stationMap.get(trip.toStationId);
  const yFrom = trip.yStart ?? (fromSt ? fromSt.y : 656);
  const yTo = trip.yEnd ?? (toSt ? toSt.y : 930);
  const xStart = Number(trip.xStart ?? 450);
  const xEnd = Number(trip.xEnd ?? 470);

  if (trip.vTurn && trip.vTurn.enabled) {
    const viaSt = stationMap.get(trip.vTurn.viaStationId);
    const yMid = trip.vTurn.yMid ?? (viaSt ? viaSt.y : Math.min(yFrom, yTo) - 160);
    const xMid = trip.vTurn.xMid ?? (xStart + xEnd) / 2;
    return [
      { x1: xStart, y1: yFrom, x2: xMid, y2: yMid },
      { x1: xMid, y1: yMid, x2: xEnd, y2: yTo },
    ];
  }

  if (trip.zigzag && trip.zigzag.enabled) {
    const z = trip.zigzag;
    const upward = yFrom > yTo;
    const yTop = z.yTop ?? 770;
    const yBot = z.yBottom ?? 860;
    const dxStep = z.dx ?? 28;
    if (upward) {
      const m1x = z.mid1X ?? xStart + 10;
      const m2x = z.mid2X ?? m1x + dxStep;
      const d1 = z.seg2StartDx ?? 1;
      const d2 = z.seg3StartDx ?? 4;
      return [
        { x1: xStart, y1: yFrom - 4, x2: m1x, y2: yTop },
        { x1: m1x + d1, y1: yTop + 6, x2: m2x, y2: yBot },
        { x1: m2x + d2, y1: yBot, x2: xEnd, y2: yTo + 3 },
      ];
    } else {
      const m1x = z.mid1X ?? xStart + 28;
      const m2x = z.mid2X ?? m1x + dxStep;
      const d2 = z.seg3StartDx ?? 2;
      return [
        { x1: xStart, y1: yFrom + 3, x2: m1x, y2: yBot },
        { x1: m1x, y1: yBot, x2: m2x, y2: yTop },
        { x1: m2x + d2, y1: yTop, x2: xEnd, y2: yTo - 3 },
      ];
    }
  }

  const pad = trip.kind === 'dotted' ? (yTo > yFrom ? 2 : -2) : 0;
  return [{ x1: xStart, y1: yFrom + pad, x2: xEnd, y2: yTo - pad }];
}

function interpolateXAtY(segments, y, preferIndex = null) {
  if (!segments || segments.length === 0) return 500;
  if (preferIndex !== null && segments[preferIndex]) {
    const s = segments[preferIndex];
    const dy = s.y2 - s.y1;
    if (Math.abs(dy) > 0.01) {
      const t = (y - s.y1) / dy;
      return s.x1 + (s.x2 - s.x1) * t;
    }
    return (s.x1 + s.x2) / 2;
  }
  const ordered = [...segments].sort((a, b) => Math.abs(b.y2 - b.y1) - Math.abs(a.y2 - a.y1));
  for (const s of ordered) {
    const minY = Math.min(s.y1, s.y2) - 8;
    const maxY = Math.max(s.y1, s.y2) + 8;
    if (y >= minY && y <= maxY) {
      const dy = s.y2 - s.y1;
      if (Math.abs(dy) > 0.01) {
        const t = (y - s.y1) / dy;
        return s.x1 + (s.x2 - s.x1) * t;
      }
      return (s.x1 + s.x2) / 2;
    }
  }
  const s = ordered[0];
  return (s.x1 + s.x2) / 2;
}

/**
 * 折返しスタイルの正規化（後方互換: 'white' / 'yellow' も解釈）
 */
function appendBoxResizeHandles(handlesG, box) {
  if (!handlesG) return;
  handlesG.appendChild(
    el('rect', {
      x: box.x - 4,
      y: box.y - 4,
      width: box.w + 8,
      height: box.h + 8,
      fill: 'none',
      stroke: '#111111',
      'stroke-width': 1.4,
      'stroke-dasharray': '4 3',
      'pointer-events': 'none',
    })
  );
  const hs = 10;
  // Right-edge X-only width resize handle
  handlesG.appendChild(
    el('rect', {
      x: box.x + box.w - hs / 2,
      y: box.y + box.h / 2 - hs / 2,
      width: hs,
      height: hs,
      fill: '#ffffff',
      stroke: '#111111',
      'stroke-width': 2.0,
      'data-drag-kind': 'box-w',
      'data-drag-id': box.id || '',
      class: 'drag-x handle-visible',
    })
  );
  // Bottom-edge Y-only height resize handle
  handlesG.appendChild(
    el('rect', {
      x: box.x + box.w / 2 - hs / 2,
      y: box.y + box.h - hs / 2,
      width: hs,
      height: hs,
      fill: '#ffffff',
      stroke: '#111111',
      'stroke-width': 2.0,
      'data-drag-kind': 'box-h',
      'data-drag-id': box.id || '',
      class: 'drag-y handle-visible',
    })
  );
}

export function resolveTurnaroundStyle(c) {
  const s = c.style || 'circle-white';
  if (s === 'white') return 'circle-white';
  if (s === 'yellow') return 'circle-yellow';
  return s;
}

export function renderScheduleSVG(doc, pageIndex = 0, options = {}) {
  const {
    showHandwriting = true,
    showEstimated = true,
    showGrid = false,
    hasMsPGothic = true,
    selectedTripId = null,
    selectedStationId = null,
    selectedTurnaroundId = null,
    selectedBoxId = null,
    forExport = false,
  } = options;

  const diagramFont = getDiagramFontFamily(hasMsPGothic);
  const { scaledText, verticalText } = createTextFactory(diagramFont);
  const numFit = hasMsPGothic ? 1.0 : 0.82;

  const page = doc.pages[pageIndex] || doc.pages[0];
  const { frame, meta } = doc;
  const fx = frame.x;
  const fy = frame.y;
  const fw = frame.w;
  const fh = frame.h;
  const hdrY1 = frame.headerLine1Y;
  const hdrY2 = frame.headerLine2Y;
  const leftDivX = frame.stationDividerX;

  const svg = el('svg', {
    xmlns: SVG_NS,
    viewBox: '0 0 1480 1050',
    width: '148mm',
    height: '105mm',
    'text-rendering': 'geometricPrecision',
    role: 'img',
    'aria-label': doc.name || '横浜市営バス 行路表',
  });

  // White paper background
  svg.appendChild(el('rect', { x: 0, y: 0, width: 1480, height: 1050, fill: '#ffffff' }));

  // =========================================================================
  // 1. HEADER AREA
  // =========================================================================
  const headerG = el('g', { id: 'layer-header' });

  if (meta.slogan) {
    headerG.appendChild(
      scaledText({
        text: meta.slogan,
        x: 214,
        y: 72,
        size: 38,
        weight: 400,
        color: '#cb3830',
        scaleX: 1.0,
        letterSpacing: 2.5,
      })
    );
  }

  const routeStr = String(meta.routeNumber ?? '').trim();
  if (routeStr !== '') {
    const isLongRoute = [...routeStr].length >= 3;
    headerG.appendChild(
      scaledText({
        text: routeStr,
        x: isLongRoute ? 186 : 207,
        y: 146,
        size: 82,
        weight: 400,
        color: '#111417',
        scaleX: isLongRoute ? 0.86 : 1.04,
        letterSpacing: isLongRoute ? 1 : 3,
        strokeWidth: 0.5,
      })
    );
    headerG.appendChild(
      scaledText({ text: '系', x: isLongRoute ? 290 : 284, y: 124, size: 24, weight: 400, color: '#111417' })
    );
    headerG.appendChild(
      scaledText({ text: '統', x: isLongRoute ? 314 : 308, y: 147, size: 24, weight: 400, color: '#111417' })
    );
  }

  // Run number badge (auto-fit font size preserving aspect ratio for 3+ full-width chars; omitted when blank)
  const runStr = String(meta.runNumber ?? '').trim();
  if (runStr !== '') {
    const runBox = { x: 445, y: 55, w: 228, h: 76 };
    headerG.appendChild(
      el('rect', { x: runBox.x, y: runBox.y, width: runBox.w, height: runBox.h, fill: '#2b2f34' })
    );
    const runMetrics = computeRunNumberMetrics(runStr, diagramFont, runBox.w, runBox.y, runBox.h);
    headerG.appendChild(
      scaledText({
        text: runStr,
        x: runMetrics.isFitted ? runBox.x + runBox.w / 2 : runBox.x + runBox.w / 2 + 3,
        y: runMetrics.y,
        size: runMetrics.size,
        weight: 400,
        color: '#ffffff',
        scaleX: runMetrics.scaleX,
        letterSpacing: runMetrics.letterSpacing,
      })
    );
  }

  // Day type badge (omitted when blank)
  const dayStr = String(meta.dayType ?? '').trim();
  if (dayStr !== '') {
    const dayColors = { '休': '#df2026', '平': '#383d44', '土': '#1d5ec4' };
    const dayBg = dayColors[dayStr] || '#383d44';
    headerG.appendChild(
      el('rect', { x: 774, y: 32, width: 101, height: 75, fill: dayBg })
    );
    headerG.appendChild(
      scaledText({
        text: dayStr,
        x: 824.5,
        y: 95,
        size: 76,
        weight: 400,
        color: '#ffffff',
        scaleX: 1.0,
      })
    );
  }

  if (meta.totalDistance !== undefined && meta.totalDistance !== null && String(meta.totalDistance) !== '') {
    headerG.appendChild(
      scaledText({ text: '総距離', x: 768, y: 142, size: 25, weight: 400, color: '#111417', scaleX: 0.96, anchor: 'start' })
    );
    headerG.appendChild(
      scaledText({ text: String(meta.totalDistance), x: 886, y: 142, size: 27, weight: 400, color: '#111417', scaleX: 1.0, anchor: 'end' })
    );
  }

  if (meta.code) {
    const codeStr = String(meta.code);
    const codeFit = codeStr.length > 8 ? 0.86 * (8.4 / codeStr.length) : 0.86;
    headerG.appendChild(
      scaledText({
        text: codeStr,
        x: 1015 + (codeStr.length > 8 ? 10 : 29),
        y: 86,
        size: 49,
        weight: 700,
        color: meta.codeColor || '#111417',
        scaleX: codeFit * numFit,
        letterSpacing: 0,
        strokeWidth: 0.5,
      })
    );
  }

  if (meta.workMinutes !== undefined && meta.workMinutes !== null && String(meta.workMinutes) !== '') {
    headerG.appendChild(
      scaledText({ text: '労働時間', x: 936, y: 142, size: 25, weight: 400, color: '#111417', scaleX: 1.0, anchor: 'start' })
    );
    headerG.appendChild(
      scaledText({ text: String(meta.workMinutes), x: 1114, y: 142, size: 27, weight: 400, color: '#111417', scaleX: 1.0, anchor: 'end' })
    );
  }

  const estSet = new Set(meta.estimatedFields || []);
  const dutyRows = [
    { key: 'clockIn', label: '出勤時刻', value: meta.clockIn, y: 58 },
    { key: 'clockOut', label: '退庁時刻', value: meta.clockOut, y: 86 },
    { key: 'restraintMinutes', label: '拘束時分', value: meta.restraintMinutes, y: 114 },
    { key: 'drivingMinutes', label: '乗務時分', value: meta.drivingMinutes, y: 142 },
  ];
  for (const row of dutyRows) {
    const isEst = estSet.has(row.key);
    headerG.appendChild(
      scaledText({ text: row.label, x: 1152, y: row.y, size: 23, weight: 400, color: '#111417', scaleX: 0.94, anchor: 'start' })
    );
    let valStr = row.value ?? '';
    let valColor = '#111417';
    if (isEst) {
      if (showEstimated && valStr !== '') valColor = '#556070';
      else valStr = '';
    }
    if (valStr !== '') {
      headerG.appendChild(
        scaledText({ text: String(valStr), x: 1344, y: row.y, size: 26, weight: 400, color: valColor, scaleX: 0.96, anchor: 'end' })
      );
    }
  }

  const pageDivX = 1358;
  headerG.appendChild(
    el('line', { x1: pageDivX, y1: fy, x2: pageDivX, y2: hdrY1, stroke: '#111417', 'stroke-width': 2.2 })
  );
  const displayPage =
    meta.pageOverride && String(meta.pageOverride).trim() !== '' && doc.pages.length === 1
      ? String(meta.pageOverride)
      : String(pageIndex + 1);
  const hasRealMulti = doc.pages.length > 1;
  const totalPagesEst = !hasRealMulti && estSet.has('totalPages');
  const displayTotal = hasRealMulti
    ? String(doc.pages.length)
    : meta.totalPagesOverride && String(meta.totalPagesOverride).trim() !== ''
      ? String(meta.totalPagesOverride)
      : String(doc.pages.length);

  headerG.appendChild(
    scaledText({ text: displayPage, x: 1394, y: 74, size: 40, weight: 400, color: '#111417', scaleX: 1.0 })
  );
  headerG.appendChild(
    el('line', { x1: 1366, y1: 103, x2: 1422, y2: 82, stroke: '#111417', 'stroke-width': 2.0 })
  );
  if (!totalPagesEst || showEstimated) {
    headerG.appendChild(
      scaledText({
        text: displayTotal,
        x: 1394,
        y: 142,
        size: 40,
        weight: 400,
        color: totalPagesEst ? '#556070' : '#111417',
        scaleX: 1.0,
      })
    );
  }
  svg.appendChild(headerG);

  // Interactive handles layer (drawn on top, omitted during export/print)
  const handlesG = forExport ? null : el('g', { id: 'layer-handles' });

  // =========================================================================
  // 2. STATION HORIZONTAL LINES & LEFT LABELS
  // =========================================================================
  const stationMap = new Map();
  const stationG = el('g', { id: 'layer-stations' });

  for (const st of page.stations || []) {
    stationMap.set(st.id, st);
    const isSelSt = !forExport && selectedStationId === st.id;
    const x1 = st.lineStartX ?? leftDivX + 4.5;
    const x2 = st.lineEndX ?? fx + fw - 5;

    if (isSelSt) {
      stationG.appendChild(
        el('line', {
          x1: fx + 4,
          y1: st.y,
          x2: fx + fw - 4,
          y2: st.y,
          stroke: '#111111',
          'stroke-opacity': 0.12,
          'stroke-width': 20,
        })
      );
    }

    if (st.label) {
      const lblNode = scaledText({
        text: st.label,
        x: st.labelX ?? 133,
        y: st.y + (st.labelDy ?? 10),
        size: st.labelSize ?? (st.label.length >= 6 ? 26 : 29),
        weight: st.labelWeight ?? 700,
        color: st.labelColor ?? '#111417',
        scaleX: st.labelScaleX ?? (st.label.length >= 6 ? 0.96 : 1.0),
        anchor: 'middle',
      });
      if (!forExport) {
        lblNode.setAttribute('data-drag-kind', 'station-y');
        lblNode.setAttribute('data-drag-id', st.id);
        lblNode.setAttribute('class', 'drag-y');
      }
      stationG.appendChild(lblNode);
    }

    const segs = st.segments || [{ x1, x2 }];
    for (const seg of segs) {
      if (st.lineType === 'dot') {
        stationG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: st.y,
            x2: seg.x2,
            y2: st.y,
            stroke: '#16181a',
            'stroke-width': 6.0,
            'stroke-dasharray': '6 7',
            'stroke-linecap': 'butt',
          })
        );
      } else if (st.lineType === 'dash') {
        stationG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: st.y,
            x2: seg.x2,
            y2: st.y,
            stroke: '#22262a',
            'stroke-width': 2.4,
            'stroke-dasharray': '9.5 5.5',
            'stroke-linecap': 'butt',
          })
        );
      } else if (st.lineType === 'solid') {
        stationG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: st.y,
            x2: seg.x2,
            y2: st.y,
            stroke: '#22262a',
            'stroke-width': 2.0,
          })
        );
      }
    }

    if (st.endDot && st.endDot.enabled !== false) {
      stationG.appendChild(
        el('circle', {
          cx: st.endDot.x ?? x2,
          cy: st.y,
          r: st.endDot.r ?? 8.0,
          fill: '#16181a',
        })
      );
    }

    // Interactive station hit line (Y-only drag) & left/right endpoint handles (X-only drag)
    if (!forExport) {
      stationG.appendChild(
        el('line', {
          x1,
          y1: st.y,
          x2,
          y2: st.y,
          stroke: 'transparent',
          'stroke-width': 16,
          'data-drag-kind': 'station-y',
          'data-drag-id': st.id,
          class: 'drag-y',
        })
      );

      // Endpoint drag handles (always grab-able on hover, clearly visible when station selected)
      const hSize = isSelSt ? 12 : 9;
      for (const [kind, hx] of [
        ['station-start-x', x1],
        ['station-end-x', x2],
      ]) {
        handlesG.appendChild(
          el('rect', {
            x: hx - hSize / 2,
            y: st.y - hSize / 2,
            width: hSize,
            height: hSize,
            fill: isSelSt ? '#111111' : '#ffffff',
            stroke: '#111111',
            'stroke-width': 1.8,
            opacity: isSelSt ? 0.95 : 0.0,
            'data-drag-kind': kind,
            'data-drag-id': st.id,
            class: isSelSt ? 'drag-x handle-visible' : 'drag-x handle-hover',
          })
        );
      }
    }
  }
  svg.appendChild(stationG);

  // =========================================================================
  // 3. EFFECTIVE DATE BOX
  // =========================================================================
  const ed = meta.effectiveDate;
  if (ed && ed.enabled !== false && ed.text) {
    const edG = el('g', { id: 'layer-effective-date' });
    const pos = ed.position || 'top-left';
    const ex = ed.x ?? (pos === 'bottom-left' ? 72 : 231);
    const ey = ed.y ?? (pos === 'bottom-left' ? 976 : 178);
    const ew = ed.w ?? (pos === 'bottom-left' ? 112 : 102);
    const eh = ed.h ?? (pos === 'bottom-left' ? 35 : 52);
    const esize = ed.size ?? (pos === 'bottom-left' ? 22 : 27);
    const edy = ed.dy ?? (pos === 'bottom-left' ? 7 : 9);

    edG.appendChild(
      el('rect', {
        x: ex,
        y: ey,
        width: ew,
        height: eh,
        fill: '#ffffff',
        stroke: '#22262a',
        'stroke-width': ed.strokeWidth ?? 1.8,
      })
    );
    edG.appendChild(
      scaledText({
        text: ed.text,
        x: ex + ew / 2,
        y: ey + eh / 2 + edy,
        size: esize,
        weight: 400,
        color: '#111417',
        scaleX: ed.scaleX ?? 1.0,
      })
    );
    svg.appendChild(edG);
  }

  // =========================================================================
  // 4. STRUCTURED TRIPS
  // =========================================================================
  const linesG = el('g', { id: 'layer-lines' });
  const badgesG = el('g', { id: 'layer-badges' });
  const triG = el('g', { id: 'layer-triangles' });
  const timesG = el('g', { id: 'layer-times' });
  const tripLabelsG = el('g', { id: 'layer-trip-labels' });

  for (const trip of page.trips || []) {
    const segs = computeTripSegments(trip, stationMap);
    const fromSt = stationMap.get(trip.fromStationId);
    const toSt = stationMap.get(trip.toStationId);
    const yFrom = trip.yStart ?? (fromSt ? fromSt.y : 656);
    const yTo = trip.yEnd ?? (toSt ? toSt.y : 930);
    const upward = trip.vTurn?.enabled ? segs[0].y1 > segs[0].y2 : yFrom > yTo;
    const arrUpward = trip.vTurn?.enabled ? segs[segs.length - 1].y1 > segs[segs.length - 1].y2 : upward;
    const isSelected = !forExport && selectedTripId && trip.id === selectedTripId;

    // Subtle selection band behind trip
    if (isSelected) {
      for (const s of segs) {
        linesG.appendChild(
          el('line', {
            x1: s.x1,
            y1: s.y1,
            x2: s.x2,
            y2: s.y2,
            stroke: '#111111',
            'stroke-opacity': 0.13,
            'stroke-width': 26,
            'stroke-linecap': 'round',
          })
        );
      }
    }

    // Draw segments
    for (const seg of segs) {
      if (trip.kind === 'double') {
        linesG.appendChild(
          drawDoubleSegment(seg, trip.color || '#2e9e26', trip.lineWidth ?? 4.5, trip.gap ?? 10.4, trip.color2 || null)
        );
      } else if (trip.kind === 'dotted') {
        linesG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: seg.y1,
            x2: seg.x2,
            y2: seg.y2,
            stroke: trip.color || '#16181a',
            'stroke-width': trip.width ?? 6.2,
            'stroke-dasharray': trip.dasharray ?? '5.5 6.5',
            'stroke-linecap': 'butt',
          })
        );
      } else {
        linesG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: seg.y1,
            x2: seg.x2,
            y2: seg.y2,
            stroke: trip.color || '#16181a',
            'stroke-width': trip.width ?? 10.5,
            'stroke-linecap': 'butt',
          })
        );
      }

      // Interactive hit line for X-parallel drag of entire trip
      if (!forExport) {
        linesG.appendChild(
          el('line', {
            x1: seg.x1,
            y1: seg.y1,
            x2: seg.x2,
            y2: seg.y2,
            stroke: 'transparent',
            'stroke-width': 22,
            'data-drag-kind': 'trip-x',
            'data-drag-id': trip.id,
            class: 'drag-x',
          })
        );
      }
    }

    // Selected trip start/end X-adjustment handles
    if (isSelected) {
      const hSize = 11;
      handlesG.appendChild(
        el('rect', {
          x: trip.xStart - hSize / 2,
          y: yFrom - hSize / 2,
          width: hSize,
          height: hSize,
          fill: '#111111',
          stroke: '#ffffff',
          'stroke-width': 1.5,
          'data-drag-kind': 'trip-start-x',
          'data-drag-id': trip.id,
          class: 'drag-x handle-visible',
        })
      );
      handlesG.appendChild(
        el('rect', {
          x: trip.xEnd - hSize / 2,
          y: yTo - hSize / 2,
          width: hSize,
          height: hSize,
          fill: '#ffffff',
          stroke: '#111111',
          'stroke-width': 2.0,
          'data-drag-kind': 'trip-end-x',
          'data-drag-id': trip.id,
          class: 'drag-x handle-visible',
        })
      );
    }

    // Route badge on line (Y-only drag along line)
    if (trip.badge && trip.badge.enabled !== false && trip.badge.text) {
      const b = trip.badge;
      const by =
        b.y ??
        (trip.vTurn?.enabled
          ? (stationMap.get(trip.vTurn.viaStationId)?.y ?? 780) - 12
          : (yFrom + yTo) / 2);
      const bx = b.x ?? interpolateXAtY(segs, by);
      const bw = b.w ?? 48;
      const bh = b.h ?? 50;
      const bgNode = el('g', forExport ? {} : { 'data-drag-kind': 'badge-y', 'data-drag-id': trip.id, class: 'drag-y' });
      bgNode.appendChild(
        el('rect', { x: bx - bw / 2, y: by - bh / 2, width: bw, height: bh, fill: b.bg || '#2b2f34' })
      );
      bgNode.appendChild(
        scaledText({
          text: String(b.text),
          x: bx,
          y: by + (b.dy ?? 12),
          size: b.size ?? 34,
          weight: 400,
          color: b.color || '#ffffff',
          scaleX: (b.scaleX ?? 0.96) * numFit,
        })
      );
      badgesG.appendChild(bgNode);
    }

    // Departure time + highlight box + triangle + label
    if (trip.departure && trip.departure.text) {
      const dep = trip.departure;
      const isDeadhead = trip.kind === 'dotted';
      const isHighlight = dep.highlight !== undefined ? dep.highlight : !isDeadhead;
      const textLen = String(dep.text).length;
      const dSize = dep.size ?? (isDeadhead ? 50 : 58);
      const dWeight = dep.weight ?? (isDeadhead ? 400 : 700);
      const defaultW = textLen >= 4 ? 112 : 92;
      const defaultH = 66;
      const lineClear = fromSt?.lineType === 'dot' ? 6 : 4;

      let bx, by, bw, bh, tx, ty;
      if (dep.box) {
        bx = dep.box.x;
        by = dep.box.y;
        bw = dep.box.w;
        bh = dep.box.h;
      } else if (isHighlight) {
        bw = dep.boxW ?? defaultW;
        bh = dep.boxH ?? defaultH;
        bx = trip.xStart - bw / 2;
        // Clear margin below/above station line
        by = upward ? yFrom + lineClear : yFrom - bh - lineClear;
      }

      const depGroup = el(
        'g',
        forExport ? {} : { 'data-drag-kind': 'trip-dep', 'data-drag-id': trip.id, class: 'drag-axis' }
      );

      if (isHighlight) {
        const borderColor = dep.redBorder ? '#cf302a' : dep.border || 'none';
        depGroup.appendChild(
          el('rect', {
            x: bx,
            y: by,
            width: bw,
            height: bh,
            fill: dep.bg ?? '#f7ea18',
            stroke: borderColor,
            'stroke-width': borderColor !== 'none' ? (dep.borderWidth ?? 2.4) : undefined,
          })
        );
        tx = dep.x ?? bx + bw / 2;
        ty = dep.y ?? by + bh - 10;
      } else {
        tx = dep.x ?? trip.xStart;
        // Comfortable margin below/above station line (prevents text touching the line!)
        ty = dep.y ?? (upward ? yFrom + Math.round(dSize * 0.96) + 8 : yFrom - 10);
      }

      depGroup.appendChild(
        scaledText({
          text: String(dep.text),
          x: tx,
          y: ty,
          size: dSize,
          weight: dWeight,
          color: dep.color ?? '#111417',
          scaleX: (dep.scaleX ?? (isDeadhead ? 0.94 : 0.91)) * numFit,
          strokeWidth: dep.strokeWidth ?? (dWeight >= 700 ? 0.55 : 0),
        })
      );
      timesG.appendChild(depGroup);

      // Triangle on departure (△ / ▽, red or black)
      if (dep.triangle && dep.triangle.dir && dep.triangle.dir !== 'none') {
        const tr = dep.triangle;
        const triX = tr.x ?? (isHighlight ? bx + 26 : trip.xStart - 28);
        const triY = tr.y ?? (tr.dir === 'up' ? yFrom - 25 : yFrom + 25);
        const triStroke = tr.color === 'black' ? '#16181a' : tr.stroke || '#d2322d';
        const triNode = drawTriangle(
          {
            dir: tr.dir,
            x: triX,
            y: triY,
            w: tr.w ?? 42,
            h: tr.h ?? 44,
            text: tr.text ?? '2',
            stroke: triStroke,
          },
          scaledText
        );
        if (!forExport) {
          triNode.setAttribute('data-drag-kind', 'trip-tri');
          triNode.setAttribute('data-drag-id', trip.id);
          triNode.setAttribute('class', 'drag-axis');
        }
        triG.appendChild(triNode);
      }

      // Departure auxiliary label (e.g. 終発)
      if (dep.label && (typeof dep.label === 'string' ? dep.label.trim() !== '' : dep.label.text)) {
        const lb = typeof dep.label === 'string' ? { text: dep.label } : dep.label;
        const lx = lb.x ?? (upward ? (bx ?? tx) + (bw ?? 90) + 38 : tx);
        const ly = lb.y ?? (upward ? ty - 6 : (by ?? ty) - 12);
        tripLabelsG.appendChild(
          scaledText({
            text: lb.text,
            x: lx,
            y: ly,
            size: lb.size ?? 31,
            weight: lb.weight ?? 700,
            color: lb.color ?? '#cf2e2e',
            scaleX: lb.scaleX ?? 1.0,
          })
        );
      }
    }

    // Arrival time (with improved clearance below station line!)
    if (trip.arrival && trip.arrival.text) {
      const arr = trip.arrival;
      const isDeadhead = trip.kind === 'dotted';
      const aSize = arr.size ?? (isDeadhead ? 31 : 43);
      const aWeight = arr.weight ?? (isDeadhead ? 400 : 700);
      const ax = arr.x ?? trip.xEnd;
      const ay = arr.y ?? (arrUpward ? yTo - 12 : yTo + Math.round(aSize * 0.95) + 9);
      const arrNode = scaledText({
        text: String(arr.text),
        x: ax,
        y: ay,
        size: aSize,
        weight: aWeight,
        color: arr.color ?? '#111417',
        scaleX: (arr.scaleX ?? (isDeadhead ? 0.96 : 0.92)) * numFit,
        strokeWidth: arr.strokeWidth ?? (aWeight >= 700 ? 0.55 : 0),
      });
      if (!forExport) {
        arrNode.setAttribute('data-drag-kind', 'trip-arr');
        arrNode.setAttribute('data-drag-id', trip.id);
        arrNode.setAttribute('class', 'drag-axis');
      }
      timesG.appendChild(arrNode);
    }

    // Passing minutes at intermediate stations
    for (const p of trip.passing || []) {
      if (!p.text) continue;
      const st = stationMap.get(p.stationId);
      const pyBase = st ? st.y : 760;
      const lineX = interpolateXAtY(segs, pyBase, p.segIndex ?? null);
      const sideSign = p.side === 'left' ? -1 : 1;
      const px = p.x ?? lineX + sideSign * 38 + (p.dx ?? 0);
      const py = p.y ?? pyBase - 10 + (p.dy ?? 0);
      const pWeight = p.weight ?? 700;

      const pNode = scaledText({
        text: String(p.text),
        x: px,
        y: py,
        size: p.size ?? 46,
        weight: pWeight,
        color: p.color ?? '#111417',
        scaleX: (p.scaleX ?? 0.9) * numFit,
        strokeWidth: p.strokeWidth ?? (pWeight >= 700 ? 0.55 : 0),
      });
      if (!forExport) {
        pNode.setAttribute('data-drag-kind', 'passing');
        pNode.setAttribute('data-drag-id', trip.id);
        pNode.setAttribute('data-pass-id', p.id);
        pNode.setAttribute('class', 'drag-axis');
      }
      timesG.appendChild(pNode);
    }
  }

  svg.appendChild(linesG);
  svg.appendChild(badgesG);

  // =========================================================================
  // 5. BOXES & ANNOTATIONS (Rect / Vertical Band / Split Code / Circle Stamp / Free Text)
  // =========================================================================
  const boxesG = el('g', { id: 'layer-boxes' });
  for (const box of page.boxes || []) {
    const shape = box.shape || (box.innerRect ? 'split' : 'rect');
    const isSelBox = !forExport && selectedBoxId && box.id === selectedBoxId;
    const bg = box.bg && box.bg !== 'none' ? box.bg : 'none';
    const border = box.border && box.border !== 'none' ? box.border : 'none';
    const gAttrs = forExport
      ? {}
      : { 'data-drag-kind': 'box', 'data-drag-id': box.id || '', class: 'drag-axis' };
    const bgG = el('g', gAttrs);

    if (shape === 'circle') {
      const r = box.r ?? 24;
      bgG.appendChild(
        el('circle', {
          cx: box.x,
          cy: box.y,
          r,
          fill: bg === 'none' ? 'transparent' : bg,
          stroke: border === 'none' ? 'none' : border,
          'stroke-width': border !== 'none' ? (box.borderWidth ?? 2.4) : undefined,
        })
      );
      if (box.text) {
        const sz = box.size ?? Math.round(r * 1.25);
        bgG.appendChild(
          scaledText({
            text: String(box.text),
            x: box.x,
            y: box.y + (box.dy ?? Math.round(sz * 0.36)),
            size: sz,
            weight: box.weight ?? 700,
            color: box.color ?? '#cf2e2e',
            scaleX: box.scaleX ?? 1.0,
          })
        );
      }
      if (isSelBox) {
        handlesG.appendChild(
          el('circle', {
            cx: box.x,
            cy: box.y,
            r: r + 5,
            fill: 'none',
            stroke: '#111111',
            'stroke-width': 1.4,
            'stroke-dasharray': '4 3',
            'pointer-events': 'none',
          })
        );
      }
    } else if (shape === 'text') {
      // Legacy / borderless text anchored at (x, y)
      const txtLines = String(box.text || '').split('\n');
      const sz = box.size ?? 30;
      const lineStep = box.step ?? Math.round(sz * 1.25);
      if (box.vertical) {
        bgG.appendChild(
          verticalText({
            text: box.text,
            x: box.x,
            yStart: box.y,
            step: box.step ?? 34,
            size: sz,
            weight: box.weight ?? 700,
            color: box.color ?? '#111417',
            scaleX: box.scaleX ?? 1.0,
          })
        );
      } else {
        txtLines.forEach((lineStr, idx) => {
          bgG.appendChild(
            scaledText({
              text: lineStr,
              x: box.x,
              y: box.y + idx * lineStep,
              size: sz,
              weight: box.weight ?? 700,
              color: box.color ?? '#111417',
              scaleX: box.scaleX ?? 1.0,
              anchor: box.anchor ?? 'middle',
              letterSpacing: box.letterSpacing ?? 0,
            })
          );
        });
      }
      if (isSelBox) {
        const estW = Math.max(60, Math.max(...txtLines.map((s) => [...s].length)) * sz * (box.scaleX ?? 1) + 16);
        const estH = txtLines.length * lineStep;
        handlesG.appendChild(
          el('rect', {
            x: box.x - estW / 2,
            y: box.y - sz * 0.9,
            width: estW,
            height: estH,
            fill: 'none',
            stroke: '#111111',
            'stroke-width': 1.4,
            'stroke-dasharray': '4 3',
            'pointer-events': 'none',
          })
        );
      }
    } else if (shape === 'split') {
      // 2-column code box (e.g. [213] 00)
      bgG.appendChild(
        el('rect', {
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          fill: bg === 'none' ? 'transparent' : bg,
          stroke: border === 'none' ? 'none' : border,
          'stroke-width': border !== 'none' ? (box.borderWidth ?? 1.5) : undefined,
        })
      );

      if (box.innerRect && box.lines) {
        // Exact legacy preset preservation (P11 [213] 00)
        bgG.appendChild(
          el('rect', {
            x: box.innerRect.x,
            y: box.innerRect.y,
            width: box.innerRect.w,
            height: box.innerRect.h,
            fill: 'none',
            stroke: box.innerRect.border ?? '#22262a',
            'stroke-width': box.innerRect.borderWidth ?? 1.6,
          })
        );
        box.lines.forEach((ln) => {
          bgG.appendChild(
            scaledText({
              text: ln.text,
              x: ln.x ?? box.x + box.w / 2,
              y: ln.y,
              size: ln.size ?? 31,
              weight: ln.weight ?? 400,
              color: ln.color ?? box.color ?? '#111417',
              scaleX: ln.scaleX ?? 1.0,
              anchor: ln.anchor ?? 'middle',
              letterSpacing: ln.letterSpacing ?? 0,
            })
          );
        });
      } else {
        const ratio = box.splitRatio ?? 0.56;
        const leftW = Math.round(box.w * ratio);
        const pad = 6;
        const strokeCol = border !== 'none' ? border : '#22262a';
        if (box.innerBox !== false) {
          bgG.appendChild(
            el('rect', {
              x: box.x + pad + 2,
              y: box.y + pad,
              width: Math.max(12, leftW - pad - 4),
              height: Math.max(12, box.h - pad * 2),
              fill: 'none',
              stroke: strokeCol,
              'stroke-width': box.borderWidth ?? 1.6,
            })
          );
        } else {
          bgG.appendChild(
            el('line', {
              x1: box.x + leftW,
              y1: box.y,
              x2: box.x + leftW,
              y2: box.y + box.h,
              stroke: strokeCol,
              'stroke-width': box.borderWidth ?? 1.6,
            })
          );
        }
        const sz = box.size ?? 30;
        const ty = box.y + box.h / 2 + Math.round(sz * 0.36);
        bgG.appendChild(
          scaledText({
            text: String(box.leftText ?? ''),
            x: box.x + leftW / 2 + 2,
            y: ty,
            size: sz,
            weight: box.weight ?? 400,
            color: box.color ?? '#111417',
            scaleX: box.scaleX ?? 1.0,
            letterSpacing: 2,
          })
        );
        bgG.appendChild(
          scaledText({
            text: String(box.rightText ?? ''),
            x: box.x + leftW + (box.w - leftW) / 2,
            y: ty,
            size: sz,
            weight: box.weight ?? 400,
            color: box.color ?? '#111417',
            scaleX: box.scaleX ?? 1.0,
          })
        );
      }

      if (isSelBox) {
        appendBoxResizeHandles(handlesG, box);
      }
    } else {
      // Standard rectangular box (horizontal multi-line OR vertical band; supports transparent bg / no border)
      bgG.appendChild(
        el('rect', {
          x: box.x,
          y: box.y,
          width: box.w,
          height: box.h,
          fill: bg === 'none' ? 'transparent' : bg,
          stroke: border === 'none' ? 'none' : border,
          'stroke-width': border !== 'none' ? (box.borderWidth ?? 1.8) : undefined,
        })
      );

      if (box.vertical) {
        const chars = [...String(box.text || '').replace(/\n/g, '')];
        const sz = box.size ?? 26;
        const step = box.step ?? (chars.length > 1 ? Math.min(34, (box.h - 20) / chars.length) : 29);
        const autoYStart =
          chars.length > 0
            ? box.y + (box.h - (chars.length - 1) * step) / 2 + Math.round(sz * 0.35)
            : box.y + box.h / 2;
        bgG.appendChild(
          verticalText({
            text: chars.join(''),
            x: box.x + box.w / 2,
            yStart: box.yStart ?? autoYStart,
            step,
            size: sz,
            weight: box.weight ?? 700,
            color: box.color ?? '#111417',
            scaleX: box.scaleX ?? 1.0,
          })
        );
      } else if (box.lines) {
        box.lines.forEach((ln) => {
          bgG.appendChild(
            scaledText({
              text: ln.text,
              x: ln.x ?? box.x + box.w / 2,
              y: ln.y,
              size: ln.size ?? 22,
              weight: ln.weight ?? 700,
              color: ln.color ?? box.color ?? '#111417',
              scaleX: ln.scaleX ?? 0.94,
              anchor: ln.anchor ?? 'middle',
              letterSpacing: ln.letterSpacing ?? 0,
            })
          );
        });
      } else if (box.text) {
        const lines = String(box.text).split('\n');
        const sz = box.size ?? 27;
        if (lines.length === 1) {
          bgG.appendChild(
            scaledText({
              text: lines[0],
              x: box.x + box.w / 2,
              y: box.y + box.h / 2 + (box.dy ?? Math.round(sz * 0.36)),
              size: sz,
              weight: box.weight ?? 400,
              color: box.color ?? '#111417',
              scaleX: box.scaleX ?? 1.0,
              letterSpacing: box.letterSpacing ?? 0,
            })
          );
        } else {
          const lineH = Math.round(sz * 1.24);
          const totalH = (lines.length - 1) * lineH;
          const firstY = box.y + box.h / 2 - totalH / 2 + Math.round(sz * 0.35);
          lines.forEach((lineStr, idx) => {
            bgG.appendChild(
              scaledText({
                text: lineStr,
                x: box.x + box.w / 2,
                y: firstY + idx * lineH,
                size: sz,
                weight: box.weight ?? 700,
                color: box.color ?? '#111417',
                scaleX: box.scaleX ?? 1.0,
                letterSpacing: box.letterSpacing ?? 0,
              })
            );
          });
        }
      }

      if (isSelBox) {
        appendBoxResizeHandles(handlesG, box);
      }
    }

    boxesG.appendChild(bgG);
  }
  svg.appendChild(boxesG);

  // =========================================================================
  // 6. TURNAROUND MARKERS (Circles & Triangles: white/yellow/red/black, up/down)
  // =========================================================================
  const turnG = el('g', { id: 'layer-turnarounds' });
  for (const c of page.turnarounds || []) {
    const styleKey = resolveTurnaroundStyle(c);
    const isSelTa = !forExport && selectedTurnaroundId === c.id;
    const g = el(
      'g',
      forExport ? {} : { 'data-drag-kind': 'turnaround', 'data-drag-id': c.id, class: 'drag-axis' }
    );

    if (styleKey.startsWith('tri-')) {
      const dir = styleKey.includes('-up-') ? 'up' : 'down';
      const isRed = styleKey.endsWith('-red');
      const r = c.r ?? 22;
      const w = Math.round(r * 1.9);
      const h = Math.round(r * 2.0);
      const stroke = c.stroke ?? (isRed ? '#d2322d' : '#16181a');
      const textColor = c.textColor ?? (isRed ? '#d2322d' : '#111417');

      if (isSelTa) {
        g.appendChild(
          el('rect', {
            x: c.x - w / 2 - 5,
            y: c.y - h / 2 - 5,
            width: w + 10,
            height: h + 10,
            fill: 'none',
            stroke: '#111111',
            'stroke-width': 1.4,
            'stroke-dasharray': '3 3',
          })
        );
      }

      g.appendChild(
        drawTriangle(
          {
            dir,
            x: c.x,
            y: c.y,
            w,
            h,
            text: c.text ?? '',
            stroke,
            textColor,
            fill: c.fill ?? '#ffffff',
            strokeWidth: c.strokeWidth ?? 2.2,
            scaleX: (c.scaleX ?? 0.9) * numFit,
          },
          scaledText
        )
      );
    } else {
      const isYellow = styleKey === 'circle-yellow';
      const fill = c.fill ?? (isYellow ? '#f7ea18' : '#ffffff');
      const stroke = c.stroke ?? (isYellow ? '#2d58a8' : '#16181a');
      const textColor = c.textColor ?? (isYellow ? '#c93830' : '#111417');
      const r = c.r ?? (isYellow ? 36 : 25);
      const size = c.size ?? (r >= 34 ? 46 : 33);
      const dy = c.dy ?? Math.round(size * 0.35);

      if (isSelTa) {
        g.appendChild(
          el('circle', {
            cx: c.x,
            cy: c.y,
            r: r + 5,
            fill: 'none',
            stroke: '#111111',
            'stroke-width': 1.4,
            'stroke-dasharray': '3 3',
          })
        );
      }

      g.appendChild(
        el('circle', {
          cx: c.x,
          cy: c.y,
          r,
          fill,
          stroke,
          'stroke-width': c.strokeWidth ?? 2.4,
        })
      );
      if (c.text !== undefined && c.text !== null && String(c.text) !== '') {
        g.appendChild(
          scaledText({
            text: String(c.text),
            x: c.x,
            y: c.y + dy,
            size,
            weight: c.weight ?? 400,
            color: textColor,
            scaleX: (c.scaleX ?? 1.0) * numFit,
          })
        );
      }
    }
    turnG.appendChild(g);
  }
  svg.appendChild(turnG);

  svg.appendChild(triG);
  svg.appendChild(timesG);
  svg.appendChild(tripLabelsG);

  // =========================================================================
  // 7. EXTRA LABELS & BACK-SIDE ARROW (裏面へ ➡)
  // =========================================================================
  const labelsG = el('g', { id: 'layer-labels' });
  for (const lb of page.labels || []) {
    if (lb.vertical) {
      labelsG.appendChild(
        verticalText({
          text: lb.text,
          x: lb.x,
          yStart: lb.y,
          step: lb.step ?? 34,
          size: lb.size ?? 30,
          weight: lb.weight ?? 700,
          color: lb.color ?? '#111417',
          scaleX: lb.scaleX ?? 1,
        })
      );
    } else {
      labelsG.appendChild(
        scaledText({
          text: lb.text,
          x: lb.x,
          y: lb.y,
          size: lb.size ?? 30,
          weight: lb.weight ?? 700,
          color: lb.color ?? '#111417',
          scaleX: lb.scaleX ?? 1,
          anchor: lb.anchor ?? 'middle',
          letterSpacing: lb.letterSpacing ?? 0,
        })
      );
    }
  }

  if (page.backArrow && page.backArrow.enabled) {
    const ax = page.backArrow.x ?? 1376;
    const ay = page.backArrow.y ?? 486;
    const text = page.backArrow.text || '裏面へ';
    const baG = el(
      'g',
      forExport ? {} : { 'data-drag-kind': 'back-arrow', 'data-drag-id': 'backArrow', class: 'drag-axis' }
    );
    baG.appendChild(
      verticalText({ text, x: ax, yStart: ay, step: 34, size: 30, weight: 700, color: '#111417' })
    );
    const arrowY = ay + text.length * 34 - 8;
    baG.appendChild(
      el('polygon', {
        points: `${ax - 14},${arrowY - 5} ${ax + 2},${arrowY - 5} ${ax + 2},${arrowY - 11} ${ax + 15},${arrowY} ${ax + 2},${arrowY + 11} ${ax + 2},${arrowY + 5} ${ax - 14},${arrowY + 5}`,
        fill: '#111417',
      })
    );
    labelsG.appendChild(baG);
  }
  svg.appendChild(labelsG);

  // =========================================================================
  // 8. STRUCTURAL FRAME & DIVIDERS
  // =========================================================================
  const frameG = el('g', { id: 'layer-frame', 'pointer-events': 'none' });
  frameG.appendChild(
    el('rect', { x: fx, y: fy, width: fw, height: fh, fill: 'none', stroke: '#111417', 'stroke-width': 4.6 })
  );
  frameG.appendChild(
    el('line', { x1: fx, y1: hdrY1, x2: fx + fw, y2: hdrY1, stroke: '#111417', 'stroke-width': 2.4 })
  );
  frameG.appendChild(
    el('line', { x1: fx, y1: hdrY2, x2: fx + fw, y2: hdrY2, stroke: '#111417', 'stroke-width': 2.4 })
  );
  frameG.appendChild(
    el('line', { x1: leftDivX, y1: hdrY2, x2: leftDivX, y2: fy + fh, stroke: '#111417', 'stroke-width': 4.6 })
  );
  svg.appendChild(frameG);

  // =========================================================================
  // 9. HANDWRITING LAYER
  // =========================================================================
  if (showHandwriting && page.handwriting && page.handwriting.length > 0) {
    const hwG = el('g', { id: 'layer-handwriting', opacity: 0.9, 'pointer-events': 'none' });
    for (const item of page.handwriting) {
      if (item.kind === 'circled') {
        const g = el('g', { transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})` });
        g.appendChild(
          el('ellipse', {
            cx: 0,
            cy: 0,
            rx: item.rx ?? 17,
            ry: item.ry ?? 19,
            fill: 'none',
            stroke: item.color,
            'stroke-width': item.strokeWidth ?? 3.4,
            'stroke-linecap': 'round',
          })
        );
        g.appendChild(
          scaledText({ text: item.text, x: 0, y: item.dy ?? 10, size: item.size ?? 28, weight: 600, color: item.color, font: 'handwriting' })
        );
        hwG.appendChild(g);
      } else if (item.kind === 'boxed') {
        const g = el('g', { transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})` });
        const w = item.w ?? 32;
        const h = item.h ?? 30;
        g.appendChild(
          el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 4, fill: 'none', stroke: item.color, 'stroke-width': 2.8 })
        );
        g.appendChild(
          scaledText({ text: item.text, x: 0, y: item.dy ?? 9, size: item.size ?? 23, weight: 600, color: item.color, font: 'handwriting' })
        );
        hwG.appendChild(g);
      } else {
        const g = el('g', { transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})` });
        g.appendChild(
          scaledText({
            text: item.text,
            x: 0,
            y: 0,
            size: item.size ?? 28,
            weight: 600,
            color: item.color,
            scaleX: item.scaleX ?? 0.95,
            font: 'handwriting',
            anchor: item.anchor ?? 'middle',
          })
        );
        hwG.appendChild(g);
      }
    }
    svg.appendChild(hwG);
  }

  if (handlesG) {
    svg.appendChild(handlesG);
  }

  if (showGrid && !forExport) {
    svg.appendChild(buildGridOverlay());
  }

  return svg;
}
