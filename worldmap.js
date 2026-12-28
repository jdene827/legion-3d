// ============================================================
//  LEGION 3D — v8 Full-screen Living Continent engine
//  Painted continent map (assets/art/worldmap-bg.webp), 16 strongholds,
//  5 rival factions + emergent rebel factions (반란), dynamic Voronoi
//  territory fills & glowing frontier borders, drag/pinch camera +
//  minimap, town 민심(order) & rebellions, AI-vs-AI wars, roaming
//  enemy squads + invasions, dispatch training (+EXP/offline),
//  speed pill (⏸ / 1× / 2×) and boss-siege readiness.
// ============================================================
import { FQ4, WORLD_TOWNS, WORLD_SIZE, ENEMY_SQUAD_DEFS, WORLD_FACTIONS, REBEL_POOL } from './data.js';
import * as ROSTER from './soldiers.js';

const TOWN_MAP = {};
WORLD_TOWNS.forEach(function (t) { TOWN_MAP[t.id] = t; });
const BG_URL = 'assets/art/worldmap-bg.webp';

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

// ---------------- 🏴 야전 부대 (Field Patrols) — 도로·들판을 돌아다니는 사냥감 ----------------
// 마을 수비(침공 방어)만 기다리지 않고, 지도 위를 돌아다니는 산적단·정찰대·야전 부대를
// 탭하거나 행군으로 들이받아 즉시 야전(YAJEON) 전투로 렙업할 수 있게 한다.
// 구역별로 초반(Lv.1~2, 본진 근처) · 중반(Lv.3~5) · 후반(Lv.6~9) 난이도가 고르게 유지된다.
const FIELD_ZONE_SPECS = [
    { key: 'early', tier: 1, lvMin: 1, lvMax: 2, count: 2, respawnMs: [6500, 9500] },
    { key: 'mid', tier: 3, lvMin: 3, lvMax: 5, count: 2, respawnMs: [9000, 13000] },
    { key: 'late', tier: 5, lvMin: 6, lvMax: 9, count: 1, respawnMs: [12000, 17000] }
];
const FIELD_PATROL_KINDS = [
    { key: 'bandit', name: '산적단', icon: '🗡️', color: '#c2542b' },
    { key: 'scout', name: '정찰대', icon: '🏹', color: '#b8862a' },
    { key: 'warband', name: '야전 부대', icon: '⚔️', color: '#b03a3a' },
    { key: 'raider', name: '약탈꾼 무리', icon: '🏴', color: '#8e3d6b' }
];
// 도로를 구역(초반/중반/후반)으로 분류 — 양 끝 거점 tier 기준
const ROAD_ZONES = (function () {
    const zones = { early: [], mid: [], late: [] };
    ROAD_LIST.forEach(function (r) {
        const a = TOWN_MAP[r.a], b = TOWN_MAP[r.b];
        if (!a || !b) return;
        // 너무 짧은 도로(예: 본진↔남쪽 나루터 43)는 중앙에 서면 거점 라벨과 겹치므로 제외
        if (Math.hypot(a.x - b.x, a.y - b.y) < 50) return;
        const ta = a.tier || 0, tb = b.tier || 0;
        const mx = Math.max(ta, tb);
        if (mx >= 4) zones.late.push(r);
        else if (r.a === 'home' || r.b === 'home' || (ta <= 1 && tb <= 1)) zones.early.push(r);
        else zones.mid.push(r);
    });
    if (!zones.early.length) zones.early = ROAD_LIST.slice(0, 3);
    if (!zones.mid.length) zones.mid = ROAD_LIST.slice(0, Math.min(4, ROAD_LIST.length));
    if (!zones.late.length) zones.late = ROAD_LIST.slice(-2);
    return zones;
})();
// 도로 곡선(quadratic) 위의 점 — drawRoads 와 같은 제어점을 써서 부대가 실제 점선 도로 위를 걷는다
function roadPointOnCurve(road, t) {
    const a = TOWN_MAP[road.a], b = TOWN_MAP[road.b];
    if (!a || !b) return { x: 0, y: 0 };
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const bend = len * 0.07;
    const mx = (a.x + b.x) / 2 + (-dy / len) * bend, my = (a.y + b.y) / 2 + (dx / len) * bend;
    const u = 1 - t;
    return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
}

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

// ---------------- colour helpers ----------------
function hexToRgbArr(hex) {
    let h = String(hex || '#888888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hexRgb(hex) { const c = hexToRgbArr(hex); return c[0] + ',' + c[1] + ',' + c[2]; }
function shadeHex(hex, mul) {
    const c = hexToRgbArr(hex);
    return 'rgb(' + clamp(Math.round(c[0] * mul), 0, 255) + ',' + clamp(Math.round(c[1] * mul), 0, 255) + ',' + clamp(Math.round(c[2] * mul), 0, 255) + ')';
}
function mixHex(hex, to, t) {
    const c = hexToRgbArr(hex);
    const k = clamp(t, 0, 1);
    return 'rgb(' + Math.round(c[0] + (to - c[0]) * k) + ',' + Math.round(c[1] + (to - c[1]) * k) + ',' + Math.round(c[2] + (to - c[2]) * k) + ')';
}
function shiftHue(hex, deg) {
    const c = hexToRgbArr(hex).map(function (v) { return v / 255; });
    const max = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
    let h = 0, s = 0; const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === c[0]) h = (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0);
        else if (max === c[1]) h = (c[2] - c[0]) / d + 2;
        else h = (c[0] - c[1]) / d + 4;
        h /= 6;
    }
    h = ((h + deg / 360) % 1 + 1) % 1;
    function hue2rgb(p, q, t) {
        if (t < 0) t += 1; if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    }
    let r, g, b;
    if (s === 0) { r = g = b = l; }
    else {
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
    }
    const toHex = function (v) { return ('0' + Math.round(v * 255).toString(16)).slice(-2); };
    return '#' + toHex(r) + toHex(g) + toHex(b);
}

const DEFAULT_PATROL_RADIUS = 15;
const TER_W = 360, TER_H = 480;      // Voronoi ownership grid (1 world unit / cell)
const TER_REVEAL = 88, TER_FADE = 42; // territory glow fades out beyond this distance from its town

export function createWorldMap(opts) {
    const canvas = opts.canvas;
    const ctx = canvas.getContext('2d');
    const minimapCanvas = opts.minimap || null;
    let hooks = opts.hooks || {};
    let save = opts.getSave ? opts.getSave() : null;

    const W = WORLD_SIZE.w, H = WORLD_SIZE.h;
    const HOME = TOWN_MAP.home || WORLD_TOWNS[0];

    const state = {
        visible: false,
        dpr: 1,
        speed: 1,
        cam: { cx: HOME.x, cy: H / 2, s: 1, minS: 1, maxS: 4, coverS: 1, init: false },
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
        fieldPatrols: [],               // 🏴 야전 부대 (필드 사냥감)
        fieldSeq: 0,
        fieldKills: 0,                  // 격파한 야전 부대 수 (검증용)
        lastFieldKill: null,
        regenAcc: {},
        floatAcc: {},
        offlineReport: null,
        offlineDone: false,
        now: 0,
        // ---- living continent systems ----
        territoryDirty: true,
        territoryVersion: 0,
        minimapDirty: true,
        minimapAcc: 0,
        aiWarTimer: 16,
        aiMarches: [],
        aiLock: {},
        aiSeq: 0,
        aiWarCount: 0,
        aiBattleCount: 0,
        aiCaptureCount: 0,
        rebellionCount: 0,
        lastRebellion: null,
        lastAIEvent: null,
        orderTick: 0
    };

    // background art (optimized painted continent)
    const bgImg = new Image();
    let bgReady = false;
    bgImg.onload = function () { bgReady = true; state.minimapDirty = true; };
    bgImg.onerror = function () { bgReady = false; };
    bgImg.src = BG_URL;

    // territory overlay canvases
    const terFillCanvas = document.createElement('canvas'); terFillCanvas.width = TER_W; terFillCanvas.height = TER_H;
    const terFillCtx = terFillCanvas.getContext('2d');
    const terBorderCanvas = document.createElement('canvas'); terBorderCanvas.width = TER_W; terBorderCanvas.height = TER_H;
    const terBorderCtx = terBorderCanvas.getContext('2d');
    const terOverlay = document.createElement('canvas'); terOverlay.width = TER_W * 4; terOverlay.height = TER_H * 4;
    const terOverlayCtx = terOverlay.getContext('2d');

    function nowMs() { return Date.now(); }
    function simNow() { return performance.now(); }
    function cssW() { return Math.max(160, canvas.width / state.dpr); }
    function cssH() { return Math.max(160, canvas.height / state.dpr); }

    // ---------------- camera ----------------
    function clampCamera() {
        const cw = cssW(), ch = cssH(), s = state.cam.s;
        const viewW = cw / s, viewH = ch / s;
        if (viewW >= W) state.cam.cx = W / 2;
        else state.cam.cx = clamp(state.cam.cx, viewW / 2, W - viewW / 2);
        if (viewH >= H) state.cam.cy = H / 2;
        else state.cam.cy = clamp(state.cam.cy, viewH / 2, H - viewH / 2);
    }
    function resetCamera() {
        const cw = cssW(), ch = cssH();
        state.cam.s = state.cam.coverS || 1;
        state.cam.cx = HOME.x;
        state.cam.cy = HOME.y - 40;
        clampCamera();
        state.cam.init = true;
    }
    function centerOn(wx, wy) {
        state.cam.cx = wx; state.cam.cy = wy;
        clampCamera();
        state.minimapDirty = true;
    }
    function zoomAtClient(clientX, clientY, factor) {
        const rect = canvas.getBoundingClientRect();
        const sx = clientX - rect.left - cssW() / 2;
        const sy = clientY - rect.top - cssH() / 2;
        const s0 = state.cam.s;
        const ns = clamp(s0 * factor, state.cam.minS, state.cam.maxS);
        if (ns === s0) return;
        const wx = state.cam.cx + sx / s0;
        const wy = state.cam.cy + sy / s0;
        state.cam.s = ns;
        state.cam.cx = wx - sx / ns;
        state.cam.cy = wy - sy / ns;
        clampCamera();
        state.minimapDirty = true;
    }
    function toScreen(x, y) {
        const s = state.cam.s;
        return { x: (x - state.cam.cx) * s + cssW() / 2, y: (y - state.cam.cy) * s + cssH() / 2 };
    }
    function clientToMap(cx, cy) {
        const rect = canvas.getBoundingClientRect();
        const lx = cx - rect.left, ly = cy - rect.top;
        const s = state.cam.s;
        return { x: (lx - cssW() / 2) / s + state.cam.cx, y: (ly - cssH() / 2) / s + state.cam.cy };
    }

    function resize() {
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(160, Math.round(rect.width) || 390);
        const ch = Math.max(160, Math.round(rect.height) || 844);
        state.dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(cw * state.dpr);
        canvas.height = Math.round(ch * state.dpr);
        const coverS = Math.max(cw / W, ch / H);
        const containS = Math.min(cw / W, ch / H);
        state.cam.coverS = coverS;
        state.cam.minS = Math.min(containS, coverS);
        state.cam.maxS = coverS * 2.6;
        if (!state.cam.init) {
            resetCamera();
        } else {
            state.cam.s = clamp(state.cam.s, state.cam.minS, state.cam.maxS);
            clampCamera();
        }
        if (minimapCanvas) {
            minimapCanvas.width = 152; minimapCanvas.height = 200;
            state.minimapDirty = true;
        }
    }

    // ---------------- factions / ownership / order ----------------
    function normalizeWorld() {
        if (!save) return null;
        if (!save.worldFactions || typeof save.worldFactions !== 'object') save.worldFactions = {};
        const sf = save.worldFactions;
        if (!sf.owner || typeof sf.owner !== 'object') sf.owner = {};
        if (!sf.order || typeof sf.order !== 'object') sf.order = {};
        if (!Array.isArray(sf.dynamic)) sf.dynamic = [];
        if (typeof sf.seq !== 'number') sf.seq = 0;
        if (!Array.isArray(save.captured)) save.captured = ['home'];
        WORLD_TOWNS.forEach(function (t) {
            const isPlayer = save.captured.indexOf(t.id) !== -1;
            if (isPlayer) sf.owner[t.id] = 'player';
            else if (!sf.owner[t.id] || sf.owner[t.id] === 'player') sf.owner[t.id] = t.owner || 'emerald';
            if (typeof sf.order[t.id] !== 'number' || !isFinite(sf.order[t.id])) sf.order[t.id] = 100;
            if (t.id === 'home') { sf.owner[t.id] = 'player'; sf.order[t.id] = 100; }
        });
        return sf;
    }
    function getFaction(id) {
        if (!id) return WORLD_FACTIONS[0];
        for (let i = 0; i < WORLD_FACTIONS.length; i++) if (WORLD_FACTIONS[i].id === id) return WORLD_FACTIONS[i];
        const dyn = (save && save.worldFactions && save.worldFactions.dynamic) || [];
        for (let i = 0; i < dyn.length; i++) if (dyn[i].id === id) return dyn[i];
        return WORLD_FACTIONS[0];
    }
    function ownerOf(townId) {
        if (!save) return 'emerald';
        if (townId === 'home') return 'player';
        if (save.captured.indexOf(townId) !== -1) return 'player';
        const sf = save.worldFactions;
        if (sf && sf.owner && sf.owner[townId]) return sf.owner[townId];
        const t = TOWN_MAP[townId];
        return t ? (t.owner || 'emerald') : 'emerald';
    }
    function orderOf(townId) {
        const sf = save && save.worldFactions;
        const v = sf && sf.order ? sf.order[townId] : undefined;
        return typeof v === 'number' && isFinite(v) ? v : 100;
    }
    function setTownOwner(townId, factionId, o) {
        if (!save || !TOWN_MAP[townId]) return false;
        const sf = normalizeWorld();
        if (factionId === 'player') {
            if (save.captured.indexOf(townId) === -1) save.captured.push(townId);
        } else {
            const idx = save.captured.indexOf(townId);
            if (idx !== -1 && townId !== 'home') save.captured.splice(idx, 1);
        }
        sf.owner[townId] = factionId;
        if (o && typeof o.order === 'number') sf.order[townId] = clamp(o.order, 0, 100);
        state.territoryDirty = true;
        state.minimapDirty = true;
        syncEnemies();
        return true;
    }
    function factionTownCounts() {
        const counts = {};
        WORLD_TOWNS.forEach(function (t) {
            const o = ownerOf(t.id);
            counts[o] = (counts[o] || 0) + 1;
        });
        return counts;
    }

    // ---------------- Voronoi territory overlay ----------------
    function rebuildTerritory() {
        state.territoryDirty = false;
        state.territoryVersion++;
        const n = WORLD_TOWNS.length;
        const cellOwner = new Array(TER_W * TER_H);
        const cellAlpha = new Float32Array(TER_W * TER_H);
        const fRgb = {};
        function rgbOf(id) { if (!fRgb[id]) fRgb[id] = hexToRgbArr(getFaction(id).color); return fRgb[id]; }
        for (let gy = 0; gy < TER_H; gy++) {
            const wy = (gy + 0.5) * H / TER_H;
            for (let gx = 0; gx < TER_W; gx++) {
                const wx = (gx + 0.5) * W / TER_W;
                let bi = -1, bd = 1e9;
                for (let i = 0; i < n; i++) {
                    const t = WORLD_TOWNS[i];
                    const dx = wx - t.x, dy = wy - t.y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d < bd) { bd = d; bi = i; }
                }
                if (bi < 0) continue;
                const a = clamp((TER_REVEAL - bd) / TER_FADE, 0, 1);
                if (a <= 0.02) continue;
                const idx = gy * TER_W + gx;
                cellOwner[idx] = ownerOf(WORLD_TOWNS[bi].id);
                cellAlpha[idx] = a;
            }
        }
        const fImg = terFillCtx.createImageData(TER_W, TER_H);
        const fd = fImg.data;
        const bImg = terBorderCtx.createImageData(TER_W, TER_H);
        const bd = bImg.data;
        for (let gy = 0; gy < TER_H; gy++) {
            for (let gx = 0; gx < TER_W; gx++) {
                const idx = gy * TER_W + gx;
                const ow = cellOwner[idx];
                if (!ow) continue;
                const rgb = rgbOf(ow);
                const p = idx * 4;
                fd[p] = rgb[0]; fd[p + 1] = rgb[1]; fd[p + 2] = rgb[2];
                fd[p + 3] = Math.round(cellAlpha[idx] * 92);
                if (cellAlpha[idx] > 0.30) {
                    let border = false;
                    if (gx + 1 < TER_W) { const j = idx + 1; if (cellOwner[j] && cellOwner[j] !== ow && cellAlpha[j] > 0.30) border = true; }
                    if (!border && gy + 1 < TER_H) { const j = idx + TER_W; if (cellOwner[j] && cellOwner[j] !== ow && cellAlpha[j] > 0.30) border = true; }
                    if (border) {
                        bd[p] = Math.min(255, Math.round(rgb[0] * 0.9 + 24));
                        bd[p + 1] = Math.min(255, Math.round(rgb[1] * 0.9 + 24));
                        bd[p + 2] = Math.min(255, Math.round(rgb[2] * 0.9 + 24));
                        bd[p + 3] = 255;
                    }
                }
            }
        }
        terFillCtx.putImageData(fImg, 0, 0);
        terBorderCtx.putImageData(bImg, 0, 0);
        const ow2 = TER_W * 4, oh2 = TER_H * 4;
        terOverlayCtx.setTransform(1, 0, 0, 1, 0, 0);
        terOverlayCtx.clearRect(0, 0, ow2, oh2);
        terOverlayCtx.imageSmoothingEnabled = true;
        terOverlayCtx.drawImage(terFillCanvas, 0, 0, ow2, oh2);
        terOverlayCtx.save();
        try { terOverlayCtx.filter = 'blur(4px)'; } catch (e) {}
        terOverlayCtx.globalAlpha = 0.6;
        terOverlayCtx.drawImage(terBorderCanvas, 0, 0, ow2, oh2);
        try { terOverlayCtx.filter = 'none'; } catch (e) {}
        terOverlayCtx.globalAlpha = 0.92;
        terOverlayCtx.drawImage(terBorderCanvas, 0, 0, ow2, oh2);
        terOverlayCtx.restore();
        state.minimapDirty = true;
    }

    // ---------------- save sync ----------------
    function setSave(s) { save = s; normalizeWorld(); state.territoryDirty = true; state.minimapDirty = true; }

    function syncEnemies() {
        if (!save) return;
        normalizeWorld();
        if (!state.enemies) state.enemies = [];
        state.enemies = state.enemies.filter(function (e) { return ownerOf(e.townId) !== 'player'; });
        WORLD_TOWNS.forEach(function (t) {
            if (ownerOf(t.id) === 'player') return;
            const owner = ownerOf(t.id);
            const f = getFaction(owner);
            const def = ENEMY_SQUAD_DEFS[t.id] || { name: t.name + ' 수비대', icon: f.emblem || '💀', race: 'undead' };
            let e = state.enemies.find(function (x) { return x.townId === t.id; });
            const nm = f.name + ' ' + t.name + ' 수비대';
            const hx = t.x + (t.x < 180 ? 24 : -24), hy = t.y - 14;
            if (!e) {
                e = {
                    id: 'e_' + t.id, townId: t.id, factionId: owner, name: nm, icon: f.emblem || def.icon || '💀', race: def.race || 'undead',
                    tier: t.tier, homeX: hx, homeY: hy,
                    pos: { x: hx, y: hy },
                    state: 'patrol', patrol: null, nextPatrolAt: 0,
                    invTownId: null, invStartAt: 0, immuneUntil: 0, respawnAt: 0,
                    path: null, pathIdx: 0,
                    facing: 0
                };
                state.enemies.push(e);
            } else {
                e.factionId = owner;
                e.icon = f.emblem || e.icon;
                e.name = nm;
                e.tier = t.tier;
                if (e.state !== 'invade' && !e.respawnAt) { e.homeX = hx; e.homeY = hy; }
            }
        });
    }

    // ---------------- 🏴 야전 부대 (field patrols) ----------------
    function buildFieldPatrol(spec) {
        const roads = ROAD_ZONES[spec.key] && ROAD_ZONES[spec.key].length ? ROAD_ZONES[spec.key] : ROAD_LIST;
        let road = roads[Math.floor(Math.random() * roads.length)] || ROAD_LIST[0];
        // 같은 구역의 다른 야전 부대와 같은 도로를 피해서 고르게 배치
        for (let tries = 0; tries < 5; tries++) {
            const cand = roads[Math.floor(Math.random() * roads.length)] || ROAD_LIST[0];
            const dup = (state.fieldPatrols || []).some(function (q) { return q && !q.respawnAt && q.road && q.road.a === cand.a && q.road.b === cand.b; });
            if (!dup) { road = cand; break; }
            road = cand;
        }
        const kind = FIELD_PATROL_KINDS[Math.floor(Math.random() * FIELD_PATROL_KINDS.length)];
        const level = spec.lvMin + Math.floor(Math.random() * (spec.lvMax - spec.lvMin + 1));
        const size = clamp(7 + level - (spec.key === 'late' ? 1 : 0), 7, 16);
        const t0 = 0.46 + Math.random() * 0.08;
        const pt = roadPointOnCurve(road, t0);
        state.fieldSeq = (state.fieldSeq || 0) + 1;
        return {
            id: 'fp_' + state.fieldSeq,
            zone: spec.key, tier: spec.tier,
            level: level, kind: kind.key, name: kind.name, icon: kind.icon, color: kind.color,
            size: size,
            road: { a: road.a, b: road.b },
            t: t0, dir: Math.random() < 0.5 ? 1 : -1,
            speed: 4.4 + Math.random() * 1.8 + (spec.key === 'mid' ? 0.6 : 0),
            pos: { x: clamp(pt.x, 10, W - 10), y: clamp(pt.y, 10, H - 10) },
            facing: 0,
            inBattle: false, respawnAt: 0, immuneUntil: 0,
            reward: {
                exp: 20 + level * 15,
                gold: 80 + level * 35 + size * 6,
                food: 40 + level * 18,
                iron: 15 + level * 10
            }
        };
    }
    function syncFieldPatrols() {
        if (!save) return;
        if (!Array.isArray(state.fieldPatrols)) state.fieldPatrols = [];
        FIELD_ZONE_SPECS.forEach(function (spec) {
            const have = state.fieldPatrols.filter(function (p) { return p.zone === spec.key; }).length;
            for (let i = have; i < spec.count; i++) state.fieldPatrols.push(buildFieldPatrol(spec));
        });
    }
    function fieldPatrolById(id) {
        return state.fieldPatrols.find(function (p) { return p.id === id; }) || null;
    }
    function fieldPatrolAnchorNode(p) {
        const a = TOWN_MAP[p.road.a], b = TOWN_MAP[p.road.b];
        if (!a) return b || HOME;
        if (!b) return a;
        return dist(p.pos.x, p.pos.y, a.x, a.y) <= dist(p.pos.x, p.pos.y, b.x, b.y) ? a : b;
    }
    // 🏴 야전 부대 탭/접촉 → 즉시 야전(skirmish) 전투. 선택 부대(영웅 보유·비파견) 우선 + 근처의 다른 대기 부대 최대 2개 합류
    function engageFieldPatrol(patrolId, preferSquadId) {
        const p = fieldPatrolById(patrolId);
        if (!p || p.respawnAt || p.inBattle) return false;
        if (state.battleLockUntil > simNow()) return false;
        if (nowMs() < p.immuneUntil) {
            if (hooks.onToast) hooks.onToast('⏳ 방금 교전한 야전 부대 — ' + Math.ceil((p.immuneUntil - nowMs()) / 1000) + '초 후 다시 도전');
            return false;
        }
        const ready = aliveSquads().filter(function (q) { return !q.dispatchTown; });
        const led = heroLed(ready);
        if (!led.length) {
            if (ready.length) {
                if (hooks.onToast) hooks.onToast('⚠ 영웅 없는 부대는 전투 불가 — 🏰 본진에서 영웅을 배치하세요');
                if (hooks.onBlocked) hooks.onBlocked({ reason: 'no_hero', patrolId: p.id });
            } else if (hooks.onToast) {
                hooks.onToast('🚩 모든 부대가 파견 중입니다 — ↩ 복귀 후 야전 출전!');
                if (hooks.onBlocked) hooks.onBlocked({ reason: 'all_dispatched', patrolId: p.id });
            }
            return false;
        }
        const pref = preferSquadId || state.selectedSquadId;
        const sorted = led.slice().sort(function (a, b) {
            if (a.id === pref) return -1;
            if (b.id === pref) return 1;
            return dist(a.pos.x, a.pos.y, p.pos.x, p.pos.y) - dist(b.pos.x, b.pos.y, p.pos.x, p.pos.y);
        });
        const squads = [sorted[0].id];
        sorted.slice(1).forEach(function (q) {
            if (squads.length >= 3) return;
            if (dist(q.pos.x, q.pos.y, p.pos.x, p.pos.y) <= 26) squads.push(q.id);
        });
        const node = fieldPatrolAnchorNode(p);
        return launchBattle({ mode: 'skirmish', townId: node.id, squads: squads, enemySquadId: null, fieldPatrolId: p.id });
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
    function bounceFromEnemyTown(sq, town) {
        const home = HOME;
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
        const home = HOME;
        const baseAng = Math.atan2(home.y - town.y, home.x - town.x);
        const ang = baseAng + (idx - 2) * 0.52;
        const r = 22 + (idx % 2) * 5;
        return { x: clamp(town.x + Math.cos(ang) * r, 14, W - 14), y: clamp(town.y + Math.sin(ang) * r, 14, H - 14) };
    }

    function orderMarch(squadId, x, y, townId, rallyTownId) {
        const sq = ROSTER.getSquad(save, squadId);
        if (!sq) return false;
        if (!ROSTER.squadAlive(save, squadId).length) return false;
        sq.dispatchTown = null;
        sq.dispatchSince = 0;
        sq.target = { x: clamp(x, 10, W - 10), y: clamp(y, 10, H - 10) };
        sq.destTown = townId || null;
        sq.rallyTown = townId ? null : (rallyTownId || null);
        sq.state = 'march';
        sq.trail = [];
        if (hooks.onChange) hooks.onChange();
        return true;
    }

    function dispatchSquad(squadId, townId) {
        if (ownerOf(townId) !== 'player') return false;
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
        if (hooks.onToast) hooks.onToast('🛡 ' + squadId + '부대 · ' + sq.name + ' → ' + t.icon + ' ' + t.name + ' 파견 수련 (병사당 +' + Math.round(trainRate(t) * 3600) + ' EXP/h · 민심 회복)');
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
        if (!t || ownerOf(townId) === 'player') return false;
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
            return !q.dispatchTown && dist(q.pos.x, q.pos.y, e.pos.x, e.pos.y) <= 40;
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
        if (params && params.enemySquadId) {
            const e = enemyById(params.enemySquadId);
            if (e) e.inBattle = true;
        }
        if (params && params.fieldPatrolId) {
            const p = fieldPatrolById(params.fieldPatrolId);
            if (p) p.inBattle = true;
        }
    }

    function onBattleEnd(res) {
        state.paused = false;
        state.battleLockUntil = simNow() + 2200;
        if (!res) return;
        const now = nowMs();
        if (res.mode === 'assault' && res.victory && res.townId) {
            const t = TOWN_MAP[res.townId];
            setTownOwner(res.townId, 'player', { order: 68 });
            (res.squads || []).forEach(function (sid, i) {
                const sq = ROSTER.getSquad(save, sid);
                if (!sq) return;
                const rp = rallyPoint(t, i);
                sq.pos.x = rp.x; sq.pos.y = rp.y;
                sq.target = null; sq.destTown = null; sq.state = 'idle'; sq.trail = [];
            });
            rebuildTerritory();
        } else if (res.victory && res.fieldPatrolId) {
            const p = fieldPatrolById(res.fieldPatrolId);
            if (p) {
                const spec = FIELD_ZONE_SPECS.find(function (s) { return s.key === p.zone; }) || FIELD_ZONE_SPECS[0];
                const delay = spec.respawnMs[0] + Math.random() * (spec.respawnMs[1] - spec.respawnMs[0]);
                p.inBattle = false;
                p.immuneUntil = 0;
                p.respawnAt = now + Math.round(delay);
                state.fieldKills = (state.fieldKills || 0) + 1;
                state.lastFieldKill = { id: p.id, name: p.name, zone: p.zone, level: p.level, at: state.mapTime };
                if (hooks.onToast) hooks.onToast('🏴 ' + p.icon + ' ' + p.name + ' Lv.' + p.level + ' 격파! 잠시 후 다른 도로에 다시 출현');
            }
        } else if (res.victory && res.enemySquadId) {
            const e = enemyById(res.enemySquadId);
            if (e) {
                e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.inBattle = false;
                e.respawnAt = now + 26000;
                e.pos.x = e.homeX; e.pos.y = e.homeY;
            }
        } else if (!res.victory) {
            (res.squads || []).forEach(function (sid, i) {
                const sq = ROSTER.getSquad(save, sid);
                if (!sq) return;
                if (sq.dispatchTown) { sq.state = 'garrison'; return; }
                sq.pos.x = clamp(HOME.x + (i - 1) * 20, 14, W - 14); sq.pos.y = HOME.y + 20;
                sq.target = null; sq.destTown = null; sq.state = 'idle'; sq.trail = [];
            });
            if (res.enemySquadId) {
                const e = enemyById(res.enemySquadId);
                if (e) { e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.inBattle = false; e.immuneUntil = now + 14000; }
            }
            if (res.fieldPatrolId) {
                const p = fieldPatrolById(res.fieldPatrolId);
                if (p) { p.inBattle = false; p.immuneUntil = now + 9000; }
            }
        }
        syncEnemies();
        if (hooks.onChange) hooks.onChange();
    }

    // ---------------- rebellion & AI wars ----------------
    function triggerRebellion(townId) {
        const t = TOWN_MAP[townId];
        if (!t || townId === 'home') return null;
        const sf = normalizeWorld();
        const usedNames = {}, usedColors = {};
        WORLD_FACTIONS.forEach(function (f) { usedNames[f.name] = 1; usedColors[f.color] = 1; });
        sf.dynamic.forEach(function (f) { usedNames[f.name] = 1; usedColors[f.color] = 1; });
        let pick = null;
        for (let i = 0; i < REBEL_POOL.length; i++) {
            const c = REBEL_POOL[i];
            if (!usedNames[c.name]) { pick = c; break; }
        }
        if (!pick) pick = { name: '반란군 ' + (sf.seq + 1), emblem: '🏴', color: REBEL_POOL[sf.dynamic.length % REBEL_POOL.length].color };
        let color = pick.color;
        let guard = 0;
        while (usedColors[color] && guard < 12) { color = shiftHue(color, 29 + guard * 13); guard++; }
        sf.seq = (sf.seq || 0) + 1;
        const fid = 'rebel_' + sf.seq;
        const faction = { id: fid, name: pick.name, color: color, emblem: pick.emblem || '🏴', rebel: true, ai: true, birthTown: townId, bornAt: Date.now() };
        sf.dynamic.push(faction);
        setTownOwner(townId, fid, { order: 100 });
        state.rebellionCount = (state.rebellionCount || 0) + 1;
        state.lastRebellion = { townId: townId, townName: t.name, factionId: fid, name: faction.name, color: color, emblem: faction.emblem, at: state.mapTime };
        rebuildTerritory();
        const msg = "🔥 [" + t.name + "]에서 반란! '" + faction.name + "' 독립!";
        if (hooks.onNews) hooks.onNews(msg, 'rebellion');
        else if (hooks.onToast) hooks.onToast(msg);
        if (hooks.onRebellion) hooks.onRebellion({ townId: townId, faction: faction });
        if (hooks.onChange) hooks.onChange();
        return faction;
    }

    function spawnAIMarch() {
        if (state.aiMarches.length >= 2) return false;
        const cands = [];
        ROAD_LIST.forEach(function (r) {
            [[r.a, r.b], [r.b, r.a]].forEach(function (pair) {
                const from = TOWN_MAP[pair[0]], to = TOWN_MAP[pair[1]];
                if (!from || !to) return;
                if (to.final || to.id === 'home' || from.final) return;
                const fa = ownerOf(from.id), fb = ownerOf(to.id);
                if (fa === fb || fa === 'player' || fb === 'player') return;
                if ((state.aiLock[to.id] || 0) > state.mapTime) return;
                if (state.aiMarches.some(function (m) { return m.to === to.id; })) return;
                cands.push({ from: from, to: to, fac: fa });
            });
        });
        if (!cands.length) return false;
        const pick = cands[Math.floor(Math.random() * cands.length)];
        const f = getFaction(pick.fac);
        state.aiSeq = (state.aiSeq || 0) + 1;
        const total = dist(pick.from.x, pick.from.y, pick.to.x, pick.to.y) || 1;
        state.aiMarches.push({
            id: 'ai_' + state.aiSeq, fac: pick.fac, color: f.color, emblem: f.emblem,
            from: pick.from.id, to: pick.to.id,
            pos: { x: pick.from.x, y: pick.from.y }, total: total, facing: 0,
            startedAt: state.mapTime
        });
        state.aiWarCount = (state.aiWarCount || 0) + 1;
        return true;
    }

    function resolveAIMarch(m) {
        const tgt = TOWN_MAP[m.to];
        if (!tgt) return null;
        const defOwner = ownerOf(tgt.id);
        if (defOwner === m.fac) return null;
        const counts = factionTownCounts();
        const atkN = counts[m.fac] || 1, defN = counts[defOwner] || 1;
        let p = 0.48 + 0.11 * (atkN - defN);
        if (orderOf(tgt.id) > 70) p -= 0.06;
        p = clamp(p, 0.22, 0.84);
        const win = Math.random() < p;
        const fa = getFaction(m.fac), fd = getFaction(defOwner);
        state.aiBattleCount = (state.aiBattleCount || 0) + 1;
        const ev = { from: m.from, to: m.to, attacker: m.fac, defender: defOwner, captured: win, at: state.mapTime, chance: Math.round(p * 100) };
        state.lastAIEvent = ev;
        if (win) {
            setTownOwner(tgt.id, m.fac, { order: 52 });
            state.aiLock[tgt.id] = state.mapTime + 22;
            state.aiCaptureCount = (state.aiCaptureCount || 0) + 1;
            rebuildTerritory();
            const msg = '⚔ ' + fa.emblem + ' ' + fa.name + '이(가) ' + tgt.icon + ' ' + tgt.name + ' 점령!';
            if (hooks.onNews) hooks.onNews(msg, 'war');
            else if (hooks.onToast) hooks.onToast(msg);
        } else {
            const sf = normalizeWorld();
            sf.order[tgt.id] = Math.min(100, (sf.order[tgt.id] || 0) + 6);
            if (hooks.onNews && Math.random() < 0.5) hooks.onNews('🛡 ' + fd.name + '이(가) ' + fa.name + '의 공격을 막아냈다', 'war');
        }
        if (hooks.onAIWar) hooks.onAIWar(ev);
        if (hooks.onChange) hooks.onChange();
        return ev;
    }

    function tickAISystems(dtSim) {
        // 1) advance AI armies
        for (let i = state.aiMarches.length - 1; i >= 0; i--) {
            const m = state.aiMarches[i];
            const tgt = TOWN_MAP[m.to];
            if (!tgt) { state.aiMarches.splice(i, 1); continue; }
            const dx = tgt.x - m.pos.x, dy = tgt.y - m.pos.y;
            const d = Math.hypot(dx, dy);
            const step = 24 * dtSim;
            if (d <= step + 0.5) {
                m.pos.x = tgt.x; m.pos.y = tgt.y;
                state.aiMarches.splice(i, 1);
                resolveAIMarch(m);
            } else {
                m.pos.x += (dx / d) * step; m.pos.y += (dy / d) * step;
                m.facing = Math.atan2(dy, dx);
            }
        }
        // 2) periodic AI-vs-AI war launches
        state.aiWarTimer -= dtSim;
        if (state.aiWarTimer <= 0) {
            state.aiWarTimer = 13 + Math.random() * 11;
            if (state.mapTime < 25) return;
            if (state.aiMarches.length >= 2) return;
            if (!spawnAIMarch()) state.aiWarTimer = 5;
        }
    }

    // ---------------- time ----------------
    function trainRate(town) {
        return FQ4.dispatchExpBase + FQ4.dispatchExpPerTier * (town ? town.tier : 0);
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
            if (ownerOf(sq.dispatchTown) !== 'player') { sq.dispatchTown = null; return; }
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

    // ---------------- update ----------------
    function update(dtRaw) {
        if (!state.visible || !save) return;
        const dt = Math.min(0.05, dtRaw || 0.016);
        for (let i = state.floats.length - 1; i >= 0; i--) {
            const f = state.floats[i];
            f.life += dt;
            if (f.life >= f.dur) state.floats.splice(i, 1);
        }
        if (state.paused || state.speed === 0 || state.autoPaused) { state.now = simNow(); return; }
        state.mapTime += dt;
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
                const town = TOWN_MAP[sq.dispatchTown];
                if (ownerOf(sq.dispatchTown) !== 'player') { sq.dispatchTown = null; sq.state = 'idle'; }
                else {
                    state.trainingAcc[sq.id] = (state.trainingAcc[sq.id] || 0) + trainRate(town) * simDt;
                    const whole = Math.floor(state.trainingAcc[sq.id]);
                    if (whole > 0) {
                        state.trainingAcc[sq.id] -= whole;
                        if (applyTraining(sq, whole, true)) dirty = true;
                        state.floatAcc['e' + sq.id + '_exp'] = (state.floatAcc['e' + sq.id + '_exp'] || 0) + whole;
                    }
                    state.floatAcc['e' + sq.id] = (state.floatAcc['e' + sq.id] || 0) + simDt;
                    if (state.floatAcc['e' + sq.id] > 1.6) {
                        state.floatAcc['e' + sq.id] = 0;
                        const shown = state.floatAcc['e' + sq.id + '_exp'] || 0;
                        state.floatAcc['e' + sq.id + '_exp'] = 0;
                        if (shown > 0) addFloat(sq.pos.x, sq.pos.y - 16, '+EXP ' + shown, '#9fe8ff', 10);
                    }
                    regenSquad(sq, simDt);
                }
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
                        if (ownerOf(arrivedTown) !== 'player') {
                            const sqs = townSquads(arrivedTown);
                            const ordered = [sq].concat(sqs.filter(function (q) { return q.id !== sq.id; }));
                            const launched = launchBattle({ mode: 'assault', townId: arrivedTown, squads: ordered.map(function (q) { return q.id; }), enemySquadId: null });
                            if (launched) return;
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
                    sq.pos.x = clamp(sq.pos.x, 8, W - 8);
                    sq.pos.y = clamp(sq.pos.y, 8, H - 8);
                    sq.facing = Math.atan2(dy, dx);
                    const lastP = sq.trail[sq.trail.length - 1];
                    if (!lastP || dist(lastP.x, lastP.y, sq.pos.x, sq.pos.y) > 6) {
                        sq.trail.push({ x: sq.pos.x, y: sq.pos.y, t: now });
                        if (sq.trail.length > (sq.trailMax || 22)) sq.trail.shift();
                    }
                }
            } else {
                let inAllyTown = null;
                for (let k = 0; k < WORLD_TOWNS.length; k++) {
                    const t = WORLD_TOWNS[k];
                    if (ownerOf(t.id) !== 'player') continue;
                    if (dist(sq.pos.x, sq.pos.y, t.x, t.y) <= 24) { inAllyTown = t; break; }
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
                if (!t || ownerOf(e.invTownId) !== 'player') { e.state = 'return'; e.invTownId = null; e.path = null; continue; }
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
                if (!e.patrol || dist(e.pos.x, e.pos.y, e.patrol.x, e.patrol.y) < 2) {
                    if (!e.patrol || now > e.nextPatrolAt) {
                        const a = Math.random() * Math.PI * 2;
                        const r = 3 + Math.random() * 10;
                        e.patrol = { x: clamp(e.homeX + Math.cos(a) * r, 12, W - 12), y: clamp(e.homeY + Math.sin(a) * r, 12, H - 12) };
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

        // ---- 🏴 야전 부대 (field patrols) — 도로 위 순찰 이동 · 격파 후 빠른 재출현 ----
        for (let i = 0; i < state.fieldPatrols.length; i++) {
            const fp = state.fieldPatrols[i];
            if (fp.respawnAt) {
                if (tMs >= fp.respawnAt) {
                    const spec = FIELD_ZONE_SPECS.find(function (s) { return s.key === fp.zone; }) || FIELD_ZONE_SPECS[0];
                    const fresh = buildFieldPatrol(spec);
                    fresh.id = fp.id;
                    state.fieldPatrols[i] = fresh;
                    if (hooks.onToast) hooks.onToast('🏴 ' + fresh.icon + ' ' + fresh.name + ' Lv.' + fresh.level + ' 출현 — ' + (TOWN_MAP[fresh.road.a] ? TOWN_MAP[fresh.road.a].name : '') + ' 부근 도로');
                    dirty = true;
                }
                continue;
            }
            if (fp.inBattle) continue;
            const ra = TOWN_MAP[fp.road.a], rb = TOWN_MAP[fp.road.b];
            if (!ra || !rb) continue;
            const roadLen = dist(ra.x, ra.y, rb.x, rb.y) || 1;
            fp.t += fp.dir * (fp.speed * simDt) / roadLen;
            if (fp.t >= 0.60) { fp.t = 0.60; fp.dir = -1; }
            if (fp.t <= 0.40) { fp.t = 0.40; fp.dir = 1; }
            const rp = roadPointOnCurve(fp.road, fp.t);
            const mdx = rp.x - fp.pos.x, mdy = rp.y - fp.pos.y;
            if (Math.hypot(mdx, mdy) > 0.001) fp.facing = Math.atan2(mdy, mdx);
            fp.pos.x = rp.x; fp.pos.y = rp.y;
        }

        // ---- enemy invasion timer (player towns) ----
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

        // ---- AI-vs-AI wars (living factions) ----
        tickAISystems(simDt);

        // ---- 민심(order) decay · garrison recovery · rebellions ----
        state.orderTick += simDt;
        if (state.orderTick >= 0.25) {
            const step = state.orderTick;
            state.orderTick = 0;
            const sf = normalizeWorld();
            for (let i = 0; i < WORLD_TOWNS.length; i++) {
                const t = WORLD_TOWNS[i];
                if (t.id === 'home') continue;
                const ow = ownerOf(t.id);
                let o = sf.order[t.id];
                if (ow === 'player') {
                    const garr = aliveSquads().filter(function (q) { return q.dispatchTown === t.id; }).length;
                    if (garr > 0) o = Math.min(100, o + 2.4 * step);
                    else if (state.mapTime > 30) o = Math.max(0, o - 0.16 * step);
                } else {
                    o = Math.max(0, o - 0.085 * step);
                }
                if (Math.abs(o - sf.order[t.id]) > 0.001) {
                    sf.order[t.id] = o;
                    if (o < 35 && o > 0) dirty = true;
                }
                if (o <= 0 && t.id !== 'home') {
                    triggerRebellion(t.id);
                    dirty = true;
                }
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
                if (blocker) bounceFromEnemy(blocker, e);
            }
        }

        // ---- ⚔ field patrol interception: 행군 중인 부대가 도로 위 야전 부대에 닿으면 즉시 야전 ----
        if (now >= state.battleLockUntil) {
            for (let k = 0; k < state.fieldPatrols.length; k++) {
                const fp = state.fieldPatrols[k];
                if (fp.respawnAt || fp.inBattle || tMs < fp.immuneUntil) continue;
                for (let i = 0; i < alive.length; i++) {
                    const sq = alive[i];
                    if (sq.dispatchTown) continue;
                    if (!(sq.target && sq.state === 'march')) continue;
                    if (dist(sq.pos.x, sq.pos.y, fp.pos.x, fp.pos.y) > 7.5) continue;
                    if (ROSTER.squadHasHero(save, sq.id)) { if (engageFieldPatrol(fp.id, sq.id)) return; }
                }
            }
        }

        if (dirty && hooks.onChange) hooks.onChange();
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
        if (!invasionsAllowed()) return false;
        const captured = WORLD_TOWNS.filter(function (t) { return ownerOf(t.id) === 'player'; });
        if (!captured.length) return false;
        const active = state.enemies.filter(function (e) { return e.state === 'invade' && !e.respawnAt; });
        if (active.length >= (FQ4.invasionMaxActive || 1)) return false;
        const cands = state.enemies.filter(function (e) { return !e.respawnAt && e.state === 'patrol' && nowMs() >= e.immuneUntil; });
        if (!cands.length) return false;
        const e = cands[Math.floor(Math.random() * cands.length)];
        let best = null, bestScore = -1e9;
        const underInv = {};
        active.forEach(function (a) { underInv[a.invTownId] = (underInv[a.invTownId] || 0) + 1; });
        captured.forEach(function (t) {
            const hops = townHops(e.townId, t.id);
            if (hops > 6) return;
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
        if (hooks.onToast) hooks.onToast('⚠ 침공 중! ' + e.icon + ' ' + e.name + ' → ' + best.icon + ' ' + best.name);
        if (hooks.onInvasion) hooks.onInvasion(e.id, best.id);
        if (hooks.onChange) hooks.onChange();
        return true;
    }

    function handleInvasionArrival(e, town) {
        const present = aliveSquads().filter(function (q) {
            return q.dispatchTown === town.id || dist(q.pos.x, q.pos.y, town.x, town.y) <= 14;
        });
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
        const pct = FQ4.raidLossPct;
        const lg = Math.floor((save.gold || 0) * pct);
        const lf = Math.floor((save.resources.food || 0) * pct);
        const li = Math.floor((save.resources.iron || 0) * pct);
        save.gold -= lg; save.resources.food -= lf; save.resources.iron -= li;
        e.state = 'return'; e.invTownId = null; e.patrol = null; e.path = null; e.immuneUntil = nowMs() + 8000;
        // neglected town loses some order
        const sf = normalizeWorld();
        sf.order[town.id] = Math.max(0, (sf.order[town.id] || 100) - 8);
        if (hooks.onToast) hooks.onToast((present.length ? '⚠ 영웅 없는 부대는 요격 불가! ' : '') + '💥 ' + town.icon + ' ' + town.name + ' 약탈! 💰-' + lg + ' 🌾-' + lf + ' ⚙-' + li);
        if (hooks.onRaid) hooks.onRaid(town.id, { gold: lg, food: lf, iron: li });
        if (hooks.onChange) hooks.onChange();
    }

    // ============================================================
    //  DRAW
    // ============================================================
    const SQUAD_PALETTE = ['#3a86e8', '#2aa898', '#b26ad8', '#d08a2a', '#3f9e4c', '#c0507a', '#4a90c2', '#8a6ad8'];

    function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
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
        g.restore();
    }

    // Compact medieval fortress glyph (unit box roughly [-1..1])
    function drawCastleGlyph(g, cx, cy, u, light, dark) {
        g.save();
        g.translate(cx, cy);
        const R = function (x0, y0, x1, y1) { g.fillRect(x0 * u, y0 * u, (x1 - x0) * u, (y1 - y0) * u); };
        // main wall
        g.fillStyle = light;
        R(-0.86, -0.05, 0.86, 0.86);
        // central keep
        R(-0.32, -0.78, 0.32, 0.86);
        // side towers
        R(-1.0, -0.42, -0.58, 0.86);
        R(0.58, -0.42, 1.0, 0.86);
        // battlements (dark notches)
        g.fillStyle = dark;
        const notch = function (x0, x1, y0, y1) { R(x0, y0, x1, y1); };
        // keep top crenels
        notch(-0.20, -0.06, -0.78, -0.56); notch(0.06, 0.20, -0.78, -0.56);
        notch(-0.32, -0.20, -0.58, -0.42); notch(0.20, 0.32, -0.58, -0.42);
        // wall crenels
        notch(-0.50, -0.38, -0.05, 0.12); notch(-0.16, -0.04, -0.05, 0.12); notch(0.18, 0.30, -0.05, 0.12); notch(0.52, 0.64, -0.05, 0.12);
        // tower top crenels
        notch(-0.90, -0.80, -0.42, -0.26); notch(-0.68, -0.58, -0.42, -0.26);
        notch(0.80, 0.90, -0.42, -0.26); notch(0.58, 0.68, -0.42, -0.26);
        // gate arch
        g.beginPath();
        g.moveTo(-0.22 * u, 0.86 * u);
        g.lineTo(-0.22 * u, 0.36 * u);
        g.arc(0, 0.36 * u, 0.22 * u, Math.PI, 0, false);
        g.lineTo(0.22 * u, 0.86 * u);
        g.closePath();
        g.fill();
        // flag
        g.fillStyle = light;
        R(-0.03, -1.22, 0.03, -0.78);
        g.beginPath();
        g.moveTo(0.03 * u, -1.22 * u);
        g.lineTo(0.46 * u, -1.05 * u);
        g.lineTo(0.03 * u, -0.86 * u);
        g.closePath(); g.fill();
        g.restore();
    }

    function drawTownToken(g, t, now, tokK) {
        const p = toScreen(t.x, t.y);
        const cw = cssW(), ch = cssH();
        if (p.x < -70 || p.x > cw + 70 || p.y < -70 || p.y > ch + 70) return;
        const ow = ownerOf(t.id);
        const f = getFaction(ow);
        const col = f.color;
        const isPlayer = ow === 'player';
        const isFinal = !!t.final;
        const selected = state.selectedTownId === t.id;
        const rad = (isFinal ? 17 : (t.id === 'home' ? 16 : 13.5)) * tokK;
        const inv = state.enemies.find(function (e) { return !e.respawnAt && e.state === 'invade' && e.invTownId === t.id; });
        const targeted = state.aiMarches.some(function (m) { return m.to === t.id; });
        const fromMarch = state.aiMarches.some(function (m) { return m.from === t.id; });
        const order = orderOf(t.id);
        const garr = isPlayer ? aliveSquads().filter(function (q) { return q.dispatchTown === t.id; }).length : 0;

        // selection beacon
        if (selected) {
            const pu = 0.5 + 0.5 * Math.sin(now * 0.005);
            g.fillStyle = 'rgba(255, 226, 140, ' + (0.13 + 0.10 * pu).toFixed(3) + ')';
            g.beginPath(); g.arc(p.x, p.y, rad + 15 + pu * 4, 0, Math.PI * 2); g.fill();
            g.strokeStyle = 'rgba(255, 238, 176, ' + (0.72 + 0.25 * pu).toFixed(3) + ')';
            g.lineWidth = 2.2;
            g.setLineDash([5, 4]);
            g.beginPath(); g.arc(p.x, p.y, rad + 6 + pu * 2, 0, Math.PI * 2); g.stroke();
            g.setLineDash([]);
        }
        // faction ground glow
        const glow = g.createRadialGradient(p.x, p.y, rad * 0.4, p.x, p.y, rad * 2.7);
        glow.addColorStop(0, 'rgba(' + hexRgb(col) + ',' + (isFinal ? 0.42 : 0.30) + ')');
        glow.addColorStop(1, 'rgba(' + hexRgb(col) + ',0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(p.x, p.y, rad * 2.7, 0, Math.PI * 2); g.fill();
        // shadow
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.beginPath(); g.ellipse(p.x + 1, p.y + rad * 0.82, rad * 0.95, rad * 0.4, 0, 0, Math.PI * 2); g.fill();
        // rim
        const rim = g.createLinearGradient(p.x - rad, p.y - rad, p.x + rad, p.y + rad);
        rim.addColorStop(0, mixHex(col, 255, 0.62));
        rim.addColorStop(0.45, col);
        rim.addColorStop(1, shadeHex(col, 0.5));
        g.fillStyle = rim;
        g.beginPath(); g.arc(p.x, p.y, rad, 0, Math.PI * 2); g.fill();
        // dark disc
        const disc = g.createRadialGradient(p.x - rad * 0.3, p.y - rad * 0.36, rad * 0.1, p.x, p.y, rad * 0.94);
        disc.addColorStop(0, shadeHex(col, 0.62));
        disc.addColorStop(0.55, '#131c2c');
        disc.addColorStop(1, '#070c15');
        g.fillStyle = disc;
        g.beginPath(); g.arc(p.x, p.y, rad * 0.88, 0, Math.PI * 2); g.fill();
        // castle glyph
        drawCastleGlyph(g, p.x, p.y + rad * 0.04, rad * 0.62, mixHex(col, 255, 0.68), 'rgba(6,10,18,0.92)');
        // inner ring highlight
        g.strokeStyle = 'rgba(255, 244, 214, 0.34)'; g.lineWidth = 1;
        g.beginPath(); g.arc(p.x, p.y, rad * 0.88, 0, Math.PI * 2); g.stroke();

        if (inv) {
            const pu = 0.5 + 0.5 * Math.sin(now * 0.014);
            g.strokeStyle = 'rgba(255, 74, 62, ' + (0.5 + 0.5 * pu).toFixed(3) + ')';
            g.lineWidth = 2.6;
            g.beginPath(); g.arc(p.x, p.y, rad + 6 + pu * 4, 0, Math.PI * 2); g.stroke();
        }
        if (isFinal && !selected) {
            const pu = 0.5 + 0.5 * Math.sin(now * 0.003);
            g.strokeStyle = 'rgba(255, 110, 210, ' + (0.35 + 0.4 * pu).toFixed(3) + ')';
            g.lineWidth = 2;
            g.beginPath(); g.arc(p.x, p.y, rad + 4 + pu * 3, 0, Math.PI * 2); g.stroke();
        }
        // HQ crown
        if (t.hq) drawCrown(g, p.x, p.y - rad - 4, rad * 0.42, '#ffd65a', '#5a3a08');

        // name pill
        const nameFs = state.cam.s < 1.35 ? 9 : 10.5;
        g.font = '800 ' + nameFs + 'px "Noto Sans KR", sans-serif';
        const tw = g.measureText(t.name).width;
        const pw = tw + 12, ph = nameFs + 6;
        const py = p.y + rad + 4;
        g.fillStyle = 'rgba(6, 10, 18, 0.80)';
        roundRect(g, p.x - pw / 2, py, pw, ph, ph / 2); g.fill();
        g.strokeStyle = 'rgba(' + hexRgb(col) + ',0.85)';
        g.lineWidth = 1.1;
        roundRect(g, p.x - pw / 2, py, pw, ph, ph / 2); g.stroke();
        g.fillStyle = selected ? '#ffe9a8' : (isPlayer ? '#eaf3ff' : '#fff3e6');
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(t.name, p.x, py + ph / 2 + 0.5);

        // status badge (one compact row above the token)
        let badge = null, fg = '#ffe9b8', bg = 'rgba(10, 14, 24, 0.86)';
        if (inv) { badge = '⚔ 침입!'; fg = '#fff'; bg = 'rgba(198, 34, 30, 0.95)'; }
        else if (targeted) { badge = '⚔ 교전'; fg = '#fff'; bg = 'rgba(196, 92, 16, 0.95)'; }
        else if (order < 35) { badge = '🔥 민심 불안'; fg = '#ffd6a8'; bg = 'rgba(112, 30, 14, 0.94)'; }
        else if (garr > 0) { badge = '🛡 ' + garr; fg = '#c9f6d8'; bg = 'rgba(16, 62, 44, 0.92)'; }
        else if (!isPlayer && t.recMin > 0) { badge = (fromMarch ? '⚔ ' : '') + 'Lv.' + t.recMin + '~' + t.recMax; fg = '#ffd2c4'; bg = 'rgba(34, 16, 16, 0.86)'; }
        else if (t.hq) { badge = '🏰 본진'; fg = '#ffe9b0'; bg = 'rgba(20, 44, 88, 0.92)'; }
        if (badge) drawBadge(g, badge, p.x, p.y - rad - (t.hq ? 17 : 10), fg, bg, tokK);
    }

    function drawBadge(g, text, cx, cy, fg, bg, k) {
        k = k || 1;
        g.font = '800 ' + (8.8 * k).toFixed(1) + 'px "Noto Sans KR", sans-serif';
        const w = g.measureText(text).width + 11 * k;
        const h = 14.5 * k;
        const x = cx - w / 2;
        g.fillStyle = 'rgba(0,0,0,0.42)';
        roundRect(g, x, cy - h / 2 + 1.2, w, h, h / 2); g.fill();
        g.fillStyle = bg;
        roundRect(g, x, cy - h / 2, w, h, h / 2); g.fill();
        g.strokeStyle = 'rgba(255, 232, 180, 0.5)'; g.lineWidth = 1; g.stroke();
        g.fillStyle = fg;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, cx, cy + 0.5);
    }

    function drawToken(x, y, colorHex, numberLabel, sub, selected, extra, o2) {
        const g = ctx;
        const p = toScreen(x, y);
        const o = o2 || {};
        const tokK = clamp(state.cam.s / 1.75, 0.85, 1.25);
        const r = (o.r || 11) * tokK;
        const rgb = o.rgb || hexRgb(colorHex);
        const now = state.now || performance.now();
        if (selected) {
            const pu = 0.5 + 0.5 * Math.sin(now * 0.008);
            const halo = g.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r + 13 + pu * 3);
            halo.addColorStop(0, 'rgba(' + rgb + ',0.42)');
            halo.addColorStop(1, 'rgba(' + rgb + ',0)');
            g.fillStyle = halo;
            g.beginPath(); g.arc(p.x, p.y, r + 13 + pu * 3, 0, Math.PI * 2); g.fill();
            g.strokeStyle = 'rgba(255, 232, 150, ' + (0.6 + 0.35 * pu).toFixed(3) + ')';
            g.lineWidth = 2.6;
            g.beginPath(); g.arc(p.x, p.y, r + 6.5 + pu * 2, 0, Math.PI * 2); g.stroke();
        }
        g.fillStyle = 'rgba(0,0,0,0.5)';
        g.beginPath(); g.ellipse(p.x + 0.8, p.y + r * 0.74, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); g.fill();
        const ring = g.createLinearGradient(p.x - r, p.y - r, p.x + r, p.y + r);
        ring.addColorStop(0, '#fff0c4'); ring.addColorStop(0.35, '#d9a84e'); ring.addColorStop(0.7, '#6e4c1c'); ring.addColorStop(1, '#f3cf86');
        g.fillStyle = ring;
        g.beginPath(); g.arc(p.x, p.y, r + 1.8, 0, Math.PI * 2); g.fill();
        const crest = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
        crest.addColorStop(0, shadeHex(colorHex, 1.45));
        crest.addColorStop(0.55, colorHex);
        crest.addColorStop(1, shadeHex(colorHex, 0.52));
        g.fillStyle = crest;
        g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.beginPath(); g.ellipse(p.x - r * 0.22, p.y - r * 0.42, r * 0.52, r * 0.26, -0.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff';
        g.font = '900 ' + Math.round(r * 1.02) + 'px "Noto Sans KR", sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 2.4; g.strokeStyle = 'rgba(10, 8, 16, 0.68)';
        g.strokeText(numberLabel, p.x, p.y + 0.5);
        g.fillText(numberLabel, p.x, p.y + 0.5);
        if (o.crown) drawCrown(g, p.x, p.y - r - 5, r * 0.54, '#ffd65a', '#5a3a08');
        if (sub) {
            g.font = '800 9px "Noto Sans KR", sans-serif';
            g.lineWidth = 2.6; g.strokeStyle = 'rgba(8, 8, 14, 0.9)';
            g.strokeText(sub, p.x, p.y + r + 10);
            g.fillStyle = '#fff';
            g.fillText(sub, p.x, p.y + r + 10);
        }
        if (extra) extra(p, r);
    }

    function drawRoads(g, now) {
        const s = state.cam.s;
        g.save();
        g.lineCap = 'round';
        ROAD_LIST.forEach(function (r) {
            const a = TOWN_MAP[r.a], b = TOWN_MAP[r.b];
            if (!a || !b) return;
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const bend = len * 0.07;
            const mx = (a.x + b.x) / 2 + (-dy / len) * bend, my = (a.y + b.y) / 2 + (dx / len) * bend;
            g.strokeStyle = 'rgba(255, 234, 178, 0.30)';
            g.lineWidth = 1.25;
            g.setLineDash([2.2, 4.2]);
            g.lineDashOffset = -(now * 0.004) % 6.4;
            g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(mx, my, b.x, b.y); g.stroke();
        });
        g.setLineDash([]);
        g.restore();
    }

    function drawMinimap(now) {
        if (!minimapCanvas) return;
        const mg = minimapCanvas.getContext('2d');
        const mw = minimapCanvas.width, mh = minimapCanvas.height;
        mg.setTransform(1, 0, 0, 1, 0, 0);
        mg.clearRect(0, 0, mw, mh);
        mg.fillStyle = '#0a1622';
        mg.fillRect(0, 0, mw, mh);
        if (bgReady && bgImg && bgImg.complete && bgImg.naturalWidth) {
            mg.drawImage(bgImg, 0, 0, mw, mh);
        }
        if (terOverlay) {
            mg.globalAlpha = 0.92;
            mg.drawImage(terOverlay, 0, 0, mw, mh);
            mg.globalAlpha = 1;
        }
        // active clashes / AI armies (orange pulses)
        state.aiMarches.forEach(function (m) {
            const x = (m.pos.x / W) * mw, y = (m.pos.y / H) * mh;
            mg.fillStyle = 'rgba(255, 170, 60, 0.95)';
            mg.beginPath(); mg.arc(x, y, 2.2, 0, Math.PI * 2); mg.fill();
        });
        state.enemies.forEach(function (e) {
            if (e.respawnAt || e.state !== 'invade') return;
            const x = (e.pos.x / W) * mw, y = (e.pos.y / H) * mh;
            mg.fillStyle = '#ff5a4a';
            mg.beginPath(); mg.arc(x, y, 2.2, 0, Math.PI * 2); mg.fill();
        });
        // 🏴 야전 부대 (필드 사냥감) — 주황 점
        (state.fieldPatrols || []).forEach(function (p) {
            if (p.respawnAt) return;
            const x = (p.pos.x / W) * mw, y = (p.pos.y / H) * mh;
            mg.fillStyle = '#ffb347';
            mg.strokeStyle = 'rgba(0,0,0,0.85)'; mg.lineWidth = 1;
            mg.beginPath(); mg.arc(x, y, 2.6, 0, Math.PI * 2); mg.fill(); mg.stroke();
        });
        // player squads
        aliveSquads().forEach(function (sq) {
            const x = (sq.pos.x / W) * mw, y = (sq.pos.y / H) * mh;
            mg.fillStyle = '#9fe8ff';
            mg.strokeStyle = 'rgba(0,0,0,0.8)'; mg.lineWidth = 1;
            mg.beginPath(); mg.arc(x, y, 2.4, 0, Math.PI * 2); mg.fill(); mg.stroke();
        });
        // viewport rectangle
        const cw = cssW(), ch = cssH(), s = state.cam.s;
        const vw = cw / s, vh = ch / s;
        const vx = ((state.cam.cx - vw / 2) / W) * mw;
        const vy = ((state.cam.cy - vh / 2) / H) * mh;
        const rw = (vw / W) * mw, rh = (vh / H) * mh;
        mg.strokeStyle = 'rgba(255, 240, 190, 0.95)';
        mg.lineWidth = 2.2;
        mg.strokeRect(clamp(vx, 1, mw - 3), clamp(vy, 1, mh - 3), clamp(rw, 6, mw - 2), clamp(rh, 6, mh - 2));
        mg.strokeStyle = 'rgba(0,0,0,0.55)';
        mg.lineWidth = 0.8;
        mg.strokeRect(clamp(vx, 1, mw - 3), clamp(vy, 1, mh - 3), clamp(rw, 6, mw - 2), clamp(rh, 6, mh - 2));
    }

    function draw() {
        if (!ctx) return;
        const cw = cssW(), ch = cssH();
        ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        const back = ctx.createLinearGradient(0, 0, 0, ch);
        back.addColorStop(0, '#071521');
        back.addColorStop(0.5, '#0b2233');
        back.addColorStop(1, '#061019');
        ctx.fillStyle = back;
        ctx.fillRect(0, 0, cw, ch);
        if (!save) return;
        if (state.territoryDirty) rebuildTerritory();
        const now = state.now || performance.now();
        const cam = state.cam, s = cam.s;
        const tokK = clamp(s / 1.75, 0.85, 1.25);

        // ---------- world-space layer: painted map + territory overlay + roads ----------
        ctx.save();
        ctx.translate(cw / 2, ch / 2);
        ctx.scale(s, s);
        ctx.translate(-cam.cx, -cam.cy);
        if (bgReady && bgImg && bgImg.complete && bgImg.naturalWidth) {
            ctx.drawImage(bgImg, 0, 0, W, H);
        } else {
            const lg = ctx.createLinearGradient(0, 0, 0, H);
            lg.addColorStop(0, '#243a52'); lg.addColorStop(0.4, '#3b5a48'); lg.addColorStop(0.75, '#6b7a44'); lg.addColorStop(1, '#24475a');
            ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
        }
        ctx.drawImage(terOverlay, 0, 0, W, H);
        drawRoads(ctx, now);
        ctx.restore();

        // ---------- AI march paths ----------
        state.aiMarches.forEach(function (m) {
            const a = toScreen(TOWN_MAP[m.from].x, TOWN_MAP[m.from].y);
            const b = toScreen(TOWN_MAP[m.to].x, TOWN_MAP[m.to].y);
            ctx.save();
            ctx.strokeStyle = 'rgba(' + hexRgb(m.color) + ',0.55)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 6]);
            ctx.lineDashOffset = -(now * 0.03) % 11;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            ctx.restore();
        });

        // ---------- friendly march trails + target lines ----------
        aliveSquads().forEach(function (sq) {
            if (sq.dispatchTown) return;
            if (sq.trail && sq.trail.length) {
                const col = SQUAD_PALETTE[(sq.id - 1) % SQUAD_PALETTE.length];
                const rgb = hexRgb(col);
                const n = sq.trail.length;
                for (let i = 0; i < n; i++) {
                    const tp = toScreen(sq.trail[i].x, sq.trail[i].y);
                    const k = (i + 1) / n;
                    ctx.fillStyle = 'rgba(' + rgb + ',' + (0.05 + 0.14 * k).toFixed(3) + ')';
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, 2.5 + 4.5 * k, 0, Math.PI * 2); ctx.fill();
                }
            }
            if (sq.target && sq.state === 'march') {
                const a = toScreen(sq.pos.x, sq.pos.y), b = toScreen(sq.target.x, sq.target.y);
                const isSel = state.selectedSquadId === sq.id;
                ctx.save();
                ctx.strokeStyle = isSel ? 'rgba(255, 226, 122, 0.96)' : 'rgba(140, 220, 255, 0.72)';
                ctx.lineWidth = isSel ? 2.6 : 1.9;
                ctx.setLineDash(isSel ? [2, 6] : [3, 7]);
                ctx.lineDashOffset = -(now * 0.03) % 8;
                ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
                ctx.restore();
                if (isSel) {
                    const ang = Math.atan2(b.y - a.y, b.x - a.x);
                    ctx.save();
                    ctx.translate(b.x, b.y);
                    ctx.rotate(ang);
                    ctx.fillStyle = 'rgba(255, 226, 122, 0.98)';
                    ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-6, -5.6); ctx.lineTo(-6, 5.6); ctx.closePath(); ctx.fill();
                    ctx.restore();
                    ctx.strokeStyle = 'rgba(255, 226, 122, 0.85)';
                    ctx.lineWidth = 2;
                    ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.stroke();
                }
            }
        });

        // ---------- enemy invasion paths ----------
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            if (e.state === 'invade' && e.invTownId) {
                const t = TOWN_MAP[e.invTownId];
                const pts = [{ x: e.pos.x, y: e.pos.y }];
                if (e.path) for (let pi = e.pathIdx || 0; pi < e.path.length; pi++) pts.push(e.path[pi]);
                pts.push({ x: t.x, y: t.y });
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 90, 80, ' + (0.5 + 0.35 * Math.sin(now * 0.012)).toFixed(3) + ')';
                ctx.lineWidth = 2.4;
                ctx.setLineDash([6, 6]);
                ctx.lineDashOffset = (now * 0.03) % 12;
                ctx.beginPath();
                pts.forEach(function (pt, idx) { const sp = toScreen(pt.x, pt.y); if (idx === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y); });
                ctx.stroke();
                ctx.restore();
            }
        });

        // ---------- towns ----------
        const badgeQueue = [];
        WORLD_TOWNS.forEach(function (t) { drawTownToken(ctx, t, now, tokK); });

        // ---------- enemy tokens ----------
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            const p = toScreen(e.pos.x, e.pos.y);
            if (p.x < -30 || p.x > cw + 30 || p.y < -30 || p.y > ch + 30) return;
            const invading = e.state === 'invade';
            const f = getFaction(e.factionId || ownerOf(e.townId));
            const col = f.color;
            const r = 8.2 * tokK;
            if (invading) {
                const ang = e.facing || 0;
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang);
                ctx.fillStyle = '#ff5a4a';
                ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(0, -6.5); ctx.lineTo(0, 6.5); ctx.closePath(); ctx.fill();
                ctx.restore();
            }
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath(); ctx.ellipse(p.x + 0.6, p.y + r * 0.8, r * 0.9, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
            const er = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.34, r * 0.1, p.x, p.y, r);
            er.addColorStop(0, mixHex(col, 255, 0.45));
            er.addColorStop(0.55, col);
            er.addColorStop(1, shadeHex(col, 0.45));
            ctx.fillStyle = er;
            ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(255, 240, 220, 0.75)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
            ctx.font = Math.round(r * 1.15) + 'px "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(e.icon || '💀', p.x, p.y + 0.5);
            if (invading) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.016);
                ctx.strokeStyle = 'rgba(255, 80, 70, ' + (0.5 + 0.5 * pu).toFixed(3) + ')';
                ctx.lineWidth = 2.4;
                ctx.beginPath(); ctx.arc(p.x, p.y, r + 4 + pu * 3, 0, Math.PI * 2); ctx.stroke();
            }
        });

        // ---------- 🏴 field patrol tokens (야전 부대 — 탭해서 즉시 야전 렙업) ----------
        const selAvgLv = state.selectedSquadId ? ROSTER.squadAvgLevel(save, state.selectedSquadId) : 0;
        (state.fieldPatrols || []).forEach(function (p) {
            if (p.respawnAt) return;
            const ps = toScreen(p.pos.x, p.pos.y);
            if (ps.x < -44 || ps.x > cw + 44 || ps.y < -44 || ps.y > ch + 44) return;
            const r = 10.4 * tokK;
            const col = p.color || '#c2542b';
            // pulsing hunt ring (살아 있는 사냥감 표시)
            const pu = 0.5 + 0.5 * Math.sin(now * 0.006 + (p.t || 0) * 9);
            ctx.strokeStyle = 'rgba(255, 196, 110, ' + (0.34 + 0.34 * pu).toFixed(3) + ')';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.arc(ps.x, ps.y, r + 4.4 + pu * 1.6, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
            // shadow
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.beginPath(); ctx.ellipse(ps.x + 0.6, ps.y + r * 0.8, r * 0.92, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
            // crest
            const fg = ctx.createRadialGradient(ps.x - r * 0.3, ps.y - r * 0.34, r * 0.1, ps.x, ps.y, r);
            fg.addColorStop(0, mixHex(col, 255, 0.45));
            fg.addColorStop(0.55, col);
            fg.addColorStop(1, shadeHex(col, 0.42));
            ctx.fillStyle = fg;
            ctx.beginPath(); ctx.arc(ps.x, ps.y, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(255, 236, 200, 0.92)'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(ps.x, ps.y, r, 0, Math.PI * 2); ctx.stroke();
            ctx.font = Math.round(r * 1.06) + 'px "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(p.icon || '🏴', ps.x, ps.y + 0.5);
            // Lv badge — 선택 부대 평균 Lv 대비 색 큐 (초록 충분 · 주황 주의 · 빨강 위험)
            let lvFg = '#ffe2c4', lvBg = 'rgba(34, 16, 16, 0.92)';
            if (selAvgLv > 0) {
                if (selAvgLv >= p.level) { lvBg = 'rgba(18, 78, 48, 0.94)'; lvFg = '#c8ffd9'; }
                else if (selAvgLv >= p.level - 1) { lvBg = 'rgba(120, 70, 14, 0.94)'; lvFg = '#ffe2a8'; }
                else { lvBg = 'rgba(120, 22, 20, 0.94)'; lvFg = '#ffd0c8'; }
            }
            drawBadge(ctx, 'Lv.' + p.level, ps.x, ps.y - r - 8, lvFg, lvBg, tokK);
            // name · size under token
            const sub = p.name + ' · ' + p.size + '명';
            ctx.font = '800 9px "Noto Sans KR", sans-serif';
            ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(8, 8, 14, 0.92)';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.strokeText(sub, ps.x, ps.y + r + 9);
            ctx.fillStyle = '#fff3e0';
            ctx.fillText(sub, ps.x, ps.y + r + 9);
        });

        // ---------- AI marching armies ----------
        state.aiMarches.forEach(function (m) {
            const p = toScreen(m.pos.x, m.pos.y);
            if (p.x < -20 || p.x > cw + 20 || p.y < -20 || p.y > ch + 20) return;
            const r = 9.5 * tokK;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(m.facing || 0);
            ctx.fillStyle = m.color;
            ctx.beginPath(); ctx.moveTo(r + 7, 0); ctx.lineTo(-r * 0.5, -r * 0.85); ctx.lineTo(-r * 0.5, r * 0.85); ctx.closePath(); ctx.fill();
            ctx.restore();
            ctx.fillStyle = '#0c1420';
            ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = m.color; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
            ctx.font = Math.round(r * 1.1) + 'px "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(m.emblem || '⚔', p.x, p.y + 0.5);
        });

        // ---------- friendly squad tokens ----------
        aliveSquads().forEach(function (sq) {
            const col = SQUAD_PALETTE[(sq.id - 1) % SQUAD_PALETTE.length];
            const rgb = hexRgb(col);
            const hpR = ROSTER.squadHpRatio(save, sq.id);
            const selected = state.selectedSquadId === sq.id;
            const dispatched = !!sq.dispatchTown;
            const hasHero = ROSTER.squadHasHero(save, sq.id);
            const subLabel = dispatched ? '🛡 수비/수련' : (hasHero ? null : '⚠ 영웅없음');
            drawToken(sq.pos.x, sq.pos.y, hasHero ? col : '#7a6c54', String(sq.id), subLabel, selected, function (p, r) {
                const w = 24, h = 4;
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
            }, { rgb: rgb, crown: hasHero, r: 10.5 });
        });

        // ---------- floats ----------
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

        // ---------- minimap ----------
        state.minimapDirty = true;
        drawMinimap(now);
    }

    // ---------------- pointer / camera input ----------------
    function handleTap(clientX, clientY) {
        if (!state.visible || !save) return { type: 'none' };
        const p = clientToMap(clientX, clientY);
        const s = state.cam.s;
        const px = function (wx, wy) { return Math.hypot((wx - p.x) * s, (wy - p.y) * s); };
        // 후보(거점 · 부대 · 🏴 야전 부대 · 적 수비대) 중 화면상 가장 가까운 것을 탭으로 인정
        const cands = [];
        WORLD_TOWNS.forEach(function (t) {
            const d = px(t.x, t.y);
            if (d < 30) cands.push({ type: 'town', d: d, ref: t });
        });
        aliveSquads().forEach(function (sq) {
            const d = px(sq.pos.x, sq.pos.y);
            if (d < 22) cands.push({ type: 'squad', d: d, ref: sq });
        });
        (state.fieldPatrols || []).forEach(function (fp) {
            if (fp.respawnAt) return;
            const d = px(fp.pos.x, fp.pos.y);
            if (d < 27) cands.push({ type: 'fieldPatrol', d: d, ref: fp });
        });
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            const d = px(e.pos.x, e.pos.y);
            if (d < 20) cands.push({ type: 'enemy', d: d, ref: e });
        });
        cands.sort(function (a, b) { return a.d - b.d; });
        const hit = cands[0] || null;
        if (hit && hit.type === 'town') {
            const hitTown = hit.ref;
            state.selectedTownId = hitTown.id;
            if (state.selectedSquadId) {
                const sq = ROSTER.getSquad(save, state.selectedSquadId);
                if (sq && !sq.dispatchTown) {
                    const parked = dist(sq.pos.x, sq.pos.y, hitTown.x, hitTown.y) <= 10;
                    const heading = sq.target && sq.state === 'march' && sq.destTown === hitTown.id;
                    if (!parked && !heading) {
                        const off = hitTown.x < 180 ? 5 : -5;
                        orderMarch(sq.id, hitTown.x + off, hitTown.y + 4, hitTown.id);
                    }
                }
            }
            if (hooks.onSelectTown) hooks.onSelectTown(hitTown.id);
            if (hooks.onChange) hooks.onChange();
            return { type: 'town', id: hitTown.id };
        }
        if (hit && hit.type === 'squad') {
            selectSquad(hit.ref.id);
            return { type: 'squad', id: hit.ref.id };
        }
        if (hit && hit.type === 'fieldPatrol') {
            const fp = hit.ref;
            const engaged = engageFieldPatrol(fp.id, state.selectedSquadId);
            return { type: 'fieldPatrol', id: fp.id, engaged: engaged };
        }
        if (hit && hit.type === 'enemy') {
            const hitEnemy = hit.ref;
            state.selectedTownId = hitEnemy.townId;
            if (hooks.onSelectTown) hooks.onSelectTown(hitEnemy.townId);
            if (hooks.onChange) hooks.onChange();
            return { type: 'enemy', id: hitEnemy.id };
        }
        if (state.selectedSquadId) {
            const sq = ROSTER.getSquad(save, state.selectedSquadId);
            if (sq && ROSTER.squadAlive(save, sq.id).length) {
                const tx = clamp(p.x, 8, W - 8), ty = clamp(p.y, 8, H - 8);
                orderMarch(sq.id, tx, ty, null);
                return { type: 'march', x: Math.round(tx), y: Math.round(ty), squad: sq.id };
            }
        }
        state.selectedTownId = null;
        if (hooks.onSelectTown) hooks.onSelectTown(null);
        if (hooks.onChange) hooks.onChange();
        return { type: 'none' };
    }

    const ptrs = new Map();
    let drag = null;
    let pinch = null;

    function onPointerDown(e) {
        if (!state.visible) return;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 1) {
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: state.cam.cx, cy: state.cam.cy, moved: false, t: performance.now() };
        } else if (ptrs.size === 2) {
            if (drag) drag.moved = true;
            const arr = Array.from(ptrs.values());
            const mx = (arr[0].x + arr[1].x) / 2, my = (arr[0].y + arr[1].y) / 2;
            const d0 = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
            pinch = { d0: Math.max(10, d0), s0: state.cam.s, anchor: clientToMap(mx, my) };
        }
    }
    function onPointerMove(e) {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size >= 2 && pinch) {
            const arr = Array.from(ptrs.values());
            const mx = (arr[0].x + arr[1].x) / 2, my = (arr[0].y + arr[1].y) / 2;
            const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
            const ns = clamp(pinch.s0 * (d / pinch.d0), state.cam.minS, state.cam.maxS);
            const rect = canvas.getBoundingClientRect();
            const sx = mx - rect.left - cssW() / 2, sy = my - rect.top - cssH() / 2;
            state.cam.s = ns;
            state.cam.cx = pinch.anchor.x - sx / ns;
            state.cam.cy = pinch.anchor.y - sy / ns;
            clampCamera();
            state.minimapDirty = true;
            return;
        }
        if (drag && drag.id === e.pointerId) {
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx, dy) > 8) drag.moved = true;
            if (drag.moved) {
                state.cam.cx = drag.cx - dx / state.cam.s;
                state.cam.cy = drag.cy - dy / state.cam.s;
                clampCamera();
                state.minimapDirty = true;
            }
        }
    }
    function onPointerUp(e) {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.delete(e.pointerId);
        if (drag && drag.id === e.pointerId) {
            const wasTap = !drag.moved && (performance.now() - drag.t) < 650;
            drag = null;
            if (wasTap && ptrs.size === 0) handleTap(e.clientX, e.clientY);
        }
        if (ptrs.size < 2) pinch = null;
        if (ptrs.size === 0) drag = null;
    }
    function onWheel(e) {
        if (!state.visible) return;
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.0013);
        zoomAtClient(e.clientX, e.clientY, factor);
    }
    if (canvas) {
        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointermove', onPointerMove);
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerUp);
        canvas.addEventListener('wheel', onWheel, { passive: false });
    }

    // minimap tap / drag → pan camera
    let miniDrag = false;
    function minimapPan(e) {
        if (!minimapCanvas || !state.visible) return;
        const rect = minimapCanvas.getBoundingClientRect();
        const fx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
        const fy = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
        centerOn(fx * W, fy * H);
    }
    if (minimapCanvas) {
        minimapCanvas.addEventListener('pointerdown', function (e) {
            e.preventDefault(); e.stopPropagation();
            miniDrag = true;
            try { minimapCanvas.setPointerCapture(e.pointerId); } catch (err) {}
            minimapPan(e);
        });
        minimapCanvas.addEventListener('pointermove', function (e) { if (miniDrag) { e.preventDefault(); minimapPan(e); } });
        minimapCanvas.addEventListener('pointerup', function (e) { miniDrag = false; });
        minimapCanvas.addEventListener('pointercancel', function () { miniDrag = false; });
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
        state.paused = false;
        state.lastReal = performance.now();
        state.now = performance.now();
        normalizeWorld();
        resize();
        syncEnemies();
        syncFieldPatrols();
        if (!state.selectedSquadId || !ROSTER.getSquad(save, state.selectedSquadId)) {
            const ls = aliveSquads()[0];
            state.selectedSquadId = ls ? ls.id : (save.squads[0] ? save.squads[0].id : null);
        }
        if (state.invasionTimer <= 0) state.invasionTimer = 5000;
        const off = applyOfflineProgress();
        if (off && hooks.onOffline) hooks.onOffline(off);
        state.territoryDirty = true;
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
        state.fieldPatrols = [];
        state.fieldSeq = 0;
        state.fieldKills = 0;
        state.lastFieldKill = null;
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
        state.aiWarTimer = 16;
        state.aiMarches = [];
        state.aiLock = {};
        state.aiSeq = 0;
        state.aiWarCount = 0;
        state.aiBattleCount = 0;
        state.aiCaptureCount = 0;
        state.rebellionCount = 0;
        state.lastRebellion = null;
        state.lastAIEvent = null;
        state.orderTick = 0;
        state.cam.init = false;
        state.territoryDirty = true;
        state.minimapDirty = true;
        normalizeWorld();
    }

    function getWorldSnapshot() {
        const sf = save && save.worldFactions ? save.worldFactions : { dynamic: [] };
        return {
            cam: { cx: Number(state.cam.cx.toFixed(1)), cy: Number(state.cam.cy.toFixed(1)), s: Number(state.cam.s.toFixed(3)), minS: Number(state.cam.minS.toFixed(3)), maxS: Number(state.cam.maxS.toFixed(3)), coverS: Number(state.cam.coverS.toFixed(3)) },
            territoryVersion: state.territoryVersion,
            territoryDirty: state.territoryDirty,
            factions: WORLD_FACTIONS.concat(sf.dynamic || []).map(function (f) { return { id: f.id, name: f.name, color: f.color, emblem: f.emblem, rebel: !!f.rebel, towns: WORLD_TOWNS.filter(function (t) { return ownerOf(t.id) === f.id; }).length }; }),
            owners: WORLD_TOWNS.reduce(function (acc, t) { acc[t.id] = ownerOf(t.id); return acc; }, {}),
            orders: WORLD_TOWNS.reduce(function (acc, t) { acc[t.id] = Math.round(orderOf(t.id)); return acc; }, {}),
            aiMarches: state.aiMarches.map(function (m) { return { id: m.id, fac: m.fac, from: m.from, to: m.to, x: Number(m.pos.x.toFixed(1)), y: Number(m.pos.y.toFixed(1)) }; }),
            aiWarCount: state.aiWarCount, aiBattleCount: state.aiBattleCount, aiCaptureCount: state.aiCaptureCount,
            rebellionCount: state.rebellionCount, lastRebellion: state.lastRebellion, lastAIEvent: state.lastAIEvent,
            fieldPatrols: (state.fieldPatrols || []).map(function (p) {
                return { id: p.id, zone: p.zone, name: p.name, icon: p.icon, level: p.level, size: p.size, x: Number(p.pos.x.toFixed(1)), y: Number(p.pos.y.toFixed(1)), road: p.road.a + '-' + p.road.b, respawnAt: p.respawnAt || 0, inBattle: !!p.inBattle, reward: p.reward };
            }),
            fieldKills: state.fieldKills || 0, lastFieldKill: state.lastFieldKill,
            mapTime: Number(state.mapTime.toFixed(2))
        };
    }

    return {
        state: state,
        W: W, H: H,
        show: show, hide: hide, resize: resize, update: update, draw: draw,
        pointerDown: handleTap,
        setSpeed: setSpeed, getSpeed: function () { return state.speed; },
        setAutoPause: setAutoPause, invasionsAllowed: invasionsAllowed,
        selectSquad: selectSquad, selectTown: selectTown,
        get selectedSquadId() { return state.selectedSquadId; },
        get selectedTownId() { return state.selectedTownId; },
        get speed() { return state.speed; },
        orderMarch: orderMarch, dispatchSquad: dispatchSquad, recallSquad: recallSquad,
        gatherAllForTown: gatherAllForTown, assaultTown: assaultTown, engageEnemy: engageEnemy,
        engageFieldPatrol: engageFieldPatrol, fieldPatrolById: fieldPatrolById,
        getFieldPatrols: function () { return state.fieldPatrols; }, syncFieldPatrols: syncFieldPatrols,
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
        rallyPoint: rallyPoint,
        // ---- living continent API ----
        getFaction: getFaction,
        ownerOf: ownerOf,
        orderOf: orderOf,
        setTownOwner: setTownOwner,
        triggerRebellion: triggerRebellion,
        spawnAIMarch: spawnAIMarch,
        resolveAIMarch: resolveAIMarch,
        factionTownCounts: factionTownCounts,
        rebuildTerritory: rebuildTerritory,
        centerOn: centerOn,
        jumpToTown: function (id) { const t = TOWN_MAP[id]; if (!t) return false; centerOn(t.x, t.y); return true; },
        zoomAtClient: zoomAtClient,
        resetCamera: resetCamera,
        setZoom: function (factor) { const cw = cssW() / 2, ch = cssH() / 2; zoomAtClient(canvas.getBoundingClientRect().left + cw, canvas.getBoundingClientRect().top + ch, factor); return state.cam.s; },
        panBy: function (dx, dy) { state.cam.cx -= dx / state.cam.s; state.cam.cy -= dy / state.cam.s; clampCamera(); state.minimapDirty = true; return { cx: state.cam.cx, cy: state.cam.cy }; },
        getSnapshot: getWorldSnapshot
    };
}
