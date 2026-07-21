import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Camera,
  CommonResolutions,
  type Frame,
  useAsyncRunner,
  useCameraDevice,
  useCameraPermission,
  useFrameOutput,
  usePhotoOutput,
} from 'react-native-vision-camera';
import { nitroPoseExercises } from 'react-native-nitro-pose-exercises';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  EncodingType,
  cacheDirectory,
  writeAsStringAsync,
} from 'expo-file-system/legacy';
import {
  evaluateReadiness,
  getFixAlertMessage,
} from '../pose/readiness';
import type { PoseType } from '../pose/types';
import { useNativeLivePose } from '../pose/useNativeLivePose';
import { runMidasDepth, warmMidasDepth } from '../pose/runMidasDepth';
import { rawPixelsToRgbUint8 } from '../pose/rgbUtils';
import {
  buildCapturePayload,
  type CapturePayload,
  type DepthSummary,
} from '../capture/buildCapturePayload';
import { saveKeepPhoto } from '../capture/saveUnmirroredKeepPhoto';
import { SilhouetteOverlay } from './SilhouetteOverlay';
import { ReadinessPanel } from './ReadinessPanel';
import { CaptureReview } from './CaptureReview';
import { useCountdown } from './useCountdown';
import Svg, { Circle, Path } from 'react-native-svg';

const COUNTDOWN_SECONDS = 3;

type Props = {
  poseType: PoseType;
  onClose: () => void;
  onCaptured: (payload: CapturePayload) => void;
};

type PendingCapture = {
  imageUri: string;
  width?: number;
  height?: number;
  depth: DepthSummary;
  depthError?: string | null;
  /** Front-camera preview is CSS-mirrored; review should match that view. */
  mirrorReview: boolean;
};

/**
 * Live pose: OS-native Apple Vision / ML Kit via Nitro (no JS TFLite).
 * Pattern from react-native-nitro-pose-exercises + VisionCamera asyncRunner.
 * Final keep-photo uses photoOutput only.
 */
export function PoseCaptureScreen({ poseType, onClose, onCaptured }: Props) {
  const { hasPermission, requestPermission, canRequestPermission } =
    useCameraPermission();
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const device = useCameraDevice(facing);
  const photoOutput = usePhotoOutput({
    targetResolution: CommonResolutions.HD_4_3,
    quality: 0.85,
    qualityPrioritization: 'balanced',
  });
  const asyncRunner = useAsyncRunner();

  const [busy, setBusy] = useState(false);
  const [depthRunning, setDepthRunning] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingCapture | null>(null);

  // Warm MiDaS: download Qualcomm w8a8 (~17 MB) once, then load for keep-photo depth.
  useEffect(() => {
    void warmMidasDepth();
  }, []);

  const { frame, modelReady, modelError } = useNativeLivePose({
    // Stop polling while reviewing the keep-photo (camera session paused).
    pollingEnabled: pending == null,
  });

  // Exact package pattern: worklet only runs native processFrame + dispose.
  // Landmarks are polled on the JS thread in useNativeLivePose.
  // @see https://github.com/Gautham495/react-native-nitro-pose-exercises
  const frameOutput = useFrameOutput({
    pixelFormat: 'yuv',
    dropFramesWhileBusy: true,
    targetResolution: CommonResolutions.HD_4_3,
    onFrame(cameraFrame: Frame) {
      'worklet';
      const accepted = asyncRunner.runAsync(() => {
        'worklet';
        try {
          nitroPoseExercises.processFrameIOS(cameraFrame);
        } finally {
          cameraFrame.dispose();
        }
      });
      if (!accepted) {
        cameraFrame.dispose();
      }
    },
  });

  const readiness = useMemo(
    () => evaluateReadiness(frame, poseType),
    [frame, poseType],
  );
  const fixAlert = getFixAlertMessage(readiness);

  const capture = useCallback(async () => {
    if (!readiness.ready || busy) return;
    setBusy(true);
    setLastError(null);
    try {
      const supportsDepth = photoOutput.supportsDepthDataDelivery === true;
      console.log('[Depth] camera supportsDepthDataDelivery=', supportsDepth);
      const photo = await photoOutput.capturePhoto(
        {
          // Request when available (e.g. TrueDepth front on iPhone 11).
          enableDepthData: supportsDepth,
          enableShutterSound: true,
        },
        {},
      );

      // Bake keep-photo so review L/R matches the live preview (front selfie mirror).
      const keep = await saveKeepPhoto(photo);
      const uri = keep.uri;

      // Pause camera only after the photo exists — frees buffers for MiDaS.
      setDepthRunning(true);

      let depth: DepthSummary = { source: 'none' };
      let depthError: string | null = null;

      // MiDaS from the same baked keep image (aligned with review).
      try {
        const resized = await keep.image.resizeAsync(256, 256);
        const raw = await resized.toRawPixelDataAsync(false);
        try {
          resized.dispose();
        } catch {
          // ignore
        }
        console.log(
          '[Depth] raw pixels',
          raw.width,
          'x',
          raw.height,
          raw.pixelFormat,
          'bytes=',
          raw.buffer.byteLength,
        );
        const rgb = rawPixelsToRgbUint8(raw);
        const midas = await runMidasDepth({
          rgb: rgb.buffer.slice(
            rgb.byteOffset,
            rgb.byteOffset + rgb.byteLength,
          ) as ArrayBuffer,
          width: raw.width,
          height: raw.height,
        });
        const depthPath = `${cacheDirectory}depth-midas-${Date.now()}.bin`;
        const bytes = new Uint8Array(
          midas.depth.buffer,
          midas.depth.byteOffset,
          midas.depth.byteLength,
        );
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]!);
        }
        const b64 = globalThis.btoa(binary);
        await writeAsStringAsync(depthPath, b64, {
          encoding: EncodingType.Base64,
        });
        depth = {
          source: 'midas',
          modelId: midas.modelId,
          width: midas.width,
          height: midas.height,
          min: midas.min,
          max: midas.max,
          uri: depthPath,
        };
        console.log(
          '[Depth] MiDaS ok',
          midas.width,
          'x',
          midas.height,
          'min=',
          midas.min,
          'max=',
          midas.max,
        );
      } catch (e) {
        depthError = e instanceof Error ? e.message : String(e);
        console.warn('[Depth] MiDaS failed', e);
      } finally {
        try {
          keep.image.dispose();
        } catch {
          // ignore
        }
      }

      // Hardware depth fallback (TrueDepth / LiDAR) if MiDaS failed.
      if (depth.source === 'none' && photo.depth) {
        try {
          const depthBuf = photo.depth.getDepthData();
          const depthPath = `${cacheDirectory}depth-camera-${Date.now()}.bin`;
          const bytes = new Uint8Array(depthBuf);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]!);
          }
          const b64 = globalThis.btoa(binary);
          await writeAsStringAsync(depthPath, b64, {
            encoding: EncodingType.Base64,
          });
          depth = {
            source: 'camera',
            width: photo.depth.width,
            height: photo.depth.height,
            uri: depthPath,
          };
          console.log(
            '[Depth] camera sensor ok',
            depth.width,
            'x',
            depth.height,
          );
          depthError = null;
          photo.depth.dispose();
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          depthError = depthError ? `${depthError}; camera: ${msg}` : msg;
          console.warn('[Depth] camera sensor failed', e);
        }
      } else if (depth.source === 'none' && !photo.depth) {
        console.log('[Depth] no photo.depth on this capture');
      }

      setPending({
        imageUri: uri,
        width: keep.width || photo.width,
        height: keep.height || photo.height,
        depth,
        depthError,
        mirrorReview: facing === 'front',
      });
      try {
        photo.dispose();
      } catch {
        // ignore
      }
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
    } finally {
      setDepthRunning(false);
      setBusy(false);
    }
  }, [busy, facing, photoOutput, readiness.ready]);

  const countdown = useCountdown({
    initialSeconds: COUNTDOWN_SECONDS,
    enabled: hasPermission && Boolean(device) && pending == null,
    ready: readiness.ready,
    onComplete: () => {
      void capture();
    },
  });

  // Keep Camera mounted during review — unmount/remount on Retake crashes
  // VisionCamera + frame processors. Pause with isActive instead.
  if (!hasPermission) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.title}>Camera permission needed</Text>
          {canRequestPermission ? (
            <Pressable
              style={styles.primaryBtn}
              onPress={() => void requestPermission()}
            >
              <Text style={styles.primaryBtnText}>Allow Camera</Text>
            </Pressable>
          ) : (
            <Text style={styles.hint}>
              Enable camera access in Settings, then reopen the app.
            </Text>
          )}
          <Pressable onPress={onClose}>
            <Text style={styles.link}>Back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!device) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color="#fff" />
          <Text style={styles.hint}>Looking for {facing} camera…</Text>
        </View>
      </SafeAreaView>
    );
  }

  const depthLabel = pending
    ? pending.depth.source === 'midas'
      ? `Depth: MiDaS ${pending.depth.width}×${pending.depth.height} (min ${pending.depth.min?.toFixed(2)}, max ${pending.depth.max?.toFixed(2)})`
      : pending.depth.source === 'camera'
        ? `Depth: camera sensor ${pending.depth.width}×${pending.depth.height}`
        : pending.depthError
          ? `Depth: not available — ${pending.depthError}`
          : 'Depth: not available'
    : '';

  return (
    <View style={styles.root}>
      <Camera
        style={[
          StyleSheet.absoluteFill,
          // Front: mirror preview only (selfie). Keep mirrorMode="off" so the
          // keep-photo stays natural L/R for size-api. Side silhouette then
          // matches the facing direction users see on screen.
          facing === 'front' ? styles.mirrorPreview : null,
        ]}
        device={device}
        // Pause during depth inference / review — do not unmount Camera.
        isActive={pending == null && !depthRunning}
        outputs={[photoOutput, frameOutput]}
        // Photo mirroring on iOS is EXIF-only; 'auto'/'on' marks front photos
        // mirrored and our bake would write selfie L/R into the JPEG.
        // 'off' = natural keep-photo. Preview mirroring is CSS above.
        mirrorMode="off"
      />

      {pending == null ? (
        <>
          <SilhouetteOverlay poseType={poseType} ready={readiness.ready} />

          {readiness.multiPerson ? (
            <View style={styles.alert}>
              <Text style={styles.alertTitle}>More than one person</Text>
              <Text style={styles.alertBody}>
                Only you should be in the frame. Countdown paused until others
                leave.
              </Text>
            </View>
          ) : null}

          <SafeAreaView style={styles.overlay} pointerEvents="box-none">
            <View style={styles.topBar} pointerEvents="box-none">
              <Pressable
                accessibilityLabel="Close"
                onPress={onClose}
                hitSlop={8}
                style={styles.closeBtn}
              >
                <Text style={styles.closeX}>×</Text>
              </Pressable>
            </View>

            {/* Centered coaching stack: countdown + gates (gates hide when ready) */}
            <View style={styles.centerStack} pointerEvents="box-none">
              <Text style={styles.countdown}>
                {Math.max(countdown.seconds, 0)}
              </Text>

              {!readiness.ready ? (
                <>
                  {countdown.isPaused ? (
                    <Text style={styles.pausedLabel}>Countdown paused</Text>
                  ) : null}
                  <Text style={styles.coachBody}>
                    {fixAlert ??
                      'Match the outline — countdown resumes when all gates are green.'}
                  </Text>
                  <ReadinessPanel readiness={readiness} />
                </>
              ) : null}

              {busy ? <Text style={styles.hint}>Capturing…</Text> : null}
              {lastError ? <Text style={styles.error}>{lastError}</Text> : null}
              {!modelReady ? (
                <Text style={styles.hint}>Loading native pose engine…</Text>
              ) : null}
              {modelError ? (
                <Text style={styles.error}>
                  Pose engine error: {modelError.message}
                </Text>
              ) : null}
            </View>
          </SafeAreaView>

          {/* Flip sits mid-lower right (mock), not on the home-indicator edge */}
          <Pressable
            accessibilityLabel={
              facing === 'front' ? 'Switch to back camera' : 'Switch to front camera'
            }
            style={styles.flipCamBtn}
            onPress={() =>
              setFacing((f) => (f === 'front' ? 'back' : 'front'))
            }
          >
            {/* Camera + circular arrows = flip front/back */}
            <Svg width={30} height={30} viewBox="0 0 24 24" fill="none">
              <Path
                d="M8.5 4.5L7 6.5H4.8c-.7 0-1.3.6-1.3 1.3v9.4c0 .7.6 1.3 1.3 1.3h14.4c.7 0 1.3-.6 1.3-1.3V7.8c0-.7-.6-1.3-1.3-1.3H17L15.5 4.5h-7z"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <Circle
                cx="12"
                cy="12.2"
                r="3.2"
                stroke="#fff"
                strokeWidth="1.5"
              />
              {/* Swap / rotate arrows around the lens */}
              <Path
                d="M16.8 9.2a5.2 5.2 0 00-8.2-1.6"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <Path
                d="M7.8 6.8v1.8H9.6"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Path
                d="M7.2 14.8a5.2 5.2 0 008.2 1.6"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <Path
                d="M16.2 17.2v-1.8H14.4"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </>
      ) : (
        <CaptureReview
          uri={pending.imageUri}
          depthLabel={depthLabel}
          mirrorHorizontally={pending.mirrorReview}
          onRetake={() => {
            // Countdown restarts via enabled effect when pending clears.
            setPending(null);
          }}
          onAccept={() => {
            onCaptured(
              buildCapturePayload({
                poseType,
                imageUri: pending.imageUri,
                pose: frame,
                cameraPosition: facing,
                width: pending.width,
                height: pending.height,
                depth: pending.depth,
              }),
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0F14' },
  safe: { flex: 1, backgroundColor: '#0B0F14' },
  mirrorPreview: {
    transform: [{ scaleX: -1 }],
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    zIndex: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeX: {
    color: '#000000',
    fontSize: 26,
    fontWeight: '500',
    lineHeight: 28,
    marginTop: -1,
  },
  centerStack: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  flipCamBtn: {
    position: 'absolute',
    right: 20,
    // Match mock: mid-lower right, above home indicator / silhouette feet
    bottom: '16%',
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: 'rgba(200, 60, 50, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  title: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  link: { color: '#9EC9FF', fontSize: 16 },
  countdown: {
    color: '#fff',
    fontSize: 72,
    fontWeight: '200',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 8,
  },
  pausedLabel: {
    color: '#FFE08A',
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'center',
  },
  coachBody: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 300,
    marginBottom: 4,
  },
  primaryBtn: {
    backgroundColor: '#E8F1FF',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#0B0F14',
    fontSize: 17,
    fontWeight: '700',
  },
  hint: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 11,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  error: { color: '#FF8A80', textAlign: 'center', fontSize: 12 },
  alert: {
    position: 'absolute',
    top: '36%',
    left: 20,
    right: 20,
    backgroundColor: 'rgba(120,20,20,0.9)',
    padding: 16,
    borderRadius: 14,
    zIndex: 5,
  },
  alertTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  alertBody: { color: 'rgba(255,255,255,0.9)', fontSize: 14, lineHeight: 20 },
});
