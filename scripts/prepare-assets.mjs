import { cp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root=new URL('../frontend/',import.meta.url);
const models=new URL('public/models/',root);
await mkdir(models,{recursive:true});
await cp(new URL('node_modules/@mediapipe/tasks-vision/wasm/',root),new URL('wasm/',models),{recursive:true});
const target=new URL('hand_landmarker.task',models);
let bytes;
try{bytes=await readFile(target)}catch{
 const response=await fetch('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task');
 if(!response.ok)throw new Error(`Model download failed: ${response.status}`);
 bytes=Buffer.from(await response.arrayBuffer());await writeFile(target,bytes);
}
const sha256=createHash('sha256').update(bytes).digest('hex');
await writeFile(new URL('manifest.json',models),JSON.stringify({source:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',version:1,bytes:bytes.length,sha256},null,2)+'\n');
console.log(`Local hand model ready: ${bytes.length} bytes, SHA256 ${sha256}`);
