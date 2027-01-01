/** Byte-level work on finished pictures: print density and exact file sizes. Runs in the browser and in tests. */
type Bytes = Uint8Array<ArrayBuffer>;

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array) {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8;
const hasJfif = (b: Uint8Array) => b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a;
const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50;
const PNG_HEAD = 33;

function pngChunk(type: string, data: Uint8Array): Bytes {
  const body = join(new TextEncoder().encode(type), data);
  const out = new Uint8Array(body.length + 8);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(body, 4);
  view.setUint32(body.length + 4, crc32(body));
  return out;
}

/** Writes the print density into the file, because some portals and printers read it. */
export function setDpi(bytes: Uint8Array, dpi: number): Bytes {
  if (isJpeg(bytes)) {
    if (hasJfif(bytes)) {
      const out = join(bytes);
      const view = new DataView(out.buffer);
      out[13] = 1;
      view.setUint16(14, dpi);
      view.setUint16(16, dpi);
      return out;
    }
    const [a, b] = [dpi >> 8, dpi & 255];
    const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, a, b, a, b, 0, 0]);
    return join(bytes.slice(0, 2), app0, bytes.slice(2));
  }
  if (isPng(bytes)) {
    const data = new Uint8Array(9);
    const view = new DataView(data.buffer);
    view.setUint32(0, Math.round(dpi / 0.0254));
    view.setUint32(4, Math.round(dpi / 0.0254));
    data[8] = 1;
    return join(bytes.slice(0, PNG_HEAD), pngChunk("pHYs", data), bytes.slice(PNG_HEAD));
  }
  return join(bytes);
}

/** Fills a file up to a minimum size with an empty comment. The picture itself does not change. */
export function padTo(bytes: Uint8Array, size: number): Bytes {
  let missing = size - bytes.length;
  if (missing <= 0) return join(bytes);
  if (isJpeg(bytes)) {
    const blocks: Uint8Array[] = [];
    while (missing > 0) {
      const length = Math.min(65533, Math.max(missing - 4, 1));
      const block = new Uint8Array(length + 4).fill(0x20);
      block.set([0xff, 0xfe, (length + 2) >> 8, (length + 2) & 255]);
      blocks.push(block);
      missing -= block.length;
    }
    // The comment goes after the density block, which has to come first.
    const at = hasJfif(bytes) ? 4 + ((bytes[4] << 8) | bytes[5]) : 2;
    return join(bytes.slice(0, at), ...blocks, bytes.slice(at));
  }
  if (isPng(bytes)) {
    const data = new Uint8Array(Math.max(missing - 12, 9)).fill(0x20);
    data.set(new TextEncoder().encode("Comment\0"));
    return join(bytes.slice(0, PNG_HEAD), pngChunk("tEXt", data), bytes.slice(PNG_HEAD));
  }
  return join(bytes);
}

/** Portals count a KB as 1000 or 1024 bytes. These limits satisfy both. */
export const mostBytes = (kb: number) => kb * 1000;
export const leastBytes = (kb: number) => Math.ceil(kb * 1024);

export function showSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  return bytes < 999_500 ? `${Math.round(bytes / 1000)} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;
}

export type Unit = "px" | "mm" | "cm" | "in";
export function toPixels(value: number, unit: Unit, dpi: number): number {
  const inches = { px: value / dpi, mm: value / 25.4, cm: value / 2.54, in: value }[unit];
  return Math.max(1, Math.round(inches * dpi));
}
export function fromPixels(px: number, unit: Unit, dpi: number): number {
  const value = { px, mm: (px / dpi) * 25.4, cm: (px / dpi) * 2.54, in: px / dpi }[unit];
  return Number(value.toFixed(unit === "px" ? 0 : 2));
}
