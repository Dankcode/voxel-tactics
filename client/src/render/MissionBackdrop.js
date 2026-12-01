// Low-memory 2D horizon backdrop beyond the playable grid: one theme-matched 2D ground apron plane and four
// inward-facing 2D silhouette skyline cards (no improvised 3D houses). Visual only; never participates in cover or nav.
import * as THREE from 'three';
import { createRng, hashString } from '../../../shared/util/Rng.js';

const BACKDROP_PALETTE = {
    downtown: { ground: '#1a2028', groundGrid: '#28323e', groundAccent: '#364454', road: '#222830', skyFar: '#1b2430', skyNear: '#0e141c', haze: '#19222e', winWarm: '#ffbe66', winCool: '#8fd2ff', winRed: '#ff483b', style: 'urban', height: 28 },
    industrial: { ground: '#1c2024', groundGrid: '#2a3036', groundAccent: '#3c4248', road: '#24292e', skyFar: '#22282f', skyNear: '#101418', haze: '#1e242a', winWarm: '#ffa848', winCool: '#9ab8cc', winRed: '#ff4433', style: 'industrial', height: 24 },
    prison: { ground: '#171c22', groundGrid: '#242b34', groundAccent: '#323a44', road: '#1f242a', skyFar: '#19202a', skyNear: '#0c1016', haze: '#161c26', winWarm: '#ffb45c', winCool: '#88c6f0', winRed: '#ff362b', style: 'industrial', height: 24 },
    harbor: { ground: '#142633', groundGrid: '#1d3647', groundAccent: '#2b4b5e', road: '#232a30', skyFar: '#1b2c3a', skyNear: '#0d161f', haze: '#152532', winWarm: '#ffc26e', winCool: '#7ed0e8', winRed: '#ff483b', style: 'harbor', height: 25 },
    winter_outpost: { ground: '#596a7a', groundGrid: '#758899', groundAccent: '#9cb0c2', road: '#2e363e', skyFar: '#394959', skyNear: '#1a2430', haze: '#455768', winWarm: '#ffd280', winCool: '#b8e0ff', winRed: '#ff4438', style: 'alpine', height: 30 },
    old_quarter: { ground: '#2a2826', groundGrid: '#3a3632', groundAccent: '#4f4840', road: '#302e2c', skyFar: '#2b2829', skyNear: '#151418', haze: '#242226', winWarm: '#ffcb7a', winCool: '#b4cce0', winRed: '#e8523f', style: 'historic', height: 22 },
    highrise_corridors: { ground: '#181e26', groundGrid: '#25303d', groundAccent: '#354556', road: '#20262e', skyFar: '#1b2533', skyNear: '#0c1119', haze: '#16202d', winWarm: '#ffc472', winCool: '#8ad4ff', winRed: '#ff4238', style: 'highrise', height: 34 },
    highrise_plaza: { ground: '#192029', groundGrid: '#263240', groundAccent: '#36475a', road: '#21272f', skyFar: '#1d2736', skyNear: '#0d131b', haze: '#172230', winWarm: '#ffc676', winCool: '#92daff', winRed: '#ff453a', style: 'highrise', height: 34 },
    highway_overpass: { ground: '#1d2126', groundGrid: '#2b3138', groundAccent: '#3d454f', road: '#23282e', skyFar: '#202730', skyNear: '#0f1319', haze: '#1b212a', winWarm: '#ffba5e', winCool: '#9cc8e6', winRed: '#ff4438', style: 'overpass', height: 27 },
    highway_viaduct: { ground: '#1a2126', groundGrid: '#28323a', groundAccent: '#39454e', road: '#24292e', skyFar: '#1f2830', skyNear: '#0f1419', haze: '#1a232b', winWarm: '#ffb352', winCool: '#94bfd4', winRed: '#ff4538', style: 'industrial', height: 26 },
    metro_line: { ground: '#192028', groundGrid: '#27313d', groundAccent: '#384654', road: '#21272e', skyFar: '#1d2633', skyNear: '#0e131b', haze: '#18212d', winWarm: '#ffc370', winCool: '#8fd6ff', winRed: '#ff4438', style: 'urban', height: 30 },
    arid_compound: { ground: '#4a3e30', groundGrid: '#5c4d3b', groundAccent: '#736049', road: '#3c3329', skyFar: '#40342b', skyNear: '#1f1814', haze: '#3b3027', winWarm: '#ffb864', winCool: '#d6c29e', winRed: '#ff523b', style: 'desert', height: 23 },
    suburb: { ground: '#212b22', groundGrid: '#2c3a2e', groundAccent: '#3d4d3e', road: '#252b30', skyFar: '#222b30', skyNear: '#11161a', haze: '#1b2326', winWarm: '#ffd085', winCool: '#a4c4d8', winRed: '#e8523f', style: 'historic', height: 19 },
    canal_district: { ground: '#162731', groundGrid: '#203744', groundAccent: '#2f4b5a', road: '#262d32', skyFar: '#1c2b35', skyNear: '#0d151b', haze: '#17252e', winWarm: '#ffca78', winCool: '#8ac8dc', winRed: '#ff4a3d', style: 'harbor', height: 24 },
    hillside_avenue: { ground: '#242b24', groundGrid: '#323b31', groundAccent: '#465143', road: '#2e2f2d', skyFar: '#252c30', skyNear: '#121619', haze: '#1e2528', winWarm: '#ffce80', winCool: '#a8c6da', winRed: '#e8523f', style: 'historic', height: 22 }
};

const THEME_TO_FAMILY = {
    Downtown: 'downtown', Industrial: 'industrial', Prison: 'prison',
    Waterfront: 'harbor', Alpine: 'winter_outpost', Historic: 'old_quarter',
    Highrise: 'highrise_corridors', Overpass: 'highway_overpass',
    Metro: 'metro_line', Transit: 'metro_line',
    Desert: 'arid_compound', Suburbs: 'suburb', Canal: 'canal_district', Hillside: 'hillside_avenue'
};

function makeCanvas(width, height) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
}

function paintGroundTexture(pal, rng) {
    const c = makeCanvas(512, 512);
    if (!c) return null;
    const g = c.getContext('2d');
    if (!g) return null;

    g.fillStyle = pal.ground;
    g.fillRect(0, 0, 512, 512);

    // Subtle 2D theme-matched ground pattern (wet urban blocks, water ripples, snow/dune contours).
    if (pal.style === 'harbor') {
        g.strokeStyle = pal.groundAccent;
        g.lineWidth = 1.5;
        g.globalAlpha = 0.28;
        for (let i = 0; i < 64; i++) {
            const x = rng.next() * 512, y = rng.next() * 512, len = 24 + rng.next() * 72;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke();
        }
        g.globalAlpha = 0.22;
        g.fillStyle = pal.groundGrid;
        for (let i = 0; i < 18; i++) g.fillRect(rng.next() * 480, rng.next() * 480, 20 + rng.next() * 60, 8 + rng.next() * 14);
    } else if (pal.style === 'alpine' || pal.style === 'desert') {
        g.strokeStyle = pal.groundAccent;
        g.lineWidth = 2;
        g.globalAlpha = 0.25;
        for (let y = 16; y < 512; y += 22) {
            g.beginPath();
            for (let x = 0; x <= 512; x += 32) {
                const dy = Math.sin(x * 0.025 + y * 0.07) * 6;
                if (x === 0) g.moveTo(x, y + dy); else g.lineTo(x, y + dy);
            }
            g.stroke();
        }
    } else {
        // Urban / industrial / historic noir aerial street-block blueprint grid
        const step = pal.style === 'industrial' ? 64 : 48;
        g.fillStyle = pal.groundGrid;
        g.globalAlpha = 0.34;
        for (let y = 8; y < 512; y += step) {
            for (let x = 8; x < 512; x += step) {
                const pad = 6 + Math.floor(rng.next() * 5);
                g.fillRect(x + pad, y + pad, step - pad * 2, step - pad * 2);
            }
        }
        g.strokeStyle = pal.groundAccent;
        g.lineWidth = 1;
        g.globalAlpha = 0.35;
        for (let p = 0; p <= 512; p += step) {
            g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.stroke();
            g.beginPath(); g.moveTo(0, p); g.lineTo(512, p); g.stroke();
        }
        // Subtle distant wet-street lamp glints in outer neighborhoods
        g.globalAlpha = 0.28;
        for (let i = 0; i < 72; i++) {
            const x = rng.next() * 512, y = rng.next() * 512;
            if (Math.hypot(x - 256, y - 256) < 95) continue;
            g.fillStyle = rng.next() < 0.72 ? pal.winWarm : pal.winCool;
            g.fillRect(x, y, 2, 2);
        }
    }

    // Soft noir radial vignette blending outer ground into the horizon fog
    g.globalAlpha = 1;
    const rad = g.createRadialGradient(256, 256, 85, 256, 256, 260);
    rad.addColorStop(0, 'rgba(6, 9, 14, 0)');
    rad.addColorStop(0.72, 'rgba(6, 9, 14, 0.28)');
    rad.addColorStop(1, 'rgba(4, 6, 10, 0.76)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function paintSkylineTextures(pal, rng) {
    const W = 1024, H = 256;
    const GW = 512, GH = 128;
    const c = makeCanvas(W, H);
    const gc = makeCanvas(GW, GH);
    if (!c || !gc) return { map: null, glow: null };
    const ctx = c.getContext('2d');
    const gctx = gc.getContext('2d');
    if (!ctx || !gctx) return { map: null, glow: null };

    ctx.clearRect(0, 0, W, H);
    gctx.fillStyle = '#000000';
    gctx.fillRect(0, 0, GW, GH);

    const sx = GW / W, sy = GH / H;
    const dotGlow = (x, y, w, h, color, alpha = 0.85) => {
        gctx.fillStyle = color;
        gctx.globalAlpha = alpha;
        gctx.fillRect(x * sx, y * sy, Math.max(1, w * sx), Math.max(1, h * sy));
        gctx.globalAlpha = 1;
    };

    const drawLayer = (isNear) => {
        ctx.fillStyle = isNear ? pal.skyNear : pal.skyFar;
        const baseY = H;
        if (pal.style === 'alpine') {
            ctx.beginPath();
            ctx.moveTo(0, baseY);
            let x = 0;
            while (x < W) {
                const span = (isNear ? 70 : 105) + rng.next() * 80;
                const peak = isNear ? (78 + rng.next() * 75) : (125 + rng.next() * 90);
                ctx.lineTo(x + span * 0.5, baseY - peak);
                ctx.lineTo(x + span, baseY - (28 + rng.next() * 26));
                x += span;
            }
            ctx.lineTo(W, baseY);
            ctx.closePath();
            ctx.fill();
            if (isNear) {
                for (let tx = 4; tx < W; tx += 11 + rng.next() * 10) {
                    const th = 16 + rng.next() * 24;
                    ctx.beginPath();
                    ctx.moveTo(tx, baseY);
                    ctx.lineTo(tx + 5, baseY - th);
                    ctx.lineTo(tx + 10, baseY);
                    ctx.closePath();
                    ctx.fill();
                }
                const mx = 220 + rng.next() * 580, mh = 155;
                ctx.fillRect(mx - 1.5, baseY - mh, 3, mh);
                dotGlow(mx - 2, baseY - mh - 2, 4, 4, pal.winRed, 0.95);
            }
            return;
        }

        if (pal.style === 'desert') {
            ctx.beginPath();
            ctx.moveTo(0, baseY);
            let x = 0;
            while (x < W) {
                const span = (isNear ? 90 : 120) + rng.next() * 110;
                const h = isNear ? (48 + rng.next() * 54) : (85 + rng.next() * 72);
                ctx.lineTo(x + span * 0.15, baseY - h);
                ctx.lineTo(x + span * 0.78, baseY - h);
                ctx.lineTo(x + span, baseY - (22 + rng.next() * 18));
                x += span;
            }
            ctx.lineTo(W, baseY);
            ctx.closePath();
            ctx.fill();
            if (isNear) {
                for (let i = 0; i < 3; i++) {
                    const tx = 140 + i * 330 + rng.next() * 90, th = 92 + rng.next() * 30;
                    ctx.fillRect(tx - 2, baseY - th, 4, th);
                    ctx.fillRect(tx - 10, baseY - th + 10, 20, 4);
                    dotGlow(tx - 2, baseY - th - 2, 4, 4, pal.winRed, 0.9);
                }
            }
            return;
        }

        let x = -8;
        while (x < W + 16) {
            const isTower = pal.style === 'highrise' || pal.style === 'urban' || pal.style === 'overpass';
            const bw = pal.style === 'industrial' || pal.style === 'harbor'
                ? (34 + rng.next() * 54)
                : pal.style === 'historic'
                    ? (22 + rng.next() * 34)
                    : (24 + rng.next() * 44);
            let bh = isNear ? (54 + rng.next() * 98) : (86 + rng.next() * 116);
            if (pal.style === 'highrise') bh *= 1.18;
            else if (pal.style === 'historic') bh *= 0.68;
            else if (pal.style === 'harbor') bh *= 0.74;
            bh = Math.min(H - 18, bh);

            ctx.fillRect(x, baseY - bh, bw, bh);

            if (isTower && rng.next() < 0.45) {
                const stepW = bw * (0.45 + rng.next() * 0.3), stepH = 10 + rng.next() * 20;
                const sx0 = x + (bw - stepW) * 0.5;
                ctx.fillRect(sx0, baseY - bh - stepH, stepW, stepH);
                if (rng.next() < 0.5) {
                    const spireH = 14 + rng.next() * 24;
                    ctx.fillRect(x + bw * 0.5 - 1, baseY - bh - stepH - spireH, 2, spireH);
                    if (isNear) dotGlow(x + bw * 0.5 - 2, baseY - bh - stepH - spireH - 2, 4, 4, pal.winRed, 0.92);
                }
            } else if ((pal.style === 'industrial' || pal.style === 'harbor') && rng.next() < 0.42) {
                if (pal.style === 'harbor' && rng.next() < 0.55) {
                    const ch = bh + 44 + rng.next() * 38;
                    ctx.fillRect(x + bw * 0.35, baseY - ch, 4, ch);
                    ctx.fillRect(x + bw * 0.35 - 16, baseY - ch + 8, 56, 3.5);
                    if (isNear) dotGlow(x + bw * 0.35 + 36, baseY - ch + 6, 4, 4, pal.winRed, 0.9);
                } else {
                    const stH = bh + 28 + rng.next() * 36;
                    ctx.fillRect(x + bw * 0.25, baseY - stH, 6, stH);
                    ctx.fillRect(x + bw * 0.62, baseY - stH + 10, 5, stH - 10);
                    if (isNear) dotGlow(x + bw * 0.25 + 1, baseY - stH - 2, 4, 4, pal.winWarm, 0.85);
                }
            } else if (pal.style === 'historic') {
                ctx.beginPath();
                ctx.moveTo(x - 1, baseY - bh);
                ctx.lineTo(x + bw * 0.5, baseY - bh - (12 + rng.next() * 14));
                ctx.lineTo(x + bw + 1, baseY - bh);
                ctx.closePath();
                ctx.fill();
                if (rng.next() < 0.14) {
                    const spire = 38 + rng.next() * 24;
                    ctx.beginPath();
                    ctx.moveTo(x + bw * 0.4, baseY - bh);
                    ctx.lineTo(x + bw * 0.5, baseY - bh - spire);
                    ctx.lineTo(x + bw * 0.6, baseY - bh);
                    ctx.closePath();
                    ctx.fill();
                }
            }

            const winChance = isNear ? 0.22 : 0.11;
            const colStep = pal.style === 'highrise' ? 6 : 8;
            const rowStep = pal.style === 'highrise' ? 8 : 11;
            for (let wy = baseY - bh + 10; wy < baseY - 26; wy += rowStep) {
                for (let wx = x + 5; wx < x + bw - 6; wx += colStep) {
                    if (rng.next() > winChance) continue;
                    const col = rng.next() < 0.66 ? pal.winWarm : pal.winCool;
                    const a = isNear ? (0.55 + rng.next() * 0.4) : 0.35;
                    ctx.fillStyle = col;
                    ctx.globalAlpha = a * 0.5;
                    ctx.fillRect(wx, wy, 3, 4);
                    ctx.globalAlpha = 1;
                    ctx.fillStyle = isNear ? pal.skyNear : pal.skyFar;
                    dotGlow(wx, wy, 3, 4, col, a);
                }
            }

            x += bw - (2 + rng.next() * 6);
        }

        if (isNear && (pal.style === 'overpass' || pal.style === 'harbor')) {
            const deckY = H - 36;
            ctx.fillStyle = pal.skyNear;
            ctx.fillRect(0, deckY, W, 8);
            for (let px = 24; px < W; px += 76) {
                ctx.fillRect(px, deckY + 8, 8, 28);
                dotGlow(px + 2, deckY - 3, 4, 3, pal.winWarm, 0.72);
            }
        }
    };

    drawLayer(false);
    drawLayer(true);

    // Atmospheric lower mist band so the 2D skyline melts naturally into the horizon ground
    const mist = ctx.createLinearGradient(0, H * 0.52, 0, H);
    mist.addColorStop(0, 'rgba(10, 14, 22, 0)');
    mist.addColorStop(0.7, 'rgba(10, 14, 22, 0.38)');
    mist.addColorStop(1, pal.haze);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;

    const glow = new THREE.CanvasTexture(gc);
    glow.colorSpace = THREE.SRGBColorSpace;
    glow.needsUpdate = true;

    return { map, glow };
}

export function missionBackdrop(w, d, id, backdrop = null) {
    const group = new THREE.Group();
    const rng = createRng(hashString(id));
    const materials = new Map();
    const textures = [];
    const fam = backdrop?.family || THEME_TO_FAMILY[backdrop?.theme] || 'downtown';
    const pal = BACKDROP_PALETTE[fam] || BACKDROP_PALETTE.downtown;
    const datum = backdrop?.streetDatum ?? 1;
    const groundY = datum + 0.88;

    const addMesh = (mesh) => {
        mesh.userData.noAO = true;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        group.add(mesh);
        return mesh;
    };

    const material = (key, opts) => {
        if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0.04, ...opts }));
        return materials.get(key);
    };

    // 1. Flat low-memory 2D horizon ground plane anchored cleanly at street level
    const groundTex = paintGroundTexture(pal, rng);
    if (groundTex) textures.push(groundTex);
    const groundMat = material('ground', groundTex
        ? { color: 0xffffff, map: groundTex, roughness: 0.92, metalness: 0.06 }
        : { color: pal.ground, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(w + 160, d + 160), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(w / 2, groundY, d / 2);
    ground.userData.isHorizonGround = true;
    addMesh(ground);

    // 2. Four inward-facing (THREE.FrontSide) 2D silhouette skyline cards sharing one albedo + one emissive texture
    const { map: skyMap, glow: skyGlow } = paintSkylineTextures(pal, rng);
    if (skyMap) textures.push(skyMap);
    if (skyGlow) textures.push(skyGlow);
    const skyMat = material('skyline', {
        color: skyMap ? 0xffffff : pal.skyNear,
        map: skyMap || null,
        emissive: skyGlow ? 0xffffff : 0x000000,
        emissiveMap: skyGlow || null,
        emissiveIntensity: skyGlow ? 0.95 : 0,
        transparent: true,
        depthWrite: false,
        side: THREE.FrontSide,
        fog: true,
        roughness: 1,
        metalness: 0
    });

    const margin = 34;
    const skyH = pal.height || 26;
    const spanW = w + margin * 2.15;
    const spanD = d + margin * 2.15;
    const cardGeoEW = new THREE.PlaneGeometry(spanW, skyH);
    const cardGeoNS = new THREE.PlaneGeometry(spanD, skyH);
    const cards = [
        { geo: cardGeoEW, x: w / 2, z: -margin, ry: 0 },
        { geo: cardGeoEW, x: w / 2, z: d + margin, ry: Math.PI },
        { geo: cardGeoNS, x: -margin, z: d / 2, ry: Math.PI / 2 },
        { geo: cardGeoNS, x: w + margin, z: d / 2, ry: -Math.PI / 2 }
    ];
    for (const card of cards) {
        const mesh = new THREE.Mesh(card.geo, skyMat);
        mesh.position.set(card.x, groundY - 0.1 + skyH / 2, card.z);
        mesh.rotation.y = card.ry;
        mesh.userData.isSkylineCard = true;
        addMesh(mesh);
    }

    // 3. Flat 2D road-exit strips continuing roads cleanly into the horizon at street level
    const asphaltMat = material('asphalt', { color: pal.road, roughness: 0.9 });
    const markMat = material('mark', { color: 0xbcb8a6, roughness: 0.85 });
    for (const exit of backdrop?.roadExits || []) {
        const [x0, y0] = exit.from, [x1, y1] = exit.to, len = 34;
        const along = exit.side === 'n' || exit.side === 's';
        const across = along ? Math.abs(x1 - x0) + 1 : Math.abs(y1 - y0) + 1;
        const cx = (Math.min(x0, x1) + Math.max(x0, x1) + 1) / 2;
        const cy = (Math.min(y0, y1) + Math.max(y0, y1) + 1) / 2;
        const [ox, oz, bw, bd] = exit.side === 'n' ? [cx, -len / 2, across, len]
            : exit.side === 's' ? [cx, d + len / 2, across, len]
                : exit.side === 'w' ? [-len / 2, cy, len, across]
                    : [w + len / 2, cy, len, across];
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), asphaltMat);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(ox, groundY + 0.03, oz);
        addMesh(strip);

        const dash = new THREE.Mesh(new THREE.PlaneGeometry(along ? 0.22 : len - 4, along ? len - 4 : 0.22), markMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(ox, groundY + 0.05, oz);
        addMesh(dash);
    }

    // 4. Minimal physical deck continuation for elevated highway overpasses (large Y-pier grounded cleanly on groundY) & metro viaducts
    const deckMat = material('deck', { color: pal.skyFar, roughness: 0.92 });
    const box = (x, z, width, depth, height, mat, y = 1, tag = null) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
        mesh.position.set(x, y + height / 2, z);
        if (tag) mesh.userData[tag] = true;
        return addMesh(mesh);
    };
    if (backdrop?.overpass) {
        const { y0, y1, deckZ, wide = false } = backdrop.overpass;
        const cz = (y0 + y1 + 1) / 2, span = y1 - y0 + 1, len = 34;
        for (const side of [-1, 1]) {
            const cx = side < 0 ? -len / 2 : w + len / 2;
            box(cx, cz, len, span, 0.85, asphaltMat, deckZ, 'isOverpassContinuation');
            box(cx, y0 + 0.3, len, 0.5, 0.9, deckMat, deckZ + 0.5, 'isOverpassContinuation');
            box(cx, y1 + 0.7, len, 0.5, 0.9, deckMat, deckZ + 0.5, 'isOverpassContinuation');
            if (wide) box(cx, cz, len, 1.2, 0.9, deckMat, deckZ + 0.5, 'isOverpassContinuation');
            // One wide central Y-pier per off-map side resting cleanly ON groundY (never plunging into earth).
            const px = side < 0 ? -16 : w + 16;
            const stemH = Math.max(1, deckZ - 1.4 - groundY);
            box(px, cz, 2.0, 2.0, stemH, deckMat, groundY, 'isOverpassContinuation');
            box(px, cz, 2.0, span - 1.0, 1.4, deckMat, deckZ - 1.4, 'isOverpassContinuation');
        }
    }
    if (backdrop?.metro) {
        const { y0, y1, trackZ } = backdrop.metro;
        const cz = (y0 + y1 + 1) / 2, span = y1 - y0 + 1, len = 34;
        for (const side of [-1, 1]) {
            const cx = side < 0 ? -len / 2 : w + len / 2;
            box(cx, cz, len, span, 0.75, deckMat, trackZ, 'isMetroContinuation');
            box(cx, y0 + 0.25, len, 0.4, 0.6, deckMat, trackZ + 0.4, 'isMetroContinuation');
            box(cx, y1 + 0.75, len, 0.4, 0.6, deckMat, trackZ + 0.4, 'isMetroContinuation');
            box(cx, y0 + 1.4, len, 0.14, 0.14, markMat, trackZ + 0.76, 'isMetroContinuation');
            box(cx, y0 + 2.6, len, 0.14, 0.14, markMat, trackZ + 0.76, 'isMetroContinuation');
            const px = side < 0 ? -16 : w + 16;
            const stemH = Math.max(1, trackZ - 0.8 - groundY);
            box(px, cz, 1.8, 1.8, stemH, deckMat, groundY, 'isMetroContinuation');
            box(px, cz, 1.8, span, 0.8, deckMat, trackZ - 0.8, 'isMetroContinuation');
        }
    }

    group.userData.noAO = true;
    group.userData.stats = { meshes: group.children.length, textures: textures.length, family: fam };
    group.userData.dispose = () => {
        const geos = new Set();
        group.traverse(o => { if (o.geometry) geos.add(o.geometry); });
        for (const g of geos) g.dispose();
        for (const m of materials.values()) m.dispose();
        for (const t of textures) t.dispose();
    };
    return group;
}
