// Positions on the regional operations chart, in percent of its drawing area.
export const THEATER_SITES = {
    'OP-01': [32, 74], 'OP-02': [25, 32], 'OP-03': [52, 63], 'OP-04': [48, 48],
    'OP-05': [69, 72], 'OP-06': [16, 19], 'OP-07': [35, 17], 'OP-08': [80, 55],
    'OP-09': [38, 57], 'OP-10': [71, 43], 'OP-11': [36, 39], 'OP-12': [67, 27],
    'OP-13': [51, 32], 'OP-14': [83, 32], 'OP-15': [75, 14], 'OP-16': [15, 42],
    'OP-17': [12, 79], 'OP-18': [16, 60], 'OP-19': [85, 83], 'OP-20': [58, 81]
};

export function drawTheaterMap(canvas) {
    const g = canvas.getContext('2d');
    g.scale(canvas.width / 600, canvas.height / 400);
    g.fillStyle = '#1d3437';
    g.fillRect(0, 0, 600, 400);
    const line = (points, color, width) => {
        g.beginPath();
        points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
        g.strokeStyle = color;
        g.lineWidth = width;
        g.stroke();
    };
    // Survey contours follow the uplands in the northwest.
    for (let r = 12; r < 390; r += 9) {
        const points = [];
        for (let i = 0; i <= 120; i++) {
            const a = i * Math.PI / 60;
            const d = r * (1 + 0.12 * Math.sin(3 * a + r / 85) + 0.05 * Math.cos(7 * a));
            points.push([40 + d * Math.cos(a), 34 + d * Math.sin(a) * 0.75]);
        }
        line(points, '#36504b', 0.9);
    }
    // Street blocks and rail sidings trace the two built-up parts of the valley.
    g.fillStyle = '#344747';
    for (let x = 215; x < 480; x += 15) for (let y = 127; y < 280; y += 11) {
        if (Math.hypot((x - 340) / 1.6, y - 200) < 85) g.fillRect(x, y, 11, 7);
    }
    for (let i = 0; i < 6; i++) line([[393, 109 + i * 4], [437, 91 + i * 4], [543, 91 + i * 4]], '#53605b', 1.4);
    const river = [[-10, 213], [70, 235], [135, 229], [189, 278], [223, 305], [315, 297], [389, 335], [493, 346], [610, 389]];
    line(river, '#4a6a69', 14);
    line(river, '#274f57', 10);
    for (const path of [
        [[-5, 340], [140, 236], [227, 226], [314, 252], [408, 190], [605, 191]],
        [[91, -5], [145, 128], [218, 155], [286, 192], [314, 252], [354, 324], [423, 407]],
        [[613, 45], [448, 56], [400, 108], [408, 190], [416, 287], [515, 332], [605, 332]]
    ]) {
        line(path, '#192e32', 5);
        line(path, '#859080', 2);
    }
    g.font = 'bold 9px monospace';
    g.fillStyle = '#aec8ba';
    g.fillText('HIGHLANDS', 28, 39);
    g.fillText('CENTRAL DISTRICT', 219, 181);
    g.fillText('FREIGHT VALLEY', 445, 263);
}
