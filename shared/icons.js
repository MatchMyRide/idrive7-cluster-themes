'use strict';
/**
 * Small line icons, drawn here (no image files): straight RGBA for an image layer, w x h, in one colour.
 * Each icon is a distance function in a 0..1 box; coverage is anti-aliased over one pixel.
 *   gauge (engine), shock (chassis), wheel (steering), cog (gearbox), stack (the gear's shift program
 *   lines), therm (coolant), oilcan (oil), fuel (pump), tyre (a wheel seen from the side: ring, hub, tread notches),
 *   engine (the engine-block pictogram), drivetrain (two axles and the shaft from above), exhaust (twin tailpipes over the bumper line, BMW's flap symbol),
 *   turbo (the charger: housing, outlet, compressor wheel), coolant (a thermometer standing in waves), flag (the chequered
 *   finish flag: the destination).
 */
function seg(px, py, ax, ay, bx, by) {
    const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
    const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
    return Math.hypot(pax - bax * h, pay - bay * h);
}
const ring = (px, py, cx, cy, r) => Math.abs(Math.hypot(px - cx, py - cy) - r);
const disc = (px, py, cx, cy, r) => Math.hypot(px - cx, py - cy) - r;
function arc(px, py, cx, cy, r, a0, a1) {          // clockwise from 12 o'clock, radians, a0 < a1
    let a = Math.atan2(px - cx, -(py - cy)); if (a < a0) a += Math.PI * 2;
    if (a <= a1) return Math.abs(Math.hypot(px - cx, py - cy) - r);
    const e = (b) => Math.hypot(px - (cx + r * Math.sin(b)), py - (cy - r * Math.cos(b)));
    return Math.min(e(a0), e(a1));
}

/** Distance (in box units) from (x, y) to the icon's ink; < 0 or < stroke half-width = ink. */
const ICONS = {
    gauge: (x, y) => Math.min(arc(x, y, 0.5, 0.55, 0.36, -0.75 * Math.PI, 0.75 * Math.PI) - 0.045, seg(x, y, 0.5, 0.55, 0.7, 0.36) - 0.045, disc(x, y, 0.5, 0.55, 0.07)),
    shock: (x, y) => Math.min(seg(x, y, 0.24, 0.78, 0.5, 0.52) - 0.11, seg(x, y, 0.5, 0.52, 0.78, 0.24) - 0.035, seg(x, y, 0.14, 0.88, 0.2, 0.82) - 0.05, seg(x, y, 0.8, 0.22, 0.86, 0.16) - 0.05),
    wheel: (x, y) => Math.min(ring(x, y, 0.5, 0.5, 0.38) - 0.055, disc(x, y, 0.5, 0.55, 0.1), seg(x, y, 0.14, 0.5, 0.42, 0.55) - 0.05, seg(x, y, 0.58, 0.55, 0.86, 0.5) - 0.05, seg(x, y, 0.5, 0.62, 0.5, 0.86) - 0.05),
    cog: (x, y) => {
        let d = Math.min(ring(x, y, 0.5, 0.5, 0.27) - 0.06, ring(x, y, 0.5, 0.5, 0.1) - 0.04);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; d = Math.min(d, seg(x, y, 0.5 + 0.3 * Math.sin(a), 0.5 - 0.3 * Math.cos(a), 0.5 + 0.42 * Math.sin(a), 0.5 - 0.42 * Math.cos(a)) - 0.06); }
        return d;
    },
    stack: (x, y) => Math.min(seg(x, y, 0.1, 0.22, 0.62, 0.22) - 0.055, seg(x, y, 0.1, 0.5, 0.78, 0.5) - 0.06, seg(x, y, 0.1, 0.8, 0.92, 0.8) - 0.075),
    therm: (x, y) => Math.min(seg(x, y, 0.42, 0.14, 0.42, 0.6) - 0.07, disc(x, y, 0.42, 0.74, 0.14), seg(x, y, 0.6, 0.24, 0.76, 0.24) - 0.035, seg(x, y, 0.6, 0.4, 0.76, 0.4) - 0.035),
    fuel: (x, y) => Math.min(Math.max(Math.abs(x - 0.38) - 0.18, Math.abs(y - 0.55) - 0.33, -Math.max(Math.abs(x - 0.38) - 0.1, Math.abs(y - 0.36) - 0.08)), seg(x, y, 0.12, 0.9, 0.64, 0.9) - 0.04, seg(x, y, 0.56, 0.36, 0.76, 0.48) - 0.04, seg(x, y, 0.76, 0.48, 0.76, 0.78) - 0.04, seg(x, y, 0.76, 0.78, 0.66, 0.84) - 0.04),
    tyre: (x, y) => {
        let d = Math.min(ring(x, y, 0.5, 0.5, 0.4) - 0.075, ring(x, y, 0.5, 0.5, 0.17) - 0.04);
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; d = Math.min(d, seg(x, y, 0.5 + 0.42 * Math.sin(a), 0.5 - 0.42 * Math.cos(a), 0.5 + 0.49 * Math.sin(a), 0.5 - 0.49 * Math.cos(a)) - 0.04); }
        return d;
    },
    // engine: the engine-block pictogram - the block, the oil cap on top, intake left, exhaust right (Supercar)
    engine: (x, y) => Math.min(Math.abs(Math.max(Math.abs(x - 0.48) - 0.25, Math.abs(y - 0.58) - 0.2)) - 0.045,
        seg(x, y, 0.36, 0.22, 0.6, 0.22) - 0.05, seg(x, y, 0.48, 0.22, 0.48, 0.38) - 0.045,
        seg(x, y, 0.08, 0.58, 0.23, 0.58) - 0.045, seg(x, y, 0.08, 0.46, 0.08, 0.7) - 0.045,
        seg(x, y, 0.73, 0.54, 0.9, 0.54) - 0.045, seg(x, y, 0.9, 0.42, 0.9, 0.72) - 0.045),
    drivetrain: (x, y) => Math.min(seg(x, y, 0.12, 0.13, 0.12, 0.37) - 0.07, seg(x, y, 0.88, 0.13, 0.88, 0.37) - 0.07,
        seg(x, y, 0.12, 0.63, 0.12, 0.87) - 0.07, seg(x, y, 0.88, 0.63, 0.88, 0.87) - 0.07,
        seg(x, y, 0.12, 0.25, 0.88, 0.25) - 0.035, seg(x, y, 0.12, 0.75, 0.88, 0.75) - 0.035, seg(x, y, 0.5, 0.25, 0.5, 0.75) - 0.04),
    // exhaust: BMW's exhaust-flap button - the bumper's rounded cut-out with two round tailpipes in it
    exhaust: (x0, y0) => {
        const t = 0, x = 0.5 + (x0 - 0.5) * Math.cos(t) - (y0 - 0.5) * Math.sin(t), y = 0.5 + (x0 - 0.5) * Math.sin(t) + (y0 - 0.5) * Math.cos(t);
        // the cut-out: its top and sides only (a hood over the pipes), open below their middle
        const qx = Math.abs(x - 0.5) - 0.44 + 0.22, qy = Math.abs(y - 0.5) - 0.34 + 0.22;
        const frame = Math.max(Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.22) - 0.04, y - 0.66);
        const pipe = (cx) => Math.abs(Math.hypot((x - cx) / 0.14, (y - 0.6) / 0.16) - 1) * 0.14 - 0.045;
        return Math.min(frame, pipe(0.28), pipe(0.72));
    },
    // avg: the average sign (a circle struck through), for fonts without one
    avg: (x, y) => Math.min(ring(x, y, 0.5, 0.5, 0.3) - 0.075, seg(x, y, 0.16, 0.86, 0.84, 0.14) - 0.07),
    oilcan: (x, y) => Math.min(seg(x, y, 0.2, 0.62, 0.6, 0.62) - 0.12, seg(x, y, 0.6, 0.58, 0.9, 0.44) - 0.04, disc(x, y, 0.92, 0.66, 0.05), seg(x, y, 0.3, 0.46, 0.3, 0.34) - 0.035, seg(x, y, 0.22, 0.34, 0.38, 0.34) - 0.04),
    // turbo: the charger's housing, its outlet off the top to the right, the compressor wheel's six curved blades inside
    turbo: (x, y) => {
        let d = Math.min(ring(x, y, 0.45, 0.56, 0.34) - 0.05, seg(x, y, 0.45, 0.22, 0.88, 0.22) - 0.05,
            seg(x, y, 0.88, 0.22, 0.88, 0.4) - 0.05, disc(x, y, 0.45, 0.56, 0.06));
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3;
            d = Math.min(d, seg(x, y, 0.45 + 0.09 * Math.sin(a), 0.56 - 0.09 * Math.cos(a), 0.45 + 0.24 * Math.sin(a + 0.6), 0.56 - 0.24 * Math.cos(a + 0.6)) - 0.035);
        }
        return d;
    },
    // flag: the chequered finish flag on its pole (the destination): every other square inked, the rest kept by a thin frame
    flag: (x, y) => {
        const x0 = 0.26, x1 = 0.92, y0 = 0.1, y1 = 0.58, nx = 4, ny = 3, w = (x1 - x0) / nx, h = (y1 - y0) / ny;
        let d = Math.min(seg(x, y, 0.2, 0.08, 0.2, 0.94) - 0.055,                                         // the pole
            Math.abs(Math.max(Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2)) - 0.025);
        if (x > x0 && x < x1 && y > y0 && y < y1) {
            const i = Math.min(nx - 1, Math.floor((x - x0) / w)), j = Math.min(ny - 1, Math.floor((y - y0) / h));
            const inCell = Math.max(Math.abs(x - (x0 + (i + 0.5) * w)) - w / 2, Math.abs(y - (y0 + (j + 0.5) * h)) - h / 2);   // < 0 inside
            d = Math.min(d, (i + j) % 2 === 0 ? inCell : -inCell);
        }
        return d;
    },
    // coolant: the thermometer standing in two waves
    coolant: (x, y) => {
        const wave = (y0) => (x > 0.08 && x < 0.92 ? Math.abs(y - (y0 + 0.035 * Math.sin((x - 0.08) * Math.PI * 5))) - 0.035 : 1);
        return Math.min(seg(x, y, 0.5, 0.08, 0.5, 0.5) - 0.05, disc(x, y, 0.5, 0.56, 0.09), seg(x, y, 0.6, 0.18, 0.74, 0.18) - 0.03,
            seg(x, y, 0.6, 0.32, 0.74, 0.32) - 0.03, wave(0.76), wave(0.9));
    },
};

function paintIcon(name, w, h, color) {
    const f = ICONS[name], out = Buffer.alloc(w * h * 4, 0);
    if (!f) return out;
    const s = Math.min(w, h), ox = (w - s) / 2, oy = (h - s) / 2, aa = 1 / s;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const d = f((x + 0.5 - ox) / s, (y + 0.5 - oy) / s);
            const a = Math.max(0, Math.min(1, 0.5 - d / aa));
            if (a <= 0) continue;
            const o = (y * w + x) * 4;
            out[o] = color[0]; out[o + 1] = color[1]; out[o + 2] = color[2]; out[o + 3] = Math.round(a * (color[3] === undefined ? 255 : color[3]));
        }
    }
    return out;
}

module.exports = { paintIcon, ICONS };
