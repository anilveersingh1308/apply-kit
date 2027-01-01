"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { drag, type Handle, type Rect } from "@/lib/media/geometry";

const handles: { id: Handle; at: string; cursor: string }[] = [
  { id: "nw", at: "-top-3 -left-3", cursor: "cursor-nwse-resize" },
  { id: "ne", at: "-top-3 -right-3", cursor: "cursor-nesw-resize" },
  { id: "sw", at: "-bottom-3 -left-3", cursor: "cursor-nesw-resize" },
  { id: "se", at: "-right-3 -bottom-3", cursor: "cursor-nwse-resize" },
];
const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

type Props = {
  picture: HTMLCanvasElement;
  rect: Rect;
  ratio: number | null;
  onChange: (r: Rect) => void;
  /** Shows where the head should be. */
  oval?: boolean;
  tall?: boolean;
};

/** The crop box. Works with touch, mouse and arrow keys (Shift with an arrow changes the size). */
export function CropStage({ picture, rect, ratio, onChange, oval, tall }: Props) {
  const view = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number; rect: Rect; handle: Handle } | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const c = view.current;
    if (!c) return;
    const by = Math.min(1, 1200 / Math.max(picture.width, picture.height));
    c.width = Math.max(1, Math.round(picture.width * by));
    c.height = Math.max(1, Math.round(picture.height * by));
    c.getContext("2d")?.drawImage(picture, 0, 0, c.width, c.height);
  }, [picture]);

  const begin = (e: PointerEvent, handle: Handle) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, rect, handle };
    setActive(true);
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    const width = view.current?.clientWidth;
    if (!s || !width) return;
    const scale = picture.width / width;
    onChange(drag(s.rect, s.handle, (e.clientX - s.x) * scale, (e.clientY - s.y) * scale, ratio, picture));
  };
  const end = () => {
    start.current = null;
    setActive(false);
  };
  const onKey = (e: KeyboardEvent) => {
    const way = arrows[e.key];
    if (!way) return;
    e.preventDefault();
    const step = Math.max(1, picture.width / 200);
    onChange(drag(rect, e.shiftKey ? "se" : "move", way[0] * step, way[1] * step, ratio, picture));
  };
  const share = (v: number, all: number) => `${(v / all) * 100}%`;
  const pointer = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  return (
    <div className="flex justify-center overflow-hidden rounded-xl bg-[#dfe6f1] p-4">
      <div className="relative inline-block touch-none overflow-visible select-none">
        <canvas ref={view} className={`block h-auto max-w-full ${tall ? "max-h-[62vh]" : "max-h-[46vh]"} w-auto`} />
        <div className="absolute inset-0 overflow-hidden">
          <div
            aria-hidden
            className="absolute shadow-[0_0_0_9999px_rgb(20_33_58/0.55)]"
            style={{
              left: share(rect.x, picture.width),
              top: share(rect.y, picture.height),
              width: share(rect.w, picture.width),
              height: share(rect.h, picture.height),
            }}
          />
        </div>
        <div
          role="group"
          tabIndex={0}
          aria-label="Crop box. Arrow keys move it. Shift with an arrow key changes its size."
          className="absolute cursor-move border-2 border-white outline-offset-4"
          style={{
            left: share(rect.x, picture.width),
            top: share(rect.y, picture.height),
            width: share(rect.w, picture.width),
            height: share(rect.h, picture.height),
          }}
          onPointerDown={(e) => begin(e, "move")}
          onKeyDown={onKey}
          {...pointer}
        >
          {active && !oval ? (
            <div aria-hidden className="absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="border border-white/40" />
              ))}
            </div>
          ) : null}
          {oval ? (
            <span
              aria-hidden
              className="absolute top-[9%] left-1/2 h-[72%] w-[62%] -translate-x-1/2 rounded-[50%] border-2 border-dashed border-white/90"
            />
          ) : null}
          {handles.map((h) => (
            <span
              key={h.id}
              aria-hidden
              className={`absolute grid size-8 place-items-center ${h.at} ${h.cursor}`}
              onPointerDown={(e) => begin(e, h.id)}
              {...pointer}
            >
              <span className="size-4 rounded-full border-2 border-white bg-accent" />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
