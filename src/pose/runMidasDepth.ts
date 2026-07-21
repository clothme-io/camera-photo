import {
  cacheDirectory,
  deleteAsync,
  downloadAsync,
  getInfoAsync,
} from 'expo-file-system/legacy';
import { Image } from 'react-native';
import {
  loadTensorflowModel,
  type TfliteModel,
} from 'react-native-fast-tflite';
import {
  imagenetNormalizeFloat32,
  resizeRgbUint8,
  rgbUint8ToFloat32,
} from './rgbUtils';
import { DEPTH_TFLITE_DELEGATES } from './tfliteDelegates';

// Classic TFLite MiDaS v2.1 small (foodforever) — not LiteRT.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MIDAS = require('../../assets/models/midas_v21_small_classic.tflite');

const INPUT_FLOATS = 1 * 256 * 256 * 3;
const INPUT_BYTES = INPUT_FLOATS * 4;
const OUTPUT_FLOATS = 1 * 256 * 256;
const MIDAS_EXPECTED_BYTES = 66_338_288;

let midasPromise: Promise<TfliteModel> | null = null;
let midasUnsupported = false;

function midasCachePath(): string {
  if (!cacheDirectory) {
    throw new Error('FileSystem.cacheDirectory is unavailable');
  }
  return `${cacheDirectory}midas_v21_small_classic.tflite`;
}

async function fileSize(uri: string): Promise<number> {
  const info = await getInfoAsync(uri);
  if (info.exists && 'size' in info && typeof info.size === 'number') {
    return info.size;
  }
  return 0;
}

async function resolveMidasFileUri(): Promise<string> {
  const dest = midasCachePath();
  const size = await fileSize(dest);
  if (size === MIDAS_EXPECTED_BYTES) {
    return dest;
  }
  if (size > 0) {
    try {
      await deleteAsync(dest, { idempotent: true });
    } catch {
      // ignore
    }
  }
  const remote = Image.resolveAssetSource(MIDAS);
  if (!remote?.uri) {
    throw new Error('Could not resolve MiDaS asset URI');
  }
  const result = await downloadAsync(remote.uri, dest);
  const downloaded = await fileSize(result.uri);
  if (downloaded !== MIDAS_EXPECTED_BYTES) {
    throw new Error(
      `MiDaS download size ${downloaded}, expected ${MIDAS_EXPECTED_BYTES}`,
    );
  }
  return result.uri;
}

/** Warm-load MiDaS so depth is ready when the keep-photo fires. */
export function warmMidasDepth(): Promise<void> {
  if (midasUnsupported) {
    return Promise.resolve();
  }
  return getMidas()
    .then(() => undefined)
    .catch((e) => {
      midasUnsupported = true;
      midasPromise = null;
      console.warn(
        '[MiDaS] unavailable — depth will be skipped.',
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
      const zeros = new Float32Array(INPUT_FLOATS).buffer as ArrayBuffer;
      await model.run([zeros]);
      console.log('[MiDaS] self-test OK');
      return model;
    })();
  }
  return midasPromise;
}

function copyFloat32ToArrayBuffer(src: Float32Array): ArrayBuffer {
  const out = new Float32Array(src.length);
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
  const f01 = rgbUint8ToFloat32(
    u8.buffer.slice(
      u8.byteOffset,
      u8.byteOffset + u8.byteLength,
    ) as ArrayBuffer,
    256 * 256,
  );
  const normalized = imagenetNormalizeFloat32(f01);
  if (normalized.byteLength !== INPUT_BYTES) {
    throw new Error(
      `MiDaS input bytes ${normalized.byteLength}, expected ${INPUT_BYTES}`,
    );
  }
  const outputs = await model.run([copyFloat32ToArrayBuffer(normalized)]);
  if (!outputs[0]) throw new Error('MiDaS returned empty output');
  const depth = new Float32Array(outputs[0]);
  if (depth.length < OUTPUT_FLOATS) {
    throw new Error(`MiDaS output length ${depth.length}`);
  }
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < OUTPUT_FLOATS; i++) {
    const v = depth[i]!;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return {
    width: 256,
    height: 256,
    depth: depth.subarray(0, OUTPUT_FLOATS),
    min,
    max,
    modelId: 'midas-v21-small-256',
  };
}
