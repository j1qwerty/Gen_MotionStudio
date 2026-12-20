import math

# Sun, luminous sky and wind-stretched clouds
def draw(canvas, t, progress, scene, api):
    top, horizon, sun, far, mid, near, shore, ink, water = colors
    api.box(-20, -10, 1320, 395, top, 0, horizon)
    x, y = sun_x, 182 + 48 * progress
    for i in range(7):
        api.circle(x, y, 91 + i * 20, sun + "0b")
    api.circle(x, y, 86, sun)
    if night:
        for i in range(104):
            api.circle(i * 379 % 1280, (i * 8231) % 320, 1.4 + math.sin(i+t), "#ffefdcad")
    for i in range(23):
        cx = ((i * 597 + 22 * progress + 140) % 1620) - 170
        cy = 44 + (i * 81) % 227
        w = 48 + i * 171 % 239
        api.polygon([(cx-w,cy), (cx-60,cy-4), (cx,cy-9), (cx+56,cy-7), (cx+115,cy-3), (cx+w,cy+1), (cx-20,cy+3)], sun + "23")
    for i in range(12):
        api.line(i*367%1300, i*151%182+94, i*367%1300+110, i*151%182+93, sun+"47", 2)

