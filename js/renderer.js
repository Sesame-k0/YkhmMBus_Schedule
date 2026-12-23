/**
 * 横浜市営バス 行路表（港北営業所ベース）SVGレンダリングエンジン v2
 * - 複数面（pages[]）構造・構造化便（trips[]）対応
 * - ローカル MS PGothic 優先 / 非搭載時は BIZ UDPGothic へフォールバック
 * - 座標系: viewBox="0 0 1480 1050" (ISO A6横 148.0mm × 105.0mm, 10 units = 1mm)
 */
import { getDiagramFontFamily } from './fontDetect.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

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

function drawDoubleSegment(seg, color, lineWidth = 4.5, gap = 10.2) {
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
        stroke: color,
        'stroke-width': lineWidth,
        'stroke-linecap': 'butt',
      })
    );
  }
  return g;
}

function drawTriangle(tri, scaledText) {
  const { dir = 'up', x, y, w = 42, h = 44, text = '2', stroke = '#d2322d', fill = '#ffffff' } = tri;
  const g = el('g');
  const hw = w / 2;
  const hh = h / 2;
  let points;
  let textY;
  if (dir === 'up') {
    points = `${x},${y - hh} ${x + hw},${y + hh} ${x - hw},${y + hh}`;
    textY = y + hh - 7;
  } else {
    points = `${x - hw},${y - hh} ${x + hw},${y - hh} ${x},${y + hh}`;
    textY = y - hh + 24;
  }

  g.appendChild(
    el('polygon', {
      points,
      fill,
      'fill-opacity': 0.92,
      stroke,
      'stroke-width': 2.2,
      'stroke-linejoin': 'miter',
    })
  );
  if (text) {
    g.appendChild(
      scaledText({
        text: String(text),
        x,
        y: textY,
        size: 24,
        weight: 400,
        color: stroke,
        scaleX: 0.9,
      })
    );
  }
  return g;
}

function buildGridOverlay() {
  const g = el('g', { id: 'grid-overlay', opacity: 0.45 });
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

/**
 * 構造化された便(trip)から描画セグメント配列を計算
 */
export function computeTripSegments(trip, stationMap) {
  const fromSt = stationMap.get(trip.fromStationId);
  const toSt = stationMap.get(trip.toStationId);
  const yFrom = trip.yStart ?? (fromSt ? fromSt.y : 656);
  const yTo = trip.yEnd ?? (toSt ? toSt.y : 930);
  const xStart = Number(trip.xStart ?? 450);
  const xEnd = Number(trip.xEnd ?? 470);

  // V字折返し（例: 38系統 荒立廻り）
  if (trip.vTurn && trip.vTurn.enabled) {
    const viaSt = stationMap.get(trip.vTurn.viaStationId);
    const yMid = trip.vTurn.yMid ?? (viaSt ? viaSt.y : Math.min(yFrom, yTo) - 160);
    const xMid = trip.vTurn.xMid ?? (xStart + xEnd) / 2;
    return [
      { x1: xStart, y1: yFrom, x2: xMid, y2: yMid },
      { x1: xMid, y1: yMid, x2: xEnd, y2: yTo },
    ];
  }

  // N字 / 逆N字迂回（例: 84系統 新子安駅迂回）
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

  // 通常直線または回送点線
  const pad = trip.kind === 'dotted' ? (yTo > yFrom ? 2 : -2) : 0;
  return [{ x1: xStart, y1: yFrom + pad, x2: xEnd, y2: yTo - pad }];
}

/**
 * セグメント群から、指定Y座標における主軸Xを補間取得
 */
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
  // 複数セグメント（N字など）の場合は最長スパン（メイン区間）を優先してY範囲内にヒットするものを探す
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
 * 行路表ドキュメントの指定ページを SVG へレンダリング
 */
export function renderScheduleSVG(doc, pageIndex = 0, options = {}) {
  const {
    showHandwriting = true,
    showEstimated = true,
    showGrid = false,
    hasMsPGothic = true,
    selectedTripId = null,
    forExport = false,
  } = options;

  const diagramFont = getDiagramFontFamily(hasMsPGothic);
  const { scaledText, verticalText } = createTextFactory(diagramFont);
  // BIZ UDPGothic fallback has wider half-width numerals than MS PGothic; apply slight horizontal fit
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

  // Route number + stepped 系統
  headerG.appendChild(
    scaledText({
      text: String(meta.routeNumber ?? ''),
      x: 207,
      y: 146,
      size: 82,
      weight: 400,
      color: '#111417',
      scaleX: 1.04,
      letterSpacing: 3,
      strokeWidth: 0.5,
    })
  );
  headerG.appendChild(
    scaledText({ text: '系', x: 284, y: 124, size: 24, weight: 400, color: '#111417' })
  );
  headerG.appendChild(
    scaledText({ text: '統', x: 308, y: 147, size: 24, weight: 400, color: '#111417' })
  );

  // Run number badge
  headerG.appendChild(
    el('rect', { x: 445, y: 55, width: 228, height: 76, fill: '#2b2f34' })
  );
  headerG.appendChild(
    scaledText({
      text: String(meta.runNumber ?? ''),
      x: 562,
      y: 121,
      size: 78,
      weight: 400,
      color: '#ffffff',
      scaleX: 1.05,
      letterSpacing: 3,
    })
  );

  // Day type badge
  const dayColors = { '休': '#df2026', '平': '#383d44', '土': '#1d5ec4' };
  const dayBg = dayColors[meta.dayType] || '#383d44';
  headerG.appendChild(
    el('rect', { x: 774, y: 32, width: 101, height: 75, fill: dayBg })
  );
  headerG.appendChild(
    scaledText({
      text: String(meta.dayType ?? '平'),
      x: 824.5,
      y: 95,
      size: 76,
      weight: 400,
      color: '#ffffff',
      scaleX: 1.0,
    })
  );

  // Total distance
  if (meta.totalDistance !== undefined && meta.totalDistance !== null && String(meta.totalDistance) !== '') {
    headerG.appendChild(
      scaledText({
        text: '総距離',
        x: 768,
        y: 142,
        size: 25,
        weight: 400,
        color: '#111417',
        scaleX: 0.96,
        anchor: 'start',
      })
    );
    headerG.appendChild(
      scaledText({
        text: String(meta.totalDistance),
        x: 886,
        y: 142,
        size: 27,
        weight: 400,
        color: '#111417',
        scaleX: 1.0,
        anchor: 'end',
      })
    );
  }

  // Management code
  if (meta.code) {
    headerG.appendChild(
      scaledText({
        text: String(meta.code),
        x: 1044,
        y: 86,
        size: 49,
        weight: 700,
        color: '#111417',
        scaleX: 0.86 * numFit,
        letterSpacing: 0,
        strokeWidth: 0.5,
      })
    );
  }

  // Work minutes
  if (meta.workMinutes !== undefined && meta.workMinutes !== null && String(meta.workMinutes) !== '') {
    headerG.appendChild(
      scaledText({
        text: '労働時間',
        x: 936,
        y: 142,
        size: 25,
        weight: 400,
        color: '#111417',
        scaleX: 1.0,
        anchor: 'start',
      })
    );
    headerG.appendChild(
      scaledText({
        text: String(meta.workMinutes),
        x: 1114,
        y: 142,
        size: 27,
        weight: 400,
        color: '#111417',
        scaleX: 1.0,
        anchor: 'end',
      })
    );
  }

  // Right-side duty times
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
      scaledText({
        text: row.label,
        x: 1152,
        y: row.y,
        size: 23,
        weight: 400,
        color: '#111417',
        scaleX: 0.94,
        anchor: 'start',
      })
    );
    let valStr = row.value ?? '';
    let valColor = '#111417';
    if (isEst) {
      if (showEstimated && valStr !== '') {
        valColor = '#556070';
      } else {
        valStr = '';
      }
    }
    if (valStr !== '') {
      headerG.appendChild(
        scaledText({
          text: String(valStr),
          x: 1344,
          y: row.y,
          size: 26,
          weight: 400,
          color: valColor,
          scaleX: 0.96,
          anchor: 'end',
        })
      );
    }
  }

  // Page box (auto multi-page with optional override)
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

  // =========================================================================
  // 2. STATION HORIZONTAL LINES & LEFT LABELS
  // =========================================================================
  const stationMap = new Map();
  const stationG = el('g', { id: 'layer-stations' });

  for (const st of page.stations || []) {
    stationMap.set(st.id, st);

    if (st.label) {
      stationG.appendChild(
        scaledText({
          text: st.label,
          x: st.labelX ?? 133,
          y: st.y + (st.labelDy ?? 10),
          size: st.labelSize ?? (st.label.length >= 6 ? 26 : 29),
          weight: st.labelWeight ?? 700,
          color: st.labelColor ?? '#111417',
          scaleX: st.labelScaleX ?? (st.label.length >= 6 ? 0.96 : 1.0),
          anchor: 'middle',
        })
      );
    }

    const segs = st.segments || [
      { x1: st.lineStartX ?? leftDivX + 4.5, x2: st.lineEndX ?? fx + fw - 5 },
    ];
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
          cx: st.endDot.x ?? st.lineEndX ?? 594,
          cy: st.y,
          r: st.endDot.r ?? 8.0,
          fill: '#16181a',
        })
      );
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
  // 4. STRUCTURED TRIPS (Lines, Badges, Times, Triangles, Labels)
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
    const upward = yFrom > yTo;
    const isSelected = !forExport && selectedTripId && trip.id === selectedTripId;

    // Subtle selection highlight line behind trip (editor only)
    if (isSelected) {
      for (const s of segs) {
        linesG.appendChild(
          el('line', {
            x1: s.x1,
            y1: s.y1,
            x2: s.x2,
            y2: s.y2,
            stroke: '#111111',
            'stroke-opacity': 0.14,
            'stroke-width': 28,
            'stroke-linecap': 'round',
          })
        );
      }
    }

    // Draw line segments
    for (const seg of segs) {
      if (trip.kind === 'double') {
        linesG.appendChild(
          drawDoubleSegment(
            seg,
            trip.color || '#2e9e26',
            trip.lineWidth ?? 4.5,
            trip.gap ?? 10.4
          )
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
    }

    // Route badge on line
    if (trip.badge && trip.badge.enabled !== false && trip.badge.text) {
      const b = trip.badge;
      const by = b.y ?? (trip.vTurn?.enabled ? (stationMap.get(trip.vTurn.viaStationId)?.y ?? 780) - 12 : (yFrom + yTo) / 2);
      const bx = b.x ?? interpolateXAtY(segs, by);
      const bw = b.w ?? 48;
      const bh = b.h ?? 50;
      badgesG.appendChild(
        el('rect', {
          x: bx - bw / 2,
          y: by - bh / 2,
          width: bw,
          height: bh,
          fill: b.bg || '#2b2f34',
        })
      );
      badgesG.appendChild(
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
    }

    // Departure time + highlight box + triangle + label
    if (trip.departure && trip.departure.text) {
      const dep = trip.departure;
      const isDeadhead = trip.kind === 'dotted';
      const isHighlight = dep.highlight !== undefined ? dep.highlight : !isDeadhead;
      const textLen = String(dep.text).length;
      const defaultW = textLen >= 4 ? 112 : 92;
      const defaultH = 66;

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
        by = upward ? yFrom - 2 : yFrom - bh - 1;
      }

      if (isHighlight) {
        const borderColor = dep.redBorder ? '#cf302a' : dep.border || 'none';
        timesG.appendChild(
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
        ty = dep.y ?? by + bh - 11;
      } else {
        tx = dep.x ?? trip.xStart;
        ty = dep.y ?? (upward ? yFrom + 42 : yFrom - 4);
      }

      const dWeight = dep.weight ?? (isDeadhead ? 400 : 700);
      timesG.appendChild(
        scaledText({
          text: String(dep.text),
          x: tx,
          y: ty,
          size: dep.size ?? (isDeadhead ? 50 : 58),
          weight: dWeight,
          color: dep.color ?? '#111417',
          scaleX: (dep.scaleX ?? (isDeadhead ? 0.94 : 0.91)) * numFit,
          strokeWidth: dep.strokeWidth ?? (dWeight >= 700 ? 0.55 : 0),
        })
      );

      // Triangle (△2 / ▽2)
      if (dep.triangle && dep.triangle.dir && dep.triangle.dir !== 'none') {
        const tr = dep.triangle;
        const triX = tr.x ?? (isHighlight ? bx + 26 : trip.xStart - 28);
        const triY = tr.y ?? (tr.dir === 'up' ? yFrom - 24 : yFrom + 24);
        triG.appendChild(
          drawTriangle(
            {
              dir: tr.dir,
              x: triX,
              y: triY,
              w: tr.w ?? 42,
              h: tr.h ?? 44,
              text: tr.text ?? '2',
            },
            scaledText
          )
        );
      }

      // Optional departure auxiliary red label (e.g. 終発)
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

    // Arrival time
    if (trip.arrival && trip.arrival.text) {
      const arr = trip.arrival;
      const isDeadhead = trip.kind === 'dotted';
      const ax = arr.x ?? trip.xEnd;
      const ay = arr.y ?? (upward ? yTo - 13 : yTo + 42);
      const aWeight = arr.weight ?? (isDeadhead ? 400 : 700);
      timesG.appendChild(
        scaledText({
          text: String(arr.text),
          x: ax,
          y: ay,
          size: arr.size ?? (isDeadhead ? 31 : 43),
          weight: aWeight,
          color: arr.color ?? '#111417',
          scaleX: (arr.scaleX ?? (isDeadhead ? 0.96 : 0.92)) * numFit,
          strokeWidth: arr.strokeWidth ?? (aWeight >= 700 ? 0.55 : 0),
        })
      );
    }

    // Passing minutes at intermediate stations
    for (const p of trip.passing || []) {
      if (!p.text) continue;
      const st = stationMap.get(p.stationId);
      const pyBase = st ? st.y : 760;
      const lineX = interpolateXAtY(segs, pyBase, p.segIndex ?? null);
      const sideSign = p.side === 'left' ? -1 : 1;
      const px = p.x ?? lineX + sideSign * 38 + (p.dx ?? 0);
      const py = p.y ?? pyBase - 9 + (p.dy ?? 0);
      const pWeight = p.weight ?? 700;

      timesG.appendChild(
        scaledText({
          text: String(p.text),
          x: px,
          y: py,
          size: p.size ?? 46,
          weight: pWeight,
          color: p.color ?? '#111417',
          scaleX: (p.scaleX ?? 0.9) * numFit,
          strokeWidth: p.strokeWidth ?? (pWeight >= 700 ? 0.55 : 0),
        })
      );
    }
  }

  svg.appendChild(linesG);
  svg.appendChild(badgesG);

  // =========================================================================
  // 5. BOXES (Preset annotation boxes, yellow labels, vertical bands)
  // =========================================================================
  const boxesG = el('g', { id: 'layer-boxes' });
  for (const box of page.boxes || []) {
    boxesG.appendChild(
      el('rect', {
        x: box.x,
        y: box.y,
        width: box.w,
        height: box.h,
        fill: box.bg ?? '#ffffff',
        stroke: box.border ?? 'none',
        'stroke-width': box.border ? (box.borderWidth ?? 1.8) : undefined,
      })
    );

    if (box.innerRect) {
      boxesG.appendChild(
        el('rect', {
          x: box.innerRect.x,
          y: box.innerRect.y,
          width: box.innerRect.w,
          height: box.innerRect.h,
          fill: 'none',
          stroke: box.innerRect.border ?? '#22262a',
          'stroke-width': box.innerRect.borderWidth ?? 1.8,
        })
      );
    }

    if (box.vertical) {
      boxesG.appendChild(
        verticalText({
          text: box.text,
          x: box.x + box.w / 2,
          yStart: box.yStart ?? box.y + 30,
          step: box.step ?? 29,
          size: box.size ?? 26,
          weight: box.weight ?? 700,
          color: box.color ?? '#111417',
          scaleX: box.scaleX ?? 1.0,
        })
      );
    } else if (box.lines) {
      box.lines.forEach((ln) => {
        boxesG.appendChild(
          scaledText({
            text: ln.text,
            x: ln.x ?? box.x + box.w / 2,
            y: ln.y,
            size: ln.size ?? 22,
            weight: ln.weight ?? 700,
            color: ln.color ?? '#111417',
            scaleX: ln.scaleX ?? 0.94,
            anchor: ln.anchor ?? 'middle',
            letterSpacing: ln.letterSpacing ?? 0,
          })
        );
      });
    } else if (box.text) {
      boxesG.appendChild(
        scaledText({
          text: box.text,
          x: box.x + box.w / 2,
          y: box.y + box.h / 2 + (box.dy ?? 10),
          size: box.size ?? 27,
          weight: box.weight ?? 400,
          color: box.color ?? '#111417',
          scaleX: box.scaleX ?? 1.0,
          letterSpacing: box.letterSpacing ?? 0,
        })
      );
    }
  }
  svg.appendChild(boxesG);

  // =========================================================================
  // 6. TURNAROUND CIRCLES
  // =========================================================================
  const turnG = el('g', { id: 'layer-turnarounds' });
  for (const c of page.turnarounds || []) {
    const isYellow = c.style === 'yellow';
    const fill = c.fill ?? (isYellow ? '#f7ea18' : '#ffffff');
    const stroke = c.stroke ?? (isYellow ? '#2d58a8' : '#16181a');
    const textColor = c.textColor ?? (isYellow ? '#c93830' : '#111417');
    const r = c.r ?? (isYellow ? 36 : 25);
    const size = c.size ?? (r >= 34 ? 46 : 33);
    const dy = c.dy ?? Math.round(size * 0.35);

    turnG.appendChild(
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
      turnG.appendChild(
        scaledText({
          text: String(c.text),
          x: c.x,
          y: c.y + dy,
          size,
          weight: c.weight ?? 400,
          color: textColor,
          scaleX: c.scaleX ?? 1.0,
        })
      );
    }
  }
  svg.appendChild(turnG);

  // Triangles, times & trip labels on top of boxes/turnarounds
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
    labelsG.appendChild(
      verticalText({ text, x: ax, yStart: ay, step: 34, size: 30, weight: 700, color: '#111417' })
    );
    const arrowY = ay + text.length * 34 - 8;
    labelsG.appendChild(
      el('polygon', {
        points: `${ax - 14},${arrowY - 5} ${ax + 2},${arrowY - 5} ${ax + 2},${arrowY - 11} ${ax + 15},${arrowY} ${ax + 2},${arrowY + 11} ${ax + 2},${arrowY + 5} ${ax - 14},${arrowY + 5}`,
        fill: '#111417',
      })
    );
  }
  svg.appendChild(labelsG);

  // =========================================================================
  // 8. STRUCTURAL FRAME & DIVIDERS
  // =========================================================================
  const frameG = el('g', { id: 'layer-frame' });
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
    const hwG = el('g', { id: 'layer-handwriting', opacity: 0.9 });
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
          scaledText({
            text: item.text,
            x: 0,
            y: item.dy ?? 10,
            size: item.size ?? 28,
            weight: 600,
            color: item.color,
            font: 'handwriting',
          })
        );
        hwG.appendChild(g);
      } else if (item.kind === 'boxed') {
        const g = el('g', { transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})` });
        const w = item.w ?? 32;
        const h = item.h ?? 30;
        g.appendChild(
          el('rect', {
            x: -w / 2,
            y: -h / 2,
            width: w,
            height: h,
            rx: 4,
            fill: 'none',
            stroke: item.color,
            'stroke-width': 2.8,
          })
        );
        g.appendChild(
          scaledText({
            text: item.text,
            x: 0,
            y: item.dy ?? 9,
            size: item.size ?? 23,
            weight: 600,
            color: item.color,
            font: 'handwriting',
          })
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

  // =========================================================================
  // 10. OPTIONAL 10mm GRID GUIDE
  // =========================================================================
  if (showGrid && !forExport) {
    svg.appendChild(buildGridOverlay());
  }

  return svg;
}
