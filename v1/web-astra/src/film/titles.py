import math

def draw(canvas, t, progress, scene, api):
    # Optical tracking expands gently as the shot plays.
    gap = 86 + progress * 12
    for i, letter in enumerate(title):
        x = 640 + (i-(len(title)-1)/2)*gap
        y = 383 + 28 * max(0,1-scene["local"]*1.7+i*.06)**3
        api.text(letter, x, y, 110, "#fffaec", True, "center")
    for i, letter in enumerate(subtitle):
        api.text(letter, 640+(i-(len(subtitle)-1)/2)*19, 434, 20, "#fff6d9", True, "center")
    for x in [440,795]:
        api.line(x,426,x+45,426,"#fff6d9",2)

