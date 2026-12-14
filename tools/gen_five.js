#!/usr/bin/env node
'use strict';
/**
 * Writes apps/cluster_themes/hud/layouts/five.json, the Five theme: five round dials after a sports car's cluster
 * (boost, speed, the rev counter, oil pressure over oil temperature, coolant), measured off a photo of one.
 *
 *   node tools/gen_five.js
 *
 * Every place and size below is the photo's (1206 x 424, the rev counter's centre at 634.2, 236.5), turned into
 * the panel's pixels by T(): x 1.592 about the rev counter, which lands at (960, 380) - its top clear of the driver
 * camera's notch, its bottom above BMW's strip. The dials are shaders.js rdial layers (a still face drawn once and a
 * light needle layer); the figures are text widgets placed along each scale from the baked fonts' metrics.
 * Draw order, back to front: the outer dials (boost, coolant), the middle ones (speed, oil), the rev counter.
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
    p_val: 29 * 0.77 + 2, p_info: 18 * 0.77 + 2, p_infoU: 21 * 0.72, p_info2: 25 * 0.77 + 2, p_unit: 18 * 0.72, p_tiny: 14 * 0.72, p_badge: 29 * 0.73 };
const fontCache = {};
function font(name) {
    if (!fontCache[name]) fontCache[name] = JSON.parse(fs.readFileSync(path.join(FONTS, name + '.json'), 'utf8'));
    return fontCache[name];
}
const textW = (name, s) => [...s].reduce((a, ch) => a + ((font(name).glyphs[ch] || font(name).glyphs['0'] || { advance: 0 }).advance), 0);

const widgets = [];
const add = (w) => { widgets.push(w); return w; };
/** A text whose ink is centred on (cx, cy) in panel px ("sample" sizes it: the widest text the token gives). */
function text(id, s, fontName, cx, cy, color, z, conn, o) {
    const f = font(fontName), sample = (o && o.sample) || s, tw = textW(fontName, sample) + 8;
    const align = (o && o.align) || 'center';
    const x = align === 'left' ? cx : align === 'right' ? cx - tw : cx - tw / 2;
    return add(Object.assign({ id, type: 'text', class: 'content', z, conn, x: Math.round(x), y: Math.round(cy + INK[fontName] / 2 - f.baseline),
        w: Math.round(tw), h: f.cellHeight, text: s, font: fontName, color, align }, (o && o.extra) || {}));
}
function icon(id, name, cx, cy, w, h, color, z, conn) {
    return add({ id, type: 'icon', icon: name, class: 'content', z, conn, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, color });
}

/** The distance from hub h along angle a (degrees clockwise from 12) to the circle (c, rim). */
function rimAt(h, a, c, rim) {
    const d = [Math.sin(a * Math.PI / 180), -Math.cos(a * Math.PI / 180)], hc = [h[0] - c[0], h[1] - c[1]];
    const b = d[0] * hc[0] + d[1] * hc[1], cc = hc[0] * hc[0] + hc[1] * hc[1] - rim * rim;
    return -b + Math.sqrt(b * b - cc);
}

/**
 * One dial: its face (part 1) and needle (part 2) layers, and the figures of its scales. d: { id, c, R (panel px),
 * bezel, gap, line, rim (x R), scales: [{ hub, from, to, steps, per, major [len, w], minor [len, w, inset], labels:
 * [{ at (step), text, font, sample }], gap (label to tick px), len, tail, ... }], needle {...}, z, conn }.
 */
function dial(d) {
    const c = d.c, R = d.R, rim = d.rim * R, pad = d.gap + 3;
    const box = [c[0] - R - pad, c[1] - R - pad, 2 * (R + pad), 2 * (R + pad)].map(Math.round);
    const scales = d.scales.map((s) => {
        const o = { hub: (s.hub || c).map(r1), from: s.from, to: s.to, steps: s.steps, per: s.per, major: s.major.map(r1), minor: s.minor.map(r1),
            len: r1(s.len), tail: r1(s.tail) };
        ['red', 'marks', 'measure', 'signal', 'min', 'max', 'speedScale'].forEach((k) => { if (s[k] !== undefined) o[k] = s[k]; });
        return o;
    });
    const face = { id: d.id, type: 'rdial', part: 1, class: 'content', z: d.z, conn: d.conn, x: box[0], y: box[1], w: box[2], h: box[3],
        c: c.map(r1), R: r1(R), bezel: [d.bezel, d.gap, d.line], rim: r1(rim), scales };
    if (d.cut) face.cut = d.cut.map(r1);
    if (d.groove) face.groove = d.groove;
    add(face);
    // the needle layer: round the hubs, as far as the longest needle and its shadow reach
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    scales.forEach((s) => {
        const reach = Math.max(s.len, s.tail) + 12;
        x0 = Math.min(x0, s.hub[0] - reach); y0 = Math.min(y0, s.hub[1] - reach); x1 = Math.max(x1, s.hub[0] + reach); y1 = Math.max(y1, s.hub[1] + reach);
    });
    if (d.fuel) { x0 = Math.min(x0, c[0] - d.fuel.r - 8); x1 = Math.max(x1, c[0] + d.fuel.r + 8); y1 = Math.max(y1, c[1] + d.fuel.r + 8); }
    const nb = [Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0)];
    const needle = { id: d.id + '_n', type: 'rdial', part: 2, class: 'content', z: d.z + 2, conn: d.conn, x: nb[0], y: nb[1], w: nb[2], h: nb[3],
        c: c.map(r1), R: r1(R), scales, needle: d.needle };
    if (d.fuel) needle.fuel = d.fuel;
    add(needle);
    // the figures: each label's box just inside its tick, gap px clear of the tick's inner end
    d.scales.forEach((s, si) => {
        const hub = s.hub || c;
        (s.labels || []).forEach((L, li) => {
            const a = s.from + (s.to - s.from) * L.at / s.steps + (L.nudge || 0), rad = a * Math.PI / 180, dir = [Math.sin(rad), -Math.cos(rad)];
            const e = rimAt(hub, a, c, rim) - s.major[0] - s.gap;
            const tw = textW(L.font, L.sample || L.text), th = INK[L.font];
            const proj = Math.abs(dir[0]) * tw / 2 + Math.abs(dir[1]) * th / 2;
            const p = [hub[0] + dir[0] * (e - proj), hub[1] + dir[1] * (e - proj)];
            text(d.id + '_l' + si + '_' + li, L.text, L.font, p[0], p[1], 'fg', d.z + 1, d.conn, { sample: L.sample });
        });
    });
}

// --- the backdrop ---
add({ id: 'bg', type: 'fill', class: 'content', z: 0, conn: 0, x: 0, y: 0, w: 1920, h: 660, color: 'bg' });

// --- boost (back, left): 0 .. 1.4 bar up the left side ---
{
    const c = T(240, 266), R = 97 * S;
    dial({ id: 'boost', c, R, rim: 0.92, bezel: 8, gap: 5, line: 0.3, z: 1, conn: 0,
        scales: [{ from: 227, to: 313, steps: 4, per: 2, major: [25, 7], minor: [15, 2.8, 2], gap: 9, len: 0.875 * R, tail: 36,
            signal: 'boost', min: 0, max: 1.4,
            labels: [{ at: 0, text: '0.0', font: 'p_big' }, { at: 2, text: '0.7', font: 'p_big' }, { at: 4, text: '1.4', font: 'p_big' }] }],
        needle: { w: [7.2, 4.5], hub: 20.7, shadow: 2 } });
    icon('boost_icon', 'turbo', ...T(240, 224), 44, 44, 'dim', 2, 0);
    text('boost_unit', 'bar', 'p_unit', ...T(238.3, 302.3), 'dim', 2, 0);
}
// --- coolant (back, right): 60 .. 120 C down the right side, blue and red end marks ---
{
    const c = T(1036.5, 283), R = 92.5 * S, hub = T(1031.7, 282.7);
    dial({ id: 'cool', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 1, conn: 0,
        scales: [{ hub, from: 137, to: 51, steps: 4, per: 2, major: [24, 6.4], minor: [14, 2.6, 2], gap: 12, len: 133, tail: 34,
            signal: 'coolant', min: 60, max: 120, marks: [true, true],
            labels: [{ at: 0, text: '60', font: 'p_mid' }, { at: 2, text: '90', font: 'p_mid' }, { at: 4, text: '120', font: 'p_mid' }] }],
        needle: { w: [7, 4.3], hub: 17.5, shadow: 2 } });
    icon('cool_icon', 'coolant', ...T(1033.3, 246.7), 34, 34, 'dim', 2, 0);
    text('cool_unit', '°C', 'p_unit', ...T(1030, 323.3), 'dim', 2, 0);
}
// --- speed (middle, left): 0 .. 360 km/h (0 .. 240 mph) from the bottom round to the upper right; a notch at its lower right ---
{
    const c = T(395.5, 239.5), R = 115 * S, labels = [];
    for (let i = 1; i <= 12; i++) {
        // the small figures beside the top's big one sit a little further round, clear of it (as the photo's 270 and 330)
        labels.push({ at: i * 3, text: '{{dial:speed:' + i + ':360:12:240:12}}', font: i % 2 ? 'p_small' : 'p_big', sample: String(i * 30), nudge: i === 9 ? -6 : i === 11 ? 6 : 0 });
    }
    dial({ id: 'speed', c, R, rim: 0.92, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 1,
        cut: [(413.3 - 395.5) * S, (343.3 - 239.5) * S, (446.7 - 395.5) * S, (283.3 - 239.5) * S],
        scales: [{ from: 179.5, to: 399, steps: 36, per: 3, major: [24, 6.5], minor: [13, 2.8, 2], gap: 8, len: 0.88 * R, tail: 43,
            measure: 'speed', max: 360, speedScale: { metric: 360, us: 240 }, labels }],
        needle: { w: [8, 4.8], hub: 20.7, shadow: 2 } });
    text('speed_trip', '{{tripKm}} {{u:distLc}}', 'p_unit', ...T(399.3, 201.7), 'dim', 5, 1, { sample: '188.8 km' });
    text('speed_unit', '{{u:speedLc}}', 'p_unit', ...T(402.3, 280.7), 'dim', 5, 1, { sample: 'km/h' });
}
// --- oil (middle, right): pressure 0 .. 6 bar over the top, temperature 50 .. 150 C round the bottom ---
{
    const c = T(882.5, 248.5), R = 110 * S;
    dial({ id: 'oil', c, R, rim: 0.93, bezel: 8, gap: 5, line: 0.3, z: 4, conn: 1,
        scales: [
            { hub: T(872.3, 217.3), from: -60, to: 64, steps: 6, per: 3, major: [24, 5.5], minor: [13, 2.6, 2], gap: 7, len: 103, tail: 38,
                signal: 'oilPress', min: 0, max: 6,
                labels: [{ at: 0, text: '0.0', font: 'p_mid' }, { at: 3, text: '3.0', font: 'p_mid' }, { at: 6, text: '6.0', font: 'p_mid' }] },
            { hub: T(868.3, 289.3), from: 241, to: 123, steps: 4, per: 2, major: [24, 5.5], minor: [13, 2.6, 2], gap: 7, len: 102, tail: 38,
                signal: 'oil', min: 50, max: 150, marks: [true, true],
                labels: [{ at: 0, text: '50', font: 'p_mid' }, { at: 2, text: '100', font: 'p_mid' }, { at: 4, text: '150', font: 'p_mid' }] },
        ],
        needle: { w: [7, 4.3], hub: 17.5, shadow: 2 } });
    text('oil_bar', 'bar', 'p_unit', ...T(917.7, 219.3), 'dim', 5, 1);
    icon('oil_icon', 'oilcan', ...T(916, 252.7), 58, 34, 'dim', 5, 1);
    text('oil_unit', '°C', 'p_unit', ...T(914, 290.7), 'dim', 5, 1);
}
// --- the rev counter (front, middle): 0 .. 8 x 1000 rpm, red from the redline, grooves round the figures ---
{
    const c = T(634.2, 236.5), R = 152 * S, labels = [];
    for (let i = 0; i <= 8; i++) labels.push({ at: i * 5, text: String(i), font: 'p_tach' });
    dial({ id: 'tach', c, R, rim: 0.96, bezel: 6.4, gap: 6, line: 0.55, z: 7, conn: 2, groove: [0.52, 0.8, 6, 0.55],
        scales: [{ from: 240, to: 480, steps: 40, per: 5, major: [30, 8], minor: [18, 2.7, 6], gap: 13, len: 0.95 * R, tail: 57,
            measure: 'rpm', min: 0, max: 8000, red: 'redline', labels }],
        needle: { w: [8.5, 4.8], hub: 27, shadow: 2.5 },
        fuel: { r: r1(0.967 * R), from: 210.6, to: 151.7 } });
    // the model badge where the photo has its lettering: our M emblem and the rest of the model ("440i")
    const [bx, by] = T(635, 186.7), mh = 21, mw = 76, rest = textW('p_badge', '440i'), all = mw + 6 + rest, x0 = bx - all / 2;
    add({ id: 'tach_m', type: 'stripe', class: 'content', z: 8, conn: 2, x: Math.round(x0), y: Math.round(by - mh / 2), w: mw, h: mh, letterM: true, withM: true });
    text('tach_badge', '{{badgeRest}}', 'p_badge', x0 + mw + 6, by, 'fg', 8, 2, { align: 'left', sample: '440i' });
    text('tach_unit', '1/min x1000', 'p_tiny', ...T(633.3, 205), 'dim', 8, 2);
    text('tach_speed', '{{speed}}', 'p_speed', ...T(633.3, 315), 'fg', 8, 2, { sample: '288' });
    text('tach_kmh', '{{u:speedLc}}', 'p_unit', ...T(681.9, 330), 'dim', 8, 2, { align: 'left', sample: 'km/h' });
    text('tach_range', '{{range}}', 'p_val', ...T(628, 356), 'fg', 8, 2, { align: 'right', sample: '461' });
    text('tach_rangeU', '{{u:distLc}}', 'p_unit', ...T(632, 357.5), 'fg', 8, 2, { align: 'left', sample: 'km' });
    icon('tach_fuel', 'fuel', ...T(690, 356), 24, 26, 'fg', 8, 2);
}
// --- below the left dials: outside temperature and the time, the trip; at the lower right the drive mode ---
text('info_temp', '{{outside}}', 'p_info', 398, 581, 'fg', 10, 3, { align: 'right', sample: '-27' });
text('info_deg', '{{u:temp}}', 'p_infoU', 399, 581, 'fg', 10, 3, { align: 'left', sample: '°C' });
text('info_time', '{{time}}', 'p_info', 436, 581, 'fg', 10, 3, { align: 'left', sample: '15:41' });
text('info_trip', '{{tripKm}} {{u:distLc}}', 'p_info2', 432, 608, 'fg', 10, 3, { sample: '188.8 km' });
text('info_mode', '{{mode}}', 'p_info', ...T(957.5, 398.5), 'fg', 10, 3, { sample: 'SPORT PLUS' });

const out = {
    schemaVersion: 2,
    name: 'Five',
    packWaste: 8,
    theme: 'five',
    _about: 'Five round dials after a sports car\'s cluster, generated by tools/gen_five.js (edit that and run it): boost 0..1.4 bar, ' +
        'speed 0..360 km/h (0..240 mph) with the notch at its lower right, the rev counter 0..8000 (red from the redline) with the ' +
        'M emblem and model in it, the speed in figures, the range and the fuel arc, oil pressure over oil temperature, coolant. ' +
        'Each dial is two shaders.js rdial layers (the face drawn once, the needles), back to front: boost and coolant, speed and ' +
        'oil, the rev counter. Oil and coolant read in C and bar in every units setting. Widget reference: shared/hud.js header.',
    widgets,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n');
console.log('five.json:', widgets.length, 'widgets');
