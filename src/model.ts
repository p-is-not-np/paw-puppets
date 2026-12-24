import { HandLandmarker } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import binaryUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelUrl from './hand_landmarker.task?url';

/**
 * The hand model for one zone of the picture.
 *
 * It runs in the page and not in a worker, so the game also works where a host forbids workers
 * (`worker-src 'none'`). It costs little: the page has nothing to draw until it is done.
 *
 * Nothing is sent anywhere. The package is pinned to 0.10.35 because from 1.0.0 it
 * reports usage to Google.
 */
export interface Model {
  gpu: boolean;
  /** 21 points for each hand, in pixels of the frame. `at` has to rise with every call. */
  find(frame: ImageBitmap, at: number): Float32Array[];
}

export async function openModel(numHands: number): Promise<Model> {
  try {
    return await open(numHands, true);
  } catch (err) {
    console.warn('No GPU for the hand model:', err);
    return open(numHands, false);
  }
}

async function open(numHands: number, gpu: boolean): Promise<Model> {
  const model = await HandLandmarker.createFromOptions(
    { wasmLoaderPath: loaderUrl, wasmBinaryPath: binaryUrl },
    {
      baseOptions: { modelAssetPath: modelUrl, delegate: gpu ? 'GPU' : 'CPU' },
      canvas: document.createElement('canvas'),
      runningMode: 'VIDEO',
      numHands,
      // Lower than usual, for kids who stand back. It finds 14% more of the small hands, and
      // the presence check below still throws out what is not a hand. Leave that one at 0.5:
      // at 0.3 it kept a few more claws, but also put hands on a face and on a pile of books.
      minHandDetectionConfidence: 0.3,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    },
  );
  // The first run compiles shaders. Spend that time behind the start screen.
  const blank = document.createElement('canvas');
  blank.width = blank.height = 64;
  blank.getContext('2d')!.fillRect(0, 0, 64, 64);
  model.detectForVideo(blank, 0);
  return {
    gpu,
    find: (frame, at) =>
      model.detectForVideo(frame, at).landmarks.map((points) => {
        const h = new Float32Array(points.length * 2);
        points.forEach((p, i) => {
          h[i * 2] = p.x * frame.width;
          h[i * 2 + 1] = p.y * frame.height;
        });
        return h;
      }),
  };
}
