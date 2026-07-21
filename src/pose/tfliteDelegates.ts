import type { TensorflowModelDelegate } from 'react-native-fast-tflite';

/**
 * react-native-fast-tflite on this build does not support Metal.
 * Empty = default CPU. Classic MiDaS TFLite Invokes on TensorFlowLiteC.
 */
export const POSE_TFLITE_DELEGATES: TensorflowModelDelegate[] = [];
export const DEPTH_TFLITE_DELEGATES: TensorflowModelDelegate[] = [];
