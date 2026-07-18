/** COCO-17 keypoint names (MoveNet / YOLOv8-Pose order). */
export const COCO_KEYPOINT_NAMES = [
  'nose',
  'left_eye',
  'right_eye',
  'left_ear',
  'right_ear',
  'left_shoulder',
  'right_shoulder',
  'left_elbow',
  'right_elbow',
  'left_wrist',
  'right_wrist',
  'left_hip',
  'right_hip',
  'left_knee',
  'right_knee',
  'left_ankle',
  'right_ankle',
] as const;

export type CocoKeypointName = (typeof COCO_KEYPOINT_NAMES)[number];

export type PoseType = 'front' | 'side';

export type Keypoint = {
  name: CocoKeypointName;
  x: number;
  y: number;
  /** 0–1 confidence */
  score: number;
};

export type PersonPose = {
  keypoints: Keypoint[];
  /** Optional person detection score when multi-person model is used */
  score?: number;
};

export type PoseFrameResult = {
  persons: PersonPose[];
  modelId: string;
  timestampMs: number;
};

export type ReadinessCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail?: string;
};

export type ReadinessResult = {
  ready: boolean;
  personCount: number;
  checks: ReadinessCheck[];
  /** True when more than one person is detected */
  multiPerson: boolean;
  /** True when no person detected */
  noPerson: boolean;
};
