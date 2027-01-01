export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { width: number; height: number };

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));

/** The largest box of a given shape inside a picture. */
export function largest(size: Size, ratio: number | null): Rect {
  if (!ratio) return { x: 0, y: 0, w: size.width, h: size.height };
  const w = Math.min(size.width, size.height * ratio);
  const h = w / ratio;
  return { x: (size.width - w) / 2, y: (size.height - h) / 2, w, h };
}

/** Moves a box back into the picture, and shrinks it evenly if it is too big. */
export function keepInside(r: Rect, size: Size): Rect {
  const s = Math.min(1, size.width / r.w, size.height / r.h);
  const [w, h] = [r.w * s, r.h * s];
  const x = clamp(r.x + (r.w - w) / 2, 0, size.width - w);
  const y = clamp(r.y + (r.h - h) / 2, 0, size.height - h);
  return { x, y, w, h };
}

/** Grows a box evenly to a shape. It may go past the picture; the gap is filled with white. */
export function growTo(r: Rect, ratio: number, margin = 0): Rect {
  const w = Math.max(r.w * (1 + margin * 2), r.h * (1 + margin * 2) * ratio);
  const h = w / ratio;
  return { x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h / 2, w, h };
}

export type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

/** Moves or resizes a crop box. With a fixed shape, the opposite corner or side stays where it is. */
export function drag(start: Rect, handle: Handle, dx: number, dy: number, ratio: number | null, size: Size): Rect {
  if (handle === "move") {
    const x = clamp(start.x + dx, 0, size.width - start.w);
    const y = clamp(start.y + dy, 0, size.height - start.h);
    return { ...start, x, y };
  }
  const least = Math.max(12, Math.min(size.width, size.height) * 0.03);
  const west = handle.includes("w");
  const north = handle.includes("n");
  const sideways = west || handle.includes("e");
  const upright = north || handle.includes("s");
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const roomW = west ? right : size.width - start.x;
  const roomH = north ? bottom : size.height - start.y;
  let w = sideways ? clamp(start.w + (west ? -dx : dx), least, roomW) : start.w;
  let h = upright ? clamp(start.h + (north ? -dy : dy), least, roomH) : start.h;
  if (ratio) {
    if (!sideways) w = h * ratio;
    else if (!upright || w / h > ratio) h = w / ratio;
    else w = h * ratio;
    const shrink = Math.min(1, roomW / w, roomH / h);
    w *= shrink;
    h *= shrink;
  }
  return { x: west ? right - w : start.x, y: north ? bottom - h : start.y, w, h };
}

/** Places a head at a usual ID-photo height. `face` runs from the eyebrows to the chin. */
export function headCrop(face: Rect, ratio: number, headShare = 0.7): Rect {
  const chin = face.y + face.h * 1.04;
  const crown = face.y - face.h * 0.52;
  const h = (chin - crown) / headShare;
  const w = h * ratio;
  return { x: face.x + face.w / 2 - w / 2, y: crown - h * Math.max(0.05, (1 - headShare) * 0.36), w, h };
}

export type Sheet = { cols: number; rows: number; turned: boolean; count: number };

/** How many copies fit on a sheet, trying the photo upright and on its side. All values in millimetres. */
export function planSheet(sheet: [number, number], photo: [number, number], gap = 1.5, margin = 2): Sheet {
  const along = (room: number, item: number) => Math.max(0, Math.floor((room - margin * 2 + gap) / (item + gap)));
  const upright = { cols: along(sheet[0], photo[0]), rows: along(sheet[1], photo[1]) };
  const side = { cols: along(sheet[0], photo[1]), rows: along(sheet[1], photo[0]) };
  const turned = side.cols * side.rows > upright.cols * upright.rows;
  const best = turned ? side : upright;
  return { ...best, turned, count: best.cols * best.rows };
}

/** Reads "1-3, 5, 8-" into page numbers counted from 0. Null means the text isn't clear. */
export function readPages(text: string, total: number): number[] | null {
  const out: number[] = [];
  for (const part of text
    .replace(/\s*[-–]\s*/g, "-")
    .split(/[,;\s]+/)
    .filter(Boolean)) {
    const m = part.match(/^(\d*)(-?)(\d*)$/);
    if (!m || (!m[1] && !m[3])) return null;
    const a = Number(m[1] || 1);
    const b = m[2] ? Number(m[3] || total) : a;
    if (a < 1 || b < a || b > total) return null;
    for (let p = a; p <= b; p++) if (!out.includes(p - 1)) out.push(p - 1);
  }
  return out.length ? out : null;
}
