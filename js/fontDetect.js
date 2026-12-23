/**
 * MS Pゴシック（ローカルフォント）の搭載判定
 * ライセンス規約上、MS PGothic の Web フォント埋め込み配布は行わず、
 * ローカルに存在しない端末のみ代替フォント（BIZ UDPGothic）と注意表示へフォールバックする。
 */

export function detectMsPGothic(forceMissing = false) {
  if (forceMissing) return false;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const sample = '0123456789 港北車庫 東神奈川駅西口 鶴見西口 休';
    const size = '48px';
    const baselines = ['monospace', 'sans-serif', 'serif'];

    let diffCount = 0;
    for (const base of baselines) {
      ctx.font = `${size} ${base}`;
      const baseW = ctx.measureText(sample).width;
      ctx.font = `${size} 'MS PGothic', 'ＭＳ Ｐゴシック', ${base}`;
      const testW = ctx.measureText(sample).width;
      if (Math.abs(testW - baseW) > 0.5) {
        diffCount += 1;
      }
    }

    if (diffCount === 0) return false;

    // 確認: MS PGothic の半角数字はプロポーショナルかつスリムな比率を持つ
    ctx.font = `${size} 'MS PGothic', 'ＭＳ Ｐゴシック', monospace`;
    const narrowW = ctx.measureText('1111111111').width;
    const wideW = ctx.measureText('港港港港港港港港港港').width;
    if (narrowW >= wideW * 0.75) return false;

    return true;
  } catch {
    return false;
  }
}

export function getDiagramFontFamily(hasMsPGothic) {
  if (hasMsPGothic) {
    return "'MS PGothic', 'ＭＳ Ｐゴシック', 'BIZ UDPGothic', sans-serif";
  }
  return "'BIZ UDPGothic', 'Noto Sans JP', sans-serif";
}
