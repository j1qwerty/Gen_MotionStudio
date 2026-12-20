import { useEffect, useRef } from "react";

export type Ops = [string, ...any[]][];

type DrawingProps = { commands: Ops };

function polygonPoints(value: unknown): [number, number][] {
  if (!Array.isArray(value)) return [];
  if (value.length && Array.isArray(value[0])) {
    return value
      .filter((point): point is [number, number] => Array.isArray(point) && point.length >= 2)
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    canvas.width = 1280;
    canvas.height = 720;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const [op, ...args] of commands) {
      switch (op) {
        case "text": {
          const [text, x, y, size, color, bold, align] = args as [string, number, number, number, string, boolean, CanvasTextAlign?];
          ctx.font = `${bold ? "bold " : ""}${size}px "Segoe UI", sans-serif`;
          ctx.textBaseline = "alphabetic";
          ctx.textAlign = align ?? "left";
          ctx.fillStyle = color;
          ctx.fillText(String(text), x, y);
          break;
        }
        case "paper": {
          const [x, y, w, h, color, angle] = args as [number, number, number, number, string, number];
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
          const [x, y, w, h, color, radius] = args as [number, number, number, number, string, number];
          const r = Math.max(0, Math.min(radius, w / 2, h / 2));
          const rounded = (left: number, top: number) => {
            ctx.beginPath();
            ctx.roundRect(left, top, w, h, r);
          };
          rounded(x + 5, y + 7);
          ctx.fillStyle = "rgba(119,106,85,0.133)";
          ctx.fill();
          rounded(x, y);
          ctx.fillStyle = color;
          ctx.fill();
          break;
        }
        case "circle": {
          const [x, y, radius, color] = args as [number, number, number, string];
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          break;
        }
        case "line": {
          const [x1, y1, x2, y2, color, width] = args as [number, number, number, number, string, number];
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
          const [x, y, w, h, color] = args as [number, number, number, number, string];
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
  }, [commands]);

  return <canvas ref={canvasRef} width={1280} height={720} style={{ display: "block", width: "100%", height: "100%" }} />;
}
