/**
 * 横浜市営バス（港北ベース）行路表ドキュメント v2 スキーマ・補助計算・ファクトリ
 */

export const SCHEMA_VERSION = 2;

export const DEFAULT_FRAME = {
  x: 50,
  y: 30,
  w: 1380,
  h: 990,
  headerLine1Y: 154,
  headerLine2Y: 160,
  stationDividerX: 215.5,
};

let uidCounter = 1;
export function genId(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter}`;
}

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * 3〜4桁の時刻表記（例: "530", "1425", "2350", "0010", "14:25"）を 0時からの分へ変換
 */
export function parseTimeToMinutes(raw) {
  if (raw === undefined || raw === null) return null;
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (digits.length < 3 || digits.length > 4) return null;
  const padded = digits.padStart(4, '0');
  const hh = parseInt(padded.slice(0, 2), 10);
  const mm = parseInt(padded.slice(2, 4), 10);
  if (Number.isNaN(hh) || Number.isNaN(mm) || mm >= 60 || hh > 29) return null;
  return hh * 60 + mm;
}

/**
 * 2桁分 or 3〜4桁時刻から「分(0..59)」のみ抽出
 */
export function parseMinutePart(raw) {
  if (raw === undefined || raw === null) return null;
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (digits.length === 0) return null;
  if (digits.length <= 2) {
    const mm = parseInt(digits, 10);
    return mm >= 0 && mm < 60 ? mm : null;
  }
  const mm = parseInt(digits.slice(-2), 10);
  return mm >= 0 && mm < 60 ? mm : null;
}

/**
 * 出勤時刻・退庁時刻から拘束時分を計算（退庁 < 出勤 の場合は翌日扱い）
 */
export function calcRestraintMinutes(clockIn, clockOut) {
  const s = parseTimeToMinutes(clockIn);
  const e = parseTimeToMinutes(clockOut);
  if (s === null || e === null) return null;
  let diff = e - s;
  if (diff < 0) diff += 1440;
  return diff;
}

export const STANDARD_BREAK_THRESHOLD = 360;
export const STANDARD_BREAK_MINUTES = 65;

/**
 * 横浜市交通局企業職員就業規程に基づく標準休憩時分
 * - 拘束360分超: 最大65分（360超〜480以下は45分短縮可）
 * - 拘束360分以下: 0分
 */
export function getStandardBreakMinutes(restraintMinutes) {
  const r = parseInt(String(restraintMinutes ?? ''), 10);
  if (Number.isNaN(r)) return null;
  return r > STANDARD_BREAK_THRESHOLD ? STANDARD_BREAK_MINUTES : 0;
}

/**
 * 拘束時分から休憩時分を引いた労働時間を算出（breakMinutes省略時は360分基準を自動適用）
 */
export function calcWorkMinutesFromRestraint(restraintMinutes, breakMinutes = null) {
  const r = parseInt(String(restraintMinutes ?? ''), 10);
  if (Number.isNaN(r)) return null;
  const brk =
    breakMinutes === null || breakMinutes === undefined ? getStandardBreakMinutes(r) : breakMinutes;
  return Math.max(0, r - brk);
}

/**
 * 8桁管理番号を生成: [曜日1桁][系統3桁][区分2桁][行路番号の数値2桁]
 */
export function generateManagementCode({ dayType, routeNumber, groupCode = '01', runNumber }) {
  const dayDigitMap = { '平': '1', '土': '2', '休': '3' };
  const d = dayDigitMap[dayType] || '1';
  const rDigits = String(routeNumber ?? '').replace(/[^0-9]/g, '').slice(-3).padStart(3, '0');
  const gDigits = String(groupCode ?? '01').replace(/[^0-9]/g, '').slice(-2).padStart(2, '0');
  const runDigits = String(runNumber ?? '').replace(/[^0-9]/g, '').slice(-2).padStart(2, '0');
  return `${d}${rDigits}${gDigits}${runDigits}`;
}

/**
 * 8桁管理番号から5〜6桁目の区分コードを抽出
 */
export function extractGroupCode(code) {
  const digits = String(code ?? '').replace(/[^0-9]/g, '');
  if (digits.length === 8) return digits.slice(4, 6);
  return '01';
}

/**
 * 8桁管理番号のデコード文字列
 */
export function decodeManagementCode(code) {
  const s = String(code ?? '').trim();
  if (!/^\d{8}$/.test(s)) return s || '-';
  const dayMap = { '1': '平日', '2': '土曜', '3': '休日' };
  const day = dayMap[s[0]] || s[0];
  const route = parseInt(s.slice(1, 4), 10);
  const group = s.slice(4, 6);
  const run = parseInt(s.slice(6, 8), 10);
  return `${day} / ${route}系統 / 区分${group} / No.${run}`;
}

/**
 * 前便の着時刻(または着分)と次便の発時刻(または発分)から折返し時分を算出
 * triangleDeduct: 次便に △2 等がある場合その分を控除（デフォルト 0）
 */
export function calcTurnaroundMinutes(arrivalRaw, departureRaw, triangleDeduct = 0) {
  const deduct = parseInt(String(triangleDeduct || 0), 10) || 0;
  const aFull = parseTimeToMinutes(arrivalRaw);
  const dFull = parseTimeToMinutes(departureRaw);

  if (aFull !== null && dFull !== null) {
    let diff = dFull - aFull;
    if (diff < 0) diff += 1440;
    return Math.max(0, diff - deduct);
  }

  // 片方または両方が2桁「分」のみの場合（60分以内の折返しを想定）
  const aMin = parseMinutePart(arrivalRaw);
  const dMin = parseMinutePart(departureRaw);
  if (aMin === null || dMin === null) return null;
  let diff = dMin - aMin;
  if (diff < 0) diff += 60;
  return Math.max(0, diff - deduct);
}

function parseMinuteOnlyStrict(raw) {
  if (raw === undefined || raw === null) return null;
  const digits = String(raw).replace(/[^0-9]/g, '');
  if (!digits || digits.length > 2) return null;
  const mm = parseInt(digits, 10);
  return mm >= 0 && mm < 60 ? mm : null;
}

function advanceToMinute(base, mm, strictGreater = false) {
  let cand = Math.floor(base / 60) * 60 + mm;
  if (strictGreater ? cand <= base : cand < base) cand += 60;
  return cand;
}

/**
 * 全ページの全便（営業＋回送）の走行時分および発車前△/▽時分から乗務時分を算出
 * - 2桁分表記は途中通過分（進行方向順）を辿って時跨ぎ（60分超の便含む）を自動解決
 * - 横浜市営バス実物1/1行路表（港北A6=315, 港北AO34=220, 磯子A43=344）と1分単位で完全一致
 */
export function calcDrivingMinutes(doc, { includeTriangles = true } = {}) {
  let curClock = parseTimeToMinutes(doc?.meta?.clockIn);
  let runMinutes = 0;
  let triangleMinutes = 0;
  let countedTrips = 0;

  for (const page of doc?.pages || []) {
    const stMap = new Map((page.stations || []).map((s) => [s.id, s]));
    const orderedTrips = [...(page.trips || [])].sort((a, b) => (a.xStart ?? 0) - (b.xStart ?? 0));

    for (const tr of orderedTrips) {
      const dRaw = tr.departure?.text ?? '';
      const aRaw = tr.arrival?.text ?? '';

      let depMin = parseTimeToMinutes(dRaw);
      if (depMin === null) {
        const dM = parseMinuteOnlyStrict(dRaw);
        if (dM !== null) {
          depMin = curClock !== null ? advanceToMinute(curClock, dM, false) : dM;
        } else if (String(dRaw).trim() === '' && curClock !== null) {
          // 発時刻省略の連続回送は前便着時刻から起算
          depMin = curClock;
        }
      } else if (curClock !== null && depMin < curClock - 720) {
        // 日跨ぎ（23時台→0時台）
        depMin += 1440;
      }

      if (depMin !== null) {
        let walk = depMin;
        const fromY = tr.yStart ?? stMap.get(tr.fromStationId)?.y ?? 0;
        const passing = [...(tr.passing || [])].filter(
          (p) => parseMinuteOnlyStrict(p.text) !== null || parseTimeToMinutes(p.text) !== null
        );

        if (tr.vTurn?.enabled) {
          const midY = tr.vTurn.yMid ?? stMap.get(tr.vTurn.viaStationId)?.y ?? 0;
          passing.sort((a, b) => {
            const sa = a.segIndex ?? (a.side === 'right' ? 1 : 0);
            const sb = b.segIndex ?? (b.side === 'right' ? 1 : 0);
            if (sa !== sb) return sa - sb;
            const ya = stMap.get(a.stationId)?.y ?? 0;
            const yb = stMap.get(b.stationId)?.y ?? 0;
            return sa === 0
              ? Math.abs(ya - fromY) - Math.abs(yb - fromY)
              : Math.abs(ya - midY) - Math.abs(yb - midY);
          });
        } else {
          passing.sort((a, b) => {
            const ya = stMap.get(a.stationId)?.y ?? 0;
            const yb = stMap.get(b.stationId)?.y ?? 0;
            return Math.abs(ya - fromY) - Math.abs(yb - fromY);
          });
        }

        for (const p of passing) {
          const pf = parseTimeToMinutes(p.text);
          if (pf !== null) {
            walk = pf < walk - 720 ? pf + 1440 : pf;
          } else {
            const pm = parseMinuteOnlyStrict(p.text);
            if (pm !== null) walk = advanceToMinute(walk, pm, false);
          }
        }

        let arrMin = parseTimeToMinutes(aRaw);
        if (arrMin !== null) {
          if (arrMin < walk - 720 || arrMin < depMin) arrMin += 1440;
        } else {
          const aM = parseMinuteOnlyStrict(aRaw);
          if (aM !== null) {
            arrMin = advanceToMinute(walk, aM, passing.length === 0);
          }
        }

        if (arrMin !== null && arrMin >= depMin) {
          runMinutes += arrMin - depMin;
          curClock = arrMin;
          countedTrips += 1;
        }
      }

      if (tr.departure?.triangle && tr.departure.triangle.dir && tr.departure.triangle.dir !== 'none') {
        const tv = parseInt(String(tr.departure.triangle.text ?? '0'), 10);
        if (!Number.isNaN(tv) && tv > 0) triangleMinutes += tv;
      }
    }

    // 折返しタブ側で追加された三角記号（便側の△/▽と重複しないもの）も集計
    const tripMap = new Map((page.trips || []).map((t) => [t.id, t]));
    for (const ta of page.turnarounds || []) {
      if (String(ta.style || '').startsWith('tri-')) {
        const linked = ta.toTripId ? tripMap.get(ta.toTripId) : null;
        const alreadyHasDepTri =
          linked?.departure?.triangle &&
          linked.departure.triangle.dir &&
          linked.departure.triangle.dir !== 'none';
        if (!alreadyHasDepTri) {
          const tv = parseInt(String(ta.text ?? '0'), 10);
          if (!Number.isNaN(tv) && tv > 0) triangleMinutes += tv;
        }
      }
    }
  }

  return {
    runMinutes,
    triangleMinutes,
    total: includeTriangles ? runMinutes + triangleMinutes : runMinutes,
    countedTrips,
  };
}

/**
 * 空のページを作成（baseStations指定時のみ停留所ラインを継承）
 */
export function createBlankPage(baseStations = null) {
  const stations =
    Array.isArray(baseStations) && baseStations.length > 0
      ? deepClone(baseStations).map((st, idx) => ({
          ...st,
          id: st.id || `st-${idx + 1}`,
        }))
      : [];

  return {
    id: genId('page'),
    stations,
    trips: [],
    turnarounds: [],
    backArrow: { enabled: false, x: 1376, y: 486 },
    boxes: [],
    labels: [],
    handwriting: [],
  };
}

/**
 * 新規作成用のまっさらな行路表ドキュメント
 */
export function createBlankDocument() {
  return {
    version: SCHEMA_VERSION,
    id: genId('doc'),
    name: '新規行路表',
    depot: '',
    frame: { ...DEFAULT_FRAME },
    meta: {
      slogan: '',
      routeNumber: '',
      runNumber: '',
      dayType: '',
      groupCode: '01',
      code: '',
      totalDistance: '',
      workMinutes: '',
      clockIn: '',
      clockOut: '',
      restraintMinutes: '',
      drivingMinutes: '',
      pageOverride: '',
      totalPagesOverride: '',
      estimatedFields: [],
      autoRestraint: true,
      autoDriving: true,
      drivingIncludeTriangle: true,
      effectiveDate: {
        enabled: false,
        text: '',
        position: 'bottom-left',
        x: 72,
        y: 976,
        w: 112,
        h: 35,
        size: 22,
        dy: 7,
        scaleX: 1.0,
        strokeWidth: 1.6,
      },
    },
    pages: [createBlankPage()],
  };
}

/**
 * 読み込んだJSONドキュメントの最低限のバリデーションと補完
 */
export function normalizeDocument(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pages) || raw.pages.length === 0) {
    throw new Error('有効な行路表JSONデータ（pages配列を含むv2形式）ではありません。');
  }
  const doc = deepClone(raw);
  doc.version = SCHEMA_VERSION;
  doc.frame = { ...DEFAULT_FRAME, ...(doc.frame || {}) };
  const isPartialSinglePage =
    doc.pages.length === 1 &&
    doc.meta?.totalPagesOverride &&
    parseInt(String(doc.meta.totalPagesOverride), 10) > 1;
  doc.meta = {
    slogan: '',
    routeNumber: '',
    runNumber: '',
    dayType: '',
    groupCode: extractGroupCode(doc.meta?.code),
    code: '',
    totalDistance: '',
    workMinutes: '',
    clockIn: '',
    clockOut: '',
    restraintMinutes: '',
    drivingMinutes: '',
    pageOverride: '',
    totalPagesOverride: '',
    estimatedFields: [],
    autoRestraint: true,
    autoDriving: !isPartialSinglePage,
    drivingIncludeTriangle: true,
    ...(doc.meta || {}),
  };
  if (!doc.meta.effectiveDate) {
    doc.meta.effectiveDate = { enabled: false, text: '', position: 'top-left', x: 231, y: 178, w: 102, h: 52 };
  }
  doc.pages = doc.pages.map((p, idx) => {
    const boxes = Array.isArray(p.boxes)
      ? p.boxes.map((b, bi) => ({ id: b.id || `box-${idx + 1}-${bi + 1}`, ...b }))
      : [];
    // Migrate legacy page.labels into unified boxes (shape: 'text') while preserving exact rendering
    if (Array.isArray(p.labels) && p.labels.length > 0) {
      p.labels.forEach((lb, li) => {
        boxes.push({
          id: lb.id || `lbl-${idx + 1}-${li + 1}`,
          shape: 'text',
          text: lb.text || '',
          x: lb.x ?? 700,
          y: lb.y ?? 300,
          vertical: !!lb.vertical,
          step: lb.step,
          size: lb.size ?? 30,
          weight: lb.weight ?? 700,
          color: lb.color ?? '#111417',
          scaleX: lb.scaleX ?? 1.0,
          anchor: lb.anchor ?? 'middle',
          letterSpacing: lb.letterSpacing ?? 0,
        });
      });
    }
    return {
      id: p.id || `page-${idx + 1}`,
      stations: Array.isArray(p.stations) ? p.stations : [],
      trips: Array.isArray(p.trips) ? p.trips : [],
      turnarounds: Array.isArray(p.turnarounds) ? p.turnarounds : [],
      backArrow: p.backArrow || { enabled: false, x: 1376, y: 486 },
      boxes,
      labels: [],
      handwriting: Array.isArray(p.handwriting) ? p.handwriting : [],
    };
  });
  return doc;
}

/**
 * 実物資料（28枚）に基づく図中テキストボックス・図形プリセット生成
 */
export function createAnnotationPreset(presetKey) {
  const id = genId('box');
  switch (presetKey) {
    case 'station-yellow':
      return {
        id,
        shape: 'rect',
        text: '経由地名',
        x: 740,
        y: 300,
        w: 150,
        h: 44,
        bg: '#f7ea18',
        border: '#22262a',
        borderWidth: 1.6,
        color: '#111417',
        size: 27,
        weight: 400,
        scaleX: 0.96,
      };
    case 'station-white':
      return {
        id,
        shape: 'rect',
        text: '停留所名',
        x: 740,
        y: 360,
        w: 146,
        h: 44,
        bg: '#ffffff',
        border: '#22262a',
        borderWidth: 1.8,
        color: '#111417',
        size: 27,
        weight: 700,
        scaleX: 1.0,
      };
    case 'band-vertical-warn':
      return {
        id,
        shape: 'rect',
        vertical: true,
        text: '早着注意',
        x: 620,
        y: 740,
        w: 50,
        h: 126,
        bg: '#f7ea18',
        border: 'none',
        borderWidth: 1.6,
        color: '#111417',
        size: 26,
        weight: 700,
        scaleX: 1.0,
      };
    case 'band-vertical-dh':
      return {
        id,
        shape: 'rect',
        vertical: true,
        text: '車庫へ回送',
        x: 920,
        y: 740,
        w: 42,
        h: 185,
        bg: '#ffffff',
        border: '#22262a',
        borderWidth: 1.6,
        color: '#111417',
        size: 24,
        weight: 700,
        scaleX: 0.96,
      };
    case 'split-code':
      return {
        id,
        shape: 'split',
        leftText: '213',
        rightText: '00',
        x: 590,
        y: 660,
        w: 136,
        h: 51,
        bg: '#f7ea18',
        border: '#22262a',
        borderWidth: 1.5,
        color: '#111417',
        size: 31,
        weight: 400,
        scaleX: 1.0,
        splitRatio: 0.56,
        innerBox: true,
      };
    case 'warning-red':
      return {
        id,
        shape: 'rect',
        text: '新羽駅前\n一時停止',
        x: 660,
        y: 185,
        w: 300,
        h: 124,
        bg: 'none',
        border: 'none',
        borderWidth: 2.0,
        color: '#cb3830',
        size: 50,
        weight: 700,
        scaleX: 1.0,
        letterSpacing: 6,
      };
    case 'badge-fill':
      return {
        id,
        shape: 'rect',
        text: '始発',
        x: 240,
        y: 590,
        w: 106,
        h: 42,
        bg: '#4b86c6',
        border: 'none',
        borderWidth: 1.6,
        color: '#ffffff',
        size: 26,
        weight: 700,
        scaleX: 1.0,
        letterSpacing: 4,
      };
    case 'circle-stamp':
      return {
        id,
        shape: 'circle',
        text: '食',
        x: 840,
        y: 720,
        r: 24,
        bg: '#ffffff',
        border: '#cf2e2e',
        borderWidth: 2.4,
        color: '#cf2e2e',
        size: 30,
        weight: 700,
        scaleX: 1.0,
      };
    case 'warning-frame-red':
      return {
        id,
        shape: 'rect',
        text: '一時停止厳守',
        x: 680,
        y: 200,
        w: 220,
        h: 50,
        bg: '#ffffff',
        border: '#cf2e2e',
        borderWidth: 2.6,
        color: '#cf2e2e',
        size: 28,
        weight: 700,
        scaleX: 1.0,
      };
    default:
      return createAnnotationPreset('station-yellow');
  }
}
