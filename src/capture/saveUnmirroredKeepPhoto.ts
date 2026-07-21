/**
 * Save keep-photo for review / size-api — natural (not selfie-mirrored) L/R.
 *
 * Evidence (VisionCamera 5.1 + Apple AVFoundation):
 * - Preview `isVideoMirrored` = live GPU flip.
 * - Photo `isVideoMirrored` = EXIF only; `cgImageRepresentation()` pixels stay
 *   unflipped. See HybridPhoto.toImage / saveToTemporaryFileAsync.
 * - nitro-image `mirrorHorizontally()` only toggles UIImage.Orientation
 *   (withHorizontallyFlippedOrientation) — it does NOT flip pixels.
 * - `jpegData` encodes cgImage and drops orientation — so flag-only mirror
 *   does not reliably show in RN <Image>.
 * - Same-size `resize()` uses `uiImage.draw(in:)` and BAKES orientation
 *   (including *Mirrored) into pixels. That is what made review selfie-mirrored
 *   when we used mirrorMode="auto".
 *
 * Fix: Camera mirrorMode="off" so photo EXIF is not mirrored. If isMirrored
 * is still true, clear the mirrored orientation flag (toggle) BEFORE bake so
 * resize writes natural L/R pixels with orientation .up.
 */
import type { Photo } from 'react-native-vision-camera';
import type { Image } from 'react-native-nitro-image';
import { cacheDirectory } from 'expo-file-system/legacy';

export type KeepPhotoResult = {
  uri: string;
  width: number;
  height: number;
  /** Baked upright image — caller may use for depth then must dispose. */
  image: Image;
};

export async function saveKeepPhoto(photo: Photo): Promise<KeepPhotoResult> {
  console.log(
    '[Capture] photo.isMirrored=',
    photo.isMirrored,
    'orientation=',
    photo.orientation,
  );

  let oriented = await photo.toImageAsync();

  // Clear EXIF/UIImage mirrored flag so the bake below does not selfie-flip.
  // Toggle is flag-only; pixels are still the natural sensor buffer.
  if (photo.isMirrored) {
    const cleared = oriented.mirrorHorizontally();
    try {
      oriented.dispose();
    } catch {
      // ignore
    }
    oriented = cleared;
    console.log('[Capture] cleared mirrored orientation flag before bake');
  }

  // Bake rotation into pixels (uiImage.draw) → orientation .up, natural L/R.
  const baked = await oriented.resizeAsync(oriented.width, oriented.height);
  try {
    oriented.dispose();
  } catch {
    // ignore
  }

  if (!cacheDirectory) {
    throw new Error('FileSystem.cacheDirectory is unavailable');
  }
  const path = `${cacheDirectory}keep-${Date.now()}.jpg`;
  await baked.saveToFileAsync(path, 'jpg', 90);
  const uri = path.startsWith('file://') ? path : `file://${path}`;

  console.log(
    '[Capture] keep photo saved (natural L/R)',
    uri,
    baked.width,
    'x',
    baked.height,
  );

  return {
    uri,
    width: baked.width,
    height: baked.height,
    image: baked,
  };
}
