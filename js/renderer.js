/**
 * 横浜市営バス 行路表（港北営業所ベース）SVGレンダリングエンジン
 * 座標系: viewBox="0 0 1480 1050" (ISO A6横 148.0mm × 105.0mm, 10 units = 1mm)
 */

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

/**
 * 長体（水平スケール）対応のSVGテキスト生成
 */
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
      : font === 'num'
        ? "'Noto Sans JP', 'BIZ UDPGothic', 'MS PGothic', sans-serif"
        : "'BIZ UDPGothic', 'MS PGothic', 'Noto Sans JP', sans-serif";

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

/**
 * 縦書きテキスト（1文字ずつ配置してクロスブラウザでズレゼロにする）
 */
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
  const chars = [...text];
  chars.forEach((ch, idx) => {
    const cy = yStart + idx * step;
    g.appendChild(
      scaledText({
        text: ch,
        x,
        y: cy,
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

/**
 * 二重平行線（Excel複合線風：各線分を法線方向に±gap/2オフセットして2本描画）
 */
function drawDoubleSegment(seg, color, lineWidth = 4.5, gap = 10.2) {
  const g = el('g');
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy) || 1;
  // Unit normal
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

/**
 * 赤枠三角マーク（△ / ▽ + 中央の数字）
 */
function drawTriangle(tri) {
  const { dir = 'up', x, y, w = 44, h = 44, text = '2', stroke = '#d2322d', fill = '#ffffff' } = tri;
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

  g.appendChild(
    scaledText({
      text,
      x,
      y: textY,
      size: 24,
      weight: 500,
      color: stroke,
      scaleX: 0.82,
    })
  );
  return g;
}

/**
 * 10mm方眼オーバーレイ（任意ON）
 */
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
        stroke: major ? '#ef4444' : '#fca5a5',
        'stroke-width': major ? 1.2 : 0.7,
      })
    );
    if (major && x > 0 && x < 1480) {
      g.appendChild(
        el(
          'text',
          {
            x: x + 3,
            y: 16,
            'font-size': 13,
            fill: '#dc2626',
            'font-family': 'monospace',
          },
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
        stroke: major ? '#3b82f6' : '#93c5fd',
        'stroke-width': major ? 1.2 : 0.7,
      })
    );
    if (major && y > 0 && y < 1050) {
      g.appendChild(
        el(
          'text',
          {
            x: 4,
            y: y + 14,
            'font-size': 13,
            fill: '#2563eb',
            'font-family': 'monospace',
          },
          `${y / 10}`
        )
      );
    }
  }
  return g;
}

/**
 * 港北ベースA6行路表 SVG レンダラー本体
 */
export function renderScheduleSVG(schedule, options = {}) {
  const {
    showHandwriting = true,
    showEstimated = true,
    showGrid = false,
  } = options;

  const { frame, meta } = schedule;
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
    'aria-label': schedule.title,
  });

  // White paper background
  svg.appendChild(el('rect', { x: 0, y: 0, width: 1480, height: 1050, fill: '#ffffff' }));

  // =========================================================================
  // 1. HEADER AREA
  // =========================================================================
  const headerG = el('g', { id: 'layer-header' });

  // Slogan (top-left red)
  if (meta.slogan) {
    headerG.appendChild(
      scaledText({
        text: meta.slogan,
        x: 210,
        y: 72,
        size: 38,
        weight: 700,
        color: '#cb3830',
        scaleX: 0.98,
        letterSpacing: 2.2,
      })
    );
  }

  // Route number + stepped 系統
  headerG.appendChild(
    scaledText({
      text: meta.routeNumber,
      x: 205,
      y: 145,
      size: 77,
      weight: 700,
      color: '#111417',
      scaleX: 0.88,
      font: 'num',
      letterSpacing: 3,
    })
  );
  headerG.appendChild(
    scaledText({
      text: '系',
      x: 282,
      y: 124,
      size: 24,
      weight: 700,
      color: '#111417',
    })
  );
  headerG.appendChild(
    scaledText({
      text: '統',
      x: 306,
      y: 147,
      size: 24,
      weight: 700,
      color: '#111417',
    })
  );

  // Run number badge (e.g. P11, A6)
  headerG.appendChild(
    el('rect', {
      x: 445,
      y: 55,
      width: 228,
      height: 76,
      fill: '#2b2f34',
    })
  );
  headerG.appendChild(
    scaledText({
      text: meta.runNumber,
      x: 560,
      y: 117,
      size: 68,
      weight: 500,
      color: '#ffffff',
      scaleX: 1.06,
      font: 'num',
      letterSpacing: 7,
    })
  );

  // Day type badge (休=red, 平=dark charcoal, 土=blue)
  const dayColors = {
    '休': '#df2026',
    '平': '#383d44',
    '土': '#1d5ec4',
  };
  const dayBg = dayColors[meta.dayType] || '#383d44';
  headerG.appendChild(
    el('rect', {
      x: 774,
      y: 32,
      width: 101,
      height: 75,
      fill: dayBg,
    })
  );
  headerG.appendChild(
    scaledText({
      text: meta.dayType,
      x: 824.5,
      y: 93,
      size: 64,
      weight: 700,
      color: '#ffffff',
      scaleX: 0.96,
    })
  );

  // Total distance under day badge
  if (meta.totalDistance !== undefined && meta.totalDistance !== null) {
    headerG.appendChild(
      scaledText({
        text: '総距離',
        x: 770,
        y: 142,
        size: 25,
        weight: 700,
        color: '#111417',
        scaleX: 0.92,
        anchor: 'start',
      })
    );
    headerG.appendChild(
      scaledText({
        text: String(meta.totalDistance),
        x: 882,
        y: 142,
        size: 26,
        weight: 500,
        color: '#111417',
        scaleX: 0.84,
        font: 'num',
        anchor: 'end',
      })
    );
  }

  // 8-digit management code
  headerG.appendChild(
    scaledText({
      text: meta.code,
      x: 1036,
      y: 84,
      size: 46,
      weight: 700,
      color: '#111417',
      scaleX: 0.81,
      font: 'num',
      letterSpacing: 0.5,
      strokeWidth: 0.4,
    })
  );

  // Work minutes under code
  if (meta.workMinutes !== undefined && meta.workMinutes !== null) {
    headerG.appendChild(
      scaledText({
        text: '労働時間',
        x: 936,
        y: 142,
        size: 25,
        weight: 700,
        color: '#111417',
        scaleX: 0.96,
        anchor: 'start',
      })
    );
    headerG.appendChild(
      scaledText({
        text: String(meta.workMinutes),
        x: 1114,
        y: 142,
        size: 26,
        weight: 500,
        color: '#111417',
        scaleX: 0.84,
        font: 'num',
        anchor: 'end',
      })
    );
  }

  // Right-side duty times (4 rows)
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
        size: 22,
        weight: 500,
        color: '#111417',
        scaleX: 0.88,
        anchor: 'start',
      })
    );
    let valStr = row.value ?? '';
    let valColor = '#111417';
    if (isEst) {
      if (showEstimated && row.value) {
        valStr = String(row.value);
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
          size: 24,
          weight: 500,
          color: valColor,
          scaleX: 0.78,
          anchor: 'end',
        })
      );
    }
  }

  // Page box (rightmost cell in header)
  const pageDivX = 1358;
  headerG.appendChild(
    el('line', {
      x1: pageDivX,
      y1: fy,
      x2: pageDivX,
      y2: hdrY1,
      stroke: '#111417',
      'stroke-width': 2.2,
    })
  );
  headerG.appendChild(
    scaledText({
      text: String(meta.page),
      x: 1394,
      y: 73,
      size: 36,
      weight: 500,
      color: '#111417',
      scaleX: 0.84,
    })
  );
  // Diagonal slash
  headerG.appendChild(
    el('line', {
      x1: 1366,
      y1: 103,
      x2: 1422,
      y2: 82,
      stroke: '#111417',
      'stroke-width': 2.0,
    })
  );
  const totalPagesEst = estSet.has('totalPages');
  if (!totalPagesEst || showEstimated) {
    headerG.appendChild(
      scaledText({
        text: String(meta.totalPages),
        x: 1394,
        y: 141,
        size: 36,
        weight: 500,
        color: totalPagesEst ? '#556070' : '#111417',
        scaleX: 0.84,
      })
    );
  }

  svg.appendChild(headerG);

  // =========================================================================
  // 2. STATION HORIZONTAL LINES & LEFT LABELS
  // =========================================================================
  const stationG = el('g', { id: 'layer-stations' });

  for (const st of schedule.stations) {
    // Left column label (if present)
    if (st.label) {
      stationG.appendChild(
        scaledText({
          text: st.label,
          x: st.labelX ?? 133,
          y: st.y + (st.labelDy ?? 10),
          size: st.labelSize ?? 28,
          weight: st.labelWeight ?? 700,
          color: st.labelColor ?? '#111417',
          scaleX: st.labelScaleX ?? 0.92,
          anchor: 'middle',
        })
      );
    }

    // Horizontal line(s)
    const segs = st.segments || [
      { x1: st.lineStartX ?? leftDivX + 3, x2: st.lineEndX ?? fx + fw - 4 },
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

    // Optional black end dot (e.g., 菊名小)
    if (st.endDot) {
      stationG.appendChild(
        el('circle', {
          cx: st.endDot.x,
          cy: st.y,
          r: st.endDot.r ?? 7.8,
          fill: '#16181a',
        })
      );
    }
  }
  svg.appendChild(stationG);

  // =========================================================================
  // 3. EFFECTIVE DATE BOX (R6.4.1 / R7.3.15)
  // =========================================================================
  if (meta.effectiveDate) {
    const ed = meta.effectiveDate;
    const edG = el('g', { id: 'layer-effective-date' });
    edG.appendChild(
      el('rect', {
        x: ed.x,
        y: ed.y,
        width: ed.w,
        height: ed.h,
        fill: '#ffffff',
        stroke: '#22262a',
        'stroke-width': ed.strokeWidth ?? 1.8,
      })
    );
    edG.appendChild(
      scaledText({
        text: ed.text,
        x: ed.x + ed.w / 2,
        y: ed.y + ed.h / 2 + (ed.dy ?? 9),
        size: ed.size ?? 25,
        weight: 500,
        color: '#111417',
        scaleX: ed.scaleX ?? 0.9,
      })
    );
    svg.appendChild(edG);
  }

  // =========================================================================
  // 4. TRIP LINES (Solid, Double, Dotted Deadhead)
  // =========================================================================
  const linesG = el('g', { id: 'layer-lines' });
  for (const trip of schedule.lines || []) {
    for (const seg of trip.segments) {
      if (trip.kind === 'double') {
        linesG.appendChild(
          drawDoubleSegment(
            seg,
            trip.color || '#2b9c24',
            trip.lineWidth ?? 4.6,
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
            'stroke-dasharray': trip.dasharray ?? '6 7',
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
  }
  svg.appendChild(linesG);

  // =========================================================================
  // 5. ROUTE BADGES ON LINES (41, 84, 38)
  // =========================================================================
  const badgesG = el('g', { id: 'layer-badges' });
  for (const b of schedule.badges || []) {
    const bw = b.w ?? 50;
    const bh = b.h ?? 50;
    badgesG.appendChild(
      el('rect', {
        x: b.x - bw / 2,
        y: b.y - bh / 2,
        width: bw,
        height: bh,
        fill: b.bg || '#2b2f34',
      })
    );
    badgesG.appendChild(
      scaledText({
        text: b.text,
        x: b.x,
        y: b.y + (b.dy ?? 12),
        size: b.size ?? 35,
        weight: 500,
        color: b.color || '#ffffff',
        scaleX: b.scaleX ?? 0.82,
      })
    );
  }
  svg.appendChild(badgesG);

  // =========================================================================
  // 6. BOXES (Station boxes, yellow labels, 2-part code boxes, vertical bands)
  // =========================================================================
  const boxesG = el('g', { id: 'layer-boxes' });
  for (const box of schedule.boxes || []) {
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

    // Optional inner sub-box (e.g., "213 | 00" where "213" has an inner frame)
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
          scaleX: box.scaleX ?? 0.96,
        })
      );
    } else if (box.lines) {
      // Multi-line box (e.g., 川向町 / □B2359▽)
      box.lines.forEach((ln) => {
        boxesG.appendChild(
          scaledText({
            text: ln.text,
            x: ln.x ?? box.x + box.w / 2,
            y: ln.y,
            size: ln.size ?? 22,
            weight: ln.weight ?? 700,
            color: ln.color ?? '#111417',
            scaleX: ln.scaleX ?? 0.9,
            anchor: ln.anchor ?? 'middle',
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
          weight: box.weight ?? 500,
          color: box.color ?? '#111417',
          scaleX: box.scaleX ?? 0.94,
          letterSpacing: box.letterSpacing ?? 0,
        })
      );
    }
  }
  svg.appendChild(boxesG);

  // =========================================================================
  // 7. TURNAROUND CIRCLES (17, 34, 18, 85, 78, 12, 7, 11)
  // =========================================================================
  const turnG = el('g', { id: 'layer-turnarounds' });
  for (const c of schedule.turnarounds || []) {
    turnG.appendChild(
      el('circle', {
        cx: c.x,
        cy: c.y,
        r: c.r ?? 25,
        fill: c.fill ?? '#ffffff',
        stroke: c.stroke ?? '#16181a',
        'stroke-width': c.strokeWidth ?? 2.4,
      })
    );
    turnG.appendChild(
      scaledText({
        text: c.text,
        x: c.x,
        y: c.y + (c.dy ?? 11),
        size: c.size ?? 32,
        weight: c.weight ?? 500,
        color: c.textColor ?? '#111417',
        scaleX: c.scaleX ?? 0.82,
        font: 'num',
      })
    );
  }
  svg.appendChild(turnG);

  // =========================================================================
  // 8. TRIANGLES (△2, ▽2)
  // =========================================================================
  const triG = el('g', { id: 'layer-triangles' });
  for (const tri of schedule.triangles || []) {
    triG.appendChild(drawTriangle(tri));
  }
  svg.appendChild(triG);

  // =========================================================================
  // 9. TIMES (Highlighted 4-digit departures & 2-digit passing minutes)
  // =========================================================================
  const timesG = el('g', { id: 'layer-times' });
  for (const tm of schedule.times || []) {
    if (tm.box) {
      timesG.appendChild(
        el('rect', {
          x: tm.box.x,
          y: tm.box.y,
          width: tm.box.w,
          height: tm.box.h,
          fill: tm.box.bg ?? '#f7ea18',
          stroke: tm.box.border ?? 'none',
          'stroke-width': tm.box.border ? (tm.box.borderWidth ?? 2.5) : undefined,
        })
      );
    }
    timesG.appendChild(
      scaledText({
        text: tm.text,
        x: tm.x,
        y: tm.y,
        size: tm.size ?? 44,
        weight: tm.weight ?? 700,
        color: tm.color ?? '#111417',
        scaleX: tm.scaleX ?? 0.72,
        anchor: tm.anchor ?? 'middle',
        font: 'num',
        letterSpacing: tm.letterSpacing ?? 0,
        strokeWidth: tm.strokeWidth ?? (tm.weight >= 700 ? 0.65 : 0),
      })
    );
  }
  svg.appendChild(timesG);

  // =========================================================================
  // 10. EXTRA LABELS & ARROWS (終発, 新羽駅前 一時停止, 裏面へ➡, etc.)
  // =========================================================================
  const labelsG = el('g', { id: 'layer-labels' });
  for (const lb of schedule.labels || []) {
    if (lb.kind === 'arrow-right') {
      // Solid bold right arrow (裏面へ ➡)
      const cx = lb.x;
      const cy = lb.y;
      labelsG.appendChild(
        el('polygon', {
          points: `${cx - 14},${cy - 5} ${cx + 2},${cy - 5} ${cx + 2},${cy - 11} ${cx + 15},${cy} ${cx + 2},${cy + 11} ${cx + 2},${cy + 5} ${cx - 14},${cy + 5}`,
          fill: lb.color || '#111417',
        })
      );
    } else if (lb.vertical) {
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
  svg.appendChild(labelsG);

  // =========================================================================
  // 11. STRUCTURAL FRAME & DIVIDERS (drawn crisp on top of horizontal dots)
  // =========================================================================
  const frameG = el('g', { id: 'layer-frame' });

  // Outer frame
  frameG.appendChild(
    el('rect', {
      x: fx,
      y: fy,
      width: fw,
      height: fh,
      fill: 'none',
      stroke: '#111417',
      'stroke-width': 4.6,
    })
  );

  // Header double line
  frameG.appendChild(
    el('line', {
      x1: fx,
      y1: hdrY1,
      x2: fx + fw,
      y2: hdrY1,
      stroke: '#111417',
      'stroke-width': 2.4,
    })
  );
  frameG.appendChild(
    el('line', {
      x1: fx,
      y1: hdrY2,
      x2: fx + fw,
      y2: hdrY2,
      stroke: '#111417',
      'stroke-width': 2.4,
    })
  );

  // Station column vertical divider
  frameG.appendChild(
    el('line', {
      x1: leftDivX,
      y1: hdrY2,
      x2: leftDivX,
      y2: fy + fh,
      stroke: '#111417',
      'stroke-width': 4.6,
    })
  );

  svg.appendChild(frameG);

  // =========================================================================
  // 12. HANDWRITING LAYER (Optional real-world crew notes)
  // =========================================================================
  if (showHandwriting && schedule.handwriting && schedule.handwriting.length > 0) {
    const hwG = el('g', { id: 'layer-handwriting', opacity: 0.9 });
    for (const item of schedule.handwriting) {
      if (item.kind === 'circled') {
        const g = el('g', {
          transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})`,
        });
        g.appendChild(
          el('ellipse', {
            cx: 0,
            cy: 0,
            rx: item.rx ?? 17,
            ry: item.ry ?? 19,
            fill: 'none',
            stroke: item.color,
            'stroke-width': item.strokeWidth ?? 3.2,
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
        const g = el('g', {
          transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})`,
        });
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
        const g = el('g', {
          transform: `translate(${item.x}, ${item.y}) rotate(${item.rotate ?? 0})`,
        });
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
  // 13. OPTIONAL 10mm GRID GUIDE
  // =========================================================================
  if (showGrid) {
    svg.appendChild(buildGridOverlay());
  }

  return svg;
}
