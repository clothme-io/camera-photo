import { COCO_KEYPOINT_NAMES, type PersonPose, type PoseFrameResult } from './types';

/**
 * MoveNet SinglePose output [1,1,17,3]: each keypoint is [y, x, score]
 * in normalized image coordinates.
 */
export function personFromMoveNet(
  output: Float32Array | number[],
): PersonPose | null {
  // Expect 17 * 3 = 51 values
  if (output.length < 51) return null;

  const keypoints = COCO_KEYPOINT_NAMES.map((name, i) => {
    const base = i * 3;
    const y = Number(output[base]);
    const x = Number(output[base + 1]);
    const score = Number(output[base + 2]);
    return {
      name,
      x,
      y,
      score: Math.max(0, Math.min(1, score)),
    };
  });

  // Presence: nose / eyes / shoulders tend to fire when a face/upper body is in frame
  const presenceIds = [0, 1, 2, 5, 6]; // nose, eyes, shoulders
  let presence = 0;
  let presenceN = 0;
  for (const i of presenceIds) {
    presence += keypoints[i].score;
    presenceN += 1;
  }
  const avg =
    keypoints.reduce((s, k) => s + k.score, 0) / Math.max(1, keypoints.length);
  const presenceScore = presenceN > 0 ? presence / presenceN : avg;

  return { keypoints, score: Math.max(avg, presenceScore) };
}

export function frameFromMoveNet(input: {
  output?: Float32Array | number[] | null;
  /** Override person count (e.g. from a separate detector). */
  personCount?: number;
  timestampMs?: number;
}): PoseFrameResult {
  const person =
    input.output != null ? personFromMoveNet(input.output) : null;
  const inferredCount =
    input.personCount != null
      ? input.personCount
      : person && (person.score ?? 0) >= 0.15
        ? 1
        : 0;

  if (inferredCount > 1) {
    return {
      persons: Array.from({ length: inferredCount }, () => ({
        keypoints: COCO_KEYPOINT_NAMES.map((name) => ({
          name,
          x: 0,
          y: 0,
          score: 0,
        })),
        score: 0.5,
      })),
      modelId: 'movenet-singlepose-lightning-int8',
      timestampMs: input.timestampMs ?? Date.now(),
    };
  }

  if (inferredCount === 1 && person) {
    return {
      persons: [person],
      modelId: 'movenet-singlepose-lightning-int8',
      timestampMs: input.timestampMs ?? Date.now(),
    };
  }

  return {
    persons: [],
    modelId: 'movenet-singlepose-lightning-int8',
    timestampMs: input.timestampMs ?? Date.now(),
  };
}
