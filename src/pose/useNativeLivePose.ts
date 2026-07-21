import { useEffect, useState } from 'react';
import {
  MOUNTAIN_POSE_CONFIG,
  nitroPoseExercises,
} from 'react-native-nitro-pose-exercises';
import type { PoseFrameResult } from './types';
import { landmarksToPoseFrame } from './nativePoseMap';

/** Match package frame throttle (~every 3rd frame @ 30fps ≈ 10 Hz). */
const LANDMARK_POLL_MS = 100;

type Options = {
  /** When false, stop reading landmarks (e.g. review screen / camera paused). */
  pollingEnabled?: boolean;
};

/**
 * OS-native live pose (Apple Vision / ML Kit).
 *
 * Official pattern from react-native-nitro-pose-exercises:
 * - worklet only calls processFrameIOS / processFrameAndroid
 * - React state is updated from the JS thread (callbacks + reading `.landmarks`)
 * - Do NOT call scheduleOnRN / runOnJS from the frame processor
 *
 * @see https://github.com/Gautham495/react-native-nitro-pose-exercises
 */
export function useNativeLivePose(options: Options = {}) {
  const { pollingEnabled = true } = options;
  const [frame, setFrame] = useState<PoseFrameResult | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await nitroPoseExercises.initialize('');
        if (cancelled) return;

        nitroPoseExercises.loadExercise({
          ...MOUNTAIN_POSE_CONFIG,
          visibilityThreshold: 0.25,
          holdDurationMs: 60 * 60 * 1000,
        });

        nitroPoseExercises.onPoseLost = () => {
          if (!cancelled) {
            setFrame({
              persons: [],
              modelId: 'apple-vision-body-pose',
              timestampMs: Date.now(),
            });
          }
        };

        nitroPoseExercises.onPoseRegained = () => {
          if (cancelled) return;
          try {
            setFrame(landmarksToPoseFrame(nitroPoseExercises.landmarks));
          } catch (e) {
            console.warn('Failed to read native landmarks', e);
          }
        };

        // Detection only runs while status is active/countdown — keep session alive.
        nitroPoseExercises.onSessionComplete = () => {
          if (!cancelled) {
            try {
              nitroPoseExercises.startSession(99_999, 0);
            } catch (e) {
              console.warn('Failed to restart native pose session', e);
            }
          }
        };

        nitroPoseExercises.startSession(99_999, 0);
        if (cancelled) return;

        setModelReady(true);
        console.log('Native pose engine ready (Apple Vision / ML Kit)');
      } catch (e) {
        if (!cancelled) {
          setModelError(e instanceof Error ? e : new Error(String(e)));
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        nitroPoseExercises.release();
      } catch {
        // ignore
      }
      setModelReady(false);
    };
  }, []);

  useEffect(() => {
    if (!modelReady || !pollingEnabled) return;

    const publishFromNative = () => {
      try {
        setFrame(landmarksToPoseFrame(nitroPoseExercises.landmarks));
      } catch (e) {
        console.warn('Failed to read native landmarks', e);
      }
    };

    publishFromNative();
    const pollTimer = setInterval(publishFromNative, LANDMARK_POLL_MS);
    return () => clearInterval(pollTimer);
  }, [modelReady, pollingEnabled]);

  return {
    frame,
    modelReady,
    modelError,
    modelStatus: modelReady
      ? ('ready' as const)
      : modelError
        ? ('error' as const)
        : ('loading' as const),
  };
}
