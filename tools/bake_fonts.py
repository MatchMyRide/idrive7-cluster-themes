#!/usr/bin/env python3
"""Bake the HUD's bitmap font atlases from the TTFs in tools/fonts-src/ (Barlow, Michroma, Orbitron, DSEG7, Outfit).

    UV_CACHE_DIR=... uv run --no-project --with pillow python tools/bake_fonts.py [app_id ...]

Runs on the Mac only (needs Pillow). The car never rasterizes fonts: it blits
these pre-drawn glyphs (shared/hud_text.js). Each app has its own set (FONTS below); output per
font, in apps/<app_id>/hud/fonts/<name>.json: the metrics plus the atlas as
one alpha byte per pixel (coverage), base64 in "alpha". JSON because the kit's
build packs the app's data folders into hud.pack, which holds JSON only, and
because then the car needs no PNG decoder. Barlow is SIL OFL 1.1; the licence
ships in each app's NOTICE.

Metrics: every glyph cell is the same height, from the highest ink to the lowest
ink across the font's glyph set, so a widget's y is the top of its tallest
character. `ox` shifts a cell from the pen position (ink overhang), `advance`
moves the pen. Digits get one shared advance (tabular), so a changing number
doesn't shift sideways.
"""
import base64, json, os
from PIL import Image, ImageChops, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'fonts-src')
APPS = os.path.join(HERE, '..', 'apps')

UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
DIGITS = '0123456789'
LOWER = 'abcdefghijklmnopqrstuvwxyz'
# HUD Widgets, fitted to the part of the 800x480 HUD the driver can see (485x278 from the Nov 5 2026 grid
# photo; 560x280 since Nov 9, the sizes stayed): hero 140 -> 96, big 42 -> 34, mid 30 -> 24; label and small stay, BMW's own "mph" is that size.
HUD_FONTS = [
    # name, file, px size, characters
    ('hero', 'BarlowSemiCondensed-SemiBold.ttf', 96, DIGITS + 'PRND-'),
    ('big', 'BarlowSemiCondensed-Medium.ttf', 34, DIGITS + ':.-° PRNDSM'),
    ('mid', 'BarlowSemiCondensed-Medium.ttf', 24, DIGITS + ':.-° ' + UPPER),
    ('label', 'Barlow-Medium.ttf', 15, UPPER + DIGITS + '/.:-°%>· '),
    ('small', 'Barlow-Medium.ttf', 13, UPPER + DIGITS + '/.:-°%>· '),
    # Retro: seven-segment digits (DSEG7 Classic, SIL OFL; the unlit 8s behind are the same font in "track")
    ('d7_hero', 'DSEG7Classic-Bold.ttf', 76, DIGITS + 'PRN-', 0, None, {'R': 'r', 'N': 'n'}),   # r and n: seven segments can't draw R or N
    ('d7_mid', 'DSEG7Classic-Bold.ttf', 26, DIGITS + '-.:'),
]
# Cluster Themes, 1920x720 LCD. GT3: the race-dash look, Barlow Condensed.
CLUSTER_FONTS = [
    ('gear', 'BarlowCondensed-Bold.ttf', 330, DIGITS + 'PRND-'),
    ('big', 'BarlowCondensed-Bold.ttf', 124, DIGITS + '.:-'),   # 124: "20.3 PSI" fits a 280 px box beside the hood; ':' for a clock in a readout slot
    ('value', 'BarlowCondensed-Bold.ttf', 92, DIGITS + '.:- PRND°', 0, None, None, '°'),   # °: a readout slot showing a temperature (tucked: the cell keeps its height)
    ('hy_speed', 'BarlowCondensed-Bold.ttf', 66, DIGITS + '-'),   # Hyper's speed window: room round the figures
    ('small', 'BarlowCondensed-Bold.ttf', 50, DIGITS + '.:-° '),
    ('unit', 'BarlowCondensed-SemiBold.ttf', 34, UPPER + DIGITS + '/°%>·.: -'),
    ('head', 'BarlowCondensed-SemiBold.ttf', 24, UPPER + DIGITS + '/°%>·.: -'),
    ('scale', 'BarlowCondensed-SemiBold.ttf', 30, DIGITS),
    ('badge', 'BarlowCondensed-SemiBold.ttf', 30, UPPER + LOWER + DIGITS + ' -'),   # the model badge (shared/badges.js)
    # M: the wide squared numbers (Michroma, SIL OFL) and Barlow for the small print
    # Supercar: Orbitron Black, slanted like an italic; the gear and the arc's numbers hollow (outline)
    ('sc_gear', 'Orbitron[wght].ttf', 290, 'PRNDSM-' + DIGITS, 0, 'Black', {'0': 'O'}, '', 0.2, 7),
    ('sc_gear2', 'Orbitron[wght].ttf', 175, 'PRNDSM-' + DIGITS, 0, 'Black', {'0': 'O'}, '', 0.2, 6),
    ('sc_gsm', 'Orbitron[wght].ttf', 64, 'PRNDSMA- ' + DIGITS, 0, 'Bold', {'0': 'O'}, '', 0.2, 0),
    ('sc_num', 'Orbitron[wght].ttf', 46, DIGITS, 0, 'Black', {'0': 'O'}, '', 0.2, 2),
    ('sc_speed', 'Orbitron[wght].ttf', 104, DIGITS + '-', 0, 'Black', {'0': 'O'}, '', 0.2, 0),
    ('sc_val', 'Orbitron[wght].ttf', 34, DIGITS + '.:-+', 0, 'Bold', {'0': 'O'}, '', 0.2, 0),
    ('sc_word', 'Orbitron[wght].ttf', 30, UPPER + DIGITS + ' %/-', 0, 'Bold', {'0': 'O'}, '', 0.2, 0),   # Supercar: AWD / RWD, the flap
    ('sc_badge', 'Outfit[wght].ttf', 56, UPPER + LOWER + DIGITS + ' -', 0, 'Black', None, '', 0, 0),   # Supercar: the model badge (upright)
    ('sc_badgeM', 'Outfit[wght].ttf', 56, 'M', 0, 'Black', None, '', 0.3, 0),
    ('sc_badgeS', 'Outfit[wght].ttf', 44, UPPER + LOWER + DIGITS + ' -', 0, 'Black', None, '', 0, 0),   # the badge, smaller (Hyper)   # its leading M, slanted like the colour bars
    ('sc_label', 'Orbitron[wght].ttf', 18, UPPER + DIGITS + '/°%.:- ', 0, 'Bold', {'0': 'O'}, '', 0.2, 0),
    ('m_num', 'Orbitron[wght].ttf', 36, DIGITS, 0, 'Black', {'0': 'O'}),
    ('m_gear', 'Orbitron[wght].ttf', 125, 'PRNDSM-' + DIGITS, 3, 'Black', {'0': 'O'}),
    ('m_speed', 'Orbitron[wght].ttf', 78, DIGITS + '-', 3, 'Black', {'0': 'O'}),
    ('m_gl', 'Orbitron[wght].ttf', 25, DIGITS + '/.-', 0, 'Black', {'0': 'O'}),
    ('m_val', 'Barlow-Medium.ttf', 54, DIGITS + ':+-.'),
    ('m_mid', 'Orbitron[wght].ttf', 34, DIGITS + ':+-.', 0, 'Bold', {'0': 'O'}),
    ('m_tyre', 'Orbitron[wght].ttf', 25, DIGITS + '.-:', 0, 'Bold', {'0': 'O'}),   # ':' for M's map-view clock (fit)
    ('m_unit', 'Barlow-Medium.ttf', 30, LOWER + UPPER + '°/-.'),
    ('m_label', 'Orbitron[wght].ttf', 20, UPPER + DIGITS + ' -/%°', 0, 'Bold'),   # digits, / % °: the M readout slots' names and units
    ('m_tiny', 'Barlow-Medium.ttf', 26, LOWER + DIGITS + 'CF./ -°'),
    ('m_badge', 'Barlow-Medium.ttf', 26, UPPER + LOWER + DIGITS + ' -'),
    # Sport: BMW Live Cockpit style, the wide numbers in Michroma like BMW's own
    ('s_scale', 'Michroma-Regular.ttf', 27, DIGITS, 1),
    ('s_speed', 'Michroma-Regular.ttf', 74, DIGITS + '-', 3),
    ('s_hero', 'Michroma-Regular.ttf', 132, DIGITS + '-', 3),   # the big speed in the middle while no map shows (Nov 13 2026)
    ('s_gear', 'Michroma-Regular.ttf', 70, DIGITS + 'PRNDSM-', 3),
    ('s_val', 'Michroma-Regular.ttf', 26, DIGITS + ':+-.', 1),
    ('s_unit', 'Barlow-Medium.ttf', 24, LOWER + UPPER + DIGITS + '°/-. '),
    ('s_label', 'BarlowSemiCondensed-SemiBold.ttf', 30, UPPER + DIGITS + ' .'),
    ('s_gl', 'Michroma-Regular.ttf', 21, DIGITS + '/', 1),
    # Minimal: one huge speed, the gear, small print
    ('n_speed', 'BarlowSemiCondensed-Medium.ttf', 260, DIGITS + '-'),
    ('n_gear', 'BarlowSemiCondensed-SemiBold.ttf', 110, DIGITS + 'PRNDSM-'),
    ('n_unit', 'Barlow-Medium.ttf', 34, LOWER + UPPER + '/'),
    # Roadster: dial numbers, readouts, the chrome gear
    ('r_num', 'BarlowSemiCondensed-SemiBold.ttf', 36, DIGITS),
    ('r_val', 'BarlowSemiCondensed-Medium.ttf', 58, DIGITS + '.:-+°'),
    ('r_gear', 'BarlowCondensed-Bold.ttf', 170, DIGITS + 'PRNDSM-'),
    ('r_label', 'BarlowSemiCondensed-SemiBold.ttf', 24, UPPER + LOWER + DIGITS + '/°%.: -'),
    # Drag: the 0-60 clock
    ('timer', 'BarlowCondensed-Bold.ttf', 220, DIGITS + '.-'),
    # Rally: the huge gear and the readouts in the arc
    ('y_gear', 'BarlowCondensed-Bold.ttf', 300, DIGITS + 'PRNDSM-'),
    ('y_val', 'BarlowCondensed-Bold.ttf', 76, DIGITS + '.:-+°', 0, None, None, '°'),
    # Retro 80s: seven-segment digits (DSEG7 Classic, SIL OFL; the unlit 8s behind are the same font in "track")
    ('d7_big', 'DSEG7Classic-Bold.ttf', 170, DIGITS + '-'),
    ('d7_val', 'DSEG7Classic-Bold.ttf', 60, DIGITS + '-.:'),
    ('d7_sm', 'DSEG7Classic-Bold.ttf', 42, DIGITS + '-.:'),
    ('d7_gear', 'DSEG7Classic-Bold.ttf', 190, DIGITS + 'PRN-', 0, None, {'R': 'r', 'N': 'n'}),   # r and n: seven segments can't draw R or N
    # Cruise: calm, light numbers
    ('c_speed', 'BarlowSemiCondensed-Medium.ttf', 150, DIGITS + '-'),
    ('c_val', 'BarlowSemiCondensed-Medium.ttf', 62, DIGITS + '.:-+°'),
    # Five: Michroma (SIL OFL) narrowed and made heavier for the dials' figures, Barlow for the small grey print,
    # Outfit Black for the model badge in the rev counter
    ('p_tach', 'Michroma-Regular.ttf', 41, DIGITS, 2, None, None, '', 0, 0, 0.82),
    ('p_big', 'Michroma-Regular.ttf', 22, DIGITS + '.', 1, None, None, '', 0, 0, 0.82),
    ('p_mid', 'Michroma-Regular.ttf', 20, DIGITS + '.', 1, None, None, '', 0, 0, 0.82),
    ('p_small', 'Michroma-Regular.ttf', 11, DIGITS + '.', 1, None, None, '', 0, 0, 0.82),
    ('p_speed', 'Michroma-Regular.ttf', 70, DIGITS + '-', 2, None, None, '', 0, 0, 0.8),
    ('p_val', 'Michroma-Regular.ttf', 29, DIGITS + '-', 1, None, None, '', 0, 0, 0.82),
    ('p_info', 'Michroma-Regular.ttf', 18, DIGITS + ':+-. ' + LOWER + UPPER + '°', 1, None, None, '', 0, 0, 0.82),
    ('p_unit', 'Barlow-Medium.ttf', 18, LOWER + UPPER + DIGITS + '/°.:+- '),
    ('p_info2', 'Michroma-Regular.ttf', 25, DIGITS + ':+-. ' + LOWER + UPPER, 1, None, None, '', 0, 0, 0.82),
    ('p_infoU', 'BarlowSemiCondensed-SemiBold.ttf', 21, '°CF'),   # the status line's unit: Michroma's degree sign sits low
    ('p_state', 'BarlowSemiCondensed-SemiBold.ttf', 27, UPPER + ' -'),   # dial 5's states beside the car (AWD, CLOSED)
    ('p_tiny', 'Barlow-Medium.ttf', 14, LOWER + UPPER + DIGITS + '/°.:+- '),
    ('p_badge', 'Outfit[wght].ttf', 29, UPPER + LOWER + DIGITS + ' -', 0, 'Black'),
    # Ribbon: Outfit (SIL OFL), thin and calm: the huge speed, the side readouts, small spaced labels
    ('b_speed', 'Outfit[wght].ttf', 250, DIGITS + '-', 0, 'ExtraLight'),
    ('b_val', 'Outfit[wght].ttf', 44, DIGITS + '.:-+°% ' + LOWER + UPPER, 0, 'Light'),
    ('b_label', 'Outfit[wght].ttf', 20, UPPER + DIGITS + "' .-", 0, 'SemiBold'),
    ('b_unit', 'Outfit[wght].ttf', 26, UPPER + LOWER + '/', 0, 'Medium'),
    ('b_gear', 'Outfit[wght].ttf', 32, DIGITS + 'PRNDSM-', 0, 'SemiBold'),
    ('b_scale', 'Outfit[wght].ttf', 20, DIGITS, 0, 'Medium'),
]
FONTS = {'idrive_hud_widgets': HUD_FONTS, 'cluster_themes': CLUSTER_FONTS}
PAD = 2
ATLAS_W = 1024


def bake(out, name, file, size, chars, stroke=0, weight=None, subs=None, tuck='', slant=0.0, outline=0, squeeze=1.0):
    """stroke: px of extra weight round every glyph (Michroma has one weight). weight: a named instance of a
    variable font (Orbitron: Regular .. Black), for the M theme's squared BMW-style gear, speed and numbers.
    subs: {char: glyph drawn for it} (Orbitron's zero is slashed; the M8's is plain, so its O stands in).
    tuck: characters added to a font after layouts were built on its cell height (° on value / y_val, Nov 7 2026):
    they don't count towards the cell, and one that rises above it is drawn lower so its top meets the cell's.
    slant: x per y px of shear (italic, top to the right; Supercar). outline: px; the glyph is drawn hollow, a ring of
    that width round the shape (Supercar's outlined gear and numbers). squeeze: the glyphs and their advances narrowed
    to that share of their width (Five: Michroma's wide figures drawn as a sports car's squarer ones)."""
    font = ImageFont.truetype(os.path.join(SRC, file), size)
    if weight: font.set_variation_by_name(weight)
    subs = subs or {}
    glyph = lambda c: subs.get(c, c)
    ink = [c for c in chars if c != ' ']
    fat = stroke + outline
    boxes = {c: font.getbbox(glyph(c), anchor='ls', stroke_width=fat) for c in ink}
    top = min(b[1] for c, b in boxes.items() if c not in tuck)
    bottom = max(b[3] for c, b in boxes.items() if c not in tuck)
    drop = {c: max(0, top - boxes[c][1]) for c in tuck if c in boxes}
    height = bottom - top + 2 * PAD
    tab = (max(font.getlength(glyph(d)) for d in DIGITS if d in chars) + 2 * stroke) if any(d in chars for d in DIGITS) else 0

    cells = []
    for c in chars:
        adv = font.getlength(glyph(c)) + (2 * stroke if c != ' ' else 0)
        if c == ' ':
            cells.append((c, None, 0, round((adv if adv else size * 0.25) * squeeze)))
            continue
        l, _, r, _ = boxes[c]
        lean = int(round(height * slant)) + (1 if slant else 0)
        w = r - l + 2 * PAD + lean
        img = Image.new('L', (w, height), 0)
        at = (PAD - l, PAD - top + drop.get(c, 0))
        ImageDraw.Draw(img).text(at, glyph(c), font=font, fill=255, anchor='ls', stroke_width=fat, stroke_fill=255)
        if outline:
            inner = Image.new('L', (w, height), 0)
            ImageDraw.Draw(inner).text(at, glyph(c), font=font, fill=255, anchor='ls', stroke_width=stroke, stroke_fill=255)
            img = ImageChops.subtract(img, inner)
        if slant:
            img = img.transform((w, height), Image.AFFINE, (1, slant, -slant * height, 0, 1, 0), resample=Image.BICUBIC)
        if squeeze != 1.0:
            img = img.resize((max(1, round(w * squeeze)), height), Image.LANCZOS)
        shift = (tab - adv) / 2 if c in DIGITS else 0
        cells.append((c, img, round((l - PAD + shift) * squeeze), round((tab if c in DIGITS else adv) * squeeze)))

    # simple row packing
    x = y = 0
    placed = {}
    for c, img, ox, adv in cells:
        if img is None:
            continue
        if x + img.width > ATLAS_W:
            x, y = 0, y + height
        placed[c] = (x, y)
        x += img.width
    atlas_h = y + height
    atlas = Image.new('L', (ATLAS_W, atlas_h), 0)
    glyphs = {}
    for c, img, ox, adv in cells:
        if img is None:
            glyphs[c] = {'x': 0, 'y': 0, 'w': 0, 'h': 0, 'ox': 0, 'advance': adv}
            continue
        gx, gy = placed[c]
        atlas.paste(img, (gx, gy))
        glyphs[c] = {'x': gx, 'y': gy, 'w': img.width, 'h': img.height, 'ox': ox, 'advance': adv}
    meta = {'source': file, 'size': size, 'cellHeight': height, 'baseline': PAD - top, 'glyphs': glyphs, 'lean': int(round(height * slant)),
            'width': ATLAS_W, 'height': atlas_h, 'alpha': base64.b64encode(atlas.tobytes()).decode('ascii')}
    with open(os.path.join(out, name + '.json'), 'w', encoding='utf-8') as f:   # UTF-8 everywhere (Windows' default wrote the degree sign broken)
        json.dump(meta, f, separators=(',', ':'), ensure_ascii=False)
    print('%-6s %3dpx  cell height %3d  atlas %dx%d  %d glyphs' % (name, size, height, ATLAS_W, atlas_h, len(glyphs)))


if __name__ == '__main__':
    import sys
    for app in sys.argv[1:] or sorted(FONTS):
        out = os.path.join(APPS, app, 'hud', 'fonts')
        os.makedirs(out, exist_ok=True)
        print(app)
        only = [n for n in os.environ.get('BAKE_ONLY', '').split(',') if n]
        for spec in FONTS[app]:
            if not only or spec[0] in only:
                bake(out, *spec)
