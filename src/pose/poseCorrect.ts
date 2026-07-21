import type { PersonPose, PoseType } from './types';

const VIS = 0.3;

function kp(person: PersonPose, name: PersonPose['keypoints'][number]['name']) {
  return person.keypoints.find((k) => k.name === name);
}

function angleDeg(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag < 1e-6) return 0;
  const cos = Math.min(1, Math.max(-1, dot / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Advisory→required pose coaching (option B):
 * Front goalpost: upper arms out, elbows bent ~60–120°.
 * Side elbows-up: at least one elbow clearly bent / raised.
 */
export function evaluatePoseCorrect(
  person: PersonPose,
  poseType: PoseType,
): { passed: boolean; detail: string } {
  if (poseType === 'front') {
    const lShoulder = kp(person, 'left_shoulder');
    const rShoulder = kp(person, 'right_shoulder');
    const lElbow = kp(person, 'left_elbow');
    const rElbow = kp(person, 'right_elbow');
    const lWrist = kp(person, 'left_wrist');
    const rWrist = kp(person, 'right_wrist');

    const leftOk =
      !!lShoulder &&
      !!lElbow &&
      !!lWrist &&
      lShoulder.score >= VIS &&
      lElbow.score >= VIS &&
      lWrist.score >= VIS &&
      (() => {
        const elbowAngle = angleDeg(lShoulder, lElbow, lWrist);
        return elbowAngle >= 60 && elbowAngle <= 120;
      })();

    const rightOk =
      !!rShoulder &&
      !!rElbow &&
      !!rWrist &&
      rShoulder.score >= VIS &&
      rElbow.score >= VIS &&
      rWrist.score >= VIS &&
      (() => {
        const elbowAngle = angleDeg(rShoulder, rElbow, rWrist);
        return elbowAngle >= 60 && elbowAngle <= 120;
      })();

    // Goalpost: both sides ideally; accept if both elbows bent in range
    const passed = leftOk && rightOk;
    return {
      passed,
      detail: passed
        ? 'Goalpost elbows OK'
        : 'Bend both elbows ~90° (goalpost)',
    };
  }

  // Side: at least one elbow bent (hands toward head)
  const sides: Array<['left' | 'right', boolean]> = (
    ['left', 'right'] as const
  ).map((side) => {
    const shoulder = kp(person, `${side}_shoulder`);
    const elbow = kp(person, `${side}_elbow`);
    const wrist = kp(person, `${side}_wrist`);
    if (
      !shoulder ||
      !elbow ||
      !wrist ||
      shoulder.score < VIS ||
      elbow.score < VIS ||
      wrist.score < VIS
    ) {
      return [side, false];
    }
    const elbowAngle = angleDeg(shoulder, elbow, wrist);
    // Raised/bent arm rather than straight hanging (~180°)
    return [side, elbowAngle >= 40 && elbowAngle <= 130];
  });

  const passed = sides.some(([, ok]) => ok);
  return {
    passed,
    detail: passed ? 'Elbows-up OK' : 'Raise elbow / hand toward head',
  };
}
