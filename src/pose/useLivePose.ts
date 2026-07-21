import { useCallback, useEffect, useRef, useState } from 'react';
import { useTensorflowModel } from 'react-native-fast-tflite';
import type { PoseFrameResult } from './types';
import { frameFromMoveNet } from './movenetParse';
import { POSE_TFLITE_DELEGATES } from './tfliteDelegates';
import { resizeRgbUint8 } from './rgbUtils';

/**
 * MoveNet SinglePose Lightning int8 — uint8 192×192×3 → float32 17×3.
 * Inference runs on the JS thread only.
 */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const MOVENET = require('../../assets/models/movenet_lightning_int8.tflite');

export const MOVENET_INPUT = { width: 192, height: 192 } as const;
const EXPECTED_BYTES = MOVENET_INPUT.width * MOVENET_INPUT.height * 3;

export function useLivePose() {
  const plugin = useTensorflowModel(MOVENET, POSE_TFLITE_DELEGATES);
  const model = plugin.state === 'loaded' ? plugin.model : undefined;
  const [frame, setFrame] = useState<PoseFrameResult | null>(null);
  const busyRef = useRef(false);
  const loggedOnce = useRef(false);

  useEffect(() => {
    if (model == null) return;
    const input = model.inputs[0];
    const output = model.outputs[0];
    console.log(
      `MoveNet ready: in ${input?.dataType}[${input?.shape}] → out ${output?.dataType}[${output?.shape}]`,
    );
  }, [model]);

  /**
   * Accept packed RGB uint8 at any size; resize to 192² then run MoveNet.
   */
  const processRgbFrame = useCallback(
    (rgb: ArrayBuffer, width: number, height: number) => {
      if (model == null || busyRef.current) return;
      busyRef.current = true;
      try {
        const src = new Uint8Array(rgb);
        const u8 =
          width !== MOVENET_INPUT.width || height !== MOVENET_INPUT.height
            ? resizeRgbUint8(
                src,
                width,
                height,
                MOVENET_INPUT.width,
                MOVENET_INPUT.height,
              )
            : src;

        if (u8.byteLength < EXPECTED_BYTES) {
          console.warn(
            `MoveNet input too small: ${u8.byteLength} < ${EXPECTED_BYTES}`,
          );
          return;
        }

        const packed = new Uint8Array(EXPECTED_BYTES);
        packed.set(u8.subarray(0, EXPECTED_BYTES));

        const outputs = model.runSync([packed.buffer]);
        const tensor = outputs[0];
        if (tensor == null) return;
        const next = frameFromMoveNet({
          output: new Float32Array(tensor),
          timestampMs: Date.now(),
        });
        if (!loggedOnce.current) {
          loggedOnce.current = true;
          const nose = next.persons[0]?.keypoints.find((k) => k.name === 'nose');
          console.log(
            `MoveNet first result: persons=${next.persons.length} nose=${nose?.score?.toFixed(2) ?? 'n/a'}`,
          );
        }
        setFrame(next);
      } catch (e) {
        console.warn('MoveNet inference failed', e);
      } finally {
        busyRef.current = false;
      }
    },
    [model],
  );

  const modelReady = plugin.state === 'loaded';
  const modelError = plugin.state === 'error' ? plugin.error : null;

  return {
    frame,
    processRgbFrame,
    modelReady,
    modelError,
    modelStatus: modelReady
      ? ('ready' as const)
      : modelError
        ? ('error' as const)
        : ('loading' as const),
  };
}

export function buildPoseResultFromMoveNet(input: {
  personCount?: number;
  movenetOutput?: ArrayBuffer | null;
}): PoseFrameResult {
  return frameFromMoveNet({
    personCount: input.personCount,
    output: input.movenetOutput
      ? new Float32Array(input.movenetOutput)
      : null,
    timestampMs: Date.now(),
  });
}
