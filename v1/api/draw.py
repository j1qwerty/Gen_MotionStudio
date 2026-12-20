"""Safe Skia drawing primitives for user-authored MotionStudio operation lists."""
from __future__ import annotations
import math
from functools import lru_cache
from pathlib import Path
import skia

ROOT = Path(__file__).resolve().parent.parent
MEDIA_ROOTS = {
    "art": ROOT / "web-astra" / "public" / "art",
    "media": ROOT / "data" / "media",
}
WIDTH, HEIGHT = 1280, 720
FONT_CANDIDATES = [
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
]
FONT_BOLD_CANDIDATES = [
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]
FONT = next((p for p in FONT_CANDIDATES if Path(p).is_file()), None)
FONT_BOLD = next((p for p in FONT_BOLD_CANDIDATES if Path(p).is_file()), None)

def _number(value, default=0.0):
    try:
        result=float(value)
        return result if math.isfinite(result) else default
    except (TypeError,ValueError): return default

def _color(value):
    """Convert #RRGGBB (optionally #RRGGBBAA) to Skia ARGB."""
    try:
        s=str(value).strip().lstrip('#')
        if len(s)==3: s=''.join(ch*2 for ch in s)
        if len(s)==6: r,g,b=(int(s[i:i+2],16) for i in (0,2,4)); a=255
        elif len(s)==8: r,g,b,a=(int(s[i:i+2],16) for i in (0,2,4,6))
        else: return skia.ColorWHITE
        return skia.ColorSetARGB(a,r,g,b)
    except (TypeError,ValueError): return skia.ColorWHITE

@lru_cache(maxsize=96)
def _font(size, bold=False):
    face = None
    path = FONT_BOLD if bold else FONT
    if path:
        face = skia.Typeface.MakeFromFile(path)
    if face is None:
        face = skia.Typeface.MakeDefault()
    return skia.Font(face, max(1.0, _number(size, 1.0)))

def _paint(color, *, width=1, fill=True):
    p=skia.Paint(Color=_color(color),AntiAlias=True)
    if not fill:
        p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(max(0,_number(width)))
        p.setStrokeCap(skia.Paint.kRound_Cap); p.setStrokeJoin(skia.Paint.kRound_Join)
    return p

def _gradient(x, y, w, h, c1, c2):
    """Vertical two-stop gradient paint from c1 to c2 over the given rect."""
    g = skia.GradientShader.MakeLinear(
        [skia.Point(x, y), skia.Point(x, y + h)],
        [_color(c1), _color(c2)],
    )
    p = skia.Paint(AntiAlias=True)
    p.setShader(g)
    return p

@lru_cache(maxsize=64)
def _image(src):
    """Resolve a /art/ or /media/ path to a cached Skia image."""
    try:
        kind, _, name = str(src).lstrip("/").partition("/")
    except Exception:
        return None
    root = MEDIA_ROOTS.get(kind)
    if not root:
        return None
    path = root / name
    if not path.is_file():
        return None
    try:
        with open(path, "rb") as f:
            return skia.Image.MakeFromEncoded(f.read())
    except Exception:
        return None


def paint(canvas, ops):
    """Paint operation arrays on canvas without leaking canvas state.

    Text coordinates are alphabetic baselines. Unknown or malformed operations
    are skipped; restore operations cannot pop the caller's canvas save frame.
    """
    base=canvas.save(); user_saves=0
    try:
        for op in ops if isinstance(ops,(list,tuple)) else ():
            if not isinstance(op,(list,tuple)) or not op: continue
            kind=op[0]
            try:
                if kind=='save':
                    canvas.save(); user_saves+=1
                elif kind=='restore':
                    if user_saves:
                        canvas.restore(); user_saves-=1
                elif kind=='clear' and len(op)>=2:
                    canvas.drawRect(skia.Rect.MakeWH(WIDTH,HEIGHT),_paint(op[1]))
                elif kind=='text' and len(op)>=8:
                    _,text,x,y,size,color,bold,align=op[:8]
                    f=_font(_number(size,1),bool(bold)); text=str(text); x=_number(x); y=_number(y)
                    alignment=str(align).lower(); text_width=f.measureText(text)
                    if alignment=='center': x-=text_width/2
                    elif alignment=='right': x-=text_width
                    canvas.drawString(text,x,y,f,_paint(color))
                elif kind=='paper' and len(op)>=7:
                    _,x,y,w,h,color,angle=op[:7]
                    x,y,w,h=map(_number,(x,y,w,h)); canvas.save(); canvas.rotate(_number(angle),x+w/2,y+h/2)
                    path=skia.Path(); path.moveTo(x+6,y); path.lineTo(x+w-4,y+2); path.lineTo(x+w,y+h-6); path.lineTo(x+w-7,y+h); path.lineTo(x+2,y+h-2); path.close()
                    shadow=skia.Paint(Color=skia.ColorSetARGB(40,119,106,85),AntiAlias=True)
                    canvas.save(); canvas.translate(4,7); canvas.drawPath(path,shadow); canvas.restore()
                    canvas.drawPath(path,_paint(color)); canvas.restore()
                elif kind=='box' and len(op)>=7:
                    _,x,y,w,h,color,radius=op[:7]
                    x,y,w,h=map(_number,(x,y,w,h)); radius=max(0,_number(radius))
                    fill2=str(op[7]) if len(op)>7 and op[7] else ''
                    stroke=str(op[8]) if len(op)>8 and op[8] else ''
                    stroke_w=max(0,_number(op[9],4)) if len(op)>9 else 4
                    rect=skia.Rect.MakeXYWH(x,y,w,h)
                    canvas.drawRoundRect(skia.Rect.MakeXYWH(x+5,y+7,w,h),radius,radius,skia.Paint(Color=skia.ColorSetARGB(34,119,106,85),AntiAlias=True))
                    body=_gradient(x,y,w,h,color,fill2) if fill2 else _paint(color)
                    canvas.drawRoundRect(rect,radius,radius,body)
                    if stroke: canvas.drawRoundRect(rect,radius,radius,_paint(stroke,width=stroke_w,fill=False))
                elif kind=='circle' and len(op)>=5:
                    _,x,y,r,color=op[:5]
                    fill2=str(op[5]) if len(op)>5 and op[5] else ''
                    stroke=str(op[6]) if len(op)>6 and op[6] else ''
                    stroke_w=max(0,_number(op[7],4)) if len(op)>7 else 4
                    x,y=map(_number,(x,y)); r=max(0,_number(r)); rect=skia.Rect.MakeXYWH(x-r,y-r,2*r,2*r)
                    body=_gradient(x-r,y-r,2*r,2*r,color,fill2) if fill2 else _paint(color)
                    canvas.drawCircle(x,y,r,body)
                    if stroke: canvas.drawCircle(x,y,r,_paint(stroke,width=stroke_w,fill=False))
                elif kind=='image' and len(op)>=6:
                    _,src,x,y,w,h=op[:6]
                    angle=_number(op[6]) if len(op)>6 else 0
                    x,y,w,h=map(_number,(x,y,w,h))
                    img=_image(str(src))
                    if img is None: continue
                    canvas.save()
                    if angle:
                        canvas.rotate(angle,x+w/2,y+h/2)
                    try:
                        canvas.drawImageRect(img,skia.Rect.MakeXYWH(x,y,max(1,w),max(1,h)))
                    finally:
                        canvas.restore()
                elif kind=='line' and len(op)>=7:
                    _,x1,y1,x2,y2,color,width=op[:7]
                    p=_paint(color,width=width,fill=False)
                    canvas.drawLine(*map(_number,(x1,y1,x2,y2)),p)
                elif kind=='rect' and len(op)>=6:
                    _,x,y,w,h,color=op[:6]
                    canvas.drawRect(skia.Rect.MakeXYWH(*map(_number,(x,y,w,h))),_paint(color))
                elif kind=='polygon' and len(op)>=3:
                    _,points,color=op[:3]
                    if not isinstance(points,(list,tuple)) or len(points)<3: continue
                    path=skia.Path(); first=points[0]
                    if not isinstance(first,(list,tuple)) or len(first)<2: continue
                    path.moveTo(_number(first[0]),_number(first[1]))
                    for point in points[1:]:
                        if isinstance(point,(list,tuple)) and len(point)>=2: path.lineTo(_number(point[0]),_number(point[1]))
                    path.close(); canvas.drawPath(path,_paint(color))
                elif kind=='rotate' and len(op)>=4:
                    _,angle,cx,cy=op[:4]; canvas.rotate(_number(angle),_number(cx),_number(cy))
                elif kind=='translate' and len(op)>=3:
                    canvas.translate(_number(op[1]),_number(op[2]))
                elif kind=='scale' and len(op)>=3:
                    canvas.scale(_number(op[1],1),_number(op[2],1))
            except (TypeError,ValueError,IndexError,OverflowError):
                continue
    finally:
        canvas.restoreToCount(base)
