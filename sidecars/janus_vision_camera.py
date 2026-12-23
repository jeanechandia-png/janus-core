"""JANUS local camera/desktop driver. No network, recording, or model downloads.
Install reviewed dependencies and supply a local Gesture Recognizer .task file.
Stdout is a private JSONL pipe; stderr is for non-personal diagnostics.
"""
import argparse
import base64
import json
import math
import os
import queue
import signal
import sys
import threading
import time

def emit(value):
    print(json.dumps(value, separators=(",", ":"), allow_nan=False), flush=True)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--desktop", action="store_true")
    parser.add_argument("--click", action="store_true")
    parser.add_argument("--zoom", action="store_true")
    parser.add_argument("--media", action="store_true")
    parser.add_argument("--voice", action="store_true")
    parser.add_argument("--face-id", action="store_true")
    args = parser.parse_args()
    if args.click and not args.desktop:
        parser.error("--click requires --desktop")
    if args.voice and not args.desktop:
        parser.error("--voice requires --desktop")
    if args.zoom and not args.desktop:
        parser.error("--zoom requires --desktop")
    if not os.path.isfile(args.model):
        parser.error("Provide an approved local .task model; no download is performed")
    import cv2
    import mediapipe as mp
    from mediapipe.tasks.python import vision
    mouse = None
    if args.desktop:
        import pyautogui as mouse
        mouse.PAUSE = 0.02
        mouse.FAILSAFE = True
    inbox = queue.Queue(maxsize=32)
    closed = threading.Event()
    def read_commands():
        try:
            for line in sys.stdin:
                if len(line) > 1024:
                    break
                try:
                    value = json.loads(line)
                    if isinstance(value, dict):
                        inbox.put(value, timeout=1)
                except (ValueError, queue.Full):
                    break
        finally:
            closed.set()
    threading.Thread(target=read_commands, daemon=True).start()
    signal.signal(signal.SIGTERM, lambda *_: closed.set())
    dragging = False
    pointer_lock = threading.RLock()
    last_input = time.monotonic()
    def release():
        nonlocal dragging
        with pointer_lock:
            if dragging and mouse:
                # Release even if cursor reached a fail-safe corner.
                old = mouse.FAILSAFE
                try:
                    mouse.FAILSAFE = False
                    mouse.mouseUp()
                finally:
                    mouse.FAILSAFE = old
                    dragging = False
    def input_watchdog():
        while not closed.wait(0.1):
            with pointer_lock:
                if dragging and time.monotonic() - last_input > 0.8:
                    release()
        release()
    if mouse:
        threading.Thread(target=input_watchdog, daemon=True).start()
    recognizer = None
    camera = None
    try:
        cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        if cascade.empty():
            raise RuntimeError("Local face-presence detector unavailable")
        recognizer = vision.GestureRecognizer.create_from_options(
            vision.GestureRecognizerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=os.path.abspath(args.model)),
                running_mode=vision.RunningMode.VIDEO,
                num_hands=2,
                min_hand_detection_confidence=0.65,
                min_hand_presence_confidence=0.65,
                min_tracking_confidence=0.65))
        camera = cv2.VideoCapture(args.camera)
        if not camera.isOpened():
            raise RuntimeError("Camera unavailable or permission denied")
        camera.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        last_timestamp = -1
        emit({"type": "ready"})
        while not closed.is_set():
            ok, frame = camera.read()
            if not ok:
                raise RuntimeError("Camera lost")
            now = time.monotonic()
            if dragging and now - last_input > 0.8:
                release()
            # Presence detection is not face identity. Fail closed on multiple faces.
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            faces = cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(55, 55))
            face_count = len(faces)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            stamp = max(last_timestamp + 1, int(now * 1000))
            last_timestamp = stamp
            detected = recognizer.recognize_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), stamp)
            hands = []
            if face_count == 1:
                for index, landmarks in enumerate(detected.hand_landmarks[:2]):
                    categories = detected.gestures[index] if index < len(detected.gestures) else []
                    label = categories[0].category_name if categories and categories[0].score >= 0.65 else "None"
                    hands.append({"gesture": label, "landmarks": [{"x": float(p.x), "y": float(p.y)} for p in landmarks]})
            hand = hands[0] if len(hands) == 1 else None
            if not hand:
                release()
            emit({"type": "frame", "faceCount": face_count, "hand": hand, "hands": hands})
            for _ in range(32):
                try:
                    cmd = inbox.get_nowait()
                except queue.Empty:
                    break
                kind = cmd.get("type")
                if kind == "quit":
                    closed.set()
                    break
                if kind == "capture-face" and args.face_id:
                    if face_count == 1:
                        # One ephemeral frame, on explicit local opt-in; no file is created.
                        ok, jpg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 75])
                        if ok and len(jpg) <= 1024 * 1024:
                            emit({"type": "face", "id": cmd.get("id"), "jpeg": base64.b64encode(jpg).decode("ascii")})
                            continue
                    emit({"type": "face", "id": cmd.get("id"), "jpeg": None})
                if not mouse:
                    continue
                if kind == "up":
                    release()
                    continue
                if face_count != 1:
                    release()
                    continue
                if kind in ("zoom", "voice-zoom"):
                    release()
                    two_hand = kind == "zoom" and len(hands) == 2 and all(h["gesture"] == "Open_Palm" for h in hands)
                    pointed = kind == "voice-zoom" and args.voice and hand is not None and hand["gesture"] == "Pointing_Up"
                    if args.zoom and (two_hand or pointed) and cmd.get("direction") in ("in", "out"):
                        # App zoom only; never resize windows or authorize system actions.
                        with pointer_lock:
                            if not closed.is_set():
                                mouse.hotkey("command" if sys.platform == "darwin" else "ctrl", "=" if cmd["direction"] == "in" else "-")
                    continue
                if kind == "media":
                    # Teclas multimedia del sistema (lista cerrada); exige --media y una sola cara delante.
                    key = cmd.get("key")
                    if args.media and key in ("playpause", "stop", "nexttrack", "prevtrack", "volumeup", "volumedown"):
                        release()
                        with pointer_lock:
                            if not closed.is_set():
                                mouse.press(key)
                                last_input = time.monotonic()
                    continue
                if hand is None:
                    release()
                    continue
                with pointer_lock:
                    if closed.is_set():
                        release()
                        break
                    if kind == "move":
                        x, y = cmd.get("x"), cmd.get("y")
                        if all(type(v) in (float, int) and math.isfinite(v) and 0 <= v <= 1 for v in (x, y)):
                            w, h = mouse.size()
                            # Leave a margin so gestures cannot hit PyAutoGUI's emergency corner.
                            mouse.moveTo(round(12 + x * max(0, w - 25)), round(12 + y * max(0, h - 25)))
                            last_input = time.monotonic()
                    elif kind == "down" and args.click and not dragging:
                        # Mark first: even an exception during the OS call enters cleanup.
                        dragging = True
                        last_input = time.monotonic()
                        mouse.mouseDown()
                    elif kind == "scroll" and cmd.get("direction") in ("up", "down"):
                        mouse.scroll(2 if cmd["direction"] == "up" else -2)
                        last_input = time.monotonic()
            time.sleep(0.06)
    finally:
        closed.set()
        try:
            release()
        finally:
            if camera is not None:
                camera.release()
            if recognizer is not None:
                recognizer.close()

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except Exception as exc:
        # Never log frames, biometric identifiers, or command payloads.
        print("JANUS vision stopped: " + type(exc).__name__, file=sys.stderr)
        sys.exit(1)
