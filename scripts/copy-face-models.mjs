/**
 * Copies the face model files from @vladmandic/face-api into public/models/face,
 * so the browser loads them from the portal itself (office web filters block
 * many outside sites). Runs before every build; the copies are not committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, 'node_modules', '@vladmandic', 'face-api', 'model');
const to = path.join(root, 'public', 'models', 'face');
const models = [
  'tiny_face_detector_model',
  'ssd_mobilenetv1_model',
  'face_landmark_68_model',
  'face_recognition_model',
];

if (!fs.existsSync(from)) {
  console.log('Face models not installed; face search will not work.');
  process.exit(0);
}
fs.mkdirSync(to, { recursive: true });
for (const name of models) {
  for (const file of [`${name}-weights_manifest.json`, `${name}.bin`]) {
    fs.copyFileSync(path.join(from, file), path.join(to, file));
  }
}
console.log(`Face models copied to ${path.relative(process.cwd(), to)}`);
