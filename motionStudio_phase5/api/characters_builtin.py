"""Built-in character assets (Phase 2): 40 code-drawn characters, each shipped as
a complete sandbox program with idle life (blink, bob), entrance choreography,
and a detailed generation prompt. Reference pattern: docs/exmple_motion_code.md.
"""
from __future__ import annotations

# spec fields:
#   name, role (used in prompt), category: male|female|fictional|creature
#   tags, palette {skin,hair,top,bottom,accent,dark,white}
#   hair: short|long|bun|spiky|curly|cap|hood|helmet|bald|pigtails|bob|none
#   face: glasses|beard|freckles|none|visor|mask ...
#   mouth: smile|open|line|fangs|beak
#   eyes: normal|big|visor|single|three|dot
#   extras: list of antenna|antennae|ears|halo|scarf|cape|bowtie|wings|tail|crystal|horns|fin|collar|hat|headband|badge|crown|goggles
#   build: normal|tall|round|small (scale + proportions)
#   body_shape: humanoid|blob|bug|float (creature bodies)

MALE = [
    dict(name="Professor Alden", role="distinguished university lecturer", category="male", tags=["guide", "wise"],
         palette=dict(skin="#EFC3A5", hair="#8A7A6A", top="#4E7BA6", bottom="#3B4455", accent="#E8B44C"),
         hair="short", face="glasses", mouth="smile", eyes="normal", extras=["bowtie"], build="tall"),
    dict(name="Coach Bruno", role="energetic sports coach", category="male", tags=["sporty", "energetic"],
         palette=dict(skin="#D9A06B", hair="#2B2118", top="#E2574C", bottom="#2F3440", accent="#FFFCF4"),
         hair="cap", face="none", mouth="open", eyes="normal", extras=["whistle"], build="normal"),
    dict(name="Marcus Reed", role="confident business executive", category="male", tags=["business", "formal"],
         palette=dict(skin="#B07B4F", hair="#241A12", top="#39465B", bottom="#241A12", accent="#D4B36A"),
         hair="short", face="none", mouth="smile", eyes="normal", extras=["badge"], build="normal"),
    dict(name="Woodsman Gabe", role="bearded forest ranger", category="male", tags=["nature", "rugged"],
         palette=dict(skin="#E3B587", hair="#6B4A2B", top="#5A7247", bottom="#4A3B2A", accent="#C9A66B"),
         hair="short", face="beard", mouth="smile", eyes="normal", extras=["scarf"], build="tall"),
    dict(name="Elder Tomas", role="gentle grandfather storyteller", category="male", tags=["wise", "calm"],
         palette=dict(skin="#E8C39E", hair="#EDE7DC", top="#7C8A99", bottom="#4B5563", accent="#B24C4C"),
         hair="bald", face="glasses", mouth="smile", eyes="normal", extras=["collar"], build="normal"),
    dict(name="Jax the Barista", role="hipster cafe barista", category="male", tags=["cozy", "casual"],
         palette=dict(skin="#C68B59", hair="#3B2A20", top="#2F3E46", bottom="#524240", accent="#D9A66B"),
         hair="bun", face="none", mouth="smile", eyes="normal", extras=["badge"], build="normal"),
    dict(name="Detective Shaw", role="noir detective", category="male", tags=["mystery", "noir"],
         palette=dict(skin="#E8C39E", hair="#241A12", top="#31363F", bottom="#241A12", accent="#8A4F3D"),
         hair="cap", face="none", mouth="line", eyes="normal", extras=["hat", "badge"], build="tall"),
    dict(name="Chef Remy", role="cheerful head chef", category="male", tags=["food", "warm"],
         palette=dict(skin="#F0C9A2", hair="#3B2A20", top="#FFFCF4", bottom="#39465B", accent="#B24C4C"),
         hair="cap", face="beard", mouth="open", eyes="normal", extras=["hat"], build="round"),
    dict(name="Ridge the Rocker", role="indie rock guitarist", category="male", tags=["music", "rebel"],
         palette=dict(skin="#E3B587", hair="#2B2118", top="#1F2937", bottom="#4B2E2E", accent="#E8B44C"),
         hair="spiky", face="none", mouth="open", eyes="normal", extras=["headband"], build="normal"),
    dict(name="Dr. Silas", role="lab scientist in a coat", category="male", tags=["science", "focus"],
         palette=dict(skin="#EFDDC4", hair="#8C7B64", top="#FFFCF4", bottom="#3B4455", accent="#4E7BA6"),
         hair="curly", face="glasses", mouth="line", eyes="normal", extras=["collar"], build="normal"),
]

FEMALE = [
    dict(name="Miss Hana", role="kind school teacher", category="female", tags=["teacher", "friendly"],
         palette=dict(skin="#F2C6A0", hair="#4A312C", top="#6A8EAE", bottom="#41506B", accent="#E8B44C"),
         hair="bun", face="none", mouth="smile", eyes="normal", extras=["badge"], build="normal"),
    dict(name="Vera the Explorer", role="jungle explorer", category="female", tags=["adventure", "brave"],
         palette=dict(skin="#C68B59", hair="#2B2118", top="#C9A66B", bottom="#5A7247", accent="#B24C4C"),
         hair="pigtails", face="none", mouth="open", eyes="normal", extras=["scarf"], build="normal"),
    dict(name="CEO Amara", role="polished executive", category="female", tags=["business", "leader"],
         palette=dict(skin="#8D5524", hair="#1C1410", top="#39465B", bottom="#1C1410", accent="#D4B36A"),
         hair="long", face="none", mouth="smile", eyes="normal", extras=["badge"], build="tall"),
    dict(name="Clo the Painter", role="French beret artist", category="female", tags=["art", "creative"],
         palette=dict(skin="#F0C9A2", hair="#6B4A2B", top="#FFFCF4", bottom="#3B4455", accent="#B24C4C"),
         hair="bob", face="none", mouth="smile", eyes="normal", extras=["hat", "scarf"], build="normal"),
    dict(name="Dr. Yuki", role="lab researcher", category="female", tags=["science", "calm"],
         palette=dict(skin="#EFDDC4", hair="#241A12", top="#FFFCF4", bottom="#4E7BA6", accent="#7FB069"),
         hair="long", face="glasses", mouth="smile", eyes="normal", extras=["collar"], build="normal"),
    dict(name="Rosa the Dancer", role="flamenco dancer", category="female", tags=["dance", "passion"],
         palette=dict(skin="#D9A06B", hair="#241A12", top="#B24C4C", bottom="#241A12", accent="#E8B44C"),
         hair="bun", face="none", mouth="open", eyes="normal", extras=["scarf"], build="normal"),
    dict(name="Dr. Osei", role="hospital physician", category="female", tags=["medical", "caring"],
         palette=dict(skin="#7A4A21", hair="#1C1410", top="#FFFCF4", bottom="#3B4455", accent="#4E7BA6"),
         hair="short", face="none", mouth="smile", eyes="normal", extras=["badge"], build="normal"),
    dict(name="Mira the Barista", role="sunny cafe barista", category="female", tags=["cozy", "sunny"],
         palette=dict(skin="#F2C6A0", hair="#8C5B3A", top="#7FB069", bottom="#524240", accent="#E8B44C"),
         hair="pigtails", face="freckles", mouth="smile", eyes="normal", extras=["badge"], build="small"),
    dict(name="Pixel Mira", role="esports gamer", category="female", tags=["gaming", "fun"],
         palette=dict(skin="#E3B587", hair="#3A7CBD", top="#2F3E46", bottom="#1F2937", accent="#4E7BA6"),
         hair="pigtails", face="goggles", mouth="smile", eyes="big", extras=["headband"], build="small"),
    dict(name="Gran Wren", role="loving grandmother", category="female", tags=["family", "warm"],
         palette=dict(skin="#E8C39E", hair="#EDE7DC", top="#9A7BA6", bottom="#524240", accent="#E8B44C"),
         hair="bun", face="glasses", mouth="smile", eyes="normal", extras=["scarf"], build="normal"),
]

FICTIONAL = [
    dict(name="Bolt Unit 7", role="helper robot", category="fictional", tags=["robot", "sci-fi"],
         palette=dict(skin="#C8D2DC", hair="#8A97A5", top="#4E7BA6", bottom="#39465B", accent="#E8B44C"),
         hair="helmet", face="visor", mouth="line", eyes="visor", extras=["antennae"], build="normal"),
    dict(name="Magus Ferren", role="forest wizard", category="fictional", tags=["magic", "fantasy"],
         palette=dict(skin="#EFDDC4", hair="#EDE7DC", top="#4B2E5E", bottom="#3B4455", accent="#7FB069"),
         hair="hood", face="beard", mouth="line", eyes="normal", extras=["hat"], build="tall"),
    dict(name="Ziri of Tau Ceti", role="curious alien visitor", category="fictional", tags=["alien", "space"],
         palette=dict(skin="#9CD6A8", hair="#4E7BA6", top="#39465B", bottom="#241A12", accent="#E8B44C"),
         hair="bald", face="none", mouth="smile", eyes="big", extras=["antennae"], build="normal"),
    dict(name="Count Vellum", role="elegant vampire", category="fictional", tags=["gothic", "night"],
         palette=dict(skin="#EFDFD6", hair="#1C1410", top="#241A12", bottom="#1C1410", accent="#B24C4C"),
         hair="long", face="none", mouth="fangs", eyes="normal", extras=["cape", "collar"], build="tall"),
    dict(name="Nyx-9", role="cyberpunk cyborg", category="fictional", tags=["cyberpunk", "future"],
         palette=dict(skin="#D9C4B2", hair="#3A7CBD", top="#1F2937", bottom="#241A12", accent="#4E7BA6"),
         hair="spiky", face="visor", mouth="line", eyes="visor", extras=["antenna"], build="normal"),
    dict(name="Sylva", role="woodland elf", category="fictional", tags=["elf", "forest"],
         palette=dict(skin="#EFDDC4", hair="#C9A66B", top="#5A7247", bottom="#4A3B2A", accent="#E8B44C"),
         hair="long", face="none", mouth="smile", eyes="normal", extras=["crystal"], build="tall"),
    dict(name="Captain Rue", role="space pirate captain", category="fictional", tags=["pirate", "space"],
         palette=dict(skin="#C68B59", hair="#2B2118", top="#8A4F3D", bottom="#39465B", accent="#D4B36A"),
         hair="cap", face="none", mouth="smile", eyes="normal", extras=["hat", "scarf"], build="normal"),
    dict(name="Nova the Astronaut", role="solar explorer", category="fictional", tags=["space", "suit"],
         palette=dict(skin="#EFEFEF", hair="#C8D2DC", top="#EFEFEF", bottom="#39465B", accent="#B24C4C"),
         hair="helmet", face="visor", mouth="line", eyes="visor", extras=["badge"], build="normal"),
    dict(name="Shin the Shadow", role="silent ninja", category="fictional", tags=["ninja", "stealth"],
         palette=dict(skin="#C8A08A", hair="#1C1410", top="#2B2118", bottom="#1C1410", accent="#B24C4C"),
         hair="hood", face="mask", mouth="line", eyes="normal", extras=["scarf"], build="normal"),
    dict(name="Captain Comet", role="cape-wearing superhero", category="fictional", tags=["hero", "comic"],
         palette=dict(skin="#E3B587", hair="#241A12", top="#4E7BA6", bottom="#8A4F3D", accent="#E8B44C"),
         hair="short", face="goggles", mouth="open", eyes="normal", extras=["cape"], build="tall"),
]

CREATURES = [
    dict(name="Puffwold", role="bouncy cloud creature", category="creature", tags=["cute", "cloud"],
         palette=dict(skin="#F5EFE6", hair="#DDE7F2", top="#E8B44C", bottom="#C9A66B", accent="#4E7BA6"),
         hair="none", face="none", mouth="open", eyes="big", extras=["tail"], build="round", body="blob"),
    dict(name="Squinch", role="tentacled jelly buddy", category="creature", tags=["cute", "sea"],
         palette=dict(skin="#D9C4F0", hair="#9A7BA6", top="#B79BD4", bottom="#7A6790", accent="#E8B44C"),
         hair="none", face="none", mouth="smile", eyes="big", extras=["antennae"], build="round", body="float"),
    dict(name="Mothling", role="crystal-winged moth", category="creature", tags=["cute", "insect"],
         palette=dict(skin="#CDE8DC", hair="#7FB069", top="#A8D5BA", bottom="#5A7247", accent="#E8B44C"),
         hair="none", face="none", mouth="smile", eyes="big", extras=["wings", "antennae"], build="small", body="bug"),
    dict(name="Fenwick", role="lantern-tailed fox", category="creature", tags=["cute", "fox"],
         palette=dict(skin="#E8B44C", hair="#C98B4C", top="#D9A66B", bottom="#8A5A2B", accent="#F2E7C4"),
         hair="none", face="none", mouth="smile", eyes="normal", extras=["ears", "tail"], build="small", body="bug"),
    dict(name="Nimbus Kitten", role="sky kitten with cloud fur", category="creature", tags=["cute", "sky"],
         palette=dict(skin="#EDF2F7", hair="#D6E0EA", top="#C8D2DC", bottom="#9FB3C8", accent="#4E7BA6"),
         hair="none", face="none", mouth="smile", eyes="big", extras=["ears", "tail"], build="small", body="blob"),
    dict(name="Morel", role="mushroom person", category="creature", tags=["cute", "forest"],
         palette=dict(skin="#F2E7C4", hair="#B24C4C", top="#D96C4C", bottom="#E8D9B0", accent="#7FB069"),
         hair="none", face="none", mouth="smile", eyes="dot", extras=["hat"], build="small", body="bug"),
    dict(name="Starwhal", role="tiny star whale", category="creature", tags=["cute", "space"],
         palette=dict(skin="#8EA6D6", hair="#3A7CBD", top="#AFC4E8", bottom="#5A7BA6", accent="#E8B44C"),
         hair="none", face="none", mouth="smile", eyes="dot", extras=["fin", "tail"], build="round", body="float"),
    dict(name="Cogbeetle", role="clockwork beetle", category="creature", tags=["cute", "machine"],
         palette=dict(skin="#C9A66B", hair="#8A7A6A", top="#B24C4C", bottom="#5A7247", accent="#E8B44C"),
         hair="none", face="none", mouth="line", eyes="dot", extras=["wings", "antennae"], build="small", body="bug"),
    dict(name="Comet Jelly", role="glowing comet jellyfish", category="creature", tags=["cute", "glow"],
         palette=dict(skin="#BFE3E8", hair="#7FC8DC", top="#D9F0F2", bottom="#5ABFC8", accent="#E8B44C"),
         hair="none", face="none", mouth="open", eyes="big", extras=["antennae"], build="round", body="float"),
    dict(name="Cholla", role="cactus puppy", category="creature", tags=["cute", "desert"],
         palette=dict(skin="#9DBF7E", hair="#7FB069", top="#B5D1A0", bottom="#6B8A4A", accent="#E8B44C"),
         hair="none", face="none", mouth="open", eyes="big", extras=["ears", "tail"], build="small", body="bug"),
]

EXTRA_FEATURES = {
    "glasses": "round spectacles", "beard": "full beard", "freckles": "cheek freckles",
    "antenna": "single antenna", "antennae": "two antennae", "ears": "pointy animal ears",
    "halo": "floating halo", "scarf": "loose scarf", "cape": "flowing cape", "bowtie": "bow tie",
    "wings": "translucent wings", "tail": "curved tail", "crystal": "gem pendant", "hat": "brimmed hat",
    "headband": "sweat headband", "badge": "chest badge", "crown": "small crown",
    "goggles": "raised goggles", "whistle": "referee whistle", "collar": "shirt collar",
    "fin": "dorsal fin", "mask": "lower-face mask", "visor": "visor",
}

HAIR_LABEL = {
    "short": "short cropped hair", "long": "shoulder-length hair", "bun": "hair tied in a bun",
    "spiky": "spiky hair", "curly": "curly hair", "cap": "hair under a cap", "hood": "hood up",
    "helmet": "smooth helmet shell", "bald": "bald", "pigtails": "two pigtails", "bob": "bob cut",
    "none": "no hair",
}

BUILD_SCALE = {"normal": 1.0, "tall": 1.08, "round": 1.05, "small": 0.85}


def _hair_code(spec, P):
    """Hair/back layer drawn behind or around the head circle."""
    h = spec["hair"]
    out = []
    if h == "long":
        out.append(f"    api.polygon([(-70,-95),(-58,-30),(58,-30),(70,-95)], P['hair'])  # long hair back")
    elif h == "bun":
        out.append("    api.circle(0, -128, 20, P['hair'])  # bun")
        out.append("    api.circle(-52, -100, 8, P['hair']); api.circle(52, -100, 8, P['hair'])  # side pulls")
    elif h == "pigtails":
        out.append("    api.polygon([(-70,-110),(-84,-60),(-58,-64),(-52,-98)], P['hair']); api.polygon([(70,-110),(84,-60),(58,-64),(52,-98)], P['hair'])  # pigtails")
    elif h == "spiky":
        out.append("    api.polygon([(-50,-92),(-38,-124),(-26,-96),(-14,-128),(0,-100),(14,-128),(26,-96),(38,-124),(50,-92)], P['hair'])  # spiky")
    elif h == "curly":
        out.append("    api.circle(-44, -118, 14, P['hair']); api.circle(-22, -128, 14, P['hair']); api.circle(0, -132, 14, P['hair']); api.circle(22, -128, 14, P['hair']); api.circle(44, -118, 14, P['hair'])  # curls")
    elif h == "hood":
        out.append(f"    api.polygon([(-64,-80),(0,-150),(64,-80),(58,-60),(-58,-60)], P['top'])  # hood")
    elif h == "helmet":
        out.append(f"    api.circle(0, -110, 64, P['top'], fill2=P['accent'])  # helmet shell")
        out.append("    api.rect(-52, -112, 104, 34, '#1A2733')  # visor band")
    elif h == "cap":
        out.append("    api.polygon([(-54,-98),(-54,-116),(54,-116),(54,-98)], P['hair'])  # hair")
        out.append(f"    api.polygon([(-56,-114),(56,-114),(56,-106),(64,-104)], P['accent'])  # cap")
    elif h in ("short", "bob", "bald", "none"):
        if h != "bald":
            out.append(f"    api.polygon([(-54,-96),(-54,-116),(54,-116),(54,-96)], P['hair'])  # hair")
    if spec.get("extras") and "hat" in spec["extras"]:
        out.append(f"    api.box(-48, -150, 96, 26, P['accent'], 10)  # hat crown")
        out.append("    api.rect(-64, -126, 128, 10, P['dark'])  # hat brim")
    return "\n".join(out)


def _face_code(spec, P):
    face = spec.get("face", "none")
    eyes = spec.get("eyes", "normal")
    mouth = spec.get("mouth", "smile")
    out = []
    out.append("    api.circle(-20, -104, 8, P['dark'])  # eye L")
    out.append("    api.circle(20, -104, 8 * (0.18 if blink else 1.0), P['dark'])  # eye R (blinks)")
    if eyes == "big":
        out.append("    api.circle(-20, -104, 13, P['white']); api.circle(20, -104, 13, P['white'])  # wide iris")
        out.append("    api.circle(-20, -104, 6, P['dark']); api.circle(20, -104, 6, P['dark'])")
    elif eyes == "visor":
        out.append("    api.box(-46, -116, 92, 24, '#20313F', 12, fill2=P['accent'])  # visor")
        out.append("    api.line(-30, -104, -10, -104, P['accent'], 2); api.line(10, -104, 30, -104, P['accent'], 2)  # scan glints")
    elif eyes == "dot":
        out.append("    api.circle(-18, -104, 5, P['dark']); api.circle(18, -104, 5, P['dark'])  # dot eyes")
    elif eyes == "single":
        out.append("    api.circle(0, -104, 14, P['white']); api.circle(0, -104, 6, P['dark'])  # single eye")
    if face == "glasses":
        out.append("    api.circle(-20, -104, 16, '', stroke=P['dark'], stroke_width=3); api.circle(20, -104, 16, '', stroke=P['dark'], stroke_width=3)  # glasses")
        out.append("    api.line(-4, -104, 4, -104, P['dark'], 3)")
    if face == "beard":
        out.append(f"    api.polygon([(-42,-88),(-30,-52),(30,-52),(42,-88)], P['hair'])  # beard")
        out.append(f"    api.rect(-20, -86, 40, 6, P['skin'])  # beard part")
    if face == "freckles":
        out.append("    api.circle(-30, -92, 2.5, P['dark']); api.circle(-24, -96, 2.5, P['dark']); api.circle(30, -92, 2.5, P['dark']); api.circle(24, -96, 2.5, P['dark'])  # freckles")
    if face == "mask":
        out.append(f"    api.box(-40, -92, 80, 22, P['top'], 8)  # lower mask")
    if mouth == "smile":
        out.append("    api.line(-12, -84, 0, -78, P['dark'], 3); api.line(0, -78, 12, -84, P['dark'], 3)  # smile")
    elif mouth == "open":
        out.append("    api.circle(0, -80, 9, P['dark'])  # open mouth")
    elif mouth == "line":
        out.append("    api.line(-12, -82, 12, -82, P['dark'], 3)  # flat mouth")
    elif mouth == "fangs":
        out.append("    api.line(-12, -84, 12, -84, P['dark'], 3)  # mouth line")
        out.append("    api.polygon([(-8,-84),(-3,-76),(-2,-84)], P['white']); api.polygon([(8,-84),(3,-76),(2,-84)], P['white'])  # fangs")
    elif mouth == "beak":
        out.append("    api.polygon([(-12,-86),(12,-86),(0,-74)], P['accent'])  # beak")
    return "\n".join(out)


def _extras_code(spec, P):
    out = []
    for extra in spec.get("extras", []):
        if extra == "antenna":
            out.append("    api.line(0, -128, 8, -160, P['dark'], 3); api.circle(8, -162, 6, P['accent'])  # antenna")
        elif extra == "antennae":
            out.append("    api.line(-16, -126, -26, -158, P['dark'], 3); api.circle(-26, -160, 5, P['accent'])")
            out.append("    api.line(16, -126, 26, -158, P['dark'], 3); api.circle(26, -160, 5, P['accent'])  # antennae")
        elif extra == "ears":
            out.append(f"    api.polygon([(-58,-116),(-78,-150),(-34,-124)], P['top']); api.polygon([(58,-116),(78,-150),(34,-124)], P['top'])  # ears")
        elif extra == "halo":
            out.append("    api.circle(0, -150, 26, '', stroke=P['accent'], stroke_width=4)  # halo")
        elif extra == "scarf":
            out.append(f"    api.polygon([(-40,-58),(-52,-24),(52,-24),(40,-58)], P['accent'])  # scarf")
        elif extra == "cape":
            out.append(f"    api.polygon([(-44,-56),(-70,20),(0,6),(70,20),(44,-56)], P['accent'])  # cape")
        elif extra == "bowtie":
            out.append(f"    api.polygon([(-18,-46),(-2,-54),(-2,-38)], P['accent']); api.polygon([(18,-46),(2,-54),(2,-38)], P['accent']); api.circle(0, -46, 6, P['accent'])  # bowtie")
        elif extra == "wings":
            out.append("    api.polygon([(-40,-60),(-110+18*math.sin(t*6),-96),(-64,-30)], P['white']); api.polygon([(40,-60),(110-18*math.sin(t*6),-96),(64,-30)], P['white'])  # wings flap")
        elif extra == "tail":
            out.append(f"    api.line(40, 6, 84, -18*math.sin(t*3)-14, P['top'], 12)  # tail sway")
        elif extra == "crystal":
            out.append(f"    api.polygon([(0,-50),(10,-36),(0,-22),(-10,-36)], P['accent'])  # pendant")
        elif extra == "headband":
            out.append(f"    api.rect(-54, -120, 108, 8, P['accent'])  # headband")
        elif extra == "badge":
            out.append(f"    api.circle(-18, -8, 7, P['accent']); api.circle(18, -8, 7, P['dark'])  # chest buttons")
        elif extra == "whistle":
            out.append(f"    api.circle(0, -76, 5, P['accent'])  # whistle")
        elif extra == "collar":
            out.append(f"    api.polygon([(-36,-58),(36,-58),(26,-46),(-26,-46)], P['white'])  # collar")
        elif extra == "fin":
            out.append(f"    api.polygon([(-6,-120),(20,-150),(26,-110)], P['accent'])  # fin")
        elif extra == "goggles":
            out.append(f"    api.box(-44, -132, 88, 20, P['accent'], 10)  # raised goggles")
    return "\n".join(out)


def _body_code(spec, P):
    body = spec.get("body", "humanoid")
    if body == "blob":
        return f"""    api.circle(0, -14, 56, P['skin'], fill2=P['top'])  # round body
    api.circle(-34, 4, 26, P['bottom']); api.circle(34, 4, 26, P['bottom'])  # feet nubs"""
    if body == "float":
        return f"""    api.polygon([(-46,-40),(-30,44),(30,44),(46,-40)], P['skin'])  # bell body
    for i in range(5):
        dx = -36 + i * 18
        api.line(dx, 44, dx + 8 * math.sin(t * 2 + i), 84, P['bottom'], 4)  # drifting tendrils"""
    if body == "bug":
        return f"""    api.polygon([(-44,-36),(-58,10),(-30,26)], P['bottom']); api.polygon([(44,-36),(58,10),(30,26)], P['bottom'])  # legs
    api.box(-40, -44, 80, 76, P['top'], 26)  # round body shell"""
    # humanoid
    torso = f"    api.polygon([(-42,-56),(42,-56),(34,26),(-34,26)], P['top'])  # torso\n    api.polygon([(-34,26),(-30,44),(-6,44),(-8,24)], P['bottom']); api.polygon([(34,26),(30,44),(6,44),(8,24)], P['bottom'])  # legs"
    return torso + "\n    api.line(-42,-52,-58,-6, P['top'], 10); api.line(42,-52,58,-6, P['top'], 10)  # arms"


def character_program(spec):
    """Generate a complete character program for a spec dict."""
    P = dict(
        skin=spec["palette"]["skin"], hair=spec["palette"]["hair"],
        top=spec["palette"]["top"], bottom=spec["palette"]["bottom"],
        accent=spec["palette"]["accent"], dark="#29253B", white="#FFFCF4",
    )
    hair = HAIR_LABEL.get(spec["hair"], spec["hair"])
    features = ", ".join(EXTRA_FEATURES.get(e, e) for e in spec.get("extras", [])) or "no extra accessories"
    face_bits = []
    if spec.get("face") in ("glasses", "visor", "mask", "beard", "freckles"):
        face_bits.append(EXTRA_FEATURES.get(spec["face"], spec["face"]))
    if spec.get("mouth") in ("fangs", "beak"):
        face_bits.append({"fangs": "subtle fangs", "beak": "a small beak"}[spec["mouth"]])
    if spec.get("eyes") in ("big", "dot", "visor", "single"):
        face_bits.append({"big": "oversized expressive eyes", "dot": "dot eyes", "visor": "a glowing visor", "single": "a single central eye"}[spec["eyes"]])
    face_desc = ", ".join(face_bits) if face_bits else "a friendly plain face"
    build = spec.get("build", "normal")
    body = spec.get("body", "humanoid")
    scale = BUILD_SCALE.get(build, 1.0)
    idnum = abs(hash(spec["name"])) % 89 + 10  # deterministic per name, small phase offsets

    code = f'''# Character: {spec["name"]} — {spec["role"]}.
# Drawn from primitives with idle life: bobbing, blinking, breathing sway.
P = {dict((k, v) for k, v in P.items())}

def draw(canvas, t, progress, scene, api):
    # Entrance rises from the left with a soft settle; exit tucks up and right.
    enter_p = window(progress, 0.0, 0.4)
    exit_p = window(progress, 0.9, 0.1)
    bob = math.sin(t * 2 * math.pi + {idnum % 7}) * 3.0      # idle bob
    sway = 2.0 * math.sin(t * math.pi + {idnum % 5})          # gentle sway
    blink = is_blinking(t)
    x = 640 - 420 * (1.0 - ease_out(enter_p)) + 340 * ease_in_out(exit_p)
    y = 430 + bob - 96 * (1.0 - ease_out(enter_p)) - 70 * ease_in_out(exit_p)
    s = {scale:.2f} * (0.86 + 0.14 * ease_out(enter_p)) * (1.0 - 0.35 * exit_p)
    api.save()
    api.translate(x + sway, y)
    api.scale(s, s)
    draw_shadow(api)
    draw_body(api, t)
    draw_head(api, t, blink)
    api.restore()

def draw_shadow(api):
    api.circle(0, 58, 52, '#29253B33')  # ground shadow
    api.circle(0, 56, 46, '#29253B22')

def draw_body(api, t):
{_body_code(spec, P)}
{_extras_code(spec, P)}

def draw_head(api, t, blink):
    api.circle(0, -110, 58, P['skin'])  # head
{_hair_code(spec, P)}
{_face_code(spec, P)}

def ease_out(t):
    return 1.0 - (1.0 - t) ** 3

def ease_in_out(t):
    return t * t * (3.0 - 2.0 * t)

def window(p, start, dur):
    u = (p - start) / dur if dur > 0 else 1.0
    return max(0.0, min(1.0, u))

def is_blinking(t):
    return (t % 3.7) < 0.12
'''
    description = (
        f"A code-drawn {spec['category']} character: {spec['name']}, {spec['role']}. "
        f"{hair.capitalize()}, {face_desc}, wearing {spec['palette']['top']} and {spec['palette']['bottom']} tones "
        f"with {features}. Build: {build}."
    )
    prompt = None  # filled by builtin.py using elements.build_prompt
    return code, description


def character_assets():
    """All 40 character elements (prompt + code) for the library."""
    out = []
    for spec in MALE + FEMALE + FICTIONAL + CREATURES:
        code, description = character_program(spec)
        out.append(dict(
            kind="character", name=spec["name"], tags=list(spec["tags"]) + [spec["category"]],
            description=description, code=code,
            data=dict(
                category=spec["category"], role=spec["role"], build=spec.get("build", "normal"),
                body=spec.get("body", "humanoid"),
                palette=[spec["palette"][k] for k in ("skin", "hair", "top", "bottom", "accent")],
                compatible=["idle", "entrance", "exit"],
            ),
            origin="builtin", source="MotionStudio built-in starter library",
        ))
    return out
