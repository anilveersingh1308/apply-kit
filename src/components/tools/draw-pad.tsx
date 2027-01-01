"use client";

import { Eraser, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { makeCanvas, toBlob } from "@/lib/media/image";

type Point = { x: number; y: number };

/** A pad for signing with a finger, pen or mouse. Lines are smoothed and get thinner with speed. */
export function DrawPad({ onDone }: { onDone: (f: File) => void }) {
  const pad = useRef<HTMLCanvasElement>(null);
  const [lines, setLines] = useState<Point[][]>([]);
  const drawing = useRef(false);

  useEffect(() => {
    const c = pad.current;
    const ctx = c?.getContext("2d");
    if (c && ctx) paint(ctx, lines, c.width, c.height);
  }, [lines]);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };
  const finish = async () => {
    const { canvas, ctx } = makeCanvas(1500, 500);
    paint(ctx, lines, 1500, 500);
    onDone(new File([await toBlob(canvas, "image/png")], "signature.png", { type: "image/png" }));
  };

  return (
    <div>
      <canvas
        ref={pad}
        width={1200}
        height={400}
        role="img"
        aria-label="Signature pad. Sign here with a finger, pen or mouse."
        className="aspect-3/1 w-full cursor-crosshair touch-none rounded-xl border-2 border-dashed border-[#8a99b0] bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const p = point(e);
          setLines((l) => [...l, [p]]);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const p = point(e);
          setLines((l) => [...l.slice(0, -1), [...l[l.length - 1], p]]);
        }}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-main" disabled={!lines.length} onClick={finish}>
          Use this signature
        </button>
        <button type="button" className="btn" disabled={!lines.length} onClick={() => setLines(lines.slice(0, -1))}>
          <Undo2 size={18} aria-hidden /> Undo
        </button>
        <button type="button" className="btn" disabled={!lines.length} onClick={() => setLines([])}>
          <Eraser size={18} aria-hidden /> Clear
        </button>
      </div>
      <p className="mt-2 text-sm text-muted">Some forms refuse a signature drawn on a screen. Ink on paper is safer.</p>
    </div>
  );
}

function paint(ctx: CanvasRenderingContext2D, lines: Point[][], width: number, height: number) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = ctx.fillStyle = "#0c0c10";
  ctx.lineCap = ctx.lineJoin = "round";
  for (const line of lines) {
    const p = line.map((q) => ({ x: q.x * width, y: q.y * height }));
    if (p.length < 3) {
      ctx.beginPath();
      ctx.arc(p[0].x, p[0].y, width / 260, 0, 7);
      ctx.fill();
      continue;
    }
    for (let i = 1; i < p.length - 1; i++) {
      const from = { x: (p[i - 1].x + p[i].x) / 2, y: (p[i - 1].y + p[i].y) / 2 };
      const to = { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 };
      const speed = Math.hypot(to.x - from.x, to.y - from.y) / width;
      ctx.lineWidth = (width / 150) * Math.max(0.45, 1 - speed * 14);
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.quadraticCurveTo(p[i].x, p[i].y, to.x, to.y);
      ctx.stroke();
    }
  }
}
