/**
 * 港北営業所 41系統 A6（平） 管理番号 10410106 / R7.3.15
 * 2025/07/08（R7.3.15改正後・全面鮮明）と 2025/03/14（ヘッダー全項目）の2枚を統合し欠損ゼロで再現
 * オーバーレイ比較に基づきY座標・各ボックス位置を0.1mm単位で微調整済み
 */
export const kohoku41A6Wkd = {
  id: 'kohoku-41-a6-wkd',
  tabLabel: '41系統 A6',
  dayBadgeClass: 'wkd',
  dayBadgeText: '平',
  title: '横浜市営バス 港北営業所 41系統 A6（平）10410106',
  depot: '港北営業所',
  description:
    'R7.3.15改正版の港北41系統・平日標準ダイヤ（1/1面完結）を、同一の港北A6描画エンジンで再現。全ヘッダー項目が欠損ゼロで確定しており、新羽駅前一時停止・川向町コード枠・38系統荒立廻り（青二重線）・港北車庫へ回送・黄丸78など平日固有要素を網羅しています。',
  note:
    '※2025/07/08撮影写真（R7.3.15版）でクリップ・モニタに隠れていた左上ヘッダー（41系統・平・10410106・総距離66）は、同一行路の2025/03/14撮影写真より補完しています（乗務時分はR7.3.15版の「315」を採用）。',

  frame: {
    x: 50,
    y: 30,
    w: 1380,
    h: 990,
    headerLine1Y: 154,
    headerLine2Y: 160,
    stationDividerX: 215.5,
  },

  meta: {
    slogan: '車内点検の徹底',
    routeNumber: '41',
    runNumber: 'A6',
    dayType: '平',
    code: '10410106',
    totalDistance: 66,
    workMinutes: 405,
    clockIn: '530',
    clockOut: '1320',
    restraintMinutes: '470',
    drivingMinutes: '315',
    page: 1,
    totalPages: 1,
    estimatedFields: [],
    effectiveDate: {
      text: 'R7.3.15',
      x: 72,
      y: 976,
      w: 112,
      h: 35,
      size: 21,
      dy: 7,
      scaleX: 0.9,
      strokeWidth: 1.6,
    },
  },

  stations: [
    // Upper partial tracks (川向町 / 新羽駅 / 大倉山駅)
    {
      y: 402,
      lineType: 'dot',
      segments: [{ x1: 422, x2: 676 }],
    },
    {
      y: 458,
      lineType: 'dash',
      segments: [{ x1: 218, x2: 682 }],
    },
    {
      y: 566,
      lineType: 'dash',
      segments: [{ x1: 218, x2: 682 }],
    },
    // 新横浜駅 (partial track on right half)
    {
      y: 676,
      lineType: 'dot',
      segments: [{ x1: 770, x2: 1425 }],
    },
    // Lower full tracks with left labels (shifted up cleanly above R7.3.15 box)
    {
      label: '港北車庫',
      y: 728,
      labelSize: 29,
      labelScaleX: 0.94,
      labelWeight: 700,
      labelColor: '#c93830',
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '菊名駅',
      y: 784,
      labelSize: 29,
      labelScaleX: 0.94,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '菊名小',
      y: 840,
      labelSize: 29,
      labelScaleX: 0.94,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '宝蔵院前',
      y: 896,
      labelSize: 29,
      labelScaleX: 0.94,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '鶴見西口',
      y: 950,
      labelSize: 29,
      labelScaleX: 0.94,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dot',
      lineStartX: 220,
      lineEndX: 1425,
    },
  ],

  lines: [
    // Trip 1: 41 港北車庫発 551 -> 鶴見西口 26
    {
      kind: 'solid',
      color: '#16181a',
      width: 9.5,
      segments: [{ x1: 271, y1: 728, x2: 292, y2: 950 }],
    },
    // Trip 2: 41 鶴見西口 635 -> 川向町 35
    {
      kind: 'solid',
      color: '#16181a',
      width: 9.5,
      segments: [{ x1: 438, y1: 950, x2: 486, y2: 402 }],
    },
    // Trip 3: 41 川向町 747 -> 鶴見西口 52
    {
      kind: 'solid',
      color: '#16181a',
      width: 9.5,
      segments: [{ x1: 583, y1: 402, x2: 604, y2: 950 }],
    },
    // Trip 4 & 5: 38 荒立廻り (blue double V-shape 905 -> 荒立 -> 37)
    {
      kind: 'double',
      color: '#2d58a8',
      lineWidth: 4.0,
      gap: 9.2,
      segments: [
        { x1: 752, y1: 950, x2: 794, y2: 784 },
        { x1: 794, y1: 784, x2: 866, y2: 950 },
      ],
    },
    // Deadhead 1: 鶴見西口 37 -> 港北車庫 02 (via 港北車庫へ回送)
    {
      kind: 'dotted',
      color: '#16181a',
      width: 5.5,
      dasharray: '5.5 6.5',
      segments: [{ x1: 902, y1: 950, x2: 927, y2: 728 }],
    },
    // Deadhead 2: 港北車庫 1120 -> 新横浜駅 25
    {
      kind: 'dotted',
      color: '#16181a',
      width: 5.5,
      dasharray: '5.5 6.5',
      segments: [{ x1: 1043, y1: 728, x2: 1068, y2: 676 }],
    },
    // Trip 6: 41 新横浜駅 1127 -> 鶴見西口 07
    {
      kind: 'solid',
      color: '#16181a',
      width: 9.5,
      segments: [{ x1: 1128, y1: 676, x2: 1152, y2: 950 }],
    },
    // Trip 7: 41 鶴見西口 1226 -> 新横浜駅 07
    {
      kind: 'solid',
      color: '#16181a',
      width: 9.5,
      segments: [{ x1: 1304, y1: 950, x2: 1326, y2: 676 }],
    },
    // Deadhead 3: 新横浜駅 07 -> 港北車庫 1311
    {
      kind: 'dotted',
      color: '#16181a',
      width: 5.5,
      dasharray: '5.5 6.5',
      segments: [{ x1: 1338, y1: 676, x2: 1372, y2: 728 }],
    },
  ],

  badges: [
    { text: '41', x: 277, y: 786, w: 38, h: 40, size: 28, dy: 10 },
    { text: '41', x: 463, y: 650, w: 38, h: 40, size: 28, dy: 10 },
    { text: '41', x: 593, y: 650, w: 38, h: 40, size: 28, dy: 10 },
    { text: '38', x: 794, y: 772, w: 36, h: 38, size: 26, dy: 9, bg: '#2e415e' },
    { text: '41', x: 1154, y: 718, w: 38, h: 40, size: 28, dy: 10 },
    { text: '41', x: 1315, y: 814, w: 38, h: 40, size: 28, dy: 10 },
  ],

  boxes: [
    // Yellow header code box: 川向町 / □B2359▽
    {
      x: 478,
      y: 244,
      w: 142,
      h: 72,
      bg: '#f7ea18',
      lines: [
        { text: '川向町', y: 272, size: 23, weight: 700, scaleX: 0.94 },
        { text: '□B2359▽', y: 304, size: 21, weight: 700, scaleX: 0.88 },
      ],
    },
    // Station title frames inside diagram
    {
      text: '川向町',
      x: 286,
      y: 358,
      w: 138,
      h: 44,
      bg: '#ffffff',
      border: '#22262a',
      borderWidth: 1.8,
      size: 27,
      weight: 700,
      dy: 10,
    },
    {
      text: '新羽駅',
      x: 256,
      y: 412,
      w: 138,
      h: 44,
      bg: '#ffffff',
      border: '#22262a',
      borderWidth: 1.8,
      size: 27,
      weight: 700,
      dy: 10,
    },
    {
      text: '大倉山駅',
      x: 248,
      y: 520,
      w: 138,
      h: 44,
      bg: '#ffffff',
      border: '#22262a',
      borderWidth: 1.8,
      size: 27,
      weight: 700,
      dy: 10,
    },
    {
      text: '新横浜駅',
      x: 754,
      y: 622,
      w: 158,
      h: 44,
      bg: '#ffffff',
      border: '#22262a',
      borderWidth: 2.0,
      size: 27,
      weight: 700,
      dy: 10,
    },
    // Blue badge: 始発
    {
      text: '始発',
      x: 222,
      y: 590,
      w: 106,
      h: 42,
      bg: '#4b86c6',
      color: '#ffffff',
      size: 26,
      weight: 700,
      dy: 9,
      letterSpacing: 4,
    },
    // Yellow box: 荒立廻り
    {
      text: '荒立廻り',
      x: 736,
      y: 688,
      w: 126,
      h: 36,
      bg: '#f7ea18',
      color: '#111417',
      size: 25,
      weight: 700,
      scaleX: 0.94,
      dy: 9,
    },
    // White vertical box: 港北車庫へ回送
    {
      text: '港北車庫へ回送',
      vertical: true,
      x: 932,
      y: 748,
      w: 40,
      h: 228,
      bg: '#ffffff',
      yStart: 775,
      step: 30,
      size: 24,
      weight: 700,
      scaleX: 0.96,
    },
  ],

  turnarounds: [
    { text: '12', x: 536, y: 430, r: 24, size: 30, dy: 10, scaleX: 0.8 },
    { text: '7', x: 356, y: 924, r: 22, size: 28, dy: 10, scaleX: 0.85 },
    { text: '11', x: 678, y: 924, r: 24, size: 30, dy: 10, scaleX: 0.8 },
    { text: '78', x: 974, y: 682, r: 36, fill: '#f7ea18', stroke: '#2d58a8', strokeWidth: 2.5, textColor: '#c93830', size: 42, dy: 14, scaleX: 0.82 },
    { text: '17', x: 1226, y: 910, r: 25, size: 30, dy: 10, scaleX: 0.8 },
  ],

  triangles: [
    { dir: 'up', x: 416, y: 924, w: 38, h: 42, text: '2' },
    { dir: 'up', x: 726, y: 924, w: 38, h: 42, text: '2' },
    { dir: 'down', x: 1106, y: 700, w: 38, h: 42, text: '2' },
    { dir: 'up', x: 1280, y: 910, w: 38, h: 42, text: '2' },
  ],

  times: [
    // Trip 1: 551 -> 58 / 00 / 09 -> 26
    {
      text: '551',
      x: 274,
      y: 715,
      size: 52,
      weight: 700,
      scaleX: 0.72,
      box: { x: 228, y: 668, w: 92, h: 56, bg: '#f7ea18' },
    },
    { text: '58', x: 318, y: 776, size: 40, weight: 700, scaleX: 0.72 },
    { text: '00', x: 326, y: 832, size: 40, weight: 700, scaleX: 0.72 },
    { text: '09', x: 332, y: 888, size: 40, weight: 700, scaleX: 0.72 },
    { text: '26', x: 294, y: 990, size: 34, weight: 700, scaleX: 0.74 },

    // Trip 2: 635 -> 48 / 00 / 08 / 20 -> 35
    {
      text: '635',
      x: 438,
      y: 1002,
      size: 52,
      weight: 700,
      scaleX: 0.72,
      box: { x: 392, y: 954, w: 92, h: 56, bg: '#f7ea18' },
    },
    { text: '48', x: 416, y: 888, size: 40, weight: 700, scaleX: 0.72 },
    { text: '00', x: 424, y: 776, size: 40, weight: 700, scaleX: 0.72 },
    { text: '08', x: 434, y: 558, size: 42, weight: 700, scaleX: 0.72 },
    { text: '20', x: 448, y: 448, size: 42, weight: 700, scaleX: 0.72 },
    { text: '35', x: 488, y: 390, size: 36, weight: 700, scaleX: 0.74 },

    // Trip 3: 747 -> 02 / 13 / 20 / 23 / 34 -> 52
    {
      text: '747',
      x: 583,
      y: 384,
      size: 54,
      weight: 700,
      scaleX: 0.7,
      box: { x: 536, y: 330, w: 94, h: 64, bg: '#f7ea18' },
    },
    { text: '02', x: 626, y: 448, size: 42, weight: 700, scaleX: 0.72 },
    { text: '13', x: 626, y: 558, size: 42, weight: 700, scaleX: 0.72 },
    { text: '20', x: 632, y: 776, size: 40, weight: 700, scaleX: 0.72 },
    { text: '23', x: 634, y: 832, size: 40, weight: 700, scaleX: 0.72 },
    { text: '34', x: 640, y: 888, size: 40, weight: 700, scaleX: 0.72 },
    { text: '52', x: 604, y: 990, size: 34, weight: 700, scaleX: 0.74 },

    // Trip 4 & 5 (38 荒立): 905 -> 15 -> 21 -> 37 -> 02
    {
      text: '905',
      x: 752,
      y: 1002,
      size: 52,
      weight: 700,
      scaleX: 0.72,
      box: { x: 706, y: 954, w: 92, h: 56, bg: '#f7ea18' },
    },
    { text: '15', x: 740, y: 832, size: 40, weight: 700, scaleX: 0.72 },
    { text: '21', x: 874, y: 882, size: 40, weight: 700, scaleX: 0.72 },
    { text: '37', x: 876, y: 990, size: 34, weight: 700, scaleX: 0.74 },
    { text: '02', x: 912, y: 720, size: 31, weight: 700, scaleX: 0.76 },

    // Deadhead 2 + Trip 6: 1120 -> 25 / 1127 -> 39 / 41 / 52 -> 07
    {
      text: '1120',
      x: 1046,
      y: 772,
      size: 46,
      weight: 700,
      scaleX: 0.68,
      box: { x: 998, y: 730, w: 96, h: 52, bg: '#f7ea18' },
    },
    { text: '25', x: 1060, y: 668, size: 28, weight: 700, scaleX: 0.76 },
    {
      text: '1127',
      x: 1142,
      y: 662,
      size: 54,
      weight: 700,
      scaleX: 0.67,
      box: { x: 1086, y: 608, w: 112, h: 64, bg: '#f7ea18' },
    },
    { text: '39', x: 1180, y: 768, size: 40, weight: 700, scaleX: 0.72 },
    { text: '41', x: 1182, y: 824, size: 40, weight: 700, scaleX: 0.72 },
    { text: '52', x: 1186, y: 882, size: 40, weight: 700, scaleX: 0.72 },
    { text: '07', x: 1152, y: 988, size: 34, weight: 700, scaleX: 0.74 },

    // Trip 7: 1226 -> 39 / 52 -> 07 -> 1311
    {
      text: '1226',
      x: 1316,
      y: 999,
      size: 52,
      weight: 700,
      scaleX: 0.67,
      box: { x: 1260, y: 952, w: 112, h: 58, bg: '#f7ea18' },
    },
    { text: '39', x: 1280, y: 882, size: 40, weight: 700, scaleX: 0.72 },
    { text: '52', x: 1286, y: 768, size: 40, weight: 700, scaleX: 0.72 },
    { text: '07', x: 1334, y: 664, size: 36, weight: 700, scaleX: 0.74 },
    { text: '1311', x: 1378, y: 764, size: 32, weight: 500, scaleX: 0.74 },
  ],

  labels: [
    // Red warning: 新羽駅前 / 一時停止
    { text: '新羽駅前', x: 816, y: 226, size: 52, weight: 700, color: '#cb3830', letterSpacing: 6 },
    { text: '一時停止', x: 816, y: 294, size: 52, weight: 700, color: '#cb3830', letterSpacing: 16 },
    // 車庫発 (red)
    { text: '車庫発', x: 274, y: 660, size: 33, weight: 700, color: '#c93830', scaleX: 0.94 },
    // 荒立 (red)
    { text: '荒立', x: 734, y: 780, size: 32, weight: 700, color: '#c93830', scaleX: 0.94 },
    // 新横発 / 新横 (blue)
    { text: '新横発', x: 1142, y: 600, size: 32, weight: 700, color: '#2b4fa3', scaleX: 0.96 },
    { text: '新横', x: 1334, y: 622, size: 30, weight: 700, color: '#2b4fa3', scaleX: 0.96 },
  ],

  // Handwritten crew memos from 2025/07/08 photo
  handwriting: [
    { text: '23', x: 1054, y: 570, color: '#b92d62', size: 24, rotate: -4 },
    { kind: 'boxed', text: '13', x: 1054, y: 600, w: 30, h: 28, color: '#b92d62', size: 22, dy: 8, rotate: -3 },
    { text: '25', x: 356, y: 982, color: '#5c46a8', size: 22, rotate: -4 },
    { text: '東神', x: 356, y: 1006, color: '#5c46a8', size: 20, rotate: -4 },
    { text: '40', x: 506, y: 982, color: '#5c46a8', size: 22, rotate: -4 },
    { text: '荒', x: 508, y: 1006, color: '#5c46a8', size: 21, rotate: -4 },
    { text: '01川', x: 660, y: 1006, color: '#5c46a8', size: 22, rotate: -4 },
    { text: '15新', x: 822, y: 1006, color: '#7842a4', size: 22, rotate: -4 },
    { text: '22', x: 1236, y: 982, color: '#5c46a8', size: 21, rotate: -4 },
    { text: '白', x: 1236, y: 1006, color: '#5c46a8', size: 21, rotate: -4 },
    { text: '35', x: 1396, y: 982, color: '#5c46a8', size: 21, rotate: -4 },
    { text: '新', x: 1396, y: 1006, color: '#5c46a8', size: 21, rotate: -4 },
  ],
};
