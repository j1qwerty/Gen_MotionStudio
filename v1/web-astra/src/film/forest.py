import math

def noise(i):
    return (math.sin(i * 19.19) * 3923.81) % 1

def pine(api, x, y, h, color):
    points = [(x,y-h)]
    for side in [1,-1]:
        for i in range(7):
            k = i if side==1 else 6-i
            dy = y - h + h*(k+2)*.106
            r = h*(.036+k*.018)*(.79+.39*noise(x+k))
            outer = (round(x+side*r),round(dy))
            inner = (round(x+side*r*.44),round(dy-h*.037))
            if side==1:
                points.append(outer)
                points.append(inner)
            else:
                points.append(inner)
                points.append(outer)
        if side==1:
            points.append((x+2,y+1))
            points.append((x-2,y+1))
    api.polygon(points,color)

def draw(canvas, t, progress, scene, api):
    top, horizon, sun, far, mid, near, shore, ink, water = colors
    for side in [0,1]:
        api.save()
        if side:
            api.translate(1280, 0)
            api.scale(-1, 1)
        api.translate(-progress*42,0)
        w = 493 - 137 * ((side + reverse)%2)
        api.polygon([(-10,360),(w*.4,415),(w*.6,447),(w,511),(w*1.06,521),(-10,538)], shore)
        for i in range(68):
            u = i/68
            pine(api, round(u*w), round(396+u*128), round((42+noise(i)*106)*(1-u)+12), shore)
        api.polygon([(-30,436),(w*.3,493),(w*.6,552),(w*.79,563),(w*.91,604),(w,610),(w*1.14,648),(w*1.45,695),(w*1.65,728),(-30,730)], ink)
        for i in range(36):
            u = i/36
            pine(api,round(w*u*1.21),round(498+u*204),round((100+noise(i+side)*242)*(1-u)+47),ink)
        api.restore()
    # Birds in the thermal currents
    for i in range(6):
        x = 271 + i*32 + progress*158
        y = 146 - i*9 + 31*math.sin(i*5+0.4*progress)
        d = 6 + 6*noise(i)
        a = d * (.47 + .34 * math.sin(4*t+i))
        api.polygon([(x-d,y-a),(x-3,y-a*.6),(x,y),(x+4,y-a*.65),(x+d,y-a),(x+3,y),(x,y+3)],ink)

