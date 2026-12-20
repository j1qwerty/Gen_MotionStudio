import { useEffect, useRef, useState } from "react";

export type Ops = [string, ...any[]][];

const imageCache = new Map<string, HTMLImageElement>();
const imageWaiting = new Map<string, Set<() => void>>();

function loadImages(commands: Ops, onLoaded: () => void) {
  for (const [op, ...args] of commands) {
    if (op !== "image") continue;
    const src = String(args[0] ?? "");
    if (!src || imageCache.has(src)) continue;
    const pending = imageWaiting.get(src);
    if (pending) {
      pending.add(onLoaded);
      continue;
    }
    const listeners = new Set([onLoaded]);
    imageWaiting.set(src, listeners);
    const img = new Image();
    img.onload = () => {
      imageCache.set(src, img);
      imageWaiting.delete(src);
      listeners.forEach((fn) => fn());
    };
    img.onerror = () => {
      imageWaiting.delete(src);
    };
    img.src = src;
  }
}

function fillStyle(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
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

type DrawingProps = { commands: Ops };

function polygonPoints(value: unknown): [number, number][] {
  if (!Array.isArray(value)) return [];
  if (value.length && Array.isArray(value[0])) {
    return value
      .filter(
        (point): point is [number, number] =>
          Array.isArray(point) && point.length >= 2,
      )
      .map(([x, y]) => [Number(x), Number(y)]);
  }
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < value.length; i += 2) {
    points.push([Number(value[i]), Number(value[i + 1])]);
  }
  return points;
}

export function Drawing({ commands }: DrawingProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [revision, bump] = useState(0);

  useEffect(() => {
    loadImages(commands, () => bump((v) => v + 1));
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    canvas.width = 1280;
    canvas.height = 720;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const [op, ...args] of commands) {
      switch (op) {
        case "text": {
          const [text, x, y, size, color, bold, align] = args as [
            string,
            number,
            number,
            number,
            string,
            boolean,
            CanvasTextAlign?,
          ];
          ctx.font = `${bold ? "bold " : ""}${size}px "Segoe UI", sans-serif`;
          ctx.textBaseline = "alphabetic";
          ctx.textAlign = align ?? "left";
          ctx.fillStyle = color;
          ctx.fillText(String(text), x, y);
          break;
        }
        case "paper": {
          const [x, y, w, h, color, angle] = args as [
            number,
            number,
            number,
            number,
            string,
            number,
          ];
          ctx.save();
          ctx.translate(x + w / 2, y + h / 2);
          ctx.rotate((angle * Math.PI) / 180);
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
          ctx.fillStyle = "rgba(119,106,85,0.157)";
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = color;
          ctx.fill();
          ctx.restore();
          break;
        }
        case "box": {
          const [x, y, w, h, color, radius, fill2, stroke, strokeWidth] =
            args as [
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
          const r = Math.max(0, Math.min(radius, w / 2, h / 2));
          const rounded = (left: number, top: number) => {
            ctx.beginPath();
            ctx.roundRect(left, top, w, h, r);
          };
          rounded(x + 5, y + 7);
          ctx.fillStyle = "rgba(119,106,85,0.133)";
          ctx.fill();
          rounded(x, y);
          fillStyle(ctx, color, x, y, w, h, fill2 || undefined);
          ctx.fill();
          if (stroke) {
            rounded(x, y);
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(0, strokeWidth ?? 4);
            ctx.stroke();
          }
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
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          fillStyle(
            ctx,
            color,
            x - radius,
            y - radius,
            radius * 2,
            radius * 2,
            fill2 || undefined,
          );
          ctx.fill();
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = Math.max(0, strokeWidth ?? 4);
            ctx.stroke();
          }
          break;
        }
        case "image": {
          const [src, x, y, w, h, angle] = args as [
            string,
            number,
            number,
            number,
            number,
            number?,
          ];
          const img = imageCache.get(String(src));
          if (!img || !img.complete) {
            ctx.save();
            ctx.fillStyle = "rgba(120,120,120,0.15)";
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
        case "line": {
          const [x1, y1, x2, y2, color, width] = args as [
            number,
            number,
            number,
            number,
            string,
            number,
          ];
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = "round";
          ctx.stroke();
          break;
        }
        case "rect": {
          const [x, y, w, h, color] = args as [
            number,
            number,
            number,
            number,
            string,
          ];
          ctx.fillStyle = color;
          ctx.fillRect(x, y, w, h);
          break;
        }
        case "polygon": {
          const [pointsValue, color] = args;
          const points = polygonPoints(pointsValue);
          if (points.length < 3) break;
          ctx.beginPath();
          ctx.moveTo(points[0][0], points[0][1]);
          for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
          break;
        }
        case "clear": {
          const [color] = args as [string];
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = color;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.restore();
          break;
        }
        case "save":
          ctx.save();
          break;
        case "restore":
          ctx.restore();
          break;
        case "rotate": {
          const [angle, cx, cy] = args as [number, number, number];
          ctx.translate(cx, cy);
          ctx.rotate((angle * Math.PI) / 180);
          ctx.translate(-cx, -cy);
          break;
        }
        case "translate": {
          const [x, y] = args as [number, number];
          ctx.translate(x, y);
          break;
        }
        case "scale": {
          const [x, y] = args as [number, number];
          ctx.scale(x, y);
          break;
        }
      }
    }
  }, [commands, revision]);

  return (
    <canvas
      ref={canvasRef}
      width={1280}
      height={720}
      style={{ display: "block", width: "100%", height: "100%" }}
    />
  );
}
