import { useEffect, useRef, useState } from "react";
import { HandLandmarker, FaceLandmarker, PoseLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export interface HandInput {
  x: number;
  y: number;
  pinch: boolean;
  active: boolean;
}

export interface FaceInput {
  landmarks: { x: number; y: number; z: number }[];
  headPose: { pitch: number; yaw: number; roll: number };
  leftEye: { x: number; y: number; openness: number };
  rightEye: { x: number; y: number; openness: number };
  gaze: { x: number; y: number; confidence: number };
  active: boolean;
}

export interface PoseInput {
  landmarks: { x: number; y: number; z: number; visibility: number }[];
  headPose: { pitch: number; yaw: number; roll: number };
  nosePosition: { x: number; y: number };
  active: boolean;
}

export function useHandTracking(
  enabled: boolean,
  input: React.RefObject<HandInput>,
) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let landmarker: HandLandmarker | undefined;
    let frame = 0;
    let last = 0;
    async function start() {
      try {
        const files = await FilesetResolver.forVisionTasks("/models/wasm");
        const task = await HandLandmarker.createFromOptions(files, {
          baseOptions: {
            modelAssetPath: "/models/hand_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });
        if (disposed) {
          task.close();
          return;
        }
        landmarker = task;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: "user" },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const element = video.current;
        if (!element) throw new Error("Camera preview unavailable");
        element.srcObject = stream;
        await element.play();
        if (disposed) return;
        setReady(true);
        setError("");
        function tick(timestamp: number) {
          if (disposed) return;
          try {
            if (
              timestamp - last >= 80 &&
              element &&
              element.readyState >= 2 &&
              landmarker
            ) {
              last = timestamp;
              const points = landmarker.detectForVideo(element, timestamp)
                .landmarks[0];
              if (points) {
                input.current = {
                  x: 1 - points[8].x,
                  y: points[8].y,
                  pinch:
                    Math.hypot(
                      points[8].x - points[4].x,
                      points[8].y - points[4].y,
                    ) < 0.06,
                  active: true,
                };
              } else input.current.active = false;
            }
            frame = requestAnimationFrame(tick);
          } catch {
            setError("Hand tracking stopped. Keyboard and touch still work.");
            input.current.active = false;
            stream?.getTracks().forEach((t) => t.stop());
          }
        }
        frame = requestAnimationFrame(tick);
      } catch {
        if (!disposed)
          setError(
            "Camera or local model unavailable. Use keyboard, mouse, or touch.",
          );
        stream?.getTracks().forEach((t) => t.stop());
      }
    }
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      input.current.active = false;
      setReady(false);
    };
  }, [enabled, input]);
  return { video, error, ready };
}

export function useFaceTracking(
  enabled: boolean,
  input: React.RefObject<FaceInput>,
) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let landmarker: FaceLandmarker | undefined;
    let frame = 0;
    let last = 0;
    async function start() {
      try {
        const files = await FilesetResolver.forVisionTasks("/models/wasm");
        const task = await FaceLandmarker.createFromOptions(files, {
          baseOptions: {
            modelAssetPath: "/models/face_landmarker.task",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: true,
        });
        if (disposed) {
          task.close();
          return;
        }
        landmarker = task;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const element = video.current;
        if (!element) throw new Error("Camera preview unavailable");
        element.srcObject = stream;
        await element.play();
        if (disposed) return;
        setReady(true);
        setError("");
        function tick(timestamp: number) {
          if (disposed) return;
          try {
            if (
              timestamp - last >= 100 &&
              element &&
              element.readyState >= 2 &&
              landmarker
            ) {
              last = timestamp;
              const result = landmarker.detectForVideo(element, timestamp);
              const face = result.faceLandmarks[0];
              const matrix = result.facialTransformationMatrixes[0];
              if (face && matrix) {
                // Calculate head pose from transformation matrix
                const pitch = Math.asin(-matrix[9]) * (180 / Math.PI);
                const yaw = Math.atan2(matrix[8], matrix[10]) * (180 / Math.PI);
                const roll = Math.atan2(matrix[1], matrix[0]) * (180 / Math.PI);
                
                // Eye landmarks (indices 33, 133 for left eye; 362, 263 for right eye)
                const leftEyeL = face[33];
                const leftEyeR = face[133];
                const rightEyeL = face[362];
                const rightEyeR = face[263];
                
                const leftEyeCenter = {
                  x: (leftEyeL.x + leftEyeR.x) / 2,
                  y: (leftEyeL.y + leftEyeR.y) / 2,
                };
                const rightEyeCenter = {
                  x: (rightEyeL.x + rightEyeR.x) / 2,
                  y: (rightEyeL.y + rightEyeR.y) / 2,
                };
                
                // Eye openness (vertical distance between eyelids)
                const leftEyeTop = face[159];
                const leftEyeBottom = face[145];
                const rightEyeTop = face[386];
                const rightEyeBottom = face[374];
                
                const leftOpenness = Math.abs(leftEyeTop.y - leftEyeBottom.y);
                const rightOpenness = Math.abs(rightEyeTop.y - rightEyeBottom.y);
                
                // Gaze estimation (simplified - center of both eyes)
                const gazeX = (leftEyeCenter.x + rightEyeCenter.x) / 2;
                const gazeY = (leftEyeCenter.y + rightEyeCenter.y) / 2;
                
                input.current = {
                  landmarks: face,
                  headPose: { pitch, yaw, roll },
                  leftEye: { x: leftEyeCenter.x, y: leftEyeCenter.y, openness: leftOpenness },
                  rightEye: { x: rightEyeCenter.x, y: rightEyeCenter.y, openness: rightOpenness },
                  gaze: { x: gazeX, y: gazeY, confidence: 0.7 },
                  active: true,
                };
              } else {
                input.current.active = false;
              }
            }
            frame = requestAnimationFrame(tick);
          } catch {
            setError("Face tracking stopped.");
            input.current.active = false;
            stream?.getTracks().forEach((t) => t.stop());
          }
        }
        frame = requestAnimationFrame(tick);
      } catch {
        if (!disposed)
          setError(
            "Camera or face model unavailable.",
          );
        stream?.getTracks().forEach((t) => t.stop());
      }
    }
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      input.current.active = false;
      setReady(false);
    };
  }, [enabled, input]);
  return { video, error, ready };
}

export function usePoseTracking(
  enabled: boolean,
  input: React.RefObject<PoseInput>,
) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let landmarker: PoseLandmarker | undefined;
    let frame = 0;
    let last = 0;
    async function start() {
      try {
        const files = await FilesetResolver.forVisionTasks("/models/wasm");
        const task = await PoseLandmarker.createFromOptions(files, {
          baseOptions: {
            modelAssetPath: "/models/pose_landmarker_lite.task",
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        if (disposed) {
          task.close();
          return;
        }
        landmarker = task;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const element = video.current;
        if (!element) throw new Error("Camera preview unavailable");
        element.srcObject = stream;
        await element.play();
        if (disposed) return;
        setReady(true);
        setError("");
        function tick(timestamp: number) {
          if (disposed) return;
          try {
            if (
              timestamp - last >= 100 &&
              element &&
              element.readyState >= 2 &&
              landmarker
            ) {
              last = timestamp;
              const result = landmarker.detectForVideo(element, timestamp);
              const pose = result.landmarks[0];
              if (pose) {
                // Nose landmark (index 0)
                const nose = pose[0];
                // Calculate head pose from nose and eye positions
                const leftEye = pose[2];
                const rightEye = pose[5];
                
                if (leftEye && rightEye) {
                  const eyeCenterX = (leftEye.x + rightEye.x) / 2;
                  const eyeCenterY = (leftEye.y + rightEye.y) / 2;
                  const dx = nose.x - eyeCenterX;
                  const dy = nose.y - eyeCenterY;
                  
                  const yaw = Math.atan2(dx, 0.1) * (180 / Math.PI) * 10;
                  const pitch = -dy * (180 / Math.PI) * 10;
                  const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);
                  
                  input.current = {
                    landmarks: pose,
                    headPose: { pitch, yaw, roll },
                    nosePosition: { x: nose.x, y: nose.y },
                    active: true,
                  };
                } else {
                  input.current.active = false;
                }
              } else {
                input.current.active = false;
              }
            }
            frame = requestAnimationFrame(tick);
          } catch {
            setError("Pose tracking stopped.");
            input.current.active = false;
            stream?.getTracks().forEach((t) => t.stop());
          }
        }
        frame = requestAnimationFrame(tick);
      } catch {
        if (!disposed)
          setError(
            "Camera or pose model unavailable.",
          );
        stream?.getTracks().forEach((t) => t.stop());
      }
    }
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      input.current.active = false;
      setReady(false);
    };
  }, [enabled, input]);
  return { video, error, ready };
}