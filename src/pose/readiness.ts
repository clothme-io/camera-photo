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

/**
 * Client readiness gates aligned with relaxed size-api rules:
 * - exactly 1 person
 * - head (nose or either eye)
 * - front: both hips; side: at least one hip
 * - at least one elbow
 *
 * Silhouette / goalpost coaching is UI-only; not enforced here as hard geometry.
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
      checks: [
        {
          id: 'person',
          label: 'One person',
          passed: false,
          detail: 'Waiting for pose model…',
        },
      ],
    };
  }

  const personCount = frame.persons.length;
  const multiPerson = personCount > 1;
  const noPerson = personCount === 0;
  const person = frame.persons[0];

  const checks: ReadinessCheck[] = [];

  checks.push({
    id: 'person',
    label: 'One person',
    passed: personCount === 1,
    detail: noPerson
      ? 'No person detected'
      : multiPerson
        ? `${personCount} people detected`
        : 'OK',
  });

  if (!person || personCount !== 1) {
    return {
      ready: false,
      personCount,
      multiPerson,
      noPerson,
      checks: [
        ...checks,
        { id: 'head', label: 'Head', passed: false },
        {
          id: 'waist',
          label: poseType === 'front' ? 'Waist (both hips)' : 'Waist',
          passed: false,
        },
        { id: 'elbow', label: 'Elbow (≥1)', passed: false },
      ],
    };
  }

  const head =
    visible(person, 'nose', visibilityThreshold) ||
    visible(person, 'left_eye', visibilityThreshold) ||
    visible(person, 'right_eye', visibilityThreshold);

  checks.push({
    id: 'head',
    label: 'Head',
    passed: head,
    detail: head ? 'OK' : 'Face / head not visible',
  });

  const leftHip = visible(person, 'left_hip', visibilityThreshold);
  const rightHip = visible(person, 'right_hip', visibilityThreshold);
  const waist =
    poseType === 'front' ? leftHip && rightHip : leftHip || rightHip;

  checks.push({
    id: 'waist',
    label: poseType === 'front' ? 'Waist (both hips)' : 'Waist (≥1 hip)',
    passed: waist,
    detail: waist
      ? 'OK'
      : poseType === 'front'
        ? 'Both hips required'
        : 'At least one hip required',
  });

  const elbow =
    visible(person, 'left_elbow', visibilityThreshold) ||
    visible(person, 'right_elbow', visibilityThreshold);

  checks.push({
    id: 'elbow',
    label: 'Elbow (≥1)',
    passed: elbow,
    detail: elbow ? 'OK' : 'Raise at least one elbow into view',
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
