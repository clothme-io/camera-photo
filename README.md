# pose-capture-lab

Standalone Expo Dev Client app to prove VisionCamera + on-device pose gating for ClothME size photos.

## Locked product rules

- **Front silhouette:** goalpost (arms out, elbows ~90°, forearms up)
- **Side silhouette:** profile, elbows up / hands at head
- **Gates (all required):** Single person · Head · Shoulders · Elbow · Hips · Feet · Pose Correct
  - **Feet:** ankles in frame (front: both; side: ≥1). Knees alone are not enough — needed for height estimation.
- **Countdown:** fixed **3 → 2 → 1 → 0** auto-snap; **pauses** when any gate is red; resume when all green; shows “Countdown paused”
- **Silhouette:** stroke-only outline — gray until ready, green when ready
- **Multi-person:** alert + pause (Apple Vision path currently reports the primary person only)
- **Depth:** MiDaS-small TFLite on the final keep-photo; camera hardware depth as fallback
- **Accept / Retake** after capture; front/back flip

## Live pose approach (why not TFLite)

JS / TFLite MoveNet on camera frames caused **Jetsam memory kills** on iPhone 11 and either lagged or crashed when sped up.

The supported path is **OS-native pose in a VisionCamera frame processor**:

- **iOS:** Apple Vision [`VNDetectHumanBodyPoseRequest`](https://developer.apple.com/documentation/vision/vndetecthumanbodyposerequest) (Neural Engine, no model bundle)
- **Android:** Google ML Kit Pose Detection
- Package: [`react-native-nitro-pose-exercises`](https://github.com/Gautham495/react-native-nitro-pose-exercises) — VisionCamera v5 + Nitro, `useAsyncRunner` + `processFrameIOS` / `processFrameAndroid`, YUV frames (no RGB copies)

VisionCamera’s own guidance: heavy ML belongs in **native frame processor plugins**, not JS pixel pipelines.

## Run (physical device required)

Native module changed — you **must rebuild** the Dev Client (Metro alone is not enough):

```bash
cd pose-capture-lab
npm install
cd ios && pod install && cd ..
npx expo run:ios --device
```

MiDaS (capture-only) is **downloaded at runtime**: Qualcomm **Midas-V2 w8a8** TFLite (~17 MB zip → ~17 MB model) from QAI Hub public assets. Not bundled. Offline: depth is skipped until download succeeds.

## Structure

- `src/pose/` — readiness gates, native live pose (`useNativeLivePose`), landmark map, MiDaS
- `src/camera/` — VisionCamera UI, countdown, silhouette, Accept/Retake
- `src/capture/` — payload builder
