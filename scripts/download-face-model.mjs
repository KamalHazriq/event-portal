/**
 * Downloads AuraFace, the face model the server uses for face search
 * (Apache 2.0, https://huggingface.co/fal/AuraFace-v1), into models/auraface.
 * It is 261 MB, too big for git, so it is fetched before each build and
 * checked against its known fingerprint. If the download fails the build goes
 * on, and face search says it is not ready instead.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'models', 'auraface', 'glintr100.onnx');
const url = 'https://huggingface.co/fal/AuraFace-v1/resolve/main/glintr100.onnx';
const sha256 = 'a7933ea5330113b01c9b60351d8f4c33003f145d8470ac5f0e52ee2effe25c60';

function fingerprint(target) {
  return crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
}

if (fs.existsSync(file) && fingerprint(file) === sha256) {
  console.log('Face model already downloaded.');
  process.exit(0);
}

fs.mkdirSync(path.dirname(file), { recursive: true });
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const temp = `${file}.part`;
    fs.writeFileSync(temp, Buffer.from(await response.arrayBuffer()));
    if (fingerprint(temp) !== sha256) throw new Error('the file did not match');
    fs.renameSync(temp, file);
    console.log('Face model downloaded.');
    process.exit(0);
  } catch (error) {
    console.log(`Face model download, try ${attempt}: ${error.message}`);
    await new Promise((r) => setTimeout(r, attempt * 3000));
  }
}
console.log('Face model not downloaded; face search will say it is not ready.');
