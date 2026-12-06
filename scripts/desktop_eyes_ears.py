#!/usr/bin/env python3
"""
ProofCut Desktop Eyes & Ears Local Engine (Portable Desktop Module)

Implements the local desktop beginnings:
  - faster-whisper speech-to-text transcription with timestamps
  - OpenCV YuNet face detection & subject center tracking for 9:16 reframe
  - numpy onset-envelope BPM / beat grid estimation
  - RMS / peak / clipping loudness gate

Usage (on local creator computer with dependencies installed):
  python3 scripts/desktop_eyes_ears.py <video_or_audio_path> [--yunet-model face_detection_yunet_2023mar.onnx]

In AI Studio cloud preview (where faster-whisper, cv2, and numpy are not installed),
ProofCut detects this honestly in the Engine Registry and runs its built-in
FFmpeg 4.4.2 + Gemini/OpenAI Vision + Gemini Transcribe + PCM DSP fallback instead.
"""

import json
import math
import os
import subprocess
import sys
import tempfile


def check_capabilities():
    caps = {}
    for mod in ("faster_whisper", "cv2", "numpy"):
        try:
            __import__(mod)
            caps[mod] = True
        except Exception:
            caps[mod] = False
    return caps


def run_faster_whisper(media_path: str):
    from faster_whisper import WhisperModel

    model = WhisperModel("base", device="cpu", compute_type="int8")
    segments, info = model.transcribe(media_path, vad_filter=True)
    lines = []
    for seg in segments:
        lines.append({
            "startSec": round(float(seg.start), 2),
            "endSec": round(float(seg.end), 2),
            "text": seg.text.strip(),
            "sttEngine": "faster-whisper (base/int8)",
        })
    return {"language": getattr(info, "language", "unknown"), "lines": lines}


def run_yunet_face_track(video_path: str, model_path: str | None = None, sample_every_sec: float = 1.0):
    import cv2

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return {"detected": False, "note": "Could not open video for YuNet face tracking.", "points": []}

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 1920)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 1080)

    if not model_path or not os.path.exists(model_path):
        cap.release()
        return {
            "detected": False,
            "note": "YuNet ONNX model file not provided; supply --yunet-model face_detection_yunet_2023mar.onnx on desktop.",
            "points": [],
        }

    detector = cv2.FaceDetectorYN.create(model_path, "", (width, height), 0.7, 0.3, 500)
    step_frames = max(1, int(fps * sample_every_sec))
    points = []
    idx = 0
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if idx % step_frames == 0:
            _, faces = detector.detect(frame)
            if faces is not None and len(faces) > 0:
                x, y, w, h = faces[0][:4]
                cx = max(0.0, min(1.0, (x + w / 2.0) / float(width)))
                cy = max(0.0, min(1.0, (y + h / 2.0) / float(height)))
                points.append({"timestampSec": round(idx / fps, 2), "xNorm": round(cx, 3), "yNorm": round(cy, 3)})
        idx += 1
    cap.release()
    return {"detected": len(points) > 0, "note": f"YuNet tracked {len(points)} face keyframe(s).", "points": points}


def run_numpy_beat_and_loudness(media_path: str):
    import numpy as np

    cmd = [
        "ffmpeg", "-v", "error", "-i", media_path, "-t", "30",
        "-f", "s16le", "-ac", "1", "-ar", "22050", "pipe:1"
    ]
    raw = subprocess.check_output(cmd, timeout=15)
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if samples.size == 0:
        return {"bpm": None, "rmsDb": -60.0, "peakDb": -60.0, "clippedSamples": 0}

    rms = float(np.sqrt(np.mean(samples ** 2)))
    peak = float(np.max(np.abs(samples)))
    clipped = int(np.sum(np.abs(samples) >= 0.995))
    rms_db = round(20.0 * math.log10(max(rms, 1e-6)), 1)
    peak_db = round(20.0 * math.log10(max(peak, 1e-6)), 1)

    # Onset energy autocorrelation BPM (70..180 BPM)
    hop = 512
    frames = samples[: (samples.size // hop) * hop].reshape(-1, hop)
    energy = np.mean(frames ** 2, axis=1)
    flux = np.maximum(0.0, np.diff(energy, prepend=energy[0]))
    fps = 22050.0 / hop
    min_lag = max(1, int(round((60.0 / 180.0) * fps)))
    max_lag = min(flux.size - 1, int(round((60.0 / 70.0) * fps)))
    best_lag = min_lag
    best_corr = -1.0
    for lag in range(min_lag, max_lag + 1):
        c = float(np.dot(flux[:-lag], flux[lag:]))
        if c > best_corr:
            best_corr = c
            best_lag = lag
    bpm = round(60.0 * fps / best_lag) if best_corr > 0 else None
    return {
        "bpm": bpm,
        "rmsDb": rms_db,
        "estimatedLufs": round(rms_db + 3.0, 1),
        "peakDb": peak_db,
        "clippedSamples": clipped,
        "loudnessGatePassed": clipped == 0 and (-24.0 <= rms_db <= -14.0),
    }


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] == "--check":
        print(json.dumps({"capabilities": check_capabilities()}, indent=2))
        sys.exit(0)

    target = sys.argv[1]
    yunet_model = None
    if "--yunet-model" in sys.argv:
        pos = sys.argv.index("--yunet-model")
        if pos + 1 < len(sys.argv):
            yunet_model = sys.argv[pos + 1]

    caps = check_capabilities()
    out = {"capabilities": caps}
    if caps["numpy"]:
        out["audioDsp"] = run_numpy_beat_and_loudness(target)
    if caps["faster_whisper"]:
        out["transcript"] = run_faster_whisper(target)
    if caps["cv2"]:
        out["faceTracking"] = run_yunet_face_track(target, yunet_model)
    print(json.dumps(out, indent=2))
