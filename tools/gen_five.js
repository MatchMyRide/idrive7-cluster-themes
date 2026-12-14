#!/usr/bin/env node
'use strict';
/**
 * Writes apps/cluster_themes/hud/layouts/five.json, the Five theme: five round dials after a sports car's cluster,
 * measured off a photo of one, then set up for the M440i: 1 oil and water temperature, 2 speed, 3 the rev counter with
 * Hyper's LEDs round it, 4 Waze's map in a round window (boost and oil pressure while there is none), 5 the car from
 * above with its driven axles and tailpipes lit (xDrive AWD / RWD, the exhaust flap).
 *
 *   node tools/gen_five.js
 *
 * Places and sizes come from the photo (1206 x 424, the rev counter's centre at 634.2, 236.5), turned into the
 * panel's pixels by T(): x 1.592 about the rev counter (at 960, 390: its LEDs clear of the driver camera's notch, its
 * bottom above BMW's strip). The dials are shaders.js rdial layers (a still face drawn once and a light needle layer);
 * the figures are text widgets placed along each scale from the baked fonts' metrics. An oval dial ("sx") is worked
 * out round and stretched sideways: its hubs stay in the round dial's space, its figures are placed on the oval.
 * Draw order, back to front: the outer dials (1, 5), the middle ones (2, 4), the rev counter.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const FONTS = path.join(ROOT, 'apps/cluster_themes/hud/fonts');
const OUT = path.join(ROOT, 'apps/cluster_themes/hud/layouts/five.json');

const S = 1.592;
const T = (x, y) => [960 + (x - 634.2) * S, 380 + (y - 236.5) * S];
const r1 = (v) => Math.round(v * 10) / 10;

// the baked fonts' metrics: an ink height per font (size x the face's figure height, plus the stroke) for centring
const INK = { p_tach: 41 * 0.77 + 4, p_big: 22 * 0.77 + 2, p_mid: 20 * 0.77 + 2, p_small: 11 * 0.77 + 2, p_speed: 70 * 0.77 + 4,
    p_val: 29 * 0.77 + 2, p_info: 18 * 0.77 + 2, p_infoU: 21 * 0.72, p_info2: 25 * 0.77 + 2, p_unit: 18 * 0.72, p_tiny: 14 * 0.72, p_badge: 29 * 0.73, p_state: 27 * 0.7 };
const fontCache = {};
function font(name) {
    if (!fontCache[name]) fontCache[name] = JSON.parse(fs.readFileSync(path.join(FONTS, name + '.json'), 'utf8'));
    return fontCache[name];
}
const textW = (name, s) => [...s].reduce((a, ch) => a + ((font(name).glyphs[ch] || font(name).glyphs['0'] || { advance: 0 }).advance), 0);

const widgets = [];
const add = (w, toggle) => { if (toggle) w.toggle = toggle; widgets.push(w); return w; };
/** A text whose ink is centred on (cx, cy) in panel px ("sample" sizes it: the widest text the token gives). */
function text(id, s, fontName, cx, cy, color, z, conn, o) {
    o = o || {};
    const f = font(fontName), sample = o.sample || s, tw = textW(fontName, sample) + 8;
    const align = o.align || 'center';
    const x = align === 'left' ? cx : align === 'right' ? cx - tw : cx - tw / 2;
    return add(Object.assign({ id, type: 'text', class: 'content', z, conn, x: Math.round(x), y: Math.round(cy + INK[fontName] / 2 - f.baseline),
        w: Math.round(tw), h: f.cellHeight, text: s, font: fontName, color, align }, o.extra || {}), o.toggle);
}
function icon(id, name, cx, cy, w, h, color, z, conn, toggle) {
    return add({ id, type: 'icon', icon: name, class: 'content', z, conn, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, color }, toggle);
}

/** The distance from hub h along angle a (degrees clockwise from 12) to the circle (c, rim). */
function rimAt(h, a, c, rim) {
    const d = [Math.sin(a * Math.PI / 180), -Math.cos(a * Math.PI / 180)], hc = [h[0] - c[0], h[1] - c[1]];
    const b = d[0] * hc[0] + d[1] * hc[1], cc = hc[0] * hc[0] + hc[1] * hc[1] - rim * rim;
    return -b + Math.sqrt(b * b - cc);
}

/**
 * One dial: its face (part 1), its needle layer (part 2, when it has scales) and the figures of its scales. d: { id,
 * c, R (panel px), sx (sideways stretch, 1), bezel, gap, line, rim (x R), scales: [{ hub (round dial's space), from,
 * to, steps, per, major [len, w], minor [len, w, inset], labels: [{ at (step), text, font, sample, nudge (deg) }], gap
 * (label to tick px), len (to the rim less this, or a number), tail, ... }], needle {...}, leds, fuel, hole, groove, z,
 * conn, toggle }.
 */
function dial(d) {
    const c = d.c, R = d.R, sx = d.sx || 1, rim = d.rim * R, pad = d.gap + 3;
    const oval = (p) => [c[0] + (p[0] - c[0]) * sx, p[1]];
    const box = [c[0] - R * sx - pad * sx, c[1] - R - pad, 2 * (R + pad) * sx, 2 * (R + pad)].map(Math.round);
    const scales = (d.scales || []).map((s) => {
        const hub = s.hub || c, mid = (s.from + s.to) / 2;
        const len = typeof s.len === 'number' ? s.len : rimAt(hub, mid, c, rim) - (s.lenLess || 4);
        const o = { hub: hub.map(r1), from: s.from, to: s.to, steps: s.steps, per: s.per, major: s.major.map(r1), minor: s.minor.map(r1),
            len: r1(len), tail: r1(s.tail) };
        ['red', 'warn', 'marks', 'measure', 'signal', 'min', 'max', 'speedScale'].forEach((k) => { if (s[k] !== undefined) o[k] = s[k]; });
        return o;
    });
    const face = { id: d.id, type: 'rdial', part: 1, class: 'content', z: d.z, conn: d.conn, x: box[0], y: box[1], w: box[2], h: box[3],
        c: c.map(r1), R: r1(R), bezel: [d.bezel, d.gap, d.line], rim: r1(rim), scales };
    if (sx !== 1) face.sx = sx;
    ['groove', 'leds'].forEach((k) => { if (d[k]) face[k] = d[k]; });
    if (d.hole) face.win = d.hole.map(r1);
    add(face, d.toggle);
    if (!scales.length) return;
    // the needle layer: round the hubs (on the oval), as far as the longest needle, its shadow, the LEDs reach
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    scales.forEach((s) => {
        const h = oval(s.hub), reach = Math.max(s.len, s.tail) * sx + 12;
        x0 = Math.min(x0, h[0] - reach); y0 = Math.min(y0, h[1] - reach); x1 = Math.max(x1, h[0] + reach); y1 = Math.max(y1, h[1] + reach);
    });
    const outer = Math.max(d.fuel ? d.fuel.r + 8 : 0, d.leds ? R + 24 : 0);
    if (outer) { x0 = Math.min(x0, c[0] - outer); x1 = Math.max(x1, c[0] + outer); y0 = Math.min(y0, c[1] - outer); y1 = Math.max(y1, c[1] + outer); }
    const nb = [Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)];
    const needle = { id: d.id + '_n', type: 'rdial', part: 2, class: 'content', z: d.z + 2, conn: d.conn, x: nb[0], y: nb[1], w: nb[2], h: nb[3],
        c: c.map(r1), R: r1(R), scales, needle: d.needle };
    if (sx !== 1) needle.sx = sx;
    ['fuel', 'leds'].forEach((k) => { if (d[k]) needle[k] = d[k]; });
    add(needle, d.toggle);
    // the figures: each label's box just inside its tick, gap px clear of the tick's inner end (in the round dial,
    // the box as wide as it is there: its width / sx), then put on the oval
    (d.scales || []).forEach((s, si) => {
        const hub = s.hub || c;
        (s.labels || []).forEach((L, li) => {
            const a = s.from + (s.to - s.from) * L.at / s.steps + (L.nudge || 0), rad = a * Math.PI / 180, dir = [Math.sin(rad), -Math.cos(rad)];
            const e = rimAt(hub, a, c, rim) - s.major[0] - s.gap;
            const tw = textW(L.font, L.sample || L.text) / sx, th = INK[L.font];
            const proj = Math.abs(dir[0]) * tw / 2 + Math.abs(dir[1]) * th / 2;
            const p = oval([hub[0] + dir[0] * (e - proj), hub[1] + dir[1] * (e - proj)]);
            text(d.id + '_l' + si + '_' + li, L.text, L.font, p[0], p[1], 'fg', d.z + 1, d.conn, { sample: L.sample, toggle: d.toggle });
        });
    });
}

// --- the backdrop ---
add({ id: 'bg', type: 'fill', class: 'content', z: 0, conn: 0, x: 0, y: 0, w: 1920, h: 660, color: 'bg' });

const TEMP = { major: [24, 6.5], minor: [14, 2.8, 2], gap: 8, tail: 32 };
// --- 1 (back, left): oil temperature over the top, water temperature round the bottom, both cold at the left ---
{
    const c = T(240, 266), R = 97 * S, h1 = [c[0] - 0.07 * R, c[1] - 0.14 * R], h2 = [c[0] - 0.07 * R, c[1] + 0.14 * R];
    dial({ id: 'temps', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 1, conn: 0,
        scales: [
            Object.assign({ hub: h1, from: 280, to: 388, steps: 4, per: 2, signal: 'oil', min: 50, max: 150, marks: [true, true],
                labels: [{ at: 0, text: '50', font: 'p_mid' }, { at: 2, text: '100', font: 'p_mid' }, { at: 4, text: '150', font: 'p_mid' }] }, TEMP),
            Object.assign({ hub: h2, from: 260, to: 152, steps: 4, per: 2, signal: 'coolant', min: 60, max: 120, marks: [true, true],
                labels: [{ at: 0, text: '60', font: 'p_mid' }, { at: 2, text: '90', font: 'p_mid' }, { at: 4, text: '120', font: 'p_mid' }] }, TEMP),
        ],
        needle: { w: [7, 4.3], hub: 17.5, shadow: 2 } });
    // beside the hubs, as on the photo's twin dial: the oil can, the unit, the water symbol
    icon('temps_oil', 'oilcan', 366, 392, 42, 25, 'dim', 2, 0);
    text('temps_unit', '°C', 'p_unit', 366, 427, 'dim', 2, 0);
    icon('temps_water', 'coolant', 366, 462, 30, 30, 'dim', 2, 0);
}
// --- 5 (back, right): the car from above (shaders.js pstat): the driven axles lit, the tailpipes glowing by the flap ---
{
    const c = T(1036.5, 283), R = 92.5 * S;
    dial({ id: 'state', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 1, conn: 0 });
    // the car across the dial, front to the left: xDrive's state over it, the flap's under it
    const car = [1608, 454], k = 0.98, m = 46;          // the dial's middle height; m: room round the car for the glows
    add({ id: 'state_car', type: 'pstat', class: 'content', z: 2, conn: 0, x: Math.round(car[0] - (74 + m) * k), y: Math.round(car[1] - (40 + m) * k),
        w: Math.round((74 + 88 + 2 * m) * k), h: Math.round(2 * (40 + m) * k), car: [car[0], car[1], k, 1] });
    // a row over the car (xDrive) and one under it (the flap), 34 px clear of its wheels, each centred on the car
    const gap = 10, row = (hId, head, vId, tok, sample, colors, y) => {
        const x0 = car[0] - (textW('p_tiny', head) + gap + textW('p_state', sample)) / 2;
        text(hId, head, 'p_tiny', x0, y + 1, 'dim', 2, 0, { align: 'left' });
        text(vId, tok, 'p_state', x0 + textW('p_tiny', head) + gap, y, 'fg', 2, 0, { align: 'left', sample, extra: { valueColors: colors } });
    };
    row('state_hdrive', 'XDRIVE', 'state_drive', '{{drivetrain}}', 'AWD', { AWD: 'cold', RWD: 'hot' }, car[1] - 47 * k - 34);
    row('state_hflap', 'EXHAUST', 'state_flap', '{{flap}}', 'CLOSED', { OPEN: 'hot', CLOSED: 'cold' }, car[1] + 47 * k + 34);
}
// --- 2 (middle, left): speed 0 .. 300 km/h (0 .. 200 mph) from the bottom round to the upper right ---
{
    const c = T(395.5, 239.5), R = 115 * S, labels = [];
    for (let i = 1; i <= 10; i++) {
        // the small figures beside the top's big one (240) sit a little further round, clear of it (as the photo's 270 and 330)
        labels.push({ at: i * 3, text: '{{dial:speed:' + i + ':300:10:200:10}}', font: i % 2 ? 'p_small' : 'p_big', sample: String(i * 30), nudge: i === 7 ? -3 : i === 9 ? 3 : 0 });
    }
    dial({ id: 'speed', c, R, rim: 0.92, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 1,
        scales: [{ from: 179.5, to: 399, steps: 30, per: 3, major: [24, 6.5], minor: [13, 2.8, 2], gap: 8, len: 0.88 * R, tail: 43,
            measure: 'speed', max: 300, speedScale: { metric: 300, us: 200 }, labels }],
        needle: { w: [8, 4.8], hub: 20.7, shadow: 2 } });
    text('speed_trip', '{{tripKm}} {{u:distLc}}', 'p_unit', ...T(399.3, 201.7), 'dim', 5, 1, { sample: '188.8 km' });
    text('speed_unit', '{{u:speedLc}}', 'p_unit', ...T(402.3, 280.7), 'dim', 5, 1, { sample: 'km/h' });
}
// --- 4 (middle, right): Waze's map in a round window; else BMW's directions while a route runs; else boost over oil pressure ---
const MAP = {};
{
    const c = T(882.5, 248.5), R = 110 * S, win = R - 8;
    MAP.c = c; MAP.r = win;
    dial({ id: 'map', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 1, hole: [c[0], c[1], win], toggle: 'mapUp' });
    const B = 'bar', P = { major: [24, 5.5], minor: [13, 2.6, 2], gap: 7, tail: 38 };
    dial({ id: 'press', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 1, toggle: '!mapOrNav',
        scales: [
            Object.assign({ hub: T(872.3, 217.3), from: -60, to: 64, steps: 4, per: 2, len: 103, signal: 'boost', min: 0, max: 1.4,
                labels: [{ at: 0, text: '0.0', font: 'p_mid' }, { at: 2, text: '0.7', font: 'p_mid' }, { at: 4, text: '1.4', font: 'p_mid' }] }, P),
            Object.assign({ hub: T(868.3, 289.3), from: 241, to: 123, steps: 6, per: 3, len: 102, signal: 'oilPress', min: 0, max: 6,
                labels: [{ at: 0, text: '0.0', font: 'p_mid' }, { at: 3, text: '3.0', font: 'p_mid' }, { at: 6, text: '6.0', font: 'p_mid' }] }, P),
        ],
        needle: { w: [7, 4.3], hub: 17.5, shadow: 2 } });
    icon('press_turbo', 'turbo', ...T(916, 219.3), 34, 34, 'dim', 5, 1, '!mapOrNav');
    text('press_bar', B, 'p_unit', ...T(917.7, 245), 'dim', 5, 1, { toggle: '!mapOrNav' });
    icon('press_oil', 'oilcan', ...T(916, 283), 52, 30, 'dim', 5, 1, '!mapOrNav');
    // BMW's directions (the nav widget: the turn's arrow, distance and street) on a plain face, the distance to the
    // destination under them. The nav widget stays up whatever the dial shows (see-through without a turn): it is what
    // sees the guidance start ("navUp"); on connection 3, as connection 1 is full
    const vx = 1372;                                   // the middle of what the rev counter leaves of the dial
    dial({ id: 'navf', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 3, toggle: 'navUp' });
    add({ id: 'nav', type: 'nav', class: 'content', z: 5, conn: 3, x: vx - 125, y: 318, w: 250, h: 95, color: 'fg', align: 'right' }, '!navDirections=off');
    text('navf_head', 'NAVIGATION', 'p_tiny', vx, 292, 'dim', 5, 3, { toggle: 'navUp' });
    text('navf_dest', '{{navDest}}', 'p_val', vx + 20, 460, 'fg', 5, 3, { align: 'right', sample: '1249', toggle: 'navUp' });
    text('navf_destU', '{{navDestU}}', 'p_unit', vx + 26, 465, 'dim', 5, 3, { align: 'left', sample: 'KM', toggle: 'navUp' });
    // the chequered flag beside DESTINATION, the two centred together
    const fw = 24, dw = textW('p_tiny', 'DESTINATION'), d0 = vx - (fw + 7 + dw) / 2;
    icon('navf_flag', 'flag', d0 + fw / 2, 493, fw, fw, 'fg', 5, 3, 'navUp');
    text('navf_destH', 'DESTINATION', 'p_tiny', d0 + fw + 7, 494, 'dim', 5, 3, { align: 'left', toggle: 'navUp' });
}
// --- 3 (front, middle): the rev counter 0 .. 8 x 1000 rpm, yellow a thousand below the redline, red from it, Hyper's LEDs round it ---
{
    const c = [960, 390], R = 152 * S, labels = [];
    for (let i = 0; i <= 8; i++) labels.push({ at: i * 5, text: String(i), font: 'p_tach' });
    dial({ id: 'tach', c, R, rim: 0.96, bezel: 6.4, gap: 24, line: 0.55, z: 7, conn: 2, groove: [0.52, 0.8, 6, 0.55], leds: { count: 54 },
        scales: [{ from: 240, to: 480, steps: 40, per: 5, major: [30, 8], minor: [18, 2.7, 6], gap: 13, len: 0.95 * R, tail: 57,
            measure: 'rpm', min: 0, max: 8000, red: 'redline', warn: 'redline-1000', labels }],
        needle: { w: [8.5, 4.8], hub: 27, shadow: 2.5 },
        fuel: { r: r1(0.967 * R), from: 210.6, to: 151.7 } });
    const P = (x, y) => [c[0] + (x - 634.2) * S, c[1] + (y - 236.5) * S];   // the photo's rev counter, about this one
    // the model badge where the photo has its lettering: our M emblem and the rest of the model ("440i")
    const [bx, by] = P(635, 186.7), mh = 21, mw = 76, rest = textW('p_badge', '440i'), all = mw + 6 + rest, x0 = bx - all / 2;
    add({ id: 'tach_m', type: 'stripe', class: 'content', z: 8, conn: 2, x: Math.round(x0), y: Math.round(by - mh / 2), w: mw, h: mh, letterM: true, withM: true });
    text('tach_badge', '{{badgeRest}}', 'p_badge', x0 + mw + 6, by, 'fg', 8, 2, { align: 'left', sample: '440i' });
    text('tach_unit', '1/min x1000', 'p_tiny', ...P(633.3, 205), 'dim', 8, 2);
    text('tach_speed', '{{speed}}', 'p_speed', ...P(633.3, 315), 'speedBlue', 8, 2, { sample: '288' });
    text('tach_kmh', '{{u:speedLc}}', 'p_unit', ...P(687, 330), 'dim', 8, 2, { align: 'left', sample: 'km/h' });
    text('tach_range', '{{range}}', 'p_val', ...P(628, 356), 'fg', 8, 2, { align: 'right', sample: '461' });
    text('tach_rangeU', '{{u:distLc}}', 'p_unit', ...P(632, 357.5), 'fg', 8, 2, { align: 'left', sample: 'km' });
    icon('tach_fuel', 'fuel', ...P(690, 356), 24, 26, 'fg', 8, 2);
}
// --- at the lower right the drive mode ---
text('info_mode', '{{mode}}', 'p_info', ...T(957.5, 398.5), 'fg', 10, 3, { sample: 'SPORT PLUS' });

const win = Math.round(MAP.r);
const out = {
    schemaVersion: 2,
    name: 'Five',
    packWaste: 8,
    theme: 'five',
    // Waze's map in dial 4's window: the middle square of its 1088 x 480 picture, under connection 1's layers
    hostMap: { conn: 1, x: Math.round(MAP.c[0]) - win, y: Math.round(MAP.c[1]) - win, w: 2 * win, h: 2 * win, src: [304, 0, 480, 480] },
    _about: 'Five round dials after a sports car\'s cluster, generated by tools/gen_five.js (edit that and run it): 1 oil and water ' +
        'temperature, 2 speed 0..300 km/h (0..200 mph), 3 the rev counter 0..8000 (yellow a thousand below the redline, red ' +
        'from it, Hyper\'s LEDs round it) with the M emblem and model, the speed in figures, the range and the fuel arc, 4 Waze\'s map ' +
        'in a round window (hostMap; "Show Waze map inside the theme" on and Waze on Cluster running), else BMW\'s directions while a ' +
        'route runs (navUp), else boost over oil pressure, ' +
        '5 the car from above showing AWD / RWD and the exhaust flap. Each dial is shaders.js rdial layers (the face drawn once, the needles), back ' +
        'to front: 1 and 5, 2 and 4, the rev counter. Temperatures read in C and pressures in bar in every units setting. Widget ' +
        'reference: shared/hud.js header.',
    widgets,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
console.log('five.json:', widgets.length, 'widgets; map window', out.hostMap);
