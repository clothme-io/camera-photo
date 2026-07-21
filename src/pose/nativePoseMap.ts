import type { Landmark } from 'react-native-nitro-pose-exercises';
import type { PoseFrameResult } from './types';
import { COCO_KEYPOINT_NAMES } from './types';

/**
 * MediaPipe-style landmark indices → COCO-17 names used by our gates.
 * Apple Vision fills these via react-native-nitro-pose-exercises.
 */
const MP_TO_COCO: Array<{
  mp: number;
  name: (typeof COCO_KEYPOINT_NAMES)[number];
}> = [
  { mp: 0, name: 'nose' },
  { mp: 2, name: 'left_eye' },
  { mp: 5, name: 'right_eye' },
  { mp: 7, name: 'left_ear' },
  { mp: 8, name: 'right_ear' },
  { mp: 11, name: 'left_shoulder' },
  { mp: 12, name: 'right_shoulder' },
  { mp: 13, name: 'left_elbow' },
  { mp: 14, name: 'right_elbow' },
  { mp: 15, name: 'left_wrist' },
  { mp: 16, name: 'right_wrist' },
  { mp: 23, name: 'left_hip' },
  { mp: 24, name: 'right_hip' },
  { mp: 25, name: 'left_knee' },
  { mp: 26, name: 'right_knee' },
  { mp: 27, name: 'left_ankle' },
  { mp: 28, name: 'right_ankle' },
];

export function landmarksToPoseFrame(
  landmarks: readonly Landmark[],
  timestampMs = Date.now(),
): PoseFrameResult {
  if (!landmarks.length) {
    return {
      persons: [],
      modelId: 'apple-vision-body-pose',
      timestampMs,
    };
  }

  const keypoints = MP_TO_COCO.map(({ mp, name }) => {
    const lm = landmarks[mp];
    return {
      name,
      x: lm?.x ?? 0,
      y: lm?.y ?? 0,
      score: Math.max(0, Math.min(1, lm?.visibility ?? 0)),
    };
  });

  const presenceIds = [0, 1, 2, 5, 6];
  let presence = 0;
  for (const i of presenceIds) {
    presence += keypoints[i]?.score ?? 0;
  }
  const avg =
    keypoints.reduce((s, k) => s + k.score, 0) / Math.max(1, keypoints.length);
  const score = Math.max(avg, presence / presenceIds.length);

  if (score < 0.12) {
    return {
      persons: [],
      modelId: 'apple-vision-body-pose',
      timestampMs,
    };
  }

  return {
    persons: [{ keypoints, score }],
    modelId: 'apple-vision-body-pose',
    timestampMs,
  };
}
