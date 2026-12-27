// ============================================================
//  LEGION 3D — v4 FQ4 Roster engine (pure data ops, no DOM)
//  Persistent named soldiers · dynamic squads (max 8) ·
//  random-stat commanders · crafting / equipment · permadeath
// ============================================================
import {
    FQ4, SOLDIER_CLASSES, RACES, GROWTH_GRADES, WEAPON_LIST, ARMOR_LIST,
    NAME_POOL, STARTER_SQUADS, CONSCRIPT_POOLS, CONVERT_POOLS, TOWN_EVENTS, WORLD_TOWNS, SQUAD_DEFAULT_NAMES
} from './data.js';

export const CLASS_MAP = SOLDIER_CLASSES;
export const WEAPON_MAP = {};
WEAPON_LIST.forEach(function (w) { WEAPON_MAP[w.id] = w; });
export const ARMOR_MAP = {};
ARMOR_LIST.forEach(function (a) { ARMOR_MAP[a.id] = a; });
export const TOWN_MAP = {};
WORLD_TOWNS.forEach(function (t) { TOWN_MAP[t.id] = t; });

export const MAX_LEVEL = FQ4.maxLevel;
export const MAX_SQUADS = FQ4.maxSquads;

export function expToNext(level) {
    const lv = Math.max(1, Math.min(MAX_LEVEL, level || 1));
    return 45 + (lv - 1) * 35;   // L1 45 · L2 80 · … · L9 325 (누적 1,665)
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
    return {
        maxHp: maxHp, atk: atk, def: def,
        range: cls.range * (race.rangeMul || 1), interval: cls.interval, speed: cls.speed,
        radius: cls.radius, scale: cls.scale, ranged: !!cls.ranged, isCaster: !!cls.isCaster,
        aoe: cls.aoe || 0, cleaveMax: cls.cleaveMax || 1,
        cleaveCos: cls.cleaveCos === undefined ? 0.35 : cls.cleaveCos,
        cleaveRatio: cls.cleaveRatio === undefined ? 0.55 : cls.cleaveRatio,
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
    const level = Math.max(1, Math.min(MAX_LEVEL, spec.level || 1));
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
        isCommander: !!cls.isCommander,
        grade: spec.grade || (cls.isCommander ? 'C' : (cls.isHero ? 'S' : null)),
        base: spec.base || null,
        bonus: spec.bonus ? Object.assign({ hp: 0, atk: 0, def: 0 }, spec.bonus) : { hp: 0, atk: 0, def: 0 },
        lastGrowth: spec.lastGrowth || null,
        weapon: spec.weapon === undefined ? (cls.defWeapon || null) : spec.weapon,
        armor: spec.armor === undefined ? (cls.defArmor || null) : spec.armor,
        kills: 0,
        origin: spec.origin || 'start'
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
    const sq = getSquad(save, squadId) || save.squads[0];
    const s = makeSoldier(save, spec, sq ? sq.id : 1);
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
        dispatchSince: 0, trail: [], trailMax: 24
    };
    save.squads.push(sq);
    save.squads.sort(function (a, b) { return a.id - b.id; });
    return sq;
}

export function disbandSquad(save, id) {
    if (!save.squads || save.squads.length <= 1) return false;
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

export function moveSoldier(save, soldierId, squadId) {
    const s = save.soldiers.find(function (x) { return x.id === soldierId; });
    if (!s || !getSquad(save, squadId)) return false;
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
//  EXP / level up
// ------------------------------------------------------------
export function grantExp(save, s, amount) {
    const res = { gained: 0, levelUps: [] };
    if (!s || !s.alive) return res;
    let amt = Math.max(0, Math.round(amount));
    if (amt <= 0) return res;
    res.gained = amt;
    s.exp = (s.exp || 0) + amt;
    while ((s.level || 1) < MAX_LEVEL && s.exp >= expToNext(s.level || 1)) {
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
    if ((s.level || 1) >= MAX_LEVEL) s.exp = 0;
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
    const sq = getSquad(save, squadId) || leaderSquadOf(save);
    if (!sq) return [];
    let can = Math.min(count || 1, stock, 3);
    const out = [];
    for (let i = 0; i < can; i++) {
        const cost = FQ4.conscriptCost;
        if ((save.gold || 0) < cost.gold || (save.resources.food || 0) < cost.food) break;
        if (save.soldiers.length >= FQ4.maxSoldiers) break;
        save.gold -= cost.gold;
        save.resources.food -= cost.food;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const s = addSoldier(save, { race: pick.race, cls: pick.cls, level: 1, origin: townId }, sq.id);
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
    const sq = getSquad(save, squadId) || leaderSquadOf(save);
    const s = addSoldier(save, {
        name: c.name, race: c.race, cls: c.cls, grade: c.grade, base: c.base, level: 1, origin: 'tavern',
        weapon: SOLDIER_CLASSES[c.cls].defWeapon, armor: SOLDIER_CLASSES[c.cls].defArmor
    }, sq ? sq.id : 1);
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
    }, sq ? sq.id : 3);
}

export function tempSquadFor(save, pref) {
    const byPref = getSquad(save, pref);
    if (byPref) return byPref;
    // fall back to a squad with fewest soldiers, or create a new one
    let best = null, bestN = 1e9;
    (save.squads || []).forEach(function (q) { const n = squadSoldiers(save, q.id).length; if (n < bestN) { bestN = n; best = q; } });
    if (best && bestN < 10) return best;
    return createSquad(save) || best;
}

export function addEventJoiners(save, eventKey) {
    const ev = TOWN_EVENTS[eventKey];
    if (!ev) return { joined: [], squad: null, ev: null };
    const sq = tempSquadFor(save, ev.squadPref);
    const joined = [];
    ev.joiners.forEach(function (j) {
        const s = addSoldier(save, {
            name: j.name, race: j.race, cls: j.cls, level: j.level, weapon: j.weapon, armor: j.armor, origin: 'event'
        }, sq ? sq.id : 1);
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
            target: null, destTown: null, rallyTown: null, state: 'idle', dispatchTown: null, dispatchSince: 0, trail: []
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
    if (!Array.isArray(save.squads) || !save.squads.length) { createDefaultRoster(save); return save; }
    if (!Array.isArray(save.soldiers)) save.soldiers = [];
    save.squads.forEach(function (q) {
        if (!q.pos || typeof q.pos.x !== 'number') {
            const home = TOWN_MAP.home;
            q.pos = { x: home.x, y: home.y + 26 };
        }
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
        if (s.isCommander && !s.base) { s.grade = s.grade || 'C'; s.base = rollCommanderBase(s.class, s.grade); }
        const st = soldierStats(s);
        s.maxHp = st.maxHp;
        if (s.alive) s.hp = Math.max(1, Math.min(s.maxHp, Math.round(s.hp || s.maxHp)));
        else s.hp = 0;
    });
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
