import { landmarksToPoseFrame } from './nativePoseMap';
import type { Landmark } from 'react-native-nitro-pose-exercises';

describe('landmarksToPoseFrame', () => {
  it('maps MediaPipe-index landmarks into a single person when confident', () => {
    const landmarks = Array.from({ length: 34 }, () => ({
      x: 0,
      y: 0,
      z: 0,
      visibility: 0,
    })) as Landmark[];

    landmarks[0] = { x: 0.5, y: 0.2, z: 0, visibility: 0.9 };
    landmarks[11] = { x: 0.35, y: 0.35, z: 0, visibility: 0.9 };
    landmarks[12] = { x: 0.65, y: 0.35, z: 0, visibility: 0.9 };
    landmarks[23] = { x: 0.4, y: 0.55, z: 0, visibility: 0.9 };
    landmarks[24] = { x: 0.6, y: 0.55, z: 0, visibility: 0.9 };

    const frame = landmarksToPoseFrame(landmarks);
    expect(frame.persons).toHaveLength(1);
    expect(frame.modelId).toBe('apple-vision-body-pose');
    expect(
      frame.persons[0].keypoints.find((k) => k.name === 'nose')?.score,
    ).toBeCloseTo(0.9);
  });

  it('returns no person when landmarks are empty', () => {
    expect(landmarksToPoseFrame([]).persons).toHaveLength(0);
  });
});
