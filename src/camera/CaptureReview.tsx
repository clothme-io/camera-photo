import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = {
  uri: string;
  depthLabel: string;
  /** Match front-camera CSS-mirrored preview (file itself stays natural). */
  mirrorHorizontally?: boolean;
  onRetake: () => void;
  onAccept: () => void;
};

export function CaptureReview({
  uri,
  depthLabel,
  mirrorHorizontally = false,
  onRetake,
  onAccept,
}: Props) {
  return (
    <View style={styles.root}>
      <Image
        source={{ uri }}
        style={[
          StyleSheet.absoluteFill,
          mirrorHorizontally ? styles.mirrorX : null,
        ]}
        resizeMode="cover"
      />
      <SafeAreaView style={styles.ui}>
        <Text style={styles.depth}>{depthLabel}</Text>
        <View style={styles.row}>
          <Pressable style={styles.retake} onPress={onRetake}>
            <Text style={styles.retakeText}>Retake</Text>
          </Pressable>
          <Pressable style={styles.accept} onPress={onAccept}>
            <Text style={styles.acceptText}>Accept</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  mirrorX: {
    transform: [{ scaleX: -1 }],
  },
  ui: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 20,
  },
  depth: {
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    marginBottom: 12,
    fontSize: 13,
  },
  row: { flexDirection: 'row', gap: 12 },
  retake: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  retakeText: { color: '#fff', fontSize: 17, fontWeight: '600' },
  accept: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: '#E8F1FF',
  },
  acceptText: { color: '#0B0F14', fontSize: 17, fontWeight: '700' },
});
