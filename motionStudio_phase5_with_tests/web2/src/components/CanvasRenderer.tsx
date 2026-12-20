import { useEffect, useRef, useState } from "react";
import type { DrawOp } from "../types";

const imgCache = new Map<string, HTMLImageElement>();
const imgLoading = new Set<string>();

function ensureImages(ops: DrawOp[], onReady: () => void) {
  for (const [op, ...args] of ops) {
    if (op !== "image") continue;
    const src = String(args[0] ?? "");
    if (!src || imgCache.has(src) || imgLoading.has(src)) continue;
    imgLoading.add(src);
    const img = new Image();
    img.onload = () => {
      imgCache.set(src, img);
      imgLoading.delete(src);
      onReady();
    };
    img.onerror = () => {
      imgLoading.delete(src);
    };
    img.src = src;
  }
}

function makeFill(
  ctx: CanvasRenderingContext2D,
  color: string,
  y: number,
  h: number,
  fill2?: string,
) {
  if (fill2) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, color);
    g.addColorStop(1, fill2);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = color;
  }
}

function normalizePoints(value: unknown): [number, number][] {
  if (!Array.isArray(value)) return [];
  if (value.length && Array.isArray(value[0])) {
    return value
      .filter((pt): pt is [number, number] => Array.isArray(pt) && pt.length >= 2)
      .map(([x, y]) => [Number(x), Number(y)]);
  }
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < value.length; i += 2) {
    out.push([Number(value[i]), Number(value[i + 1])]);
  }
  return out;
}

export function CanvasRenderer({
  commands,
  className,
}: {
  commands: DrawOp[];
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, bump] = useState(0);

  useEffect(() => {
    ensureImages(commands, () => bump((n) => n + 1));
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    canvas.width = 1280;
    canvas.height = 720;
    ctx.clearRect(0, 0, 1280, 720);

    for (const entry of commands) {
      if (!Array.isArray(entry)) continue;
      const [op, ...args] = entry;
      switch (op) {
        case "clear": {
          const [color] = args as [string];
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = color || "#000000";
          ctx.fillRect(0, 0, 1280, 720);
          ctx.restore();
          break;
        }
        case "rect": {
          const [x, y, w, h, color] = args as [number, number, number, number, string];
          ctx.fillStyle = color;
          ctx.fillRect(x, y, w, h);
          break;
        }
        case "box": {
          const [x, y, w, h, color, radius, fill2, stroke, strokeWidth] = args as [
            number,
            number,
            number,
            number,
            string,
            number,
            string?,
            string?,
            number?,
          ];
          const r = Math.max(0, Math.min(Number(radius) || 0, w / 2, h / 2));
          ctx.beginPath();
          ctx.roundRect(x + 5, y + 7, w, h, r);
          ctx.fillStyle = "rgba(18,14,28,0.18)";
          ctx.fill();

          ctx.beginPath();
          ctx.roundRect(x, y, w, h, r);
          makeFill(ctx, color, y, h, fill2 || undefined);
          ctx.fill();
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(0, strokeWidth ?? 4);
            ctx.stroke();
          }
          break;
        }
        case "paper": {
          const [x, y, w, h, color, angle] = args as [number, number, number, number, string, number];
          ctx.save();
          ctx.translate(x + w / 2, y + h / 2);
          ctx.rotate(((angle || 0) * Math.PI) / 180);
          ctx.translate(-(x + w / 2), -(y + h / 2));
          ctx.beginPath();
          ctx.moveTo(x + 6, y);
          ctx.lineTo(x + w - 4, y + 2);
          ctx.lineTo(x + w, y + h - 6);
          ctx.lineTo(x + w - 7, y + h);
          ctx.lineTo(x + 2, y + h - 2);
          ctx.closePath();
          ctx.save();
          ctx.translate(4, 7);
          ctx.fillStyle = "rgba(18,14,28,0.18)";
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = color;
          ctx.fill();
          ctx.restore();
          break;
        }
        case "circle": {
          const [x, y, radius, color, fill2, stroke, strokeWidth] = args as [
            number,
            number,
            number,
            string,
            string?,
            string?,
            number?,
          ];
          const rad = Math.max(0, Number(radius) || 0);
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          makeFill(ctx, color, y - rad, rad * 2, fill2 || undefined);
          ctx.fill();
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(0, strokeWidth ?? 4);
            ctx.stroke();
          }
          break;
        }
        case "line": {
          const [x1, y1, x2, y2, color, width] = args as [number, number, number, number, string, number];
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = color;
          ctx.lineWidth = width || 2;
          ctx.lineCap = "round";
          ctx.stroke();
          break;
        }
        case "polygon": {
          const [ptsRaw, color] = args;
          const pts = normalizePoints(ptsRaw);
          if (pts.length < 3) break;
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
          break;
        }
        case "text": {
          const [text, x, y, size, color, bold, align] = args as [
            string,
            number,
            number,
            number,
            string,
            boolean?,
            CanvasTextAlign?,
          ];
          ctx.font = `${bold ? "bold " : ""}${size || 28}px "Inter Variable", "Segoe UI", sans-serif`;
          ctx.textBaseline = "alphabetic";
          ctx.textAlign = align ?? "left";
          ctx.fillStyle = color || "#ffffff";
          ctx.fillText(String(text ?? ""), x, y);
          break;
        }
        case "image": {
          const [src, x, y, w, h, angle] = args as [string, number, number, number, number, number?];
          const img = imgCache.get(String(src));
          if (!img || !img.complete) {
            ctx.save();
            ctx.fillStyle = "rgba(139,92,246,0.12)";
            ctx.fillRect(x, y, w, h);
            ctx.restore();
            break;
          }
          ctx.save();
          if (angle) {
            ctx.translate(x + w / 2, y + h / 2);
            ctx.rotate((angle * Math.PI) / 180);
            ctx.translate(-(x + w / 2), -(y + h / 2));
          }
          ctx.drawImage(img, x, y, w, h);
          ctx.restore();
          break;
        }
        case "save":
          ctx.save();
          break;
        case "restore":
          ctx.restore();
          break;
        case "translate": {
          const [x, y] = args as [number, number];
          ctx.translate(x || 0, y || 0);
          break;
        }
        case "rotate": {
          const [angle, cx, cy] = args as [number, number, number];
          ctx.translate(cx || 0, cy || 0);
          ctx.rotate(((angle || 0) * Math.PI) / 180);
          ctx.translate(-(cx || 0), -(cy || 0));
          break;
        }
        case "scale": {
          const [sx, sy] = args as [number, number];
          ctx.scale(sx ?? 1, sy ?? sx ?? 1);
          break;
        }
      }
    }
  }, [commands]);

  return (
    <canvas
      ref={ref}
      width={1280}
      height={720}
      className={className}
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
