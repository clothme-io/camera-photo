import { evaluateReadiness } from './readiness';
import type { PersonPose, PoseFrameResult } from './types';
import { COCO_KEYPOINT_NAMES } from './types';

function personWith(
  scores: Partial<Record<(typeof COCO_KEYPOINT_NAMES)[number], number>>,
): PersonPose {
  return {
    keypoints: COCO_KEYPOINT_NAMES.map((name) => ({
      name,
      x: 0.5,
      y: 0.5,
      score: scores[name] ?? 0,
    })),
  };
}

function frame(persons: PersonPose[]): PoseFrameResult {
  return { persons, modelId: 'test', timestampMs: Date.now() };
}

describe('evaluateReadiness', () => {
  it('fails when two people are present', () => {
    const result = evaluateReadiness(
      frame([
        personWith({ nose: 0.9, left_hip: 0.9, right_hip: 0.9, left_elbow: 0.9 }),
        personWith({ nose: 0.9 }),
      ]),
      'front',
    );
    expect(result.multiPerson).toBe(true);
    expect(result.ready).toBe(false);
  });

  it('requires both hips on front', () => {
    const result = evaluateReadiness(
      frame([
        personWith({
          nose: 0.9,
          left_hip: 0.9,
          right_hip: 0.1,
          left_elbow: 0.9,
        }),
      ]),
      'front',
    );
    expect(result.ready).toBe(false);
    expect(result.checks.find((c) => c.id === 'waist')?.passed).toBe(false);
  });

  it('passes front when head, both hips, and one elbow are visible', () => {
    const result = evaluateReadiness(
      frame([
        personWith({
          nose: 0.9,
          left_hip: 0.9,
          right_hip: 0.9,
          right_elbow: 0.8,
        }),
      ]),
      'front',
    );
    expect(result.ready).toBe(true);
  });

  it('allows one hip on side', () => {
    const result = evaluateReadiness(
      frame([
        personWith({
          left_eye: 0.9,
          left_hip: 0.9,
          left_elbow: 0.9,
        }),
      ]),
      'side',
    );
    expect(result.ready).toBe(true);
  });
});
