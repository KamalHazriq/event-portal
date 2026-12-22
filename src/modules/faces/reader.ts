/**
 * Reads faces on the server, for the wall photos and for selfies. Two
 * models: face-api's SSD finds each face and its landmarks (TensorFlow's
 * WebAssembly engine), then AuraFace turns the face into 512 numbers
 * (ONNX Runtime). About half a second a photo plus 0.2 s a face on one
 * processor, and about 800 MB of memory once both are loaded.
 *
 * Photos are read three ways: after a photo goes on the wall, when the
 * secretariat opens the photo wall (a small batch, so old ones get read too), and from
 * the Face search page. Only one batch runs at a time on each server copy;
 * two copies reading the same photo just write the same answer twice.
 */
import fs from 'node:fs';
import path from 'node:path';

import { after } from 'next/server';

import { getData } from '@/data';

import { createLane, type LaneOptions } from './lane';
import {
  alignFace,
  encodeFaces,
  FACE_PREFIX,
  FACE_SIZE,
  fivePoints,
  MAX_FACES_PER_PHOTO,
  MIN_FACE_PIXELS,
  MIN_FACE_SCORE,
  normalise,
  shrinkRgb,
  type Descriptor,
  type Point,
} from './logic';
import { clearOldFaces, faceSearchAllowed, faceStatus } from './server';

type Tf = typeof import('@tensorflow/tfjs');
type FaceApi = typeof import('@vladmandic/face-api');
type Ort = typeof import('onnxruntime-node');
type Model = {
  tf: Tf;
  faceapi: FaceApi;
  ort: Ort;
  session: import('onnxruntime-node').InferenceSession;
};

/** Pictures are looked at no bigger than this, to find the faces. */
const MAX_SIDE = 1600;
/** Faces turned into numbers per model run. */
const BATCH = 8;

const modelFile = () => path.join(process.cwd(), 'models', 'auraface', 'glintr100.onnx');

/** False when the build could not download the face model. */
export function faceModelReady(): boolean {
  return fs.existsSync(modelFile());
}

/** Every reading on this server copy takes its turn here. */
const lane = createLane();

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
    const ort = (await import('onnxruntime-node')) as Ort;
    const [session] = await Promise.all([
      ort.InferenceSession.create(modelFile(), {
        intraOpNumThreads: 1,
        graphOptimizationLevel: 'all',
        // The model file says one face per run; several work, with a warning each time.
        logSeverityLevel: 3,
      }),
      faceapi.nets.ssdMobilenetv1.loadFromDisk(dir),
      faceapi.nets.faceLandmark68Net.loadFromDisk(dir),
    ]);
    return { tf, faceapi, ort, session };
  })();
  // A failed start can be tried again next time.
  model.catch(() => (model = null));
  return model;
}

type Picture = { rgb: Uint8Array; width: number; height: number };
type FoundFace = { width: number; score: number; points: Point[] };

/** A JPEG as RGB pixels, or null if it cannot be read. */
async function decodeJpeg(bytes: Uint8Array): Promise<Picture | null> {
  const { decode } = await import('jpeg-js');
  try {
    const p = decode(bytes, {
      useTArray: true,
      formatAsRGBA: false,
      maxResolutionInMP: 50,
      maxMemoryUsageInMB: 256,
    });
    return { rgb: p.data, width: p.width, height: p.height };
  } catch {
    return null;
  }
}

/** Every face in the picture with its five points, in the picture's own pixels. */
async function findFaces(picture: Picture, minScore: number): Promise<FoundFace[]> {
  const { tf, faceapi } = await loadModel();
  const small = shrinkRgb(picture.rgb, picture.width, picture.height, MAX_SIDE);
  const scale = picture.width / small.width;
  const tensor = tf.tensor3d(small.rgb, [small.height, small.width, 3], 'int32');
  try {
    const found = await faceapi
      .detectAllFaces(
        tensor as unknown as Parameters<FaceApi['detectAllFaces']>[0],
        new faceapi.SsdMobilenetv1Options({ minConfidence: minScore }),
      )
      .withFaceLandmarks();
    return found.map((f) => ({
      // Width as seen at MAX_SIDE, the size MIN_FACE_PIXELS is measured in.
      width: f.detection.box.width,
      score: f.detection.score,
      points: fivePoints(f.landmarks.positions).map((p) => ({ x: p.x * scale, y: p.y * scale })),
    }));
  } finally {
    tensor.dispose();
  }
}

/** The 512 numbers for each face. */
async function describe(picture: Picture, faces: FoundFace[]): Promise<Descriptor[]> {
  const { ort, session } = await loadModel();
  const out: Descriptor[] = [];
  const one = 3 * FACE_SIZE * FACE_SIZE;
  for (let i = 0; i < faces.length; i += BATCH) {
    const batch = faces.slice(i, i + BATCH);
    const input = new Float32Array(batch.length * one);
    batch.forEach((f, j) =>
      input.set(alignFace(picture.rgb, picture.width, picture.height, f.points), j * one),
    );
    const result = await session.run({
      [session.inputNames[0]!]: new ort.Tensor('float32', input, [
        batch.length,
        3,
        FACE_SIZE,
        FACE_SIZE,
      ]),
    });
    const numbers = result[session.outputNames[0]!]!.data as Float32Array;
    const size = numbers.length / batch.length;
    for (let j = 0; j < batch.length; j++) {
      out.push(normalise(numbers.subarray(j * size, (j + 1) * size)));
    }
  }
  return out;
}

/** Every clear face in one wall photo. A picture that cannot be read has none. */
export async function facesIn(jpegBytes: Uint8Array): Promise<Descriptor[]> {
  const picture = await decodeJpeg(jpegBytes);
  if (!picture) return [];
  const faces = (await findFaces(picture, MIN_FACE_SCORE))
    // Faces too small to tell people apart matched almost anyone.
    .filter((f) => f.width >= MIN_FACE_PIXELS)
    .sort((a, b) => b.width - a.width)
    .slice(0, MAX_FACES_PER_PHOTO);
  return faces.length ? describe(picture, faces) : [];
}

/** The same picture with a grey border round it. */
function withBorder(picture: Picture): Picture {
  const pad = Math.round(Math.max(picture.width, picture.height) * 0.4);
  const width = picture.width + pad * 2;
  const height = picture.height + pad * 2;
  const rgb = new Uint8Array(width * height * 3).fill(128);
  for (let y = 0; y < picture.height; y++) {
    rgb.set(
      picture.rgb.subarray(y * picture.width * 3, (y + 1) * picture.width * 3),
      ((y + pad) * width + pad) * 3,
    );
  }
  return { rgb, width, height };
}

export type SelfieResult =
  { ok: true; face: Descriptor } | { ok: false; why: 'no-face' | 'bad-picture' };

/** Where a selfie search has got to, for the progress bar. */
export type SelfieStep = { step: 'queue'; ahead: number } | { step: 'find' } | { step: 'read' };

/** Lets a progress message leave before the processor is taken. */
const breathe = () => new Promise((resolve) => setTimeout(resolve, 20));

/**
 * The biggest face in a selfie (a JPEG), once it is its turn. Nothing is
 * kept: the picture is only held in memory while it is read. Throws LaneFull
 * when too many people are waiting.
 */
export function readSelfie(
  jpegBytes: Uint8Array,
  onStep: (step: SelfieStep) => void = () => undefined,
  signal?: LaneOptions['signal'],
): Promise<SelfieResult> {
  return lane.run(
    async (): Promise<SelfieResult> => {
      onStep({ step: 'find' });
      await breathe();
      let picture = await decodeJpeg(jpegBytes);
      if (!picture) return { ok: false, why: 'bad-picture' };
      let faces = await findFaces(picture, 0.5);
      if (!faces.length) {
        // A selfie taken very close fills the frame, and the face finder misses
        // a face that touches the edges; with room round it, it finds it.
        picture = withBorder(picture);
        faces = await findFaces(picture, 0.5);
      }
      const biggest = faces.sort((a, b) => b.width - a.width)[0];
      if (!biggest) return { ok: false, why: 'no-face' };
      onStep({ step: 'read' });
      await breathe();
      const [face] = await describe(picture, [biggest]);
      return { ok: true, face: face! };
    },
    { urgent: true, signal, onPlace: (ahead) => onStep({ step: 'queue', ahead }) },
  );
}

export type ReadResult = {
  read: number;
  faces: number;
  left: number;
  /** Photos that could not be read this time; they are tried again later. */
  failed: number;
};

/** Where a batch has got to, for the Face search page's bar. */
export type ReadStep = { step: 'loading' } | ({ step: 'photo' } & ReadResult);

let running: Promise<ReadResult> | null = null;
/** Pages following the batch that runs now, whoever started it. */
const watchers = new Set<(step: ReadStep) => void>();

/**
 * Reads up to `max` wall photos not read yet, newest first, stopping early
 * once `budgetMs` has passed or `signal` stops it. A second call while one
 * runs follows that one instead of starting another.
 */
export async function readNewFaces({
  max = 10,
  budgetMs = 20_000,
  onStep,
  signal,
}: {
  max?: number;
  budgetMs?: number;
  onStep?: (step: ReadStep) => void;
  signal?: AbortSignal;
} = {}): Promise<ReadResult> {
  if (onStep) watchers.add(onStep);
  try {
    running ??= readBatch(max, budgetMs, signal).finally(() => (running = null));
    return await running;
  } finally {
    if (onStep) watchers.delete(onStep);
  }
}

async function readBatch(max: number, budgetMs: number, signal?: AbortSignal): Promise<ReadResult> {
  const tell = (step: ReadStep) => watchers.forEach((watch) => watch(step));
  await clearOldFaces();
  const { todo } = await faceStatus();
  const result: ReadResult = { read: 0, faces: 0, left: todo.length, failed: 0 };
  if (!todo.length || !faceModelReady()) return result;
  tell({ step: 'loading' });
  await breathe();
  await loadModel();
  const started = Date.now();
  const data = getData();
  // Newest first: a photo just shared is the one people look for.
  for (const id of [...todo].reverse()) {
    if (signal?.aborted || result.read >= max || Date.now() - started > budgetMs) break;
    try {
      const image = await data.photos.image(id, 'full');
      if (!image || image.photo.status !== 'approved') continue;
      const found = await lane.run(() => facesIn(new Uint8Array(image.bytes)));
      // Only if nothing was saved for it meanwhile (another copy, or the page).
      await data.settings.claim(FACE_PREFIX + id, encodeFaces(found));
      result.read++;
      result.left--;
      result.faces += found.length;
    } catch (error) {
      // One bad photo must not hold up the rest.
      console.error('Reading one photo for faces failed', error);
      result.failed++;
    }
    tell({ step: 'photo', ...result });
  }
  return result;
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
