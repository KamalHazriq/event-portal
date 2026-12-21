/**
 * Reads the faces in wall photos on the server, so nobody has to press a
 * button. The same face model as the browser, run with TensorFlow's
 * WebAssembly engine: about a second a photo on one processor, and about
 * 300 MB of memory while it works.
 *
 * Started three ways: after a photo goes on the wall, when someone opens the
 * photo wall (a small batch, so old photos get read too), and from the
 * Face search page. Only one batch runs at a time on each server copy; two
 * copies reading the same photo just write the same answer twice.
 */
import path from 'node:path';

import { after } from 'next/server';

import { getData } from '@/data';

import {
  encodeFaces,
  FACE_PREFIX,
  MIN_FACE_PIXELS,
  MIN_FACE_SCORE,
  shrinkRgb,
  type Descriptor,
} from './logic';
import { clearOldFaces, faceSearchAllowed, faceStatus } from './server';

type Tf = typeof import('@tensorflow/tfjs');
type FaceApi = typeof import('@vladmandic/face-api');
type Model = { tf: Tf; faceapi: FaceApi };

const MAX_SIDE = 1600;
let model: Promise<Model> | null = null;

function loadModel(): Promise<Model> {
  model ??= (async () => {
    const modules = path.join(process.cwd(), 'node_modules');
    const tf = (await import('@tensorflow/tfjs')) as Tf;
    const wasm = await import('@tensorflow/tfjs-backend-wasm');
    wasm.setWasmPaths(path.join(modules, '@tensorflow', 'tfjs-backend-wasm', 'dist') + path.sep);
    await tf.setBackend('wasm');
    await tf.ready();
    // The Node build of face-api, which uses the tfjs loaded above (same API).
    const faceapi = (await import('@vladmandic/face-api/dist/face-api.node-wasm.js')) as FaceApi;
    const dir = path.join(modules, '@vladmandic', 'face-api', 'model');
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromDisk(dir),
      faceapi.nets.faceLandmark68Net.loadFromDisk(dir),
      faceapi.nets.faceRecognitionNet.loadFromDisk(dir),
    ]);
    return { tf, faceapi };
  })();
  // A failed start can be tried again next time.
  model.catch(() => (model = null));
  return model;
}

/** Every face in one JPEG. A picture that cannot be read has none. */
async function facesIn(jpegBytes: Uint8Array): Promise<Descriptor[]> {
  const { tf, faceapi } = await loadModel();
  const { decode } = await import('jpeg-js');
  let picture;
  try {
    picture = decode(jpegBytes, {
      useTArray: true,
      formatAsRGBA: false,
      maxResolutionInMP: 50,
      maxMemoryUsageInMB: 256,
    });
  } catch {
    return [];
  }
  const small = shrinkRgb(picture.data, picture.width, picture.height, MAX_SIDE);
  const tensor = tf.tensor3d(small.rgb, [small.height, small.width, 3], 'int32');
  try {
    const found = await faceapi
      .detectAllFaces(
        tensor as unknown as Parameters<FaceApi['detectAllFaces']>[0],
        new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_FACE_SCORE }),
      )
      .withFaceLandmarks()
      .withFaceDescriptors();
    return found
      .filter((f) => f.detection.box.width >= MIN_FACE_PIXELS)
      .map((f) => Array.from(f.descriptor));
  } finally {
    tensor.dispose();
  }
}

export type ReadResult = { read: number; faces: number; left: number };

let running: Promise<ReadResult> | null = null;

/**
 * Reads up to `max` wall photos not read yet, newest first, stopping early
 * once `budgetMs` has passed. A second call while one runs gets the same
 * answer instead of starting another.
 */
export function readNewFaces({ max = 10, budgetMs = 20_000 } = {}): Promise<ReadResult> {
  running ??= (async () => {
    const started = Date.now();
    await clearOldFaces();
    const { todo } = await faceStatus();
    const data = getData();
    let read = 0;
    let faces = 0;
    // Newest first: a photo just shared is the one people look for.
    for (const id of [...todo].reverse()) {
      if (read >= max || Date.now() - started > budgetMs) break;
      const image = await data.photos.image(id, 'full');
      if (!image || image.photo.status !== 'approved') continue;
      const found = await facesIn(new Uint8Array(image.bytes));
      // Only if nothing was saved for it meanwhile (another copy, or the page).
      await data.settings.claim(FACE_PREFIX + id, encodeFaces(found));
      read++;
      faces += found.length;
    }
    return { read, faces, left: todo.length - read };
  })().finally(() => (running = null));
  return running;
}

/**
 * After a photo goes on the wall: read it (and a few more) once the answer
 * is sent, so the person who shared it is not kept waiting.
 */
export function readFacesSoon(): void {
  if (!faceSearchAllowed()) return;
  after(() =>
    readNewFaces({ max: 5, budgetMs: 15_000 }).then(
      () => undefined,
      () => undefined,
    ),
  );
}
