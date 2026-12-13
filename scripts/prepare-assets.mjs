import { cp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = new URL('../frontend/', import.meta.url);
const models = new URL('public/models/', root);
await mkdir(models, { recursive: true });

// Copy WASM files
await cp(new URL('node_modules/@mediapipe/tasks-vision/wasm/', root), new URL('wasm/', models), { recursive: true });

const modelsToDownload = [
  {
    name: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  },
  {
    name: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },
  {
    name: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  },
];

const manifest = {};

for (const model of modelsToDownload) {
  const target = new URL(model.name, models);
  let bytes;
  try {
    bytes = await readFile(target);
    console.log(`Using cached ${model.name}`);
  } catch {
    console.log(`Downloading ${model.name}...`);
    const response = await fetch(model.url);
    if (!response.ok) throw new Error(`Model download failed: ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
    await writeFile(target, bytes);
    console.log(`Downloaded ${model.name}: ${bytes.length} bytes`);
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  manifest[model.name] = {
    source: model.url,
    version: 1,
    bytes: bytes.length,
    sha256,
  };
}

await writeFile(new URL('manifest.json', models), JSON.stringify(manifest, null, 2) + '\n');
console.log('All MediaPipe models ready. Manifest written.');