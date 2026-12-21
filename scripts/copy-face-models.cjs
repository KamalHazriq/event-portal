/**
 * Copies the face model files from @vladmandic/face-api into public/models/face,
 * so the browser loads them from the portal itself (office web filters block
 * many outside sites). Runs before every build; the copies are not committed.
 */
const fs = require('node:fs');
const path = require('node:path');

const from = path.join(__dirname, '..', 'node_modules', '@vladmandic', 'face-api', 'model');
const to = path.join(__dirname, '..', 'public', 'models', 'face');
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
