/**
 * 白黒・直線基調 フォーム編集インスペクタ
 * - 入力中は SVG プレビューのみ更新し、テキスト入力のフォーカスを維持
 * - 拘束時分・労働時間(-65)・8桁管理番号・折返し時分の補助計算付き（すべて任意上書き可）
 */
import {
  genId,
  deepClone,
  calcRestraintMinutes,
  getStandardBreakMinutes,
  calcWorkMinutesFromRestraint,
  calcDrivingMinutes,
  generateManagementCode,
  decodeManagementCode,
  calcTurnaroundMinutes,
  createBlankPage,
  createAnnotationPreset,
} from './schema.js';
import { resolveTurnaroundStyle } from './renderer.js';

const LINE_SWATCHES = [
  { label: '黒', value: '#16181a' },
  { label: '緑', value: '#2e9e26' },
  { label: '青', value: '#2d58a8' },
  { label: '赤', value: '#c93830' },
];

const BG_SWATCHES = [
  { label: '白', value: '#ffffff' },
  { label: '黄', value: '#f7ea18' },
  { label: '青', value: '#4b86c6' },
  { label: '水色', value: '#8cb4df' },
  { label: '緑', value: '#3d9b44' },
  { label: '赤', value: '#d8544b' },
];

const BORDER_SWATCHES = [
  { label: '黒', value: '#22262a' },
  { label: '赤', value: '#cf2e2e' },
  { label: '青', value: '#2d58a8' },
  { label: '緑', value: '#2e9e26' },
];

const TEXT_SWATCHES = [
  { label: '黒', value: '#111417' },
  { label: '赤', value: '#cb3830' },
  { label: '青', value: '#2b4fa3' },
  { label: '白', value: '#ffffff' },
];

const BOX_PRESET_BUTTONS = [
  { key: 'station-yellow', label: '+ 黄枠(経由)' },
  { key: 'station-white', label: '+ 白枠(停留)' },
  { key: 'warning-frame-red', label: '+ 赤枠(警告)' },
  { key: 'band-vertical-warn', label: '+ 縦帯(注意)' },
  { key: 'band-vertical-dh', label: '+ 縦帯(回送)' },
  { key: 'split-code', label: '+ 2分割枠' },
  { key: 'badge-fill', label: '+ 強調帯' },
  { key: 'warning-red', label: '+ 警告赤字' },
  { key: 'circle-stamp', label: '+ 丸記号' },
];

const toMm = (u) => (u === undefined || u === null || u === '' ? '' : +(Number(u) / 10).toFixed(1));
const fromMm = (mm, fallback = 0) => {
  const n = parseFloat(mm);
  return Number.isFinite(n) ? Math.round(n * 10) : fallback;
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stationDisplayName(st, idx) {
  return st.label ? `${st.label} (${toMm(st.y)}mm)` : `無記名ライン${idx + 1} (${toMm(st.y)}mm)`;
}

function tripChipLabel(trip, idx) {
  const t = trip.departure?.text || trip.arrival?.text || '--';
  const tag = trip.kind === 'dotted' ? '回' : trip.badge?.enabled && trip.badge?.text ? trip.badge.text : '';
  return `${idx + 1}: ${t}${tag ? `[${tag}]` : ''}`;
}

/**
 * 便の横移動(dx)に伴い、既存プリセットの絶対座標オーバーライドも破綻なく追従させる
 */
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

/**
 * 発着停留所が変わったとき、固定位置オーバーライドを自動レイアウトへ切り替える
 */
function clearTripEndpointOverrides(trip) {
  if (trip.departure) {
    delete trip.departure.x;
    delete trip.departure.y;
    delete trip.departure.box;
    if (trip.departure.triangle) {
      delete trip.departure.triangle.x;
      delete trip.departure.triangle.y;
    }
    if (trip.departure.label && typeof trip.departure.label === 'object') {
      delete trip.departure.label.x;
      delete trip.departure.label.y;
    }
  }
  if (trip.arrival) {
    delete trip.arrival.x;
    delete trip.arrival.y;
  }
  if (trip.badge) {
    delete trip.badge.x;
  }
  for (const p of trip.passing || []) {
    delete p.x;
    delete p.y;
  }
}

export function createEditor(container, store) {
  function render() {
    const tab = store.getActiveTab();
    if (tab === 'meta') renderMetaTab();
    else if (tab === 'stations') renderStationsTab();
    else if (tab === 'trips') renderTripsTab();
    else if (tab === 'turnarounds') renderTurnaroundsTab();
    else if (tab === 'boxes') renderBoxesTab();
  }

  // =========================================================================
  // TAB 1: 基本（ヘッダー・勤務時間補助計算・面管理）
  // =========================================================================
  function renderMetaTab() {
    const doc = store.getDoc();
    const page = store.getPage();
    const pageIndex = store.getPageIndex();
    const m = doc.meta;
    const ed = m.effectiveDate || { enabled: false, text: '', position: 'top-left' };

    const buildDutyBreakdown = (d) => {
      const incTri = d.meta.drivingIncludeTriangle !== false;
      const dr = calcDrivingMinutes(d, { includeTriangles: incTri });
      const parts = [];
      if (dr.countedTrips > 0) {
        parts.push(
          incTri
            ? `乗務: 走行${dr.runMinutes}+△${dr.triangleMinutes}=${dr.total}分`
            : `乗務: 走行${dr.runMinutes}分(△除く)`
        );
      }
      const rVal = parseInt(String(d.meta.restraintMinutes ?? ''), 10);
      if (!Number.isNaN(rVal)) {
        const brk = getStandardBreakMinutes(rVal);
        parts.push(`労働: ${rVal}−休憩${brk}=${Math.max(0, rVal - brk)}分`);
      } else {
        parts.push('労働基準: 360分超は休憩65分 / 以下0分');
      }
      return parts.join('｜');
    };

    container.innerHTML = `
      <div class="sec">
        <div class="sec-head"><span class="sec-title">ヘッダー基本</span></div>
        <div class="grid-3">
          <div class="field">
            <label>系統番号</label>
            <input class="field-input" data-meta="routeNumber" placeholder="41" value="${esc(m.routeNumber)}">
          </div>
          <div class="field">
            <label>行路番号</label>
            <input class="field-input" data-meta="runNumber" placeholder="A1" value="${esc(m.runNumber)}">
          </div>
          <div class="field">
            <label>曜日</label>
            <select class="field-select" data-meta="dayType">
              <option value="" ${!m.dayType ? 'selected' : ''}>(未選択)</option>
              <option value="平" ${m.dayType === '平' ? 'selected' : ''}>平</option>
              <option value="土" ${m.dayType === '土' ? 'selected' : ''}>土</option>
              <option value="休" ${m.dayType === '休' ? 'selected' : ''}>休</option>
            </select>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>管理番号</label>
            <div class="input-row">
              <input class="field-input" data-meta="code" id="inputCode" value="${esc(m.code)}">
              <button type="button" class="btn-xs" id="btnGenCode" title="曜日・系統・区分・行路から8桁コード生成">生成</button>
            </div>
            <span class="code-preview" id="codeDecodePreview">${esc(decodeManagementCode(m.code))}</span>
          </div>
          <div class="field">
            <label>区分(2桁・生成用)</label>
            <input class="field-input" data-meta="groupCode" maxlength="2" value="${esc(m.groupCode || '01')}">
          </div>
        </div>

        <div class="field">
          <label>上部スローガン</label>
          <input class="field-input" data-meta="slogan" placeholder="車内点検の徹底" value="${esc(m.slogan)}">
        </div>
      </div>

      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">勤務時間・距離</span>
          <div class="inline-opts">
            <label class="chk"><input type="checkbox" id="chkAutoRestraint" ${m.autoRestraint !== false ? 'checked' : ''}>拘束自動</label>
            <label class="chk"><input type="checkbox" id="chkAutoDriving" ${m.autoDriving !== false ? 'checked' : ''}>乗務自動</label>
            <label class="chk" title="発車前確認(△/▽)時分を乗務時分に含める（横浜市営バス実物準拠）"><input type="checkbox" id="chkDrivingTri" ${m.drivingIncludeTriangle !== false ? 'checked' : ''}>△含む</label>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>出勤時刻</label>
            <input class="field-input" data-meta="clockIn" placeholder="530" value="${esc(m.clockIn)}">
          </div>
          <div class="field">
            <label>退庁時刻</label>
            <input class="field-input" data-meta="clockOut" placeholder="1320" value="${esc(m.clockOut)}">
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>拘束時分 (分)</label>
            <div class="input-row">
              <input class="field-input" data-meta="restraintMinutes" id="inputRestraint" value="${esc(m.restraintMinutes)}">
              <button type="button" class="btn-xs" id="btnCalcRestraint" title="退庁時刻 − 出勤時刻">算出</button>
            </div>
          </div>
          <div class="field">
            <label>労働時間 (分)</label>
            <div class="input-row">
              <input class="field-input" data-meta="workMinutes" id="inputWork" value="${esc(m.workMinutes)}">
              <button type="button" class="btn-xs" id="btnCalcWork" title="横浜市交通局規程: 拘束360分超は休憩65分控除、360分以下は0分控除">算出</button>
            </div>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>乗務時分 (分)</label>
            <div class="input-row">
              <input class="field-input" data-meta="drivingMinutes" id="inputDriving" value="${esc(m.drivingMinutes)}">
              <button type="button" class="btn-xs" id="btnCalcDriving" title="全便（営業＋回送）の走行時分＋発車前△/▽から算出">算出</button>
            </div>
          </div>
          <div class="field">
            <label>総距離 (km)</label>
            <input class="field-input" data-meta="totalDistance" value="${esc(m.totalDistance)}">
          </div>
        </div>
        <span class="code-preview" id="dutyBreakdownPreview">${esc(buildDutyBreakdown(doc))}</span>
      </div>

      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">改正日枠</span>
          <label class="chk"><input type="checkbox" id="chkEdEnabled" ${ed.enabled !== false ? 'checked' : ''}>表示</label>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>表記</label>
            <input class="field-input" id="inputEdText" value="${esc(ed.text || '')}" placeholder="R7.3.15">
          </div>
          <div class="field">
            <label>位置</label>
            <select class="field-select" id="selectEdPos">
              <option value="top-left" ${ed.position === 'top-left' ? 'selected' : ''}>左上 (R6.4.1型)</option>
              <option value="bottom-left" ${ed.position === 'bottom-left' ? 'selected' : ''}>左下 (R7.3.15型)</option>
            </select>
          </div>
        </div>
      </div>

      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">面構成 (${pageIndex + 1} / ${doc.pages.length})</span>
        </div>
        <div class="inline-opts" style="margin-bottom:8px;">
          <button type="button" class="btn-xs" id="btnAddPage">+ 面を追加</button>
          <button type="button" class="btn-xs" id="btnDupPage">この面を複製</button>
          <button type="button" class="btn-xs btn-danger" id="btnDelPage" ${doc.pages.length <= 1 ? 'disabled' : ''}>この面を削除</button>
        </div>
        <div class="inline-opts" style="margin-bottom:8px;">
          <label class="chk"><input type="checkbox" id="chkBackArrow" ${page.backArrow?.enabled ? 'checked' : ''}>右端「裏面へ➡」表示</label>
        </div>
        ${
          doc.pages.length === 1
            ? `<div class="grid-2">
                 <div class="field">
                   <label>面番号(任意上書き)</label>
                   <input class="field-input" data-meta="pageOverride" value="${esc(m.pageOverride ?? '')}" placeholder="1">
                 </div>
                 <div class="field">
                   <label>総面数(任意上書き)</label>
                   <input class="field-input" data-meta="totalPagesOverride" value="${esc(m.totalPagesOverride ?? '')}" placeholder="1">
                 </div>
               </div>`
            : ''
        }
      </div>
    `;

    // Meta input listeners (live preview without losing focus)
    container.querySelectorAll('[data-meta]').forEach((input) => {
      const key = input.dataset.meta;
      const evt = input.tagName === 'SELECT' ? 'change' : 'input';
      input.addEventListener(evt, () => {
        store.mutate(
          (d) => {
            d.meta[key] = input.value;
            // Remove from estimatedFields once user explicitly edits
            if (Array.isArray(d.meta.estimatedFields)) {
              d.meta.estimatedFields = d.meta.estimatedFields.filter((f) => f !== key);
              if (key === 'totalPagesOverride') {
                d.meta.estimatedFields = d.meta.estimatedFields.filter((f) => f !== 'totalPages');
              }
            }
            if (key === 'drivingMinutes') {
              // 手動入力したら自動上書きをOFFにして入力値を維持
              d.meta.autoDriving = false;
              const chk = container.querySelector('#chkAutoDriving');
              if (chk) chk.checked = false;
            }
            if ((key === 'clockIn' || key === 'clockOut') && d.meta.autoRestraint !== false) {
              const r = calcRestraintMinutes(d.meta.clockIn, d.meta.clockOut);
              if (r !== null) {
                d.meta.restraintMinutes = String(r);
                d.meta.estimatedFields = (d.meta.estimatedFields || []).filter((f) => f !== 'restraintMinutes');
                const rEl = container.querySelector('#inputRestraint');
                if (rEl) rEl.value = String(r);
              }
            }
            if (key === 'clockIn' && d.meta.autoDriving !== false) {
              const dr = calcDrivingMinutes(d, { includeTriangles: d.meta.drivingIncludeTriangle !== false });
              if (dr.countedTrips > 0) {
                d.meta.drivingMinutes = String(dr.total);
                const dEl = container.querySelector('#inputDriving');
                if (dEl) dEl.value = String(dr.total);
              }
            }
            if (key === 'clockIn' || key === 'clockOut' || key === 'restraintMinutes' || key === 'drivingMinutes') {
              const bd = container.querySelector('#dutyBreakdownPreview');
              if (bd) bd.textContent = buildDutyBreakdown(d);
            }
            if (key === 'code') {
              const prev = container.querySelector('#codeDecodePreview');
              if (prev) prev.textContent = decodeManagementCode(input.value);
            }
          },
          { recordUndo: false, reason: 'live', syncDriving: false }
        );
      });
    });

    container.querySelector('#chkAutoRestraint').addEventListener('change', (e) => {
      store.mutate((d) => { d.meta.autoRestraint = e.target.checked; }, { recordUndo: false, reason: 'live', syncDriving: false });
    });

    container.querySelector('#chkAutoDriving').addEventListener('change', (e) => {
      store.mutate(
        (d) => {
          d.meta.autoDriving = e.target.checked;
          if (e.target.checked) {
            const dr = calcDrivingMinutes(d, { includeTriangles: d.meta.drivingIncludeTriangle !== false });
            if (dr.countedTrips > 0) {
              d.meta.drivingMinutes = String(dr.total);
              d.meta.estimatedFields = (d.meta.estimatedFields || []).filter((f) => f !== 'drivingMinutes');
            }
          }
        },
        { recordUndo: false, syncDriving: false }
      );
    });

    container.querySelector('#chkDrivingTri').addEventListener('change', (e) => {
      store.mutate(
        (d) => {
          d.meta.drivingIncludeTriangle = e.target.checked;
          if (d.meta.autoDriving !== false) {
            const dr = calcDrivingMinutes(d, { includeTriangles: e.target.checked });
            if (dr.countedTrips > 0) {
              d.meta.drivingMinutes = String(dr.total);
              d.meta.estimatedFields = (d.meta.estimatedFields || []).filter((f) => f !== 'drivingMinutes');
            }
          }
        },
        { recordUndo: false, syncDriving: false }
      );
    });

    container.querySelector('#btnGenCode').addEventListener('click', () => {
      store.mutate((d) => {
        d.meta.code = generateManagementCode({
          dayType: d.meta.dayType,
          routeNumber: d.meta.routeNumber,
          groupCode: d.meta.groupCode || '01',
          runNumber: d.meta.runNumber,
        });
      }, { syncDriving: false });
    });

    container.querySelector('#btnCalcRestraint').addEventListener('click', () => {
      const d = store.getDoc();
      const r = calcRestraintMinutes(d.meta.clockIn, d.meta.clockOut);
      if (r === null) return;
      store.mutate((docMut) => {
        docMut.meta.restraintMinutes = String(r);
        docMut.meta.estimatedFields = (docMut.meta.estimatedFields || []).filter((f) => f !== 'restraintMinutes');
      }, { syncDriving: false });
    });

    container.querySelector('#btnCalcWork').addEventListener('click', () => {
      const d = store.getDoc();
      const w = calcWorkMinutesFromRestraint(d.meta.restraintMinutes);
      if (w === null) return;
      store.mutate((docMut) => {
        docMut.meta.workMinutes = String(w);
      }, { syncDriving: false });
    });

    container.querySelector('#btnCalcDriving').addEventListener('click', () => {
      const d = store.getDoc();
      const dr = calcDrivingMinutes(d, { includeTriangles: d.meta.drivingIncludeTriangle !== false });
      if (dr.countedTrips === 0) return;
      store.mutate((docMut) => {
        docMut.meta.drivingMinutes = String(dr.total);
        docMut.meta.estimatedFields = (docMut.meta.estimatedFields || []).filter((f) => f !== 'drivingMinutes');
      }, { syncDriving: false });
    });

    container.querySelector('#chkEdEnabled').addEventListener('change', (e) => {
      store.mutate((d) => { d.meta.effectiveDate.enabled = e.target.checked; }, { reason: 'live' });
    });

    container.querySelector('#inputEdText').addEventListener('input', (e) => {
      store.mutate((d) => { d.meta.effectiveDate.text = e.target.value; }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#selectEdPos').addEventListener('change', (e) => {
      const pos = e.target.value;
      store.mutate((d) => {
        d.meta.effectiveDate.position = pos;
        if (pos === 'bottom-left') {
          Object.assign(d.meta.effectiveDate, { x: 72, y: 976, w: 112, h: 35, size: 22, dy: 7 });
        } else {
          Object.assign(d.meta.effectiveDate, { x: 231, y: 178, w: 102, h: 52, size: 27, dy: 9 });
        }
      });
    });

    container.querySelector('#btnAddPage').addEventListener('click', () => {
      store.mutate((d, p) => {
        const next = createBlankPage(p.stations);
        d.pages.push(next);
        // Enable backArrow on previous page when adding page 2
        if (d.pages.length === 2 && d.pages[0].backArrow) {
          d.pages[0].backArrow.enabled = true;
        }
      });
      store.setPageIndex(store.getDoc().pages.length - 1);
    });

    container.querySelector('#btnDupPage').addEventListener('click', () => {
      const curIdx = store.getPageIndex();
      store.mutate((d, p) => {
        const copy = deepClone(p);
        copy.id = genId('page');
        d.pages.splice(curIdx + 1, 0, copy);
      });
      store.setPageIndex(curIdx + 1);
    });

    container.querySelector('#btnDelPage').addEventListener('click', () => {
      const d = store.getDoc();
      if (d.pages.length <= 1) return;
      const idx = store.getPageIndex();
      store.mutate((docMut) => {
        docMut.pages.splice(idx, 1);
      });
    });

    container.querySelector('#chkBackArrow').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        if (!p.backArrow) p.backArrow = { enabled: false, x: 1376, y: 486 };
        p.backArrow.enabled = e.target.checked;
      }, { reason: 'live' });
    });
  }

  // =========================================================================
  // TAB 2: 停留所（行リスト・線種・終端黒丸・位置mm）
  // =========================================================================
  function renderStationsTab() {
    const page = store.getPage();
    const stations = page.stations || [];
    const selStId = store.getSelectedStationId();

    container.innerHTML = `
      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">停留所ライン (${stations.length})</span>
          <button type="button" class="btn-xs" id="btnAddStation">+ 停留所追加</button>
        </div>
        <div class="list-stack" id="stationList">
          ${
            stations.length === 0
              ? '<span class="code-preview">「+ 停留所追加」から追加してください。</span>'
              : stations
                  .map(
                    (st, idx) => `
            <div class="item-box ${st.id === selStId ? 'selected' : ''}" data-st-idx="${idx}">
              <div class="item-head">
                <span class="item-title">#${idx + 1} ${esc(st.label || '(無記名ライン)')}</span>
                <div class="item-actions">
                  <button type="button" class="btn-xs" data-st-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="btn-xs" data-st-act="down" ${idx === stations.length - 1 ? 'disabled' : ''}>↓</button>
                  <button type="button" class="btn-xs btn-danger" data-st-act="del">×</button>
                </div>
              </div>
              <div class="grid-3">
                <div class="field">
                  <label>名称</label>
                  <input class="field-input" data-st-field="label" value="${esc(st.label || '')}">
                </div>
                <div class="field">
                  <label>Y位置 (mm)</label>
                  <input class="field-input" type="number" step="0.5" data-st-field="yMm" value="${toMm(st.y)}">
                </div>
                <div class="field">
                  <label>線種</label>
                  <select class="field-select" data-st-field="lineType">
                    <option value="dot" ${st.lineType === 'dot' ? 'selected' : ''}>太点線</option>
                    <option value="dash" ${st.lineType === 'dash' ? 'selected' : ''}>細破線</option>
                    <option value="solid" ${st.lineType === 'solid' ? 'selected' : ''}>実線</option>
                    <option value="none" ${st.lineType === 'none' ? 'selected' : ''}>なし</option>
                  </select>
                </div>
              </div>
              <div class="grid-3">
                <div class="field">
                  <label>線開始X (mm)</label>
                  <input class="field-input" type="number" step="1" data-st-field="startMm" value="${toMm(st.lineStartX ?? 220)}">
                </div>
                <div class="field">
                  <label>線終了X (mm)</label>
                  <input class="field-input" type="number" step="1" data-st-field="endMm" value="${toMm(st.lineEndX ?? 1425)}">
                </div>
                <div class="field">
                  <label>文字色</label>
                  <select class="field-select" data-st-field="labelColor">
                    <option value="#111417" ${!st.labelColor || st.labelColor === '#111417' ? 'selected' : ''}>黒</option>
                    <option value="#c93830" ${st.labelColor === '#c93830' ? 'selected' : ''}>赤</option>
                    <option value="#2e7d32" ${st.labelColor === '#2e7d32' ? 'selected' : ''}>緑</option>
                    <option value="#2d58a8" ${st.labelColor === '#2d58a8' ? 'selected' : ''}>青</option>
                  </select>
                </div>
              </div>
              <div class="inline-opts" style="margin-top:4px;">
                <label class="chk"><input type="checkbox" data-st-field="endDot" ${st.endDot?.enabled ? 'checked' : ''}>終端黒丸 (●)</label>
              </div>
            </div>
          `
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    container.querySelector('#btnAddStation').addEventListener('click', () => {
      store.mutate((d, p) => {
        const nextY = p.stations.length > 0 ? Math.min(960, p.stations[p.stations.length - 1].y + 55) : 300;
        p.stations.push({
          id: genId('st'),
          label: '新停留所',
          y: nextY,
          labelSize: 29,
          labelScaleX: 1.0,
          labelWeight: 700,
          labelDy: 10,
          lineType: 'dash',
          lineStartX: 220,
          lineEndX: 1425,
        });
      });
    });

    container.querySelectorAll('[data-st-idx]').forEach((box) => {
      const idx = parseInt(box.dataset.stIdx, 10);
      const head = box.querySelector('.item-head');
      if (head) {
        head.style.cursor = 'pointer';
        head.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const st = store.getPage().stations[idx];
          if (st) store.setSelectedStationId(st.id);
        });
      }

      box.querySelectorAll('[data-st-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.stAct;
          store.mutate((d, p) => {
            if (act === 'up' && idx > 0) {
              const tmpY = p.stations[idx].y;
              p.stations[idx].y = p.stations[idx - 1].y;
              p.stations[idx - 1].y = tmpY;
              [p.stations[idx - 1], p.stations[idx]] = [p.stations[idx], p.stations[idx - 1]];
            } else if (act === 'down' && idx < p.stations.length - 1) {
              const tmpY = p.stations[idx].y;
              p.stations[idx].y = p.stations[idx + 1].y;
              p.stations[idx + 1].y = tmpY;
              [p.stations[idx], p.stations[idx + 1]] = [p.stations[idx + 1], p.stations[idx]];
            } else if (act === 'del') {
              p.stations.splice(idx, 1);
            }
          });
        });
      });

      box.querySelectorAll('[data-st-field]').forEach((el) => {
        const field = el.dataset.stField;
        const evt = el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input';
        el.addEventListener(evt, () => {
          store.mutate(
            (d, p) => {
              const st = p.stations[idx];
              if (!st) return;
              if (field === 'label') {
                st.label = el.value;
                st.labelSize = el.value.length >= 6 ? 26 : 29;
                st.labelScaleX = el.value.length >= 6 ? 0.96 : 1.0;
                const head = box.querySelector('.item-title');
                if (head) head.textContent = `#${idx + 1} ${el.value || '(無記名ライン)'}`;
              } else if (field === 'yMm') {
                const newY = fromMm(el.value, st.y);
                const dy = newY - st.y;
                st.y = newY;
                // Follow passing times attached to this station
                if (dy !== 0) {
                  for (const tr of p.trips || []) {
                    for (const ps of tr.passing || []) {
                      if (ps.stationId === st.id && ps.y !== undefined) ps.y += dy;
                    }
                  }
                }
              } else if (field === 'lineType') {
                st.lineType = el.value;
              } else if (field === 'startMm') {
                st.lineStartX = fromMm(el.value, 220);
                delete st.segments;
              } else if (field === 'endMm') {
                st.lineEndX = fromMm(el.value, 1425);
                delete st.segments;
                if (st.endDot?.enabled) st.endDot.x = st.lineEndX;
              } else if (field === 'labelColor') {
                st.labelColor = el.value;
              } else if (field === 'endDot') {
                st.endDot = { enabled: el.checked, x: st.lineEndX ?? 594, r: 8.0 };
              }
            },
            { recordUndo: false, reason: 'live' }
          );
        });
      });
    });
  }

  // =========================================================================
  // TAB 3: 便（スジ・発着・途中通過分・N字/V字）
  // =========================================================================
  function renderTripsTab() {
    const page = store.getPage();
    const trips = page.trips || [];
    const stations = page.stations || [];
    const selId = store.getSelectedTripId();
    const trip = trips.find((t) => t.id === selId) || null;

    const stOptions = (selectedId) =>
      stations.length === 0
        ? '<option value="">(停留所未登録)</option>'
        : stations
            .map((st, idx) => `<option value="${esc(st.id)}" ${st.id === selectedId ? 'selected' : ''}>${esc(stationDisplayName(st, idx))}</option>`)
            .join('');

    container.innerHTML = `
      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">便一覧 (${trips.length})</span>
          <div class="item-actions">
            <button type="button" class="btn-xs" id="btnAddTrip">+ 追加</button>
            <button type="button" class="btn-xs" id="btnDupTrip" ${!trip ? 'disabled' : ''}>複製</button>
            <button type="button" class="btn-xs" id="btnDistributeTrips" ${trips.length < 2 ? 'disabled' : ''} title="全便のX位置を均等配置">均等配置</button>
            <button type="button" class="btn-xs btn-danger" id="btnDelTrip" ${!trip ? 'disabled' : ''}>削除</button>
          </div>
        </div>
        <div class="trip-list-bar">
          ${trips
            .map(
              (tr, idx) =>
                `<button type="button" class="trip-chip ${tr.id === selId ? 'active' : ''}" data-sel-trip="${esc(tr.id)}">${esc(tripChipLabel(tr, idx))}</button>`
            )
            .join('')}
        </div>
      </div>
      ${trip ? renderTripFormHtml(trip, stOptions) : '<div class="sec"><span class="code-preview">「+ 追加」から便を作成してください。</span></div>'}
    `;

    container.querySelectorAll('[data-sel-trip]').forEach((btn) => {
      btn.addEventListener('click', () => store.setSelectedTripId(btn.dataset.selTrip));
    });

    container.querySelector('#btnAddTrip').addEventListener('click', () => {
      const newId = genId('trip');
      store.mutate((d, p) => {
        const last = p.trips[p.trips.length - 1];
        const baseX = last ? Math.min(1300, Math.round(last.xEnd + 110)) : 360;
        const fromId = last ? last.toStationId : p.stations[0]?.id || '';
        const toId =
          last && last.fromStationId !== fromId
            ? last.fromStationId
            : p.stations[p.stations.length - 1]?.id || fromId;
        p.trips.push({
          id: newId,
          kind: 'solid',
          color: '#16181a',
          width: 10.0,
          fromStationId: fromId,
          toStationId: toId,
          xStart: baseX,
          xEnd: Math.min(1360, baseX + 20),
          badge: { enabled: true, text: d.meta.routeNumber || '', w: 46, h: 48, bg: '#2b2f34', color: '#ffffff' },
          departure: { text: '800', highlight: true, redBorder: false, label: '', triangle: { dir: 'none', text: '2' } },
          arrival: { text: '40' },
          passing: [],
        });
      });
      store.setSelectedTripId(newId);
    });

    container.querySelector('#btnDupTrip').addEventListener('click', () => {
      if (!trip) return;
      const newId = genId('trip');
      store.mutate((d, p) => {
        const copy = deepClone(trip);
        copy.id = newId;
        const dx = 120;
        copy.xStart = Math.min(1330, copy.xStart + dx);
        copy.xEnd = Math.min(1360, copy.xEnd + dx);
        shiftTripX(copy, dx, dx);
        copy.passing = (copy.passing || []).map((ps) => ({ ...ps, id: genId('pass') }));
        p.trips.push(copy);
      });
      store.setSelectedTripId(newId);
    });

    container.querySelector('#btnDistributeTrips').addEventListener('click', () => {
      store.mutate((d, p) => {
        const n = p.trips.length;
        if (n < 2) return;
        const left = 300;
        const right = 1280;
        const step = (right - left) / (n - 1);
        p.trips.forEach((tr, i) => {
          const span = tr.xEnd - tr.xStart;
          const targetStart = Math.round(left + step * i);
          const dx = targetStart - tr.xStart;
          tr.xStart = targetStart;
          tr.xEnd = targetStart + span;
          shiftTripX(tr, dx, dx);
        });
      });
    });

    container.querySelector('#btnDelTrip').addEventListener('click', () => {
      if (!trip) return;
      store.mutate((d, p) => {
        const idx = p.trips.findIndex((t) => t.id === trip.id);
        if (idx >= 0) p.trips.splice(idx, 1);
      });
    });

    if (trip) bindTripFormEvents(trip);
  }

  function renderTripFormHtml(trip, stOptions) {
    const dep = trip.departure || {};
    const arr = trip.arrival || {};
    const tri = dep.triangle || { dir: 'none', text: '2' };
    const badge = trip.badge || { enabled: false, text: '' };
    const labelStr = typeof dep.label === 'string' ? dep.label : dep.label?.text || '';

    return `
      <div class="sec">
        <div class="sec-head"><span class="sec-title">スジ・系統</span></div>
        <div class="grid-2">
          <div class="field">
            <label>線種</label>
            <select class="field-select" id="trKind">
              <option value="solid" ${trip.kind === 'solid' ? 'selected' : ''}>営業実線</option>
              <option value="double" ${trip.kind === 'double' ? 'selected' : ''}>営業二重線</option>
              <option value="dotted" ${trip.kind === 'dotted' ? 'selected' : ''}>回送点線</option>
            </select>
          </div>
          <div class="field">
            <label>線色</label>
            <div class="color-swatches">
              ${LINE_SWATCHES.map(
                (sw) =>
                  `<button type="button" class="swatch ${trip.color === sw.value ? 'active' : ''}" style="background:${sw.value}" data-tr-color="${sw.value}" title="${sw.label}"></button>`
              ).join('')}
              <input type="color" id="trColorCustom" value="${esc(trip.color || '#16181a')}" style="width:28px;height:26px;padding:0;border:1px solid #111;">
            </div>
          </div>
        </div>

        <div class="grid-3">
          <div class="field">
            <label>系統バッジ</label>
            <label class="chk" style="height:26px;"><input type="checkbox" id="trBadgeOn" ${badge.enabled !== false && badge.text ? 'checked' : ''}>表示</label>
          </div>
          <div class="field">
            <label>バッジ文字</label>
            <input class="field-input" id="trBadgeText" value="${esc(badge.text || '')}" placeholder="41">
          </div>
          <div class="field">
            <label>バッジY (mm)</label>
            <input class="field-input" type="number" step="1" id="trBadgeY" value="${toMm(badge.y)}" placeholder="自動">
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>発停留所</label>
            <select class="field-select" id="trFrom">${stOptions(trip.fromStationId)}</select>
          </div>
          <div class="field">
            <label>着停留所</label>
            <select class="field-select" id="trTo">${stOptions(trip.toStationId)}</select>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>始点X (mm)</label>
            <input class="field-input" type="number" step="0.5" id="trXStart" value="${toMm(trip.xStart)}">
          </div>
          <div class="field">
            <label>終点X (mm)</label>
            <input class="field-input" type="number" step="0.5" id="trXEnd" value="${toMm(trip.xEnd)}">
          </div>
        </div>

        <div class="inline-opts" style="margin-top:4px;">
          <label class="chk"><input type="checkbox" id="trZigzagOn" ${trip.zigzag?.enabled ? 'checked' : ''}>N字迂回</label>
          <label class="chk"><input type="checkbox" id="trVTurnOn" ${trip.vTurn?.enabled ? 'checked' : ''}>V字折返し</label>
        </div>

        ${
          trip.zigzag?.enabled
            ? `<div class="grid-3" style="margin-top:6px;">
                 <div class="field"><label>上折Y(mm)</label><input class="field-input" type="number" step="0.5" id="trZigTop" value="${toMm(trip.zigzag.yTop ?? 770)}"></div>
                 <div class="field"><label>下折Y(mm)</label><input class="field-input" type="number" step="0.5" id="trZigBot" value="${toMm(trip.zigzag.yBottom ?? 860)}"></div>
                 <div class="field"><label>迂回幅(mm)</label><input class="field-input" type="number" step="0.5" id="trZigDx" value="${toMm((trip.zigzag.mid2X ?? (trip.xStart + 38)) - (trip.zigzag.mid1X ?? (trip.xStart + 10)))}"></div>
               </div>`
            : ''
        }

        ${
          trip.vTurn?.enabled
            ? `<div class="grid-2" style="margin-top:6px;">
                 <div class="field"><label>折返し停留所</label><select class="field-select" id="trVTurnVia">${stOptions(trip.vTurn.viaStationId)}</select></div>
                 <div class="field"><label>頂点X(mm)</label><input class="field-input" type="number" step="0.5" id="trVTurnX" value="${toMm(trip.vTurn.xMid ?? (trip.xStart + trip.xEnd) / 2)}"></div>
               </div>`
            : ''
        }
      </div>

      <div class="sec">
        <div class="sec-head"><span class="sec-title">発着時刻・記号</span></div>
        <div class="grid-2">
          <div class="field">
            <label>発時刻</label>
            <input class="field-input" id="trDepText" value="${esc(dep.text || '')}" placeholder="1449">
          </div>
          <div class="field">
            <label>着時刻 (分/時刻)</label>
            <input class="field-input" id="trArrText" value="${esc(arr.text || '')}" placeholder="29">
          </div>
        </div>
        <div class="inline-opts" style="margin-bottom:8px;">
          <label class="chk"><input type="checkbox" id="trDepHighlight" ${dep.highlight ? 'checked' : ''}>黄ハイライト</label>
          <label class="chk"><input type="checkbox" id="trDepRedBorder" ${dep.redBorder ? 'checked' : ''}>赤枠(終発)</label>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>補助赤字</label>
            <input class="field-input" id="trDepLabel" value="${esc(labelStr)}" placeholder="終発">
          </div>
          <div class="field">
            <label>発車前三角</label>
            <select class="field-select" id="trTriDir">
              <option value="none" ${!tri.dir || tri.dir === 'none' ? 'selected' : ''}>なし</option>
              <option value="up-red" ${tri.dir === 'up' && tri.color !== 'black' ? 'selected' : ''}>△ 赤枠</option>
              <option value="down-red" ${tri.dir === 'down' && tri.color !== 'black' ? 'selected' : ''}>▽ 赤枠</option>
              <option value="up-black" ${tri.dir === 'up' && tri.color === 'black' ? 'selected' : ''}>△ 黒枠</option>
              <option value="down-black" ${tri.dir === 'down' && tri.color === 'black' ? 'selected' : ''}>▽ 黒枠</option>
            </select>
          </div>
          <div class="field">
            <label>三角数字</label>
            <input class="field-input" id="trTriText" value="${esc(tri.text ?? '2')}">
          </div>
        </div>
      </div>

      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">途中通過分 (${(trip.passing || []).length})</span>
          <button type="button" class="btn-xs" id="btnAddPassing">+ 追加</button>
        </div>
        <div id="passingList">
          ${(trip.passing || [])
            .map(
              (ps, idx) => `
            <div class="passing-row" data-pass-idx="${idx}">
              <select class="field-select" data-pass-field="stationId">${stOptions(ps.stationId)}</select>
              <input class="field-input" data-pass-field="text" value="${esc(ps.text || '')}" placeholder="01">
              <select class="field-select" data-pass-field="side">
                <option value="right" ${ps.side !== 'left' ? 'selected' : ''}>右</option>
                <option value="left" ${ps.side === 'left' ? 'selected' : ''}>左</option>
              </select>
              <button type="button" class="btn-xs btn-danger" data-pass-del="${idx}">×</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
  }

  function bindTripFormEvents(tripRef) {
    const getTrip = (p) => p.trips.find((t) => t.id === tripRef.id);

    container.querySelector('#trKind').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        t.kind = e.target.value;
        if (t.kind === 'double' && t.color === '#16181a') t.color = '#2e9e26';
      });
    });

    container.querySelectorAll('[data-tr-color]').forEach((sw) => {
      sw.addEventListener('click', () => {
        store.mutate((d, p) => {
          const t = getTrip(p);
          if (t) t.color = sw.dataset.trColor;
        });
      });
    });

    container.querySelector('#trColorCustom').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (t) t.color = e.target.value;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trBadgeOn').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.badge) t.badge = { enabled: true, text: d.meta.routeNumber || '41', w: 46, h: 48 };
        t.badge.enabled = e.target.checked;
        if (e.target.checked && !t.badge.text) t.badge.text = d.meta.routeNumber || '41';
      });
    });

    container.querySelector('#trBadgeText').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.badge) t.badge = { enabled: true, text: '', w: 46, h: 48 };
        t.badge.text = e.target.value;
        if (e.target.value) t.badge.enabled = true;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trBadgeY').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t || !t.badge) return;
        if (e.target.value === '') delete t.badge.y;
        else t.badge.y = fromMm(e.target.value, 760);
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trFrom').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        t.fromStationId = e.target.value;
        clearTripEndpointOverrides(t);
      });
    });

    container.querySelector('#trTo').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        t.toStationId = e.target.value;
        clearTripEndpointOverrides(t);
      });
    });

    container.querySelector('#trXStart').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        const nextX = fromMm(e.target.value, t.xStart);
        const dx = nextX - t.xStart;
        t.xStart = nextX;
        shiftTripX(t, dx, 0);
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trXEnd').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        const nextX = fromMm(e.target.value, t.xEnd);
        const dx = nextX - t.xEnd;
        t.xEnd = nextX;
        shiftTripX(t, 0, dx);
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trZigzagOn').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (e.target.checked) {
          t.vTurn = { enabled: false };
          t.zigzag = {
            enabled: true,
            yTop: 770,
            yBottom: 860,
            mid1X: t.xStart + 12,
            mid2X: t.xStart + 40,
            seg2StartDx: 1,
            seg3StartDx: 3,
          };
        } else if (t.zigzag) {
          t.zigzag.enabled = false;
        }
      });
    });

    container.querySelector('#trVTurnOn').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (e.target.checked) {
          t.zigzag = { enabled: false };
          const midSt = p.stations[Math.floor(p.stations.length / 2)] || p.stations[0];
          t.vTurn = {
            enabled: true,
            viaStationId: midSt?.id || '',
            xMid: Math.round((t.xStart + t.xEnd) / 2),
          };
        } else if (t.vTurn) {
          t.vTurn.enabled = false;
        }
      });
    });

    const zigTop = container.querySelector('#trZigTop');
    if (zigTop) {
      zigTop.addEventListener('input', (e) => {
        store.mutate((d, p) => { const t = getTrip(p); if (t?.zigzag) t.zigzag.yTop = fromMm(e.target.value, 770); }, { recordUndo: false, reason: 'live' });
      });
      container.querySelector('#trZigBot').addEventListener('input', (e) => {
        store.mutate((d, p) => { const t = getTrip(p); if (t?.zigzag) t.zigzag.yBottom = fromMm(e.target.value, 860); }, { recordUndo: false, reason: 'live' });
      });
      container.querySelector('#trZigDx').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const t = getTrip(p);
          if (t?.zigzag) {
            const w = fromMm(e.target.value, 28);
            const m1 = t.zigzag.mid1X ?? t.xStart + 10;
            t.zigzag.mid1X = m1;
            t.zigzag.mid2X = m1 + w;
          }
        }, { recordUndo: false, reason: 'live' });
      });
    }

    const vVia = container.querySelector('#trVTurnVia');
    if (vVia) {
      vVia.addEventListener('change', (e) => {
        store.mutate((d, p) => {
          const t = getTrip(p);
          if (t?.vTurn) {
            t.vTurn.viaStationId = e.target.value;
            delete t.vTurn.yMid;
          }
        }, { reason: 'live' });
      });
      container.querySelector('#trVTurnX').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const t = getTrip(p);
          if (t?.vTurn) t.vTurn.xMid = fromMm(e.target.value, (t.xStart + t.xEnd) / 2);
        }, { recordUndo: false, reason: 'live' });
      });
    }

    container.querySelector('#trDepText').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        t.departure.text = e.target.value;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trArrText').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.arrival) t.arrival = {};
        t.arrival.text = e.target.value;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trDepHighlight').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        t.departure.highlight = e.target.checked;
      }, { reason: 'live' });
    });

    container.querySelector('#trDepRedBorder').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        t.departure.redBorder = e.target.checked;
      }, { reason: 'live' });
    });

    container.querySelector('#trDepLabel').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        if (typeof t.departure.label === 'object' && t.departure.label !== null) {
          t.departure.label.text = e.target.value;
        } else {
          t.departure.label = e.target.value;
        }
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#trTriDir').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        if (!t.departure.triangle) t.departure.triangle = { dir: 'none', text: '2' };
        const val = e.target.value;
        if (val === 'none') {
          t.departure.triangle.dir = 'none';
        } else {
          const [dir, color] = val.split('-');
          t.departure.triangle.dir = dir;
          t.departure.triangle.color = color || 'red';
          delete t.departure.triangle.stroke;
        }
        delete t.departure.triangle.x;
        delete t.departure.triangle.y;
      }, { reason: 'live' });
    });

    container.querySelector('#trTriText').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.departure) t.departure = {};
        if (!t.departure.triangle) t.departure.triangle = { dir: 'up', text: '2' };
        t.departure.triangle.text = e.target.value;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#btnAddPassing').addEventListener('click', () => {
      store.mutate((d, p) => {
        const t = getTrip(p);
        if (!t) return;
        if (!t.passing) t.passing = [];
        const used = new Set(t.passing.map((x) => x.stationId));
        const cand = p.stations.find((s) => s.id !== t.fromStationId && s.id !== t.toStationId && !used.has(s.id)) || p.stations[0];
        t.passing.push({
          id: genId('pass'),
          stationId: cand?.id || '',
          text: '00',
          side: 'right',
        });
      });
    });

    container.querySelectorAll('[data-pass-idx]').forEach((row) => {
      const idx = parseInt(row.dataset.passIdx, 10);
      row.querySelectorAll('[data-pass-field]').forEach((el) => {
        const field = el.dataset.passField;
        const evt = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(evt, () => {
          store.mutate((d, p) => {
            const t = getTrip(p);
            const ps = t?.passing?.[idx];
            if (!ps) return;
            ps[field] = el.value;
            if (field === 'stationId' || field === 'side') {
              delete ps.x;
              delete ps.y;
            }
          }, { recordUndo: false, reason: 'live' });
        });
      });
    });

    container.querySelectorAll('[data-pass-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.passDel, 10);
        store.mutate((d, p) => {
          const t = getTrip(p);
          if (t?.passing) t.passing.splice(idx, 1);
        });
      });
    });
  }

  // =========================================================================
  // TAB 4: 折返し（丸・三角＋前後便からの補助計算）
  // =========================================================================
  function renderTurnaroundsTab() {
    const page = store.getPage();
    const list = page.turnarounds || [];
    const trips = page.trips || [];
    const selTaId = store.getSelectedTurnaroundId();

    const styleSymbol = (st) => {
      if (st === 'tri-up-red' || st === 'tri-up-black') return '△';
      if (st === 'tri-down-red' || st === 'tri-down-black') return '▽';
      return '○';
    };

    const tripOptions = (selectedId) =>
      `<option value="">(指定なし)</option>` +
      trips
        .map((tr, idx) => `<option value="${esc(tr.id)}" ${tr.id === selectedId ? 'selected' : ''}>${esc(tripChipLabel(tr, idx))}</option>`)
        .join('');

    container.innerHTML = `
      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">折返し表記 (${list.length})</span>
          <button type="button" class="btn-xs" id="btnAddTurn">+ 追加</button>
        </div>
        <div class="list-stack">
          ${list
            .map((ta, idx) => {
              const sk = resolveTurnaroundStyle(ta);
              const sym = styleSymbol(sk);
              const isTri = sk.startsWith('tri-');
              return `
            <div class="item-box ${ta.id === selTaId ? 'selected' : ''}" data-ta-idx="${idx}">
              <div class="item-head">
                <span class="item-title">#${idx + 1} ${sym}${esc(ta.text || '--')}</span>
                <button type="button" class="btn-xs btn-danger" data-ta-del="${idx}">×</button>
              </div>
              <div class="grid-2">
                <div class="field">
                  <label>折返し時分 (任意入力可)</label>
                  <div class="input-row">
                    <input class="field-input" data-ta-field="text" value="${esc(ta.text || '')}">
                    <button type="button" class="btn-xs" data-ta-calc="${idx}" title="次便発 − 前便着">算出</button>
                  </div>
                </div>
                <div class="field">
                  <label>形状・色</label>
                  <select class="field-select" data-ta-field="style">
                    <option value="circle-white" ${sk === 'circle-white' ? 'selected' : ''}>○ 白丸 (黒枠)</option>
                    <option value="circle-yellow" ${sk === 'circle-yellow' ? 'selected' : ''}>○ 黄丸 (長時間休憩)</option>
                    <option value="tri-up-red" ${sk === 'tri-up-red' ? 'selected' : ''}>△ 上向き三角 (赤枠)</option>
                    <option value="tri-down-red" ${sk === 'tri-down-red' ? 'selected' : ''}>▽ 下向き三角 (赤枠)</option>
                    <option value="tri-up-black" ${sk === 'tri-up-black' ? 'selected' : ''}>△ 上向き三角 (黒枠)</option>
                    <option value="tri-down-black" ${sk === 'tri-down-black' ? 'selected' : ''}>▽ 下向き三角 (黒枠)</option>
                  </select>
                </div>
              </div>
              <div class="grid-2">
                <div class="field">
                  <label>前便 (着)</label>
                  <select class="field-select" data-ta-field="fromTripId">${tripOptions(ta.fromTripId)}</select>
                </div>
                <div class="field">
                  <label>次便 (発)</label>
                  <select class="field-select" data-ta-field="toTripId">${tripOptions(ta.toTripId)}</select>
                </div>
              </div>
              <div class="grid-3">
                <div class="field">
                  <label>X (mm)</label>
                  <input class="field-input" type="number" step="0.5" data-ta-field="xMm" value="${toMm(ta.x)}">
                </div>
                <div class="field">
                  <label>Y (mm)</label>
                  <input class="field-input" type="number" step="0.5" data-ta-field="yMm" value="${toMm(ta.y)}">
                </div>
                <div class="field">
                  <label>${isTri ? 'サイズ (mm)' : '半径 (mm)'}</label>
                  <input class="field-input" type="number" step="0.5" data-ta-field="rMm" value="${toMm(ta.r ?? (isTri ? 22 : 25))}">
                </div>
              </div>
              <div class="inline-opts" style="margin-top:4px;">
                <label class="chk"><input type="checkbox" data-ta-field="deductTri" ${ta.deductTri !== false && !isTri ? 'checked' : ''}>算出時に次便△分を控除</label>
              </div>
            </div>
          `;
            })
            .join('')}
        </div>
      </div>
    `;

    container.querySelector('#btnAddTurn').addEventListener('click', () => {
      const newId = genId('ta');
      store.mutate((d, p) => {
        const t1 = p.trips[Math.max(0, p.trips.length - 2)];
        const t2 = p.trips[p.trips.length - 1];
        const x = t1 && t2 && t1 !== t2 ? Math.round((t1.xEnd + t2.xStart) / 2) : 700;
        const stMap = new Map(p.stations.map((s) => [s.id, s]));
        const y = t1 ? (stMap.get(t1.toStationId)?.y ?? 930) : 930;
        p.turnarounds.push({
          id: newId,
          text: '15',
          x,
          y,
          r: 25,
          style: 'circle-white',
          deductTri: true,
          fromTripId: t1?.id || '',
          toTripId: t2 && t2 !== t1 ? t2.id : '',
        });
      });
      store.setSelectedTurnaroundId(newId);
    });

    container.querySelectorAll('[data-ta-idx]').forEach((box) => {
      const idx = parseInt(box.dataset.taIdx, 10);
      const head = box.querySelector('.item-head');
      if (head) {
        head.style.cursor = 'pointer';
        head.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const ta = store.getPage().turnarounds[idx];
          if (ta) store.setSelectedTurnaroundId(ta.id);
        });
      }
      box.querySelectorAll('[data-ta-field]').forEach((el) => {
        const field = el.dataset.taField;
        const evt = el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input';
        el.addEventListener(evt, () => {
          const needRerender = field === 'style';
          store.mutate(
            (d, p) => {
              const ta = p.turnarounds[idx];
              if (!ta) return;
              if (field === 'text') {
                ta.text = el.value;
                const h = box.querySelector('.item-title');
                if (h) h.textContent = `#${idx + 1} ${styleSymbol(resolveTurnaroundStyle(ta))}${el.value || '--'}`;
              } else if (field === 'style') {
                ta.style = el.value;
                delete ta.fill;
                delete ta.stroke;
                delete ta.textColor;
                if (el.value.startsWith('tri-')) {
                  ta.r = 22;
                  ta.deductTri = false;
                } else if (el.value === 'circle-yellow') {
                  ta.r = 36;
                } else {
                  ta.r = 25;
                }
              } else if (field === 'fromTripId' || field === 'toTripId') {
                ta[field] = el.value;
              } else if (field === 'deductTri') {
                ta.deductTri = el.checked;
              } else if (field === 'xMm') {
                ta.x = fromMm(el.value, ta.x);
              } else if (field === 'yMm') {
                ta.y = fromMm(el.value, ta.y);
              } else if (field === 'rMm') {
                ta.r = fromMm(el.value, 25);
                delete ta.size;
                delete ta.dy;
              }
            },
            { recordUndo: needRerender, reason: needRerender ? 'doc' : 'live' }
          );
        });
      });
    });

    container.querySelectorAll('[data-ta-calc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.taCalc, 10);
        store.mutate((d, p) => {
          const ta = p.turnarounds[idx];
          if (!ta) return;
          const tFrom = p.trips.find((t) => t.id === ta.fromTripId);
          const tTo = p.trips.find((t) => t.id === ta.toTripId);
          if (!tFrom || !tTo) return;
          const arrStr = tFrom.arrival?.text;
          const depStr = tTo.departure?.text;
          const tri = tTo.departure?.triangle;
          const useDeduct = ta.deductTri !== false && !resolveTurnaroundStyle(ta).startsWith('tri-');
          const deduct = useDeduct && tri && tri.dir && tri.dir !== 'none' ? parseInt(tri.text || '0', 10) || 0 : 0;
          const mins = calcTurnaroundMinutes(arrStr, depStr, deduct);
          if (mins !== null) ta.text = String(mins);
        });
      });
    });

    container.querySelectorAll('[data-ta-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.taDel, 10);
        store.mutate((d, p) => {
          p.turnarounds.splice(idx, 1);
        });
      });
    });
  }

  // =========================================================================
  // TAB 5: 図形（テキストボックス・縦帯・2分割枠・丸記号・自由文字）
  // =========================================================================
  function boxChipLabel(box, idx) {
    let raw = '';
    if (box.shape === 'split' || box.innerRect) {
      const l = box.leftText ?? box.lines?.[0]?.text ?? '';
      const r = box.rightText ?? box.lines?.[1]?.text ?? '';
      raw = `[${l}]${r}`;
    } else if (box.lines) {
      raw = box.lines.map((ln) => ln.text).join('/');
    } else {
      raw = String(box.text || '').replace(/\n/g, '/');
    }
    const trimmed = raw.length > 8 ? raw.slice(0, 8) + '…' : raw || '(無題)';
    return `${idx + 1}: ${trimmed}`;
  }

  function resolveBoxShapeKey(box) {
    if (box.shape === 'circle') return 'circle';
    if (box.shape === 'text') return 'text';
    if (box.shape === 'split' || box.innerRect) return 'split';
    return box.vertical ? 'rect-vertical' : 'rect';
  }

  function renderBoxesTab() {
    const page = store.getPage();
    const boxes = page.boxes || [];
    const selId = store.getSelectedBoxId();
    const selIdx = boxes.findIndex((b) => b.id === selId);
    const box = selIdx >= 0 ? boxes[selIdx] : null;

    container.innerHTML = `
      <div class="sec">
        <div class="sec-head">
          <span class="sec-title">図形を挿入 (実物ベース)</span>
        </div>
        <div class="preset-btn-grid">
          ${BOX_PRESET_BUTTONS.map(
            (pb) => `<button type="button" class="btn-xs" data-add-box="${pb.key}">${esc(pb.label)}</button>`
          ).join('')}
        </div>
        <div class="sec-head" style="margin-top:8px;">
          <span class="sec-title">配置済み (${boxes.length})</span>
          <div class="item-actions">
            <button type="button" class="btn-xs" id="btnBoxBack" ${!box || selIdx <= 0 ? 'disabled' : ''} title="背面へ">背面</button>
            <button type="button" class="btn-xs" id="btnBoxFront" ${!box || selIdx >= boxes.length - 1 ? 'disabled' : ''} title="前面へ">前面</button>
            <button type="button" class="btn-xs" id="btnBoxDup" ${!box ? 'disabled' : ''}>複製</button>
            <button type="button" class="btn-xs btn-danger" id="btnBoxDel" ${!box ? 'disabled' : ''}>削除</button>
          </div>
        </div>
        <div class="trip-list-bar">
          ${boxes
            .map(
              (b, idx) =>
                `<button type="button" class="trip-chip ${b.id === selId ? 'active' : ''}" data-sel-box="${esc(b.id)}">${esc(boxChipLabel(b, idx))}</button>`
            )
            .join('')}
        </div>
      </div>
      ${box ? renderBoxFormHtml(box) : '<div class="sec"><span class="code-preview">上のボタンからテキストボックス・図形を挿入してください。</span></div>'}
    `;

    container.querySelectorAll('[data-add-box]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = createAnnotationPreset(btn.dataset.addBox);
        store.mutate((d, p) => {
          p.boxes.push(next);
        });
        store.setSelectedBoxId(next.id);
      });
    });

    container.querySelectorAll('[data-sel-box]').forEach((btn) => {
      btn.addEventListener('click', () => store.setSelectedBoxId(btn.dataset.selBox));
    });

    container.querySelector('#btnBoxBack').addEventListener('click', () => {
      if (!box || selIdx <= 0) return;
      store.mutate((d, p) => {
        [p.boxes[selIdx - 1], p.boxes[selIdx]] = [p.boxes[selIdx], p.boxes[selIdx - 1]];
      });
    });

    container.querySelector('#btnBoxFront').addEventListener('click', () => {
      if (!box || selIdx >= boxes.length - 1) return;
      store.mutate((d, p) => {
        [p.boxes[selIdx], p.boxes[selIdx + 1]] = [p.boxes[selIdx + 1], p.boxes[selIdx]];
      });
    });

    container.querySelector('#btnBoxDup').addEventListener('click', () => {
      if (!box) return;
      const newId = genId('box');
      store.mutate((d, p) => {
        const copy = deepClone(box);
        copy.id = newId;
        copy.x = Math.min(1320, (copy.x ?? 600) + 40);
        copy.y = Math.min(960, (copy.y ?? 300) + 40);
        if (copy.yStart !== undefined) copy.yStart += 40;
        if (copy.innerRect) {
          copy.innerRect.x += 40;
          copy.innerRect.y += 40;
        }
        if (copy.lines) {
          copy.lines.forEach((ln) => {
            if (ln.x !== undefined) ln.x += 40;
            if (ln.y !== undefined) ln.y += 40;
          });
        }
        p.boxes.push(copy);
      });
      store.setSelectedBoxId(newId);
    });

    container.querySelector('#btnBoxDel').addEventListener('click', () => {
      if (!box) return;
      store.mutate((d, p) => {
        const idx = p.boxes.findIndex((b) => b.id === box.id);
        if (idx >= 0) p.boxes.splice(idx, 1);
      });
    });

    if (box) bindBoxFormEvents(box);
  }

  function renderBoxFormHtml(box) {
    const sk = resolveBoxShapeKey(box);
    const isSplit = sk === 'split';
    const isCircle = sk === 'circle';
    const isTextOnly = sk === 'text';

    const bgVal = box.bg && box.bg !== 'none' ? box.bg : '#f7ea18';
    const bgNone = !box.bg || box.bg === 'none';
    const borderVal = box.border && box.border !== 'none' ? box.border : '#22262a';
    const borderNone = !box.border || box.border === 'none';
    const textVal = box.color || '#111417';
    const textContent = box.lines ? box.lines.map((ln) => ln.text).join('\n') : box.text || '';
    const leftText = box.leftText ?? box.lines?.[0]?.text ?? '';
    const rightText = box.rightText ?? box.lines?.[1]?.text ?? '';

    return `
      <div class="sec">
        <div class="sec-head"><span class="sec-title">形状・テキスト</span></div>
        <div class="field">
          <label>図形タイプ</label>
          <select class="field-select" id="bxShape">
            <option value="rect" ${sk === 'rect' ? 'selected' : ''}>矩形ボックス (横書き)</option>
            <option value="rect-vertical" ${sk === 'rect-vertical' ? 'selected' : ''}>縦帯ボックス (縦書き)</option>
            <option value="split" ${sk === 'split' ? 'selected' : ''}>2分割コード枠 ([左] 右)</option>
            <option value="circle" ${sk === 'circle' ? 'selected' : ''}>丸枠スタンプ (食・注等)</option>
            <option value="text" ${sk === 'text' ? 'selected' : ''}>枠なし自由文字</option>
          </select>
        </div>

        ${
          isSplit
            ? `<div class="grid-2">
                 <div class="field"><label>左テキスト</label><input class="field-input" id="bxLeftText" value="${esc(leftText)}"></div>
                 <div class="field"><label>右テキスト</label><input class="field-input" id="bxRightText" value="${esc(rightText)}"></div>
               </div>
               <div class="inline-opts" style="margin-bottom:8px;">
                 <label class="chk"><input type="checkbox" id="bxInnerBox" ${box.innerBox !== false ? 'checked' : ''}>左セル内枠 ([213]型)</label>
               </div>`
            : `<div class="field">
                 <label>テキスト (改行で複数行)</label>
                 <textarea class="field-textarea" id="bxText">${esc(textContent)}</textarea>
               </div>`
        }

        <div class="grid-3">
          <div class="field">
            <label>文字サイズ</label>
            <input class="field-input" type="number" step="1" id="bxSize" value="${box.size ?? 27}">
          </div>
          <div class="field">
            <label>字間</label>
            <input class="field-input" type="number" step="0.5" id="bxSpacing" value="${box.letterSpacing ?? 0}">
          </div>
          <div class="field">
            <label>横幅比</label>
            <input class="field-input" type="number" step="0.02" id="bxScaleX" value="${box.scaleX ?? 1.0}">
          </div>
        </div>
      </div>

      <div class="sec">
        <div class="sec-head"><span class="sec-title">背景色・フチ色・文字色</span></div>

        ${
          !isTextOnly
            ? `<div class="field">
                 <label>背景色 <label class="chk"><input type="checkbox" id="bxBgNone" ${bgNone ? 'checked' : ''}>透明</label></label>
                 <div class="color-swatches">
                   ${BG_SWATCHES.map(
                     (sw) =>
                       `<button type="button" class="swatch ${!bgNone && bgVal.toLowerCase() === sw.value ? 'active' : ''}" style="background:${sw.value}" data-bx-bg="${sw.value}" title="${sw.label}"></button>`
                   ).join('')}
                   <input type="color" id="bxBgCustom" value="${esc(bgVal)}" style="width:28px;height:26px;padding:0;border:1px solid #111;">
                 </div>
               </div>

               <div class="grid-2">
                 <div class="field">
                   <label>フチ色 <label class="chk"><input type="checkbox" id="bxBorderNone" ${borderNone ? 'checked' : ''}>なし</label></label>
                   <div class="color-swatches">
                     ${BORDER_SWATCHES.map(
                       (sw) =>
                         `<button type="button" class="swatch ${!borderNone && borderVal.toLowerCase() === sw.value ? 'active' : ''}" style="background:${sw.value}" data-bx-border="${sw.value}" title="${sw.label}"></button>`
                     ).join('')}
                     <input type="color" id="bxBorderCustom" value="${esc(borderVal)}" style="width:28px;height:26px;padding:0;border:1px solid #111;">
                   </div>
                 </div>
                 <div class="field">
                   <label>フチ太さ</label>
                   <input class="field-input" type="number" step="0.2" min="0.4" max="8" id="bxBorderW" value="${box.borderWidth ?? 1.8}">
                 </div>
               </div>`
            : ''
        }

        <div class="grid-2">
          <div class="field">
            <label>文字色</label>
            <div class="color-swatches">
              ${TEXT_SWATCHES.map(
                (sw) =>
                  `<button type="button" class="swatch ${textVal.toLowerCase() === sw.value ? 'active' : ''}" style="background:${sw.value}" data-bx-color="${sw.value}" title="${sw.label}"></button>`
              ).join('')}
              <input type="color" id="bxColorCustom" value="${esc(textVal)}" style="width:28px;height:26px;padding:0;border:1px solid #111;">
            </div>
          </div>
          <div class="field">
            <label>太さ</label>
            <label class="chk" style="height:26px;"><input type="checkbox" id="bxBold" ${(box.weight ?? 400) >= 700 ? 'checked' : ''}>太字</label>
          </div>
        </div>
      </div>

      <div class="sec">
        <div class="sec-head"><span class="sec-title">位置・寸法 (mm)</span></div>
        ${
          isCircle
            ? `<div class="grid-3">
                 <div class="field"><label>中心X</label><input class="field-input" type="number" step="0.5" id="bxX" value="${toMm(box.x)}"></div>
                 <div class="field"><label>中心Y</label><input class="field-input" type="number" step="0.5" id="bxY" value="${toMm(box.y)}"></div>
                 <div class="field"><label>半径R</label><input class="field-input" type="number" step="0.5" id="bxR" value="${toMm(box.r ?? 24)}"></div>
               </div>`
            : isTextOnly
              ? `<div class="grid-2">
                   <div class="field"><label>X</label><input class="field-input" type="number" step="0.5" id="bxX" value="${toMm(box.x)}"></div>
                   <div class="field"><label>Y</label><input class="field-input" type="number" step="0.5" id="bxY" value="${toMm(box.y)}"></div>
                 </div>`
              : `<div class="grid-2">
                   <div class="field"><label>左端X</label><input class="field-input" type="number" step="0.5" id="bxX" value="${toMm(box.x)}"></div>
                   <div class="field"><label>上端Y</label><input class="field-input" type="number" step="0.5" id="bxY" value="${toMm(box.y)}"></div>
                 </div>
                 <div class="grid-2">
                   <div class="field"><label>幅W</label><input class="field-input" type="number" step="0.5" id="bxW" value="${toMm(box.w ?? 140)}"></div>
                   <div class="field"><label>高さH</label><input class="field-input" type="number" step="0.5" id="bxH" value="${toMm(box.h ?? 44)}"></div>
                 </div>`
        }
      </div>
    `;
  }

  function bindBoxFormEvents(boxRef) {
    const getBox = (p) => (p.boxes || []).find((b) => b.id === boxRef.id);

    container.querySelector('#bxShape').addEventListener('change', (e) => {
      const val = e.target.value;
      store.mutate((d, p) => {
        const b = getBox(p);
        if (!b) return;
        const curText = b.lines ? b.lines.map((l) => l.text).join('\n') : b.text || b.leftText || '';
        delete b.lines;
        delete b.innerRect;
        delete b.yStart;
        delete b.dy;
        if (val === 'rect') {
          b.shape = 'rect';
          b.vertical = false;
          b.text = curText;
          b.w = b.w ?? 150;
          b.h = b.h ?? 44;
        } else if (val === 'rect-vertical') {
          b.shape = 'rect';
          b.vertical = true;
          b.text = curText.replace(/\n/g, '');
          b.w = Math.min(b.w ?? 48, 60);
          b.h = Math.max(b.h ?? 130, 110);
        } else if (val === 'split') {
          b.shape = 'split';
          b.vertical = false;
          b.leftText = (b.leftText ?? curText.slice(0, 3)) || '213';
          b.rightText = b.rightText ?? '00';
          b.w = b.w ?? 136;
          b.h = b.h ?? 51;
          b.innerBox = true;
        } else if (val === 'circle') {
          b.shape = 'circle';
          b.vertical = false;
          b.text = curText.slice(0, 2) || '食';
          b.r = b.r ?? 24;
          if (!b.border || b.border === 'none') b.border = '#cf2e2e';
        } else if (val === 'text') {
          b.shape = 'text';
          b.vertical = false;
          b.text = curText;
        }
      });
    });

    const bxText = container.querySelector('#bxText');
    if (bxText) {
      bxText.addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.text = e.target.value;
          delete b.lines;
          delete b.yStart;
        }, { recordUndo: false, reason: 'live' });
      });
    }

    const bxLeft = container.querySelector('#bxLeftText');
    if (bxLeft) {
      bxLeft.addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.shape = 'split';
          b.leftText = e.target.value;
          b.rightText = b.rightText ?? b.lines?.[1]?.text ?? '';
          delete b.innerRect;
          delete b.lines;
        }, { recordUndo: false, reason: 'live' });
      });
      container.querySelector('#bxRightText').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.shape = 'split';
          b.leftText = b.leftText ?? b.lines?.[0]?.text ?? '';
          b.rightText = e.target.value;
          delete b.innerRect;
          delete b.lines;
        }, { recordUndo: false, reason: 'live' });
      });
      container.querySelector('#bxInnerBox').addEventListener('change', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.shape = 'split';
          b.leftText = b.leftText ?? b.lines?.[0]?.text ?? '';
          b.rightText = b.rightText ?? b.lines?.[1]?.text ?? '';
          delete b.innerRect;
          delete b.lines;
          b.innerBox = e.target.checked;
        }, { reason: 'live' });
      });
    }

    container.querySelector('#bxSize').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        const v = parseFloat(e.target.value);
        if (b && Number.isFinite(v)) {
          b.size = v;
          delete b.dy;
          if (b.lines) b.lines.forEach((ln) => (ln.size = v));
        }
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#bxSpacing').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        const v = parseFloat(e.target.value);
        if (b && Number.isFinite(v)) b.letterSpacing = v;
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#bxScaleX').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        const v = parseFloat(e.target.value);
        if (b && Number.isFinite(v) && v > 0.2) b.scaleX = v;
      }, { recordUndo: false, reason: 'live' });
    });

    const bgNone = container.querySelector('#bxBgNone');
    if (bgNone) {
      bgNone.addEventListener('change', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.bg = e.target.checked ? 'none' : container.querySelector('#bxBgCustom').value || '#f7ea18';
        });
      });
      container.querySelectorAll('[data-bx-bg]').forEach((sw) => {
        sw.addEventListener('click', () => {
          store.mutate((d, p) => {
            const b = getBox(p);
            if (b) b.bg = sw.dataset.bxBg;
          });
        });
      });
      container.querySelector('#bxBgCustom').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (b) b.bg = e.target.value;
        }, { recordUndo: false, reason: 'live' });
        bgNone.checked = false;
      });
    }

    const bdNone = container.querySelector('#bxBorderNone');
    if (bdNone) {
      bdNone.addEventListener('change', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.border = e.target.checked ? 'none' : container.querySelector('#bxBorderCustom').value || '#22262a';
        });
      });
      container.querySelectorAll('[data-bx-border]').forEach((sw) => {
        sw.addEventListener('click', () => {
          store.mutate((d, p) => {
            const b = getBox(p);
            if (b) b.border = sw.dataset.bxBorder;
          });
        });
      });
      container.querySelector('#bxBorderCustom').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (b) b.border = e.target.value;
        }, { recordUndo: false, reason: 'live' });
        bdNone.checked = false;
      });
      container.querySelector('#bxBorderW').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          const v = parseFloat(e.target.value);
          if (b && Number.isFinite(v)) b.borderWidth = v;
        }, { recordUndo: false, reason: 'live' });
      });
    }

    container.querySelectorAll('[data-bx-color]').forEach((sw) => {
      sw.addEventListener('click', () => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.color = sw.dataset.bxColor;
          if (b.lines) b.lines.forEach((ln) => (ln.color = b.color));
        });
      });
    });

    container.querySelector('#bxColorCustom').addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        if (!b) return;
        b.color = e.target.value;
        if (b.lines) b.lines.forEach((ln) => (ln.color = b.color));
      }, { recordUndo: false, reason: 'live' });
    });

    container.querySelector('#bxBold').addEventListener('change', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        if (!b) return;
        b.weight = e.target.checked ? 700 : 400;
        if (b.lines) b.lines.forEach((ln) => (ln.weight = b.weight));
      }, { reason: 'live' });
    });

    const bxX = container.querySelector('#bxX');
    const bxY = container.querySelector('#bxY');
    bxX.addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        if (!b) return;
        const nx = fromMm(e.target.value, b.x);
        const dx = nx - (b.x ?? 0);
        b.x = nx;
        if (b.innerRect) b.innerRect.x += dx;
        if (b.lines) b.lines.forEach((ln) => { if (ln.x !== undefined) ln.x += dx; });
      }, { recordUndo: false, reason: 'live' });
    });
    bxY.addEventListener('input', (e) => {
      store.mutate((d, p) => {
        const b = getBox(p);
        if (!b) return;
        const ny = fromMm(e.target.value, b.y);
        const dy = ny - (b.y ?? 0);
        b.y = ny;
        if (b.yStart !== undefined) b.yStart += dy;
        if (b.innerRect) b.innerRect.y += dy;
        if (b.lines) b.lines.forEach((ln) => { if (ln.y !== undefined) ln.y += dy; });
      }, { recordUndo: false, reason: 'live' });
    });

    const bxW = container.querySelector('#bxW');
    if (bxW) {
      bxW.addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.w = Math.max(20, fromMm(e.target.value, b.w ?? 140));
          if (b.innerRect) {
            b.shape = 'split';
            b.leftText = b.leftText ?? b.lines?.[0]?.text ?? '';
            b.rightText = b.rightText ?? b.lines?.[1]?.text ?? '';
            delete b.innerRect;
            delete b.lines;
          }
        }, { recordUndo: false, reason: 'live' });
      });
      container.querySelector('#bxH').addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (!b) return;
          b.h = Math.max(20, fromMm(e.target.value, b.h ?? 44));
          delete b.yStart;
          if (b.innerRect) {
            b.shape = 'split';
            b.leftText = b.leftText ?? b.lines?.[0]?.text ?? '';
            b.rightText = b.rightText ?? b.lines?.[1]?.text ?? '';
            delete b.innerRect;
            delete b.lines;
          }
        }, { recordUndo: false, reason: 'live' });
      });
    }

    const bxR = container.querySelector('#bxR');
    if (bxR) {
      bxR.addEventListener('input', (e) => {
        store.mutate((d, p) => {
          const b = getBox(p);
          if (b) b.r = Math.max(10, fromMm(e.target.value, b.r ?? 24));
        }, { recordUndo: false, reason: 'live' });
      });
    }
  }

  return { render };
}
