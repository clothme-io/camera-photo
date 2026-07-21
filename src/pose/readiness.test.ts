import { evaluateReadiness, getFixAlertMessage } from './readiness';
import type { PersonPose, PoseFrameResult } from './types';
import { COCO_KEYPOINT_NAMES } from './types';

function personWith(
  scores: Partial<Record<(typeof COCO_KEYPOINT_NAMES)[number], number>>,
  coords?: Partial<
    Record<(typeof COCO_KEYPOINT_NAMES)[number], { x: number; y: number }>
  >,
): PersonPose {
  return {
    keypoints: COCO_KEYPOINT_NAMES.map((name) => ({
      name,
      x: coords?.[name]?.x ?? 0.5,
      y: coords?.[name]?.y ?? 0.5,
      score: scores[name] ?? 0,
    })),
  };
}

/** Goalpost-ish elbows ~90° */
function goalpostCoords() {
  return {
    left_shoulder: { x: 0.35, y: 0.35 },
    left_elbow: { x: 0.2, y: 0.35 },
    left_wrist: { x: 0.2, y: 0.2 },
    right_shoulder: { x: 0.65, y: 0.35 },
    right_elbow: { x: 0.8, y: 0.35 },
    right_wrist: { x: 0.8, y: 0.2 },
    nose: { x: 0.5, y: 0.2 },
    left_hip: { x: 0.4, y: 0.55 },
    right_hip: { x: 0.6, y: 0.55 },
  } as const;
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
    expect(getFixAlertMessage(result)).toMatch(/more than one person/i);
  });

  it('does not show a pause alert for no-person', () => {
    const result = evaluateReadiness(frame([]), 'front');
    expect(result.noPerson).toBe(true);
    expect(getFixAlertMessage(result)).toBeNull();
  });

  it('requires both hips on front', () => {
    const result = evaluateReadiness(
      frame([
        personWith(
          {
            nose: 0.9,
            left_hip: 0.9,
            right_hip: 0.1,
            left_elbow: 0.9,
            left_shoulder: 0.9,
            left_wrist: 0.9,
            right_elbow: 0.9,
            right_shoulder: 0.9,
            right_wrist: 0.9,
          },
          goalpostCoords(),
        ),
      ]),
      'front',
    );
    expect(result.ready).toBe(false);
    expect(result.checks.find((c) => c.id === 'hips')?.passed).toBe(false);
  });

  it('requires pose correct (option B)', () => {
    // Visible parts but arms straight down — not goalpost
    const result = evaluateReadiness(
      frame([
        personWith(
          {
            nose: 0.9,
            left_hip: 0.9,
            right_hip: 0.9,
            left_elbow: 0.9,
            right_elbow: 0.9,
            left_shoulder: 0.9,
            right_shoulder: 0.9,
            left_wrist: 0.9,
            right_wrist: 0.9,
          },
          {
            left_shoulder: { x: 0.4, y: 0.3 },
            left_elbow: { x: 0.4, y: 0.45 },
            left_wrist: { x: 0.4, y: 0.6 },
            right_shoulder: { x: 0.6, y: 0.3 },
            right_elbow: { x: 0.6, y: 0.45 },
            right_wrist: { x: 0.6, y: 0.6 },
          },
        ),
      ]),
      'front',
    );
    expect(result.checks.find((c) => c.id === 'pose')?.passed).toBe(false);
    expect(result.ready).toBe(false);
  });

  it('requires both shoulders on front', () => {
    const result = evaluateReadiness(
      frame([
        personWith(
          {
            nose: 0.9,
            left_hip: 0.9,
            right_hip: 0.9,
            left_elbow: 0.9,
            right_elbow: 0.9,
            left_shoulder: 0.9,
            right_shoulder: 0.1,
            left_wrist: 0.9,
            right_wrist: 0.9,
          },
          goalpostCoords(),
        ),
      ]),
      'front',
    );
    expect(result.ready).toBe(false);
    expect(result.checks.find((c) => c.id === 'shoulders')?.passed).toBe(
      false,
    );
  });

  it('passes front when all gates including pose correct are green', () => {
    const result = evaluateReadiness(
      frame([
        personWith(
          {
            nose: 0.9,
            left_hip: 0.9,
            right_hip: 0.9,
            left_elbow: 0.9,
            right_elbow: 0.9,
            left_shoulder: 0.9,
            right_shoulder: 0.9,
            left_wrist: 0.9,
            right_wrist: 0.9,
          },
          goalpostCoords(),
        ),
      ]),
      'front',
    );
    expect(result.ready).toBe(true);
    expect(getFixAlertMessage(result)).toBeNull();
  });
});
