import { useEffect, useRef, useState } from "react";
import { FaceLandmarker } from "@mediapipe/tasks-vision";
import { openCamera, visionFileset } from "./fileset";
import { EngagementTracker, analyzeFace, type Prompt } from "./monitor-core";

const SAMPLE_MS = 200;

/**
 * Optional on-device session monitor. Frames are analysed in the browser and
 * discarded; only the aggregate from `EngagementTracker.summary()` is ever sent.
 */
export function useSessionMonitor(enabled: boolean, onAbsent: () => void) {
  const video = useRef<HTMLVideoElement>(null);
  const tracker = useRef(new EngagementTracker());
  const absent = useRef(onAbsent);
  useEffect(() => {
    absent.current = onAbsent;
  }, [onAbsent]);
  const [prompt, setPrompt] = useState<Prompt>("ok");
  const [distance, setDistance] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let stream: MediaStream | undefined;
    let landmarker: FaceLandmarker | undefined;
    let frame = 0;
    let last = 0;
    async function start() {
      try {
        const task = await FaceLandmarker.createFromOptions(
          await visionFileset(),
          {
            baseOptions: {
              modelAssetPath: `${import.meta.env.BASE_URL}models/face_landmarker.task`,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numFaces: 1,
          },
        );
        if (disposed) return task.close();
        landmarker = task;
        const element = video.current;
        if (!element) throw new Error("Camera preview unavailable");
        stream = await openCamera(element);
        if (disposed) return;
        setReady(true);
        const tick = (timestamp: number) => {
          if (disposed) return;
          if (
            timestamp - last >= SAMPLE_MS &&
            element.readyState >= 2 &&
            landmarker
          ) {
            last = timestamp;
            const points = landmarker.detectForVideo(element, timestamp)
              .faceLandmarks[0];
            const face = points
              ? analyzeFace(points, element.videoWidth, element.videoHeight)
              : null;
            const t = timestamp / 1000;
            setPrompt(tracker.current.add(t, face));
            setDistance(face?.distanceCm ? Math.round(face.distanceCm) : null);
            if (tracker.current.shouldPause(t)) {
              tracker.current.notePause();
              absent.current();
            }
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      } catch {
        if (!disposed)
          setError("Session monitor unavailable. Play continues without it.");
        stream?.getTracks().forEach((t) => t.stop());
      }
    }
    void start();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
      setReady(false);
    };
  }, [enabled]);

  return {
    video,
    prompt,
    distance,
    ready,
    error,
    summary: () => tracker.current.summary(),
  };
}
