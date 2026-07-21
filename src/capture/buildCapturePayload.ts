import type { PoseFrameResult, PoseType } from '../pose/types';

export type DepthSummary = {
  source: 'midas' | 'camera' | 'none';
  modelId?: string;
  width?: number;
  height?: number;
  min?: number;
  max?: number;
  /** Optional path to saved depth binary / json */
  uri?: string;
};

export type CapturePayload = {
  poseType: PoseType;
  imageUri: string;
  capturedAt: string;
  camera: {
    position: 'front' | 'back';
    width?: number;
    height?: number;
  };
  pose: PoseFrameResult | null;
  depthAvailable: boolean;
  depth?: DepthSummary;
};

export function buildCapturePayload(input: {
  poseType: PoseType;
  imageUri: string;
  pose: PoseFrameResult | null;
  cameraPosition?: 'front' | 'back';
  width?: number;
  height?: number;
  depth?: DepthSummary;
}): CapturePayload {
  const depth = input.depth ?? { source: 'none' as const };
  return {
    poseType: input.poseType,
    imageUri: input.imageUri,
    capturedAt: new Date().toISOString(),
    camera: {
      position: input.cameraPosition ?? 'front',
      width: input.width,
      height: input.height,
    },
    pose: input.pose,
    depthAvailable: depth.source !== 'none',
    depth,
  };
}
