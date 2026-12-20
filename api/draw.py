"""Safe Skia drawing primitives for user-authored MotionStudio operation lists."""
from __future__ import annotations
import math
from functools import lru_cache
import skia

WIDTH, HEIGHT = 1280, 720
FONT = r'C:\Windows\Fonts\segoeui.ttf'
FONT_BOLD = r'C:\Windows\Fonts\segoeuib.ttf'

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
    face=skia.Typeface.MakeFromFile(FONT_BOLD if bold else FONT)
    if face is None: face=skia.Typeface.MakeDefault()
    return skia.Font(face,max(1.0,_number(size,1.0)))

def _paint(color, *, width=1, fill=True):
    p=skia.Paint(Color=_color(color),AntiAlias=True)
    if not fill:
        p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(max(0,_number(width)))
        p.setStrokeCap(skia.Paint.kRound_Cap); p.setStrokeJoin(skia.Paint.kRound_Join)
    return p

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
                    canvas.drawRoundRect(skia.Rect.MakeXYWH(x+5,y+7,w,h),radius,radius,skia.Paint(Color=skia.ColorSetARGB(34,119,106,85),AntiAlias=True))
                    canvas.drawRoundRect(skia.Rect.MakeXYWH(x,y,w,h),radius,radius,_paint(color))
                elif kind=='circle' and len(op)>=5:
                    _,x,y,r,color=op[:5]; canvas.drawCircle(_number(x),_number(y),max(0,_number(r)),_paint(color))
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
