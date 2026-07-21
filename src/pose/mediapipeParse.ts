import { COCO_KEYPOINT_NAMES, type PersonPose, type PoseFrameResult } from './types';

/** BlazePose landmark index → COCO-17 name */
const BLAZE_TO_COCO: Array<{ blaze: number; coco: (typeof COCO_KEYPOINT_NAMES)[number] }> = [
  { blaze: 0, coco: 'nose' },
  { blaze: 2, coco: 'left_eye' },
  { blaze: 5, coco: 'right_eye' },
  { blaze: 7, coco: 'left_ear' },
  { blaze: 8, coco: 'right_ear' },
  { blaze: 11, coco: 'left_shoulder' },
  { blaze: 12, coco: 'right_shoulder' },
  { blaze: 13, coco: 'left_elbow' },
  { blaze: 14, coco: 'right_elbow' },
  { blaze: 15, coco: 'left_wrist' },
  { blaze: 16, coco: 'right_wrist' },
  { blaze: 23, coco: 'left_hip' },
  { blaze: 24, coco: 'right_hip' },
  { blaze: 25, coco: 'left_knee' },
  { blaze: 26, coco: 'right_knee' },
  { blaze: 27, coco: 'left_ankle' },
  { blaze: 28, coco: 'right_ankle' },
];

const LANDMARK_STRIDE = 5; // x, y, z, visibility, presence
const PERSON_SCORE_THRESH = 0.5;
const DET_SCORE_THRESH = 0.45;

/**
 * Count people from MediaPipe pose_detector outputs:
 * boxes [N*12], scores [N]
 */
export function countPersonsFromDetector(
  boxes: Float32Array | number[],
  scores: Float32Array | number[],
  scoreThresh = DET_SCORE_THRESH,
): number {
  let count = 0;
  const n = scores.length;
  for (let i = 0; i < n; i++) {
    if (scores[i] >= scoreThresh) count += 1;
  }
  return count;
}

/**
 * Parse MediaPipe pose_landmarks Identity [195] → COCO-17 person.
 * Layout per landmark: x, y, z, visibility, presence (normalized x/y).
 */
export function personFromLandmarks(
  landmarks: Float32Array | number[],
  personScore = 1,
): PersonPose | null {
  if (landmarks.length < 33 * LANDMARK_STRIDE) return null;

  const byName = new Map<string, { x: number; y: number; score: number }>();
  for (const { blaze, coco } of BLAZE_TO_COCO) {
    const base = blaze * LANDMARK_STRIDE;
    const x = Number(landmarks[base]);
    const y = Number(landmarks[base + 1]);
    const visibility = Number(landmarks[base + 3] ?? 0);
    const presence = Number(landmarks[base + 4] ?? visibility);
    const score = Math.max(0, Math.min(1, Math.max(visibility, presence)));
    byName.set(coco, { x, y, score });
  }

  const keypoints = COCO_KEYPOINT_NAMES.map((name) => {
    const hit = byName.get(name);
    return {
      name,
      x: hit?.x ?? 0,
      y: hit?.y ?? 0,
      score: hit?.score ?? 0,
    };
  });

  return { keypoints, score: personScore };
}

export function frameFromMediaPipe(input: {
  personCount: number;
  landmarks?: Float32Array | number[] | null;
  landmarkScore?: number;
  timestampMs?: number;
}): PoseFrameResult {
  const persons: PersonPose[] = [];
  if (input.personCount === 1 && input.landmarks) {
    const person = personFromLandmarks(
      input.landmarks,
      input.landmarkScore ?? 1,
    );
    if (person) persons.push(person);
  } else if (input.personCount > 1) {
    // Placeholder persons so readiness sees multiPerson
    for (let i = 0; i < input.personCount; i++) {
      persons.push({
        keypoints: COCO_KEYPOINT_NAMES.map((name) => ({
          name,
          x: 0,
          y: 0,
          score: 0,
        })),
        score: PERSON_SCORE_THRESH,
      });
    }
  }

  return {
    persons,
    modelId: 'mediapipe-pose-landmarker-lite',
    timestampMs: input.timestampMs ?? Date.now(),
  };
}
