// ============================================================
//  LEGION 3D — Master Data (v4 · Master Blueprint companion)
//  Canonical source for Act 1 playable realm map, factions,
//  promotions, relics, showcase dialogues and Act 2/3 roadmaps.
//  Human-readable design doc: DESIGN.md (same values).
// ============================================================

// ---------- Economy / pacing constants ----------
export const ECON = {
    saveVersion: 3,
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
        id: 'home', name: '여명의 성채', icon: '🏰', tier: 0, difficulty: '아군 본거지', terrain: 'plain', power: 0,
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
        output: { gold: 180, food: 40, iron: 95 },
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
    ]
};

export const HERO_QUOTES = {
    garen: '내 방패가 살아 있는 한 누구도 못 지나가오!',
    lina: '폭풍이 부른다… 뒤로 물러나 있으세요.',
    brak: '피의 축제 시작이다! 하하하!'
};
