// Prepares the on-device computer-vision assets served from /models.
// - Copies the MediaPipe WASM runtime from the pinned npm package.
// - Downloads each model once and verifies it against a pinned SHA-256,
//   so a changed or tampered upstream file fails the build instead of shipping.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const MODELS = [
  {
    file: "hand_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    sha256: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
  },
  {
    file: "face_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
  },
];

const frontend = new URL("../", import.meta.url);
const models = new URL("public/models/", frontend);
await mkdir(models, { recursive: true });
await cp(
  new URL("node_modules/@mediapipe/tasks-vision/wasm/", frontend),
  new URL("wasm/", models),
  {
    recursive: true,
  },
);
// Apache-2.0 requires the licence and NOTICE to travel with redistributed copies.
for (const file of ["LICENSE", "NOTICE"]) {
  await cp(
    new URL(`node_modules/@mediapipe/tasks-vision/${file}`, frontend),
    new URL(`MEDIAPIPE_${file}.txt`, models),
  );
}

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const manifest = [];
for (const model of MODELS) {
  const target = new URL(model.file, models);
  let bytes = await readFile(target).catch(() => null);
  if (!bytes || digest(bytes) !== model.sha256) {
    const response = await fetch(model.url);
    if (!response.ok)
      throw new Error(`${model.file}: download failed (${response.status})`);
    bytes = Buffer.from(await response.arrayBuffer());
    const actual = digest(bytes);
    if (actual !== model.sha256) {
      throw new Error(
        `${model.file}: SHA-256 mismatch (expected ${model.sha256}, got ${actual})`,
      );
    }
    await writeFile(target, bytes);
  }
  manifest.push({
    file: model.file,
    source: model.url,
    bytes: bytes.length,
    sha256: model.sha256,
  });
  console.log(`${model.file}: ${bytes.length} bytes, verified`);
}
await writeFile(
  new URL("manifest.json", models),
  JSON.stringify(manifest, null, 2) + "\n",
);
