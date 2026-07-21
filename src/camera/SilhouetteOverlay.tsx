import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PoseType } from '../pose/types';

type Props = {
  poseType: PoseType;
  ready: boolean;
};

const GRAY = '#5F6368';
const GREEN = '#3DDC97';

/**
 * Body-outline coaching silhouette (stroke only — not stick, not filled).
 * Front = goalpost; side = elbows-up profile.
 * Gray until gates pass, then green. Sized to fill the camera frame.
 *
 * Drawn in screen space against a CSS-mirrored front preview (see
 * PoseCaptureScreen) so side profile facing matches what the user sees.
 */
export function SilhouetteOverlay({ poseType, ready }: Props) {
  const stroke = ready ? GREEN : GRAY;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 200 360"
        preserveAspectRatio="xMidYMid meet"
      >
        {poseType === 'front' ? (
          <FrontGoalpostOutline stroke={stroke} />
        ) : (
          <SideElbowsUpOutline stroke={stroke} />
        )}
      </Svg>
    </View>
  );
}

/** Continuous body contour matching the front goalpost sketch. */
function FrontGoalpostOutline({ stroke }: { stroke: string }) {
  return (
    <Path
      d={[
        // Head (oval)
        'M 100 22',
        'C 118 22 132 36 132 52',
        'C 132 68 118 82 100 82',
        'C 82 82 68 68 68 52',
        'C 68 36 82 22 100 22',
        'Z',
        // Neck + outer body (clockwise from left neck)
        'M 88 82',
        'L 88 96',
        // Left shoulder → upper arm out → forearm up → hand
        'L 52 100',
        'L 42 58',
        'L 28 58',
        'L 38 110',
        'L 58 118',
        // Left torso / hip
        'L 70 175',
        // Left leg (feet 10px above prior bottom)
        'L 48 308',
        'L 68 312',
        'L 86 190',
        // Crotch / right leg
        'L 114 190',
        'L 132 312',
        'L 152 308',
        'L 130 175',
        // Right torso / hip → right arm
        'L 142 118',
        'L 162 110',
        'L 172 58',
        'L 158 58',
        'L 148 100',
        'L 112 96',
        'L 112 82',
        'Z',
      ].join(' ')}
      stroke={stroke}
      strokeWidth="2.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    />
  );
}

/** Side profile body outline with near arm raised (elbows-up). */
function SideElbowsUpOutline({ stroke }: { stroke: string }) {
  return (
    <Path
      d={[
        // Head
        'M 118 24',
        'C 134 24 146 38 146 54',
        'C 146 70 134 82 118 82',
        'C 102 82 90 70 90 54',
        'C 90 38 102 24 118 24',
        'Z',
        // Neck → back → leg → front → raised arm
        'M 110 82',
        'L 108 98',
        // Back of torso
        'L 100 175',
        // Back leg (feet 10px above prior bottom)
        'L 88 308',
        'L 108 312',
        'L 118 200',
        // Front leg hint
        'L 128 308',
        'L 146 304',
        'L 132 175',
        // Front torso up to shoulder
        'L 138 115',
        // Raised forearm / hand toward head
        'L 168 78',
        'L 158 68',
        'L 138 98',
        'L 126 96',
        'L 126 82',
        'Z',
      ].join(' ')}
      stroke={stroke}
      strokeWidth="2.5"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFill,
    // Keep current size; nudge down so the head isn't clipped at the top
    transform: [{ scale: 1.35 }, { translateY: 40 }],
  },
});
