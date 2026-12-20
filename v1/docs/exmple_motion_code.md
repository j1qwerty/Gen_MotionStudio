import math

# =============================================================================
# 1. EMIL KOWALSKI MOTION ENGINE (Curves, Springs, Staggers & Exit Choreography)
# =============================================================================

def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else (hi if v > hi else v)

def lerp(a, b, t):
    return a + (b - a) * t

def cubic_bezier(t, p1x, p1y, p2x, p2y):
    """Fast analytical CSS cubic-bezier solver."""
    t = clamp(t)
    u = t
    for _ in range(5):
        inv = 1.0 - u
        x = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u
        dx = 3 * inv * inv * p1x + 6 * inv * u * (p2x - p1x) + 3 * u * u * (1.0 - p2x)
        if abs(dx) < 1e-6:
            break
        u = clamp(u - (x - t) / dx)
    inv = 1.0 - u
    return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u

def ease_out(t):
    """cubic-bezier(0.23, 1, 0.32, 1) — crisp entrance, zero sluggishness."""
    return cubic_bezier(t, 0.23, 1.0, 0.32, 1.0)

def ease_in_out(t):
    """cubic-bezier(0.77, 0, 0.175, 1) — smooth state/value transitions."""
    return cubic_bezier(t, 0.77, 0.0, 0.175, 1.0)

def ease_drawer(t):
    """cubic-bezier(0.32, 0.72, 0, 1) — tactile paper sheet & drawer glide."""
    return cubic_bezier(t, 0.32, 0.72, 0.0, 1.0)

def spring_pop(t, damping=7.5, freq=14.0):
    """Damped spring (0 -> ~1.06 -> 1.0) for stamps, badges, and checkmarks."""
    t = clamp(t)
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    return 1.0 - math.exp(-damping * t) * math.cos(freq * t)

def window(progress, start, duration):
    """Normalized 0..1 progress within a choreographed stagger window."""
    if duration <= 0:
        return 1.0 if progress >= start else 0.0
    return clamp((progress - start) / duration)

def exit_tuck(progress, start=0.88):
    """Gentle 0..1 exit factor at the tail of each scene for clean handoffs."""
    return ease_in_out(window(progress, start, 1.0 - start))


# =============================================================================
# 2. CRAFT PAPER PALETTE (Warm Editorial Paper + Layered Shadows)
# =============================================================================

P = {
    "bg":          "#F5EFE6",
    "bg_fold":     "#EAE0D0",
    "shadow":      "#D8CEBE",
    "shadow_deep": "#C5B9A5",
    "card":        "#FFFCF4",
    "card_warm":   "#FAF2E1",
    "tape":        "#EDE0C4",
    "ink":         "#231F36",
    "ink_muted":   "#5D5773",
    "accent":      "#6C4AB6",   # AMS Primary Violet
    "accent_dark": "#4F338F",
    "accent_soft": "#E7DEF8",
    "teal":        "#1E8A70",   # Compliance / Approved
    "teal_soft":   "#D8EFE9",
    "amber":       "#D9822B",   # Escalation / Medium Risk
    "amber_soft":  "#FBE9D5",
    "coral":       "#D64545",   # High Risk / Alert
    "coral_soft":  "#FADCDC",
    "navy":        "#2B385C",   # Suit / Authority
    "slate":       "#42527A",
    "skin_m":      "#E8B896",
    "skin_f":      "#DFAC8A",
    "skin_o":      "#D8A27E",
    "hair":        "#26202C",
    "white":       "#FFFFFF",
}


# =============================================================================
# 3. 3D PAPERCRAFT BUILDING BLOCKS (Shadows, Tape, Pill Badges, Progress Bar)
# =============================================================================

def paper_card(api, x, y, w, h, color, rot=0.0, elevation=8):
    """Draws a tactile 3D paper sheet with an offset warm craft shadow."""
    api.paper(x + elevation, y + elevation, w, h, P["shadow"], rot)
    api.paper(x, y, w, h, color, rot)

def draw_tape(api, x, y, rot=-14.0):
    """Translucent-look kraft masking tape strip pinning a paper card."""
    api.paper(x, y, 56, 16, P["tape"], rot)

def draw_pill(api, x, y, w, h, bg, fg, label, size=14, rot=0.0):
    api.paper(x + 3, y + 3, w, h, P["shadow"], rot)
    api.paper(x, y, w, h, bg, rot)
    api.text(label, x + w * 0.5, y + h * 0.68, size, fg, True, "center")

def draw_stage_backdrop(api, t, progress, scene_num, total_scenes=8):
    """Layered paper-craft background with subtle parallax & bottom progress."""
    drift = math.sin(t * 0.8) * 8.0
    # Top-right & bottom-left folded craft corners
    api.paper(-45, -35 + drift * 0.4, 240, 110, P["bg_fold"], -14)
    api.paper(1090, -40 - drift * 0.3, 240, 120, P["accent_soft"], 12)
    api.paper(-35, 645 - drift * 0.3, 220, 110, P["teal_soft"], 9)
    api.paper(1100, 635 + drift * 0.4, 230, 120, P["bg_fold"], -10)

    # Minimal bottom editorial progress rail
    api.line(70, 692, 1210, 692, P["shadow"], 4)
    seg_w = (1210 - 70) / total_scenes
    fill_x = 70 + seg_w * (scene_num - 1 + progress)
    api.line(70, 692, fill_x, 692, P["accent"], 4)
    api.circle(fill_x, 692, 6, P["accent"])

def draw_stage_header(api, title, subtitle, progress, tag="AMS"):
    e_in = ease_drawer(window(progress, 0.0, 0.30))
    e_out = exit_tuck(progress, 0.90)
    e_line = ease_out(window(progress, 0.10, 0.32))

    x = 70 - (1.0 - e_in) * 110 - e_out * 45
    y = 52
    paper_card(api, x, y, 620, 124, P["card"], -1.0, elevation=7)
    draw_tape(api, x + 540, y - 6, 18)

    # Corner paper tag
    draw_pill(api, x + 24, y - 16, 108, 28, P["accent"], P["white"], tag, 13, -2.0)

    api.text(title, x + 28, y + 54, 33, P["ink"], True)
    api.line(x + 28, y + 70, x + 28 + 380 * e_line, y + 70, P["accent"], 5)
    api.text(subtitle, x + 28, y + 102, 17, P["ink_muted"], False)


# =============================================================================
# 4. LIVING PAPER-ART CHARACTERS (Blinking, Breathing, Layered Cutouts)
# =============================================================================

def is_blinking(t, offset=0.0):
    """Natural blink every ~3.4 seconds lasting 0.14s."""
    cycle = (t + offset) % 3.4
    return cycle > 3.26

def draw_male_auditor(api, x, y, t, enter_p, pose="present"):
    """
    3D Paper-Cutout Male Auditor with blinking eyes, lapels, and animated props.
    pose: 'present' | 'inspect' | 'celebrate'
    """
    e = ease_out(enter_p)
    slide_y = (1.0 - e) * 110
    bob = math.sin(t * 2.5) * 3.2 * e
    cy = y + slide_y + bob

    # Layered paper halo + ground shadow
    api.circle(x + 6, cy - 4, 112, P["shadow"])
    api.circle(x, cy - 10, 112, P["accent_soft"])

    # Blazer torso with shadow + lapels
    paper_card(api, x - 64, cy + 12, 128, 124, P["navy"], -1.2, elevation=6)
    api.paper(x - 20, cy + 12, 40, 68, P["white"], 0)
    # Lapels
    api.paper(x - 32, cy + 14, 16, 54, P["slate"], -10)
    api.paper(x + 16, cy + 14, 16, 54, P["slate"], 10)
    # Violet tie + knot
    api.paper(x - 7, cy + 18, 14, 14, P["accent_dark"], 0)
    api.paper(x - 6, cy + 30, 12, 48, P["accent"], 0)
    # Pocket square
    api.paper(x + 26, cy + 40, 18, 8, P["amber"], -8)

    # Neck & Head
    api.paper(x - 12, cy - 10, 24, 26, P["skin_m"], 0)
    head_y = cy - 48 + math.sin(t * 2.5 - 0.5) * 1.5 * e
    api.circle(x + 4, head_y + 4, 38, P["shadow"])
    api.circle(x, head_y, 38, P["skin_m"])

    # Layered paper hair
    api.paper(x - 36, head_y - 43, 74, 25, P["hair"], -4)
    api.paper(x - 39, head_y - 26, 13, 25, P["hair"], -2)
    api.paper(x + 26, head_y - 26, 11, 18, P["hair"], 3)

    # Glasses + Blinking Eyes
    blink = is_blinking(t, 0.4)
    api.circle(x - 14, head_y - 2, 11, P["ink"])
    api.circle(x - 14, head_y - 2, 8, P["skin_m"])
    api.circle(x + 14, head_y - 2, 11, P["ink"])
    api.circle(x + 14, head_y - 2, 8, P["skin_m"])
    api.line(x - 3, head_y - 2, x + 3, head_y - 2, P["ink"], 3)

    if blink:
        api.line(x - 18, head_y - 2, x - 10, head_y - 2, P["ink"], 2)
        api.line(x + 10, head_y - 2, x + 18, head_y - 2, P["ink"], 2)
    else:
        api.circle(x - 14, head_y - 2, 2.8, P["ink"])
        api.circle(x + 14, head_y - 2, 2.8, P["ink"])

    # Warm smile
    api.line(x - 8, head_y + 16, x + 8, head_y + 14, P["ink"], 3)

    # Animated right arm
    wave = math.sin(t * 3.8) * 7.0 * e
    if pose == "present":
        api.paper(x + 48, cy + 16 + wave * 0.4, 66, 22, P["navy"], -18 + wave)
        api.circle(x + 112, cy + 10 + wave * 0.5, 11, P["skin_m"])
    elif pose == "inspect":
        # Sweeping paper magnifier
        sweep_x = math.sin(t * 2.2) * 14.0 * e
        sweep_y = math.cos(t * 2.2) * 10.0 * e
        api.paper(x + 44, cy + 20, 54, 20, P["navy"], -24 + sweep_y * 0.5)
        mx, my = x + 104 + sweep_x, cy - 8 + sweep_y
        api.line(mx - 16, my + 20, mx - 2, my + 6, P["ink"], 7)
        api.circle(mx + 14, my - 10, 25, P["accent"])
        api.circle(mx + 14, my - 10, 18, P["card"])
        api.line(mx + 4, my - 16, mx + 12, my - 22, P["accent_soft"], 3)
    else:  # celebrate
        api.paper(x + 46, cy + 2, 62, 20, P["navy"], -40 + wave)
        api.circle(x + 98, cy - 26 + wave * 0.5, 11, P["skin_m"])

    # Left arm + layered paper clipboard
    api.paper(x - 88, cy + 26, 36, 68, P["navy"], 8)
    paper_card(api, x - 100, cy + 50, 48, 60, P["amber"], -6, elevation=4)
    api.paper(x - 94, cy + 58, 36, 46, P["card"], -6)
    api.line(x - 86, cy + 72, x - 66, cy + 70, P["accent"], 3)
    api.line(x - 85, cy + 84, x - 68, cy + 82, P["ink_muted"], 2)


def draw_female_reviewer(api, x, y, t, enter_p):
    """3D Paper-Cutout Female Audit Committee Reviewer with blinking & approval stamp."""
    e = ease_out(enter_p)
    slide_y = (1.0 - e) * 110
    bob = math.sin(t * 2.3 + 1.1) * 3.0 * e
    cy = y + slide_y + bob

    api.circle(x + 5, cy - 4, 102, P["shadow"])
    api.circle(x, cy - 10, 102, P["teal_soft"])

    head_y = cy - 46 + math.sin(t * 2.3 + 0.6) * 1.5 * e
    # Back hair cutout
    api.paper(x - 44, head_y - 34, 88, 78, P["hair"], 3)

    # Teal blazer + cream blouse
    paper_card(api, x - 58, cy + 14, 116, 116, P["teal"], 2.0, elevation=6)
    api.paper(x - 17, cy + 14, 34, 58, P["card"], 0)
    api.circle(x, cy + 32, 5, P["amber"])  # Pendant detail

    # Neck & Head
    api.paper(x - 11, cy - 8, 22, 24, P["skin_f"], 0)
    api.circle(x, head_y, 35, P["skin_f"])
    api.paper(x - 36, head_y - 38, 72, 21, P["hair"], 5)

    # Blinking eyes + smile
    if is_blinking(t, 1.8):
        api.line(x - 15, head_y - 2, x - 7, head_y - 2, P["ink"], 2)
        api.line(x + 7, head_y - 2, x + 15, head_y - 2, P["ink"], 2)
    else:
        api.circle(x - 11, head_y - 2, 3.3, P["ink"])
        api.circle(x + 11, head_y - 2, 3.3, P["ink"])
    api.line(x - 7, head_y + 14, x + 7, head_y + 14, P["ink"], 3)

    # Animated committee approval folder
    nod = math.sin(t * 3.2) * 4.0 * e
    paper_card(api, x - 88, cy + 34 + nod, 52, 60, P["card"], -8, elevation=4)
    api.circle(x - 62, cy + 64 + nod, 15, P["teal"])
    api.text("✓", x - 62, cy + 70 + nod, 16, P["white"], True, "center")


def draw_field_officer(api, x, y, t, enter_p):
    """3D Paper-Cutout Field Officer holding an Android device for offline audits."""
    e = ease_out(enter_p)
    slide_y = (1.0 - e) * 100
    bob = math.sin(t * 2.7 + 2.0) * 2.8 * e
    cy = y + slide_y + bob

    api.circle(x + 4, cy - 4, 88, P["shadow"])
    api.circle(x, cy - 10, 88, P["amber_soft"])

    # Warm amber field vest over crisp shirt
    paper_card(api, x - 50, cy + 12, 100, 104, P["amber"], -1.5, elevation=5)
    api.paper(x - 16, cy + 12, 32, 104, P["navy"], -1.5)

    head_y = cy - 42
    api.paper(x - 10, cy - 8, 20, 22, P["skin_o"], 0)
    api.circle(x, head_y, 32, P["skin_o"])
    api.paper(x - 32, head_y - 36, 64, 20, P["hair"], -3)

    if is_blinking(t, 2.5):
        api.line(x - 13, head_y - 2, x - 6, head_y - 2, P["ink"], 2)
        api.line(x + 6, head_y - 2, x + 13, head_y - 2, P["ink"], 2)
    else:
        api.circle(x - 10, head_y - 2, 3.0, P["ink"])
        api.circle(x + 10, head_y - 2, 3.0, P["ink"])
    api.line(x - 6, head_y + 13, x + 6, head_y + 13, P["ink"], 3)

    # Holding mini paper phone
    paper_card(api, x + 38, cy + 22, 30, 50, P["ink"], 10, elevation=3)
    api.paper(x + 42, cy + 28, 22, 38, P["teal_soft"], 10)


# =============================================================================
# 5. MASTER SCENE CHOREOGRAPHY (8 SCENES)
# =============================================================================

def draw(canvas, t, progress, scene, api):
    # Coordinates: 1280 x 720. Animate with t or progress.
    text = scene.get("text", "")
    low = text.lower()
    tuck = exit_tuck(progress, 0.90)

    # --- SCENE 1: INTRO + SCATTERED SLIPS DOCKING INTO AMS DASHBOARD ---
    if "clarity starts" in low:
        draw_stage_backdrop(api, t, progress, 1)
        draw_stage_header(api, text, "Centralized planning, evidence & reporting", progress, "01 • INTRO")
        draw_male_auditor(api, 235, 470, t, window(progress, 0.06, 0.34), pose="present")

        # Main AMS Dashboard Paper Sheet
        p_dash = ease_drawer(window(progress, 0.14, 0.38))
        dx = 475 + (1.0 - p_dash) * 190 + tuck * 60
        paper_card(api, dx, 215, 725, 425, P["card"], 0.8, elevation=9)
        draw_tape(api, dx + 320, 206, -4)
        api.text("Role-Aware Audit Dashboard", dx + 34, 266, 25, P["ink"], True)
        draw_pill(api, dx + 565, 240, 126, 30, P["teal_soft"], P["teal"], "LIVE SYNC", 12, 1)

        # 3 KPI Paper Cards with animated rolling counters
        kpis = [
            ("Active Audits", 24, "", P["accent"]),
            ("Open Findings", 18, "", P["amber"]),
            ("Compliance",    94, "%", P["teal"]),
        ]
        for i, (label, target, suffix, col) in enumerate(kpis):
            pe = spring_pop(window(progress, 0.26 + i * 0.08, 0.34))
            kx = dx + 34 + i * 224
            ky = 300 + (1.0 - pe) * 32
            paper_card(api, kx, ky, 204, 132, P["card_warm"], -1.2 + i * 1.1, elevation=5)
            val = int(round(target * clamp(pe)))
            api.text(f"{val}{suffix}", kx + 22, ky + 68, 42, col, True)
            api.text(label, kx + 22, ky + 106, 16, P["ink_muted"], True)

        # Annual Audit Coverage animated bar + milestone ticks
        p_bar = ease_in_out(window(progress, 0.48, 0.36))
        api.text("Annual Audit Coverage", dx + 34, 488, 18, P["ink"], True)
        api.text(f"{int(88 * p_bar)}%", dx + 640, 488, 18, P["teal"], True, "center")
        api.line(dx + 34, 518, dx + 680, 518, P["accent_soft"], 16)
        api.line(dx + 34, 518, dx + 34 + 570 * p_bar, 518, P["teal"], 16)

        # Mini paper tags at bottom
        tags = ["Annual Plans", "Work Papers", "Committees", "Exports"]
        for i, tg in enumerate(tags):
            pt = ease_out(window(progress, 0.56 + i * 0.05, 0.24))
            draw_pill(api, dx + 34 + i * 164, 562 + (1.0 - pt) * 20, 148, 34, P["accent_soft"], P["accent"], tg, 13, -1 if i % 2 else 1)

    # --- SCENE 2: ANNUAL PLANNING & 75-DISTRICT UP DIRECTORY ---
    elif "75 districts" in low:
        draw_stage_backdrop(api, t, progress, 2)
        draw_stage_header(api, text, "Annual calendars, templates & Uttar Pradesh directory", progress, "02 • PLANNING")

        # Left: Annual Audit Calendar with binder rings
        p_cal = ease_drawer(window(progress, 0.08, 0.36))
        cx = 82 - (1.0 - p_cal) * 140 - tuck * 50
        paper_card(api, cx, 224, 535, 420, P["card"], -1.2, elevation=9)
        api.paper(cx, 224, 535, 64, P["accent"], -1.2)
        for ring in range(4):
            api.circle(cx + 68 + ring * 130, 224, 10, P["ink"])
            api.circle(cx + 68 + ring * 130, 224, 5, P["bg"])
        api.text("Annual Audit Calendar & Templates", cx + 28, 266, 21, P["white"], True)

        quarters = [
            ("Q1: Financial & Periodic Returns", P["teal"]),
            ("Q2: Department Compliance Audits", P["teal"]),
            ("Q3: Field & District Inspections", P["amber"]),
            ("Q4: Statutory & Committee Review", P["accent"]),
        ]
        for i, (q, col) in enumerate(quarters):
            pe = ease_out(window(progress, 0.20 + i * 0.08, 0.28))
            qy = 314 + i * 76 + (1.0 - pe) * 26
            paper_card(api, cx + 26, qy, 482, 58, P["card_warm"], 0.6 if i % 2 else -0.6, elevation=4)
            api.circle(cx + 56, qy + 29, 11, col)
            api.text(q, cx + 82, qy + 36, 18, P["ink"], True)

        # Right: 75-District UP Directory with self-drawing network lines
        p_dir = ease_drawer(window(progress, 0.16, 0.38))
        rx = 660 + (1.0 - p_dir) * 150 + tuck * 50
        paper_card(api, rx, 224, 545, 420, P["card"], 1.2, elevation=9)
        draw_tape(api, rx + 460, 216, 22)
        api.text("75-District UP Directory", rx + 32, 276, 25, P["ink"], True)
        api.text("Audit Universe • Recurring Schedules", rx + 32, 308, 16, P["ink_muted"], False)

        # Self-drawing route lines between district nodes
        p_net = ease_in_out(window(progress, 0.36, 0.40))
        nodes = []
        for idx in range(15):
            col, row = idx % 5, idx // 5
            nodes.append((rx + 70 + col * 100, 382 + row * 82))
        for idx in range(len(nodes) - 1):
            if idx % 5 != 4:
                x1, y1 = nodes[idx]
                x2, y2 = nodes[idx + 1]
                api.line(x1, y1, lerp(x1, x2, p_net), lerp(y1, y2, p_net), P["accent_soft"], 4)

        for idx, (nx, ny) in enumerate(nodes):
            pe = spring_pop(window(progress, 0.28 + idx * 0.025, 0.28))
            node_col = P["accent"] if idx % 3 == 0 else (P["teal"] if idx % 2 == 0 else P["amber"])
            r = 23 * clamp(pe)
            if r > 2:
                api.circle(nx + 3, ny + 3, r, P["shadow"])
                api.circle(nx, ny, r, node_col)
                api.text(str((idx + 1) * 5), nx, ny + 6, 14, P["white"], True, "center")

    # --- SCENE 3: RISK SCORING, HEATMAPS & WORKLOAD BALANCING ---
    elif "score risk" in low:
        draw_stage_backdrop(api, t, progress, 3)
        draw_stage_header(api, text, "Department risk heatmaps & workload balancing", progress, "03 • ANALYTICS")

        # Left: 3x3 Paper Risk Heatmap with live pulse on high-risk tile
        p_map = ease_drawer(window(progress, 0.10, 0.36))
        mx = 88 - (1.0 - p_map) * 100 - tuck * 40
        paper_card(api, mx, 224, 490, 420, P["card"], -1.0, elevation=9)
        api.text("Risk Heatmap Matrix", mx + 30, 274, 24, P["ink"], True)

        tile_colors = [
            P["amber"], P["coral"], P["coral"],
            P["teal"],  P["amber"], P["coral"],
            P["teal"],  P["teal"],  P["amber"],
        ]
        for idx, col in enumerate(tile_colors):
            r, c = idx // 3, idx % 3
            pe = spring_pop(window(progress, 0.18 + idx * 0.04, 0.28))
            tx = mx + 34 + c * 142
            ty = 304 + r * 106 + (1.0 - clamp(pe)) * 22
            pulse = 1.0 + (math.sin(t * 5.0) * 0.04 if idx == 2 else 0.0)
            paper_card(api, tx, ty, 126 * pulse, 90 * pulse, col, -1 + (idx % 3), elevation=4)
            score = 94 - r * 22 + c * 3
            api.text(f"{score}", tx + 63, ty + 55, 28, P["white"], True, "center")

        # Right: Department Workload Balance + Risk Callout
        p_bar_card = ease_drawer(window(progress, 0.18, 0.38))
        bx = 626 + (1.0 - p_bar_card) * 140 + tuck * 40
        paper_card(api, bx, 224, 575, 420, P["card"], 1.2, elevation=9)
        api.text("Department Workload Balance", bx + 32, 274, 24, P["ink"], True)

        depts = [
            ("Finance & Treasury", 0.88, P["coral"],  "High"),
            ("Public Works",       0.72, P["amber"],  "Med"),
            ("Health Services",    0.58, P["accent"], "Med"),
            ("Education Dept",     0.42, P["teal"],   "Low"),
        ]
        for i, (name, ratio, col, tag) in enumerate(depts):
            pe = ease_in_out(window(progress, 0.30 + i * 0.08, 0.34))
            by = 332 + i * 74
            api.text(name, bx + 32, by, 18, P["ink"], True)
            draw_pill(api, bx + 478, by - 18, 62, 24, col, P["white"], tag, 12, 0)
            api.line(bx + 32, by + 24, bx + 538, by + 24, P["card_warm"], 16)
            api.line(bx + 32, by + 24, bx + 32 + 506 * ratio * pe, by + 24, col, 16)

    # --- SCENE 4: WORKSPACE, CHECKLISTS, EVIDENCE & WORK PAPERS ---
    elif "evidence connected" in low:
        draw_stage_backdrop(api, t, progress, 4)
        draw_stage_header(api, text, "Checklists, work papers & linked findings", progress, "04 • WORKSPACE")
        draw_male_auditor(api, 230, 470, t, window(progress, 0.06, 0.36), pose="inspect")

        p_ws = ease_drawer(window(progress, 0.14, 0.38))
        wx = 475 + (1.0 - p_ws) * 170 + tuck * 50
        paper_card(api, wx, 220, 720, 425, P["card"], 0.8, elevation=9)
        draw_tape(api, wx + 610, 212, 16)
        api.text("Audit Workspace #UP-2026-14", wx + 32, 272, 25, P["ink"], True)
        draw_pill(api, wx + 535, 244, 152, 30, P["accent_soft"], P["accent"], "4 LINKED FILES", 12, -1)

        items = [
            ("Verify voucher & ledger evidence",  "EVIDENCE"),
            ("Attach signed work paper PDF",    "WORK PAPER"),
            ("Log finding & corrective action", "FINDING"),
            ("Sync team discussion thread",     "DISCUSSION"),
        ]
        for i, (item, badge) in enumerate(items):
            pe = ease_out(window(progress, 0.24 + i * 0.10, 0.26))
            chk = spring_pop(window(progress, 0.34 + i * 0.10, 0.24))
            iy = 310 + i * 78 + (1.0 - pe) * 24
            paper_card(api, wx + 32, iy, 656, 60, P["card_warm"], -0.5, elevation=4)
            # Spring-loaded checkmark circle
            r = 16 * clamp(chk) if chk > 0.05 else 14
            api.circle(wx + 66, iy + 30, r, P["teal"] if chk > 0.3 else P["accent_soft"])
            if chk > 0.3:
                api.text("✓", wx + 66, iy + 37, 18, P["white"], True, "center")
            api.text(item, wx + 98, iy + 37, 19, P["ink"], True)
            draw_pill(api, wx + 552, iy + 15, 118, 28, P["card"], P["ink_muted"], badge, 11, 1)

    # --- SCENE 5: 4-LEVEL ESCALATION & COMMITTEE GOVERNANCE ---
    elif "escalate" in low:
        draw_stage_backdrop(api, t, progress, 5)
        draw_stage_header(api, text, "Four-level escalations, notices & committee review", progress, "05 • GOVERNANCE")

        # Vertical connector rail behind escalation steps
        p_rail = ease_in_out(window(progress, 0.14, 0.45))
        api.line(635, 580, 635, 580 - 300 * p_rail, P["shadow_deep"], 6)

        levels = [
            ("L1 • Auditor Reminder",     P["teal"]),
            ("L2 • Dept Head Notice",     P["accent"]),
            ("L3 • Objection Escalation", P["amber"]),
            ("L4 • Audit Committee",      P["coral"]),
        ]
        for i, (label, col) in enumerate(levels):
            pe = spring_pop(window(progress, 0.16 + i * 0.10, 0.30))
            lx = 405 + i * 20
            ly = 532 - i * 86 + (1.0 - clamp(pe)) * 38
            paper_card(api, lx, ly, 430, 68, col, -1.5 + i * 0.8, elevation=6)
            api.text(label, lx + 28, ly + 42, 21, P["white"], True)
            # Subtle alert dot on L4
            if i == 3 and pe > 0.5:
                pulse_r = 9 + math.sin(t * 7.0) * 3.0
                api.circle(lx + 398, ly + 34, pulse_r, P["white"])

        # Male Auditor + Female Committee Reviewer framing the ladder
        draw_male_auditor(api, 195, 480, t, window(progress, 0.08, 0.34), pose="present")
        draw_female_reviewer(api, 1085, 480, t, window(progress, 0.22, 0.34))

    # --- SCENE 6: REPORT DRAFTING, DIGITAL SIGNING & EXPORTS ---
    elif "review, sign" in low:
        draw_stage_backdrop(api, t, progress, 6)
        draw_stage_header(api, text, "Approval workflow, digital seal & multi-format exports", progress, "06 • REPORTING")

        # Main Report Sheet
        p_rep = ease_drawer(window(progress, 0.08, 0.36))
        rx = 95 - tuck * 40
        ry = 222 + (1.0 - p_rep) * 90
        paper_card(api, rx, ry, 595, 424, P["card"], -1.0, elevation=9)
        draw_tape(api, rx + 260, ry - 8, 5)
        api.text("Final Audit Report — FY 2026", rx + 34, ry + 54, 26, P["ink"], True)
        api.text("Version 3.2 • Committee Approved", rx + 34, ry + 84, 15, P["teal"], True)

        for j in range(4):
            api.line(rx + 34, ry + 122 + j * 34, rx + 530 - j * 38, ry + 122 + j * 34, P["accent_soft"], 10)

        # Spring-loaded Digital Signature Seal + Radiating Ink Ring
        p_seal = spring_pop(window(progress, 0.36, 0.34), damping=6.5, freq=16.0)
        if p_seal > 0.05:
            sx, sy = rx + 475, ry + 322
            # Shockwave paper ring
            ring_p = ease_out(window(progress, 0.38, 0.26))
            if ring_p < 0.98:
                api.circle(sx, sy, 68 + 38 * ring_p, P["teal_soft"])
            scale = 0.72 + 0.28 * p_seal
            api.circle(sx + 4, sy + 4, 66 * scale, P["shadow"])
            api.circle(sx, sy, 66 * scale, P["teal"])
            api.circle(sx, sy, 54 * scale, P["card"])
            api.circle(sx, sy, 48 * scale, P["teal"])
            api.text("SIGNED", sx, sy + 7, 18, P["white"], True, "center")

        # Right: Fanned Export Cards (PDF, WORD, XLSX)
        exports = [
            ("PDF",  "Official Printable Report", P["coral"]),
            ("WORD", "Editable Committee Draft",  P["navy"]),
            ("XLSX", "Schedules & Risk Data",     P["teal"]),
        ]
        for i, (ext, desc, col) in enumerate(exports):
            pe = ease_out(window(progress, 0.28 + i * 0.10, 0.30))
            ex = 748 + (1.0 - pe) * 140 + tuck * 40
            ey = 238 + i * 134
            paper_card(api, ex, ey, 450, 108, P["card"], 1.8 - i * 1.2, elevation=7)
            paper_card(api, ex + 22, ey + 22, 94, 64, col, -3, elevation=4)
            api.text(ext, ex + 69, ey + 62, 22, P["white"], True, "center")
            api.text(desc, ex + 136, ey + 61, 20, P["ink"], True)

    # --- SCENE 7: WEB (REACT 19) + NATIVE ANDROID (OFFLINE-FIRST ROOM) ---
    elif "offline-first" in low:
        draw_stage_backdrop(api, t, progress, 7)
        draw_stage_header(api, text, "React 19 Web + Kotlin Jetpack Compose Android", progress, "07 • MOBILE")

        # Left: Web App Paper Window
        p_web = ease_drawer(window(progress, 0.10, 0.36))
        wx = 82 - (1.0 - p_web) * 120 - tuck * 40
        paper_card(api, wx, 232, 560, 400, P["card"], -1.0, elevation=9)
        api.paper(wx, 232, 560, 48, P["navy"], -1.0)
        api.text("Web App • React 19 + Service Worker", wx + 24, 264, 17, P["white"], True)
        api.text("Offline Production Access", wx + 30, 336, 25, P["ink"], True)
        api.text("Backup • Restore • JSON Exchange", wx + 30, 376, 18, P["ink_muted"], False)
        draw_pill(api, wx + 30, 418, 220, 44, P["accent_soft"], P["accent"], "75 Districts Ready", 17, -1)

        # Animated Bidirectional Sync Packets between Web & Android
        sync_x = lerp(655, 760, (t * 0.9) % 1.0)
        api.line(650, 430, 765, 430, P["accent_soft"], 5)
        api.circle(sync_x, 430, 8, P["teal"])

        # Center-Right: Native Android Phone Cutout
        p_mob = ease_drawer(window(progress, 0.18, 0.38))
        mx = 772
        my = 162 + (1.0 - p_mob) * 170
        paper_card(api, mx, my, 275, 490, P["ink"], 1.5, elevation=10)
        api.paper(mx + 14, my + 22, 247, 446, P["card"], 1.5)
        api.paper(mx + 26, my + 42, 223, 52, P["teal"], 1.5)
        api.text("Android • Material 3", mx + 44, my + 75, 16, P["white"], True)
        api.text("Room Offline DB", mx + 30, my + 142, 20, P["ink"], True)
        api.text("Work Inbox & Findings", mx + 30, my + 180, 16, P["ink_muted"], False)
        api.text("Dark / Light Theme", mx + 30, my + 214, 16, P["ink_muted"], False)

        # Pulsing Offline Sync Badge
        paper_card(api, mx + 30, my + 266, 212, 62, P["card_warm"], 1.0, elevation=3)
        pulse = 9 + math.sin(t * 5.0) * 3.0
        api.circle(mx + 58, my + 297, pulse, P["teal_soft"])
        api.circle(mx + 58, my + 297, 7, P["teal"])
        api.text("Synced Locally", mx + 80, my + 304, 16, P["teal"], True)

        # Far-Right: Field Officer Character
        draw_field_officer(api, 1152, 490, t, window(progress, 0.26, 0.34))

    # --- SCENE 8: GRAND FINALE BRAND CARD + FULL CAST + PAPER CONFETTI ---
    else:
        draw_stage_backdrop(api, t, progress, 8)

        # Subtle drifting paper-craft confetti
        confetti = [
            (290, 120, P["amber"], 22), (980, 115, P["teal"], -18),
            (360, 610, P["accent"], 14), (920, 600, P["coral"], -24),
            (640, 86,  P["teal"], 8),
        ]
        for idx, (cx, cy, col, rot) in enumerate(confetti):
            drift_y = math.sin(t * 2.2 + idx) * 10.0
            api.paper(cx, cy + drift_y, 26, 12, col, rot + math.sin(t + idx) * 12)

        # Center AMS Crest Card
        p_card = spring_pop(window(progress, 0.08, 0.38))
        paper_card(api, 340, 155 + (1.0 - clamp(p_card)) * 65, 600, 400, P["card"], -0.6, elevation=12)
        draw_tape(api, 612, 146, -2)

        crest_r = 78 * (0.82 + 0.18 * clamp(p_card))
        api.circle(644, 294, crest_r, P["shadow"])
        api.circle(640, 290, crest_r, P["accent"])
        api.text("AMS", 640, 303, 36, P["white"], True, "center")

        api.text(text or "Audit Management System", 640, 414, 34, P["ink"], True, "center")
        api.line(445, 438, 445 + 390 * ease_in_out(window(progress, 0.24, 0.36)), 438, P["teal"], 5)
        api.text("Plan • Document • Escalate • Report", 640, 482, 20, P["ink_muted"], True, "center")
        draw_pill(api, 530, 504, 220, 34, P["accent_soft"], P["accent"], "WEB & ANDROID READY", 13, 0)

        # Full Cast Celebrating
        draw_male_auditor(api, 185, 475, t, window(progress, 0.14, 0.34), pose="celebrate")
        draw_female_reviewer(api, 1095, 475, t, window(progress, 0.20, 0.34))