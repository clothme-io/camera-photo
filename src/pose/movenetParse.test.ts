import { personFromMoveNet, frameFromMoveNet } from './movenetParse';

describe('movenetParse', () => {
  it('maps 17 keypoints from [y,x,score] layout', () => {
    const out = new Float32Array(51);
    // nose
    out[0] = 0.2;
    out[1] = 0.5;
    out[2] = 0.9;
    // left_hip index 11
    out[11 * 3] = 0.6;
    out[11 * 3 + 1] = 0.4;
    out[11 * 3 + 2] = 0.8;

    const person = personFromMoveNet(out);
    expect(person).not.toBeNull();
    expect(person!.keypoints[0].name).toBe('nose');
    expect(person!.keypoints[0].x).toBeCloseTo(0.5);
    expect(person!.keypoints[0].y).toBeCloseTo(0.2);
    expect(person!.keypoints[0].score).toBeCloseTo(0.9);
    expect(person!.keypoints[11].name).toBe('left_hip');
    expect(person!.keypoints[11].x).toBeCloseTo(0.4);
    expect(person!.keypoints[11].y).toBeCloseTo(0.6);
    expect(person!.keypoints[11].score).toBeCloseTo(0.8);
  });

  it('returns empty persons when confidence is low', () => {
    const out = new Float32Array(51); // all zeros
    const frame = frameFromMoveNet({ output: out });
    expect(frame.persons).toHaveLength(0);
  });
});
