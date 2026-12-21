/**
 * The face model, in the browser only. Loaded on demand (about 7 MB on a
 * phone, 13 MB with the stronger detector the secretariat uses), from the
 * portal's own /models/face folder.
 */
import type { Descriptor } from './logic';

type FaceApi = typeof import('@vladmandic/face-api');
export type Detector = 'tiny' | 'ssd';

const MODELS = '/models/face';
let api: Promise<FaceApi> | null = null;
const ready = new Map<Detector, Promise<void>>();

function faceApi(): Promise<FaceApi> {
  api ??= import('@vladmandic/face-api');
  return api;
}

/** Loads the model once; later calls reuse it. */
export function loadFaceModel(detector: Detector): Promise<void> {
  let loading = ready.get(detector);
  if (!loading) {
    loading = (async () => {
      const fa = await faceApi();
      await Promise.all([
        detector === 'tiny'
          ? fa.nets.tinyFaceDetector.loadFromUri(MODELS)
          : fa.nets.ssdMobilenetv1.loadFromUri(MODELS),
        fa.nets.faceLandmark68Net.loadFromUri(MODELS),
        fa.nets.faceRecognitionNet.loadFromUri(MODELS),
      ]);
    })();
    // A failed load (no signal) can be tried again.
    loading.catch(() => ready.delete(detector));
    ready.set(detector, loading);
  }
  return loading;
}

export type FoundFace = { descriptor: Descriptor; area: number };

/** Every face in the picture, biggest first. */
export async function findFaces(
  picture: HTMLCanvasElement,
  detector: Detector,
): Promise<FoundFace[]> {
  await loadFaceModel(detector);
  const fa = await faceApi();
  const options =
    detector === 'tiny'
      ? new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 })
      : new fa.SsdMobilenetv1Options({ minConfidence: 0.5 });
  const results = await fa
    .detectAllFaces(picture, options)
    .withFaceLandmarks()
    .withFaceDescriptors();
  return results
    .map((r) => ({
      descriptor: Array.from(r.descriptor),
      area: r.detection.box.width * r.detection.box.height,
    }))
    .sort((a, b) => b.area - a.area);
}

/**
 * A picture drawn onto a canvas no wider or taller than maxSide, so a big
 * camera photo does not take ages. The browser turns it the right way up.
 */
export async function pictureFrom(source: Blob, maxSide: number): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The same picture with a plain border round it. A selfie taken very close
 * fills the frame, and the quick face finder misses a face that touches the
 * edges; with room round it, it finds it.
 */
export function withBorder(picture: HTMLCanvasElement): HTMLCanvasElement {
  const pad = Math.round(Math.max(picture.width, picture.height) * 0.4);
  const canvas = document.createElement('canvas');
  canvas.width = picture.width + pad * 2;
  canvas.height = picture.height + pad * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(picture, pad, pad);
  return canvas;
}
