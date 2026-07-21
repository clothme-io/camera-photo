import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ReadinessResult } from '../pose/types';

type Props = {
  readiness: ReadinessResult;
};

/** Gate checklist — shown under countdown / coaching copy. */
export function ReadinessPanel({ readiness }: Props) {
  return (
    <View style={styles.panel}>
      {readiness.checks.map((check) => (
        <Text
          key={check.id}
          style={[styles.row, check.passed ? styles.pass : styles.fail]}
        >
          {check.passed ? '✓' : '○'} {check.label}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 12,
    alignSelf: 'center',
    minWidth: 200,
  },
  row: {
    color: '#fff',
    fontSize: 13,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  pass: { color: '#3DDC97' },
  fail: { color: 'rgba(255,255,255,0.75)' },
});
