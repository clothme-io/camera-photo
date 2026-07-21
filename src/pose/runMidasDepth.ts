/**
 * MiDaS depth — Qualcomm Midas-V2 w8a8 TFLite (~17 MB), downloaded at runtime.
 *
 * Verified: classic TFL3 (no LiteRT magic), Invoke OK on XNNPACK / TensorFlowLiteC.
 * Input: uint8 NHWC 256²×3, real range [0,1] (scale≈0.004875, zp=24) — NOT ImageNet-norm.
 * Output: uint8 256²×1 depth, dequant scale≈6.514 (zp=0).
 *
 * Source zip (official QAI Hub public assets):
 * https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/midas/releases/v0.58.0/midas-tflite-w8a8.zip
 */
import { File, Paths } from 'expo-file-system';
import { unzipSync } from 'fflate';
import {
  loadTensorflowModel,
  type TfliteModel,
} from 'react-native-fast-tflite';
import { resizeRgbUint8 } from './rgbUtils';
import { DEPTH_TFLITE_DELEGATES } from './tfliteDelegates';

const INPUT_PIXELS = 256 * 256 * 3;
const OUTPUT_FLOATS = 256 * 256;
const MIDAS_EXPECTED_BYTES = 17_752_456;

const MIDAS_ZIP_URL =
  'https://qaihub-public-assets.s3.us-west-2.amazonaws.com/qai-hub-models/models/midas/releases/v0.58.0/midas-tflite-w8a8.zip';
const MIDAS_ZIP_ENTRY = 'midas-tflite-w8a8/midas.tflite';

/** Qualcomm w8a8 input quant (real = (q - zp) * scale, real in [0,1]). */
const IN_SCALE = 0.00487531116232276;
const IN_ZERO_POINT = 24;
/** Output dequant (zp = 0). */
const OUT_SCALE = 6.5142998695373535;

let midasPromise: Promise<TfliteModel> | null = null;
let midasUnsupported = false;

function midasCacheFile(): File {
  return new File(Paths.cache, 'midas_v21_small_w8a8.tflite');
}

async function resolveMidasFileUri(): Promise<string> {
  const dest = midasCacheFile();
  if (dest.exists && dest.size === MIDAS_EXPECTED_BYTES) {
    console.log('[MiDaS] using cached w8a8 model', dest.uri);
    return dest.uri;
  }

  console.log('[MiDaS] downloading w8a8 zip (~15 MB)…');
  const res = await fetch(MIDAS_ZIP_URL);
  if (!res.ok) {
    throw new Error(`MiDaS zip HTTP ${res.status}`);
  }
  const zipBytes = new Uint8Array(await res.arrayBuffer());
  const files = unzipSync(zipBytes);
  const tflite = files[MIDAS_ZIP_ENTRY];
  if (!tflite || tflite.byteLength !== MIDAS_EXPECTED_BYTES) {
    throw new Error(
      `MiDaS zip missing ${MIDAS_ZIP_ENTRY} (got ${tflite?.byteLength ?? 0} bytes)`,
    );
  }
  dest.create({ overwrite: true });
  dest.write(tflite);
  if (dest.size !== MIDAS_EXPECTED_BYTES) {
    try {
      dest.delete();
    } catch {
      // ignore
    }
    throw new Error(
      `MiDaS write size ${dest.size}, expected ${MIDAS_EXPECTED_BYTES}`,
    );
  }
  console.log('[MiDaS] w8a8 ready', dest.size, 'bytes');
  return dest.uri;
}

/** Warm-download + load so depth is ready when the keep-photo fires. */
export function warmMidasDepth(): Promise<void> {
  if (midasUnsupported) {
    return Promise.resolve();
  }
  return getMidas()
    .then(() => undefined)
    .catch((e) => {
      midasPromise = null;
      console.warn(
        '[MiDaS] warm failed — will retry on capture.',
        e instanceof Error ? e.message : e,
      );
    });
}

async function getMidas(): Promise<TfliteModel> {
  if (midasUnsupported) {
    throw new Error('MiDaS model failed self-test on this device');
  }
  if (!midasPromise) {
    midasPromise = (async () => {
      const uri = await resolveMidasFileUri();
      console.log('[MiDaS] loading from', uri);
      const model = await loadTensorflowModel(
        { url: uri },
        DEPTH_TFLITE_DELEGATES,
      );
      try {
        const zeros = new Uint8Array(INPUT_PIXELS).buffer as ArrayBuffer;
        await model.run([zeros]);
        console.log('[MiDaS] self-test OK (w8a8)');
      } catch (e) {
        midasUnsupported = true;
        midasPromise = null;
        throw e;
      }
      return model;
    })();
  }
  return midasPromise;
}

/** RGB uint8 [0,255] → quantized uint8 for Qualcomm w8a8 (real [0,1]). */
function rgbUint8ToMidasQuant(rgb: Uint8Array): Uint8Array {
  const out = new Uint8Array(INPUT_PIXELS);
  const n = Math.min(rgb.length, INPUT_PIXELS);
  for (let i = 0; i < n; i++) {
    const f01 = rgb[i]! / 255;
    const q = Math.round(f01 / IN_SCALE + IN_ZERO_POINT);
    out[i] = q < 0 ? 0 : q > 255 ? 255 : q;
  }
  return out;
}

function copyUint8ToArrayBuffer(src: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(src.length);
  out.set(src);
  return out.buffer as ArrayBuffer;
}

export async function runMidasDepth(input: {
  rgb: ArrayBuffer;
  width: number;
  height: number;
}): Promise<{
  width: number;
  height: number;
  depth: Float32Array;
  min: number;
  max: number;
  modelId: string;
}> {
  const model = await getMidas();
  const u8 = resizeRgbUint8(
    new Uint8Array(input.rgb),
    input.width,
    input.height,
    256,
    256,
  );
  const quant = rgbUint8ToMidasQuant(u8);
  const outputs = await model.run([copyUint8ToArrayBuffer(quant)]);
  if (!outputs[0]) throw new Error('MiDaS returned empty output');

  const raw = new Uint8Array(outputs[0]);
  if (raw.length < OUTPUT_FLOATS) {
    throw new Error(`MiDaS output length ${raw.length}`);
  }
  const depth = new Float32Array(OUTPUT_FLOATS);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < OUTPUT_FLOATS; i++) {
    const v = raw[i]! * OUT_SCALE;
    depth[i] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {
    width: 256,
    height: 256,
    depth,
    min,
    max,
    modelId: 'midas-v2-w8a8-256',
  };
}
