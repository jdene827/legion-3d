// ============================================================
//  LEGION 3D — v4 FQ4 Real-Time World Map engine
//  Living canvas map: 6 castles/towns, free marching squads
//  (up to 8), roaming enemy squads + live invasions, collision
//  triggered 3D battles, castle dispatch training (+EXP/offline),
//  speed pill (⏸ / 1× / 2×) and boss-siege readiness.
// ============================================================
import { FQ4, WORLD_TOWNS, WORLD_SIZE, ENEMY_SQUAD_DEFS, FACTIONS } from './data.js';
import * as ROSTER from './soldiers.js';

const TOWN_MAP = {};
WORLD_TOWNS.forEach(function (t) { TOWN_MAP[t.id] = t; });
const TOWN_MIN_Y = Math.min.apply(null, WORLD_TOWNS.map(function (t) { return t.y; }));
const TOWN_MAX_Y = Math.max.apply(null, WORLD_TOWNS.map(function (t) { return t.y; }));

const ROAD_LIST = (function () {
    const out = [];
    const seen = {};
    WORLD_TOWNS.forEach(function (t) {
        t.links.forEach(function (id) {
            const key = t.id < id ? t.id + '|' + id : id + '|' + t.id;
            if (seen[key] || !TOWN_MAP[id]) return;
            seen[key] = true;
            out.push({ a: t.id, b: id });
        });
    });
    return out;
})();

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
// 지도가 작게 그려질 때(거점 드로어 열림 · 짧은 인앱 브라우저) 거점 그림도 같은 비율로 살짝 줄여
// 이산 거점 이름·배지가 서로 겹치지 않게 한다. (0.7배 아래로는 줄이지 않아 가독성 유지)
function glyphK(sc) { return clamp((isFinite(sc) ? sc : 1) / 0.62, 0.7, 1); }

// spiderweb route graph: adjacency list + Dijkstra shortest town path
const ADJ = {};
WORLD_TOWNS.forEach(function (t) { ADJ[t.id] = (t.links || []).filter(function (id) { return TOWN_MAP[id]; }); });
export function townPath(fromId, toId) {
    if (!TOWN_MAP[fromId] || !TOWN_MAP[toId]) return null;
    if (fromId === toId) return [toId];
    const distMap = {}, prev = {}, done = {};
    Object.keys(TOWN_MAP).forEach(function (id) { distMap[id] = Infinity; });
    distMap[fromId] = 0;
    for (;;) {
        let u = null, best = Infinity;
        Object.keys(distMap).forEach(function (id) { if (!done[id] && distMap[id] < best) { best = distMap[id]; u = id; } });
        if (u === null) break;
        if (u === toId) break;
        done[u] = true;
        (ADJ[u] || []).forEach(function (v) {
            const w = dist(TOWN_MAP[u].x, TOWN_MAP[u].y, TOWN_MAP[v].x, TOWN_MAP[v].y);
            if (distMap[u] + w < distMap[v]) { distMap[v] = distMap[u] + w; prev[v] = u; }
        });
    }
    if (distMap[toId] === Infinity) return null;
    const out = [toId];
    let cur = toId;
    while (cur !== fromId) { cur = prev[cur]; if (!cur) return null; out.unshift(cur); }
    return out;
}
function townHops(fromId, toId) {
    const p = townPath(fromId, toId);
    return p ? p.length - 1 : 99;
}

export function createWorldMap(opts) {
    const canvas = opts.canvas;
    const ctx = canvas.getContext('2d');
    let hooks = opts.hooks || {};
    let save = opts.getSave ? opts.getSave() : null;

    const W = WORLD_SIZE.w, H = WORLD_SIZE.h;
    const state = {
        visible: false,
        scale: 1, offX: 0, offY: 0, dpr: 1,
        speed: 1,
        selectedSquadId: null,
        selectedTownId: null,
        enemies: [],
        floats: [],
        invasionTimer: 5000,
        battleLockUntil: 0,
        paused: false,
        autoPaused: false,              // 🛡 편성 · 🏰 본진 등 모달을 여는 동안 자동 정지
        speedBeforeAutoPause: null,     // 자동 정지 직전 속도 (닫으면 복원)
        mapTime: 0,                     // 실제 지도 시간(초) — 초반 침공 유예 판정
        invasionCount: 0,               // 이번 맵에서 발생한 침공 수 (검증용)
        lastReal: 0,
        trainingAcc: {},
        regenAcc: {},
        floatAcc: {},
        offlineReport: null,
        offlineDone: false,
        now: 0
    };
    const terrain = document.createElement('canvas');

    function nowMs() { return Date.now(); }
    function simNow() { return performance.now(); }

    function resize() {
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(160, Math.round(rect.width) || 390);
        const ch = Math.max(160, Math.round(rect.height) || 640);
        state.dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(cw * state.dpr);
        canvas.height = Math.round(ch * state.dpr);
        // 지도 여백: 거점 그림(반지름 21px 원 · 위쪽 상태 배지 · 아래쪽 이름)은 CSS px 고정 크기라
        // 캔버스가 낮아져도(거점 드로어 열림 · 짧은 인앱 브라우저) 맨 위 심연의 마왕성 배지와
        // 맨 아래 여명의 성채 이름이 잘리지 않도록 그만큼 패딩을 확보한 뒤 남은 영역에 지도를 맞춘다.
        const padX = 8;
        let padTop = 6, padBottom = 6, sc = 1;
        for (let i = 0; i < 5; i++) {
            const availW = Math.max(80, cw - padX * 2);
            const availH = Math.max(80, ch - padTop - padBottom);
            sc = Math.min(availW / W, availH / H);
            const gk = glyphK(sc);
            const nextTop = Math.max(6, Math.ceil(42 * gk + 4 - TOWN_MIN_Y * sc));
            const nextBottom = Math.max(6, Math.ceil(45 * gk + 4 - (H - TOWN_MAX_Y) * sc));
            if (nextTop === padTop && nextBottom === padBottom) break;
            padTop = nextTop; padBottom = nextBottom;
        }
        state.scale = sc;
        state.offX = padX + Math.max(0, (cw - padX * 2) - W * sc) / 2;
        state.offY = padTop + Math.max(0, (ch - padTop - padBottom) - H * sc) / 2;
        buildTerrain(cw, ch);
    }

    function toScreen(x, y) {
        return { x: state.offX + x * state.scale, y: state.offY + y * state.scale };
    }
    function clientToMap(cx, cy) {
        const rect = canvas.getBoundingClientRect();
        const lx = cx - rect.left, ly = cy - rect.top;
        return { x: (lx - state.offX) / state.scale, y: (ly - state.offY) / state.scale };
    }

    // ---------------- cached painted fantasy war map ----------------
    // Offscreen 구운 지도(대륙 실루엣·바다 물결·지형·산맥·숲·강·나침반)를 1회에 그려 두고
    // 매 프레임 drawImage 로 복사한다 (60fps 유지, 모바일 부담 최소).
    const MAP_RES = 2.4;                          // offscreen px per map unit
    const MAP_IMG_W = Math.round(W * MAP_RES);
    const MAP_IMG_H = Math.round(H * MAP_RES);
    let paintedMap = null;

    // 대륙 해안선 실루엣 (모든 거점을 여유 있게 감싸는 하나의 섬/대륙)
    const COAST = [
        [202, 16], [256, 22], [306, 44], [340, 90], [352, 148], [350, 204],
        [344, 252], [354, 302], [345, 354], [322, 400], [280, 442], [228, 470],
        [178, 490], [128, 477], [82, 450], [44, 406], [20, 352], [16, 296],
        [30, 246], [13, 190], [24, 132], [54, 86], [104, 48], [152, 24]
    ];
    // 산맥 [cx, cy, count, spread, size, style]  style: 'snow' | 'rock' | 'volcano'
    const RANGES = [
        [128, 152, 10, 34, 1.00, 'snow'],
        [222, 146, 9, 30, 1.04, 'snow'],
        [36, 168, 5, 18, 0.84, 'snow'],
        [152, 86, 6, 22, 0.88, 'snow'],
        [112, 76, 7, 22, 1.00, 'volcano'],
        [304, 100, 6, 20, 0.96, 'volcano'],
        [326, 146, 4, 16, 0.86, 'volcano'],
        [334, 250, 5, 18, 0.82, 'rock'],
        [244, 252, 5, 16, 0.80, 'rock'],
        [118, 294, 4, 14, 0.72, 'rock'],
        [250, 34, 4, 16, 0.80, 'volcano']
    ];
    // 숲 군락 [cx, cy, count, spread]
    const FORESTS = [
        [68, 356, 30, 36], [118, 404, 15, 22], [44, 290, 10, 18],
        [232, 286, 9, 18], [300, 420, 12, 20], [338, 388, 6, 13],
        [120, 358, 7, 14], [206, 190, 5, 12], [150, 460, 8, 14]
    ];

    function traceSmoothClosed(g, pts) {
        const n = pts.length;
        const mx = (pts[n - 1][0] + pts[0][0]) / 2, my = (pts[n - 1][1] + pts[0][1]) / 2;
        g.beginPath();
        g.moveTo(mx, my);
        for (let i = 0; i < n; i++) {
            const p = pts[i], q = pts[(i + 1) % n];
            g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
        }
        g.closePath();
    }

    function hashNoise(seed) {
        let a = seed | 0;
        return function () {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // 나침반 장미 — 남서쪽 바다 빈 코너에 단정하게
    function paintCompassRose(g, cx, cy, r) {
        g.save();
        g.translate(cx, cy);
        g.fillStyle = 'rgba(10, 24, 34, 0.55)';
        g.beginPath(); g.arc(0, 0, r + 5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#d9b45c'; g.lineWidth = 1.6;
        g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = 'rgba(240, 214, 150, 0.55)'; g.lineWidth = 0.8;
        g.beginPath(); g.arc(0, 0, r - 3.2, 0, Math.PI * 2); g.stroke();
        // 8-point star
        for (let k = 0; k < 8; k++) {
            const long = k % 2 === 0;
            const len = long ? r - 1.5 : (r - 2) * 0.58;
            const wdt = long ? r * 0.20 : r * 0.15;
            const ang = k * Math.PI / 4 - Math.PI / 2;
            g.save();
            g.rotate(ang);
            g.beginPath(); g.moveTo(0, -len); g.lineTo(wdt, 0); g.lineTo(0, 0); g.closePath();
            g.fillStyle = long ? '#f4de9a' : '#b58f45'; g.fill();
            g.beginPath(); g.moveTo(0, -len); g.lineTo(-wdt, 0); g.lineTo(0, 0); g.closePath();
            g.fillStyle = long ? '#9c7a36' : '#71551f'; g.fill();
            g.restore();
        }
        g.fillStyle = '#ffe9ad';
        g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill();
        g.font = '900 ' + Math.round(r * 0.5) + 'px Georgia, "Noto Sans KR", serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#ffe9ad';
        g.fillText('N', 0, -r - r * 0.34);
        g.restore();
    }

    function buildPaintedMap() {
        if (paintedMap) return paintedMap;
        const c = document.createElement('canvas');
        c.width = MAP_IMG_W; c.height = MAP_IMG_H;
        const g = c.getContext('2d');
        g.scale(MAP_RES, MAP_RES);
        const rng = hashNoise(20261227);

        // ---------- 1) deep coastal sea ----------
        const sea = g.createLinearGradient(0, 0, 0, H);
        sea.addColorStop(0, '#0a1e30');
        sea.addColorStop(0.45, '#103446');
        sea.addColorStop(1, '#0b2233');
        g.fillStyle = sea;
        g.fillRect(0, 0, W, H);
        // soft lighter water mottling
        for (let i = 0; i < 60; i++) {
            const x = rng() * W, y = rng() * H, r = 16 + rng() * 42;
            g.globalAlpha = 0.05 + rng() * 0.07;
            g.fillStyle = rng() < 0.5 ? '#2a6a84' : '#0a1a28';
            g.beginPath(); g.ellipse(x, y, r, r * 0.6, rng() * 3, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
        // bright wave dashes across the water
        for (let i = 0; i < 190; i++) {
            const x = rng() * W, y = rng() * H;
            const w = 2.5 + rng() * 5.5;
            g.strokeStyle = 'rgba(176, 228, 244, ' + (0.08 + rng() * 0.12) + ')';
            g.lineWidth = 0.7;
            g.beginPath(); g.moveTo(x, y);
            g.quadraticCurveTo(x + w / 2, y - 1.5 - rng(), x + w, y);
            g.stroke();
        }

        // ---------- 2) coastal shelf contour rings (layered shallow water) ----------
        const shelf = [[22, 'rgba(70, 160, 186, 0.14)'], [14, 'rgba(96, 186, 208, 0.20)'], [7.5, 'rgba(132, 214, 228, 0.26)'], [3, 'rgba(180, 232, 236, 0.34)']];
        shelf.forEach(function (sh) {
            traceSmoothClosed(g, COAST);
            g.strokeStyle = sh[1];
            g.lineWidth = sh[0];
            g.lineJoin = 'round';
            g.stroke();
        });

        // ---------- 3) continent landmass ----------
        traceSmoothClosed(g, COAST);
        g.save();
        g.clip();

        const land = g.createLinearGradient(0, 0, 0, H);
        land.addColorStop(0, '#5e6450');
        land.addColorStop(0.3, '#7c7d58');
        land.addColorStop(0.58, '#87845c');
        land.addColorStop(0.78, '#7e8154');
        land.addColorStop(1, '#6e7a4c');
        g.fillStyle = land;
        g.fillRect(0, 0, W, H);

        // parchment grain + aged blotches
        for (let i = 0; i < 70; i++) {
            const x = rng() * W, y = rng() * H, r = 14 + rng() * 46;
            g.globalAlpha = 0.06 + rng() * 0.09;
            g.fillStyle = rng() < 0.5 ? '#d6c890' : '#3e3a2a';
            g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rng() * 0.5), rng() * 3, 0, Math.PI * 2); g.fill();
        }
        g.globalAlpha = 1;
        for (let i = 0; i < 1500; i++) {
            const x = rng() * W, y = rng() * H;
            g.fillStyle = rng() < 0.5 ? 'rgba(52, 46, 30, 0.18)' : 'rgba(238, 226, 178, 0.14)';
            g.beginPath(); g.arc(x, y, 0.25 + rng() * 0.7, 0, Math.PI * 2); g.fill();
        }

        // regional land tints (clipped to continent)
        function tint(cx, cy, r, inner, outer) {
            const rg = g.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
            rg.addColorStop(0, inner);
            rg.addColorStop(1, outer);
            g.fillStyle = rg;
            g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
        }
        // grassy lowlands
        tint(180, 436, 96, 'rgba(118, 152, 74, 0.62)', 'rgba(118, 152, 74, 0)');
        tint(70, 356, 94, 'rgba(88, 138, 72, 0.68)', 'rgba(88, 138, 72, 0)');
        tint(176, 344, 70, 'rgba(122, 150, 80, 0.42)', 'rgba(122, 150, 80, 0)');
        tint(132, 402, 62, 'rgba(132, 156, 82, 0.5)', 'rgba(132, 156, 82, 0)');
        // rocky highlands (slate)
        tint(300, 336, 80, 'rgba(132, 124, 108, 0.66)', 'rgba(132, 124, 108, 0)');
        tint(180, 218, 82, 'rgba(128, 122, 112, 0.6)', 'rgba(128, 122, 112, 0)');
        tint(72, 232, 78, 'rgba(112, 116, 122, 0.58)', 'rgba(112, 116, 122, 0)');
        // volcanic ash zone — 불타는 신전 · 핏빛 협곡 · 심연의 마왕성
        tint(300, 190, 92, 'rgba(92, 56, 46, 0.8)', 'rgba(92, 56, 46, 0)');
        tint(84, 116, 96, 'rgba(84, 44, 40, 0.84)', 'rgba(84, 44, 40, 0)');
        tint(262, 56, 128, 'rgba(46, 28, 58, 0.9)', 'rgba(46, 28, 58, 0)');
        tint(262, 56, 64, 'rgba(132, 36, 92, 0.5)', 'rgba(132, 36, 92, 0)');
        tint(84, 116, 42, 'rgba(196, 82, 38, 0.34)', 'rgba(196, 82, 38, 0)');
        tint(300, 190, 40, 'rgba(208, 92, 44, 0.3)', 'rgba(208, 92, 44, 0)');

        // rolling contour lines (hand-drawn ink feel)
        for (let i = 0; i < 22; i++) {
            const cx = 30 + rng() * (W - 60), cy = 40 + rng() * (H - 80);
            const rx = 14 + rng() * 34, ry = 8 + rng() * 20;
            g.strokeStyle = 'rgba(46, 36, 20, ' + (0.10 + rng() * 0.1) + ')';
            g.lineWidth = 0.7;
            g.beginPath();
            for (let k = 0; k <= 26; k++) {
                const a = (k / 26) * Math.PI * 2;
                const wob = 1 + 0.16 * Math.sin(a * 3 + i) + 0.08 * Math.sin(a * 5 + i * 2.1);
                const x = cx + Math.cos(a) * rx * wob, y = cy + Math.sin(a) * ry * wob;
                if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
            }
            g.closePath(); g.stroke();
        }

        // ---------- 4) mountain ranges (layered hand-painted peaks) ----------
        function paintPeak(x, y, s, style) {
            // shadow base
            g.fillStyle = 'rgba(20, 16, 22, 0.3)';
            g.beginPath(); g.ellipse(x + s * 0.18, y + s * 0.62, s * 1.05, s * 0.32, 0, 0, Math.PI * 2); g.fill();
            if (style === 'volcano') {
                // dark basalt cone with glowing crater
                g.fillStyle = '#3a2a30';
                g.beginPath(); g.moveTo(x - s * 1.0, y + s * 0.66); g.lineTo(x - s * 0.22, y - s * 0.95); g.lineTo(x + s * 0.22, y - s * 0.95); g.lineTo(x + s * 1.0, y + s * 0.66); g.closePath(); g.fill();
                g.fillStyle = '#523a40';
                g.beginPath(); g.moveTo(x - s * 1.0, y + s * 0.66); g.lineTo(x - s * 0.22, y - s * 0.95); g.lineTo(x - s * 0.02, y - s * 0.95); g.lineTo(x - s * 0.34, y + s * 0.66); g.closePath(); g.fill();
                const gl = g.createRadialGradient(x, y - s * 0.92, 0.5, x, y - s * 0.92, s * 0.9);
                gl.addColorStop(0, 'rgba(255, 190, 96, 0.95)');
                gl.addColorStop(0.35, 'rgba(255, 96, 40, 0.65)');
                gl.addColorStop(1, 'rgba(255, 70, 20, 0)');
                g.fillStyle = gl;
                g.beginPath(); g.arc(x, y - s * 0.92, s * 0.9, 0, Math.PI * 2); g.fill();
                g.strokeStyle = 'rgba(255, 132, 60, 0.85)'; g.lineWidth = 0.8;
                g.beginPath(); g.moveTo(x - s * 0.1, y - s * 0.86); g.lineTo(x - s * 0.22, y - s * 0.3); g.lineTo(x - s * 0.08, y + s * 0.1); g.stroke();
            } else {
                const rock = style === 'snow' ? '#6e6a72' : '#7a7268';
                const lit = style === 'snow' ? '#a9a6ae' : '#a89e8c';
                const dark = style === 'snow' ? '#4a4752' : '#514a44';
                // right (shadow) face
                g.fillStyle = dark;
                g.beginPath(); g.moveTo(x - s, y + s * 0.66); g.lineTo(x + s * 0.06, y - s * 1.02); g.lineTo(x + s, y + s * 0.66); g.closePath(); g.fill();
                // left (lit) face
                g.fillStyle = rock;
                g.beginPath(); g.moveTo(x - s, y + s * 0.66); g.lineTo(x + s * 0.06, y - s * 1.02); g.lineTo(x - s * 0.12, y + s * 0.66); g.closePath(); g.fill();
                // ridge highlight
                g.fillStyle = lit;
                g.beginPath(); g.moveTo(x - s, y + s * 0.66); g.lineTo(x + s * 0.06, y - s * 1.02); g.lineTo(x - s * 0.34, y + s * 0.66); g.closePath(); g.fill();
                g.strokeStyle = 'rgba(32, 28, 24, 0.55)'; g.lineWidth = 0.8;
                g.beginPath(); g.moveTo(x - s, y + s * 0.66); g.lineTo(x + s * 0.06, y - s * 1.02); g.lineTo(x + s, y + s * 0.66); g.stroke();
                if (style === 'snow') {
                    g.fillStyle = '#f1eee6';
                    g.beginPath(); g.moveTo(x + s * 0.06, y - s * 1.02); g.lineTo(x + s * 0.34, y - s * 0.36); g.lineTo(x + s * 0.14, y - s * 0.48); g.lineTo(x + s * 0.02, y - s * 0.3); g.lineTo(x - s * 0.1, y - s * 0.5); g.lineTo(x - s * 0.24, y - s * 0.38); g.closePath(); g.fill();
                }
            }
        }
        RANGES.forEach(function (rg) {
            const cx = rg[0], cy = rg[1], n = rg[2], spread = rg[3], size = rg[4], style = rg[5];
            const list = [];
            for (let i = 0; i < n; i++) {
                const a = (i * 2.399) % (Math.PI * 2);
                const r = spread * Math.sqrt((i + 0.4) / n);
                list.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.62, s: (6.4 + (i % 3) * 2.4 + rng() * 2) * size });
            }
            list.sort(function (p, q) { return p.y - q.y; });
            list.forEach(function (pk) { paintPeak(pk.x, pk.y, pk.s, style); });
        });

        // ---------- 5) forest canopy clusters ----------
        function paintForest(cx, cy, n, spread) {
            const list = [];
            for (let i = 0; i < n; i++) {
                const a = (i * 2.17) % (Math.PI * 2);
                const r = spread * Math.sqrt((i + 0.5) / n);
                list.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.72, r: 3.2 + rng() * 1.9 });
            }
            list.sort(function (a, b) { return a.y - b.y; });
            list.forEach(function (tr) {
                g.fillStyle = 'rgba(16, 28, 18, 0.34)';
                g.beginPath(); g.ellipse(tr.x + 0.9, tr.y + 1.5, tr.r * 1.05, tr.r * 0.8, 0, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#2c5a38';
                g.beginPath(); g.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#3b7446';
                g.beginPath(); g.arc(tr.x - 0.5, tr.y - 0.6, tr.r * 0.72, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#63a163';
                g.beginPath(); g.arc(tr.x - tr.r * 0.3, tr.y - tr.r * 0.36, tr.r * 0.34, 0, Math.PI * 2); g.fill();
            });
        }
        FORESTS.forEach(function (f) { paintForest(f[0], f[1], f[2], f[3]); });

        // ---------- 6) winding shimmering river + stone bridge at 황혼의 다리 ----------
        function riverPath() {
            g.beginPath();
            g.moveTo(112, 20);
            g.bezierCurveTo(138, 96, 156, 178, 160, 248);
            g.bezierCurveTo(163, 294, 168, 320, 178, 344);
            g.bezierCurveTo(190, 378, 196, 420, 224, 494);
        }
        g.lineCap = 'round'; g.lineJoin = 'round';
        riverPath(); g.strokeStyle = 'rgba(18, 36, 44, 0.85)'; g.lineWidth = 15; g.stroke();
        riverPath(); g.strokeStyle = '#2f7ea6'; g.lineWidth = 10.5; g.stroke();
        riverPath(); g.strokeStyle = '#4b9fc4'; g.lineWidth = 6; g.stroke();
        g.save();
        g.setLineDash([7, 8]);
        riverPath(); g.strokeStyle = 'rgba(206, 242, 255, 0.65)'; g.lineWidth = 1.6; g.stroke();
        g.restore();

        // stone bridge across the river at 황혼의 다리 (178, 344) — deck spans wider than the medallion so both ends show
        (function paintStoneBridge() {
            const bx = 178, by = 344;
            g.save();
            // arch shadow on the water
            g.strokeStyle = 'rgba(12, 22, 30, 0.7)'; g.lineWidth = 4;
            g.beginPath(); g.moveTo(bx - 21, by + 2); g.lineTo(bx + 21, by + 2); g.stroke();
            // deck slab
            g.fillStyle = '#c9b088';
            g.fillRect(bx - 24, by - 5.5, 48, 9);
            g.fillStyle = '#8f7448';
            g.fillRect(bx - 24, by + 1.6, 48, 2.4);
            g.fillStyle = '#eddab4';
            g.fillRect(bx - 24, by - 5.5, 48, 1.4);
            // arch openings peeking out on either side of medallion
            g.fillStyle = 'rgba(20, 34, 44, 0.9)';
            [-1, 1].forEach(function (sx) {
                g.beginPath();
                g.moveTo(bx + sx * 23, by + 3.5);
                g.quadraticCurveTo(bx + sx * 18.5, by - 2.5, bx + sx * 14, by + 3.5);
                g.closePath(); g.fill();
            });
            // parapet posts
            g.fillStyle = '#e6d2a8';
            [-1, 1].forEach(function (sx) {
                g.fillRect(bx + sx * 23.6 - 1.6, by - 9.5, 3.2, 6.5);
                g.fillRect(bx + sx * 19.4 - 1.4, by - 9.0, 2.8, 5.5);
                g.fillRect(bx + sx * 15.4 - 1.2, by - 8.2, 2.4, 4.2);
            });
            g.strokeStyle = 'rgba(70, 50, 26, 0.8)'; g.lineWidth = 0.7;
            g.strokeRect(bx - 24, by - 5.5, 48, 9);
            g.restore();
        })();

        // inner coast shadow + sand rim (drawn inside the clip so only land side shows)
        traceSmoothClosed(g, COAST);
        g.strokeStyle = 'rgba(20, 16, 12, 0.4)'; g.lineWidth = 12; g.stroke();
        traceSmoothClosed(g, COAST);
        g.strokeStyle = 'rgba(226, 206, 150, 0.5)'; g.lineWidth = 2.2; g.stroke();

        // ---------- 7) roads (dotted trade routes) ----------
        ROAD_LIST.forEach(function (r) {
            const a = TOWN_MAP[r.a], b = TOWN_MAP[r.b];
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const bend = len * 0.08;
            const mx = (a.x + b.x) / 2 + (-dy / len) * bend, my = (a.y + b.y) / 2 + (dx / len) * bend;
            g.save();
            g.lineCap = 'round';
            g.strokeStyle = 'rgba(40, 30, 16, 0.42)'; g.lineWidth = 4.2;
            g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(mx, my, b.x, b.y); g.stroke();
            g.strokeStyle = 'rgba(248, 226, 170, 0.82)'; g.lineWidth = 1.7;
            g.setLineDash([5, 5]);
            g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(mx, my, b.x, b.y); g.stroke();
            g.restore();
        });
        g.setLineDash([]);

        // subtle parchment edge burn inside land
        const burn = g.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 320);
        burn.addColorStop(0, 'rgba(0,0,0,0)');
        burn.addColorStop(1, 'rgba(24, 16, 8, 0.42)');
        g.fillStyle = burn;
        g.fillRect(0, 0, W, H);
        g.restore();   // end land clip

        // ---------- 8) cartouche & compass rose in unused sea corners ----------
        paintCompassRose(g, 30, 462, 15);
        // small decorative scroll in bottom-right sea corner
        g.save();
        g.translate(330, 468);
        g.strokeStyle = 'rgba(226, 190, 120, 0.55)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(-15, -5); g.lineTo(15, -5); g.lineTo(15, 5); g.lineTo(-15, 5); g.closePath(); g.stroke();
        g.fillStyle = 'rgba(226, 190, 120, 0.7)';
        g.font = '700 5.6px "Noto Sans KR", Georgia, serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('여명의 왕국', 0, 0.6);
        g.restore();

        paintedMap = c;
        return c;
    }

    // brass corner ornament
    function drawCornerOrnament(g, x, y, dx, dy, s) {
        g.save();
        g.translate(x, y);
        g.scale(dx, dy);
        g.strokeStyle = 'rgba(246, 222, 160, 0.9)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(0, s); g.lineTo(s, s); g.lineTo(s, 0); g.stroke();
        g.fillStyle = 'rgba(246, 222, 160, 0.95)';
        g.beginPath(); g.moveTo(s * 0.42, s * 0.42 - 3); g.lineTo(s * 0.42 + 3, s * 0.42); g.lineTo(s * 0.42, s * 0.42 + 3); g.lineTo(s * 0.42 - 3, s * 0.42); g.closePath(); g.fill();
        g.restore();
    }
    function roundedClip(g, x, y, w, h, r) {
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + w, y, x + w, y + h, r);
        g.arcTo(x + w, y + h, x, y + h, r);
        g.arcTo(x, y + h, x, y, r);
        g.arcTo(x, y, x + w, y, r);
        g.closePath();
    }

    function buildTerrain(cw, ch) {
        terrain.width = Math.round(cw * state.dpr);
        terrain.height = Math.round(ch * state.dpr);
        const g = terrain.getContext('2d');
        g.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        g.clearRect(0, 0, cw, ch);
        // deep-sea backdrop behind the map sheet
        const bg = g.createLinearGradient(0, 0, 0, ch);
        bg.addColorStop(0, '#081a28');
        bg.addColorStop(0.5, '#0d2a3a');
        bg.addColorStop(1, '#071420');
        g.fillStyle = bg;
        g.fillRect(0, 0, cw, ch);

        const mapW = W * state.scale, mapH = H * state.scale;
        const img = buildPaintedMap();
        g.save();
        roundedClip(g, state.offX, state.offY, mapW, mapH, 8);
        g.clip();
        g.drawImage(img, state.offX, state.offY, mapW, mapH);
        g.restore();

        // decorative brass / gold border frame inside the canvas
        const inset = 3.5;
        const frameGrad = g.createLinearGradient(0, 0, cw, ch);
        frameGrad.addColorStop(0, '#f6dc96');
        frameGrad.addColorStop(0.28, '#b88a3a');
        frameGrad.addColorStop(0.55, '#f0d28a');
        frameGrad.addColorStop(0.8, '#8a6428');
        frameGrad.addColorStop(1, '#e8c67c');
        g.save();
        roundedClip(g, inset, inset, cw - inset * 2, ch - inset * 2, 9);
        g.strokeStyle = frameGrad; g.lineWidth = 2.2; g.stroke();
        roundedClip(g, inset + 3.2, inset + 3.2, cw - (inset + 3.2) * 2, ch - (inset + 3.2) * 2, 7);
        g.strokeStyle = 'rgba(255, 236, 180, 0.28)'; g.lineWidth = 0.9; g.stroke();
        g.restore();
        drawCornerOrnament(g, inset + 1.5, inset + 1.5, 1, 1, 9);
        drawCornerOrnament(g, cw - inset - 1.5, inset + 1.5, -1, 1, 9);
        drawCornerOrnament(g, inset + 1.5, ch - inset - 1.5, 1, -1, 9);
        drawCornerOrnament(g, cw - inset - 1.5, ch - inset - 1.5, -1, -1, 9);

        // soft vignette over the canvas edges
        const vg = g.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.42, cw / 2, ch / 2, Math.max(cw, ch) * 0.78);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.42)');
        g.fillStyle = vg;
        g.fillRect(0, 0, cw, ch);
    }

    // ---------------- save sync ----------------
    function setSave(s) { save = s; }

    function syncEnemies() {
        if (!save) return;
        if (!state.enemies) state.enemies = [];
        state.enemies = state.enemies.filter(function (e) { return save.captured.indexOf(e.townId) === -1; });
        WORLD_TOWNS.forEach(function (t) {
            if (t.start || save.captured.indexOf(t.id) !== -1) return;
            if (state.enemies.some(function (e) { return e.townId === t.id; })) return;
            const def = ENEMY_SQUAD_DEFS[t.id] || { name: t.name + ' 수비대', icon: '💀' };
            state.enemies.push({
                id: 'e_' + t.id, townId: t.id, name: def.name, icon: def.icon || '💀',
                tier: t.tier, homeX: t.x, homeY: t.y,
                pos: { x: t.x + (t.x < 180 ? 16 : -16), y: t.y + 14 },
                state: 'patrol', patrol: null, nextPatrolAt: 0,
                invTownId: null, invStartAt: 0, immuneUntil: 0, respawnAt: 0,
                path: null, pathIdx: 0,
                facing: 0
            });
        });
    }

    function aliveSquads() {
        if (!save || !save.squads) return [];
        return save.squads.filter(function (q) { return ROSTER.squadAlive(save, q.id).length > 0; });
    }

    function townSquads(townId) {
        const t = TOWN_MAP[townId];
        if (!t) return [];
        return aliveSquads().filter(function (q) {
            return dist(q.pos.x, q.pos.y, t.x, t.y) <= FQ4.reinforceRadius || q.destTown === townId || q.rallyTown === townId;
        });
    }

    function siegeStatus(townId) {
        const t = TOWN_MAP[townId];
        const required = (t && t.siege) || 0;
        const gathered = townSquads(townId).length;
        return { required: required, gathered: gathered, ok: required === 0 || gathered >= required };
    }

    function squadSummary(squadId) {
        const sq = ROSTER.getSquad(save, squadId);
        if (!sq) return null;
        const list = ROSTER.squadAlive(save, squadId);
        return {
            id: sq.id, name: sq.name, alive: list.length,
            total: ROSTER.squadSoldiers(save, squadId).length,
            hp: ROSTER.squadHpRatio(save, squadId),
            avgLv: ROSTER.squadAvgLevel(save, squadId),
            dispatched: sq.dispatchTown,
            state: sq.state,
            power: ROSTER.squadPower(save, squadId),
            hasHero: ROSTER.squadHasHero(save, squadId)
        };
    }

    // ⚔ 영웅 필수 전투 규칙: 살아 있는 영웅(★ 특수 영웅 / ◆ 일반 영웅)이 있는 부대만 전투에 출전한다
    function heroLed(squadList) {
        return (squadList || []).filter(function (q) { return ROSTER.squadHasHero(save, q.id); });
    }
    function toastsHeroBlocked(sq) {
        if (hooks.onToast) hooks.onToast((sq ? '⚠ ' + sq.id + '부대는 ' : '⚠ ') + '영웅이 없어 전투 불가! 본진으로 이동해 영웅을 배치하세요');
        if (hooks.onBlocked) hooks.onBlocked({ reason: 'no_hero', squadId: sq ? sq.id : null });
    }
    // 영웅 없는 부대가 적 부대와 충돌했을 때: 전투 없이 뒤로 튕겨 세우고 안내 (매 프레임 반복 방지)
    function bounceFromEnemy(sq, e) {
        const t = nowMs();
        const dx = sq.pos.x - e.pos.x, dy = sq.pos.y - e.pos.y;
        const d = Math.max(0.001, Math.hypot(dx, dy));
        const need = FQ4.engageAutoRange + 9;
        if (d < need) {
            sq.pos.x = clamp(e.pos.x + (dx / d) * need, 10, W - 10);
            sq.pos.y = clamp(e.pos.y + (dy / d) * need, 10, H - 10);
        }
        sq.target = null; sq.destTown = null; sq.state = 'idle'; sq.trail = [];
        if (!sq.heroBlockAt || t >= sq.heroBlockAt) {
            sq.heroBlockAt = t + 4000;
            toastsHeroBlocked(sq);
        }
    }
    // 영웅 없는 부대가 적 거점에 도착했을 때: 전투 없이 거점 밖으로 물러나게 한다
    function bounceFromEnemyTown(sq, town) {
        const home = TOWN_MAP.home || town;
        let dx = home.x - town.x, dy = home.y - town.y;
        let d = Math.hypot(dx, dy);
        if (d < 0.001) { dx = 0; dy = 1; d = 1; }
        const r = FQ4.reinforceRadius + 18;
        sq.pos.x = clamp(town.x + (dx / d) * r, 10, W - 10);
        sq.pos.y = clamp(town.y + (dy / d) * r, 10, H - 10);
        sq.target = null; sq.destTown = null; sq.rallyTown = null; sq.state = 'idle'; sq.trail = [];
        const t = nowMs();
        if (!sq.heroBlockAt || t >= sq.heroBlockAt) {
            sq.heroBlockAt = t + 4000;
            toastsHeroBlocked(sq);
        }
    }

    function levelCue(town, squadId) {
        if (!town || !town.recMin) return { cls: 'safe', text: '아군 본거지' };
        const avg = ROSTER.squadAvgLevel(save, squadId);
        const rec = '권장 Lv.' + town.recMin + '~' + town.recMax;
        const mine = '내 부대 평균 Lv.' + (Math.round(avg * 10) / 10);
        let cls = 'ok', note = '초록 · 충분';
        if (avg >= town.recMin) { cls = 'ok'; note = '초록 · 충분'; }
        else if (avg >= town.recMin - 1) { cls = 'warn'; note = '주황 · 주의'; }
        else { cls = 'danger'; note = '빨강 · 위험!'; }
        return { cls: cls, rec: rec, mine: mine, text: rec + ' · ' + mine, note: note, avg: avg };
    }

    // ---------------- commands ----------------
    function selectSquad(id) {
        state.selectedSquadId = id;
        if (hooks.onSelectSquad) hooks.onSelectSquad(id);
        if (hooks.onChange) hooks.onChange();
    }

    function selectTown(id) {
        state.selectedTownId = id;
        if (hooks.onSelectTown) hooks.onSelectTown(id);
        if (hooks.onChange) hooks.onChange();
    }

    function rallyPoint(town, idx) {
        const home = TOWN_MAP.home;
        const baseAng = Math.atan2(home.y - town.y, home.x - town.x);
        const ang = baseAng + (idx - 2) * 0.42;
        const r = 34 + (idx % 2) * 6;
        return { x: clamp(town.x + Math.cos(ang) * r, 16, W - 16), y: clamp(town.y + Math.sin(ang) * r, 16, H - 16) };
    }

    function orderMarch(squadId, x, y, townId, rallyTownId) {
        const sq = ROSTER.getSquad(save, squadId);
        if (!sq) return false;
        if (!ROSTER.squadAlive(save, squadId).length) return false;
        sq.dispatchTown = null;
        sq.dispatchSince = 0;
        sq.target = { x: clamp(x, 12, W - 12), y: clamp(y, 12, H - 12) };
        sq.destTown = townId || null;
        sq.rallyTown = townId ? null : (rallyTownId || null);
        sq.state = 'march';
        sq.trail = [];
        if (hooks.onChange) hooks.onChange();
        return true;
    }

    function dispatchSquad(squadId, townId) {
        if (save.captured.indexOf(townId) === -1) return false;
        const sq = ROSTER.getSquad(save, squadId);
        const t = TOWN_MAP[townId];
        if (!sq || !t) return false;
        if (!ROSTER.squadAlive(save, squadId).length) return false;
        let idx = 0;
        for (let i = 0; i < save.squads.length; i++) {
            if (save.squads[i].dispatchTown === townId) idx++;
            if (save.squads[i].id === squadId) break;
        }
        const rp = rallyPoint(t, idx + 1);
        sq.dispatchTown = townId;
        sq.dispatchSince = nowMs();
        sq.target = null;
        sq.destTown = null;
        sq.rallyTown = null;
        sq.state = 'garrison';
        sq.pos.x = rp.x; sq.pos.y = rp.y;
        sq.trail = [];
        if (hooks.onChange) hooks.onChange();
        if (hooks.onToast) hooks.onToast('🛡 ' + squadId + '부대 · ' + sq.name + ' → ' + t.icon + ' ' + t.name + ' 파견 수련 (병사당 +' + Math.round(trainRate(t) * 3600) + ' EXP/h · 산출 +25%)');
        return true;
    }

    function recallSquad(squadId) {
        const sq = ROSTER.getSquad(save, squadId);
        if (!sq || !sq.dispatchTown) return false;
        sq.dispatchTown = null;
        sq.dispatchSince = 0;
        sq.state = 'idle';
        if (hooks.onChange) hooks.onChange();
        return true;
    }

    function gatherAllForTown(townId) {
        const t = TOWN_MAP[townId];
        if (!t) return 0;
        const list = aliveSquads().filter(function (q) { return !q.dispatchTown; });
        let n = 0;
        list.forEach(function (q, i) {
            const rp = rallyPoint(t, i + 1);
            orderMarch(q.id, rp.x, rp.y, null, townId);
            n++;
        });
        if (hooks.onToast && n) hooks.onToast('🚩 ' + n + '개 부대가 ' + t.icon + ' ' + t.name + '로 집결!');
        if (hooks.onChange) hooks.onChange();
        return n;
    }

    function assaultTown(townId, preferSquadId) {
        const t = TOWN_MAP[townId];
        if (!t || save.captured.indexOf(townId) !== -1) return false;
        let sqs = townSquads(townId);
        if (preferSquadId && sqs.some(function (q) { return q.id === preferSquadId; })) {
            sqs = [sqs.find(function (q) { return q.id === preferSquadId; })].concat(sqs.filter(function (q) { return q.id !== preferSquadId; }));
        } else if (state.selectedSquadId) {
            sqs.sort(function (a, b) {
                if (a.id === state.selectedSquadId) return -1;
                if (b.id === state.selectedSquadId) return 1;
                return dist(a.pos.x, a.pos.y, t.x, t.y) - dist(b.pos.x, b.pos.y, t.x, t.y);
            });
        }
        if (!sqs.length) return false;
        const led = heroLed(sqs);
        if (!led.length) {
            if (hooks.onToast) hooks.onToast('⚠ 영웅 없음 · 전투 불가 — 🍺 주점에서 일반 영웅을 모집하거나 다른 부대 영웅을 배치하세요');
            if (hooks.onBlocked) hooks.onBlocked({ reason: 'no_hero', townId: townId, squads: sqs.map(function (q) { return q.id; }) });
            return false;
        }
        return launchBattle({ mode: 'assault', townId: townId, squads: led.map(function (q) { return q.id; }), enemySquadId: null });
    }

    function engageEnemy(enemySquadId, preferSquadId) {
        const e = state.enemies.find(function (x) { return x.id === enemySquadId; });
        if (!e || e.respawnAt) return false;
        const near = aliveSquads().filter(function (q) {
            return !q.dispatchTown && dist(q.pos.x, q.pos.y, e.pos.x, e.pos.y) <= 46;
        });
        const pref = preferSquadId || state.selectedSquadId;
        near.sort(function (a, b) {
            if (a.id === pref) return -1;
            if (b.id === pref) return 1;
            return dist(a.pos.x, a.pos.y, e.pos.x, e.pos.y) - dist(b.pos.x, b.pos.y, e.pos.x, e.pos.y);
        });
        if (!near.length) return false;
        const led = heroLed(near);
        if (!led.length) {
            if (hooks.onBlocked) hooks.onBlocked({ reason: 'no_hero', enemyId: e.id, squads: near.map(function (q) { return q.id; }) });
            return false;
        }
        return launchBattle({ mode: 'skirmish', townId: e.townId, squads: led.map(function (q) { return q.id; }), enemySquadId: e.id });
    }

    function launchBattle(params) {
        if (state.battleLockUntil > simNow()) return false;
        if (!save || !params) return false;
        const requested = (params.squads || []).slice();
        const eligible = requested.filter(function (sid) {
            return ROSTER.squadHasHero(save, sid) && ROSTER.squadAlive(save, sid).length > 0;
        });
        const excluded = requested.length - eligible.length;
        if (!eligible.length) {
            const fst = ROSTER.getSquad(save, requested[0]);
            toastsHeroBlocked(fst);
            return false;
        }
        const finalParams = Object.assign({}, params, { squads: eligible });
        if (excluded > 0) finalParams.excludedHeroLess = excluded;
        state.paused = true;
        if (hooks.onBattle) hooks.onBattle(finalParams);
        return true;
    }

    function enemyById(id) { return state.enemies.find(function (e) { return e.id === id; }); }

    function onBattleStart(params) {
        // called by index when a battle actually starts (before world.hide())
        if (params && params.enemySquadId) {
            const e = enemyById(params.enemySquadId);
            if (e) e.inBattle = true;
        }
    }

    function onBattleEnd(res) {
        state.paused = false;
        state.battleLockUntil = simNow() + 2200;
        if (!res) return;
        const now = nowMs();
        if (res.mode === 'assault' && res.victory && res.townId) {
            const t = TOWN_MAP[res.townId];
            syncEnemies();
            (res.squads || []).forEach(function (sid, i) {
                const sq = ROSTER.getSquad(save, sid);
                if (!sq) return;
                const rp = rallyPoint(t, i);
                sq.pos.x = rp.x; sq.pos.y = rp.y;
                sq.target = null; sq.destTown = null; sq.state = 'idle'; sq.trail = [];
            });
        } else if (res.victory && res.enemySquadId) {
            const e = enemyById(res.enemySquadId);
            if (e) {
                e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.inBattle = false;
                e.respawnAt = now + 26000;
                e.pos.x = e.homeX; e.pos.y = e.homeY;
            }
        } else if (!res.victory) {
            // defeat: participating squads retreat to home; enemy pushes back
            const home = TOWN_MAP.home;
            (res.squads || []).forEach(function (sid, i) {
                const sq = ROSTER.getSquad(save, sid);
                if (!sq) return;
                if (sq.dispatchTown) { sq.state = 'garrison'; return; }
                sq.pos.x = clamp(home.x + (i - 1) * 22, 16, W - 16); sq.pos.y = home.y + 26;
                sq.target = null; sq.destTown = null; sq.state = 'idle'; sq.trail = [];
            });
            if (res.enemySquadId) {
                const e = enemyById(res.enemySquadId);
                if (e) { e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.inBattle = false; e.immuneUntil = now + 14000; if (e.respawnAt) { /* stays */ } }
            }
        }
        syncEnemies();
        if (hooks.onChange) hooks.onChange();
    }

    // ---------------- time ----------------
    function trainRate(town) {
        return FQ4.dispatchExpBase + FQ4.dispatchExpPerTier * (town ? town.tier : 1);
    }

    function applyTraining(sq, expEach, showFloats) {
        const list = ROSTER.squadAlive(save, sq.id);
        let up = 0;
        for (let i = 0; i < list.length; i++) {
            const r = ROSTER.grantExp(save, list[i], expEach);
            if (r.levelUps.length) up += r.levelUps.length;
        }
        if (up && showFloats) {
            const t = TOWN_MAP[sq.dispatchTown];
            addFloat((t ? t.x : sq.pos.x) + 12, (t ? t.y : sq.pos.y) - 18, '★ Lv.UP!', '#ffe27a', 13);
            if (hooks.onToast) hooks.onToast('★ Lv.UP! ' + sq.id + '부대 · ' + sq.name + ' (파견 훈련)');
            if (hooks.onLevelUp) hooks.onLevelUp(sq.id);
        }
        return up;
    }

    function applyOfflineProgress() {
        if (!save || state.offlineDone) return null;
        state.offlineDone = true;
        const now = nowMs();
        const last = save.lastWorldTick || now;
        const elapsedMs = clamp(now - last, 0, FQ4.offlineCapHours * 3600000);
        save.lastWorldTick = now;
        if (elapsedMs < 45000) return null;
        const sec = elapsedMs / 1000;
        const report = { seconds: Math.round(sec), squads: [], totalExp: 0 };
        (save.squads || []).forEach(function (sq) {
            if (!sq.dispatchTown) return;
            if (save.captured.indexOf(sq.dispatchTown) === -1) { sq.dispatchTown = null; return; }
            const town = TOWN_MAP[sq.dispatchTown];
            const expEach = Math.round(trainRate(town) * sec);
            if (expEach <= 0) return;
            const before = ROSTER.squadAvgLevel(save, sq.id);
            applyTraining(sq, expEach, false);
            const after = ROSTER.squadAvgLevel(save, sq.id);
            report.squads.push({ id: sq.id, name: sq.name, town: sq.dispatchTown, exp: expEach, lvBefore: before, lvAfter: after });
            report.totalExp += expEach;
        });
        state.offlineReport = report;
        return report;
    }

    function addFloat(x, y, text, color, size) {
        if (state.floats.length > 26) state.floats.shift();
        state.floats.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 12, life: 0, dur: 1.35 });
    }

    // ---------------- update ----------------
    function update(dtRaw) {
        if (!state.visible || !save) return;
        const dt = Math.min(0.05, dtRaw || 0.016);
        // floats always animate
        for (let i = state.floats.length - 1; i >= 0; i--) {
            const f = state.floats[i];
            f.life += dt;
            if (f.life >= f.dur) state.floats.splice(i, 1);
        }
        if (state.paused || state.speed === 0 || state.autoPaused) { state.now = simNow(); return; }
        state.mapTime += dt;            // 실제 지도 시간(초) — 속도·일시정지와 무관하게 흐르는 벽시계
        const simDt = dt * state.speed;
        const now = simNow();
        const tMs = nowMs();
        state.now = now;
        if (!save.lastWorldTick || tMs - save.lastWorldTick > 1500) save.lastWorldTick = tMs;

        const alive = aliveSquads();
        let dirty = false;

        // ---- friendly squads ----
        for (let i = 0; i < alive.length; i++) {
            const sq = alive[i];
            if (sq.dispatchTown) {
                // garrison training + rest regen
                const town = TOWN_MAP[sq.dispatchTown];
                if (save.captured.indexOf(sq.dispatchTown) === -1) { sq.dispatchTown = null; sq.state = 'idle'; }
                else {
                    state.trainingAcc[sq.id] = (state.trainingAcc[sq.id] || 0) + trainRate(town) * simDt;
                    const whole = Math.floor(state.trainingAcc[sq.id]);
                    if (whole > 0) {
                        state.trainingAcc[sq.id] -= whole;
                        if (applyTraining(sq, whole, true)) dirty = true;
                        state.floatAcc['e' + sq.id + '_exp'] = (state.floatAcc['e' + sq.id + '_exp'] || 0) + whole;
                    }
                    // v7: 1.6초마다 그 사이 실제로 지급된 누적 EXP를 그대로 표시 (표시 = 지급)
                    state.floatAcc['e' + sq.id] = (state.floatAcc['e' + sq.id] || 0) + simDt;
                    if (state.floatAcc['e' + sq.id] > 1.6) {
                        state.floatAcc['e' + sq.id] = 0;
                        const shown = state.floatAcc['e' + sq.id + '_exp'] || 0;
                        state.floatAcc['e' + sq.id + '_exp'] = 0;
                        if (shown > 0) addFloat(sq.pos.x, sq.pos.y - 16, '+EXP ' + shown, '#9fe8ff', 10);
                    }
                    regenSquad(sq, simDt);
                }
                sq.pos.x = sq.pos.x; // static guard position
                continue;
            }
            // marching
            if (sq.target) {
                const tx = sq.target.x, ty = sq.target.y;
                const dx = tx - sq.pos.x, dy = ty - sq.pos.y;
                const d = Math.hypot(dx, dy);
                const step = FQ4.marchSpeed * simDt;
                if (d <= Math.max(1.5, step)) {
                    sq.pos.x = tx; sq.pos.y = ty;
                    const arrivedTown = sq.destTown;
                    sq.rallyTown = null;
                    sq.target = null; sq.state = 'idle';
                    sq.trail.push({ x: tx, y: ty, t: now });
                    sq.destTown = null;
                    dirty = true;
                    if (arrivedTown && TOWN_MAP[arrivedTown]) {
                        const t = TOWN_MAP[arrivedTown];
                        if (save.captured.indexOf(arrivedTown) === -1) {
                            // 엔티티-점령 타운 진입 → 3D 전투 즉시 발동 (단, 영웅이 이끄는 부대만!)
                            const sqs = townSquads(arrivedTown);
                            const ordered = [sq].concat(sqs.filter(function (q) { return q.id !== sq.id; }));
                            const launched = launchBattle({ mode: 'assault', townId: arrivedTown, squads: ordered.map(function (q) { return q.id; }), enemySquadId: null });
                            if (launched) return;
                            // 영웅 없는 부대가 적 거점에 도착 → 전투 없이 물러나고 안내 (반복 없음)
                            if (!ROSTER.squadHasHero(save, sq.id)) bounceFromEnemyTown(sq, t);
                            dirty = true;
                            return;
                        } else if (hooks.onEnterAllyTown) {
                            hooks.onEnterAllyTown(arrivedTown, sq.id);
                        }
                    }
                } else {
                    sq.pos.x += (dx / d) * step;
                    sq.pos.y += (dy / d) * step;
                    sq.pos.x = clamp(sq.pos.x, 10, W - 10);
                    sq.pos.y = clamp(sq.pos.y, 10, H - 10);
                    sq.facing = Math.atan2(dy, dx);
                    const lastP = sq.trail[sq.trail.length - 1];
                    if (!lastP || dist(lastP.x, lastP.y, sq.pos.x, sq.pos.y) > 7) {
                        sq.trail.push({ x: sq.pos.x, y: sq.pos.y, t: now });
                        if (sq.trail.length > (sq.trailMax || 24)) sq.trail.shift();
                    }
                }
            } else {
                // resting in an allied town → regen HP over time
                let inAllyTown = null;
                for (let k = 0; k < WORLD_TOWNS.length; k++) {
                    const t = WORLD_TOWNS[k];
                    if (save.captured.indexOf(t.id) === -1) continue;
                    if (dist(sq.pos.x, sq.pos.y, t.x, t.y) <= 30) { inAllyTown = t; break; }
                }
                if (inAllyTown) regenSquad(sq, simDt);
            }
        }

        // ---- 🏰 본진 대기 병력 (squadId === 0) — 여명의 성채에서 휴식·HP 회복 ----
        const allSoldiers = save.soldiers || [];
        for (let i = 0; i < allSoldiers.length; i++) {
            const s = allSoldiers[i];
            if (s.squadId !== 0 || !s.alive || !(s.hp > 0)) continue;
            if (s.hp >= (s.maxHp || 1)) continue;
            s.hp = Math.min(s.maxHp || 1, s.hp + (s.maxHp || 1) * FQ4.townRegenPctPerSec * simDt);
        }

        // ---- enemy squads ----
        for (let i = 0; i < state.enemies.length; i++) {
            const e = state.enemies[i];
            if (e.respawnAt) {
                if (tMs >= e.respawnAt) {
                    e.respawnAt = 0; e.state = 'patrol'; e.pos.x = e.homeX; e.pos.y = e.homeY; e.patrol = null;
                    if (hooks.onToast) hooks.onToast('💀 ' + e.name + ' 재소집 — ' + TOWN_MAP[e.townId].name);
                }
                continue;
            }
            if (e.state === 'invade') {
                const t = TOWN_MAP[e.invTownId];
                if (!t || save.captured.indexOf(e.invTownId) === -1) { e.state = 'return'; e.invTownId = null; e.path = null; continue; }
                // follow the spiderweb road path (flanking route) waypoint by waypoint
                if (!e.path || !e.path.length) {
                    const ids = townPath(e.townId, e.invTownId) || [e.townId, e.invTownId];
                    e.path = ids.map(function (id) { return { x: TOWN_MAP[id].x, y: TOWN_MAP[id].y }; });
                    e.pathIdx = 0;
                }
                const wp = e.path[Math.min(e.pathIdx, e.path.length - 1)];
                const dx = wp.x - e.pos.x, dy = wp.y - e.pos.y;
                const d = Math.hypot(dx, dy);
                const step = FQ4.enemySpeed * 1.08 * (FQ4.invasionEnemySpeedMul || 1) * simDt;
                if (d <= step + 0.5) {
                    e.pos.x = wp.x; e.pos.y = wp.y;
                    e.pathIdx++;
                    if (e.pathIdx >= e.path.length) {
                        handleInvasionArrival(e, t);
                        return;
                    }
                } else {
                    e.pos.x += (dx / d) * step; e.pos.y += (dy / d) * step;
                    e.facing = Math.atan2(dy, dx);
                }
            } else if (e.state === 'return') {
                const dx = e.homeX - e.pos.x, dy = e.homeY - e.pos.y;
                const d = Math.hypot(dx, dy);
                const step = FQ4.enemySpeed * simDt;
                if (d <= step || d < 1) { e.pos.x = e.homeX; e.pos.y = e.homeY; e.state = 'patrol'; e.patrol = null; e.path = null; e.invTownId = null; }
                else { e.pos.x += (dx / d) * step; e.pos.y += (dy / d) * step; e.facing = Math.atan2(dy, dx); }
            } else {
                // patrol around home castle
                if (!e.patrol || dist(e.pos.x, e.pos.y, e.patrol.x, e.patrol.y) < 2) {
                    if (!e.patrol || now > e.nextPatrolAt) {
                        const a = Math.random() * Math.PI * 2;
                        const r = 12 + Math.random() * FQ4.patrolRadius;
                        e.patrol = { x: clamp(e.homeX + Math.cos(a) * r, 14, W - 14), y: clamp(e.homeY + Math.sin(a) * r, 14, H - 14) };
                        e.nextPatrolAt = now + 4200 + Math.random() * 3200;
                    }
                }
                if (e.patrol) {
                    const dx = e.patrol.x - e.pos.x, dy = e.patrol.y - e.pos.y;
                    const d = Math.hypot(dx, dy);
                    if (d > 0.5) {
                        const step = FQ4.enemySpeed * 0.44 * simDt;
                        e.pos.x += (dx / d) * Math.min(step, d); e.pos.y += (dy / d) * Math.min(step, d);
                        e.facing = Math.atan2(dy, dx);
                    }
                }
            }
        }

        // ---- enemy invasion timer ----
        // 초반 유예: (점령 2곳 이상 + 지도 90초) 또는 지도 150초가 지나야 침공이 시작된다.
        // 동시 침공은 최대 1부대, 침공 간 쿨다운은 75~95초 — 숨 돌릴 여유를 준다.
        state.invasionTimer -= simDt * 1000;
        if (state.invasionTimer <= 0) {
            if (!invasionsAllowed()) {
                state.invasionTimer = 1000;
            } else if (state.enemies.filter(function (e) { return e.state === 'invade' && !e.respawnAt; }).length >= (FQ4.invasionMaxActive || 1)) {
                state.invasionTimer = FQ4.invasionRetryMs || 6000;
            } else {
                const cdMin = FQ4.invasionCooldownMinMs || 75000;
                const cdMax = FQ4.invasionCooldownMaxMs || 95000;
                state.invasionTimer = Math.round(cdMin + Math.random() * Math.max(0, cdMax - cdMin));
                launchInvasion();
            }
        }

        // ---- collision: friendly squad meets enemy squad ----
        if (now >= state.battleLockUntil) {
            for (let k = 0; k < state.enemies.length; k++) {
                const e = state.enemies[k];
                if (e.respawnAt || e.inBattle || tMs < e.immuneUntil) continue;
                let blocker = null;
                for (let i = 0; i < alive.length; i++) {
                    const sq = alive[i];
                    if (sq.dispatchTown) continue;
                    const d = dist(sq.pos.x, sq.pos.y, e.pos.x, e.pos.y);
                    if (d > FQ4.engageAutoRange) continue;
                    if (ROSTER.squadHasHero(save, sq.id)) {
                        if (engageEnemy(e.id, sq.id)) return;
                    } else if (!blocker) blocker = sq;
                }
                // 영웅 없는 부대만 닿았으면 전투 불가 — 뒤로 튕기고 안내
                if (blocker) bounceFromEnemy(blocker, e);
            }
        }

        if (dirty && hooks.onChange) hooks.onChange();
    }

    function regenSquad(sq, simDt) {
        const list = ROSTER.squadAlive(save, sq.id);
        let healed = 0;
        for (let i = 0; i < list.length; i++) {
            const s = list[i];
            if (s.hp >= s.maxHp) continue;
            const amt = s.maxHp * FQ4.townRegenPctPerSec * simDt;
            const before = s.hp;
            s.hp = Math.min(s.maxHp, s.hp + amt);
            healed += s.hp - before;
        }
        if (healed >= 1) {
            state.floatAcc['r' + sq.id] = (state.floatAcc['r' + sq.id] || 0) + simDt;
            if (state.floatAcc['r' + sq.id] > 1.1) {
                state.floatAcc['r' + sq.id] = 0;
                addFloat(sq.pos.x, sq.pos.y - 18, '+HP', '#8dffb0', 11);
            }
        }
    }

    // 초반 침공 유예 판정 — (점령 2곳 이상 && 지도 90초) || 지도 150초
    function invasionsAllowed() {
        const capN = save && Array.isArray(save.captured) ? save.captured.length : 0;
        const minCap = FQ4.invasionGraceMinCaptured || 2;
        const minSec = (FQ4.invasionGraceMinMs || 90000) / 1000;
        const maxSec = (FQ4.invasionGraceMaxMs || 150000) / 1000;
        return (capN >= minCap && state.mapTime >= minSec) || state.mapTime >= maxSec;
    }

    function launchInvasion() {
        if (!save) return false;
        if (!invasionsAllowed()) return false;   // 초반 유예 중에는 침공 없음
        const captured = WORLD_TOWNS.filter(function (t) { return save.captured.indexOf(t.id) !== -1; });
        if (!captured.length) return false;
        const active = state.enemies.filter(function (e) { return e.state === 'invade' && !e.respawnAt; });
        if (active.length >= (FQ4.invasionMaxActive || 1)) return false;   // 동시 침공 최대 1부대
        const cands = state.enemies.filter(function (e) { return !e.respawnAt && e.state === 'patrol' && nowMs() >= e.immuneUntil; });
        if (!cands.length) return false;
        // pick a random probing squad (different homes probe different flanks)
        const e = cands[Math.floor(Math.random() * cands.length)];
        // candidate targets: captured towns reachable on the spiderweb — prefer towns not yet under invasion
        let best = null, bestScore = -1e9;
        const underInv = {};
        active.forEach(function (a) { underInv[a.invTownId] = (underInv[a.invTownId] || 0) + 1; });
        captured.forEach(function (t) {
            const hops = townHops(e.townId, t.id);
            if (hops > 5) return;
            let score = -hops * 2.2 + Math.random() * 4.5;
            if (underInv[t.id]) score -= 6;
            if (t.id === 'home') score -= 1.5;
            if (score > bestScore) { bestScore = score; best = t; }
        });
        if (!best) best = captured[Math.floor(Math.random() * captured.length)];
        const ids = townPath(e.townId, best.id) || [e.townId, best.id];
        e.state = 'invade';
        e.invTownId = best.id;
        e.invStartAt = nowMs();
        e.patrol = null;
        e.path = ids.map(function (id) { return { x: TOWN_MAP[id].x, y: TOWN_MAP[id].y }; });
        e.pathIdx = 0;
        state.invasionCount = (state.invasionCount || 0) + 1;
        if (hooks.onToast) hooks.onToast('⚠ 침공 중! ' + e.icon + ' ' + e.name + ' → ' + best.icon + ' ' + best.name + ' (우회 루트로 접근!)');
        if (hooks.onInvasion) hooks.onInvasion(e.id, best.id);
        if (hooks.onChange) hooks.onChange();
        return true;
    }

    function handleInvasionArrival(e, town) {
        const present = aliveSquads().filter(function (q) {
            return q.dispatchTown === town.id || dist(q.pos.x, q.pos.y, town.x, town.y) <= 16;
        });
        // ⚔ 영웅 필수 전투 규칙: 영웅이 이끄는 수비 부대만 자동 요격한다
        const defenders = heroLed(present);
        if (defenders.length) {
            defenders.sort(function (a, b) {
                if (a.dispatchTown === town.id && b.dispatchTown !== town.id) return -1;
                if (b.dispatchTown === town.id && a.dispatchTown !== town.id) return 1;
                return a.id - b.id;
            });
            const excl = present.length - defenders.length;
            if (hooks.onToast) hooks.onToast('🛡 수비대 자동 요격! ' + town.icon + ' ' + town.name + (excl > 0 ? ' (영웅 없는 ' + excl + '부대 제외)' : ''));
            launchBattle({ mode: 'defense', townId: town.id, squads: defenders.map(function (q) { return q.id; }), enemySquadId: e.id });
            return;
        }
        // no (hero-led) defenders → raid
        const pct = FQ4.raidLossPct;
        const lg = Math.floor((save.gold || 0) * pct);
        const lf = Math.floor((save.resources.food || 0) * pct);
        const li = Math.floor((save.resources.iron || 0) * pct);
        save.gold -= lg; save.resources.food -= lf; save.resources.iron -= li;
        e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.immuneUntil = nowMs() + 8000;
        if (hooks.onToast) hooks.onToast((present.length ? '⚠ 영웅 없는 부대는 요격 불가! ' : '') + '💥 ' + town.icon + ' ' + town.name + ' 약탈! 💰-' + lg + ' 🌾-' + lf + ' ⚙-' + li);
        if (hooks.onRaid) hooks.onRaid(town.id, { gold: lg, food: lf, iron: li });
        if (hooks.onChange) hooks.onChange();
    }

    // ---------------- draw ----------------
    const SQUAD_PALETTE = ['#3a86e8', '#2aa898', '#b26ad8', '#d08a2a', '#3f9e4c', '#c0507a', '#4a90c2', '#8a6ad8'];
    function hexRgb(hex) {
        const n = parseInt(String(hex).replace('#', ''), 16);
        return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
    }
    function shadeHex(hex, mul) {
        const n = parseInt(String(hex).replace('#', ''), 16);
        const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * mul)));
        const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * mul)));
        const b = Math.max(0, Math.min(255, Math.round((n & 255) * mul)));
        return 'rgb(' + r + ',' + g + ',' + b + ')';
    }

    function drawCrown(g, x, y, s, fill, stroke) {
        g.save();
        g.translate(x, y);
        g.beginPath();
        g.moveTo(-s, s * 0.55);
        g.lineTo(-s * 1.05, -s * 0.35);
        g.lineTo(-s * 0.42, s * 0.05);
        g.lineTo(0, -s * 0.78);
        g.lineTo(s * 0.42, s * 0.05);
        g.lineTo(s * 1.05, -s * 0.35);
        g.lineTo(s, s * 0.55);
        g.closePath();
        g.fillStyle = fill; g.fill();
        g.lineWidth = 1.1; g.strokeStyle = stroke; g.stroke();
        g.fillStyle = '#fff6d0';
        [[-1.05, -0.35], [0, -0.78], [1.05, -0.35]].forEach(function (pt) {
            g.beginPath(); g.arc(pt[0] * s, pt[1] * s, s * 0.15, 0, Math.PI * 2); g.fill();
        });
        g.restore();
    }

    // Custom hand-drawn landmark silhouettes inside each town medallion (unit box ≈ [-1..1])
    function drawLandmark(g, id, cx, cy, s, ink, hole, glow) {
        g.save();
        g.translate(cx, cy + s * 0.1);
        if (glow) { g.shadowColor = glow; g.shadowBlur = 7; }
        g.fillStyle = ink; g.strokeStyle = ink;
        g.lineJoin = 'round'; g.lineCap = 'round';
        const R = function (x0, y0, x1, y1) { g.fillRect(x0 * s, y0 * s, (x1 - x0) * s, (y1 - y0) * s); };
        const P = function (pts) {
            g.beginPath();
            g.moveTo(pts[0][0] * s, pts[0][1] * s);
            for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * s, pts[i][1] * s);
            g.closePath(); g.fill();
        };
        const C = function (x, y, r) { g.beginPath(); g.arc(x * s, y * s, r * s, 0, Math.PI * 2); g.fill(); };
        const HOL = function (fn) { g.save(); g.shadowBlur = 0; g.fillStyle = hole; g.strokeStyle = hole; fn(); g.restore(); };
        const LINE = function (pts, w) {
            g.save(); g.lineWidth = (w || 0.09) * s;
            g.beginPath(); g.moveTo(pts[0][0] * s, pts[0][1] * s);
            for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] * s, pts[i][1] * s);
            g.stroke(); g.restore();
        };

        if (id === 'home') {
            // 여명의 성채 — 성벽과 세 탑, 깃발
            R(-0.86, -0.26, -0.48, 0.72);
            R(0.48, -0.26, 0.86, 0.72);
            R(-0.52, 0.12, 0.52, 0.72);
            R(-0.26, -0.76, 0.26, 0.72);
            HOL(function () {
                R(-0.86, -0.44, -0.72, -0.26); R(-0.62, -0.44, -0.48, -0.26);
                R(0.48, -0.44, 0.62, -0.26); R(0.72, -0.44, 0.86, -0.26);
                R(-0.26, -0.92, -0.08, -0.76); R(0.08, -0.92, 0.26, -0.76);
                g.beginPath(); g.moveTo(-0.17 * s, 0.72 * s); g.lineTo(-0.17 * s, 0.44 * s);
                g.arc(0, 0.44 * s, 0.17 * s, Math.PI, 0, false); g.lineTo(0.17 * s, 0.72 * s); g.closePath(); g.fill();
                R(-0.72, 0.2, -0.62, 0.5); R(0.62, 0.2, 0.72, 0.5);
            });
            LINE([[0, -0.92], [0, -1.28]], 0.07);
            P([[0, -1.28], [0.4, -1.14], [0, -0.98]]);
        } else if (id === 'forest') {
            // 엘프의 숲 — 신목(神木) 수관
            R(-0.13, 0.1, 0.13, 0.82);
            C(0, -0.26, 0.5); C(-0.4, 0.04, 0.34); C(0.4, 0.04, 0.34); C(0, -0.6, 0.3);
            HOL(function () { C(-0.2, -0.28, 0.08); C(0.16, -0.08, 0.07); C(0.06, -0.58, 0.07); C(-0.38, 0.08, 0.06); C(0.42, 0.1, 0.06); });
        } else if (id === 'bridge') {
            // 황혼의 다리 — 아치 석교
            R(-0.95, -0.22, 0.95, 0.02);
            R(-0.98, -0.52, -0.78, 0.02);
            R(0.78, -0.52, 0.98, 0.02);
            R(-0.78, -0.36, 0.78, -0.28);
            g.save(); g.lineWidth = 0.17 * s;
            g.beginPath(); g.arc(0, 0.6 * s, 0.5 * s, Math.PI, 0, false); g.stroke();
            g.restore();
            HOL(function () { R(-0.9, -0.3, -0.86, -0.22); R(0.86, -0.3, 0.9, -0.22); });
        } else if (id === 'mine') {
            // 드워프 광산 — 바위 산속 갱도 입구
            P([[-0.98, 0.72], [-0.72, 0.06], [-0.42, -0.5], [0.42, -0.5], [0.72, 0.06], [0.98, 0.72]]);
            HOL(function () {
                g.beginPath(); g.moveTo(-0.34 * s, 0.72 * s); g.lineTo(-0.34 * s, 0.14 * s);
                g.arc(0, 0.14 * s, 0.34 * s, Math.PI, 0, false); g.lineTo(0.34 * s, 0.72 * s); g.closePath(); g.fill();
            });
            LINE([[-0.42, 0.72], [-0.42, 0.14]], 0.09);
            LINE([[0.42, 0.72], [0.42, 0.14]], 0.09);
            LINE([[-0.42, 0.14], [-0.3, -0.02], [0, -0.08], [0.3, -0.02], [0.42, 0.14]], 0.09);
            LINE([[-0.36, -0.5], [0.34, -0.88]], 0.09);
            LINE([[0.36, -0.5], [-0.34, -0.88]], 0.09);
            HOL(function () { C(-0.36, -0.5, 0.07); C(0.36, -0.5, 0.07); });
        } else if (id === 'ruins') {
            // 잊힌 폐허 — 부서진 신전 기둥
            R(-0.92, 0.56, 0.92, 0.8);
            R(-0.78, 0.46, 0.78, 0.58);
            R(-0.74, 0.44, -0.5, -0.28);
            R(0.36, 0.44, 0.6, -0.16);
            R(-0.2, 0.44, 0.04, 0.02);
            R(-0.84, -0.38, -0.4, -0.26);
            R(0.26, -0.26, 0.7, -0.14);
            P([[-0.86, -0.38], [-0.36, -0.74], [0.12, -0.38]]);
            HOL(function () { R(-0.68, 0.02, -0.56, 0.36); R(0.42, 0.06, 0.54, 0.36); });
        } else if (id === 'fortress') {
            // 국경 요새 — 문루(門樓) 두 탑과 성문
            R(-0.94, -0.5, -0.5, 0.76);
            R(0.5, -0.5, 0.94, 0.76);
            R(-0.54, -0.06, 0.54, 0.76);
            R(-0.22, -0.5, 0.22, -0.06);
            HOL(function () {
                R(-0.94, -0.68, -0.8, -0.5); R(-0.64, -0.68, -0.5, -0.5);
                R(0.5, -0.68, 0.64, -0.5); R(0.8, -0.68, 0.94, -0.5);
                R(-0.22, -0.66, -0.08, -0.5); R(0.08, -0.66, 0.22, -0.5);
                g.beginPath(); g.moveTo(-0.24 * s, 0.76 * s); g.lineTo(-0.24 * s, 0.4 * s);
                g.arc(0, 0.4 * s, 0.24 * s, Math.PI, 0, false); g.lineTo(0.24 * s, 0.76 * s); g.closePath(); g.fill();
                R(-0.78, -0.2, -0.68, 0.14); R(0.68, -0.2, 0.78, 0.14);
            });
            LINE([[0, -0.66], [0, -1.16]], 0.07);
            P([[0, -1.16], [0.38, -1.02], [0, -0.88]]);
        } else if (id === 'temple') {
            // 불타는 신전 — 횃불 화로
            R(-0.86, 0.58, 0.86, 0.8);
            R(-0.66, 0.44, 0.66, 0.6);
            P([[-0.58, 0.08], [0.58, 0.08], [0.38, 0.44], [-0.38, 0.44]]);
            R(-0.66, 0.0, 0.66, 0.12);
            g.beginPath(); g.moveTo(0, 0.02 * s);
            g.bezierCurveTo(-0.52 * s, -0.12 * s, -0.3 * s, -0.62 * s, 0.02 * s, -1.0 * s);
            g.bezierCurveTo(0.32 * s, -0.6 * s, 0.52 * s, -0.14 * s, 0, 0.02 * s);
            g.closePath(); g.fill();
            g.save(); g.shadowBlur = 0; g.fillStyle = '#ffab3e';
            g.beginPath(); g.moveTo(0, -0.1 * s);
            g.bezierCurveTo(-0.2 * s, -0.2 * s, -0.12 * s, -0.48 * s, 0, -0.68 * s);
            g.bezierCurveTo(0.12 * s, -0.46 * s, 0.2 * s, -0.18 * s, 0, -0.1 * s);
            g.closePath(); g.fill();
            g.restore();
        } else if (id === 'canyon') {
            // 핏빛 협곡 — 뾰족한 화산 암봉
            P([[-0.98, 0.76], [-0.74, 0.08], [-0.5, 0.36], [-0.24, -0.66], [0.0, 0.08], [0.28, -0.46], [0.52, 0.16], [0.74, -0.14], [0.98, 0.76]]);
            g.save(); g.shadowBlur = 0; g.strokeStyle = '#ff5a3c'; g.lineWidth = 0.1 * s;
            g.beginPath(); g.moveTo(-0.1 * s, -0.44 * s); g.lineTo(0.04 * s, -0.16 * s); g.lineTo(-0.06 * s, 0.12 * s); g.lineTo(0.1 * s, 0.5 * s); g.stroke();
            g.restore();
        } else {
            // 심연의 마왕성 — 뿔 달린 흑요석 성채
            P([[-0.22, 0.78], [-0.16, -0.2], [0, -0.84], [0.16, -0.2], [0.22, 0.78]]);
            P([[-0.68, 0.78], [-0.62, -0.02], [-0.48, -0.46], [-0.36, -0.02], [-0.32, 0.78]]);
            P([[0.32, 0.78], [0.36, -0.02], [0.48, -0.46], [0.62, -0.02], [0.68, 0.78]]);
            // curved horns
            g.beginPath(); g.moveTo(-0.2 * s, -0.36 * s);
            g.quadraticCurveTo(-0.64 * s, -0.44 * s, -0.92 * s, -0.94 * s);
            g.quadraticCurveTo(-0.54 * s, -0.58 * s, -0.2 * s, -0.16 * s);
            g.closePath(); g.fill();
            g.beginPath(); g.moveTo(0.2 * s, -0.36 * s);
            g.quadraticCurveTo(0.64 * s, -0.44 * s, 0.92 * s, -0.94 * s);
            g.quadraticCurveTo(0.54 * s, -0.58 * s, 0.2 * s, -0.16 * s);
            g.closePath(); g.fill();
            R(-0.82, 0.52, 0.82, 0.78);
            HOL(function () {
                g.beginPath(); g.moveTo(-0.2 * s, 0.78 * s); g.lineTo(-0.2 * s, 0.64 * s);
                g.arc(0, 0.64 * s, 0.2 * s, Math.PI, 0, false); g.lineTo(0.2 * s, 0.78 * s); g.closePath(); g.fill();
            });
            g.save(); g.shadowBlur = 0; g.fillStyle = '#ff5ab0';
            R(-0.12, -0.1, -0.05, 0.02); R(0.05, -0.1, 0.12, 0.02); R(-0.035, -0.44, 0.035, -0.3);
            g.restore();
        }
        g.restore();
    }

    function drawTownMedallion(g, p, rad, t, cap) {
        const isFinal = !!t.final;
        const isAlly = !!t.start || cap;
        // crisp ground shadow
        g.fillStyle = 'rgba(0,0,0,0.44)';
        g.beginPath(); g.ellipse(p.x + 1, p.y + rad * 0.66, rad * 0.96, rad * 0.4, 0, 0, Math.PI * 2); g.fill();
        // beveled faction rim
        const rim = g.createLinearGradient(p.x - rad, p.y - rad, p.x + rad, p.y + rad);
        if (isFinal) { rim.addColorStop(0, '#ffe4f6'); rim.addColorStop(0.3, '#ff5aa8'); rim.addColorStop(0.62, '#7a2bb8'); rim.addColorStop(0.86, '#ff8a5a'); rim.addColorStop(1, '#ffd4ec'); }
        else if (isAlly) { rim.addColorStop(0, '#fff4cc'); rim.addColorStop(0.35, '#e2b24e'); rim.addColorStop(0.7, '#7c541a'); rim.addColorStop(1, '#f6d486'); }
        else { rim.addColorStop(0, '#f6d0bc'); rim.addColorStop(0.35, '#b05c44'); rim.addColorStop(0.7, '#46261f'); rim.addColorStop(1, '#cf9276'); }
        g.fillStyle = rim;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(10, 8, 16, 0.5)';
        g.beginPath(); g.arc(p.x, p.y, rad * 0.9, 0, Math.PI * 2); g.fill();
        // inner faction disc
        const ir = rad * 0.84;
        const disc = g.createRadialGradient(p.x - ir * 0.35, p.y - ir * 0.42, ir * 0.12, p.x, p.y, ir);
        if (isFinal) { disc.addColorStop(0, '#c44a9e'); disc.addColorStop(0.5, '#5e1e72'); disc.addColorStop(1, '#241038'); }
        else if (t.start) { disc.addColorStop(0, '#4f8ee0'); disc.addColorStop(0.55, '#224d94'); disc.addColorStop(1, '#0f254c'); }
        else if (cap) { disc.addColorStop(0, '#46a690'); disc.addColorStop(0.55, '#1c5e58'); disc.addColorStop(1, '#0d3234'); }
        else { disc.addColorStop(0, '#b04c40'); disc.addColorStop(0.55, '#6b2822'); disc.addColorStop(1, '#2e1010'); }
        g.fillStyle = disc;
        g.beginPath(); g.arc(p.x, p.y, ir, 0, Math.PI * 2); g.fill();
        // glass sheen
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.beginPath(); g.ellipse(p.x - ir * 0.26, p.y - ir * 0.44, ir * 0.56, ir * 0.28, -0.5, 0, Math.PI * 2); g.fill();
        // landmark silhouette
        const ink = isFinal ? '#fff2fc' : (isAlly ? '#fff3d2' : '#ffe7db');
        const hole = isFinal ? '#3d1560' : (t.start ? '#1c3f7c' : (cap ? '#174a48' : '#4c1c18'));
        drawLandmark(g, t.id, p.x, p.y, rad * 0.56, ink, hole, isFinal ? '#ff4f9c' : null);
        g.strokeStyle = isFinal ? 'rgba(255, 190, 235, 0.85)' : (isAlly ? 'rgba(255, 240, 200, 0.72)' : 'rgba(255, 200, 180, 0.55)');
        g.lineWidth = 1;
        g.beginPath(); g.arc(p.x, p.y, ir, 0, Math.PI * 2); g.stroke();
    }

    function drawToken(x, y, colorHex, numberLabel, sub, selected, extra, opts) {
        const p = toScreen(x, y);
        const o = opts || {};
        const r = 12.5 * Math.min(1.15, Math.max(0.85, state.scale * 1.0));
        const rgb = o.rgb || hexRgb(colorHex);
        const now = state.now || performance.now();
        if (selected) {
            const pu = 0.5 + 0.5 * Math.sin(now * 0.008);
            const halo = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r + 13 + pu * 3);
            halo.addColorStop(0, 'rgba(' + rgb + ',0.42)');
            halo.addColorStop(1, 'rgba(' + rgb + ',0)');
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 13 + pu * 3, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(255, 232, 150, ' + (0.6 + 0.35 * pu).toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 6.5 + pu * 2, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 246, 210, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.2, 0, Math.PI * 2); ctx.stroke();
        }
        // ground shadow
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath(); ctx.ellipse(p.x + 0.8, p.y + r * 0.74, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        // beveled bronze ring
        const ring = ctx.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r);
        ring.addColorStop(0, '#fff0c4'); ring.addColorStop(0.35, '#d9a84e'); ring.addColorStop(0.7, '#6e4c1c'); ring.addColorStop(1, '#f3cf86');
        ctx.fillStyle = ring;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.8, 0, Math.PI * 2); ctx.fill();
        // crest disc
        const crest = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
        crest.addColorStop(0, shadeHex(colorHex, 1.45));
        crest.addColorStop(0.55, colorHex);
        crest.addColorStop(1, shadeHex(colorHex, 0.52));
        ctx.fillStyle = crest;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        // top sheen
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath(); ctx.ellipse(p.x - r * 0.22, p.y - r * 0.42, r * 0.52, r * 0.26, -0.5, 0, Math.PI * 2); ctx.fill();
        // number
        ctx.fillStyle = '#fff';
        ctx.font = '900 ' + Math.round(r * 1.02) + 'px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(10, 8, 16, 0.68)';
        ctx.strokeText(numberLabel, p.x, p.y + 0.5);
        ctx.fillText(numberLabel, p.x, p.y + 0.5);
        // leader crown badge
        if (o.crown) drawCrown(ctx, p.x, p.y - r - 5, r * 0.54, '#ffd65a', '#5a3a08');
        if (sub) {
            ctx.font = '800 9px "Noto Sans KR", sans-serif';
            ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(8, 8, 14, 0.9)';
            ctx.strokeText(sub, p.x, p.y + r + 10);
            ctx.fillStyle = '#fff';
            ctx.fillText(sub, p.x, p.y + r + 10);
        }
        if (extra) extra(p, r);
    }

    // Animated drifting cloud wisps + rising embers around the northern Demon Castle (lightweight)
    function drawNorthernAtmosphere(now, gk) {
        const c = toScreen(262, 56);
        const r = 20 * gk;
        const pu = 0.5 + 0.5 * Math.sin(now * 0.0022);
        const aura = ctx.createRadialGradient(c.x, c.y, r * 0.4, c.x, c.y, r * 3.5);
        aura.addColorStop(0, 'rgba(255, 70, 150, ' + (0.15 + 0.08 * pu).toFixed(3) + ')');
        aura.addColorStop(0.5, 'rgba(150, 40, 190, ' + (0.08 + 0.05 * pu).toFixed(3) + ')');
        aura.addColorStop(1, 'rgba(120, 30, 160, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath(); ctx.arc(c.x, c.y, r * 3.5, 0, Math.PI * 2); ctx.fill();
        // drifting cloud wisps
        const span = 150;
        for (let i = 0; i < 4; i++) {
            const phase = (now * 0.0045 * (0.6 + i * 0.15) + i * 47) % span;
            const wx = c.x - span / 2 + phase;
            const wy = c.y - 15 + i * 9 + Math.sin(now * 0.0011 + i * 1.7) * 4;
            const wr = 26 + i * 7;
            const cg = ctx.createRadialGradient(wx, wy, 2, wx, wy, wr);
            cg.addColorStop(0, 'rgba(196, 176, 228, ' + (0.09 + 0.03 * i).toFixed(3) + ')');
            cg.addColorStop(1, 'rgba(196, 176, 228, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath(); ctx.ellipse(wx, wy, wr, wr * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        }
        // rising embers
        for (let i = 0; i < 10; i++) {
            const t = ((now * 0.00016 + i * 0.137) % 1 + 1) % 1;
            const ex = c.x + Math.sin(i * 2.4 + now * 0.0009) * (12 + (i % 4) * 6);
            const ey = c.y + 12 - t * 42;
            const al = Math.sin(t * Math.PI) * 0.9;
            ctx.fillStyle = 'rgba(255, ' + (120 + (i % 3) * 40) + ', 110, ' + al.toFixed(3) + ')';
            ctx.beginPath(); ctx.arc(ex, ey, 1.2 + (i % 2) * 0.6, 0, Math.PI * 2); ctx.fill();
        }
    }

    function draw() {
        if (!ctx) return;
        const cw = canvas.width / state.dpr, ch = canvas.height / state.dpr;
        ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(terrain, 0, 0, cw, ch);
        if (!save) return;
        const now = state.now || performance.now();
        const gk = glyphK(state.scale);

        // --- animated atmosphere near the Demon Castle ---
        drawNorthernAtmosphere(now, gk);

        // --- marching squad glow trails + target lines ---
        aliveSquads().forEach(function (sq) {
            if (sq.dispatchTown) return;
            // soft directional glow trail
            if (sq.trail && sq.trail.length) {
                const col = SQUAD_PALETTE[(sq.id - 1) % SQUAD_PALETTE.length];
                const rgb = hexRgb(col);
                const n = sq.trail.length;
                for (let i = 0; i < n; i++) {
                    const tp = toScreen(sq.trail[i].x, sq.trail[i].y);
                    const k = (i + 1) / n;
                    ctx.fillStyle = 'rgba(' + rgb + ',' + (0.03 + 0.10 * k).toFixed(3) + ')';
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, 3 + 5.5 * k, 0, Math.PI * 2); ctx.fill();
                    ctx.fillStyle = 'rgba(' + rgb + ',' + (0.12 + 0.55 * k).toFixed(3) + ')';
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, 1.4 + 0.9 * k, 0, Math.PI * 2); ctx.fill();
                }
            }
            if (sq.target && sq.state === 'march') {
                const a = toScreen(sq.pos.x, sq.pos.y), b = toScreen(sq.target.x, sq.target.y);
                const isSel = state.selectedSquadId === sq.id;
                ctx.save();
                if (isSel) {
                    ctx.strokeStyle = 'rgba(255, 226, 122, 0.96)';
                    ctx.lineWidth = 2.6;
                    ctx.setLineDash([2, 6]);
                    ctx.lineDashOffset = -(now * 0.03) % 8;
                } else {
                    ctx.strokeStyle = 'rgba(140, 220, 255, 0.75)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([3, 7]);
                    ctx.lineDashOffset = -(now * 0.02) % 10;
                }
                ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
                ctx.restore();
                if (isSel) {
                    const ang = Math.atan2(b.y - a.y, b.x - a.x);
                    ctx.save();
                    ctx.translate(b.x, b.y);
                    ctx.rotate(ang);
                    ctx.fillStyle = 'rgba(255, 226, 122, 0.98)';
                    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-6, -5.6); ctx.lineTo(-6, 5.6); ctx.closePath(); ctx.fill();
                    ctx.restore();
                    ctx.strokeStyle = 'rgba(255, 226, 122, 0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.stroke();
                } else {
                    ctx.strokeStyle = 'rgba(140, 220, 255, 0.85)';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, Math.PI * 2); ctx.stroke();
                }
            }
        });

        // --- enemy invasion lines ---
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            if (e.state === 'invade' && e.invTownId) {
                const t = TOWN_MAP[e.invTownId];
                const pts = [{ x: e.pos.x, y: e.pos.y }];
                if (e.path) for (let pi = e.pathIdx || 0; pi < e.path.length; pi++) pts.push(e.path[pi]);
                pts.push({ x: t.x, y: t.y });
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 90, 80, ' + (0.55 + 0.35 * Math.sin(now * 0.012)).toFixed(3) + ')';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([6, 6]);
                ctx.lineDashOffset = (now * 0.03) % 12;
                ctx.beginPath();
                pts.forEach(function (pt, idx) { const sp = toScreen(pt.x, pt.y); if (idx === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y); });
                ctx.stroke();
                ctx.restore();
            }
        });

        // --- towns (custom beveled medallions + landmark silhouettes) ---
        const townRad = 21 * gk;
        const badgeQueue = [];
        WORLD_TOWNS.forEach(function (t) {
            const p = toScreen(t.x, t.y);
            const cap = save.captured.indexOf(t.id) !== -1;
            const inv = state.enemies.find(function (e) { return !e.respawnAt && e.state === 'invade' && e.invTownId === t.id; });
            const selected = state.selectedTownId === t.id;
            const rad = townRad;
            // faction ground beacon glow
            if (selected) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.005);
                ctx.fillStyle = 'rgba(255, 214, 110, ' + (0.10 + 0.10 * pu).toFixed(3) + ')';
                ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, rad + 13 + pu * 5, (rad + 13 + pu * 5) * 0.62, 0, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = 'rgba(255, 236, 170, ' + (0.62 + 0.3 * pu).toFixed(3) + ')';
                ctx.lineWidth = 2.2;
                ctx.setLineDash([5, 4]);
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 5 + pu * 2, 0, Math.PI * 2); ctx.stroke();
                ctx.setLineDash([]);
            } else if (t.final) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.003);
                ctx.strokeStyle = 'rgba(255, 90, 180, ' + (0.4 + 0.45 * pu).toFixed(3) + ')';
                ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 4 + pu * 3, 0, Math.PI * 2); ctx.stroke();
            } else {
                ctx.fillStyle = cap ? 'rgba(80, 220, 170, 0.10)' : 'rgba(255, 90, 70, 0.08)';
                ctx.beginPath(); ctx.ellipse(p.x, p.y + 2, rad + 7, (rad + 7) * 0.62, 0, 0, Math.PI * 2); ctx.fill();
            }
            if (inv) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.014);
                ctx.strokeStyle = 'rgba(255, 70, 60, ' + (0.4 + 0.6 * pu).toFixed(3) + ')';
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 6 + pu * 5, 0, Math.PI * 2); ctx.stroke();
                ctx.strokeStyle = 'rgba(255, 160, 140, ' + (0.25 + 0.4 * (1 - pu)).toFixed(3) + ')';
                ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 11 + pu * 4, 0, Math.PI * 2); ctx.stroke();
            }
            drawTownMedallion(ctx, p, rad, t, cap);
            // name
            ctx.font = '900 ' + (11 * gk).toFixed(1) + 'px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(6, 8, 14, 0.94)';
            ctx.strokeText(t.name, p.x, p.y + rad + 13 * gk);
            ctx.fillStyle = cap ? '#dcffe9' : (t.final ? '#ffd6f0' : '#ffe3d8');
            ctx.fillText(t.name, p.x, p.y + rad + 13 * gk);
            // status badge
            let badge = null, badgeCol = '#ffd75e', badgeBg = 'rgba(26, 20, 12, 0.88)';
            const compactBadge = state.scale < 0.62;
            if (inv) { badge = '⚠ 침공 중!'; badgeCol = '#fff'; badgeBg = 'rgba(196, 32, 32, 0.94)'; }
            else if (cap) {
                const garr = aliveSquads().filter(function (q) { return q.dispatchTown === t.id; }).length;
                if (garr) { badge = compactBadge ? ('🛡 ' + garr + '부대 수비') : ('🛡 ' + garr + '부대 수비/수련 중'); badgeCol = '#c9f6d8'; badgeBg = 'rgba(16, 58, 44, 0.92)'; }
                else if (t.hq) { badge = '🏰 본진'; badgeBg = 'rgba(20, 44, 88, 0.92)'; badgeCol = '#ffe9b0'; }
                else { badge = '✓ 점령'; badgeBg = 'rgba(16, 62, 40, 0.92)'; }
            } else if (t.siege) {
                const st = siegeStatus(t.id);
                badge = '집결 ' + st.gathered + '/' + st.required + '부대';
                badgeCol = st.ok ? '#b8ffc9' : '#ffcf7a';
                badgeBg = st.ok ? 'rgba(16, 62, 38, 0.94)' : 'rgba(64, 36, 8, 0.94)';
            } else {
                badge = compactBadge ? ('적 Lv.' + t.recMin + '~' + t.recMax) : ('적 점령 · Lv.' + t.recMin + '~' + t.recMax);
                badgeCol = '#ffc4b8'; badgeBg = 'rgba(56, 16, 14, 0.9)';
            }
            badgeQueue.push({ text: badge, cx: p.x, cy: p.y - rad - 10 * gk, fg: badgeCol, bg: badgeBg, alpha: inv ? (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.016))) : 1 });
        });

        // --- enemy tokens (beveled crimson crests) ---
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            const p = toScreen(e.pos.x, e.pos.y);
            const invading = e.state === 'invade';
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(e.facing || 0);
            ctx.fillStyle = invading ? '#ff5a4a' : '#d8483c';
            ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-1, -8.5); ctx.lineTo(-1, 8.5); ctx.closePath(); ctx.fill();
            ctx.restore();
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath(); ctx.ellipse(p.x + 0.6, p.y + 6.8, 8.6, 3.8, 0, 0, Math.PI * 2); ctx.fill();
            const er = ctx.createLinearGradient(p.x - 10, p.y - 10, p.x + 10, p.y + 10);
            er.addColorStop(0, invading ? '#ffb0a0' : '#c98274'); er.addColorStop(0.5, invading ? '#9a2a22' : '#6e221c'); er.addColorStop(1, '#2a0c0a');
            ctx.fillStyle = er;
            ctx.beginPath(); ctx.arc(p.x, p.y, 10.2, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(255, 216, 200, 0.85)'; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(p.x, p.y, 10.2, 0, Math.PI * 2); ctx.stroke();
            ctx.font = '11px "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(e.icon, p.x, p.y + 0.5);
            if (invading) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.016);
                ctx.strokeStyle = 'rgba(255, 80, 70, ' + (0.5 + 0.5 * pu).toFixed(3) + ')';
                ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(p.x, p.y, 14 + pu * 3.5, 0, Math.PI * 2); ctx.stroke();
            }
        });

        // --- friendly squad tokens (beveled crests + leader crown) ---
        aliveSquads().forEach(function (sq) {
            const col = SQUAD_PALETTE[(sq.id - 1) % SQUAD_PALETTE.length];
            const rgb = hexRgb(col);
            const hpR = ROSTER.squadHpRatio(save, sq.id);
            const selected = state.selectedSquadId === sq.id;
            const dispatched = !!sq.dispatchTown;
            const hasHero = ROSTER.squadHasHero(save, sq.id);
            const subLabel = dispatched ? '🛡 수비/수련 중' : (hasHero ? null : '⚠ 영웅없음');
            drawToken(sq.pos.x, sq.pos.y, hasHero ? col : '#7a6c54', String(sq.id), subLabel, selected, function (p, r) {
                // hp bar
                const w = 28, h = 4.4;
                ctx.fillStyle = 'rgba(0,0,0,0.7)';
                roundRect(ctx, p.x - w / 2 - 0.6, p.y - r - 9.4, w + 1.2, h + 1.2, 2.2); ctx.fill();
                ctx.fillStyle = hpR > 0.5 ? '#4ee38a' : (hpR > 0.25 ? '#ffc24a' : '#ff5a4a');
                roundRect(ctx, p.x - w / 2, p.y - r - 8.8, Math.max(1.6, w * Math.max(0.02, hpR)), h, 2); ctx.fill();
                if (selected) {
                    ctx.font = '900 9.5px "Noto Sans KR", sans-serif';
                    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8, 8, 14, 0.9)';
                    ctx.strokeText(sq.name, p.x, p.y - r - 15);
                    ctx.fillStyle = 'rgba(255, 244, 200, 0.98)';
                    ctx.textAlign = 'center';
                    ctx.fillText(sq.name, p.x, p.y - r - 15);
                }
            }, { rgb: rgb, crown: hasHero });
        });

        // --- town badges on top ---
        badgeQueue.forEach(function (b) {
            ctx.globalAlpha = b.alpha;
            drawBadge(b.text, b.cx, b.cy, b.fg, b.bg, gk);
        });
        ctx.globalAlpha = 1;

        // --- floats ---
        for (let i = 0; i < state.floats.length; i++) {
            const f = state.floats[i];
            const k = f.life / f.dur;
            const p = toScreen(f.x, f.y - k * 16);
            ctx.globalAlpha = Math.max(0, 1 - k * k);
            ctx.font = '900 ' + f.size + 'px "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
            ctx.strokeText(f.text, p.x, p.y);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, p.x, p.y);
            ctx.globalAlpha = 1;
        }
    }

    function drawBadge(text, cx, cy, fg, bg, k) {
        k = k || 1;
        ctx.font = '800 ' + (9 * k).toFixed(1) + 'px "Noto Sans KR", sans-serif';
        const w = ctx.measureText(text).width + 11 * k;
        const h = 14.5 * k;
        const x = cx - w / 2;
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        roundRect(ctx, x, cy - h / 2 + 1.2, w, h, h / 2); ctx.fill();
        ctx.fillStyle = bg;
        roundRect(ctx, x, cy - h / 2, w, h, h / 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 232, 180, 0.52)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        roundRect(ctx, x + 2 * k, cy - h / 2 + 1.2 * k, w - 4 * k, h * 0.36, h * 0.18); ctx.fill();
        ctx.fillStyle = fg;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, cy + 0.5);
    }

    function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    // ---------------- pointer ----------------
    function pointerDown(clientX, clientY) {
        if (!state.visible || !save) return null;
        const p = clientToMap(clientX, clientY);
        // 판정 반지름은 화면 px 기준 — 지도가 작아져도(드로어 열림 · 짧은 화면) 손가락 크기로 누를 수 있게
        const pxToMap = 1 / Math.max(0.2, state.scale);
        // 1. 가장 가까운 거점 (터치 반지름 26px)
        let hitTown = null, townD = 26 * pxToMap;
        WORLD_TOWNS.forEach(function (t) {
            const d = dist(p.x, p.y, t.x, t.y);
            if (d < townD) { townD = d; hitTown = t; }
        });
        // 2. 가장 가까운 아군 부대 토큰 (터치 반지름 20px)
        let hitSq = null, bestD = 20 * pxToMap;
        aliveSquads().forEach(function (sq) {
            const d = dist(p.x, p.y, sq.pos.x, sq.pos.y);
            if (d < bestD) { bestD = d; hitSq = sq; }
        });
        // 거점 위에 부대가 주차(집결)해 있어도, 거점이 손가락에 더 가까우면 거점을 먼저 연다
        // (심연의 마왕성 위에 1부대가 서 있어도 탭 → 마왕성 드로어가 열려 ⚔ 전투 진입 가능)
        if (hitTown && (!hitSq || townD <= bestD)) {
            state.selectedTownId = hitTown.id;
            if (state.selectedSquadId) {
                const sq = ROSTER.getSquad(save, state.selectedSquadId);
                if (sq && !sq.dispatchTown) {
                    const parked = dist(sq.pos.x, sq.pos.y, hitTown.x, hitTown.y) <= 12;
                    const heading = sq.target && sq.state === 'march' && sq.destTown === hitTown.id;
                    if (!parked && !heading) {
                        const off = hitTown.x < 180 ? 6 : -6;
                        orderMarch(sq.id, hitTown.x + off, hitTown.y + 4, hitTown.id);
                    }
                }
            }
            if (hooks.onSelectTown) hooks.onSelectTown(hitTown.id);
            if (hooks.onChange) hooks.onChange();
            return { type: 'town', id: hitTown.id };
        }
        if (hitSq) {
            selectSquad(hitSq.id);
            return { type: 'squad', id: hitSq.id };
        }
        // 3. enemy token
        let hitEnemy = null, ed = 18 * pxToMap;
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            const d = dist(p.x, p.y, e.pos.x, e.pos.y);
            if (d < ed) { ed = d; hitEnemy = e; }
        });
        if (hitEnemy) {
            state.selectedTownId = hitEnemy.townId;
            if (hooks.onSelectTown) hooks.onSelectTown(hitEnemy.townId);
            if (hooks.onChange) hooks.onChange();
            return { type: 'enemy', id: hitEnemy.id };
        }
        // 4. empty ground → march selected squad there
        if (state.selectedSquadId) {
            const sq = ROSTER.getSquad(save, state.selectedSquadId);
            if (sq && ROSTER.squadAlive(save, sq.id).length) {
                orderMarch(sq.id, p.x, p.y, null);
                return { type: 'march', x: Math.round(p.x), y: Math.round(p.y), squad: sq.id };
            }
        }
        state.selectedTownId = null;
        if (hooks.onSelectTown) hooks.onSelectTown(null);
        if (hooks.onChange) hooks.onChange();
        return { type: 'none' };
    }

    // ---------------- lifecycle ----------------
    function setAutoPause(on) {
        on = !!on;
        if (on === state.autoPaused) return state.autoPaused;
        if (on) {
            state.speedBeforeAutoPause = state.speed;
            state.autoPaused = true;
        } else {
            const prev = state.speedBeforeAutoPause;
            state.autoPaused = false;
            state.speedBeforeAutoPause = null;
            if (prev === 0 || prev === 1 || prev === 2) state.speed = prev;
        }
        if (hooks.onSpeed) hooks.onSpeed(state.speed);
        if (hooks.onChange) hooks.onChange();
        return state.autoPaused;
    }

    function show() {
        state.visible = true;
        state.paused = false;   // 자동 정지(autoPaused)는 유지 — 모달이 닫힐 때 해제된다
        state.lastReal = performance.now();
        state.now = performance.now();
        resize();
        syncEnemies();
        if (!state.selectedSquadId || !ROSTER.getSquad(save, state.selectedSquadId)) {
            const ls = aliveSquads()[0];
            state.selectedSquadId = ls ? ls.id : (save.squads[0] ? save.squads[0].id : null);
        }
        if (state.invasionTimer <= 0) state.invasionTimer = 5000;
        const off = applyOfflineProgress();
        if (off && hooks.onOffline) hooks.onOffline(off);
        if (hooks.onChange) hooks.onChange();
    }

    function hide() {
        state.visible = false;
        state.autoPaused = false;
        state.speedBeforeAutoPause = null;
        if (save) save.lastWorldTick = nowMs();
        if (opts.persist) opts.persist();
    }

    function setSpeed(sp) {
        state.speed = sp === 0 ? 0 : (sp === 2 ? 2 : 1);
        if (hooks.onSpeed) hooks.onSpeed(state.speed);
        if (hooks.onChange) hooks.onChange();
    }

    function reset() {
        state.enemies = [];
        state.floats = [];
        state.invasionTimer = 5000;
        state.selectedSquadId = null;
        state.selectedTownId = null;
        state.trainingAcc = {};
        state.floatAcc = {};
        state.battleLockUntil = 0;
        state.paused = false;
        state.autoPaused = false;
        state.speedBeforeAutoPause = null;
        state.mapTime = 0;
        state.invasionCount = 0;
        state.offlineDone = false;
    }

    return {
        state: state,
        W: W, H: H,
        show: show, hide: hide, resize: resize, update: update, draw: draw,
        pointerDown: pointerDown,
        setSpeed: setSpeed, getSpeed: function () { return state.speed; },
        setAutoPause: setAutoPause, invasionsAllowed: invasionsAllowed,
        selectSquad: selectSquad, selectTown: selectTown,
        get selectedSquadId() { return state.selectedSquadId; },
        get selectedTownId() { return state.selectedTownId; },
        get speed() { return state.speed; },
        orderMarch: orderMarch, dispatchSquad: dispatchSquad, recallSquad: recallSquad,
        gatherAllForTown: gatherAllForTown, assaultTown: assaultTown, engageEnemy: engageEnemy,
        onBattleStart: onBattleStart, onBattleEnd: onBattleEnd,
        syncEnemies: syncEnemies, setSave: setSave, reset: reset,
        aliveSquads: aliveSquads, townSquads: townSquads, siegeStatus: siegeStatus,
        squadSummary: squadSummary, levelCue: levelCue,
        enemyById: enemyById, launchInvasion: launchInvasion,
        applyOfflineProgress: applyOfflineProgress,
        trainRateAt: function (townId) { return trainRate(TOWN_MAP[townId] || null); },
        addFloat: addFloat,
        getEnemies: function () { return state.enemies; },
        getTown: function (id) { return TOWN_MAP[id] || null; },
        towns: WORLD_TOWNS, roads: ROAD_LIST,
        toScreen: toScreen, clientToMap: clientToMap,
        rallyPoint: rallyPoint
    };
}
