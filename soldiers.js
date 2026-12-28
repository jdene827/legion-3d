// ============================================================
//  LEGION 3D — v4 FQ4 Roster engine (pure data ops, no DOM)
//  Persistent named soldiers · dynamic squads (max 8) ·
//  random-stat commanders · crafting / equipment · permadeath
// ============================================================
import {
    FQ4, SOLDIER_CLASSES, RACES, GROWTH_GRADES, WEAPON_LIST, ARMOR_LIST,
    NAME_POOL, STARTER_SQUADS, CONSCRIPT_POOLS, CONVERT_POOLS, TOWN_EVENTS, WORLD_TOWNS, SQUAD_DEFAULT_NAMES,
    UNARMED_COMBAT, WEAPON_STYLE_LABEL, WEAPON_STYLE_ICON
} from './data.js';

// 부대 진형 프리셋
export const FORMATION_IDS = ['wedge', 'shieldwall', 'ranged'];
export const FORMATIONS = {
    wedge:      { id: 'wedge',      name: '쐐기 돌격',   icon: '🔺', desc: '방패·검 전열이 앞장서고 원거리는 뒤에서 따라오는 기본 쐐기 진형' },
    shieldwall: { id: 'shieldwall', name: '방패 방진',   icon: '🛡️', desc: '방패병이 촘촘한 전열 벽을 세우고 뒤에 근접·원거리가 밀집' },
    ranged:     { id: 'ranged',     name: '원거리 보호', icon: '🏹', desc: '전열이 맨 앞과 양쪽 날개를 막고 궁수·마법사를 중앙 뒤편에 보호' }
};
export function squadFormationId(sq) {
    return (sq && FORMATIONS[sq.formation]) ? sq.formation : 'wedge';
}


export const CLASS_MAP = SOLDIER_CLASSES;
export const WEAPON_MAP = {};
WEAPON_LIST.forEach(function (w) { WEAPON_MAP[w.id] = w; });
export const ARMOR_MAP = {};
ARMOR_LIST.forEach(function (a) { ARMOR_MAP[a.id] = a; });
export const TOWN_MAP = {};
WORLD_TOWNS.forEach(function (t) { TOWN_MAP[t.id] = t; });

export const MAX_LEVEL = FQ4.maxLevel;
// 🔥 NG+ 난이도별 최대 레벨 상승: 보통 10 → 어려움 14 → 악몽 17 → 지옥 20 (+N: 20 + 2N)
export function maxLevelFor(save) {
    const d = Math.max(0, Math.floor((save && save.difficultyLevel) || 0));
    if (d <= 0) return MAX_LEVEL;
    if (d === 1) return 14;
    if (d === 2) return 17;
    if (d === 3) return 20;
    return 20 + 2 * (d - 3);
}
export const MAX_SQUADS = FQ4.maxSquads;
export const MAX_SQUAD_SIZE = FQ4.maxSquadSize || 16;   // v6: 부대 1개 최대 인원 (정원 초과 이동 차단 · 초과 저장 데이터는 본진 대기로 마이그레이션)

export function expToNext(level) {
    const lv = Math.max(1, level || 1);
    return 45 + (lv - 1) * 35;   // L1 45 · L2 80 · … · L9 325 (누적 1,665) · NG+ 고레벨도 같은 식으로 연장
}

function rnd(a, b) { return a + Math.random() * (b - a); }
function rndInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function round1(v) { return Math.round(v * 10) / 10; }

export function nextId(save, prefix) {
    save.seq = (save.seq || 100) + 1;
    return prefix + '_' + save.seq;
}

export function pickName(save, exclude) {
    const used = {};
    (save.soldiers || []).forEach(function (s) { if (s && s.name) used[s.name] = true; });
    (exclude || []).forEach(function (n) { used[n] = true; });
    const free = NAME_POOL.filter(function (n) { return !used[n]; });
    if (free.length) return free[Math.floor(Math.random() * free.length)];
    const base = NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)];
    return base + ' ' + rndInt(2, 99);
}

// ------------------------------------------------------------
//  Soldier stats
// ------------------------------------------------------------
// 장착 무기로 결정되는 전투 방식(사거리·원거리 여부·광역 범위)
// 활/석궁 → 화살(15~19m) · 지팡이 → 마법탄(13~16m) · 대검/룬도끼 → 근접 광역(4.0~4.8m) · 검/전투도끼 → 근접(3.3~3.8m) · 맨손 → 2.6m 짧은 근접
export function weaponCombat(weaponDef, race, cls) {
    const rMul = 1 + ((race && race.rangeMul ? race.rangeMul : 1) - 1) * 0.6;
    if (weaponDef && weaponDef.style) {
        const style = weaponDef.style;
        const ranged = style === 'arrow' || style === 'bolt';
        let range = round1((weaponDef.range || 3.5) * rMul);
        if (style === 'arrow') range = Math.max(15.0, Math.min(19.0, range));
        else if (style === 'bolt') range = Math.max(13.0, Math.min(16.0, range));
        else if (style === 'cleave') range = Math.max(4.0, Math.min(4.8, range));
        else if (style === 'melee') range = Math.max(3.3, Math.min(3.8, range));
        const baseCleave = (cls && cls.cleaveMax) || 1;
        return {
            style: style, ranged: ranged, isCaster: style === 'bolt', range: range,
            aoe: style === 'bolt' ? (weaponDef.aoe || (cls && cls.aoe) || 2.4) : 0,
            cleaveMax: style === 'cleave' ? Math.max(2, baseCleave) : (style === 'melee' ? Math.max(1, Math.min(2, baseCleave)) : 1),
            cleaveCos: style === 'cleave' ? 0.05 : 0.38,
            cleaveRatio: style === 'cleave' ? 0.72 : 0.5
        };
    }
    const u = UNARMED_COMBAT || { style: 'fist', range: 2.6 };
    return {
        style: u.style, ranged: false, isCaster: false, range: u.range, aoe: 0,
        cleaveMax: 1, cleaveCos: 0.4, cleaveRatio: 0.5
    };
}

export function combatStyleText(style) {
    return (WEAPON_STYLE_ICON[style] || '✊') + ' ' + (WEAPON_STYLE_LABEL[style] || '맨손');
}

export function weaponRangeText(weaponDef) {
    if (!weaponDef) return '';
    const wc = weaponCombat(weaponDef, null, null);
    return '사거리 ' + wc.range + 'm';
}

export function soldierStats(s) {
    const cls = SOLDIER_CLASSES[s.class] || SOLDIER_CLASSES.sword;
    const race = RACES[s.race] || RACES['인간'];
    const lv = Math.max(1, s.level || 1);
    const bonus = s.bonus || { hp: 0, atk: 0, def: 0 };
    let baseHp, baseAtk, baseDef;
    if (cls.isCommander && s.base) {
        baseHp = s.base.hp; baseAtk = s.base.atk; baseDef = s.base.def;
    } else if (cls.isHero) {
        baseHp = cls.hp * (1 + 0.16 * (lv - 1));
        baseAtk = cls.atk * (1 + 0.13 * (lv - 1));
        baseDef = cls.def + (lv - 1) * 1.5;
    } else {
        baseHp = cls.hp * (1 + 0.13 * (lv - 1));
        baseAtk = cls.atk * (1 + 0.11 * (lv - 1));
        baseDef = cls.def + (lv - 1) * 1.0;
    }
    const weapon = s.weapon ? WEAPON_MAP[s.weapon] : null;
    const armor = s.armor ? ARMOR_MAP[s.armor] : null;
    const maxHp = Math.max(1, Math.round((baseHp + (bonus.hp || 0)) * race.hpMul + (armor ? armor.hp : 0)));
    const atk = round1((baseAtk + (bonus.atk || 0)) * race.atkMul + (weapon ? weapon.atk : 0));
    const def = round1((baseDef + (bonus.def || 0) + (race.defAdd || 0) + (armor ? armor.def : 0)));
    const wc = weaponCombat(weapon, race, cls);
    return {
        maxHp: maxHp, atk: atk, def: def,
        range: wc.range, interval: cls.interval, speed: cls.speed,
        radius: cls.radius, scale: cls.scale, ranged: wc.ranged, isCaster: wc.isCaster,
        combatStyle: wc.style, combatStyleText: combatStyleText(wc.style),
        aoe: wc.aoe, cleaveMax: wc.cleaveMax,
        cleaveCos: wc.cleaveCos, cleaveRatio: wc.cleaveRatio,
        aura: cls.aura || 0
    };
}

export function refreshMaxHp(s) {
    const st = soldierStats(s);
    s.maxHp = st.maxHp;
    if (s.alive) s.hp = Math.max(1, Math.min(s.maxHp, Math.round(s.hp === undefined ? s.maxHp : s.hp)));
    return st;
}

// ------------------------------------------------------------
//  Commanders: random base stats + growth grade
// ------------------------------------------------------------
export function rollGrade() {
    const r = Math.random();
    if (r < 0.08) return 'S';
    if (r < 0.28) return 'A';
    if (r < 0.60) return 'B';
    return 'C';
}

export function rollCommanderBase(clsKey, gradeKey) {
    const cls = SOLDIER_CLASSES[clsKey];
    const g = GROWTH_GRADES[gradeKey] || GROWTH_GRADES.C;
    return {
        hp: Math.round(cls.hp * rnd(0.86, 1.16) * g.mul),
        atk: round1(cls.atk * rnd(0.86, 1.16) * g.mul),
        def: Math.round(cls.def * rnd(0.85, 1.20) * g.mul + 1)
    };
}

export function commanderCost(clsKey, gradeKey) {
    const cls = SOLDIER_CLASSES[clsKey];
    const g = GROWTH_GRADES[gradeKey] || GROWTH_GRADES.C;
    const base = FQ4.tavernBaseCost + Math.round((cls.hp + cls.atk * 4) * 0.22);
    return Math.round(base * g.mul / 10) * 10;
}

export function rollGrowth(s) {
    const cls = SOLDIER_CLASSES[s.class] || SOLDIER_CLASSES.sword;
    const g = GROWTH_GRADES[s.grade] || GROWTH_GRADES.C;
    const hp = rndInt(g.hpAdd[0], g.hpAdd[1]) + (cls.hp >= 300 ? 2 : 0);
    const atk = rndInt(g.atkAdd[0], g.atkAdd[1]);
    const def = rndInt(g.defAdd[0], g.defAdd[1]) + (cls.def >= 10 ? 1 : 0);
    return { hp: hp, atk: atk, def: def };
}

// ------------------------------------------------------------
//  Soldier construction
// ------------------------------------------------------------
export function makeSoldier(save, spec, squadId) {
    const cls = SOLDIER_CLASSES[spec.cls] || SOLDIER_CLASSES.sword;
    const race = RACES[spec.race] ? spec.race : '인간';
    const level = Math.max(1, Math.min(maxLevelFor(save), spec.level || 1));
    const s = {
        id: spec.id || nextId(save, 's'),
        name: spec.name || pickName(save),
        title: spec.title || cls.name,
        race: race,
        class: spec.cls || 'sword',
        squadId: squadId,
        level: level,
        exp: 0,
        hp: 1,
        maxHp: 1,
        alive: true,
        isHero: !!cls.isHero,
        isCommander: !!(cls.isCommander || spec.isCommander),
        grade: spec.grade || (cls.isCommander ? 'C' : (cls.isHero ? 'S' : (spec.isCommander ? 'C' : null))),
        base: spec.base || null,
        bonus: spec.bonus ? Object.assign({ hp: 0, atk: 0, def: 0 }, spec.bonus) : { hp: 0, atk: 0, def: 0 },
        lastGrowth: spec.lastGrowth || null,
        weapon: spec.weapon === undefined ? (cls.defWeapon || null) : spec.weapon,
        armor: spec.armor === undefined ? (cls.defArmor || null) : spec.armor,
        kills: 0,
        origin: spec.origin || 'start',
        // 🆕 최근 합류 태그용 — 시작 로스터가 아닌 새로 합류한 병사·영웅은 합류 시각을 기록
        joinedAt: spec.joinedAt !== undefined ? spec.joinedAt : ((spec.origin && spec.origin !== 'start') ? Date.now() : null)
    };
    if (s.isCommander && !s.base) s.base = rollCommanderBase(s.class, s.grade);
    const st = soldierStats(s);
    s.maxHp = st.maxHp;
    s.hp = Math.round(st.maxHp * (spec.hpPct === undefined ? 1 : spec.hpPct));
    return s;
}

export function addSoldier(save, spec, squadId) {
    if (!save.soldiers) save.soldiers = [];
    if (save.soldiers.length >= FQ4.maxSoldiers) return null;
    let sid = squadId;
    if (sid !== RESERVE_ID) {
        const sq = getSquad(save, sid) || (save.squads && save.squads[0]);
        sid = sq ? sq.id : RESERVE_ID;
        // 대상 부대가 정원(16명)에 가득 차 있으면 병사 유실 없이 🏰 본진 대기 병력으로 합류
        if (sid !== RESERVE_ID && squadIsFull(save, sid)) sid = RESERVE_ID;
    }
    const s = makeSoldier(save, spec, sid);
    save.soldiers.push(s);
    syncHeroes(save);
    return s;
}

export function syncHeroes(save) {
    const out = [];
    ['garen', 'lina', 'brak'].forEach(function (id) {
        if ((save.soldiers || []).some(function (s) { return s.isHero && s.alive && SOLDIER_CLASSES[s.class] && SOLDIER_CLASSES[s.class].heroId === id; })) out.push(id);
        else if ((save.soldiers || []).some(function (s) { return s.isHero && SOLDIER_CLASSES[s.class] && SOLDIER_CLASSES[s.class].heroId === id; })) out.push(id); // fallen hero stays listed (dimmed)
    });
    save.heroes = out;
    return out;
}

export function heroIdOf(s) {
    const cls = SOLDIER_CLASSES[s.class];
    return cls && cls.heroId ? cls.heroId : null;
}

// ------------------------------------------------------------
//  Squads
// ------------------------------------------------------------
export function getSquad(save, id) {
    if (!save.squads) return null;
    for (let i = 0; i < save.squads.length; i++) if (save.squads[i].id === id) return save.squads[i];
    return null;
}

export function createSquad(save, name) {
    if (!save.squads) save.squads = [];
    if (save.squads.length >= MAX_SQUADS) return null;
    let id = 1;
    while (save.squads.some(function (q) { return q.id === id; })) id++;
    if (id > MAX_SQUADS) return null;
    const home = TOWN_MAP.home || WORLD_TOWNS[0];
    const ang = (id * 1.7) % (Math.PI * 2);
    const sq = {
        id: id,
        name: name || (SQUAD_DEFAULT_NAMES[id] || (id + '부대')),
        pos: { x: home.x + Math.cos(ang) * (18 + id * 4), y: home.y + Math.abs(Math.sin(ang)) * (14 + id * 3) },
        target: null, destTown: null, state: 'idle', dispatchTown: null,
        dispatchSince: 0, trail: [], trailMax: 24, formation: 'wedge'
    };
    save.squads.push(sq);
    save.squads.sort(function (a, b) { return a.id - b.id; });
    return sq;
}

export function disbandSquad(save, id) {
    if (!save.squads) return false;
    const sq = getSquad(save, id);
    if (!sq) return false;
    const members = save.soldiers.filter(function (s) { return s.squadId === id; });
    if (members.length) return false;
    save.squads = save.squads.filter(function (q) { return q.id !== id; });
    return true;
}

export function renameSquad(save, id, name) {
    const sq = getSquad(save, id);
    if (!sq) return false;
    const clean = String(name || '').trim().slice(0, 14);
    if (!clean) return false;
    sq.name = clean;
    return true;
}

// v6: 부대 정원 — 부대원 수(전사한 전설 영웅 포함) 기준. 🏰 본진 대기 병력(squadId 0)은 정원 없음.
export function squadMemberCount(save, squadId) {
    if (!save || !Array.isArray(save.soldiers)) return 0;
    let n = 0;
    for (let i = 0; i < save.soldiers.length; i++) if (save.soldiers[i].squadId === squadId) n++;
    return n;
}
export function squadRoom(save, squadId) {
    if (squadId === RESERVE_ID) return Infinity;
    return Math.max(0, MAX_SQUAD_SIZE - squadMemberCount(save, squadId));
}
export function squadIsFull(save, squadId) {
    return squadId !== RESERVE_ID && squadMemberCount(save, squadId) >= MAX_SQUAD_SIZE;
}

export function moveSoldier(save, soldierId, squadId) {
    const s = save.soldiers.find(function (x) { return x.id === soldierId; });
    if (!s) return false;
    if (squadId !== RESERVE_ID && !getSquad(save, squadId)) return false;
    if (s.squadId === squadId) return true;
    // 부대 정원(16명) 초과 이동 차단 — 본진 대기 병력(squadId 0)으로의 이동은 언제나 허용
    if (squadId !== RESERVE_ID && squadIsFull(save, squadId)) return false;
    s.squadId = squadId;
    return true;
}

// 부대장 임명: 조합 순서를 앞으로 옮겨 그 부대의 첫 생존 병사(=3D 전투 조이스틱 지휘자)로 만든다
export function setCaptain(save, soldierId) {
    const idx = (save.soldiers || []).findIndex(function (x) { return x.id === soldierId; });
    if (idx <= 0) return idx === 0;
    const arr = save.soldiers.splice(idx, 1);
    save.soldiers.unshift(arr[0]);
    return true;
}
export function isSquadCaptain(save, s) {
    if (!s || !s.alive) return false;
    const first = squadAlive(save, s.squadId)[0];
    return !!first && first.id === s.id;
}

export function squadSoldiers(save, squadId) {
    return save.soldiers.filter(function (s) { return s.squadId === squadId; });
}
// ------------------------------------------------------------
//  🏰 본진 대기 병력 (squadId === 0)
//  First Queen 4식 편성 — 부대가 없는 병사는 여명의 성채에서 대기하며 회복한다.
// ------------------------------------------------------------
export const RESERVE_ID = 0;
export const RESERVE_NAME = '🏰 본진 대기 병력';

export function squadLabel(save, id) {
    if (id === RESERVE_ID) return RESERVE_NAME;
    const sq = getSquad(save, id);
    return sq ? (sq.id + '부대 · ' + sq.name) : (id + '부대');
}

export function reserveSoldiers(save) {
    return ((save && save.soldiers) || []).filter(function (s) { return s.squadId === RESERVE_ID; });
}
export function reserveAlive(save) {
    return ((save && save.soldiers) || []).filter(function (s) { return s.squadId === RESERVE_ID && s.alive && s.hp > 0; });
}

// 부대의 대장(영웅): 부대장으로 임명된 영웅이 있으면 그 영웅, 없으면 첫 번째 생존 영웅
// (★ 특수 영웅 · ◆ 일반 영웅 모두 영웅으로 대우)
export function squadLeaderHero(save, squadId) {
    const alive = squadAlive(save, squadId);
    if (!alive.length) return null;
    const first = alive[0];
    if (isLeaderHero(first)) return first;
    for (let i = 0; i < alive.length; i++) if (isLeaderHero(alive[i])) return alive[i];
    return null;
}

// 🏆 First Queen 4 규칙: 영웅(★/◆)이 없는 부대는 해산되고 생존 병사 전원이 본진 대기 병력으로 복귀한다.
// - 편성 화면을 닫을 때 · 전투 종료 직후 · 저장 데이터 로드 시 호출된다.
// - 편성 화면 안에서는 일시적으로 영웅 없는 부대를 허용해 자유롭게 부대장을 바꿀 수 있다.
// - 어떤 경우에도 생존 병사는 삭제되지 않는다 (squadId 0으로 이동).
export function cleanupHerolessSquads(save) {
    const res = { squads: [], aliveMoved: 0, totalMoved: 0, emptyRemoved: 0 };
    if (!save || !Array.isArray(save.squads)) return res;
    const keep = [], drop = [];
    save.squads.forEach(function (q) {
        if (squadHasHero(save, q.id)) keep.push(q);
        else drop.push(q);
    });
    if (!drop.length) return res;
    drop.forEach(function (q) {
        const members = (save.soldiers || []).filter(function (s) { return s.squadId === q.id; });
        let aliveN = 0;
        members.forEach(function (s) {
            s.squadId = RESERVE_ID;
            if (s.alive && s.hp > 0) aliveN++;
        });
        res.squads.push({ id: q.id, name: q.name, moved: aliveN, total: members.length });
        res.aliveMoved += aliveN;
        res.totalMoved += members.length;
        if (!members.length) res.emptyRemoved++;
    });
    save.squads = keep;
    return res;
}

export function squadAlive(save, squadId) {
    return save.soldiers.filter(function (s) { return s.squadId === squadId && s.alive && s.hp > 0; });
}
export function squadAvgLevel(save, squadId) {
    const list = squadAlive(save, squadId);
    if (!list.length) return 0;
    let sum = 0;
    list.forEach(function (s) { sum += s.level || 1; });
    return Math.round((sum / list.length) * 10) / 10;
}
export function squadHpRatio(save, squadId) {
    const list = squadAlive(save, squadId);
    if (!list.length) return 0;
    let hp = 0, max = 0;
    list.forEach(function (s) { hp += Math.max(0, s.hp); max += s.maxHp || 1; });
    return max > 0 ? hp / max : 0;
}
export function squadPower(save, squadId) {
    const list = squadAlive(save, squadId);
    let sum = 0;
    list.forEach(function (s) {
        const st = soldierStats(s);
        sum += st.atk * 2 + st.maxHp * 0.35 + st.def * 3;
    });
    return Math.round(sum);
}
export function squadEmptyCount(save) {
    return (save.squads || []).filter(function (q) { return squadSoldiers(save, q.id).length === 0; }).length;
}
export function leaderSquadOf(save) {
    const sqs = save.squads || [];
    for (let i = 0; i < sqs.length; i++) if (squadAlive(save, sqs[i].id).length) return sqs[i];
    return sqs[0] || null;
}

// ------------------------------------------------------------
//  ⚔ 영웅 필수 전투 규칙 (No hero = no battle)
//  부대는 '살아 있는 영웅' — ★ 특수 영웅(isHero) 또는 ◆ 일반 영웅(isCommander) —
//  이 있을 때만 전투에 출전할 수 있다. 일반 병사만 남은 부대는 전투 불가.
// ------------------------------------------------------------
export function isLeaderHero(s) {
    if (!s || !s.alive || !(s.hp > 0)) return false;
    return !!(s.isHero || s.isCommander);
}

export function squadHasHero(save, squadId) {
    if (!save || !Array.isArray(save.soldiers)) return false;
    for (let i = 0; i < save.soldiers.length; i++) {
        const s = save.soldiers[i];
        if (s && s.squadId === squadId && isLeaderHero(s)) return true;
    }
    return false;
}

// 부대에 살아 있는 영웅 전원 (★ 특수 영웅 + ◆ 일반 영웅) — 편성 카드의 '외 영웅 +N' 표시용
export function squadHeroes(save, squadId) {
    return squadAlive(save, squadId).filter(isLeaderHero);
}

export function totalAliveHeroes(save) {
    let n = 0;
    (save && save.soldiers ? save.soldiers : []).forEach(function (s) { if (isLeaderHero(s)) n++; });
    return n;
}

// 생존 병사가 있으나 영웅이 없는 부대 목록
export function herolessAliveSquads(save) {
    return ((save && save.squads) || []).filter(function (q) {
        return squadAlive(save, q.id).length > 0 && !squadHasHero(save, q.id);
    });
}

// 🚨 소프트락 방지: 전체 생존 영웅 0명 && 주점 최저가 모집도 불가한 골드일 때만 무료 긴급 대장 임명 허용
export function cheapestTavernPrice(save) {
    ensureTavern(save);
    const cands = (save.tavern && save.tavern.candidates) || [];
    let min = Infinity;
    cands.forEach(function (c) { if (c && typeof c.cost === 'number' && c.cost < min) min = c.cost; });
    return isFinite(min) ? min : FQ4.tavernBaseCost;
}

export function canEmergencyHero(save) {
    if (!save) return false;
    if (totalAliveHeroes(save) > 0) return false;
    // 주점 최저가 모집도 불가하거나, 병사 정원이 꽉 차 모집 자체가 불가한 경우
    const full = (save.soldiers || []).length >= FQ4.maxSoldiers;
    return full || (save.gold || 0) < cheapestTavernPrice(save);
}

export function emergencyCommander(save, squadId) {
    if (!canEmergencyHero(save)) return null;
    const cand = rollTavernCandidate(save, []);
    let sq = getSquad(save, squadId);
    if (!sq) sq = herolessAliveSquads(save)[0] || leaderSquadOf(save) || ((save.squads || [])[0] || null);
    // 대상 부대가 정원(16명)에 가득 차 있으면 자리가 있는 부대로 배치, 없으면 새 부대 창설 (정원 초과 방지)
    if (sq && squadIsFull(save, sq.id)) {
        sq = herolessAliveSquads(save).filter(function (q) { return !squadIsFull(save, q.id); })[0]
            || (save.squads || []).filter(function (q) { return !squadIsFull(save, q.id); })[0] || null;
    }
    if (!sq) sq = createSquad(save, '여명 기사단');
    if (!sq) sq = (save.squads || []).filter(function (q) { return !squadIsFull(save, q.id); })[0] || null;
    if (!sq) return null;
    const s = makeSoldier(save, {
        name: cand.name, race: cand.race, cls: cand.cls, grade: cand.grade, base: cand.base, level: 1, origin: 'emergency',
        weapon: SOLDIER_CLASSES[cand.cls].defWeapon, armor: SOLDIER_CLASSES[cand.cls].defArmor
    }, sq ? sq.id : RESERVE_ID);
    if (!save.soldiers) save.soldiers = [];
    save.soldiers.push(s);
    syncHeroes(save);
    return s;
}

// 시작 부대 대장(레이·카렌·마르코) 이름 — 구버전 저장 데이터 마이그레이션용
export const STARTER_LEADER_NAMES = STARTER_SQUADS.map(function (t) { const f = (t.soldiers || [])[0]; return f ? f.name : null; }).filter(Boolean);

// ------------------------------------------------------------
//  EXP / level up
// ------------------------------------------------------------
export function grantExp(save, s, amount) {
    const res = { gained: 0, levelUps: [] };
    if (!s || !s.alive) return res;
    let amt = Math.max(0, Math.round(amount));
    if (amt <= 0) return res;
    res.gained = amt;
    s.exp = (s.exp || 0) + amt;
    const cap = maxLevelFor(save);   // 🔥 NG+ 난이도가 오르면 레벨 상한도 함께 상승
    while ((s.level || 1) < cap && s.exp >= expToNext(s.level || 1)) {
        const beforeMax = s.maxHp || soldierStats(s).maxHp;
        s.exp -= expToNext(s.level || 1);
        s.level = (s.level || 1) + 1;
        let growth = null;
        if (s.isCommander) {
            growth = rollGrowth(s);
            s.bonus = s.bonus || { hp: 0, atk: 0, def: 0 };
            s.bonus.hp += growth.hp; s.bonus.atk += growth.atk; s.bonus.def += growth.def;
            s.lastGrowth = growth;
        }
        const st = soldierStats(s);
        s.maxHp = st.maxHp;
        const delta = Math.max(0, s.maxHp - beforeMax);
        s.hp = Math.min(s.maxHp, Math.round(s.hp + delta));
        res.levelUps.push({ level: s.level, growth: growth });
    }
    if ((s.level || 1) >= cap) s.exp = 0;
    return res;
}

// ------------------------------------------------------------
//  Inventory & equipment
// ------------------------------------------------------------
export function emptyInventory() { return { weapons: {}, armors: {} }; }

export function addItem(save, kind, id, n) {
    const inv = save.inventory || (save.inventory = emptyInventory());
    const bucket = kind === 'armor' ? inv.armors : inv.weapons;
    bucket[id] = (bucket[id] || 0) + (n || 1);
}

export function removeItem(save, kind, id, n) {
    const inv = save.inventory || (save.inventory = emptyInventory());
    const bucket = kind === 'armor' ? inv.armors : inv.weapons;
    if (!bucket[id] || bucket[id] < (n || 1)) return false;
    bucket[id] -= (n || 1);
    if (bucket[id] <= 0) delete bucket[id];
    return true;
}

export function inventoryOf(save, kind) {
    const inv = save.inventory || emptyInventory();
    const bucket = kind === 'armor' ? inv.armors : inv.weapons;
    const map = kind === 'armor' ? ARMOR_MAP : WEAPON_MAP;
    const out = [];
    Object.keys(bucket).forEach(function (id) {
        if (!bucket[id] || !map[id]) return;
        out.push({ id: id, def: map[id], count: bucket[id] });
    });
    return out;
}

export function equipItem(save, soldier, kind, itemId) {
    if (!soldier || !soldier.alive) return false;
    const map = kind === 'armor' ? ARMOR_MAP : WEAPON_MAP;
    if (!map[itemId]) return false;
    const inv = save.inventory || (save.inventory = emptyInventory());
    const bucket = kind === 'armor' ? inv.armors : inv.weapons;
    if (!bucket[itemId]) return false;
    const slot = kind === 'armor' ? 'armor' : 'weapon';
    const prev = soldier[slot];
    bucket[itemId] -= 1;
    if (bucket[itemId] <= 0) delete bucket[itemId];
    if (prev && map[prev]) bucket[prev] = (bucket[prev] || 0) + 1;
    soldier[slot] = itemId;
    if (kind === 'armor') {
        const oldMax = soldier.maxHp || 1;
        const ratio = soldier.hp / oldMax;
        const st = soldierStats(soldier);
        soldier.maxHp = st.maxHp;
        soldier.hp = Math.max(1, Math.min(soldier.maxHp, Math.round(soldier.maxHp * ratio)));
    }
    return true;
}

export function unequipItem(save, soldier, kind) {
    if (!soldier || !soldier.alive) return false;
    const slot = kind === 'armor' ? 'armor' : 'weapon';
    const prev = soldier[slot];
    if (!prev) return false;
    addItem(save, kind, prev, 1);
    soldier[slot] = null;
    if (kind === 'armor') refreshMaxHp(soldier);
    return true;
}

export function craftItem(save, kind, itemId) {
    const def = kind === 'armor' ? ARMOR_MAP[itemId] : WEAPON_MAP[itemId];
    if (!def || !def.cost) return false;
    if ((save.gold || 0) < def.cost.gold || (save.resources.iron || 0) < def.cost.iron) return false;
    save.gold -= def.cost.gold;
    save.resources.iron -= def.cost.iron;
    addItem(save, kind, itemId, 1);
    return true;
}

// ------------------------------------------------------------
//  QoL: 진형 · 부상병 귀환 · 역할 자동 배치 · 빈 장비 자동 장착
// ------------------------------------------------------------
export function setFormation(save, squadId, formationId) {
    const sq = getSquad(save, squadId);
    if (!sq || FORMATION_IDS.indexOf(formationId) === -1) return false;
    sq.formation = formationId;
    return true;
}

function stylePrefForClass(cls) {
    if (!cls) return ['melee', 'cleave'];
    if (cls.isCaster || cls.heroId === 'lina') return ['bolt', 'arrow'];
    if (cls.ranged) return ['arrow', 'bolt'];
    if ((cls.cleaveMax || 1) >= 3 || cls.heroId === 'brak') return ['cleave', 'melee'];
    return ['melee', 'cleave'];
}

export function ensureRestSquad(save) {
    let sq = (save.squads || []).find(function (q) { return q.isRestSquad; });
    if (sq) return sq;
    if ((save.squads || []).length < MAX_SQUADS) {
        sq = createSquad(save, '본진 휴양대');
        if (sq) { sq.isRestSquad = true; sq.formation = 'wedge'; }
    }
    if (!sq) {
        // 부대 정원이 꽉 찼으면 본진에 파견된 부대를 휴양대로 쓴다
        sq = (save.squads || []).find(function (q) { return q.dispatchTown === 'home'; }) || null;
    }
    return sq;
}

// 🚑 부상병(HP 50% 미만)을 여명의 성채 '🏰 본진 대기 병력'(squadId 0)으로 귀환 → 본진에서 회복
// (영웅 없는 휴양 부대를 새로 만들지 않는다 — 대기 병력은 부대 수에 포함되지 않음)
export function returnInjuredToBase(save, hpRatio) {
    const thr = hpRatio === undefined ? 0.5 : hpRatio;
    const ids = [];
    (save.soldiers || []).forEach(function (s) {
        if (!s.alive || s.squadId === RESERVE_ID) return;
        if (s.isHero || s.isCommander) return;   // 영웅(대장)은 부대에 남는다
        if ((s.maxHp || 1) > 0 && (s.hp / (s.maxHp || 1)) < thr) {
            s.squadId = RESERVE_ID;
            ids.push(s.id);
        }
    });
    return { moved: ids.length, ids: ids, squad: null, toReserve: true };
}

// 🧰 빈 장비 슬롯만 자동 장착 (이미 장착된 장비는 절대 덮지 않음)
export function autoEquipEmpty(save) {
    if (!save.inventory) save.inventory = emptyInventory();
    if (!save.inventory.weapons) save.inventory.weapons = {};
    if (!save.inventory.armors) save.inventory.armors = {};
    let weapons = 0, armors = 0;
    (save.soldiers || []).forEach(function (s) {
        if (!s.alive) return;
        const cls = SOLDIER_CLASSES[s.class] || {};
        const race = RACES[s.race] || RACES['인간'];
        if (!s.weapon || !WEAPON_MAP[s.weapon]) {
            const want = stylePrefForClass(cls);
            const inv = save.inventory.weapons;
            let best = null, bestScore = -1;
            Object.keys(inv).forEach(function (id) {
                if (!inv[id] || !WEAPON_MAP[id]) return;
                const w = WEAPON_MAP[id];
                const wc = weaponCombat(w, race, cls);
                const prefIdx = want.indexOf(w.style);
                const score = w.atk * 20 + (prefIdx !== -1 ? 80 - prefIdx * 15 : 0) + wc.range * 0.4;
                if (score > bestScore) { bestScore = score; best = id; }
            });
            if (best) {
                if (!s.weapon) { s.weapon = best; inv[best] -= 1; if (inv[best] <= 0) delete inv[best]; weapons++; }
                else if (equipItem(save, s, 'weapon', best)) weapons++;
            }
        }
        if (!s.armor || !ARMOR_MAP[s.armor]) {
            const inv = save.inventory.armors;
            let best = null, bestScore = -1;
            Object.keys(inv).forEach(function (id) {
                if (!inv[id] || !ARMOR_MAP[id]) return;
                const a = ARMOR_MAP[id];
                const score = a.def * 4 + a.hp;
                if (score > bestScore) { bestScore = score; best = id; }
            });
            if (best) {
                if (!s.armor) { s.armor = best; inv[best] -= 1; if (inv[best] <= 0) delete inv[best]; armors++; }
                else if (equipItem(save, s, 'armor', best)) armors++;
            }
        }
    });
    return { weapons: weapons, armors: armors };
}

// ⚡ 역할 자동 배치 — 전열(탱커·근접)과 원거리를 부대별로 고르게 나누고, 고체력 전열을 부대 앞(부대장)으로
const ROLE_RANK = { shield: 0, hero_garen: 0, cap_shield: 0, barbarian: 1, cap_axe: 1, hero_brock: 1, sword: 2, cap_sword: 2, cap_archer: 3, archer: 3, cap_mage: 4, mage: 4, hero_lina: 4 };
export function autoBalanceSquads(save) {
    const squads = (save.squads || []).filter(function (q) { return !q.isRestSquad; });
    if (!squads.length) return { moved: 0, squads: 0 };
    const sqIds = {};
    squads.forEach(function (q) { sqIds[q.id] = true; });
    // 영웅(★/◆)은 부대장으로서 각 부대에 그대로 둔다 — 일반 병사만 전열/원거리 균형 재배치
    const alive = (save.soldiers || []).filter(function (s) { return s.alive && sqIds[s.squadId] && !(s.isHero || s.isCommander); });
    const heroBySquad = {};
    (save.soldiers || []).forEach(function (s) {
        if (s.alive && sqIds[s.squadId] && (s.isHero || s.isCommander)) {
            (heroBySquad[s.squadId] = heroBySquad[s.squadId] || []).push(s);
        }
    });
    if (!alive.length) return { moved: 0, squads: squads.length, alive: 0, fronts: 0, ranged: 0 };
    const fronts = [], ranged = [];
    alive.forEach(function (s) {
        const st = soldierStats(s);
        if (st.ranged) ranged.push(s); else fronts.push(s);
    });
    fronts.sort(function (a, b) { return (b.maxHp || 0) - (a.maxHp || 0); });
    ranged.sort(function (a, b) { return (b.level || 1) - (a.level || 1); });
    const members = {};
    const room = {};
    let totalRoom = 0;
    squads.forEach(function (q) {
        members[q.id] = [];
        // v6: 부대별 수용 인원 = 최대 정원(16) − 그 부대의 영웅 수
        room[q.id] = Math.max(0, MAX_SQUAD_SIZE - (heroBySquad[q.id] || []).length);
        totalRoom += room[q.id];
    });
    const totalAlive = Math.min(alive.length, totalRoom);
    // 목표 인원: 기존 부대의 일반 병사 비율대로, 단 정원(room) 안에서
    const curSize = {};
    let curSum = 0;
    squads.forEach(function (q) {
        const n = squadAlive(save, q.id).filter(function (s) { return !(s.isHero || s.isCommander); }).length;
        curSize[q.id] = n; curSum += n;
    });
    const target = {};
    let remaining = totalAlive;
    squads.forEach(function (q) {
        const share = curSum > 0 ? Math.round(totalAlive * (curSize[q.id] / curSum)) : Math.round(totalAlive / squads.length);
        target[q.id] = Math.max(0, Math.min(room[q.id], remaining, share));
        remaining -= target[q.id];
    });
    let guard = 0;
    while (remaining > 0 && guard++ < 600) {
        let progressed = false;
        squads.forEach(function (q) {
            if (remaining <= 0) return;
            if (target[q.id] < room[q.id]) { target[q.id]++; remaining--; progressed = true; }
        });
        if (!progressed) break;
    }
    // 1) 전열 배분: 각 부대 목표 인원의 절반 내외(최소 1)을 전열로 채운다
    let fi = 0, ri = 0;
    squads.forEach(function (q) {
        const wantFront = Math.min(target[q.id], Math.max(fronts.length ? 1 : 0, Math.ceil(target[q.id] * 0.6)));
        while (members[q.id].length < wantFront && fi < fronts.length) {
            const s = fronts[fi++]; s.squadId = q.id; members[q.id].push(s);
        }
    });
    // 2) 남은 전열을 목표 인원이 남은 부대로 (정원 초과 금지)
    while (fi < fronts.length) {
        let bestSq = null, bestN = 1e9;
        squads.forEach(function (q) { const n = members[q.id].length; if (n < target[q.id] && n < bestN) { bestN = n; bestSq = q; } });
        if (!bestSq) break;
        const s = fronts[fi++]; s.squadId = bestSq.id; members[bestSq.id].push(s);
    }
    // 3) 원거리를 전열이 있는 부대 뒤로 고르게 (정원 초과 금지)
    while (ri < ranged.length) {
        let bestSq = null, bestN = 1e9;
        squads.forEach(function (q) { const n = members[q.id].length; if (n < target[q.id] && n < bestN) { bestN = n; bestSq = q; } });
        if (!bestSq) break;
        const s = ranged[ri++]; s.squadId = bestSq.id; members[bestSq.id].push(s);
    }
    // 정원 안에 들어가지 못한 병사는 병사 유실 없이 🏰 본진 대기 병력으로
    for (; fi < fronts.length; fi++) fronts[fi].squadId = RESERVE_ID;
    for (; ri < ranged.length; ri++) ranged[ri].squadId = RESERVE_ID;
    // 부대별 정렬: 전열(방패→광역→검, 체력 높은 순) → 원거리(궁수→마법)
    const ordered = [];
    let moved = 0;
    squads.forEach(function (q) {
        // 각 부대의 영웅(대장)을 맨 앞에 고정 — 영웅 없는 부대가 생기지 않는다
        (heroBySquad[q.id] || []).forEach(function (s) { ordered.push(s); });
        members[q.id].sort(function (a, b) {
            const ra = ROLE_RANK[a.class] === undefined ? 5 : ROLE_RANK[a.class];
            const rb = ROLE_RANK[b.class] === undefined ? 5 : ROLE_RANK[b.class];
            if (ra !== rb) return ra - rb;
            return (b.maxHp || 0) - (a.maxHp || 0);
        });
        members[q.id].forEach(function (s) { ordered.push(s); });
    });
    const keep = (save.soldiers || []).filter(function (s) { return !s.alive || !sqIds[s.squadId]; });
    save.soldiers = ordered.concat(keep);
    return { moved: moved, squads: squads.length, alive: totalAlive, fronts: fronts.length, ranged: ranged.length, reserve: (fronts.length + ranged.length) - totalAlive };
}

// v6: 저장 데이터 마이그레이션 — 부대 정원(16명)을 넘는 부대는 영웅(★/◆)을 먼저 전부 남기고,
// 넘치는 비영웅 병사를 🏰 본진 대기 병력(squadId 0)으로 옮긴다. 병사 유실 0.
export function enforceSquadSizeCap(save) {
    const cap = MAX_SQUAD_SIZE;
    const res = { moved: 0, squads: [] };
    if (!save || !Array.isArray(save.squads) || !Array.isArray(save.soldiers)) return res;
    save.squads.forEach(function (q) {
        const members = save.soldiers.filter(function (s) { return s.squadId === q.id; });
        if (members.length <= cap) return;
        const heroes = members.filter(function (s) { return !!(s.isHero || s.isCommander); });
        const rest = members.filter(function (s) { return !(s.isHero || s.isCommander); });
        // 생존 병사 우선 유지, 레벨 높은 순 — 나머지는 본진 대기 병력으로
        rest.sort(function (a, b) {
            const aa = (a.alive && a.hp > 0) ? 1 : 0, bb = (b.alive && b.hp > 0) ? 1 : 0;
            if (aa !== bb) return bb - aa;
            return (b.level || 1) - (a.level || 1);
        });
        const room = Math.max(0, cap - heroes.length);
        const overflow = rest.slice(room);
        overflow.forEach(function (s) { s.squadId = RESERVE_ID; });
        if (overflow.length) { res.moved += overflow.length; res.squads.push({ id: q.id, name: q.name, moved: overflow.length }); }
    });
    return res;
}

// ------------------------------------------------------------
//  Healing / shrine revival / permadeath
// ------------------------------------------------------------
export function healAllCost(save) {
    let missing = 0;
    (save.soldiers || []).forEach(function (s) { if (s.alive) missing += Math.max(0, (s.maxHp || 0) - (s.hp || 0)); });
    if (missing <= 0) return 0;
    return FQ4.healAllCost;
}

export function healAll(save) {
    const cost = healAllCost(save);
    if (cost <= 0) return 0;
    if ((save.gold || 0) < cost) return -1;
    save.gold -= cost;
    (save.soldiers || []).forEach(function (s) { if (s.alive) s.hp = s.maxHp; });
    return cost;
}

export function heroReviveCost(s) {
    const lv = Math.max(1, s.level || 1);
    return {
        gold: FQ4.heroReviveBase + lv * FQ4.heroRevivePerLv,
        iron: 15 + lv * 5,
        food: 30 + lv * 10
    };
}

export function canReviveHero(save, s) {
    if (!s || s.alive || !s.isHero) return false;
    const c = heroReviveCost(s);
    return (save.gold || 0) >= c.gold && (save.resources.iron || 0) >= c.iron && (save.resources.food || 0) >= c.food;
}

export function reviveHero(save, s) {
    if (!canReviveHero(save, s)) return false;
    const c = heroReviveCost(s);
    save.gold -= c.gold;
    save.resources.iron -= c.iron;
    save.resources.food -= c.food;
    s.alive = true;
    s.level = Math.max(1, (s.level || 1) - 1);   // −1 Level penalty
    s.exp = 0;
    const st = soldierStats(s);
    s.maxHp = st.maxHp;
    s.hp = s.maxHp;
    return true;
}

// Death penalty: EVERYONE loses equipped weapon & armor permanently.
// Regular soldiers & ◆ commanders are removed from the roster (permadeath).
// ★ legendary heroes stay (alive:false) — revivable only at 여명의 성채 shrine.
export function applyDeath(save, s) {
    const out = { id: s.id, name: s.name, class: s.class, isHero: !!s.isHero, race: s.race, gone: false, lostWeapon: s.weapon || null, lostArmor: s.armor || null };
    s.weapon = null;
    s.armor = null;
    s.lastGrowth = null;
    if (s.isHero) {
        s.alive = false;
        s.hp = 0;
        s.exp = Math.max(0, (s.exp || 0) - 0);
        out.gone = false;
    } else {
        s.alive = false;
        s.hp = 0;
        out.gone = true;
        save.soldiers = save.soldiers.filter(function (x) { return x.id !== s.id; });
    }
    syncHeroes(save);
    return out;
}

// ------------------------------------------------------------
//  Conscription (📯 징병) — town population stock
// ------------------------------------------------------------
export function ensureConscriptState(save, now) {
    now = now || Date.now();
    if (!save.conscript) save.conscript = {};
    WORLD_TOWNS.forEach(function (t) {
        if (!save.conscript[t.id]) save.conscript[t.id] = { stock: FQ4.conscriptMax, lastRefill: now };
    });
    return save.conscript;
}

export function refillConscript(save, townId, now) {
    now = now || Date.now();
    const st = ensureConscriptState(save, now);
    const c = st[townId];
    if (!c) return 0;
    const elapsed = Math.max(0, now - (c.lastRefill || now));
    const gained = Math.floor(elapsed / FQ4.conscriptRefillMs);
    if (gained > 0) {
        c.stock = Math.min(FQ4.conscriptMax, c.stock + gained);
        c.lastRefill = now - (elapsed % FQ4.conscriptRefillMs);
        if (c.stock >= FQ4.conscriptMax) c.lastRefill = now;
    }
    return c.stock;
}

export function conscript(save, townId, squadId, count, now) {
    now = now || Date.now();
    const stock = refillConscript(save, townId, now);
    const pool = CONSCRIPT_POOLS[townId] || CONSCRIPT_POOLS.home;
    // squadId 0 = 🏰 본진 대기 병력(명시 선택) · 부대가 하나도 없으면 🏰 본진 대기 병력으로
    let targetSid = RESERVE_ID;
    if (squadId !== RESERVE_ID) {
        const sq = getSquad(save, squadId) || leaderSquadOf(save);
        targetSid = sq ? sq.id : RESERVE_ID;
    }
    let can = Math.min(count || 1, stock, 3);
    const out = [];
    for (let i = 0; i < can; i++) {
        const cost = FQ4.conscriptCost;
        if ((save.gold || 0) < cost.gold || (save.resources.food || 0) < cost.food) break;
        if (save.soldiers.length >= FQ4.maxSoldiers) break;
        save.gold -= cost.gold;
        save.resources.food -= cost.food;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const s = addSoldier(save, { race: pick.race, cls: pick.cls, level: 1, origin: townId }, targetSid);
        if (s) { out.push(s); }
    }
    if (out.length) save.conscript[townId].stock = Math.max(0, stock - out.length);
    return out;
}

// ------------------------------------------------------------
//  Tavern (🍺 주점) — ◆ 일반 영웅 (지휘관) 3-candidate board
// ------------------------------------------------------------
export function commanderClassOptions(race) {
    if (race === '엘프') return ['cap_archer', 'cap_mage', 'cap_sword'];
    if (race === '드워프') return ['cap_shield', 'cap_axe', 'cap_shield'];
    return ['cap_shield', 'cap_sword', 'cap_archer', 'cap_mage', 'cap_axe'];
}

export function rollTavernCandidate(save, usedNames) {
    const races = ['인간', '인간', '인간', '엘프', '드워프'];
    const race = races[Math.floor(Math.random() * races.length)];
    const opts = commanderClassOptions(race);
    const cls = opts[Math.floor(Math.random() * opts.length)];
    const grade = rollGrade();
    const name = pickName(save, usedNames);
    return {
        name: name,
        race: race,
        cls: cls,
        grade: grade,
        base: rollCommanderBase(cls, grade),
        cost: commanderCost(cls, grade),
        id: 'cand_' + ((save.seq = (save.seq || 100) + 1))
    };
}

export function rollTavern(save) {
    const cands = [];
    const used = [];
    for (let i = 0; i < FQ4.tavernCount; i++) {
        const c = rollTavernCandidate(save, used);
        used.push(c.name);
        cands.push(c);
    }
    save.tavern = { candidates: cands, rolledAt: Date.now() };
    return cands;
}

export function ensureTavern(save) {
    if (!save.tavern || !Array.isArray(save.tavern.candidates) || !save.tavern.candidates.length) rollTavern(save);
    return save.tavern;
}

export function rerollTavern(save) {
    if ((save.gold || 0) < FQ4.tavernRerollCost) return false;
    save.gold -= FQ4.tavernRerollCost;
    rollTavern(save);
    return true;
}

export function recruitTavern(save, candidateId, squadId) {
    const t = ensureTavern(save);
    const idx = t.candidates.findIndex(function (c) { return c.id === candidateId; });
    if (idx === -1) return null;
    const c = t.candidates[idx];
    if ((save.gold || 0) < c.cost) return null;
    if (save.soldiers.length >= FQ4.maxSoldiers) return null;
    save.gold -= c.cost;
    // squadId 0 = 🏰 대기 병력(새 부대 편성용) 명시 선택 — 그대로 대기 병력으로 합류
    // squadId 없음/미지정 = 기존 동작(첫 부대, 부대가 없으면 창설) 유지
    let targetSid = RESERVE_ID;
    if (squadId !== RESERVE_ID) {
        let sq = getSquad(save, squadId) || leaderSquadOf(save);
        if (!sq) sq = createSquad(save, '여명 기사단');   // 부대가 하나도 없으면 첫 영웅이 이끌 부대를 창설
        targetSid = sq ? sq.id : RESERVE_ID;
    }
    const s = addSoldier(save, {
        name: c.name, race: c.race, cls: c.cls, grade: c.grade, base: c.base, level: 1, origin: 'tavern',
        weapon: SOLDIER_CLASSES[c.cls].defWeapon, armor: SOLDIER_CLASSES[c.cls].defArmor
    }, targetSid);
    t.candidates.splice(idx, 1);
    return s;
}

// ------------------------------------------------------------
//  Convert (포로/전향) & town joiners
// ------------------------------------------------------------
export function makeConvertSoldier(save, raceKey, squadId) {
    const pool = CONVERT_POOLS[raceKey] || CONVERT_POOLS['오크'];
    const used = [];
    const sq = getSquad(save, squadId) || getSquad(save, 3) || leaderSquadOf(save);
    const free = pool.filter(function (p) { return !(save.soldiers || []).some(function (s) { return s.name === p.name && s.race === p.race; }); });
    const pick = (free.length ? free : pool)[Math.floor(Math.random() * (free.length ? free.length : pool.length))];
    return addSoldier(save, {
        name: pick.name, title: pick.title, race: pick.race, cls: pick.cls, level: 2,
        weapon: pick.weapon, armor: pick.armor, origin: 'convert'
    }, sq ? sq.id : RESERVE_ID);
}

export function tempSquadFor(save, pref) {
    const byPref = getSquad(save, pref);
    if (byPref && !squadIsFull(save, byPref.id)) return byPref;
    // fall back to a squad with fewest soldiers (영웅이 이끄는 기존 부대에 합류) — 정원(16명) 가득 찬 부대는 제외
    let best = null, bestN = 1e9;
    (save.squads || []).forEach(function (q) { if (squadIsFull(save, q.id)) return; const n = squadSoldiers(save, q.id).length; if (n < bestN) { bestN = n; best = q; } });
    if (best) return best;
    return null;   // 모든 부대 정원 → 🏰 본진 대기 병력으로 합류
}

export function addEventJoiners(save, eventKey) {
    const ev = TOWN_EVENTS[eventKey];
    if (!ev) return { joined: [], squad: null, ev: null };
    const sq = tempSquadFor(save, ev.squadPref);
    const joined = [];
    ev.joiners.forEach(function (j) {
        const s = addSoldier(save, {
            name: j.name, race: j.race, cls: j.cls, level: j.level, weapon: j.weapon, armor: j.armor, origin: 'event'
        }, sq ? sq.id : RESERVE_ID);
        if (s) joined.push(s);
    });
    if (ev.bonus) {
        if (ev.bonus.food) save.resources.food += ev.bonus.food;
        if (ev.bonus.iron) save.resources.iron += ev.bonus.iron;
        if (ev.bonus.gold) { save.gold += ev.bonus.gold; save.totalGold += ev.bonus.gold; }
    }
    syncHeroes(save);
    return { joined: joined, squad: sq, ev: ev };
}

// ------------------------------------------------------------
//  Starting roster + save migration
// ------------------------------------------------------------
export function createDefaultRoster(save) {
    const home = TOWN_MAP.home || WORLD_TOWNS[0];
    save.squads = [];
    save.soldiers = [];
    save.inventory = { weapons: { iron_sword: 2, hand_axe: 1, oak_staff: 1 }, armors: { leather: 2 } };
    STARTER_SQUADS.forEach(function (tpl) {
        const sq = {
            id: tpl.id, name: tpl.name,
            pos: { x: home.x + tpl.offset.x, y: home.y + tpl.offset.y },
            target: null, destTown: null, rallyTown: null, state: 'idle', dispatchTown: null, dispatchSince: 0, trail: [], formation: 'wedge'
        };
        save.squads.push(sq);
        tpl.soldiers.forEach(function (sp) {
            const s = makeSoldier(save, Object.assign({ origin: 'start' }, sp), sq.id);
            save.soldiers.push(s);
        });
    });
    save.flags = save.flags || {};
    save.conscript = null;
    ensureConscriptState(save, Date.now());
    ensureTavern(save);
    syncHeroes(save);
    return save;
}

export function normalizeRoster(save) {
    if (!Array.isArray(save.squads) || !save.squads.length) {
        // 부대가 모두 해산된 저장 데이터 — 병사(대기 병력)가 남아 있으면 그대로 두고, 완전히 새 저장일 때만 시작 로스터 생성
        if (!Array.isArray(save.soldiers) || !save.soldiers.length) { createDefaultRoster(save); return save; }
        save.squads = [];
    }
    if (!Array.isArray(save.soldiers)) save.soldiers = [];
    save.squads.forEach(function (q) {
        if (!q.pos || typeof q.pos.x !== 'number') {
            const home = TOWN_MAP.home;
            q.pos = { x: home.x, y: home.y + 26 };
        }
        if (!q.formation || FORMATION_IDS.indexOf(q.formation) === -1) q.formation = 'wedge';
        if (q.state === undefined) q.state = 'idle';
        if (q.trail === undefined) q.trail = [];
        q.trailMax = q.trailMax || 24;
        if (q.dispatchTown === undefined) q.dispatchTown = null;
        if (q.dispatchSince === undefined) q.dispatchSince = 0;
        if (q.target === undefined) q.target = null;
        if (q.destTown === undefined) q.destTown = null;
        if (q.rallyTown === undefined) q.rallyTown = null;
    });
    save.soldiers.forEach(function (s) {
        if (s.bonus === undefined) s.bonus = { hp: 0, atk: 0, def: 0 };
        if (s.alive === undefined) s.alive = true;
        if (s.level === undefined) s.level = 1;
        if (s.exp === undefined) s.exp = 0;
        if (s.kills === undefined) s.kills = 0;
        if (s.isHero === undefined) s.isHero = !!(SOLDIER_CLASSES[s.class] && SOLDIER_CLASSES[s.class].isHero);
        if (s.isCommander === undefined) s.isCommander = !!(SOLDIER_CLASSES[s.class] && SOLDIER_CLASSES[s.class].isCommander);
        // 마이그레이션: 이전 저장 데이터의 시작 부대 대장(레이·카렌·마르코)은 ◆ 일반 영웅으로 승격
        if (!s.isHero && !s.isCommander && s.origin === 'start' && STARTER_LEADER_NAMES.indexOf(s.name) !== -1) {
            s.isCommander = true;
            s.grade = s.grade || 'C';
        }
        if (s.isCommander && !s.base) { s.grade = s.grade || 'C'; s.base = rollCommanderBase(s.class, s.grade); }
        const st = soldierStats(s);
        s.maxHp = st.maxHp;
        if (s.alive) s.hp = Math.max(1, Math.min(s.maxHp, Math.round(s.hp || s.maxHp)));
        else s.hp = 0;
        // squadId 0 = 🏰 본진 대기 병력. 존재하지 않는 부대를 가리키면 대기 병력으로 복귀 (병사 유실 없음)
        if (s.squadId === undefined || s.squadId === null) s.squadId = RESERVE_ID;
        else if (s.squadId !== RESERVE_ID && !getSquad(save, s.squadId)) s.squadId = RESERVE_ID;
    });
    // 영웅(★/◆) 없는 부대는 정리: 생존 병사 전원을 🏰 본진 대기 병력으로 복귀시키고 부대 삭제
    cleanupHerolessSquads(save);
    // v6: 부대 정원(16명) 초과 저장 데이터 마이그레이션 — 영웅 우선 유지, 초과 비영웅은 🏰 본진 대기 병력으로 (유실 0)
    const capRes = enforceSquadSizeCap(save);
    if (capRes.moved > 0) {
        if (!save.flags) save.flags = {};
        save.flags.squadCapMoved = capRes.moved;
    }
    if (!save.inventory) save.inventory = emptyInventory();
    if (!save.inventory.weapons) save.inventory.weapons = {};
    if (!save.inventory.armors) save.inventory.armors = {};
    if (!save.flags) save.flags = {};
    if (typeof save.seq !== 'number') save.seq = 100 + save.soldiers.length * 7;
    ensureConscriptState(save, Date.now());
    ensureTavern(save);
    syncHeroes(save);
    return save;
}

export function describeSoldier(s) {
    const cls = SOLDIER_CLASSES[s.class] || {};
    return {
        id: s.id, name: s.name, race: s.race, class: s.class, className: cls.name || s.class,
        level: s.level, exp: s.exp, next: expToNext(s.level), hp: Math.round(s.hp), maxHp: s.maxHp,
        weapon: s.weapon, armor: s.armor, squadId: s.squadId, alive: s.alive, isHero: s.isHero, isCommander: s.isCommander, grade: s.grade
    };
}
