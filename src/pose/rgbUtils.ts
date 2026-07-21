/** Convert packed RGB uint8 buffer to float32 [0,1] (NHWC). */
export function rgbUint8ToFloat32(rgb: ArrayBuffer, pixelCount: number): Float32Array {
  const src = new Uint8Array(rgb);
  const out = new Float32Array(pixelCount * 3);
  const n = Math.min(src.length, out.length);
  for (let i = 0; i < n; i++) {
    out[i] = src[i] / 255;
  }
  return out;
}

/** ImageNet normalize for MiDaS (expects float RGB already ~[0,1] or uint-scaled). */
export function imagenetNormalizeFloat32(rgb01: Float32Array): Float32Array {
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const out = new Float32Array(rgb01.length);
  for (let i = 0; i < rgb01.length; i += 3) {
    out[i] = (rgb01[i] - mean[0]) / std[0];
    out[i + 1] = (rgb01[i + 1] - mean[1]) / std[1];
    out[i + 2] = (rgb01[i + 2] - mean[2]) / std[2];
  }
  return out;
}

/** Nearest-neighbor resize of packed RGB uint8. */
export function resizeRgbUint8(
  src: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8Array {
  const dst = new Uint8Array(dstW * dstH * 3);
  for (let y = 0; y < dstH; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y * srcH) / dstH));
    for (let x = 0; x < dstW; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x * srcW) / dstW));
      const si = (sy * srcW + sx) * 3;
      const di = (y * dstW + x) * 3;
      dst[di] = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
    }
  }
  return dst;
}

type RawPixels = {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  pixelFormat: string;
  /** Row stride in bytes when the buffer is padded (VisionCamera Frame). */
  bytesPerRow?: number;
};

/**
 * Convert nitro-image / VisionCamera raw pixels to packed RGB uint8 (NHWC).
 * Handles common 3- and 4-channel layouts. Optional bytesPerRow for padded rows.
 */
export function rawPixelsToRgbUint8(raw: RawPixels): Uint8Array {
  const src = new Uint8Array(raw.buffer);
  const { width, height } = raw;
  const fmt = raw.pixelFormat.toLowerCase();
  const out = new Uint8Array(width * height * 3);
  const bpp = fmt === 'rgb' || fmt === 'bgr' ? 3 : 4;
  const stride = raw.bytesPerRow && raw.bytesPerRow >= width * bpp
    ? raw.bytesPerRow
    : width * bpp;

  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      const o = row + x * bpp;
      const d = (y * width + x) * 3;
      if (fmt === 'bgra' || fmt === 'bgrx' || fmt === 'bgr') {
        out[d] = src[o + 2]!;
        out[d + 1] = src[o + 1]!;
        out[d + 2] = src[o]!;
      } else if (fmt === 'rgba' || fmt === 'rgbx' || fmt === 'rgb') {
        out[d] = src[o]!;
        out[d + 1] = src[o + 1]!;
        out[d + 2] = src[o + 2]!;
      } else if (fmt === 'argb' || fmt === 'xrgb') {
        out[d] = src[o + 1]!;
        out[d + 1] = src[o + 2]!;
        out[d + 2] = src[o + 3]!;
      } else if (fmt === 'abgr' || fmt === 'xbgr') {
        out[d] = src[o + 3]!;
        out[d + 1] = src[o + 2]!;
        out[d + 2] = src[o + 1]!;
      } else {
        out[d] = src[o + 2]!;
        out[d + 1] = src[o + 1]!;
        out[d + 2] = src[o]!;
      }
    }
  }
  return out;
}

/**
 * Convert a VisionCamera Frame pixel buffer to packed RGB uint8.
 * iOS target `rgb` frames are typically `rgb-bgra-8-bit` (4 bytes/pixel).
 */
export function frameBufferToRgbUint8(
  buffer: ArrayBuffer,
  width: number,
  height: number,
  pixelFormat: string,
  bytesPerRow?: number,
): Uint8Array {
  return rawPixelsToRgbUint8({
    buffer,
    width,
    height,
    pixelFormat: normalizeFramePixelFormat(pixelFormat),
    bytesPerRow,
  });
}

function normalizeFramePixelFormat(pixelFormat: string): string {
  const p = pixelFormat.toLowerCase();
  if (p.includes('bgra')) return 'bgra';
  if (p.includes('rgba')) return 'rgba';
  if (p.includes('argb')) return 'argb';
  if (p.includes('abgr')) return 'abgr';
  if (p === 'rgb' || p.includes('rgb-888')) return 'rgb';
  if (p === 'bgr' || p.includes('bgr-888')) return 'bgr';
  return 'bgra';
}
