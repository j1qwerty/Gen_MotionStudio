import math

def noise(i):
    return (math.sin(i * 12.19) * 5923.81) % 1

def ridge(api, profile, tint, seed, drift):
    pts = []
    for j in range(len(profile)-1):
        x, y = profile[j]
        end, h = profile[j+1]
        for k in range(12):
            u = k/12
            pts.append((round(x+(end-x)*u+drift), round(y+(h-y)*u + 9*noise(j*12+k+seed)+4*math.sin(12*u+seed))))
    api.polygon(pts + [(1400,505),(-140,505)], tint)

def draw(canvas, t, progress, scene, api):
    top, horizon, sun, far, mid, near, shore, ink, water = colors
    x = progress*24
    api.save()
    if reverse:
        api.translate(1280, 0)
        api.scale(-1,1)
    ridge(api, [(-150,240),(125,217),(220,261),(338,234),(386,245),(474,205),(574,248),(661,226),(750,293),(860,251),(930,266),(1043,187),(1073,197),(1143,152),(1310,207),(1480,140)],far,21,x*.3)
    ridge(api, [(-150,192),(23,140),(134,209),(174,196),(240,253),(326,290),(440,273),(486,295),(624,338),(741,293),(790,308),(879,276),(947,292),(1050,248),(1141,271),(1480,137)],mid,9,-x*.6)
    ridge(api, [(-150,167),(72,256),(131,245),(318,329),(424,347),(545,397),(679,372),(742,355),(827,341),(885,353),(971,305),(1019,317),(1125,242),(1151,249),(1242,184),(1460,296)],near,36,x)
    ridge(api, [(-150,267),(137,308),(273,385),(384,393),(567,454),(657,435),(757,441),(917,389),(1064,368),(1141,322),(1470,305)],shore,93,x*1.2)
    api.restore()
    api.box(-15, 490, 1310, 260, water, 0, near)
    for i in range(104):
        y = 492 + (i * 113) % 227
        a = 16 + 54 * noise(i+8)
        cx = int(1280 * noise(i) + 9*math.sin(i+t))
        api.line(cx-a, y, cx+a, y, near+"48", 1+i%3)
    for i in range(52):
        y = 492 + i*4
        cx = int(sun_x+19*math.sin(t*1.6+i*9)+34*math.sin(i))
        w = round((1+noise(i)*45)*(1+i/62))
        api.line(cx-w,y,cx+w,y,sun+"85",2+i%4)

