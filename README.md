# pose-capture-lab

Standalone Expo Dev Client app to prove VisionCamera + on-device pose gating for ClothME size photos.

## Locked product rules

- **Front silhouette:** goalpost (arms out, elbows ~90°, forearms up)
- **Side silhouette:** profile, elbows up / hands at head
- **Gates:** exactly 1 person; head; front waist = **both hips**; ≥1 elbow
- **Countdown:** auto-start **10s** when front or side camera opens; timer picker kept; shutter label **Start Countdown**
- **Multi-person:** overlay alert + capture blocked
- **Payload:** JPEG + keypoints JSON (+ depth when available later)
- **size-api:** relaxed to same minimum (UI does pose coaching)

## Run (physical device recommended)

```bash
cd pose-capture-lab
npm install
npx install-skia   # if skia libs missing
npx expo prebuild
npx expo run:ios --device
```

## Structure

- `src/pose/` — COCO-17 types, readiness rules, TFLite frame hook (stub until model wired)
- `src/camera/` — VisionCamera screen, countdown, silhouettes, alerts
- `src/capture/` — photo + keypoints package for future size-api upload
