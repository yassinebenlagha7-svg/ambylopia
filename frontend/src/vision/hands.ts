import { useEffect, useRef, useState } from "react";
import { HandLandmarker } from "@mediapipe/tasks-vision";
import { openCamera, visionFileset } from "./fileset";

export interface HandInput {
  x: number;
  y: number;
  pinch: boolean;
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
        const task = await HandLandmarker.createFromOptions(
          await visionFileset(),
          {
            baseOptions: {
              modelAssetPath: `${import.meta.env.BASE_URL}models/hand_landmarker.task`,
              delegate: "CPU",
            },
            runningMode: "VIDEO",
            numHands: 1,
          },
        );
        if (disposed) {
          task.close();
          return;
        }
        landmarker = task;
        const element = video.current;
        if (!element) throw new Error("Camera preview unavailable");
        stream = await openCamera(element);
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
