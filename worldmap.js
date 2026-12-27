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
            const nextTop = Math.max(6, Math.ceil(38 * gk + 3 - TOWN_MIN_Y * sc));
            const nextBottom = Math.max(6, Math.ceil(39 * gk + 2 - (H - TOWN_MAX_Y) * sc));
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

    // ---------------- cached terrain layer ----------------
    function buildTerrain(cw, ch) {
        terrain.width = Math.round(cw * state.dpr);
        terrain.height = Math.round(ch * state.dpr);
        const g = terrain.getContext('2d');
        g.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        g.clearRect(0, 0, cw, ch);
        // base
        const bg = g.createLinearGradient(0, 0, 0, ch);
        bg.addColorStop(0, '#152a2a');
        bg.addColorStop(0.45, '#18291f');
        bg.addColorStop(1, '#101a1e');
        g.fillStyle = bg;
        g.fillRect(0, 0, cw, ch);

        g.save();
        g.translate(state.offX, state.offY);
        g.scale(state.scale, state.scale);
        // subtle map grid
        g.strokeStyle = 'rgba(255,255,255,0.03)';
        g.lineWidth = 1;
        for (let gx = 30; gx < W; gx += 30) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke(); }
        for (let gy = 30; gy < H; gy += 30) { g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); }

        // land patches
        const blobs = [
            [70, 350, 82, '#1d3d26'], [296, 322, 70, '#35322c'], [180, 222, 76, '#243038'],
            [84, 122, 82, '#3a1c18'], [262, 62, 86, '#251a38'], [180, 432, 84, '#22364a'],
            [250, 210, 46, '#1e3226'], [120, 250, 44, '#2a2f24']
        ];
        blobs.forEach(function (b) {
            const rg = g.createRadialGradient(b[0], b[1], 4, b[0], b[1], b[2]);
            rg.addColorStop(0, b[3]);
            rg.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = rg;
            g.beginPath(); g.arc(b[0], b[1], b[2], 0, Math.PI * 2); g.fill();
        });

        // mountain passes (ridges)
        function ridge(cx, cy, n, spread, col) {
            g.fillStyle = col;
            for (let i = 0; i < n; i++) {
                const a = (i * 2.399) % (Math.PI * 2);
                const r = spread * Math.sqrt((i + 0.5) / n);
                const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.6;
                const s = 7 + (i % 3) * 3;
                g.beginPath();
                g.moveTo(x - s, y + s * 0.7);
                g.lineTo(x, y - s * 0.9);
                g.lineTo(x + s, y + s * 0.7);
                g.closePath();
                g.fill();
                g.fillStyle = 'rgba(255,255,255,0.22)';
                g.beginPath(); g.moveTo(x - s * 0.25, y - s * 0.2); g.lineTo(x, y - s * 0.9); g.lineTo(x + s * 0.25, y - s * 0.2); g.closePath(); g.fill();
                g.fillStyle = col;
            }
        }
        ridge(296, 300, 11, 44, '#4b4d57');
        ridge(232, 92, 10, 40, '#43424f');
        ridge(140, 64, 5, 24, '#3c3b48');

        // forest clusters
        function trees(cx, cy, n, spread) {
            for (let i = 0; i < n; i++) {
                const a = (i * 2.17) % (Math.PI * 2);
                const r = spread * Math.sqrt((i + 0.5) / n);
                const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.7;
                g.fillStyle = 'rgba(0,0,0,0.28)';
                g.beginPath(); g.arc(x + 1, y + 2, 6, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#1f5a33';
                g.beginPath(); g.arc(x, y, 5.6, 0, Math.PI * 2); g.fill();
                g.fillStyle = '#2f7a45';
                g.beginPath(); g.arc(x - 1.4, y - 1.6, 3.6, 0, Math.PI * 2); g.fill();
            }
        }
        trees(72, 350, 20, 40);
        trees(120, 205, 11, 26);
        trees(232, 250, 9, 24);
        trees(190, 380, 7, 22);

        // river + bridge
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(10, 30, 44, 0.85)';
        g.lineWidth = 17;
        g.beginPath();
        g.moveTo(10, 30);
        g.bezierCurveTo(60, 130, 120, 190, 148, 262);
        g.bezierCurveTo(176, 330, 238, 360, 262, 420);
        g.bezierCurveTo(280, 462, 320, 486, 352, 494);
        g.stroke();
        g.strokeStyle = '#2c6b8f';
        g.lineWidth = 11;
        g.beginPath();
        g.moveTo(10, 30);
        g.bezierCurveTo(60, 130, 120, 190, 148, 262);
        g.bezierCurveTo(176, 330, 238, 360, 262, 420);
        g.bezierCurveTo(280, 462, 320, 486, 352, 494);
        g.stroke();
        g.strokeStyle = 'rgba(160, 220, 255, 0.35)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(10, 30);
        g.bezierCurveTo(60, 130, 120, 190, 148, 262);
        g.bezierCurveTo(176, 330, 238, 360, 262, 420);
        g.bezierCurveTo(280, 462, 320, 486, 352, 494);
        g.stroke();

        // roads
        ROAD_LIST.forEach(function (r) {
            const a = TOWN_MAP[r.a], b = TOWN_MAP[r.b];
            g.strokeStyle = 'rgba(226, 200, 150, 0.42)';
            g.lineWidth = 3.2;
            g.setLineDash([7, 6]);
            g.beginPath();
            g.moveTo(a.x, a.y);
            const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.08;
            const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.08;
            g.quadraticCurveTo(mx, my, b.x, b.y);
            g.stroke();
        });
        g.setLineDash([]);
        // bridge glyph at river crossing near (255, 410)
        g.fillStyle = '#b58a56';
        g.fillRect(246, 398, 22, 7);
        g.fillStyle = '#7a5a35';
        g.fillRect(246, 398, 22, 2);
        g.restore();

        // vignette frame
        const vg = g.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.72);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.55)');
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
        if (hooks.onToast) hooks.onToast('🛡 ' + squadId + '부대 · ' + sq.name + ' → ' + t.icon + ' ' + t.name + ' 파견 (수비·수련 중 · 산출 +25%)');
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
                        state.floatAcc['e' + sq.id] = (state.floatAcc['e' + sq.id] || 0) + simDt;
                        if (state.floatAcc['e' + sq.id] > 1.6) {
                            state.floatAcc['e' + sq.id] = 0;
                            addFloat(sq.pos.x, sq.pos.y - 16, '+EXP ' + whole * 2, '#9fe8ff', 10);
                        }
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
    function drawToken(x, y, color, numberLabel, sub, selected, extra) {
        const p = toScreen(x, y);
        const r = 13 * Math.min(1.15, Math.max(0.85, state.scale * 1.0));
        if (selected) {
            const pu = 0.5 + 0.5 * Math.sin(state.now * 0.008);
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 226, 122, ' + (0.5 + 0.45 * pu) + ')';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 7 + pu * 2.5, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 244, 200, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.5, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath(); ctx.arc(p.x + 1, p.y + 2, r + 1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = '900 ' + Math.round(r * 1.05) + 'px "Noto Sans KR", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(numberLabel, p.x, p.y + 0.5);
        if (sub) {
            ctx.font = '800 9px "Noto Sans KR", sans-serif';
            ctx.fillStyle = 'rgba(8,8,14,0.85)';
            const w = ctx.measureText(sub).width + 8;
            ctx.fillRect(p.x - w / 2, p.y + r + 3, w, 12);
            ctx.fillStyle = '#fff';
            ctx.fillText(sub, p.x, p.y + r + 9.5);
        }
        if (extra) extra(p, r);
    }

    function draw() {
        if (!ctx) return;
        const cw = canvas.width / state.dpr, ch = canvas.height / state.dpr;
        ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(terrain, 0, 0, cw, ch);
        if (!save) return;
        const now = state.now || performance.now();

        // --- town links? (roads already in terrain) ---
        // --- selected squad trail + target line ---
        aliveSquads().forEach(function (sq) {
            if (sq.dispatchTown) return;
            // trail dots
            if (sq.trail && sq.trail.length) {
                for (let i = 0; i < sq.trail.length; i++) {
                    const tp = toScreen(sq.trail[i].x, sq.trail[i].y);
                    ctx.fillStyle = 'rgba(140, 210, 255, ' + (0.15 + 0.55 * (i / sq.trail.length)) + ')';
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, 1.8, 0, Math.PI * 2); ctx.fill();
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
                    // 선택 부대 전용: 목적지까지 또렷한 점선 화살표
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

        // --- enemy invasion lines & patrol markers ---
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            if (e.state === 'invade' && e.invTownId) {
                const t = TOWN_MAP[e.invTownId];
                const pts = [{ x: e.pos.x, y: e.pos.y }];
                if (e.path) for (let pi = e.pathIdx || 0; pi < e.path.length; pi++) pts.push(e.path[pi]);
                pts.push({ x: t.x, y: t.y });
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 90, 80, ' + (0.55 + 0.35 * Math.sin(now * 0.012)) + ')';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([6, 6]);
                ctx.lineDashOffset = (now * 0.03) % 12;
                ctx.beginPath();
                pts.forEach(function (pt, idx) { const sp = toScreen(pt.x, pt.y); if (idx === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y); });
                ctx.stroke();
                ctx.restore();
            }
        });

        // --- towns ---
        const gk = glyphK(state.scale);
        const townRad = 21 * gk;
        const badgeQueue = [];   // 배지는 부대 토큰·이름표 위에 마지막으로 그린다
        WORLD_TOWNS.forEach(function (t) {
            const p = toScreen(t.x, t.y);
            const cap = save.captured.indexOf(t.id) !== -1;
            const inv = state.enemies.find(function (e) { return !e.respawnAt && e.state === 'invade' && e.invTownId === t.id; });
            const selected = state.selectedTownId === t.id;
            const rad = townRad;
            if (inv) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.014);
                ctx.strokeStyle = 'rgba(255, 70, 60, ' + (0.4 + 0.6 * pu) + ')';
                ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 6 + pu * 5, 0, Math.PI * 2); ctx.stroke();
            }
            if (selected) {
                ctx.strokeStyle = 'rgba(255, 244, 200, 0.95)';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([5, 4]);
                ctx.beginPath(); ctx.arc(p.x, p.y, rad + 4, 0, Math.PI * 2); ctx.stroke();
                ctx.setLineDash([]);
            }
            // base disc
            const grd = ctx.createRadialGradient(p.x - 5, p.y - 6, 3, p.x, p.y, rad);
            if (t.start) { grd.addColorStop(0, '#3f7fca'); grd.addColorStop(1, '#17335f'); }
            else if (cap) { grd.addColorStop(0, '#3c8f74'); grd.addColorStop(1, '#173f3a'); }
            else if (t.final) { grd.addColorStop(0, '#8a3a8f'); grd.addColorStop(1, '#3a1146'); }
            else { grd.addColorStop(0, '#7a3430'); grd.addColorStop(1, '#3a1414'); }
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath(); ctx.arc(p.x + 1.5, p.y + 2.5, rad + 1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = grd;
            ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = cap ? 'rgba(140, 240, 190, 0.9)' : (t.final ? 'rgba(255, 140, 220, 0.9)' : 'rgba(255, 130, 110, 0.9)');
            ctx.stroke();
            // icon
            ctx.font = Math.round(20 * gk) + 'px "Noto Color Emoji", "Noto Sans KR", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(t.icon, p.x, p.y + 1);
            // name
            ctx.font = '900 ' + (11 * gk).toFixed(1) + 'px "Noto Sans KR", sans-serif';
            ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(6, 8, 14, 0.92)';
            ctx.strokeText(t.name, p.x, p.y + rad + 13 * gk);
            ctx.fillStyle = cap ? '#d9ffe9' : '#ffe1d6';
            ctx.fillText(t.name, p.x, p.y + rad + 13 * gk);
            // status badge (지도가 작게 그려질 때는 이웃 거점 배지와 겹치지 않게 짧은 문구)
            let badge = null, badgeCol = '#ffd75e', badgeBg = 'rgba(20,16,10,0.86)';
            const compactBadge = state.scale < 0.62;
            if (inv) { badge = '⚠ 침공 중!'; badgeCol = '#fff'; badgeBg = 'rgba(196, 32, 32, 0.94)'; }
            else if (cap) {
                const garr = aliveSquads().filter(function (q) { return q.dispatchTown === t.id; }).length;
                if (garr) { badge = compactBadge ? ('🛡 ' + garr + '부대 수비') : ('🛡 ' + garr + '부대 수비/수련 중'); badgeCol = '#c9f6d8'; badgeBg = 'rgba(16, 52, 40, 0.9)'; }
                else badge = t.hq ? '🏰 본진' : '✔ 점령';
            } else if (t.siege) {
                const st = siegeStatus(t.id);
                badge = '집결 ' + st.gathered + '/' + st.required + '부대';
                badgeCol = st.ok ? '#b8ffc9' : '#ffcf7a';
                badgeBg = st.ok ? 'rgba(16, 62, 38, 0.92)' : 'rgba(64, 36, 8, 0.92)';
            } else {
                badge = compactBadge ? ('적 Lv.' + t.recMin + '~' + t.recMax) : ('적 점령 · Lv.' + t.recMin + '~' + t.recMax);
                badgeCol = '#ffc4b8'; badgeBg = 'rgba(52, 14, 14, 0.88)';
            }
            badgeQueue.push({ text: badge, cx: p.x, cy: p.y - rad - 10 * gk, fg: badgeCol, bg: badgeBg, alpha: inv ? (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.016))) : 1 });
        });

        // --- enemy tokens ---
        state.enemies.forEach(function (e) {
            if (e.respawnAt) return;
            const p = toScreen(e.pos.x, e.pos.y);
            const invading = e.state === 'invade';
            // facing arrow
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(e.facing || 0);
            ctx.fillStyle = invading ? '#ff5a4a' : '#d8483c';
            ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-2, -8); ctx.lineTo(-2, 8); ctx.closePath(); ctx.fill();
            ctx.restore();
            ctx.fillStyle = invading ? '#c4312b' : '#7c2620';
            ctx.beginPath(); ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2); ctx.fill();
            ctx.lineWidth = 1.8; ctx.strokeStyle = 'rgba(255, 210, 200, 0.9)'; ctx.stroke();
            ctx.font = '11px "Noto Color Emoji", sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(e.icon, p.x, p.y + 0.5);
            if (invading) {
                const pu = 0.5 + 0.5 * Math.sin(now * 0.016);
                ctx.strokeStyle = 'rgba(255, 80, 70, ' + (0.5 + 0.5 * pu) + ')';
                ctx.lineWidth = 2.5;
                ctx.beginPath(); ctx.arc(p.x, p.y, 14 + pu * 3, 0, Math.PI * 2); ctx.stroke();
            }
        });

        // --- friendly squad tokens ---
        aliveSquads().forEach(function (sq) {
            const palette = ['#2f7fe0', '#2a9d8f', '#b06ad8', '#d08a2a', '#3f9e4c', '#c0507a', '#4a90c2', '#8a6ad8'];
            const col = palette[(sq.id - 1) % palette.length];
            const hpR = ROSTER.squadHpRatio(save, sq.id);
            const selected = state.selectedSquadId === sq.id;
            const dispatched = !!sq.dispatchTown;
            const hasHero = ROSTER.squadHasHero(save, sq.id);
            const subLabel = dispatched ? '🛡 수비/수련 중' : (hasHero ? null : '⚠ 영웅없음');
            drawToken(sq.pos.x, sq.pos.y, hasHero ? col : '#6b5f4a', String(sq.id), subLabel, selected, function (p, r) {
                // hp bar
                const w = 26, h = 4;
                ctx.fillStyle = 'rgba(0,0,0,0.65)';
                ctx.fillRect(p.x - w / 2, p.y - r - 8, w, h);
                ctx.fillStyle = hpR > 0.5 ? '#4ee38a' : (hpR > 0.25 ? '#ffc24a' : '#ff5a4a');
                ctx.fillRect(p.x - w / 2, p.y - r - 8, w * Math.max(0.02, hpR), h);
                if (selected) {
                    ctx.font = '800 9px "Noto Sans KR", sans-serif';
                    ctx.fillStyle = 'rgba(255, 244, 200, 0.95)';
                    ctx.textAlign = 'center';
                    ctx.fillText(sq.name, p.x, p.y - r - 14);
                }
            });
        });

        // --- town badges on top (부대 토큰·이름표·적 토큰이 거점 배지를 가리지 않게 마지막에) ---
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
        const w = ctx.measureText(text).width + 10 * k;
        const h = 14 * k;
        const x = cx - w / 2;
        ctx.fillStyle = bg;
        roundRect(ctx, x, cy - h / 2, w, h, h / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        ctx.stroke();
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
        addFloat: addFloat,
        getEnemies: function () { return state.enemies; },
        getTown: function (id) { return TOWN_MAP[id] || null; },
        towns: WORLD_TOWNS, roads: ROAD_LIST,
        toScreen: toScreen, clientToMap: clientToMap,
        rallyPoint: rallyPoint
    };
}
