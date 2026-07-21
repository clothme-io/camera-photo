import { evaluatePoseCorrect } from './poseCorrect';
import type {
  Keypoint,
  PersonPose,
  PoseFrameResult,
  PoseType,
  ReadinessCheck,
  ReadinessResult,
} from './types';

const DEFAULT_VISIBILITY = 0.3;

function scoreOf(person: PersonPose, name: Keypoint['name']): number {
  return person.keypoints.find((k) => k.name === name)?.score ?? 0;
}

function visible(
  person: PersonPose,
  name: Keypoint['name'],
  threshold = DEFAULT_VISIBILITY,
): boolean {
  return scoreOf(person, name) >= threshold;
}

export type { ReadinessResult };

function baseChecks(poseType: PoseType): ReadinessCheck[] {
  return [
    {
      id: 'person',
      label: 'Single person',
      passed: false,
      detail: 'Waiting for pose…',
    },
    { id: 'head', label: 'Head visible', passed: false },
    {
      id: 'shoulders',
      label:
        poseType === 'front' ? 'Shoulders visible (both)' : 'Shoulders visible',
      passed: false,
    },
    { id: 'elbow', label: 'Elbow visible', passed: false },
    {
      id: 'hips',
      label: poseType === 'front' ? 'Hips visible (both)' : 'Hips visible',
      passed: false,
    },
    {
      id: 'feet',
      label: poseType === 'front' ? 'Feet visible (both)' : 'Feet visible',
      passed: false,
    },
    { id: 'pose', label: 'Pose Correct', passed: false },
  ];
}

/**
 * Required gates (all must be green for countdown):
 * - Single person
 * - Head visible
 * - Shoulders visible (front: both; side: ≥1)
 * - Elbow visible (≥1)
 * - Hips visible (front: both; side: ≥1)
 * - Feet visible (ankles — front: both; side: ≥1). Knees alone are not enough
 *   for height estimation; feet must be in frame.
 * - Pose Correct (goalpost / elbows-up)
 */
export function evaluateReadiness(
  frame: PoseFrameResult | null,
  poseType: PoseType,
  visibilityThreshold = DEFAULT_VISIBILITY,
): ReadinessResult {
  if (!frame) {
    return {
      ready: false,
      personCount: 0,
      multiPerson: false,
      noPerson: true,
      checks: baseChecks(poseType),
    };
  }

  const personCount = frame.persons.length;
  const multiPerson = personCount > 1;
  const noPerson = personCount === 0;
  const person = frame.persons[0];

  const checks: ReadinessCheck[] = [];

  checks.push({
    id: 'person',
    label: 'Single person',
    passed: personCount === 1,
    detail: noPerson
      ? 'No person detected'
      : multiPerson
        ? `${personCount} people — only you`
        : 'OK',
  });

  if (!person || personCount !== 1) {
    const rest = baseChecks(poseType).slice(1);
    return {
      ready: false,
      personCount,
      multiPerson,
      noPerson,
      checks: [checks[0], ...rest],
    };
  }

  // Head: face landmarks OR ears (profile / slight turn still counts)
  const head =
    visible(person, 'nose', visibilityThreshold) ||
    visible(person, 'left_eye', visibilityThreshold) ||
    visible(person, 'right_eye', visibilityThreshold) ||
    visible(person, 'left_ear', visibilityThreshold) ||
    visible(person, 'right_ear', visibilityThreshold);

  checks.push({
    id: 'head',
    label: 'Head visible',
    passed: head,
    detail: head ? 'OK' : 'Show your face / head',
  });

  const leftShoulder = visible(person, 'left_shoulder', visibilityThreshold);
  const rightShoulder = visible(person, 'right_shoulder', visibilityThreshold);
  const shoulders =
    poseType === 'front'
      ? leftShoulder && rightShoulder
      : leftShoulder || rightShoulder;

  checks.push({
    id: 'shoulders',
    label:
      poseType === 'front' ? 'Shoulders visible (both)' : 'Shoulders visible',
    passed: shoulders,
    detail: shoulders
      ? 'OK'
      : poseType === 'front'
        ? 'Both shoulders must be visible'
        : 'Show a shoulder',
  });

  const elbow =
    visible(person, 'left_elbow', visibilityThreshold) ||
    visible(person, 'right_elbow', visibilityThreshold);

  checks.push({
    id: 'elbow',
    label: 'Elbow visible',
    passed: elbow,
    detail: elbow ? 'OK' : 'Raise at least one elbow into view',
  });

  const leftHip = visible(person, 'left_hip', visibilityThreshold);
  const rightHip = visible(person, 'right_hip', visibilityThreshold);
  const hips =
    poseType === 'front' ? leftHip && rightHip : leftHip || rightHip;

  checks.push({
    id: 'hips',
    label: poseType === 'front' ? 'Hips visible (both)' : 'Hips visible',
    passed: hips,
    detail: hips
      ? 'OK'
      : poseType === 'front'
        ? 'Both hips must be visible'
        : 'Show your hip / waist',
  });

  // Feet: COCO/Vision ankles (toe landmarks unavailable on iOS Vision).
  // Knees in frame without ankles = cropped at shins — fail for height.
  const leftAnkle = visible(person, 'left_ankle', visibilityThreshold);
  const rightAnkle = visible(person, 'right_ankle', visibilityThreshold);
  const leftKnee = visible(person, 'left_knee', visibilityThreshold);
  const rightKnee = visible(person, 'right_knee', visibilityThreshold);
  const feet =
    poseType === 'front' ? leftAnkle && rightAnkle : leftAnkle || rightAnkle;
  const kneesVisible = leftKnee || rightKnee;

  checks.push({
    id: 'feet',
    label: poseType === 'front' ? 'Feet visible (both)' : 'Feet visible',
    passed: feet,
    detail: feet
      ? 'OK'
      : kneesVisible
        ? 'Step back — keep your feet in the frame (knees alone are not enough)'
        : poseType === 'front'
          ? 'Both feet must be in the frame'
          : 'Show your foot / ankle in the frame',
  });

  const pose = evaluatePoseCorrect(person, poseType);
  checks.push({
    id: 'pose',
    label: 'Pose Correct',
    passed: pose.passed,
    detail: pose.detail,
  });

  const ready = checks.every((c) => c.passed);

  return {
    ready,
    personCount,
    multiPerson,
    noPerson,
    checks,
  };
}

/**
 * Coaching line under the countdown while paused.
 * Do not surface "no person detected" — that message was noisy/false when
 * the detector lagged; gates still show Single person in the checklist.
 */
export function getFixAlertMessage(readiness: ReadinessResult): string | null {
  if (readiness.ready) return null;
  if (readiness.multiPerson) {
    return 'More than one person — others must leave the frame.';
  }
  if (readiness.noPerson) {
    return null;
  }
  const failed = readiness.checks.filter(
    (c) => !c.passed && c.id !== 'person',
  );
  if (failed.length === 0) return null;
  const first = failed[0];
  return first.detail ?? `Fix: ${first.label}`;
}
