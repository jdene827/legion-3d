// ============================================================
//  LEGION 3D — Master Data (v4 · Master Blueprint companion)
//  Canonical source for Act 1 playable realm map, factions,
//  promotions, relics, showcase dialogues and Act 2/3 roadmaps.
//  Human-readable design doc: DESIGN.md (same values).
// ============================================================

// ---------- Economy / pacing constants ----------
export const ECON = {
    saveVersion: 4,
    maxArmy: 40,
    harvestCapHours: 24,
    counterattackIntervalMs: 10 * 60 * 1000,   // 다음 적 반격 예고까지 (실시간 10분)
    counterattackWindowMs: 30 * 60 * 1000,     // 방어 출격 가능 시간 (30분)
    counterattackEnemyMul: { hp: 1.18, dmg: 1.12 },
    counterattackRewardMul: 2,
    heroMaxLevel: 10,
    heroHpPerLevel: 0.12,
    heroDmgPerLevel: 0.10,
    heroLevelCostBase: 120,
    heroLevelCostStep: 70
};

// ---------- Terrain palettes (battle scene sky / fog / light / ground tint) ----------
export const TERRAIN_PALETTES = {
    title:   { id: 'title',   name: '여명',      sky: ['#1d1b3a', '#5a3d6b', '#c9704a', '#f0b273'], fog: 0xb9855f, hemiSky: 0xffe2b8, hemiGround: 0x3b2c28, sun: 0xffc98a, groundTint: 0xffffff, accent: '#ffd08a' },
    plain:   { id: 'plain',   name: '평원',      sky: ['#1d1b3a', '#5f4470', '#d4824f', '#f6c184'], fog: 0xc98a5e, hemiSky: 0xffe6c0, hemiGround: 0x3b2c28, sun: 0xffcf96, groundTint: 0xffffff, accent: '#ffd08a' },
    forest:  { id: 'forest',  name: '숲',        sky: ['#0f241c', '#24503f', '#5c9a63', '#c9e8a0'], fog: 0x6f9a78, hemiSky: 0xd8ffd0, hemiGround: 0x1f2e22, sun: 0xc9f0b0, groundTint: 0x9fe0a2, accent: '#a8f0a0' },
    bridge:  { id: 'bridge',  name: '강가·다리', sky: ['#0f1b38', '#28497a', '#7b9fd0', '#e6d4b8'], fog: 0x7f95bd, hemiSky: 0xcfe4ff, hemiGround: 0x2a3040, sun: 0xbcd4ff, groundTint: 0xa9c6e6, accent: '#8fd0ff' },
    ruin:    { id: 'ruin',    name: '폐허',      sky: ['#1c1030', '#4a2d6b', '#9c6a9f', '#e0b48a'], fog: 0x8b6f9f, hemiSky: 0xe6d0ff, hemiGround: 0x2e2238, sun: 0xd8b4ff, groundTint: 0xbba6d8, accent: '#d2a8ff' },
    volcano: { id: 'volcano', name: '화산',      sky: ['#200a0c', '#5a1414', '#b8401e', '#f0a050'], fog: 0xa3402a, hemiSky: 0xffc4a0, hemiGround: 0x2e1610, sun: 0xff9a5c, groundTint: 0xe6a084, accent: '#ff9166' },
    citadel: { id: 'citadel', name: '성채',      sky: ['#10142a', '#2a3760', '#6f6f9e', '#c7b8d8'], fog: 0x6f7396, hemiSky: 0xd0dcff, hemiGround: 0x232838, sun: 0xb8c8ff, groundTint: 0xa8b6cc, accent: '#9fb8ff' }
    ,mountain: { id: 'mountain', name: '산악',    sky: ['#1a1a26', '#3d4053', '#8b8fa3', '#d8d2c2'], fog: 0x8a8c9a, hemiSky: 0xe4e8f4, hemiGround: 0x2a2a30, sun: 0xdcdcd0, groundTint: 0xb0aca4, accent: '#ffd08a' }
};

// ---------- v6: Biome diorama themes per territory (sky dome / fog / light / ground art / ambient motes) ----------
export const BIOMES = {
    dawn: {
        id: 'dawn', name: '여명', label: '여명의 성채 — 햇살 드는 초원',
        sky: ['#22305f', '#7a4a72', '#e58a52', '#ffd49a'],
        fog: 0xe2a06c, fogNear: 70, fogFar: 196,
        hemiSky: 0xfff0d8, hemiGround: 0x3f3428, hemiInt: 1.02,
        sun: 0xffe2b4, sunInt: 2.12, rim: 0x9fbcff, rimInt: 0.55,
        ground: 'dawn', particle: { color: 0xffe08a, opacity: 0.85, kind: 'pollen' }
    },
    forest: {
        id: 'forest', name: '숲', label: '엘프의 숲 — 이끼 낀 숲속 공터',
        sky: ['#0c2622', '#1d5047', '#4e8f66', '#c4e79c'],
        fog: 0x6f9a78, fogNear: 58, fogFar: 176,
        hemiSky: 0xd8ffd0, hemiGround: 0x1d3024, hemiInt: 0.98,
        sun: 0xd6f0b2, sunInt: 1.92, rim: 0x63e0b2, rimInt: 0.58,
        ground: 'forest', particle: { color: 0xd6ff8e, opacity: 0.95, kind: 'firefly' }
    },
    bridge: {
        id: 'bridge', name: '강가·다리', label: '황혼의 다리 — 노을빛 돌다리',
        sky: ['#241a46', '#5b3478', '#c96a63', '#ffb87a'],
        fog: 0xb97b7e, fogNear: 60, fogFar: 182,
        hemiSky: 0xffe6da, hemiGround: 0x2c2c3c, hemiInt: 0.98,
        sun: 0xffc8a0, sunInt: 2.02, rim: 0x9d8bff, rimInt: 0.62,
        ground: 'bridge', particle: { color: 0xffc98a, opacity: 0.7, kind: 'pollen' }
    },
    mine: {
        id: 'mine', name: '광산', label: '드워프 광산 — 용광로가 빛나는 채석장',
        sky: ['#171310', '#3b2a20', '#7c4a28', '#d27c3a'],
        fog: 0x7a4a2e, fogNear: 52, fogFar: 168,
        hemiSky: 0xffe2c4, hemiGround: 0x2a1e18, hemiInt: 0.96,
        sun: 0xffc490, sunInt: 1.92, rim: 0xff8a4c, rimInt: 0.6,
        ground: 'mine', particle: { color: 0xffa64a, opacity: 0.95, kind: 'spark' }
    },
    ruins: {
        id: 'ruins', name: '폐허', label: '잊힌 폐허 — 달빛 서린 석판 광장',
        sky: ['#0a0f24', '#1c2548', '#3c4a74', '#93a6c8'],
        fog: 0x6c7a9c, fogNear: 52, fogFar: 172,
        hemiSky: 0xc8d8ff, hemiGround: 0x1e2234, hemiInt: 0.9,
        sun: 0xa8c0ff, sunInt: 1.55, rim: 0x7fe6e0, rimInt: 0.72,
        ground: 'ruins', particle: { color: 0xaef4ff, opacity: 0.85, kind: 'dust' }
    },
    fort: {
        id: 'fort', name: '요새', label: '국경 요새 — 황혼빛 성벽',
        sky: ['#2a1a2e', '#6a2f3a', '#c26a3a', '#f0b060'],
        fog: 0xa0604a, fogNear: 56, fogFar: 174,
        hemiSky: 0xf0d0b0, hemiGround: 0x2a1e22, hemiInt: 0.96,
        sun: 0xffb070, sunInt: 2.0, rim: 0xff6a50, rimInt: 0.58,
        ground: 'fort', particle: { color: 0xffc27a, opacity: 0.75, kind: 'dust' }
    },
    canyon: {
        id: 'canyon', name: '화산', label: '핏빛 협곡 — 붉은 용암 지대',
        sky: ['#2a1218', '#6b1e22', '#c04a28', '#f29a55'],
        fog: 0x9a4a30, fogNear: 52, fogFar: 164,
        hemiSky: 0xffc4a0, hemiGround: 0x2e1610, hemiInt: 0.92,
        sun: 0xff9455, sunInt: 2.0, rim: 0xff5a40, rimInt: 0.66,
        ground: 'canyon', particle: { color: 0xff8a4a, opacity: 0.95, kind: 'ember' }
    },
    temple: {
        id: 'temple', name: '신전', label: '불타는 신전 — 흑요석 제단',
        sky: ['#140a1c', '#3a1238', '#7a1e3e', '#c2423e'],
        fog: 0x5a1e2e, fogNear: 48, fogFar: 156,
        hemiSky: 0xd0a0c0, hemiGround: 0x1c1218, hemiInt: 0.9,
        sun: 0xff7a5c, sunInt: 1.95, rim: 0xd05cff, rimInt: 0.82,
        ground: 'temple', particle: { color: 0xff8a4a, opacity: 0.98, kind: 'ember' }
    },
    abyss: {
        id: 'abyss', name: '심연', label: '심연의 마왕성 — 핏빛·보라 마왕의 옥좌',
        sky: ['#0d0718', '#2e0f3e', '#6e1446', '#b02e52'],
        fog: 0x4a1636, fogNear: 46, fogFar: 152,
        hemiSky: 0xc8a0e0, hemiGround: 0x140c1a, hemiInt: 0.88,
        sun: 0xff5c7a, sunInt: 1.98, rim: 0xff3b8e, rimInt: 0.95,
        ground: 'abyss', particle: { color: 0xff5aa0, opacity: 0.98, kind: 'ember' }
    }
};

// ---------- Enemy factions (Act 1 sub-warbands of the Undead Legion + Act 2/3 major factions) ----------
export const FACTIONS = {
    undead:  { id: 'undead',  major: '해골 군단 (Undead Legion)', name: '해골 군단',   tint: 0xb9b3ff, glow: 0x2a1a55, desc: '균형 잡힌 미니언·전사·석궁·사제 혼성대' },
    bandit:  { id: 'bandit',  major: '해골 군단 (Undead Legion)', name: '숲 도적단',   tint: 0x8fd07a, glow: 0x1d4a16, desc: '빠른 미니언 물량과 석궁 약탈자 중심' },
    crimson: { id: 'crimson', major: '해골 군단 (Undead Legion)', name: '붉은 해골',   tint: 0xff8a7a, glow: 0x5a1010, desc: '공격적인 붉은 뼈 전사와 핏빛 석궁수' },
    wraith:  { id: 'wraith',  major: '해골 군단 (Undead Legion)', name: '폐허의 망령', tint: 0x7fe6e0, glow: 0x0f4540, desc: '원거리 사제 마법 비중이 높은 망령 군단' },
    steel:   { id: 'steel',   major: '해골 군단 (Undead Legion)', name: '강철 수호병', tint: 0xa8c8ec, glow: 0x1d3f6e, desc: '단단한 전사 전열 + 강철 사제 지원' },
    priest:  { id: 'priest',  major: '해골 군단 (Undead Legion)', name: '심연의 사제', tint: 0xd79bff, glow: 0x40156a, desc: '심연 마도사가 후방에서 광역 탄막을 퍼붓는다' },
    abyss:   { id: 'abyss',   major: '해골 군단 (Undead Legion)', name: '심연 군단',   tint: 0xff74b8, glow: 0x520a4a, desc: '마왕 친위대 — 모든 병종이 강화된 최종 구역' },
    // Act 2 / 3 (roadmap · preview only)
    sandorc: { id: 'sandorc', major: '모래 오크 부족연맹 (Sand Orc Warbands)', name: '모래 오크', tint: 0xe0a86a, glow: 0x5a3210, desc: '돌진형 오크 전사와 투창 약탈자', planned: true },
    iron:    { id: 'iron',    major: '철의 연맹 (Iron Golems)', name: '강철 골렘',   tint: 0x9fb4c8, glow: 0x203040, desc: '느리지만 무거운 강철 골렘과 용광로 수호자', planned: true },
    demon:   { id: 'demon',   major: '심연 마족 (Abyssal Demons)', name: '심연 악마',  tint: 0xff5a8a, glow: 0x5a0a2a, desc: '화염 마법·소환·광역 강타를 쓰는 심연 악마', planned: true }
};

export const DEFAULT_ENEMY_MIX = { minion: 0.5, warrior: 0.5, rogue: 0.65, mage: 0.35 };

// ---------- Act 1 · 여명의 왕국 — 10 connected nodes (playable) ----------
export const ACT1_NODES = [
    {
        id: 'home', name: '여명의 성채', icon: '🏰', tier: 0, difficulty: '아군 본거지', terrain: 'plain', biome: 'dawn', power: 0,
        desc: '원정대가 출발하는 아군의 시작 거점', x: 180, y: 410, links: ['plains', 'forest'], start: true, garrison: 3,
        output: { gold: 40, food: 30, iron: 10 }
    },
    {
        id: 'plains', name: '곡창 평야', icon: '🌾', tier: 1, difficulty: '쉬움', terrain: 'plain', power: 500,
        desc: '보상: 골드 + 병력 · 식량 산지', x: 282, y: 325, links: ['home', 'bridge'], rewardBias: 'troops', goldBonus: 150, garrison: 2,
        output: { gold: 35, food: 90, iron: 0 },
        faction: 'undead', enemyMix: { minion: 0.65, warrior: 0.35, rogue: 0.75, mage: 0.25 },
        boss: { title: '해골 군주', land: '곡창 평야', tint: 0x9a6bff, emissive: 0x4a148c, accent: '#d98cff', modelKey: 'Skeleton' }
    },
    {
        id: 'forest', name: '고대 숲', icon: '🌲', tier: 2, difficulty: '쉬움~보통', terrain: 'forest', power: 800,
        desc: '숲 도적단의 석궁 매복 — 원거리 영입 보상', x: 78, y: 325, links: ['home', 'ruins'], rewardBias: 'ranged', garrison: 2,
        output: { gold: 25, food: 70, iron: 10 },
        faction: 'bandit', enemyMix: { minion: 0.45, warrior: 0.55, rogue: 0.9, mage: 0.1 },
        boss: { title: '그림자 도적왕', land: '고대 숲', tint: 0x8fd07a, emissive: 0x1d4a16, accent: '#aef09a', modelKey: 'SkeletonRogue' }
    },
    {
        id: 'bridge', name: '황혼의 다리', icon: '🌉', tier: 2, difficulty: '보통', terrain: 'bridge', power: 1100,
        desc: '붉은 해골의 통행세 — 골드 산지', x: 282, y: 235, links: ['plains', 'fortress'], garrison: 2,
        output: { gold: 70, food: 20, iron: 10 },
        faction: 'crimson', enemyMix: { minion: 0.35, warrior: 0.65, rogue: 0.5, mage: 0.5 },
        boss: { title: '핏빛 기사', land: '황혼의 다리', tint: 0xff5b5b, emissive: 0x6e0d12, accent: '#ff8074', modelKey: 'Skeleton' }
    },
    {
        id: 'ruins', name: '잊힌 폐허', icon: '🏛️', tier: 2, difficulty: '보통', terrain: 'ruin', power: 1300,
        desc: '폐허의 망령 마도사 — 철 산지', x: 78, y: 235, links: ['forest', 'fortress'], garrison: 2,
        output: { gold: 45, food: 10, iron: 60 },
        faction: 'wraith', enemyMix: { minion: 0.4, warrior: 0.6, rogue: 0.3, mage: 0.7 },
        boss: { title: '폐허의 망령군주', land: '잊힌 폐허', tint: 0x7fe6e0, emissive: 0x0f4540, accent: '#8ff5ee', modelKey: 'SkeletonMage' }
    },
    {
        id: 'fortress', name: '철광산 요새', icon: '⚒️', tier: 3, difficulty: '보통~어려움', terrain: 'citadel', power: 1700,
        desc: '강철 수호병의 요새 — 철 대량 산지', x: 180, y: 235, links: ['bridge', 'ruins', 'temple', 'canyon'], garrison: 3,
        output: { gold: 45, food: 10, iron: 120 },
        faction: 'steel', enemyMix: { minion: 0.25, warrior: 0.75, rogue: 0.45, mage: 0.55 },
        boss: { title: '강철 해골왕', land: '철광산 요새', tint: 0xa9d0ff, emissive: 0x1d3f6e, accent: '#a8d4ff', modelKey: 'Skeleton' }
    },
    {
        id: 'temple', name: '불타는 신전', icon: '🔥', tier: 3, difficulty: '어려움', terrain: 'ruin', power: 2100,
        desc: '심연의 사제단 — 골드 산지', x: 78, y: 140, links: ['fortress', 'barrow'], garrison: 2,
        output: { gold: 100, food: 20, iron: 25 },
        faction: 'priest', enemyMix: { minion: 0.3, warrior: 0.7, rogue: 0.2, mage: 0.8 },
        boss: { title: '잿빛 학살자', land: '불타는 신전', tint: 0xff9a2e, emissive: 0x6b2e00, accent: '#ffb866', modelKey: 'SkeletonMage' }
    },
    {
        id: 'canyon', name: '핏빛 협곡', icon: '🩸', tier: 4, difficulty: '어려움', terrain: 'volcano', power: 2500,
        desc: '붉은 화산 지대 — 금속·골드 산지', x: 282, y: 140, links: ['fortress', 'barrow', 'castle'], garrison: 3,
        output: { gold: 95, food: 20, iron: 70 },
        faction: 'crimson', enemyMix: { minion: 0.55, warrior: 0.45, rogue: 0.5, mage: 0.5 },
        boss: { title: '심연의 해골대왕', land: '핏빛 협곡', tint: 0xff3355, emissive: 0x5a0a1e, accent: '#ff6b84', modelKey: 'Skeleton' }
    },
    {
        id: 'barrow', name: '안개의 고분', icon: '🕯️', tier: 5, difficulty: '매우 어려움', terrain: 'ruin', power: 2900,
        desc: '폐허의 대사제와 심연 사제단의 본거지', x: 180, y: 140, links: ['temple', 'canyon', 'castle'], garrison: 3,
        output: { gold: 80, food: 10, iron: 85 },
        faction: 'priest', enemyMix: { minion: 0.35, warrior: 0.65, rogue: 0.25, mage: 0.75 },
        boss: { title: '폐허의 대사제', land: '안개의 고분', tint: 0xc77dff, emissive: 0x3d0f66, accent: '#d9a6ff', modelKey: 'SkeletonMage' }
    },
    {
        id: 'castle', name: '심연의 마왕성', icon: '👑', tier: 6, difficulty: '최종 보스', terrain: 'citadel', power: 3600,
        desc: '대륙 통일의 최후 결전', x: 180, y: 46, links: ['canyon', 'barrow'], final: true, garrison: 4,
        output: { gold: 117, food: 26, iron: 62 },
        faction: 'abyss', enemyMix: { minion: 0.45, warrior: 0.55, rogue: 0.5, mage: 0.5 },
        boss: { title: '심연의 마왕', land: '심연의 마왕성', tint: 0xff3b8e, emissive: 0x520a4a, accent: '#ff7dc4', modelKey: 'Skeleton' }
    }
];

// ---------- 3-Continent campaign structure (Act 1 playable, Act 2/3 roadmap) ----------
export const CONTINENTS = [
    {
        act: 1, id: 'act1', name: '1막 · 여명의 왕국', short: '여명의 왕국', icon: '🏰',
        subtitle: '무너진 왕국의 마지막 기사단장',
        nodeCount: 10, playable: true,
        factionName: '해골 군단 · 5개 이단 무리',
        heroes: ['철벽 가렌', '폭풍 리나', '광전사 브락'],
        unlockText: '기본 해금',
        story: '왕국이 무너진 지 10년. 마지막 기사단장이 여명의 성채에서 깃발을 다시 세운다. 곡창 평야부터 심연의 마왕성까지 9개 거점을 되찾아라.'
    },
    {
        act: 2, id: 'act2', name: '2막 · 붉은 사막', short: '붉은 사막', icon: '🏜️',
        subtitle: '붉은 사막과 철의 연맹',
        nodeCount: 10, playable: false,
        factionName: '모래 오크 부족연맹 · 철의 연맹 (강철 골렘)',
        heroes: ['모래칼날 카림', '불꽃술사 자이나', '사막의 포효 토르가', '매복자 사피르'],
        unlockText: '1막의 심연의 마왕성 점령 시 해금',
        story: '마왕의 잔재를 쫓아 건넌 붉은 사막. 모래 오크 부족연맹이 길을 막고, 그 뒤에는 강철 골렘의 철의 연맹이 용광로를 뿜고 있다.',
        nodes: [
            { id: 'a2_home', name: '붉은 사막 관문', icon: '⛩️', terrain: 'plain', tier: 0, links: ['a2_02', 'a2_03'], output: { gold: 50, food: 30, iron: 10 }, start: true },
            { id: 'a2_02', name: '메마른 오아시스', icon: '🌴', terrain: 'plain', tier: 1, boss: '모래뼈 약탈자', links: ['a2_home', 'a2_04'], power: 1400, output: { gold: 40, food: 100, iron: 0 } },
            { id: 'a2_03', name: '모래 파도 언덕', icon: '🏜️', terrain: 'plain', tier: 1, boss: '숫양뿔 오크 두목', links: ['a2_home', 'a2_05'], power: 1400, output: { gold: 30, food: 40, iron: 30 } },
            { id: 'a2_04', name: '잿빛 대상로', icon: '🐫', terrain: 'bridge', tier: 2, boss: '사막의 약탈자왕', links: ['a2_02', 'a2_06'], power: 2000, output: { gold: 100, food: 20, iron: 10 } },
            { id: 'a2_05', name: '모래 오크 주둔지', icon: '⛺', terrain: 'citadel', tier: 2, boss: '오크 전장대장 그룸', links: ['a2_03', 'a2_07'], power: 2100, output: { gold: 40, food: 20, iron: 40 } },
            { id: 'a2_06', name: '붉은 철광산', icon: '⛏️', terrain: 'ruin', tier: 3, boss: '광산 골렘', links: ['a2_04', 'a2_08'], power: 2900, output: { gold: 40, food: 10, iron: 140 } },
            { id: 'a2_07', name: '협곡의 철교', icon: '🌉', terrain: 'bridge', tier: 3, boss: '철갑 오크 기수', links: ['a2_05', 'a2_08', 'a2_09'], power: 3000, output: { gold: 140, food: 20, iron: 20 } },
            { id: 'a2_08', name: '철의 용광로', icon: '🔥', terrain: 'citadel', tier: 4, boss: '용광로 수호자', links: ['a2_06', 'a2_07', 'a2_10'], power: 3800, output: { gold: 60, food: 10, iron: 180 } },
            { id: 'a2_09', name: '투기장', icon: '⚔️', terrain: 'ruin', tier: 4, boss: '투기장 챔피언', links: ['a2_07', 'a2_10'], power: 3900, output: { gold: 160, food: 30, iron: 20 } },
            { id: 'a2_10', name: '철의 연맹 본부', icon: '🏰', terrain: 'citadel', tier: 5, boss: '철의 연맹장 발드르', links: ['a2_08', 'a2_09'], power: 4800, output: { gold: 220, food: 40, iron: 140 }, final: true }
        ]
    },
    {
        act: 3, id: 'act3', name: '3막 · 심연의 화산', short: '심연의 화산', icon: '🌋',
        subtitle: '심연의 화산과 마왕성',
        nodeCount: 10, playable: false,
        factionName: '심연 마족 · 대마왕 친위대',
        heroes: ['성기사단장 아르겐', '빙결의 마도사 미레아', '용살자 카일', '별의 궁수 엘린'],
        unlockText: '2막의 철의 연맹 본부 점령 시 해금',
        story: '용암이 흐르는 심연의 화산. 심연 마족의 친위대를 뚫고 대마왕 아바돈의 옥좌에 마지막 검을 꽂아라.',
        nodes: [
            { id: 'a3_home', name: '화산 기슭 야영지', icon: '⛺', terrain: 'volcano', tier: 0, links: ['a3_02', 'a3_03'], output: { gold: 60, food: 40, iron: 15 }, start: true },
            { id: 'a3_02', name: '잿불 평원', icon: '🌋', terrain: 'volcano', tier: 1, boss: '잿불 악마', links: ['a3_home', 'a3_04'], power: 3200, output: { gold: 50, food: 80, iron: 20 } },
            { id: 'a3_03', name: '용암 협곡', icon: '🔥', terrain: 'volcano', tier: 1, boss: '용암 괴물', links: ['a3_home', 'a3_05'], power: 3200, output: { gold: 50, food: 30, iron: 50 } },
            { id: 'a3_04', name: '흑요석 폐허', icon: '🏛️', terrain: 'ruin', tier: 2, boss: '흑요석 파수꾼', links: ['a3_02', 'a3_06'], power: 4000, output: { gold: 60, food: 20, iron: 80 } },
            { id: 'a3_05', name: '심연 제단', icon: '🕯️', terrain: 'ruin', tier: 2, boss: '심연 사제장', links: ['a3_03', 'a3_07'], power: 4100, output: { gold: 180, food: 30, iron: 30 } },
            { id: 'a3_06', name: '심연의 구덩이', icon: '🕳️', terrain: 'volcano', tier: 3, boss: '심연 포식자', links: ['a3_04', 'a3_08'], power: 5000, output: { gold: 70, food: 20, iron: 120 } },
            { id: 'a3_07', name: '마왕성 외성', icon: '🏯', terrain: 'citadel', tier: 3, boss: '심연 성문지기', links: ['a3_05', 'a3_08', 'a3_09'], power: 5100, output: { gold: 200, food: 40, iron: 40 } },
            { id: 'a3_08', name: '친위대 막사', icon: '⛺', terrain: 'citadel', tier: 4, boss: '심연 친위대장', links: ['a3_06', 'a3_07', 'a3_10'], power: 6000, output: { gold: 90, food: 20, iron: 160 } },
            { id: 'a3_09', name: '옥좌 회랑', icon: '👑', terrain: 'ruin', tier: 4, boss: '심연 집행관', links: ['a3_07', 'a3_10'], power: 6100, output: { gold: 220, food: 30, iron: 60 } },
            { id: 'a3_10', name: '심연의 마왕성', icon: '👿', terrain: 'citadel', tier: 5, boss: '대마왕 아바돈', links: ['a3_08', 'a3_09'], power: 7500, output: { gold: 300, food: 60, iron: 200 }, final: true }
        ]
    }
];

// ---------- 12 Named Heroes (3 implemented · 9 planned) ----------
// Factions (4): 여명의 기사단 / 아르카나 결사 / 핏빛 부족 / 그림자 사냥꾼단
// Roles (4): 수호 / 마법 / 파괴 / 사냥
export const PLANNED_HEROES = [
    { id: 'aria',  name: '매의 아리아', faction: '그림자 사냥꾼단', role: '사냥', act: 1, status: 'planned',
      unlock: '1막 9개 적 거점 전부 점령', passive: '치명타 — 20% 확률로 2배 피해', active: '화살 폭풍 (전방 부채꼴 5연발)',
      stats: { hp: 280, dmg: 52, speed: 11.4, range: 18.0, interval: 1.10, aoe: 0 } },
    { id: 'karim', name: '모래칼날 카림', faction: '여명의 기사단', role: '수호', act: 2, status: 'planned',
      unlock: '2막 거점 2곳 점령', passive: '주변 9m 아군 받는 피해 −18%', active: '모래 폭풍 방패 (전방 6m 넉백)',
      stats: { hp: 620, dmg: 38, speed: 11.0, range: 4.6, interval: 1.20, aoe: 0 } },
    { id: 'jaina', name: '불꽃술사 자이나', faction: '아르카나 결사', role: '마법', act: 2, status: 'planned',
      unlock: '2막 거점 4곳 점령', passive: '화염 피해 +15%', active: '유성 소환 (광역 5m · 3연속)',
      stats: { hp: 270, dmg: 56, speed: 10.8, range: 15.0, interval: 1.60, aoe: 4.2 } },
    { id: 'torga', name: '사막의 포효 토르가', faction: '핏빛 부족', role: '파괴', act: 2, status: 'planned',
      unlock: '2막 거점 5곳 점령', passive: '적 처치 시 HP 8% 회복', active: '대지 강타 (광역 6m · 기절 1초)',
      stats: { hp: 460, dmg: 60, speed: 12.2, range: 4.9, interval: 1.00, aoe: 0 } },
    { id: 'saphir', name: '매복자 사피르', faction: '그림자 사냥꾼단', role: '사냥', act: 2, status: 'planned',
      unlock: '2막 거점 8곳 점령', passive: '첫 공격은 확정 치명타', active: '그림자 연사 (관통 3연발)',
      stats: { hp: 290, dmg: 54, speed: 12.0, range: 17.0, interval: 0.95, aoe: 0 } },
    { id: 'argen', name: '성기사단장 아르겐', faction: '여명의 기사단', role: '수호', act: 3, status: 'planned',
      unlock: '3막 거점 3곳 점령', passive: '아군 전체 HP +15%', active: '심판의 방패 (전방 8m 참격)',
      stats: { hp: 700, dmg: 46, speed: 11.2, range: 4.8, interval: 1.15, aoe: 0 } },
    { id: 'mirea', name: '빙결의 마도사 미레아', faction: '아르카나 결사', role: '마법', act: 3, status: 'planned',
      unlock: '3막 거점 5곳 점령', passive: '주변 적 이동속도 −20%', active: '빙결 폭풍 (광역 8m · 3초 둔화)',
      stats: { hp: 280, dmg: 52, speed: 10.8, range: 15.5, interval: 1.55, aoe: 4.6 } },
    { id: 'kyle', name: '용살자 카일', faction: '핏빛 부족', role: '파괴', act: 3, status: 'planned',
      unlock: '3막 거점 7곳 점령', passive: '보스에게 주는 피해 +25%', active: '용맥 일격 (전방 500% 베기)',
      stats: { hp: 500, dmg: 68, speed: 12.4, range: 5.0, interval: 0.98, aoe: 0 } },
    { id: 'elin', name: '별의 궁수 엘린', faction: '그림자 사냥꾼단', role: '사냥', act: 3, status: 'planned',
      unlock: '3막 거점 9곳 점령', passive: '사거리 +4m · 연사 25%', active: '별빛 화살 (최고 HP 적 추적 폭발)',
      stats: { hp: 300, dmg: 58, speed: 11.8, range: 19.0, interval: 0.90, aoe: 0 } }
];

// ---------- Barracks: recruit costs & promotion tree ----------
export const UNIT_CLASSES = [
    { key: 'shield',    name: '방패 기사',   icon: '🛡️', role: '전열 방어', cost: { gold: 45, food: 12 }, base: { hp: 150, dmg: 14 } },
    { key: 'sword',     name: '검 기사',     icon: '⚔️', role: '근접 딜러', cost: { gold: 40, food: 10 }, base: { hp: 110, dmg: 20 } },
    { key: 'archer',    name: '후드 궁수',   icon: '🏹', role: '원거리',   cost: { gold: 55, food: 12 }, base: { hp: 70,  dmg: 13 } },
    { key: 'barbarian', name: '바바리안',    icon: '🪓', role: '돌격 광역', cost: { gold: 85, food: 24 }, base: { hp: 210, dmg: 30 } },
    { key: 'mage',      name: '화염 마법사', icon: '🔥', role: '광역 마법', cost: { gold: 95, food: 28 }, base: { hp: 80,  dmg: 26 } }
];

export const PROMOTIONS = [
    { star: 1, name: '견습',   hpMul: 1.00, dmgMul: 1.00 },
    { star: 2, name: '정예',   hpMul: 1.35, dmgMul: 1.28, cost: { gold: 180, iron: 12 }, ring: 0xcfe3ff },
    { star: 3, name: '근위대', hpMul: 1.75, dmgMul: 1.62, cost: { gold: 420, iron: 35 }, ring: 0xffd75e }
];

// ---------- 6 starter relics (1 slot per hero) ----------
export const RELICS = [
    { id: 'guardian_seal',  name: '수호의 인장',     icon: '🛡️', cost: 180, desc: 'HP +25% · 오라 범위 +1.5m',          hpPct: 0.25, auraRadiusAdd: 1.5 },
    { id: 'flame_ring',     name: '화염 반지',       icon: '💍', cost: 200, desc: '공격력 +22% · 광역 반경 +0.5m',      dmgPct: 0.22, aoeAdd: 0.5 },
    { id: 'blood_amulet',   name: '피의 부적',       icon: '🩸', cost: 190, desc: '공격력 +10% · 흡혈 +12%p',           dmgPct: 0.10, lifestealAdd: 0.12 },
    { id: 'wind_feather',   name: '바람의 깃털',     icon: '🪶', cost: 170, desc: '공격 속도 +12% · HP +5%',            hpPct: 0.05, intervalPct: -0.12 },
    { id: 'iron_shard',     name: '철벽 방패 조각',  icon: '🪨', cost: 160, desc: 'HP +18% · 공격력 +5%',               hpPct: 0.18, dmgPct: 0.05 },
    { id: 'gold_chalice',   name: '황금 성배',       icon: '🏆', cost: 220, desc: '전투 골드 +15% · 영웅 HP +6%',       hpPct: 0.06, goldPct: 0.15 }
];

// ---------- Short dialogue beats (1–2 lines, never text walls) ----------
export const ACT1_DIALOGUES = {
    plains: [
        { speaker: '해골 군주', icon: '💀', side: 'boss', text: '여명의 기사단… 이 평야에서 뼈가 되어라!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '왕국의 새벽은 우리가 지킨다. 전열을 갖춰라!' }
    ],
    forest: [
        { speaker: '그림자 도적왕', icon: '🏹', side: 'boss', text: '이 숲의 길쌔는 우리가 정한다. 통행료를 내놔라!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '어둠 속 화살을 조심해라. 방패를 올려!' }
    ],
    bridge: [
        { speaker: '핏빛 기사', icon: '🗡️', side: 'boss', text: '황혼의 다리는 붉은 뼈로 놓인 길이다.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '다리를 건너는 건 우리다. 밀어붙여라!' }
    ],
    ruins: [
        { speaker: '폐허의 망령군주', icon: '🪄', side: 'boss', text: '잊힌 왕국의 원한을 맞이하라.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '마도사가 뒤에 있다. 사제부터 끊어라!' }
    ],
    fortress: [
        { speaker: '강철 해골왕', icon: '⚙️', side: 'boss', text: '강철은 부서지지 않는다. 너희 검은 부러질 뿐!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '쇠를 녹이는 건 불이다. 신전으로 가자!' }
    ],
    temple: [
        { speaker: '잿빛 학살자', icon: '🔥', side: 'boss', text: '재가 된 신전에서 너희를 불태우리라!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '심연의 사제들이 몰려온다. 흩어지지 마라!' }
    ],
    canyon: [
        { speaker: '심연의 해골대왕', icon: '👹', side: 'boss', text: '핏빛 협곡이 너희의 무덤이다!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '용암이 끓는 땅… 여기서 멈추지 않는다.' }
    ],
    barrow: [
        { speaker: '폐허의 대사제', icon: '🕯️', side: 'boss', text: '안개의 고분에 잠든 자들이 깨어난다.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '사제진을 먼저 무너뜨려라!' }
    ],
    castle: [
        { speaker: '심연의 마왕', icon: '👑', side: 'boss', text: '마지막 기사단장이여, 왕국은 이미 끝났다.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '무너진 왕국… 마지막 검을 들어라!' }
    ],
    // v7: FQ4 심연의 마왕성 첫 입성 보스 인트로 (마왕 초상 portrait-demon-lord.png 사용)
    abyss: [
        { speaker: '심연의 마왕', icon: '👑', side: 'boss', text: '마지막 기사단장이여, 왕국은 이미 끝났다. 네 뼈까지 내 왕좌의 장식이 되리라!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '무너진 왕국… 마지막 검을 들어라! 대륙의 새벽을 여기서 맞이한다!' }
    ],
    low_bridge: [
        { speaker: '강철 해골왕', icon: '⚙️', side: 'boss', text: '강철은 부서지지 않는다. 너희 검은 부러질 뿐!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '이 다리를 넘어야 대륙이 하나가 된다. 밀어붙여라!' }
    ],
    lava_fort: [
        { speaker: '심연의 해골대왕', icon: '👹', side: 'boss', text: '용암이 끓는 이 요새가 너희의 무덤이다!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '화염 군단의 본진… 여기서 멈추지 않는다.' }
    ],
    blood_gate: [
        { speaker: '핏빛 문지기', icon: '🩸', side: 'boss', text: '마왕성의 문은 오직 핏빛으로만 열린다.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '배수진을 쳐라! 마지막 관문을 뚫는다!' }
    ],
    mist_canyon: [
        { speaker: '안개의 망령대사제', icon: '🕯️', side: 'boss', text: '안개에 잠든 자들이 깨어난다.' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '사제진을 먼저 무너뜨려라!' }
    ],
    golden_fields: [
        { speaker: '해골 군주', icon: '💀', side: 'boss', text: '여명의 기사단… 이 평야에서 뼈가 되어라!' },
        { speaker: '기사단장', icon: '⚔️', side: 'leader', text: '왕국의 새벽은 우리가 지킨다. 전열을 갖춰라!' }
    ]
};

export const HERO_QUOTES = {
    garen: '내 방패가 살아 있는 한 누구도 못 지나가오!',
    lina: '폭풍이 부른다… 뒤로 물러나 있으세요.',
    brak: '피의 축제 시작이다! 하하하!'
};

// ============================================================
//  v4 — FQ4 Real-Time Engine data (dynamic squads · persistent
//  named soldiers · 6 real-time towns · races · crafting)
// ============================================================
export const FQ4 = {
    saveVersion: 4,
    maxSquads: 8,
    maxSquadSize: 16,               // v6: 부대 1개 최대 인원 (한 부대 56명 뭉치기 방지 — 다부대 편성·공성 유도)
    maxSoldiers: 60,
    maxLevel: 10,
    offlineCapHours: 8,             // v7: 오프라인 파견 훈련 정산 상한 8시간 (밤샘·출근 시간대 수련 보상 — 본진 8h ≈ 1,613 EXP)
    garrisonOutputBonus: 0.25,      // 파견 부대가 있는 거점 산출 +25%
    convertEliteChance: 0.30,       // 정예 포로 전향 확률 30%
    convertCaptainChance: 0.32,     // 부대장 포로 전향 확률 32% (첫 부대장은 확정)
    heroReviveBase: 250,            // ★ 전설 영웅 신전 부활: 250 + Lv×90
    heroRevivePerLv: 90,
    marchSpeed: 36,                 // 월드맵 행군 속도 (map units / sec at 1×)
    enemySpeed: 12.5,
    reinforceRadius: 52,            // 공성 시 이 반경 안의 아군 부대가 합류
    engageAutoRange: 8,             // 적 부대와 이 거리 안이면 즉시 전투
    engageShowRange: 20,            // 이 거리 안이면 ⚔ 전투 진입 버튼 표시
    townRegenPctPerSec: 0.03,       // 아군 거점 휴식: 초당 최대 HP 3% 회복
    dispatchExpBase: 0.056,         // v7: 파견 훈련: 초당 경험치 — tier 보정 (본진 tier0 0.056/s ≒ 202/h · tier1 0.074/s ≒ 266/h · tier2 331/h · tier3 396/h)
    dispatchExpPerTier: 0.018,
    invasionIntervalMs: 75000,      // 적 부대 침공 쿨다운 기준 (1× 기준 75~95초)
    invasionCooldownMinMs: 75000,   // 침공과 다음 침공 사이 최소 쿨다운
    invasionCooldownMaxMs: 95000,   // 침공과 다음 침공 사이 최대 쿨다운
    invasionRetryMs: 6000,          // 동시 침공 1부대 제한에 막혔을 때 재시도 간격
    invasionMaxActive: 1,           // 동시 침공 최대 부대 수 (숨 돌릴 여유)
    invasionGraceMinMs: 90000,      // 초반 유예: 점령 2곳 이상 + 지도 시간 90초 이후부터 침공 가능
    invasionGraceMinCaptured: 2,    // 초반 유예: 최소 점령 거점 수
    invasionGraceMaxMs: 150000,     // 초반 유예: 지도 시간 150초가 지나면 무조건 침공 가능
    invasionEnemySpeedMul: 0.65,    // 침공 행군 속도 배율 (천천히 접근)
    patrolRadius: 34,
    raidLossPct: 0.12,
    conscriptCost: { gold: 53, food: 18 },   // v6: 징병 비용 ~+25% (용병 모집·제작·부활 사이의 선택이 의미 있게)
    conscriptMax: 6,                // 거점 예비병 최대
    conscriptRefillMs: 75000,       // 예비병 1명 재충원 주기
    tavernRerollCost: 25,
    tavernCount: 3,
    tavernBaseCost: 220,
    healAllCost: 60
};

// ---------- World map: full painted continent — 16 towns / strongholds (5 rival factions + dynamic rebels) ----------
export const WORLD_SIZE = { w: 360, h: 480 };

// 5 initial rival factions. Dynamic rebel factions are generated at runtime (rebellions) and stored in the save.
export const WORLD_FACTIONS = [
    { id: 'player', name: '여명의 왕국', color: '#3b82f6', emblem: '🛡', desc: '아군 왕국 — 남부의 3개 거점에서 출발' },
    { id: 'emerald', name: '에메랄드 동맹', color: '#22c55e', emblem: '🌿', desc: '서부 숲과 설산을 지배하는 엘프·드워프 연합' },
    { id: 'river', name: '청류 상단', color: '#22d3ee', emblem: '⚓', desc: '강의 두 석교를 쥔 상인 무장단' },
    { id: 'flame', name: '화염 군단', color: '#ef4444', emblem: '🔥', desc: '동부 화산 지대를 점거한 호전적 군단' },
    { id: 'abyss', name: '심연 제국', color: '#a855f7', emblem: '👑', desc: '북부 안개 협곡과 마왕성을 지배하는 최종 세력' }
];

// Rebel warlord pool — emergent factions born from rebellions (name, emblem, color)
export const REBEL_POOL = [
    { name: '적풍단', emblem: '🌪️', color: '#f97316' },
    { name: '흑랑회', emblem: '🐺', color: '#ec4899' },
    { name: '청하 의병', emblem: '⚔️', color: '#14b8a6' },
    { name: '철갑 반군', emblem: '🛡️', color: '#eab308' },
    { name: '황야 군웅', emblem: '🏹', color: '#84cc16' },
    { name: '붉은 송곳니', emblem: '🦷', color: '#f43f5e' },
    { name: '유랑 기사단', emblem: '🐎', color: '#8b5cf6' },
    { name: '잿빛 무리', emblem: '🕯️', color: '#06b6d4' },
    { name: '폭풍 결사', emblem: '🌩️', color: '#a3e635' },
    { name: '백호대', emblem: '🐯', color: '#fb7185' },
    { name: '검은 갈대', emblem: '🌾', color: '#facc15' },
    { name: '광란의 무리', emblem: '🪓', color: '#d946ef' }
];

export const WORLD_TOWNS = [
    {
        id: 'home', name: '여명의 성채', icon: '🏰', tier: 0, difficulty: '아군 본거지', terrain: 'plain', biome: 'dawn',
        owner: 'player', recMin: 0, recMax: 0, x: 165, y: 350, links: ['golden_fields', 'south_port', 'low_bridge'], start: true, hq: true,
        desc: '원정대의 본진 — 🔨 대장간 · ✝ 신전 · 🍺 주점 · 📯 징병이 있는 아군 성채',
        output: { gold: 40, food: 30, iron: 12 },
        event: 'none', siege: 0,
        faction: 'bandit', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.5, mage: 0.4 },
        enemyHpMul: 1.0, enemyDmgMul: 1.0, enemyTotal: 12, reserveN: 4, bossHp: 600, bossDmg: 18, bossScale: 2.0,
        boss: { title: '성채 수호자', land: '여명의 성채', tint: 0x9a6bff, emissive: 0x4a148c, accent: '#d98cff', modelKey: 'Skeleton' }
    },
    {
        id: 'golden_fields', name: '황금 들판', icon: '🌾', tier: 1, difficulty: '쉬움', terrain: 'plain', biome: 'dawn',
        owner: 'player', recMin: 1, recMax: 2, x: 108, y: 342, links: ['home', 'south_port', 'low_bridge'], start: true,
        desc: '남부 곡창 지대 — 식량 산지. 아군 왕국의 첫 관문.',
        output: { gold: 40, food: 90, iron: 4 },
        event: 'none', siege: 0,
        faction: 'bandit', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 1.25, enemyDmgMul: 1.15, enemyTotal: 17, reserveN: 5, bossHp: 879, bossDmg: 26, bossScale: 2.06,
        boss: { title: '들판 해골 순찰대장', land: '황금 들판', tint: 0x9a6bff, emissive: 0x4a148c, accent: '#d98cff', modelKey: 'Skeleton' }
    },
    {
        id: 'south_port', name: '남쪽 나루터', icon: '⚓', tier: 1, difficulty: '쉬움', terrain: 'bridge', biome: 'bridge',
        owner: 'player', recMin: 1, recMax: 2, x: 172, y: 392, links: ['home', 'golden_fields', 'low_bridge'], start: true,
        desc: '남해로 통하는 뱃길 — 골드와 보급이 오가는 포구.',
        output: { gold: 58, food: 42, iron: 6 },
        event: 'none', siege: 0,
        faction: 'bandit', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 1.46, enemyDmgMul: 1.30, enemyTotal: 19, reserveN: 6, bossHp: 1088, bossDmg: 29, bossScale: 2.12,
        boss: { title: '나루터 해적 두목', land: '남쪽 나루터', tint: 0x8fd07a, emissive: 0x1d4a16, accent: '#aef09a', modelKey: 'SkeletonRogue' }
    },
    {
        id: 'forest', name: '엘프의 숲', icon: '🌲', tier: 1, difficulty: '쉬움~보통', terrain: 'forest', biome: 'forest',
        owner: 'emerald', recMin: 2, recMax: 3, x: 48, y: 228, links: ['moss_gate', 'west_bridge'],
        desc: '에메랄드 동맹의 신목 숲 — 점령 시 엘프 궁수대 합류!',
        output: { gold: 26, food: 55, iron: 7 },
        event: 'elf', siege: 0,
        faction: 'bandit', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 1.72, enemyDmgMul: 1.46, enemyTotal: 20, reserveN: 6, bossHp: 1348, bossDmg: 32, bossScale: 2.18,
        boss: { title: '그림자 도적왕', land: '엘프의 숲', tint: 0x8fd07a, emissive: 0x1d4a16, accent: '#aef09a', modelKey: 'SkeletonRogue' }
    },
    {
        id: 'moss_gate', name: '이끼 관문', icon: '⛩️', tier: 2, difficulty: '쉬움~보통', terrain: 'mountain', biome: 'mine',
        owner: 'emerald', recMin: 3, recMax: 4, x: 88, y: 186, links: ['forest', 'west_bridge', 'snow_watch'],
        desc: '서부 숲으로 드는 이끼 낀 석문 — 점령 시 드워프 도끼대 합류!',
        output: { gold: 29, food: 10, iron: 78 },
        event: 'dwarf', siege: 0,
        faction: 'steel', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 2.01, enemyDmgMul: 1.65, enemyTotal: 22, reserveN: 7, bossHp: 1671, bossDmg: 36, bossScale: 2.24,
        boss: { title: '강철 해골왕', land: '이끼 관문', tint: 0xa9d0ff, emissive: 0x1d3f6e, accent: '#a8d4ff', modelKey: 'Skeleton' }
    },
    {
        id: 'west_bridge', name: '서부 석교', icon: '🌉', tier: 2, difficulty: '보통', terrain: 'bridge', biome: 'bridge',
        owner: 'emerald', recMin: 3, recMax: 4, x: 150, y: 183, links: ['moss_gate', 'forest', 'snow_watch', 'high_bridge', 'low_bridge'],
        desc: '서쪽 강줄기를 가로지르는 석교 — 동서를 잇는 요충지.',
        output: { gold: 46, food: 13, iron: 10 },
        event: 'none', siege: 0,
        faction: 'crimson', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 2.36, enemyDmgMul: 1.86, enemyTotal: 24, reserveN: 8, bossHp: 2070, bossDmg: 41, bossScale: 2.3,
        boss: { title: '핏빛 기사', land: '서부 석교', tint: 0xff5b5b, emissive: 0x6e0d12, accent: '#ff8074', modelKey: 'Skeleton' }
    },
    {
        id: 'high_bridge', name: '상류 석교', icon: '🌉', tier: 2, difficulty: '보통~어려움', terrain: 'bridge', biome: 'bridge',
        owner: 'river', recMin: 3, recMax: 5, x: 190, y: 246, links: ['west_bridge', 'low_bridge', 'temple'],
        desc: '강 상류의 여울 다리 — 청류 상단이 통행세를 걷는다.',
        output: { gold: 52, food: 18, iron: 12 },
        event: 'none', siege: 0,
        faction: 'crimson', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 2.76, enemyDmgMul: 2.10, enemyTotal: 26, reserveN: 8, bossHp: 2565, bossDmg: 46, bossScale: 2.36,
        boss: { title: '뱃사공 해골대장', land: '상류 석교', tint: 0x2ec4d6, emissive: 0xd4a52, accent: '#7fe9f5', modelKey: 'Skeleton' }
    },
    {
        id: 'low_bridge', name: '하류 석교', icon: '🌉', tier: 3, difficulty: '보통~어려움', terrain: 'citadel', biome: 'fort',
        owner: 'river', recMin: 4, recMax: 6, x: 203, y: 298, links: ['home', 'golden_fields', 'south_port', 'high_bridge', 'east_fields'],
        desc: '강 하류의 대석교 요새 — 점령 시 철벽 가렌 합류! 다중 부대 집결 권장',
        output: { gold: 60, food: 20, iron: 44 },
        event: 'garen', siege: 2,
        faction: 'steel', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 3.24, enemyDmgMul: 2.37, enemyTotal: 28, reserveN: 9, bossHp: 3177, bossDmg: 51, bossScale: 2.42,
        boss: { title: '강철 해골왕', land: '하류 석교', tint: 0xa9d0ff, emissive: 0x1d3f6e, accent: '#a8d4ff', modelKey: 'Skeleton' }
    },
    {
        id: 'east_fields', name: '동부 밀밭', icon: '🌾', tier: 3, difficulty: '어려움', terrain: 'plain', biome: 'dawn',
        owner: 'flame', recMin: 5, recMax: 6, x: 330, y: 322, links: ['low_bridge', 'lava_fort'],
        desc: '화염 군단의 식량 창고 — 황금빛 밀밭이 펼쳐진다.',
        output: { gold: 66, food: 95, iron: 6 },
        event: 'none', siege: 0,
        faction: 'crimson', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 3.80, enemyDmgMul: 2.68, enemyTotal: 29, reserveN: 9, bossHp: 3936, bossDmg: 57, bossScale: 2.48,
        boss: { title: '밀밭 약탈대장', land: '동부 밀밭', tint: 0xff9a2e, emissive: 0x6b2e00, accent: '#ffb866', modelKey: 'SkeletonRogue' }
    },
    {
        id: 'snow_watch', name: '설산 망루', icon: '🏔️', tier: 3, difficulty: '어려움', terrain: 'mountain', biome: 'mountain',
        owner: 'emerald', recMin: 5, recMax: 6, x: 55, y: 122, links: ['moss_gate', 'west_bridge', 'mist_canyon'],
        desc: '서북 설산의 감시탑 — 안개 협곡으로 가는 길목.',
        output: { gold: 34, food: 8, iron: 58 },
        event: 'none', siege: 0,
        faction: 'wraith', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 4.45, enemyDmgMul: 3.02, enemyTotal: 31, reserveN: 10, bossHp: 4877, bossDmg: 64, bossScale: 2.54,
        boss: { title: '설원 망령군주', land: '설산 망루', tint: 0x7fe6e0, emissive: 0xf4540, accent: '#8ff5ee', modelKey: 'SkeletonMage' }
    },
    {
        id: 'volcano_outpost', name: '화산 전초지', icon: '🌋', tier: 3, difficulty: '어려움', terrain: 'volcano', biome: 'canyon',
        owner: 'flame', recMin: 5, recMax: 7, x: 262, y: 158, links: ['blood_gate', 'temple', 'lava_fort'],
        desc: '화염 군단의 전방 초소 — 검은 바위와 불길이 이어진다.',
        output: { gold: 62, food: 14, iron: 42 },
        event: 'none', siege: 0,
        faction: 'crimson', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 5.22, enemyDmgMul: 3.41, enemyTotal: 33, reserveN: 11, bossHp: 6042, bossDmg: 72, bossScale: 2.6,
        boss: { title: '용암 파수대장', land: '화산 전초지', tint: 0xff5b5b, emissive: 0x6e0d12, accent: '#ff8074', modelKey: 'Skeleton' }
    },
    {
        id: 'mist_canyon', name: '안개 협곡', icon: '🌫️', tier: 4, difficulty: '어려움', terrain: 'ruin', biome: 'ruins',
        owner: 'abyss', recMin: 6, recMax: 7, x: 148, y: 96, links: ['snow_watch', 'blood_gate', 'abyss'],
        desc: '짙은 안개가 깔린 북부 협곡 — 심연 제국의 관문.',
        output: { gold: 48, food: 10, iron: 64 },
        event: 'none', siege: 2,
        faction: 'wraith', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 6.11, enemyDmgMul: 3.84, enemyTotal: 35, reserveN: 11, bossHp: 7486, bossDmg: 81, bossScale: 2.66,
        boss: { title: '안개의 망령대사제', land: '안개 협곡', tint: 0xc77dff, emissive: 0x3d0f66, accent: '#d9a6ff', modelKey: 'SkeletonMage' }
    },
    {
        id: 'temple', name: '불타는 신전', icon: '🔥', tier: 4, difficulty: '매우 어려움', terrain: 'ruin', biome: 'temple',
        owner: 'flame', recMin: 7, recMax: 8, x: 286, y: 197, links: ['volcano_outpost', 'lava_fort', 'high_bridge'],
        desc: '심연의 사제단이 타오르는 제단 — 골드 산지.',
        output: { gold: 78, food: 13, iron: 28 },
        event: 'none', siege: 2,
        faction: 'priest', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 7.16, enemyDmgMul: 4.33, enemyTotal: 37, reserveN: 12, bossHp: 9275, bossDmg: 91, bossScale: 2.72,
        boss: { title: '잿빛 학살자', land: '불타는 신전', tint: 0xff9a2e, emissive: 0x6b2e00, accent: '#ffb866', modelKey: 'SkeletonMage' }
    },
    {
        id: 'lava_fort', name: '용암 요새', icon: '🛡️', tier: 4, difficulty: '매우 어려움', terrain: 'volcano', biome: 'canyon',
        owner: 'flame', recMin: 7, recMax: 9, x: 318, y: 228, links: ['temple', 'east_fields', 'volcano_outpost'],
        desc: '용암이 감도는 화염 군단의 본진 — 점령 시 광전사 브락 · 폭풍 리나 합류!',
        output: { gold: 84, food: 13, iron: 66 },
        event: 'canyon', siege: 3,
        faction: 'crimson', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 8.40, enemyDmgMul: 4.89, enemyTotal: 38, reserveN: 12, bossHp: 11491, bossDmg: 102, bossScale: 2.78,
        boss: { title: '심연의 해골대왕', land: '용암 요새', tint: 0xff3355, emissive: 0x5a0a1e, accent: '#ff6b84', modelKey: 'Skeleton' }
    },
    {
        id: 'blood_gate', name: '핏빛 관문', icon: '🩸', tier: 5, difficulty: '매우 어려움', terrain: 'citadel', biome: 'fort',
        owner: 'abyss', recMin: 8, recMax: 9, x: 232, y: 86, links: ['mist_canyon', 'abyss', 'volcano_outpost'],
        desc: '심연 제국의 핏빛 관문 — 마왕성으로 오르는 마지막 길.',
        output: { gold: 96, food: 18, iron: 78 },
        event: 'none', siege: 3,
        faction: 'steel', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 9.84, enemyDmgMul: 5.52, enemyTotal: 40, reserveN: 13, bossHp: 14237, bossDmg: 114, bossScale: 2.84,
        boss: { title: '핏빛 문지기', land: '핏빛 관문', tint: 0xa9d0ff, emissive: 0x1d3f6e, accent: '#a8d4ff', modelKey: 'Skeleton' }
    },
    {
        id: 'abyss', name: '심연의 마왕성', icon: '👑', tier: 5, difficulty: '최종 결전', terrain: 'citadel', biome: 'abyss',
        owner: 'abyss', recMin: 9, recMax: 10, x: 188, y: 38, links: ['mist_canyon', 'blood_gate'], final: true,
        desc: '대륙 통일의 최후 결전 — 4개 부대 이상 집결 필수!',
        output: { gold: 180, food: 40, iron: 95 },
        event: 'none', siege: 4,
        faction: 'abyss', enemyMix: { minion: 0.5, warrior: 0.5, rogue: 0.6, mage: 0.4 },
        enemyHpMul: 12.40, enemyDmgMul: 6.58, enemyTotal: 42, reserveN: 13, bossHp: 19455, bossDmg: 135, bossScale: 2.9,
        boss: { title: '심연의 마왕', land: '심연의 마왕성', tint: 0xff3b8e, emissive: 0x520a4a, accent: '#ff7dc4', modelKey: 'Skeleton' }
    }
];

// Enemy roaming squads per hostile town (icon/color follow the town's current owning faction)
export const ENEMY_SQUAD_DEFS = {
    forest: { name: '엘프의 숲 수비대', icon: '🏹', race: 'undead' },
    moss_gate: { name: '이끼 관문 수비대', icon: '⛏️', race: 'undead' },
    west_bridge: { name: '서부 석교 수비대', icon: '🌉', race: 'undead' },
    high_bridge: { name: '상류 석교 수비대', icon: '⚓', race: 'undead' },
    low_bridge: { name: '하류 석교 수비대', icon: '🌉', race: 'undead' },
    east_fields: { name: '동부 밀밭 수비대', icon: '🔥', race: 'undead' },
    snow_watch: { name: '설산 망루 수비대', icon: '🏔️', race: 'undead' },
    volcano_outpost: { name: '화산 전초지 수비대', icon: '🌋', race: 'undead' },
    mist_canyon: { name: '안개 협곡 수비대', icon: '🪄', race: 'undead' },
    temple: { name: '불타는 신전 수비대', icon: '🔥', race: 'undead' },
    lava_fort: { name: '용암 요새 수비대', icon: '👹', race: 'undead' },
    blood_gate: { name: '핏빛 관문 수비대', icon: '🩸', race: 'undead' },
    abyss: { name: '심연의 마왕성 수비대', icon: '💀', race: 'undead' }
};

// ---------- Races (race tinting + stat mods) ----------
export const RACES = {
    '인간':       { name: '인간', badge: '[인간]', color: '#9fd0ff', hpMul: 1.00, atkMul: 1.00, rangeMul: 1.00, defAdd: 0, tint: null, tintEm: null },
    '엘프':       { name: '엘프', badge: '[엘프]', color: '#8ef0a0', hpMul: 0.95, atkMul: 1.06, rangeMul: 1.12, defAdd: 0, tint: 0x74d66a, tintEm: 0x1b4a1f },
    '드워프':     { name: '드워프', badge: '[드워프]', color: '#f0b070', hpMul: 1.18, atkMul: 1.00, rangeMul: 0.95, defAdd: 2, tint: 0xd98a44, tintEm: 0x4a2a10 },
    '오크':       { name: '오크', badge: '[오크]', color: '#b8d060', hpMul: 1.12, atkMul: 1.16, rangeMul: 1.00, defAdd: 1, tint: 0x7f9a3a, tintEm: 0x4a1010 },
    '언데드전향': { name: '언데드전향', badge: '[언데드전향]', color: '#c79bff', hpMul: 1.00, atkMul: 1.10, rangeMul: 1.05, defAdd: 0, tint: 0x9a6bff, tintEm: 0x0f5a6a }
};

// ---------- Soldier classes (regular · ◆ commander · ★ legend) ----------
export const SOLDIER_CLASSES = {
    shield:     { name: '방패 기사', icon: '🛡️', role: '전열 수호', modelKey: 'Knight', variant: 'shield',    hp: 165, atk: 15, def: 7,  range: 3.7,  interval: 0.90, speed: 12.0, scale: 1.05, radius: 0.85, cleaveMax: 2, cleaveCos: 0.30, cleaveRatio: 0.55, ranged: false, defWeapon: 'iron_sword', defArmor: 'leather' },
    sword:      { name: '검 기사',   icon: '⚔️', role: '근접 딜러', modelKey: 'Knight', variant: 'sword',     hp: 120, atk: 21, def: 4,  range: 3.5,  interval: 0.80, speed: 12.8, scale: 1.00, radius: 0.80, cleaveMax: 2, cleaveCos: 0.40, cleaveRatio: 0.50, ranged: false, defWeapon: 'iron_sword', defArmor: 'leather' },
    archer:     { name: '궁수',      icon: '🏹', role: '원거리',   modelKey: 'Rogue',  variant: 'archer',    hp: 78,  atk: 14, def: 1,  range: 16.0, interval: 0.95, speed: 11.6, scale: 0.98, radius: 0.72, ranged: true,  defWeapon: 'elf_bow', defArmor: 'leather' },
    barbarian:  { name: '바바리안',  icon: '🪓', role: '돌격 광역', modelKey: 'Barbarian', variant: 'barbarian', hp: 220, atk: 31, def: 3, range: 3.9, interval: 1.05, speed: 12.5, scale: 1.22, radius: 0.95, cleaveMax: 4, cleaveCos: 0.05, cleaveRatio: 0.75, ranged: false, defWeapon: 'hand_axe', defArmor: 'leather' },
    mage:       { name: '마법사',    icon: '🔥', role: '광역 마법', modelKey: 'Mage',   variant: 'mage',      hp: 86,  atk: 27, def: 1,  range: 14.5, interval: 1.65, speed: 11.0, scale: 1.02, radius: 0.75, ranged: true, isCaster: true, aoe: 2.7, defWeapon: 'oak_staff', defArmor: 'leather' },
    // ◆ 일반 영웅 (지휘관) — 주점 모집 · 랜덤 스탯 + 성장 등급(C/B/A/S) + 지휘 오라 +8%
    cap_shield: { name: '방패 대장', icon: '🛡️', role: '◆ 지휘관 · 수호', modelKey: 'Knight', variant: 'shield',    hp: 330, atk: 28, def: 12, range: 3.9,  interval: 0.95, speed: 12.0, scale: 1.18, radius: 0.95, cleaveMax: 3, cleaveCos: 0.15, cleaveRatio: 0.60, ranged: false, isCommander: true, aura: 0.08, defWeapon: 'iron_sword', defArmor: 'leather' },
    cap_sword:  { name: '검 대장',   icon: '⚔️', role: '◆ 지휘관 · 근접', modelKey: 'Knight', variant: 'leader',   hp: 275, atk: 36, def: 7,  range: 3.8,  interval: 0.78, speed: 12.6, scale: 1.16, radius: 0.92, cleaveMax: 3, cleaveCos: 0.10, cleaveRatio: 0.60, ranged: false, isCommander: true, aura: 0.08, defWeapon: 'iron_sword', defArmor: 'leather' },
    cap_archer: { name: '궁수 대장', icon: '🏹', role: '◆ 지휘관 · 사격', modelKey: 'Rogue',  variant: 'archer',   hp: 200, atk: 27, def: 3,  range: 17.0, interval: 0.90, speed: 12.0, scale: 1.12, radius: 0.80, ranged: true, isCommander: true, aura: 0.08, defWeapon: 'elf_bow', defArmor: 'leather' },
    cap_mage:   { name: '마법 대장', icon: '🔥', role: '◆ 지휘관 · 마법', modelKey: 'Mage',   variant: 'mage',     hp: 190, atk: 42, def: 2,  range: 15.0, interval: 1.55, speed: 11.2, scale: 1.12, radius: 0.80, ranged: true, isCaster: true, aoe: 3.0, isCommander: true, aura: 0.08, defWeapon: 'oak_staff', defArmor: 'leather' },
    cap_axe:    { name: '도끼 대장', icon: '🪓', role: '◆ 지휘관 · 돌격', modelKey: 'Barbarian', variant: 'barbarian', hp: 380, atk: 40, def: 5, range: 4.1, interval: 1.00, speed: 12.8, scale: 1.24, radius: 1.00, cleaveMax: 4, cleaveCos: 0.00, cleaveRatio: 0.75, ranged: false, isCommander: true, aura: 0.08, defWeapon: 'hand_axe', defArmor: 'leather' },
    // ★ 전설 영웅 (영토 점령/이벤트 전용 · 신전 부활)
    hero_garen: { name: '철벽 가렌',   icon: '🛡️', role: '★ 전설 · 수호', modelKey: 'Knight', variant: 'hero_garen', hp: 560, atk: 36, def: 14, range: 4.5,  interval: 1.20, speed: 11.0, scale: 1.38, radius: 1.10, cleaveMax: 5, cleaveCos: 0.00, cleaveRatio: 0.70, ranged: false, isHero: true, heroId: 'garen', defWeapon: 'steel_blade', defArmor: 'iron_plate' },
    hero_lina:  { name: '폭풍 리나',   icon: '🌩️', role: '★ 전설 · 마법', modelKey: 'Mage', variant: 'hero_lina', hp: 260, atk: 48, def: 3,  range: 14.5, interval: 1.55, speed: 10.6, scale: 1.32, radius: 0.85, ranged: true, isCaster: true, aoe: 3.6, isHero: true, heroId: 'lina', defWeapon: 'flame_staff', defArmor: 'leather' },
    hero_brock: { name: '광전사 브락', icon: '🪓', role: '★ 전설 · 파괴', modelKey: 'Barbarian', variant: 'hero_brak', hp: 400, atk: 54, def: 6, range: 4.8, interval: 0.95, speed: 12.4, scale: 1.40, radius: 1.20, cleaveMax: 6, cleaveCos: -0.15, cleaveRatio: 0.80, ranged: false, isHero: true, heroId: 'brak', defWeapon: 'rune_axe', defArmor: 'iron_plate' }
};

// Commander growth grades: base stat roll + per-level random growth ranges
export const GROWTH_GRADES = {
    C: { key: 'C', name: 'C급', color: '#9aa4b2', mul: 1.00, hpAdd: [12, 20], atkAdd: [2, 4], defAdd: [1, 2] },
    B: { key: 'B', name: 'B급', color: '#6fd0ff', mul: 1.06, hpAdd: [16, 24], atkAdd: [3, 5], defAdd: [1, 3] },
    A: { key: 'A', name: 'A급', color: '#c48bff', mul: 1.13, hpAdd: [20, 30], atkAdd: [4, 6], defAdd: [2, 4] },
    S: { key: 'S', name: 'S급', color: '#ffd75e', mul: 1.22, hpAdd: [24, 34], atkAdd: [5, 8], defAdd: [3, 5] }
};

// ---------- Weapons & armor (crafted at 🔨 대장간 using iron + gold) ----------
// style: 'arrow' (활/석궁 화살) · 'bolt' (지팡이 마법) · 'cleave' (대검/도끼 광역) · 'melee' (한손검/전투 도끼)
// range: 무기 기준 사거리(m) — 병사·일반 영웅의 실제 전투 사거리와 공격 방식이 장착 무기에 따라 바뀐다.
export const WEAPON_LIST = [
    { id: 'hand_axe',    name: '전투 도끼',     icon: '🪓', atk: 4,  cost: { gold: 55,  iron: 9 },  tier: 1, style: 'melee',  range: 3.6 },
    { id: 'iron_sword',  name: '강철 검',       icon: '🗡️', atk: 4,  cost: { gold: 60,  iron: 10 }, tier: 1, style: 'melee',  range: 3.5 },
    { id: 'oak_staff',   name: '참나무 지팡이', icon: '🪄', atk: 5,  cost: { gold: 70,  iron: 10 }, tier: 1, style: 'bolt',   range: 14.0, aoe: 2.4 },
    { id: 'hunter_bow',  name: '사냥꾼 활',     icon: '🏹', atk: 4,  cost: { gold: 55,  iron: 9 },  tier: 1, style: 'arrow',  range: 15.0 },
    { id: 'elf_bow',     name: '엘프 활',       icon: '🏹', atk: 6,  cost: { gold: 90,  iron: 12 }, tier: 1, style: 'arrow',  range: 16.5 },
    { id: 'steel_blade', name: '정예 대검',     icon: '⚔️', atk: 9,  cost: { gold: 182, iron: 36 }, tier: 2, style: 'cleave', range: 4.4 },
    { id: 'rune_axe',    name: '룬 도끼',       icon: '🪓', atk: 11, cost: { gold: 221, iron: 44 }, tier: 2, style: 'cleave', range: 4.6 },
    { id: 'mithril_bow', name: '미스릴 활',     icon: '🏹', atk: 12, cost: { gold: 234, iron: 47 }, tier: 2, style: 'arrow',  range: 18.0 },
    { id: 'flame_staff', name: '화염 지팡이',   icon: '🔥', atk: 12, cost: { gold: 247, iron: 49 }, tier: 2, style: 'bolt',   range: 15.5, aoe: 3.0 },
    { id: 'warlord_axe', name: '전장의 도끼',   icon: '🪓', atk: 16, cost: { gold: 364, iron: 72 }, tier: 3, style: 'cleave', range: 4.8 }
];

// 무기 없는 유닛(맨손)의 기본 전투 방식 — 짧은 근접
export const UNARMED_COMBAT = { style: 'fist', range: 2.6 };
export const WEAPON_STYLE_LABEL = { arrow: '원거리 화살', bolt: '원거리 마법', cleave: '근접 광역 베기', melee: '근접 베기', fist: '맨손' };
export const WEAPON_STYLE_ICON = { arrow: '🏹', bolt: '🔥', cleave: '⚔️', melee: '🗡️', fist: '✊' };

export const ARMOR_LIST = [
    { id: 'leather',     name: '가죽 갑옷',   icon: '🧥', def: 3,  hp: 12,  cost: { gold: 50,  iron: 8 },  tier: 1 },
    { id: 'iron_plate',  name: '철판 갑옷',   icon: '🛡️', def: 7,  hp: 34,  cost: { gold: 169, iron: 34 }, tier: 2 },
    { id: 'mithril_mail', name: '미스릴 메일', icon: '🛡️', def: 11, hp: 62,  cost: { gold: 299, iron: 62 }, tier: 3 },
    { id: 'dragonscale', name: '용비늘 갑주', icon: '🐉', def: 16, hp: 100, cost: { gold: 468, iron: 101 }, tier: 4 }
];

// ---------- Curated fantasy name pool ----------
export const NAME_POOL = [
    '레이', '카렌', '에단', '토린', '실비아', '그롬', '마르코', '루나', '리엘', '아렌',
    '브로크', '베인', '가웨인', '린', '소라', '에릭', '다리우스', '미라', '카일', '세라',
    '하노', '오르크', '타리스', '노아', '벨', '리브', '드간', '에르윈', '진', '하루',
    '페르', '셀린', '무르', '그리프', '에일린', '라온', '토르', '아이린', '브란', '카이',
    '유리', '하젤', '데이먼', '시온', '발렌', '엘리', '로웬', '가론', '네이브', '솔',
    '미르', '타이', '레오', '핀', '리사', '켄', '아스', '벨라', '코난', '루시아',
    '테오', '이안', '베르크', '다프', '오웬', '세드릭', '한나', '밀라', '그렌', '카스'
];

// ---------- Town join events (race squads / ★ legend heroes) ----------
export const TOWN_EVENTS = {
    elf: {
        kicker: '🌲 엘프의 숲 합류 이벤트', title: '엘프 궁수대 합류!', squadPref: 2,
        note: '실비아 · 리엘 · 아렌 — 2부대 · 숲의 순찰대 합류',
        bonus: { food: 120 },
        joiners: [
            { name: '실비아', race: '엘프', cls: 'archer', weapon: 'elf_bow', armor: 'leather', level: 2 },
            { name: '리엘', race: '엘프', cls: 'archer', weapon: 'elf_bow', armor: 'leather', level: 2 },
            { name: '아렌', race: '엘프', cls: 'archer', weapon: 'elf_bow', armor: 'leather', level: 2 }
        ]
    },
    dwarf: {
        kicker: '⛰️ 드워프 광산 합류 이벤트', title: '드워프 도끼대 합류!', squadPref: 3,
        note: '토린 · 브로크 — 3부대 · 자유 용병대 합류 · 철 +300',
        bonus: { iron: 300 },
        joiners: [
            { name: '토린', race: '드워프', cls: 'barbarian', weapon: 'rune_axe', armor: 'iron_plate', level: 3 },
            { name: '브로크', race: '드워프', cls: 'shield', weapon: 'iron_sword', armor: 'iron_plate', level: 3 }
        ]
    },
    garen: {
        kicker: '🛡️ 국경 요새 합류 이벤트', title: '★ 철벽 가렌 합류!', squadPref: 1,
        note: '★ 전설 영웅 — 1부대 · 여명 기사단 합류 · 신전 부활 가능',
        bonus: {},
        joiners: [
            { name: '가렌', race: '인간', cls: 'hero_garen', weapon: 'steel_blade', armor: 'iron_plate', level: 3 }
        ]
    },
    canyon: {
        kicker: '🩸 핏빛 협곡 합류 이벤트', title: '★ 광전사 브락 · 폭풍 리나 합류!', squadPref: 3,
        note: '★ 전설 영웅 2인 — 3부대 · 자유 용병대 합류 · 신전 부활 가능',
        bonus: { gold: 150 },
        joiners: [
            { name: '브락', race: '인간', cls: 'hero_brock', weapon: 'rune_axe', armor: 'iron_plate', level: 4 },
            { name: '리나', race: '인간', cls: 'hero_lina', weapon: 'flame_staff', armor: 'leather', level: 4 }
        ]
    }
};

// ---------- Convert (포로/전향) pools ----------
export const CONVERT_POOLS = {
    '오크': [
        { name: '그롬', title: '오크 전사', race: '오크', cls: 'barbarian', weapon: 'rune_axe', armor: 'leather' },
        { name: '우르가', title: '오크 방패병', race: '오크', cls: 'shield', weapon: 'iron_sword', armor: 'iron_plate' },
        { name: '드록', title: '오크 도끼병', race: '오크', cls: 'barbarian', weapon: 'hand_axe', armor: 'leather' }
    ],
    '언데드전향': [
        { name: '베인', title: '해골 마도사', race: '언데드전향', cls: 'mage', weapon: 'flame_staff', armor: 'leather' },
        { name: '모르', title: '해골 궁수', race: '언데드전향', cls: 'archer', weapon: 'mithril_bow', armor: 'leather' },
        { name: '카스', title: '해골 검사', race: '언데드전향', cls: 'sword', weapon: 'steel_blade', armor: 'iron_plate' }
    ]
};

// ---------- Conscription (📯 징병) pools per town ----------
export const CONSCRIPT_POOLS = {
    home:     [{ race: '인간', cls: 'sword' }, { race: '인간', cls: 'shield' }, { race: '인간', cls: 'archer' }, { race: '인간', cls: 'mage' }],
    temple:   [{ race: '인간', cls: 'mage' }, { race: '인간', cls: 'shield' }, { race: '드워프', cls: 'shield' }],
    forest:   [{ race: '엘프', cls: 'archer' }, { race: '엘프', cls: 'archer' }, { race: '엘프', cls: 'sword' }],
    abyss:    [{ race: '인간', cls: 'sword' }, { race: '인간', cls: 'mage' }, { race: '엘프', cls: 'archer' }],
    golden_fields: [{ race: '인간', cls: 'sword' }, { race: '인간', cls: 'archer' }, { race: '인간', cls: 'shield' }],
    south_port: [{ race: '인간', cls: 'archer' }, { race: '인간', cls: 'sword' }, { race: '인간', cls: 'mage' }],
    high_bridge: [{ race: '인간', cls: 'sword' }, { race: '인간', cls: 'shield' }, { race: '인간', cls: 'archer' }],
    low_bridge: [{ race: '인간', cls: 'shield' }, { race: '인간', cls: 'sword' }, { race: '인간', cls: 'archer' }],
    east_fields: [{ race: '인간', cls: 'sword' }, { race: '오크', cls: 'barbarian' }, { race: '인간', cls: 'archer' }],
    lava_fort: [{ race: '인간', cls: 'barbarian' }, { race: '오크', cls: 'barbarian' }, { race: '인간', cls: 'mage' }],
    snow_watch: [{ race: '드워프', cls: 'shield' }, { race: '인간', cls: 'archer' }, { race: '인간', cls: 'sword' }],
    blood_gate: [{ race: '인간', cls: 'shield' }, { race: '인간', cls: 'mage' }, { race: '엘프', cls: 'archer' }],
    mist_canyon: [{ race: '인간', cls: 'mage' }, { race: '엘프', cls: 'archer' }, { race: '인간', cls: 'sword' }]
};

export const SQUAD_DEFAULT_NAMES = { 1: '여명 기사단', 2: '숲의 순찰대', 3: '자유 용병대', 4: '수비대', 5: '선발대', 6: '정찰대', 7: '강습대', 8: '후위대' };

// Starting squads + soldiers (1부대 여명 기사단 · 2부대 숲의 순찰대 · 3부대 자유 용병대)
// ⚔ 영웅 필수 전투 규칙: 각 창설 부대의 첫 병사(레이·카렌·마르코)는 ◆ 일반 영웅(부대장 isCommander)으로 임명되어
// 새 게임에서도 곧바로 전투를 시작할 수 있다. 일반 병사만 남은 부대는 전투에 출전할 수 없다.
export const STARTER_SQUADS = [
    {
        id: 1, name: '여명 기사단', offset: { x: -30, y: 26 },
        soldiers: [
            { name: '레이',  race: '인간', cls: 'sword',    level: 1, weapon: 'iron_sword', armor: 'leather', isCommander: true, grade: 'C' },
            { name: '가웨인', race: '인간', cls: 'shield',  level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '에단',  race: '인간', cls: 'shield',   level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '다리우스', race: '인간', cls: 'shield', level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '하노',  race: '인간', cls: 'shield',   level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '린',    race: '인간', cls: 'sword',    level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '에릭',  race: '인간', cls: 'sword',    level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '카일',  race: '인간', cls: 'sword',    level: 1, weapon: 'iron_sword', armor: 'leather' },
            { name: '노아',  race: '인간', cls: 'sword',    level: 1, weapon: 'iron_sword', armor: 'leather' }
        ]
    },
    {
        id: 2, name: '숲의 순찰대', offset: { x: 30, y: 26 },
        soldiers: [
            { name: '카렌', race: '인간', cls: 'archer', level: 1, weapon: 'elf_bow', armor: 'leather', isCommander: true, grade: 'C' },
            { name: '미라', race: '인간', cls: 'archer', level: 1, weapon: 'elf_bow', armor: 'leather' },
            { name: '세라', race: '인간', cls: 'archer', level: 1, weapon: 'elf_bow', armor: 'leather' },
            { name: '핀',   race: '인간', cls: 'archer', level: 1, weapon: 'elf_bow', armor: 'leather' },
            { name: '루나', race: '인간', cls: 'mage',   level: 1, weapon: 'oak_staff', armor: 'leather' },
            { name: '토르', race: '인간', cls: 'shield', level: 1, weapon: 'iron_sword', armor: 'leather' }
        ]
    },
    {
        id: 3, name: '자유 용병대', offset: { x: 0, y: 46 },
        soldiers: [
            { name: '마르코', race: '인간', cls: 'barbarian', level: 1, weapon: 'hand_axe', armor: 'leather', isCommander: true, grade: 'C' },
            { name: '그리프', race: '인간', cls: 'barbarian', level: 1, weapon: 'hand_axe', armor: 'leather' },
            { name: '벨',     race: '인간', cls: 'mage',      level: 1, weapon: 'oak_staff', armor: 'leather' }
        ]
    }
];
