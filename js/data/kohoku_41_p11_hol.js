/**
 * 港北営業所 41系統 P11（休） 管理番号 30410611 / R6.4.1
 * 実物A6正対写真（1480×1050 = 148.0mm × 105.0mm）から全要素を0.1mm単位で計測し忠実再現
 */
export const kohoku41P11Hol = {
  id: 'kohoku-41-p11-hol',
  tabLabel: '41系統 P11',
  dayBadgeClass: 'hol',
  dayBadgeText: '休',
  title: '横浜市営バス 港北営業所 41系統 P11（休）30410611',
  depot: '港北営業所',
  description:
    '実物A6カードを真上から撮影した原本写真から、外枠・ヘッダー・7停留所ライン（角ドット点線・破線・菊名小の黒丸終端）・84系統緑二重線N字迂回・各時刻長体比率・手書きメモまでを0.1mm単位で再現しました。',
  note:
    '※実物写真では右上の一部がA6ケースの値札シール（税込¥550）で隠れているため、港北営業所の長時間勤務規則（拘束時分 = 労働時間 + 65分 = 510分 → 退庁時刻 2255、および右端「裏面へ➡」より全2面）に基づく推定値を「値札遮蔽部の推定値」トグルで切替表示できます（乗務時分は推定困難なため空欄）。',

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
    runNumber: 'P11',
    dayType: '休',
    code: '30410611',
    totalDistance: 65,
    workMinutes: 445,
    clockIn: '1425',
    clockOut: '2255',
    restraintMinutes: '510',
    drivingMinutes: '',
    page: 1,
    totalPages: 2,
    estimatedFields: ['clockOut', 'restraintMinutes', 'drivingMinutes', 'totalPages'],
    effectiveDate: {
      text: 'R6.4.1',
      x: 231,
      y: 178,
      w: 102,
      h: 52,
      size: 27,
      dy: 9,
      scaleX: 1.0,
    },
  },

  // 7 horizontal station tracks (measured Y: 438, 601, 656, 764, 819, 874, 930)
  stations: [
    {
      label: '東神奈川西口',
      y: 438,
      labelSize: 26,
      labelScaleX: 0.96,
      labelWeight: 700,
      labelDy: 9,
      lineType: 'dot',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '港北車庫',
      y: 601,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 400,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '新横浜駅',
      y: 656,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dot',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '菊名駅',
      y: 764,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '菊名小',
      y: 819,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 594,
      endDot: { x: 594, r: 8.0 },
    },
    {
      label: '宝蔵院前',
      y: 874,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dash',
      lineStartX: 220,
      lineEndX: 1425,
    },
    {
      label: '鶴見西口',
      y: 930,
      labelSize: 29,
      labelScaleX: 1.0,
      labelWeight: 700,
      labelDy: 10,
      lineType: 'dot',
      lineStartX: 220,
      lineEndX: 1425,
    },
  ],

  // Trip lines
  lines: [
    // Deadhead 1: 港北車庫 1442 -> 新横浜駅 47
    {
      kind: 'dotted',
      color: '#16181a',
      width: 6.2,
      dasharray: '5.5 6.5',
      segments: [{ x1: 325, y1: 604, x2: 355, y2: 654 }],
    },
    // Trip 1: 41 新横浜駅 1449 -> 鶴見西口 29
    {
      kind: 'solid',
      color: '#16181a',
      width: 10.5,
      segments: [{ x1: 479, y1: 656, x2: 497.5, y2: 930 }],
    },
    // Trip 2: 84 鶴見西口 1548 -> 新子安駅 -> 東神奈川駅西口 39 (3-segment green double N-zigzag)
    {
      kind: 'double',
      color: '#2e9e26',
      lineWidth: 4.5,
      gap: 10.4,
      segments: [
        { x1: 684, y1: 926, x2: 694, y2: 772 },
        { x1: 695, y1: 778, x2: 722, y2: 864 },
        { x1: 726, y1: 864, x2: 753, y2: 441 },
      ],
    },
    // Trip 3: 84 東神奈川駅西口 1713 -> 新子安駅 -> 鶴見西口 58 (3-segment green double reverse-N zigzag)
    {
      kind: 'double',
      color: '#2e9e26',
      lineWidth: 4.5,
      gap: 10.4,
      segments: [
        { x1: 911, y1: 441, x2: 939, y2: 850 },
        { x1: 939, y1: 850, x2: 965, y2: 767 },
        { x1: 967, y1: 767, x2: 979, y2: 927 },
      ],
    },
    // Trip 4: 41 鶴見西口 1818 -> 新横浜駅 56
    {
      kind: 'solid',
      color: '#16181a',
      width: 10.5,
      segments: [{ x1: 1177.5, y1: 930, x2: 1190.5, y2: 656 }],
    },
    // Deadhead 2: 新横浜駅 56 -> 港北車庫 00
    {
      kind: 'dotted',
      color: '#16181a',
      width: 6.2,
      dasharray: '5.5 6.5',
      segments: [{ x1: 1233, y1: 654, x2: 1249, y2: 604 }],
    },
  ],

  // Route number square badges on lines
  badges: [
    { text: '41', x: 490, y: 760, w: 46, h: 48, size: 33, dy: 12 },
    { text: '84', x: 737, y: 767, w: 52, h: 52, size: 34, dy: 12 },
    { text: '84', x: 937, y: 767, w: 52, h: 52, size: 34, dy: 12 },
    { text: '41', x: 1186, y: 772, w: 50, h: 52, size: 34, dy: 12 },
  ],

  // Yellow label boxes & bands
  boxes: [
    {
      text: '東神奈川駅西口',
      x: 739,
      y: 254,
      w: 203,
      h: 51,
      bg: '#f7ea18',
      border: '#22262a',
      borderWidth: 1.6,
      size: 27,
      weight: 400,
      scaleX: 0.96,
      dy: 10,
    },
    {
      text: '六角橋',
      x: 783,
      y: 571,
      w: 109,
      h: 42,
      bg: '#f7ea18',
      border: '#22262a',
      borderWidth: 1.5,
      size: 27,
      weight: 400,
      scaleX: 1.0,
      dy: 9,
    },
    {
      text: '港北小',
      x: 775,
      y: 634,
      w: 114,
      h: 41,
      bg: '#f7ea18',
      border: '#22262a',
      borderWidth: 1.5,
      size: 27,
      weight: 400,
      scaleX: 1.0,
      dy: 9,
    },
    {
      text: '新子安駅',
      x: 766,
      y: 744,
      w: 142,
      h: 41,
      bg: '#f7ea18',
      border: '#22262a',
      borderWidth: 1.5,
      size: 27,
      weight: 400,
      scaleX: 1.0,
      dy: 9,
    },
    // Split yellow code box: [213] 00
    {
      x: 588,
      y: 660,
      w: 136,
      h: 51,
      bg: '#f7ea18',
      border: '#22262a',
      borderWidth: 1.4,
      innerRect: { x: 597, y: 666, w: 72, h: 39, border: '#22262a', borderWidth: 1.6 },
      lines: [
        { text: '213', x: 635, y: 697, size: 31, weight: 400, scaleX: 1.0, letterSpacing: 4.5 },
        { text: '00', x: 697, y: 697, size: 31, weight: 400, scaleX: 1.0, letterSpacing: 1.5 },
      ],
    },
    // Vertical yellow band: 早着注意
    {
      text: '早着注意',
      vertical: true,
      x: 621,
      y: 749,
      w: 51,
      h: 124,
      bg: '#f7ea18',
      yStart: 775,
      step: 29,
      size: 26,
      weight: 700,
      scaleX: 1.0,
    },
  ],

  // Turnaround circles
  turnarounds: [
    { text: '17', x: 574, y: 930, r: 25, size: 33, dy: 11, scaleX: 1.0 },
    { text: '34', x: 806, y: 438, r: 25, size: 33, dy: 11, scaleX: 1.0 },
    { text: '18', x: 1071, y: 930, r: 25, size: 33, dy: 11, scaleX: 1.0 },
    { text: '85', x: 1351, y: 656, r: 38, size: 48, dy: 17, scaleX: 1.0 },
  ],

  // Red departure triangles
  triangles: [
    { dir: 'down', x: 449, y: 679, w: 42, h: 44, text: '2' },
    { dir: 'up', x: 658, y: 907, w: 42, h: 44, text: '2' },
    { dir: 'up', x: 1148, y: 905, w: 42, h: 44, text: '2' },
  ],

  // Departure & passing times (tuned to native MS PGothic proportions)
  times: [
    // Deadhead 1
    { text: '1442', x: 324, y: 598, size: 52, weight: 400, scaleX: 0.94 },
    { text: '47', x: 356, y: 694, size: 30, weight: 400, scaleX: 0.96 },

    // Trip 1 (41)
    {
      text: '1449',
      x: 482,
      y: 646,
      size: 59,
      weight: 700,
      scaleX: 0.91,
      box: { x: 425, y: 591, w: 114, h: 66, bg: '#f7ea18' },
    },
    { text: '01', x: 539, y: 755, size: 48, weight: 700, scaleX: 0.9 },
    { text: '03', x: 539, y: 810, size: 48, weight: 700, scaleX: 0.9 },
    { text: '14', x: 527, y: 866, size: 48, weight: 700, scaleX: 0.9 },
    { text: '29', x: 495, y: 972, size: 43, weight: 700, scaleX: 0.92 },

    // Trip 2 (84 upward)
    {
      text: '1548',
      x: 684.5,
      y: 984,
      size: 59,
      weight: 700,
      scaleX: 0.91,
      box: { x: 629, y: 928, w: 111, h: 67, bg: '#f7ea18', border: '#cf302a', borderWidth: 2.4 },
    },
    { text: '01', x: 694, y: 755, size: 49, weight: 700, scaleX: 0.9 },
    { text: '15', x: 703, y: 646, size: 49, weight: 700, scaleX: 0.9 },
    { text: '31', x: 704, y: 590, size: 49, weight: 700, scaleX: 0.9 },
    { text: '39', x: 731, y: 423, size: 43, weight: 700, scaleX: 0.92 },

    // Trip 3 (84 downward)
    {
      text: '1713',
      x: 910,
      y: 430,
      size: 59,
      weight: 700,
      scaleX: 0.91,
      box: { x: 856, y: 372, w: 108, h: 69, bg: '#f7ea18', border: '#cf302a', borderWidth: 2.4 },
    },
    { text: '18', x: 952, y: 590, size: 49, weight: 700, scaleX: 0.9 },
    { text: '31', x: 960, y: 646, size: 49, weight: 700, scaleX: 0.9 },
    { text: '45', x: 984, y: 755, size: 49, weight: 700, scaleX: 0.9 },
    { text: '58', x: 974, y: 972, size: 43, weight: 700, scaleX: 0.92 },

    // Trip 4 (41 upward)
    {
      text: '1818',
      x: 1174.5,
      y: 983,
      size: 59,
      weight: 700,
      scaleX: 0.91,
      box: { x: 1118, y: 925, w: 113, h: 70, bg: '#f7ea18' },
    },
    { text: '31', x: 1143, y: 865, size: 49, weight: 700, scaleX: 0.9 },
    { text: '42', x: 1147, y: 755, size: 49, weight: 700, scaleX: 0.9 },
    { text: '56', x: 1181, y: 644, size: 43, weight: 700, scaleX: 0.92 },

    // Deadhead 2 arrival
    { text: '00', x: 1244, y: 593, size: 31, weight: 400, scaleX: 0.96 },
  ],

  // Extra labels & back-side arrow
  labels: [
    { text: '終発', x: 913, y: 360, size: 31, weight: 700, color: '#cf2e2e', scaleX: 1.0 },
    { text: '終発', x: 778, y: 978, size: 31, weight: 700, color: '#cf2e2e', scaleX: 1.0 },
    { text: '裏面へ', vertical: true, x: 1376, y: 486, step: 34, size: 30, weight: 700, color: '#111417' },
    { kind: 'arrow-right', x: 1376, y: 580, color: '#111417' },
  ],

  // Crew handwritten annotations from real photo
  handwriting: [
    { kind: 'circled', text: '3', x: 756, y: 724, rx: 16, ry: 19, color: '#0d5cc6', strokeWidth: 3.6, size: 29, dy: 10, rotate: -6 },
    { kind: 'circled', text: '2', x: 899, y: 723, rx: 17, ry: 17, color: '#0d5cc6', strokeWidth: 3.6, size: 28, dy: 10, rotate: -8 },
    { kind: 'circled', text: '5', x: 997, y: 356, rx: 16, ry: 17, color: '#d43652', strokeWidth: 3.4, size: 26, dy: 9, rotate: 5 },
    { kind: 'boxed', text: '回', x: 1043, y: 355, w: 34, h: 31, color: '#d43652', size: 23, dy: 8, rotate: -4 },
    { text: '11', x: 1087, y: 364, color: '#d43652', size: 28, rotate: -3 },
    { text: 'R46', x: 854, y: 1008, color: '#c4325e', size: 34, rotate: -4 },
  ],
};
