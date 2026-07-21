/** Worklet-safe RGB helpers (no JS-only APIs). */

export function resizeRgbUint8Worklet(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Float32Array {
  'worklet';
  const out = new Float32Array(dstW * dstH * 3);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / dstW));
      const si = (sy * srcW + sx) * 3;
      const di = (y * dstW + x) * 3;
      out[di] = src[si] / 255;
      out[di + 1] = src[si + 1] / 255;
      out[di + 2] = src[si + 2] / 255;
    }
  }
  return out;
}

export function countDetectorScoresWorklet(
  scores: Float32Array,
  thresh: number,
): number {
  'worklet';
  let count = 0;
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] >= thresh) count += 1;
  }
  return count;
}
