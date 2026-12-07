import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createRng } from '../../shared/util/Rng.js';

const OUT_DIR = path.resolve('client/public/assets/backgrounds');
fs.mkdirSync(OUT_DIR, { recursive: true });

const W = 1600;
const H = 900;

const COMMON_DEFS = `
    <filter id="softBlur" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="hazeBlur" x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="24"/>
    </filter>
    <radialGradient id="vignette" cx="50%" cy="46%" r="68%">
        <stop offset="0%" stop-color="#05080d" stop-opacity="0"/>
        <stop offset="68%" stop-color="#05080d" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#030509" stop-opacity="0.72"/>
    </radialGradient>
`;

function svgDoc(defs, layers, hazeColor) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
        ${COMMON_DEFS}
        ${defs}
        <linearGradient id="botMist" x1="0" y1="0.45" x2="0" y2="1">
            <stop offset="0%" stop-color="${hazeColor}" stop-opacity="0"/>
            <stop offset="65%" stop-color="${hazeColor}" stop-opacity="0.52"/>
            <stop offset="100%" stop-color="${hazeColor}" stop-opacity="0.96"/>
        </linearGradient>
    </defs>
    ${layers}
    <rect y="${H * 0.42}" width="${W}" height="${H * 0.58}" fill="url(#botMist)"/>
    <rect width="${W}" height="${H}" fill="url(#vignette)"/>
</svg>`;
}

function buildUrban() {
    const rng = createRng(101);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#070c14"/>
            <stop offset="48%" stop-color="#132132"/>
            <stop offset="82%" stop-color="#1d3042"/>
            <stop offset="100%" stop-color="#0d1520"/>
        </linearGradient>
        <radialGradient id="moon" cx="76%" cy="22%" r="28%">
            <stop offset="0%" stop-color="#7ca6c8" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#132132" stop-opacity="0"/>
        </radialGradient>
    `;
    const farB = [];
    const midB = [];
    const lights = [];
    for (let x = -20; x < W + 40;) {
        const bw = 54 + rng.next() * 78;
        const bh = 180 + rng.next() * 270;
        const top = 660 - bh;
        farB.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 240).toFixed(1)}" fill="#101c2a"/>`);
        if (rng.next() < 0.45) {
            const sw = bw * 0.52, sh = 18 + rng.next() * 34;
            farB.push(`<rect x="${(x + (bw - sw) * 0.5).toFixed(1)}" y="${(top - sh).toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" fill="#101c2a"/>`);
        }
        x += bw - 8;
    }
    for (let x = -15; x < W + 30;) {
        const bw = 48 + rng.next() * 88;
        const bh = 140 + rng.next() * 250;
        const top = 735 - bh;
        midB.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 200).toFixed(1)}" fill="#0b131d"/>`);
        if (rng.next() < 0.4) {
            const sp = 28 + rng.next() * 52;
            midB.push(`<rect x="${(x + bw * 0.5 - 1.5).toFixed(1)}" y="${(top - sp).toFixed(1)}" width="3" height="${sp.toFixed(1)}" fill="#0b131d"/>`);
            lights.push(`<circle cx="${(x + bw * 0.5).toFixed(1)}" cy="${(top - sp).toFixed(1)}" r="2.2" fill="#e85848" opacity="0.72"/>`);
        }
        for (let wy = top + 16; wy < 690; wy += 16) {
            for (let wx = x + 9; wx < x + bw - 10; wx += 11) {
                if (rng.next() > 0.14) continue;
                const warm = rng.next() < 0.68;
                const col = warm ? '#d8a25a' : '#7ebde0';
                const op = (0.18 + rng.next() * 0.34).toFixed(2);
                lights.push(`<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="4" height="5.5" fill="${col}" opacity="${op}"/>`);
            }
        }
        x += bw - 4;
    }
    const groundGrid = [];
    for (let i = 0; i < 42; i++) {
        const gx = rng.next() * W, gy = 710 + rng.next() * 170, gw = 40 + rng.next() * 110;
        groundGrid.push(`<line x1="${gx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${(gx + gw).toFixed(1)}" y2="${gy.toFixed(1)}" stroke="#35526b" stroke-width="1.4" opacity="0.28"/>`);
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <rect width="${W}" height="${H}" fill="url(#moon)"/>
        <g filter="url(#softBlur)" opacity="0.78">${farB.join('')}</g>
        <ellipse cx="800" cy="645" rx="760" ry="95" fill="#21384d" opacity="0.45" filter="url(#hazeBlur)"/>
        <g opacity="0.94">${midB.join('')}${lights.join('')}</g>
        <g>${groundGrid.join('')}</g>
    `, '#0c131d');
}

function buildIndustrial() {
    const rng = createRng(202);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0b0e12"/>
            <stop offset="52%" stop-color="#1a2128"/>
            <stop offset="86%" stop-color="#2a2d30"/>
            <stop offset="100%" stop-color="#111417"/>
        </linearGradient>
    `;
    const far = [], mid = [], glow = [];
    for (let x = -20; x < W + 40;) {
        const bw = 70 + rng.next() * 110;
        const bh = 120 + rng.next() * 150;
        const top = 670 - bh;
        far.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 250).toFixed(1)}" fill="#161b20"/>`);
        if (rng.next() < 0.55) {
            const sx = x + bw * (0.25 + rng.next() * 0.5), sh = 110 + rng.next() * 130;
            far.push(`<rect x="${sx.toFixed(1)}" y="${(top - sh).toFixed(1)}" width="11" height="${(sh + 30).toFixed(1)}" fill="#161b20"/>`);
            far.push(`<ellipse cx="${(sx - 25).toFixed(1)}" cy="${(top - sh - 18).toFixed(1)}" rx="54" ry="18" fill="#283038" opacity="0.42" filter="url(#softBlur)"/>`);
        }
        x += bw - 10;
    }
    for (let x = 0; x < W + 40;) {
        const bw = 85 + rng.next() * 120;
        const bh = 95 + rng.next() * 140;
        const top = 735 - bh;
        mid.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 200).toFixed(1)}" fill="#0e1216"/>`);
        if (rng.next() < 0.45) {
            const cx = x + bw * 0.3;
            mid.push(`<path d="M${cx.toFixed(1)} ${top + 20} V${top - 135} H${cx + 120}" stroke="#0e1216" stroke-width="6" fill="none"/>`);
            glow.push(`<circle cx="${(cx + 115).toFixed(1)}" cy="${(top - 135).toFixed(1)}" r="2.6" fill="#ff543c" opacity="0.72"/>`);
        }
        for (let k = 0; k < 4; k++) {
            const lx = x + 16 + rng.next() * (bw - 32), ly = top + 20 + rng.next() * 55;
            glow.push(`<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.5" fill="#e59c46" opacity="0.45"/>`);
            glow.push(`<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="16" fill="#e59c46" opacity="0.06" filter="url(#softBlur)"/>`);
        }
        x += bw + 8;
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <ellipse cx="420" cy="560" rx="460" ry="110" fill="#463423" opacity="0.28" filter="url(#hazeBlur)"/>
        <g filter="url(#softBlur)" opacity="0.82">${far.join('')}</g>
        <g>${mid.join('')}${glow.join('')}</g>
    `, '#101418');
}

function buildSuburb() {
    const rng = createRng(303);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#111b28"/>
            <stop offset="50%" stop-color="#283c4c"/>
            <stop offset="82%" stop-color="#4e5964"/>
            <stop offset="100%" stop-color="#1a2420"/>
        </linearGradient>
    `;
    const hill1 = ['M0 900'];
    const hill2 = ['M0 900'];
    for (let x = 0; x <= W; x += 64) {
        const y1 = 505 + Math.sin(x * 0.004 + 0.6) * 58 + Math.cos(x * 0.011) * 24;
        const y2 = 595 + Math.sin(x * 0.005 + 2.4) * 44 + Math.cos(x * 0.015) * 18;
        hill1.push(`L${x} ${y1.toFixed(1)}`);
        hill2.push(`L${x} ${y2.toFixed(1)}`);
    }
    hill1.push(`L${W} 900 Z`);
    hill2.push(`L${W} 900 Z`);
    const trees = [], lights = [];
    for (let x = 10; x < W; x += 18 + rng.next() * 22) {
        const baseY = 630 + Math.sin(x * 0.005 + 2.4) * 30;
        const th = 22 + rng.next() * 34;
        trees.push(`<path d="M${x.toFixed(1)} ${baseY.toFixed(1)} L${(x + 8).toFixed(1)} ${(baseY - th).toFixed(1)} L${(x + 16).toFixed(1)} ${baseY.toFixed(1)} Z" fill="#131c18"/>`);
    }
    for (let i = 0; i < 48; i++) {
        const lx = rng.next() * W, ly = 640 + rng.next() * 90;
        lights.push(`<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2" fill="#ffd282" opacity="0.38"/>`);
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <path d="${hill1.join(' ')}" fill="#223037" filter="url(#softBlur)" opacity="0.82"/>
        <ellipse cx="800" cy="600" rx="820" ry="70" fill="#465856" opacity="0.35" filter="url(#hazeBlur)"/>
        <path d="${hill2.join(' ')}" fill="#17221d"/>
        <g>${trees.join('')}${lights.join('')}</g>
    `, '#17211d');
}

function buildWaterfront() {
    const rng = createRng(404);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#07121b"/>
            <stop offset="48%" stop-color="#122b3b"/>
            <stop offset="68%" stop-color="#1d3c4d"/>
            <stop offset="100%" stop-color="#0b1b26"/>
        </linearGradient>
    `;
    const farShore = ['M0 540'];
    for (let x = 0; x <= W; x += 48) {
        farShore.push(`L${x} ${(520 - rng.next() * 24).toFixed(1)}`);
    }
    farShore.push(`L${W} 540 Z`);
    const cranes = [], shimmer = [];
    for (let x = 90; x < W - 90; x += 155 + rng.next() * 125) {
        const yBase = 540, ch = 125 + rng.next() * 95;
        cranes.push(`<path d="M${x} ${yBase} L${x + 14} ${yBase - ch} L${x + 28} ${yBase} M${x - 45} ${yBase - ch + 22} L${x + 92} ${yBase - ch + 6} M${x + 14} ${yBase - ch + 18} L${x + 65} ${yBase - ch + 6}" stroke="#0b1923" stroke-width="4.5" fill="none"/>`);
        cranes.push(`<rect x="${(x - 24).toFixed(1)}" y="${(yBase - 34).toFixed(1)}" width="${(70 + rng.next() * 48).toFixed(1)}" height="36" fill="#0d1e2a"/>`);
        shimmer.push(`<circle cx="${x + 90}" cy="${yBase - ch + 6}" r="2.6" fill="#ff5a44" opacity="0.72"/>`);
        shimmer.push(`<circle cx="${x + 22}" cy="${yBase - 18}" r="2.2" fill="#ffbe6b" opacity="0.55"/>`);
        for (let sy = 560; sy < 870; sy += 18) {
            const sw = 18 + rng.next() * 48;
            shimmer.push(`<rect x="${(x + 10 + (rng.next() - 0.5) * 44).toFixed(1)}" y="${sy}" width="${sw.toFixed(1)}" height="2" fill="#e6b05c" opacity="0.22"/>`);
        }
    }
    for (let i = 0; i < 80; i++) {
        const sx = rng.next() * W, sy = 550 + rng.next() * 330, sw = 24 + rng.next() * 95;
        shimmer.push(`<rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="1.6" fill="#599fb8" opacity="0.22"/>`);
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <path d="${farShore.join(' ')}" fill="#0e202b"/>
        <rect y="538" width="${W}" height="362" fill="#0c1f2b" opacity="0.82"/>
        <g filter="url(#softBlur)" opacity="0.85">${cranes.join('')}</g>
        <ellipse cx="800" cy="542" rx="820" ry="62" fill="#23485c" opacity="0.38" filter="url(#hazeBlur)"/>
        <g>${shimmer.join('')}</g>
    `, '#0d1d27');
}

function buildAlpine() {
    const rng = createRng(505);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#101a26"/>
            <stop offset="48%" stop-color="#273e53"/>
            <stop offset="80%" stop-color="#486178"/>
            <stop offset="100%" stop-color="#1e2b36"/>
        </linearGradient>
    `;
    const farPeaks = ['M0 900'], snowFaces = [], midPeaks = ['M0 900'];
    let x = -40;
    while (x <= W + 60) {
        const w = 220 + rng.next() * 190;
        const sh1 = 380 + rng.next() * 55;
        const peakY = 235 + rng.next() * 125;
        const sh2 = 395 + rng.next() * 75;
        const peakX = x + w * (0.42 + rng.next() * 0.16);
        const endY = 450 + rng.next() * 65;
        farPeaks.push(`L${x.toFixed(1)} ${endY.toFixed(1)} L${(x + w * 0.24).toFixed(1)} ${sh1.toFixed(1)} L${peakX.toFixed(1)} ${peakY.toFixed(1)} L${(x + w * 0.72).toFixed(1)} ${sh2.toFixed(1)}`);
        snowFaces.push(`<polygon points="${peakX.toFixed(1)},${peakY.toFixed(1)} ${(x + w * 0.72).toFixed(1)},${sh2.toFixed(1)} ${(peakX + 26).toFixed(1)},${(sh2 + 28).toFixed(1)}" fill="#69859c" opacity="0.26"/>`);
        x += w * 0.85;
    }
    farPeaks.push(`L${W + 80} 900 Z`);
    x = -30;
    while (x <= W + 60) {
        const w = 180 + rng.next() * 170;
        const peakY = 415 + rng.next() * 85;
        const sh = 500 + rng.next() * 55;
        const endY = 570 + rng.next() * 55;
        midPeaks.push(`L${x.toFixed(1)} ${endY.toFixed(1)} L${(x + w * 0.35).toFixed(1)} ${sh.toFixed(1)} L${(x + w * 0.55).toFixed(1)} ${peakY.toFixed(1)} L${(x + w * 0.82).toFixed(1)} ${(sh + 12).toFixed(1)}`);
        x += w * 0.82;
    }
    midPeaks.push(`L${W + 80} 900 Z`);
    const pines = [];
    for (let px = 8; px < W; px += 14 + rng.next() * 18) {
        const by = 665 + Math.sin(px * 0.009) * 24, h = 24 + rng.next() * 34;
        pines.push(`<path d="M${px.toFixed(1)} ${by.toFixed(1)} L${(px + 6).toFixed(1)} ${(by - h).toFixed(1)} L${(px + 12).toFixed(1)} ${by.toFixed(1)} Z" fill="#17242e"/>`);
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <path d="${farPeaks.join(' ')}" fill="#324a5e" filter="url(#softBlur)" opacity="0.88"/>
        <g filter="url(#softBlur)">${snowFaces.join('')}</g>
        <ellipse cx="800" cy="545" rx="840" ry="74" fill="#637e93" opacity="0.32" filter="url(#hazeBlur)"/>
        <path d="${midPeaks.join(' ')}" fill="#1f303d" filter="url(#softBlur)"/>
        <g>${pines.join('')}</g>
    `, '#22303c');
}

function buildHistoric() {
    const rng = createRng(606);
    const defs = `
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#14131d"/>
            <stop offset="50%" stop-color="#2c2735"/>
            <stop offset="82%" stop-color="#483a3e"/>
            <stop offset="100%" stop-color="#1c191d"/>
        </linearGradient>
    `;
    const roofs = [], lights = [];
    for (let x = -20; x < W + 40;) {
        const bw = 46 + rng.next() * 58;
        const bh = 95 + rng.next() * 125;
        const top = 695 - bh;
        const gh = 28 + rng.next() * 32;
        roofs.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 240).toFixed(1)}" fill="#1b181d"/>`);
        roofs.push(`<polygon points="${(x - 3).toFixed(1)},${top.toFixed(1)} ${(x + bw * 0.5).toFixed(1)},${(top - gh).toFixed(1)} ${(x + bw + 3).toFixed(1)},${top.toFixed(1)}" fill="#1b181d"/>`);
        if (rng.next() < 0.16) {
            const spire = 70 + rng.next() * 45;
            roofs.push(`<polygon points="${(x + bw * 0.35).toFixed(1)},${top.toFixed(1)} ${(x + bw * 0.5).toFixed(1)},${(top - spire).toFixed(1)} ${(x + bw * 0.65).toFixed(1)},${top.toFixed(1)}" fill="#161419"/>`);
        }
        for (let wy = top + 18; wy < 690; wy += 24) {
            for (let wx = x + 10; wx < x + bw - 12; wx += 16) {
                if (rng.next() > 0.22) continue;
                lights.push(`<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="5" height="8" fill="#ffb864" opacity="0.34"/>`);
            }
        }
        x += bw - 4;
    }
    return svgDoc(defs, `
        <rect width="${W}" height="${H}" fill="url(#sky)"/>
        <ellipse cx="800" cy="610" rx="760" ry="95" fill="#5e433a" opacity="0.28" filter="url(#hazeBlur)"/>
        <g filter="url(#softBlur)" opacity="0.88">${roofs.join('')}</g>
        <g>${lights.join('')}</g>
    `, '#19161b');
}

async function run() {
    const generators = {
        urban: buildUrban,
        industrial: buildIndustrial,
        suburb: buildSuburb,
        waterfront: buildWaterfront,
        alpine: buildAlpine,
        historic: buildHistoric
    };

    for (const [name, fn] of Object.entries(generators)) {
        const svg = fn();
        const out = path.join(OUT_DIR, `${name}.webp`);
        await sharp(Buffer.from(svg))
            .resize(W, H)
            .webp({ quality: 84 })
            .toFile(out);
        console.log('wrote', out);
    }

    const undergroundSrc = '/Users/lx/.gemini/antigravity/brain/17e07416-9185-4690-8fe4-751fae2e26b9/underground_sewer_metro_backdrop_1796613716996.jpg';
    const undergroundOut = path.join(OUT_DIR, 'underground.webp');
    if (fs.existsSync(undergroundSrc)) {
        await sharp(undergroundSrc)
            .resize(W, H, { fit: 'cover' })
            .webp({ quality: 84 })
            .toFile(undergroundOut);
        console.log('converted', undergroundOut);
    }
}

run().catch(err => {
    console.error(err);
    process.exit(1);
});
