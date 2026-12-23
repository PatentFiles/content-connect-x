# Hands-free face scan — capture and safety contract

Updated December 23, 2026.

## Experience
The user taps **Open face scanner**, grants camera permission, centers their face in the oval, and looks straight ahead. The UI automatically captures six camera frames while a fuchsia/brand-accent scanner line travels **from forehead to chin**. No head movement, left/right challenge, or second capture button is required. The sequence lasts approximately 4.2 seconds plus camera permission and upload time. Camera tracks stop on capture, cancellation, navigating away, and unmount.

The client submits a `challenge_type: "face_scan"` JSON payload with six numbered scan phases, monotonic frame timestamps, the server-issued `challenge_id`, and existing session binding values. The backend rejects obsolete `head_turn` packets, duplicate frames, bad timing, evidence hash changes, and mismatched sessions. Document OCR/barcode/MRZ, legal-name checks, ID-to-selfie facial comparison, frame-to-frame matching, and existing age restrictions remain part of the verified pipeline.

## Mandatory anti-spoofing limitation
A moving line is a **visual cue**, not depth sensing or presentation-attack detection (PAD). Six frames from a webcam or the upstream engine's JPEG-file heuristic cannot distinguish a live face reliably from a photo, screen replay or manipulated camera feed. The pinned engine's optional ONNX deepfake detector may return a neutral result when its model is absent; that is not proof of liveness.

**Automatic adult admission is fail-closed.** The worker currently reports `pad_verified: false` and `liveness_passed: false` for the new passive scan. The trusted backend returns `review_required / passive_liveness_unverified` even when OCR, ID face match and frame continuity succeed. Do **not** change these flags to true using client code, arbitrary thresholds, a visually successful animation or a synthetic test. The existing `ccx_idv_config.enabled` production gate remains disabled.

Before enabling automatic approval, commission a validated passive PAD integration with representative genuine/spoof testing, camera-injection controls, threshold calibration, privacy and retention review, and server-verifiable results bound to the same session. The operator's private pilot and consent documents must be reapproved; do not treat its test results as member admission.

## Release checks
- Run `npm run test:unit`, `npm run typecheck`, `npm run build`, and the actual Chromium onboarding regression.
- Build and smoke-test the ID-only Railway Docker worker (including OCR startup). Deploy worker and Supabase `identity-verification` and `identity-pilot` handlers together; test their versioned capture protocol.
- Publish the React frontend through the existing Bolt project; GitHub merges alone do not publish it.
- Repeat an authorized mobile camera test with no actual member approval, and confirm permission/cancellation/cleanup and private Storage boundaries.
