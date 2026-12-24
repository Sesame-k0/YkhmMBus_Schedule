/**
 * ビューワ上の軸固定ドラッグ＆クリック選択インタラクション
 * - すべてのドラッグ操作は X軸または Y軸のいずれか1軸のみに平行移動（斜め移動なし）
 * - 通常 0.5mm (5 units) スナップ / Altキー押下で 0.1mm (1 unit) 精密移動
 * - 1回のドラッグにつき Undo 履歴を1回だけ記録
 */
import { computeTripSegments } from './renderer.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function snap(val, step) {
  return Math.round(val / step) * step;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function shiftTripX(trip, dxStart, dxEnd) {
  if (dxStart !== 0) {
    if (trip.departure) {
      if (trip.departure.x !== undefined) trip.departure.x += dxStart;
      if (trip.departure.box) trip.departure.box.x += dxStart;
      if (trip.departure.triangle && trip.departure.triangle.x !== undefined) trip.departure.triangle.x += dxStart;
      if (trip.departure.label && typeof trip.departure.label === 'object' && trip.departure.label.x !== undefined) {
        trip.departure.label.x += dxStart;
      }
    }
    if (trip.zigzag && trip.zigzag.enabled) {
      if (trip.zigzag.mid1X !== undefined) trip.zigzag.mid1X += dxStart;
      if (trip.zigzag.mid2X !== undefined) trip.zigzag.mid2X += dxStart;
    }
  }
  if (dxEnd !== 0) {
    if (trip.arrival && trip.arrival.x !== undefined) trip.arrival.x += dxEnd;
  }
  const dxMid = (dxStart + dxEnd) / 2;
  if (dxMid !== 0) {
    if (trip.badge && trip.badge.x !== undefined) trip.badge.x += dxMid;
    if (trip.vTurn && trip.vTurn.enabled && trip.vTurn.xMid !== undefined) trip.vTurn.xMid += dxMid;
    for (const p of trip.passing || []) {
      if (p.x !== undefined) p.x += dxMid;
    }
  }
}

export function attachSvgInteraction(paperSheet, store, statusHintEl) {
  let drag = null;

  function clientToViewBox(e) {
    const svg = paperSheet.querySelector('svg');
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1480,
      y: ((e.clientY - rect.top) / rect.height) * 1050,
    };
  }

  function showDragGuide(axis, coordVal, labelText) {
    const svg = paperSheet.querySelector('svg');
    if (!svg) return;
    let g = svg.querySelector('#drag-guide-layer');
    if (g) g.remove();

    g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('id', 'drag-guide-layer');
    g.setAttribute('pointer-events', 'none');

    const line = document.createElementNS(SVG_NS, 'line');
    if (axis === 'x') {
      // Horizontal movement guide
      line.setAttribute('x1', '50');
      line.setAttribute('y1', String(coordVal));
      line.setAttribute('x2', '1430');
      line.setAttribute('y2', String(coordVal));
    } else {
      // Vertical movement guide
      line.setAttribute('x1', String(coordVal));
      line.setAttribute('y1', '160');
      line.setAttribute('x2', String(coordVal));
      line.setAttribute('y2', '1020');
    }
    line.setAttribute('stroke', '#111111');
    line.setAttribute('stroke-width', '1.4');
    line.setAttribute('stroke-dasharray', '6 4');
    line.setAttribute('opacity', '0.55');
    g.appendChild(line);
    svg.appendChild(g);

    if (statusHintEl) statusHintEl.textContent = labelText;
  }

  function clearDragGuide() {
    const svg = paperSheet.querySelector('svg');
    const g = svg?.querySelector('#drag-guide-layer');
    if (g) g.remove();
    if (statusHintEl) statusHintEl.textContent = '';
  }

  /**
   * ドラッグ開始時の初期位置スナップショットを取得
   */
  function captureOrigin(kind, id, passId) {
    const page = store.getPage();
    const stMap = new Map((page.stations || []).map((s) => [s.id, s]));

    if (kind === 'station-y' || kind === 'station-start-x' || kind === 'station-end-x') {
      const st = page.stations.find((s) => s.id === id);
      if (!st) return null;
      const passingYs = [];
      for (const tr of page.trips || []) {
        for (const ps of tr.passing || []) {
          if (ps.stationId === st.id && ps.y !== undefined) {
            passingYs.push({ tripId: tr.id, passId: ps.id, y: ps.y });
          }
        }
      }
      return {
        fixedAxis: kind === 'station-y' ? 'y' : 'x',
        y: st.y,
        lineStartX: st.lineStartX ?? 220,
        lineEndX: st.lineEndX ?? 1425,
        passingYs,
      };
    }

    if (kind === 'trip-x' || kind === 'trip-start-x' || kind === 'trip-end-x') {
      const tr = page.trips.find((t) => t.id === id);
      if (!tr) return null;
      return {
        fixedAxis: 'x',
        xStart: tr.xStart,
        xEnd: tr.xEnd,
        prevDxStart: 0,
        prevDxEnd: 0,
        guideY: stMap.get(tr.fromStationId)?.y ?? 656,
      };
    }

    if (kind === 'badge-y') {
      const tr = page.trips.find((t) => t.id === id);
      if (!tr || !tr.badge) return null;
      const yFrom = tr.yStart ?? (stMap.get(tr.fromStationId)?.y ?? 656);
      const yTo = tr.yEnd ?? (stMap.get(tr.toStationId)?.y ?? 930);
      return {
        fixedAxis: 'y',
        y: tr.badge.y ?? Math.round((yFrom + yTo) / 2),
        guideX: (tr.xStart + tr.xEnd) / 2,
      };
    }

    if (kind === 'turnaround') {
      const ta = page.turnarounds.find((t) => t.id === id);
      if (!ta) return null;
      return { fixedAxis: null, x: ta.x, y: ta.y };
    }

    if (kind === 'back-arrow') {
      if (!page.backArrow) return null;
      return { fixedAxis: null, x: page.backArrow.x ?? 1376, y: page.backArrow.y ?? 486 };
    }

    if (kind === 'box' || kind === 'box-w' || kind === 'box-h') {
      const box = (page.boxes || []).find((b) => b.id === id);
      if (!box) return null;
      return {
        fixedAxis: kind === 'box-w' ? 'x' : kind === 'box-h' ? 'y' : null,
        x: box.x ?? 500,
        y: box.y ?? 300,
        w: box.w ?? 140,
        h: box.h ?? 44,
        yStart: box.yStart,
        innerRect: box.innerRect ? { ...box.innerRect } : null,
        lines: box.lines ? box.lines.map((ln) => ({ ...ln })) : null,
      };
    }

    if (kind === 'trip-dep' || kind === 'trip-arr' || kind === 'trip-tri' || kind === 'passing') {
      const tr = page.trips.find((t) => t.id === id);
      if (!tr) return null;
      const segs = computeTripSegments(tr, stMap);
      const yFrom = tr.yStart ?? (stMap.get(tr.fromStationId)?.y ?? 656);
      const yTo = tr.yEnd ?? (stMap.get(tr.toStationId)?.y ?? 930);
      const upward = yFrom > yTo;

      if (kind === 'trip-dep' && tr.departure) {
        const dep = tr.departure;
        const isDh = tr.kind === 'dotted';
        const isHl = dep.highlight !== undefined ? dep.highlight : !isDh;
        const bw = dep.box?.w ?? (String(dep.text || '').length >= 4 ? 112 : 92);
        const bh = dep.box?.h ?? 66;
        const dSize = dep.size ?? (isDh ? 50 : 58);
        const lineClear = stMap.get(tr.fromStationId)?.lineType === 'dot' ? 6 : 4;
        const bx = dep.box?.x ?? tr.xStart - bw / 2;
        const by = dep.box?.y ?? (upward ? yFrom + lineClear : yFrom - bh - lineClear);
        const tx = dep.x ?? (isHl ? bx + bw / 2 : tr.xStart);
        const ty = dep.y ?? (isHl ? by + bh - 10 : upward ? yFrom + Math.round(dSize * 0.96) + 8 : yFrom - 10);
        return { fixedAxis: null, isHl, bx, by, bw, bh, tx, ty };
      }

      if (kind === 'trip-arr' && tr.arrival) {
        const arr = tr.arrival;
        const isDh = tr.kind === 'dotted';
        const aSize = arr.size ?? (isDh ? 31 : 43);
        const ax = arr.x ?? tr.xEnd;
        const ay = arr.y ?? (upward ? yTo - 12 : yTo + Math.round(aSize * 0.95) + 9);
        return { fixedAxis: null, x: ax, y: ay };
      }

      if (kind === 'trip-tri' && tr.departure?.triangle) {
        const tri = tr.departure.triangle;
        const dep = tr.departure;
        const isHl = dep.highlight !== undefined ? dep.highlight : tr.kind !== 'dotted';
        const bw = dep.box?.w ?? (String(dep.text || '').length >= 4 ? 112 : 92);
        const bx = dep.box?.x ?? tr.xStart - bw / 2;
        const tx = tri.x ?? (isHl ? bx + 26 : tr.xStart - 28);
        const ty = tri.y ?? (tri.dir === 'up' ? yFrom - 25 : yFrom + 25);
        return { fixedAxis: null, x: tx, y: ty };
      }

      if (kind === 'passing') {
        const ps = (tr.passing || []).find((p) => p.id === passId);
        if (!ps) return null;
        const st = stMap.get(ps.stationId);
        const pyBase = st ? st.y : 760;
        const s0 = segs[0] || { x1: tr.xStart, y1: yFrom, x2: tr.xEnd, y2: yTo };
        const dy = s0.y2 - s0.y1;
        const lineX = Math.abs(dy) > 0.01 ? s0.x1 + ((s0.x2 - s0.x1) * (pyBase - s0.y1)) / dy : tr.xStart;
        const sideSign = ps.side === 'left' ? -1 : 1;
        const px = ps.x ?? lineX + sideSign * 38 + (ps.dx ?? 0);
        const py = ps.y ?? pyBase - 10 + (ps.dy ?? 0);
        return { fixedAxis: null, x: px, y: py };
      }
    }

    return null;
  }

  paperSheet.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const target = e.target.closest?.('[data-drag-kind]');
    if (!target) return;

    const kind = target.getAttribute('data-drag-kind');
    const id = target.getAttribute('data-drag-id');
    const passId = target.getAttribute('data-pass-id') || null;
    const origin = captureOrigin(kind, id, passId);
    if (!origin) return;

    e.preventDefault();
    const pt = clientToViewBox(e);
    drag = {
      kind,
      id,
      passId,
      origin,
      startPt: pt,
      lockedAxis: origin.fixedAxis, // 'x' | 'y' | null (auto-lock on first move)
      moved: false,
      undoRecorded: false,
    };

    try {
      paperSheet.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  });

  paperSheet.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const pt = clientToViewBox(e);
    const rawDx = pt.x - drag.startPt.x;
    const rawDy = pt.y - drag.startPt.y;

    if (!drag.moved && Math.hypot(rawDx, rawDy) < 3.5) return;

    // Axis lock: strictly horizontal (X) OR strictly vertical (Y) — never diagonal
    if (drag.origin.fixedAxis) {
      drag.lockedAxis = drag.origin.fixedAxis;
    } else if (!drag.lockedAxis || Math.hypot(rawDx, rawDy) < 9) {
      drag.lockedAxis = Math.abs(rawDx) >= Math.abs(rawDy) ? 'x' : 'y';
    }

    const step = e.altKey ? 1 : 5; // 0.5mm default, 0.1mm with Alt
    const dx = drag.lockedAxis === 'x' ? snap(rawDx, step) : 0;
    const dy = drag.lockedAxis === 'y' ? snap(rawDy, step) : 0;

    if (!drag.undoRecorded) {
      store.recordUndoSnapshot();
      drag.undoRecorded = true;
    }
    drag.moved = true;

    let guideAxis = drag.lockedAxis;
    let guideCoord = 0;
    let hintText = '';

    store.mutate(
      (d, p) => {
        const { kind, id, passId, origin } = drag;

        if (kind === 'station-y') {
          const st = p.stations.find((s) => s.id === id);
          if (!st) return;
          const nextY = clamp(origin.y + dy, 175, 1005);
          const deltaY = nextY - origin.y;
          st.y = nextY;
          for (const rec of origin.passingYs) {
            const tr = p.trips.find((t) => t.id === rec.tripId);
            const ps = tr?.passing?.find((x) => x.id === rec.passId);
            if (ps) ps.y = rec.y + deltaY;
          }
          guideAxis = 'x';
          guideCoord = nextY;
          hintText = `${st.label || '停留所'} Y: ${(nextY / 10).toFixed(1)}mm (上下移動)`;
        } else if (kind === 'station-start-x') {
          const st = p.stations.find((s) => s.id === id);
          if (!st) return;
          const maxLeft = (st.lineEndX ?? 1425) - 30;
          const nextX = clamp(origin.lineStartX + dx, 218, maxLeft);
          st.lineStartX = nextX;
          delete st.segments;
          guideAxis = 'y';
          guideCoord = nextX;
          hintText = `${st.label || '停留所'} 左端 X: ${(nextX / 10).toFixed(1)}mm`;
        } else if (kind === 'station-end-x') {
          const st = p.stations.find((s) => s.id === id);
          if (!st) return;
          const minRight = (st.lineStartX ?? 220) + 30;
          const nextX = clamp(origin.lineEndX + dx, minRight, 1428);
          st.lineEndX = nextX;
          delete st.segments;
          if (st.endDot?.enabled) st.endDot.x = nextX;
          guideAxis = 'y';
          guideCoord = nextX;
          hintText = `${st.label || '停留所'} 右端 X: ${(nextX / 10).toFixed(1)}mm`;
        } else if (kind === 'trip-x') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr) return;
          const nextStart = clamp(origin.xStart + dx, 230, 1400);
          const actualDx = nextStart - origin.xStart;
          const incDx = actualDx - origin.prevDxStart;
          tr.xStart = origin.xStart + actualDx;
          tr.xEnd = origin.xEnd + actualDx;
          shiftTripX(tr, incDx, incDx);
          origin.prevDxStart = actualDx;
          origin.prevDxEnd = actualDx;
          guideAxis = 'x';
          guideCoord = origin.guideY;
          hintText = `便 水平移動 X: ${(tr.xStart / 10).toFixed(1)}mm`;
        } else if (kind === 'trip-start-x') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr) return;
          const nextStart = clamp(origin.xStart + dx, 230, 1400);
          const actualDx = nextStart - origin.xStart;
          const incDx = actualDx - origin.prevDxStart;
          tr.xStart = nextStart;
          shiftTripX(tr, incDx, 0);
          origin.prevDxStart = actualDx;
          guideAxis = 'y';
          guideCoord = nextStart;
          hintText = `始点 X: ${(nextStart / 10).toFixed(1)}mm`;
        } else if (kind === 'trip-end-x') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr) return;
          const nextEnd = clamp(origin.xEnd + dx, 230, 1400);
          const actualDx = nextEnd - origin.xEnd;
          const incDx = actualDx - origin.prevDxEnd;
          tr.xEnd = nextEnd;
          shiftTripX(tr, 0, incDx);
          origin.prevDxEnd = actualDx;
          guideAxis = 'y';
          guideCoord = nextEnd;
          hintText = `終点 X: ${(nextEnd / 10).toFixed(1)}mm`;
        } else if (kind === 'badge-y') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr || !tr.badge) return;
          const nextY = clamp(origin.y + dy, 185, 990);
          tr.badge.y = nextY;
          delete tr.badge.x; // Re-snap X onto line automatically
          guideAxis = 'y';
          guideCoord = origin.guideX;
          hintText = `系統バッジ Y: ${(nextY / 10).toFixed(1)}mm`;
        } else if (kind === 'turnaround') {
          const ta = p.turnarounds.find((t) => t.id === id);
          if (!ta) return;
          ta.x = clamp(origin.x + dx, 230, 1410);
          ta.y = clamp(origin.y + dy, 180, 1005);
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ta.y : ta.x;
          hintText = `折返し ${drag.lockedAxis === 'x' ? `X: ${(ta.x / 10).toFixed(1)}mm (水平ロック)` : `Y: ${(ta.y / 10).toFixed(1)}mm (垂直ロック)`}`;
        } else if (kind === 'back-arrow') {
          if (!p.backArrow) return;
          p.backArrow.x = clamp(origin.x + dx, 240, 1410);
          p.backArrow.y = clamp(origin.y + dy, 190, 900);
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? p.backArrow.y : p.backArrow.x;
          hintText = `裏面へ ${drag.lockedAxis === 'x' ? `X: ${(p.backArrow.x / 10).toFixed(1)}mm` : `Y: ${(p.backArrow.y / 10).toFixed(1)}mm`}`;
        } else if (kind === 'box') {
          const box = (p.boxes || []).find((b) => b.id === id);
          if (!box) return;
          const nx = clamp(origin.x + dx, 60, 1400);
          const ny = clamp(origin.y + dy, 165, 1005);
          const actualDx = nx - origin.x;
          const actualDy = ny - origin.y;
          box.x = nx;
          box.y = ny;
          if (origin.yStart !== undefined) box.yStart = origin.yStart + actualDy;
          if (origin.innerRect && box.innerRect) {
            box.innerRect.x = origin.innerRect.x + actualDx;
            box.innerRect.y = origin.innerRect.y + actualDy;
          }
          if (origin.lines && box.lines) {
            box.lines.forEach((ln, li) => {
              const oln = origin.lines[li];
              if (!oln) return;
              if (oln.x !== undefined) ln.x = oln.x + actualDx;
              if (oln.y !== undefined) ln.y = oln.y + actualDy;
            });
          }
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ny : nx;
          hintText = `図形 ${drag.lockedAxis === 'x' ? `X: ${(nx / 10).toFixed(1)}mm (水平)` : `Y: ${(ny / 10).toFixed(1)}mm (垂直)`}`;
        } else if (kind === 'box-w') {
          const box = (p.boxes || []).find((b) => b.id === id);
          if (!box) return;
          const nw = clamp(origin.w + dx, 24, 1200);
          box.w = nw;
          // If resizing legacy split/multi-line box, switch to fluid auto-layout
          if (box.innerRect) {
            box.shape = 'split';
            box.leftText = box.leftText ?? box.lines?.[0]?.text ?? '';
            box.rightText = box.rightText ?? box.lines?.[1]?.text ?? '';
            delete box.innerRect;
            delete box.lines;
          } else if (box.lines) {
            box.text = box.lines.map((l) => l.text).join('\n');
            delete box.lines;
          }
          guideAxis = 'y';
          guideCoord = box.x + nw;
          hintText = `図形 幅W: ${(nw / 10).toFixed(1)}mm`;
        } else if (kind === 'box-h') {
          const box = (p.boxes || []).find((b) => b.id === id);
          if (!box) return;
          const nh = clamp(origin.h + dy, 20, 800);
          box.h = nh;
          delete box.yStart;
          if (box.innerRect) {
            box.shape = 'split';
            box.leftText = box.leftText ?? box.lines?.[0]?.text ?? '';
            box.rightText = box.rightText ?? box.lines?.[1]?.text ?? '';
            delete box.innerRect;
            delete box.lines;
          } else if (box.lines) {
            box.text = box.lines.map((l) => l.text).join('\n');
            delete box.lines;
          }
          guideAxis = 'x';
          guideCoord = box.y + nh;
          hintText = `図形 高さH: ${(nh / 10).toFixed(1)}mm`;
        } else if (kind === 'trip-dep') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr?.departure) return;
          const nx = clamp(origin.tx + dx, 230, 1410);
          const ny = clamp(origin.ty + dy, 190, 1015);
          tr.departure.x = nx;
          tr.departure.y = ny;
          if (origin.isHl) {
            tr.departure.box = {
              x: origin.bx + (nx - origin.tx),
              y: origin.by + (ny - origin.ty),
              w: origin.bw,
              h: origin.bh,
            };
          }
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ny : nx;
          hintText = `発時刻 ${drag.lockedAxis === 'x' ? `X: ${(nx / 10).toFixed(1)}mm (水平)` : `Y: ${(ny / 10).toFixed(1)}mm (垂直)`}`;
        } else if (kind === 'trip-arr') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr?.arrival) return;
          const nx = clamp(origin.x + dx, 230, 1410);
          const ny = clamp(origin.y + dy, 190, 1015);
          tr.arrival.x = nx;
          tr.arrival.y = ny;
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ny : nx;
          hintText = `着時刻 ${drag.lockedAxis === 'x' ? `X: ${(nx / 10).toFixed(1)}mm (水平)` : `Y: ${(ny / 10).toFixed(1)}mm (垂直)`}`;
        } else if (kind === 'trip-tri') {
          const tr = p.trips.find((t) => t.id === id);
          if (!tr?.departure?.triangle) return;
          const nx = clamp(origin.x + dx, 230, 1410);
          const ny = clamp(origin.y + dy, 190, 1015);
          tr.departure.triangle.x = nx;
          tr.departure.triangle.y = ny;
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ny : nx;
          hintText = `三角記号 ${drag.lockedAxis === 'x' ? `X: ${(nx / 10).toFixed(1)}mm (水平)` : `Y: ${(ny / 10).toFixed(1)}mm (垂直)`}`;
        } else if (kind === 'passing') {
          const tr = p.trips.find((t) => t.id === id);
          const ps = tr?.passing?.find((x) => x.id === passId);
          if (!ps) return;
          const nx = clamp(origin.x + dx, 230, 1410);
          const ny = clamp(origin.y + dy, 190, 1015);
          ps.x = nx;
          ps.y = ny;
          guideAxis = drag.lockedAxis === 'x' ? 'x' : 'y';
          guideCoord = drag.lockedAxis === 'x' ? ny : nx;
          hintText = `通過分 ${drag.lockedAxis === 'x' ? `X: ${(nx / 10).toFixed(1)}mm (水平)` : `Y: ${(ny / 10).toFixed(1)}mm (垂直)`}`;
        }
      },
      { recordUndo: false, reason: 'live' }
    );

    showDragGuide(guideAxis, guideCoord, hintText);
  });

  function finishDrag(e) {
    if (!drag) return;
    const { kind, id, moved } = drag;
    drag = null;
    clearDragGuide();

    try {
      if (e?.pointerId !== undefined) paperSheet.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Focus corresponding tab & item on click or after drag finishes
    if (kind.startsWith('station')) {
      store.setSelectedStationId(id);
      if (!moved) store.setActiveTab('stations');
      else store.mutate(() => {}, { recordUndo: false, reason: 'drag-end' });
    } else if (kind === 'turnaround') {
      store.setSelectedTurnaroundId(id);
      if (!moved) store.setActiveTab('turnarounds');
      else store.mutate(() => {}, { recordUndo: false, reason: 'drag-end' });
    } else if (kind === 'box' || kind === 'box-w' || kind === 'box-h') {
      store.setSelectedBoxId(id);
      if (!moved) store.setActiveTab('boxes');
      else store.mutate(() => {}, { recordUndo: false, reason: 'drag-end' });
    } else if (kind.startsWith('trip') || kind === 'badge-y' || kind === 'passing') {
      store.setSelectedTripId(id);
      if (!moved) store.setActiveTab('trips');
      else store.mutate(() => {}, { recordUndo: false, reason: 'drag-end' });
    } else if (moved) {
      store.mutate(() => {}, { recordUndo: false, reason: 'drag-end' });
    }
  }

  paperSheet.addEventListener('pointerup', finishDrag);
  paperSheet.addEventListener('pointercancel', finishDrag);
}
