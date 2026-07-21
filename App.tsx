import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PoseCaptureScreen } from './src/camera/PoseCaptureScreen';
import type { CapturePayload } from './src/capture/buildCapturePayload';
import type { PoseType } from './src/pose/types';

export default function App() {
  const [session, setSession] = useState<PoseType | null>(null);
  const [lastCapture, setLastCapture] = useState<CapturePayload | null>(null);

  if (session) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <PoseCaptureScreen
          poseType={session}
          onClose={() => setSession(null)}
          onCaptured={(payload) => {
            setLastCapture(payload);
            setSession(null);
          }}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />
        <View style={styles.hero}>
          <Text style={styles.brand}>pose-capture-lab</Text>
          <Text style={styles.sub}>
            VisionCamera + on-device pose gates for ClothME size photos.
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.btn} onPress={() => setSession('front')}>
            <Text style={styles.btnTitle}>Front photo</Text>
            <Text style={styles.btnSub}>Goalpost · elbows · both hips</Text>
          </Pressable>
          <Pressable style={styles.btn} onPress={() => setSession('side')}>
            <Text style={styles.btnTitle}>Side photo</Text>
            <Text style={styles.btnSub}>Elbows up · profile</Text>
          </Pressable>
        </View>

        {lastCapture ? (
          <View style={styles.result}>
            <Text style={styles.resultTitle}>Last capture</Text>
            <Text style={styles.resultBody}>
              {lastCapture.poseType} · {lastCapture.camera.position} ·{' '}
              {lastCapture.capturedAt}
            </Text>
            <Text style={styles.resultBody} numberOfLines={2}>
              {lastCapture.imageUri}
            </Text>
            <Text style={styles.resultBody}>
              depth:{' '}
              {lastCapture.depthAvailable
                ? `${lastCapture.depth?.source}${
                    lastCapture.depth?.modelId
                      ? ` (${lastCapture.depth.modelId})`
                      : ''
                  }`
                : 'no'}
            </Text>
          </View>
        ) : (
          <Text style={styles.footnote}>
            Auto-capture countdown is 3s and only runs when all gates are green.
          </Text>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0B0F14',
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  hero: { marginTop: 48, gap: 12 },
  brand: {
    color: '#E8F1FF',
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  sub: {
    color: 'rgba(232,241,255,0.7)',
    fontSize: 16,
    lineHeight: 22,
    maxWidth: 320,
  },
  actions: { gap: 12 },
  btn: {
    backgroundColor: 'rgba(232,241,255,0.08)',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(232,241,255,0.12)',
  },
  btnTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  btnSub: { color: 'rgba(255,255,255,0.55)', marginTop: 4, fontSize: 14 },
  result: {
    gap: 4,
    padding: 16,
    borderRadius: 14,
    backgroundColor: 'rgba(61,220,151,0.12)',
  },
  resultTitle: { color: '#3DDC97', fontWeight: '700', marginBottom: 4 },
  resultBody: { color: 'rgba(255,255,255,0.8)', fontSize: 13 },
  footnote: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 13,
    lineHeight: 18,
  },
});
