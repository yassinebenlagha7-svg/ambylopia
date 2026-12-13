import { FilesetResolver } from "@mediapipe/tasks-vision";

type Fileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
let fileset: Promise<Fileset> | undefined;

/** The WASM runtime is served locally from <base>/models/wasm; nothing is fetched from a CDN. */
export function visionFileset(): Promise<Fileset> {
  fileset ??= FilesetResolver.forVisionTasks(
    `${import.meta.env.BASE_URL}models/wasm`,
  );
  return fileset;
}

export async function openCamera(
  video: HTMLVideoElement,
): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: 320, height: 240, facingMode: "user" },
    audio: false,
  });
  video.srcObject = stream;
  await video.play();
  return stream;
}
