// Copies the face and background helper into public/, so it is served by this site and not by another company.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/mediapipe", { recursive: true });
for (const name of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"])
  copyFileSync(`node_modules/@mediapipe/tasks-vision/wasm/${name}`, `public/mediapipe/${name}`);
