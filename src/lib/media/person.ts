import type { FaceDetector, ImageSegmenter } from "@mediapipe/tasks-vision";
import type { Rect } from "./geometry";
import { FileError, makeCanvas, scaled } from "./image";

/** Face finding and background removal. Both models are served by this site and run on the person's own device. */
const files = {
  wasmLoaderPath: "/mediapipe/vision_wasm_internal.js",
  wasmBinaryPath: "/mediapipe/vision_wasm_internal.wasm",
};
const failed = () => new FileError("The photo helper didn't load. Check your internet and try again.");

/** Loads once, and tries again next time if loading failed. */
function once<T>(make: () => Promise<T>) {
  let ready: Promise<T> | null = null;
  return () => {
    ready ??= make().catch((e) => {
      console.warn("photo helper", e instanceof Error ? e.message : e);
      ready = null;
      throw failed();
    });
    return ready;
  };
}

const getFinder = once<FaceDetector>(async () => {
  const { FaceDetector } = await import("@mediapipe/tasks-vision");
  return FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/blaze_face_short_range.tflite", delegate: "CPU" },
    runningMode: "IMAGE",
    minDetectionConfidence: 0.5,
  });
});
const getCutter = once<ImageSegmenter>(async () => {
  const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
  return ImageSegmenter.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/models/selfie_segmenter.tflite", delegate: "CPU" },
    runningMode: "IMAGE",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
});

/** All faces, largest first. */
export async function findFaces(picture: HTMLCanvasElement): Promise<Rect[]> {
  const finder = await getFinder();
  const by = Math.min(1, 900 / Math.max(picture.width, picture.height));
  const { detections } = finder.detect(scaled(picture, by));
  return detections
    .flatMap((d) => (d.boundingBox ? [d.boundingBox] : []))
    .map((b) => ({ x: b.originX / by, y: b.originY / by, w: b.width / by, h: b.height / by }))
    .sort((a, b) => b.w * b.h - a.w * a.h);
}

/** Replaces everything behind a person. A null colour makes it transparent. */
export async function newBackground(picture: HTMLCanvasElement, colour: string | null): Promise<HTMLCanvasElement> {
  const model = await getCutter();
  const result = model.segment(scaled(picture, Math.min(1, 1024 / Math.max(picture.width, picture.height))));
  const mask = result.confidenceMasks?.at(-1);
  if (!mask) throw failed();
  const values = mask.getAsFloat32Array();
  const { canvas: alpha, ctx } = makeCanvas(mask.width, mask.height);
  const pixels = ctx.createImageData(mask.width, mask.height);
  let person = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Math.min(1, Math.max(0, (values[i] - 0.4) / 0.35));
    pixels.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255;
    if (v > 0.5) person++;
  }
  result.close();
  if (person < values.length * 0.03)
    throw new FileError("No person was found in this photo, so the background was left as it is.");
  ctx.putImageData(pixels, 0, 0);

  const { canvas, ctx: out } = makeCanvas(picture.width, picture.height);
  out.drawImage(alpha, 0, 0, canvas.width, canvas.height);
  out.globalCompositeOperation = "source-in";
  out.drawImage(picture, 0, 0);
  if (colour) {
    out.globalCompositeOperation = "destination-over";
    out.fillStyle = colour;
    out.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}
