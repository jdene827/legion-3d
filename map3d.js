// ============================================================
//  LEGION 3D — map3d.js  (진짜 3D 입체 대륙 디오라마 엔진)
//  - 높낮이 지형(PlaneGeometry 버텍스 높이맵 + 바이옴 버텍스 컬러)
//    · 남쪽: 해안선 · 움직이는 바다/파도 반짝임 · 황금 밀밭 평원
//    · 서쪽: 설산 산맥 & 침엽수 숲(InstancedMesh)
//    · 중앙: 굽이치는 3D 강물 + 석교 3개
//    · 동쪽: 어두운 화산지대 + 용암 균열 발광
//    · 북쪽: 보랏빛 암석 산맥 & 안개
//  - 16개 거점의 미니어처 3D 건축물 + 세력 깃발(펄럭임)
//  - 지형을 살리는 얇은 영토 국경선 · 거점 링 · 부드러운 소유 글로우
//  - 3D 부대 미니어처(기병+병사+깃발) · 적 수비대 · 야전 순찰대 · AI 행군
//  - 방향성 햇빛 그림자 + 헤미스피어 라이트 + 구름 + FogExp2
//  - Raycaster 탭 선택 / 지형 레이캐스트(clientToMap) / 카메라 투영
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAP_W = 360, MAP_H = 480;
const OX = -MAP_W / 2, OZ = -MAP_H / 2;
const TER_REVEAL = 86;

// ---------- deterministic noise ----------
function hash2(ix, iy) {
    let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) | 0;
    n = n ^ (n >>> 16);
    return ((n >>> 0) % 100000) / 100000;
}
function vnoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) {
    return vnoise(x, y) * 0.55 + vnoise(x * 2.03 + 5.1, y * 2.03 - 3.2) * 0.28 + vnoise(x * 4.1 - 1.7, y * 4.1 + 9.3) * 0.17;
}
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
function gauss(x, y, cx, cy, rx, ry) {
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    return Math.exp(-(dx * dx + dy * dy) * 1.6);
}
function gauss1(d, r) { const k = clamp01(1 - d / r); return k * k * (3 - 2 * k); }

// ---------- continent layout (map coords: x 0..360 west→east, y 0..480 north→south) ----------
const PEAKS = [
    // 서쪽 설산 산맥
    { x: 26, y: 140, r: 36, h: 25, snow: 1 }, { x: 62, y: 100, r: 34, h: 22, snow: 1 },
    { x: 24, y: 206, r: 32, h: 18, snow: 1 }, { x: 72, y: 258, r: 34, h: 16, snow: 0.8 },
    { x: 98, y: 146, r: 28, h: 13, snow: 1 }, { x: 40, y: 284, r: 32, h: 11, snow: 0.5 },
    { x: 112, y: 96, r: 26, h: 12, snow: 1 }, { x: 6, y: 108, r: 28, h: 19, snow: 1 },
    // 북쪽 보랏빛 산맥
    { x: 112, y: 52, r: 34, h: 19, purple: 1 }, { x: 166, y: 20, r: 32, h: 20, purple: 1 },
    { x: 252, y: 42, r: 30, h: 19, purple: 1 }, { x: 300, y: 70, r: 34, h: 22, purple: 1 },
    { x: 95, y: 92, r: 26, h: 10, purple: 1 }, { x: 316, y: 112, r: 28, h: 12, purple: 0.8 },
    { x: 210, y: 78, r: 20, h: 7, purple: 1 },
    // 북쪽 안개 너머로 이어지는 마왕성 배후 보랏빛 산군
    { x: 150, y: -32, r: 42, h: 26, purple: 1 }, { x: 214, y: -62, r: 48, h: 33, purple: 1 },
    { x: 268, y: 2, r: 38, h: 24, purple: 1 }, { x: 84, y: -4, r: 38, h: 21, purple: 1 },
    { x: 332, y: 16, r: 40, h: 22, purple: 0.9 }, { x: 10, y: 30, r: 36, h: 18, purple: 1 },
    // 동쪽 화산 원뿔 + 검은 바위
    { x: 333, y: 182, r: 38, h: 30, cone: 1, volcano: 1 },
    { x: 270, y: 250, r: 28, h: 7, volcano: 1 }, { x: 348, y: 256, r: 30, h: 10, volcano: 1 },
    { x: 256, y: 190, r: 24, h: 7, volcano: 1 },
    // 중부 낮은 구릉
    { x: 122, y: 310, r: 28, h: 4.2 }, { x: 246, y: 330, r: 30, h: 4.6 }, { x: 96, y: 352, r: 24, h: 3.2 },
    { x: 272, y: 240, r: 22, h: 4 }, { x: 60, y: 318, r: 26, h: 3.6 }, { x: 318, y: 300, r: 28, h: 5.5 },
    { x: 238, y: 150, r: 22, h: 4 }, { x: 214, y: 112, r: 20, h: 5 }, { x: 126, y: 250, r: 24, h: 3.5 },
    { x: 122, y: 180, r: 20, h: 4 }
];

const RIVER_RAW = [
    [202, -560], [198, -320], [196, -150], [190, -60], [186, 8], [184, 28], [175, 85], [161, 140], [150, 183], [164, 212], [180, 232], [190, 246],
    [198, 268], [203, 298], [199, 332], [188, 362], [180, 378], [172, 392],
    [168, 412], [162, 440], [152, 480], [140, 530], [128, 600], [118, 700]
];
const RIVER_SEGS = (function () {
    const segs = [];
    for (let i = 0; i < RIVER_RAW.length - 1; i++) {
        const a = RIVER_RAW[i], b = RIVER_RAW[i + 1];
        segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], dx: b[0] - a[0], dy: b[1] - a[1], len2: (b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) });
    }
    return segs;
})();
function riverDist(x, y) {
    let best = 1e9;
    for (let i = 0; i < RIVER_SEGS.length; i++) {
        const s = RIVER_SEGS[i];
        let t = ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / (s.len2 || 1);
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const px = s.ax + s.dx * t - x, py = s.ay + s.dy * t - y;
        const d = px * px + py * py;
        if (d < best) best = d;
    }
    return Math.sqrt(best);
}
function riverHalfW(y) { return 4.2 + clamp01((y - 140) / 260) * 3.6; }
function coastY(x) { return 418 + 12 * Math.sin(x * 0.021 + 0.6) + 14 * (fbm(x * 0.025, 12.7) - 0.5); }

const LAVA_LINES = [
    [[250, 225], [266, 236], [284, 244], [304, 250], [322, 262], [336, 282]],
    [[302, 150], [318, 142], [334, 134], [352, 138]],
    [[346, 190], [350, 210], [356, 232], [350, 258]],
    [[236, 186], [244, 204], [254, 214]]
];

function rawHeight(x, y) {
    let h = 1.6 + (fbm(x * 0.017, y * 0.017) - 0.5) * 4.0;
    for (let i = 0; i < PEAKS.length; i++) {
        const p = PEAKS[i];
        const d = Math.hypot(x - p.x, y - p.y);
        if (d >= p.r) continue;
        const k = 1 - d / p.r;
        if (p.cone) {
            h += p.h * Math.pow(k, 1.5);
            h -= 5.5 * Math.exp(-(d / (p.r * 0.20)) * (d / (p.r * 0.20)));
        } else {
            h += p.h * k * k * (3 - 2 * k);
        }
    }
    // 굽이치는 강: 하천 바닥을 파낸다
    const ri = riverDist(x, y);
    const hw = riverHalfW(y);
    const rk = 1 - smoothstep(hw * 0.5, hw * 1.7, ri);
    if (rk > 0) h = h * (1 - rk) + (-3.4) * rk;
    // 남쪽 해안선 → 바다 밑으로 잠김
    const seaK = smoothstep(coastY(x) - 10, coastY(x) + 20, y);
    if (seaK > 0) h = lerp(h, -8.5, seaK);
    return h;
}

// 거점별 평탄 지대 (건물이 안정적으로 놓이는 패드)
const TOWN_PADS = {
    home: 2.8, golden_fields: 2.4, south_port: 1.2, east_fields: 2.6,
    west_bridge: 1.4, high_bridge: 1.4, low_bridge: 1.7,
    abyss: 10.5, blood_gate: 7.5, mist_canyon: 5.5,
    temple: 5.0, lava_fort: 4.5, volcano_outpost: 4.0
};
const PAD_R0 = 12, PAD_R1 = 24;

export function createMap3D(opts) {
    const TOWNS = opts.towns;
    const ROADS = opts.roads || [];
    const TOWN_MAP = {};
    TOWNS.forEach(function (t) {
        TOWN_MAP[t.id] = t;
        const raw = rawHeight(t.x, t.y);
        t._padH = TOWN_PADS[t.id] !== undefined ? TOWN_PADS[t.id] : clamp(raw, 2.2, 8.5);
    });

    function heightAt(x, y) {
        let h = rawHeight(x, y);
        for (let i = 0; i < TOWNS.length; i++) {
            const t = TOWNS[i];
            const dx = x - t.x, dy = y - t.y;
            if (dx > PAD_R1 || dx < -PAD_R1 || dy > PAD_R1 || dy < -PAD_R1) continue;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < PAD_R1) {
                const k = 1 - smoothstep(PAD_R0, PAD_R1, d);
                h = h * (1 - k) + t._padH * k;
            }
        }
        return h;
    }
    function groundY(x, y) { return Math.max(heightAt(x, y), 0.25); }

    function biomeWeights(x, y) {
        // 지도 바깥 여백의 지형은 가장자리 바이옴을 그대로 이어 간다
        const cx = clamp(x, 0, MAP_W), cy = clamp(y, 0, MAP_H);
        let sw = 0, volc = 0, purple = 0;
        for (let i = 0; i < PEAKS.length; i++) {
            const p = PEAKS[i];
            const g = gauss(cx, cy, p.x, p.y, p.r * 0.85, p.r * 0.85);
            if (p.snow) sw = Math.max(sw, g * p.snow);
            if (p.purple) purple = Math.max(purple, g);
            if (p.volcano) volc = Math.max(volc, g);
        }
        volc = Math.max(volc, gauss(cx, cy, 296, 212, 95, 70));
        // 동부 화산지대: 전초지·신전·용암 요새를 아우르는 어두운 대지
        const volcZone = smoothstep(232, 280, cx) * smoothstep(122, 160, cy) * (1 - smoothstep(286, 328, cy));
        volc = Math.max(volc, volcZone * 0.95);
        purple = Math.max(purple, smoothstep(128, 58, cy + (fbm(cx * 0.02, 5.3) - 0.5) * 36));
        sw = Math.max(sw, gauss(cx, cy, 50, 200, 62, 120) * 0.9);
        const forest = Math.max(gauss(cx, cy, 52, 240, 46, 62), gauss(cx, cy, 76, 158, 34, 40) * 0.9);
        const fields = Math.max(gauss(cx, cy, 108, 342, 46, 36), gauss(cx, cy, 330, 322, 42, 34), gauss(cx, cy, 206, 330, 26, 22) * 0.5);
        return { sw: sw, volc: volc, purple: purple, forest: forest, fields: fields };
    }

    // ---------- palette (linear colors) ----------
    const C = {
        grassA: new THREE.Color('#6f9e40'), grassB: new THREE.Color('#8eae48'),
        forest: new THREE.Color('#33673a'), forestD: new THREE.Color('#264f2c'),
        wheatA: new THREE.Color('#dcb94f'), wheatB: new THREE.Color('#c49a35'),
        volcA: new THREE.Color('#3d3236'), volcB: new THREE.Color('#4c3a38'), volcC: new THREE.Color('#2a2228'),
        purpleA: new THREE.Color('#6a5891'), purpleB: new THREE.Color('#54447a'), purpleRock: new THREE.Color('#7f6fa8'), volcRock: new THREE.Color('#5c4a50'),
        rock: new THREE.Color('#8c93a1'), snow: new THREE.Color('#eef3f8'),
        sand: new THREE.Color('#d6c48e'), seabed: new THREE.Color('#b6a678'),
        riverbank: new THREE.Color('#5c8f47'), riverbed: new THREE.Color('#3d6f5e')
    };
    const _c = new THREE.Color(), _c2 = new THREE.Color();
    function terrainColor(x, y, h) {
        const w = biomeWeights(x, y);
        const n1 = fbm(x * 0.035 + 3.3, y * 0.035 - 1.1);
        const n2 = fbm(x * 0.12, y * 0.12);
        const col = _c.copy(C.grassA).lerp(C.grassB, n1);
        if (w.forest > 0.02) col.lerp(_c2.copy(C.forest).lerp(C.forestD, n2), clamp01(w.forest * 1.15));
        if (w.volc > 0.02) col.lerp(_c2.copy(C.volcA).lerp(C.volcC, n2), clamp01(w.volc * 1.45));
        if (w.purple > 0.02) col.lerp(_c2.copy(C.purpleA).lerp(C.purpleB, n1), clamp01(w.purple * 0.92));
        if (w.fields > 0.02) {
            const stripe = 0.5 + 0.5 * Math.sin(x * 0.55 + y * 0.28 + n2 * 1.5);
            col.lerp(_c2.copy(C.wheatA).lerp(C.wheatB, stripe * 0.75 + n2 * 0.25), clamp01(w.fields * 1.6));
        }
        const ri = riverDist(x, y); const hw = riverHalfW(y);
        if (ri < hw * 2.6) col.lerp(C.riverbank, clamp01(1 - (ri - hw) / (hw * 1.5)) * 0.7 * (1 - w.purple * 0.55) * (1 - w.volc * 0.5));
        // 암석·눈: 서쪽 설산(흰 눈) · 북쪽 보랏빛 암석 · 동쪽 검은 화산 바위
        const rockK = clamp01((h - 6) / 7) * clamp01(Math.max(w.sw * 0.85, w.purple * 0.8, w.volc * 0.55));
        if (rockK > 0) {
            if (w.volc > Math.max(w.sw, w.purple)) col.lerp(C.volcRock, rockK);
            else if (w.purple > w.sw) col.lerp(C.purpleRock, rockK);
            else col.lerp(C.rock, rockK);
        }
        const snowK = clamp01((h - 12) / 5) * clamp01(w.sw * 1.4);
        if (snowK > 0) col.lerp(C.snow, snowK);
        if (w.volc > 0.4 && h > 12) col.lerp(C.volcC, 0.5);
        const seaK = smoothstep(coastY(x) - 12, coastY(x) + 2, y);
        if (seaK > 0.02) col.lerp(C.sand, clamp01(seaK * 1.05 + (1 - clamp01(h / 1.4)) * 0.35));
        if (h < -1.0 && seaK > 0.4) col.lerp(C.seabed, clamp01((-h - 1.0) / 3));
        if (ri < hw * 1.05 && h < 0.2) col.lerp(C.riverbed, 0.7);
        const v = 0.93 + n2 * 0.14;
        col.multiplyScalar(v);
        return col;
    }

    // ============================================================
    //  Three.js scene
    // ============================================================
    const canvas = opts.canvas;
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xd3e6e6, 1);

    const scene = new THREE.Scene();
    const FOG_COLOR = 0xd3e6e6;
    scene.fog = new THREE.FogExp2(FOG_COLOR, 0.00105);

    const FOV = 42;
    const PITCH = THREE.MathUtils.degToRad(48);
    const D0 = 470;                 // zoom s=1 에서 카메라~타깃 거리
    const camera = new THREE.PerspectiveCamera(FOV, 1, 2, 4000);

    // ---------- sky dome ----------
    (function buildSky() {
        const geo = new THREE.SphereGeometry(1800, 24, 14);
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false,
            uniforms: {
                uTop: { value: new THREE.Color('#5fa8e6') },
                uHorizon: { value: new THREE.Color('#d6ecef') },
                uLow: { value: new THREE.Color('#c5d5cf') }
            },
            vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: [
                'uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uLow; varying vec3 vP;',
                'void main(){',
                '  float h = normalize(vP).y;',
                '  vec3 c = mix(uHorizon, uTop, smoothstep(0.02, 0.5, h));',
                '  c = mix(c, uLow, smoothstep(0.0, -0.25, h));',
                '  gl_FragColor = vec4(c, 1.0);',
                '  #include <tonemapping_fragment>',
                '  #include <colorspace_fragment>',
                '}'
            ].join('\n')
        });
        const dome = new THREE.Mesh(geo, mat);
        dome.renderOrder = -5;
        scene.add(dome);
    })();

    // ---------- lighting ----------
    const hemi = new THREE.HemisphereLight(0xd9edff, 0x6f7d54, 0.86);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff1cf, 2.75);
    sun.position.set(-150, 235, 120);
    sun.castShadow = true;
    const isMobileGPU = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const shadowRes = isMobileGPU ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.camera.left = -280; sun.shadow.camera.right = 280;
    sun.shadow.camera.top = 290; sun.shadow.camera.bottom = -290;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 760;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.55;
    scene.add(sun);
    scene.add(sun.target);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.45);
    rim.position.set(160, 120, -180);
    scene.add(rim);

    // ---------- terrain mesh ----------
    const terrainGeo = (function buildTerrain() {
        const X0 = -420, X1 = 800, Y0 = -560, Y1 = 780;
        const nx = 228, ny = 250;
        const cols = nx + 1, rows = ny + 1;
        const pos = new Float32Array(cols * rows * 3);
        const col = new Float32Array(cols * rows * 3);
        const idx = new Uint32Array(nx * ny * 6);
        for (let j = 0; j < rows; j++) {
            const my = Y0 + (Y1 - Y0) * (j / ny);
            for (let i = 0; i < cols; i++) {
                const mx = X0 + (X1 - X0) * (i / nx);
                const h = heightAt(mx, my);
                const o = (j * cols + i) * 3;
                pos[o] = mx + OX; pos[o + 1] = h; pos[o + 2] = my + OZ;
                const c = terrainColor(mx, my, h);
                col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
            }
        }
        let k = 0;
        for (let j = 0; j < ny; j++) {
            for (let i = 0; i < nx; i++) {
                const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
                idx[k++] = a; idx[k++] = c; idx[k++] = b;
                idx[k++] = b; idx[k++] = c; idx[k++] = d;
            }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        g.computeVertexNormals();
        return g;
    })();
    const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.0, flatShading: true });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.receiveShadow = true;
    terrain.name = 'terrain';
    scene.add(terrain);

    // ---------- animated sea (custom shader) ----------
    const seaUniforms = THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
            uTime: { value: 0 },
            uDeep: { value: new THREE.Color('#0e5680') },
            uShallow: { value: new THREE.Color('#2fa6c6') },
            uSky: { value: new THREE.Color('#e8fbff') }
        }
    ]);
    const seaMat = new THREE.ShaderMaterial({
        transparent: false, fog: true,
        uniforms: seaUniforms,
        vertexShader: [
            'uniform float uTime;',
            'varying vec3 vWorldPos;',
            '#include <fog_pars_vertex>',
            'void main() {',
            '  vec4 wp = modelMatrix * vec4(position, 1.0);',
            '  float w = sin(wp.x * 0.085 + uTime * 1.15) * 0.34',
            '          + sin(wp.z * 0.07 - uTime * 0.9) * 0.30',
            '          + sin((wp.x + wp.z) * 0.16 + uTime * 1.9) * 0.12;',
            '  wp.y += w;',
            '  vWorldPos = wp.xyz;',
            '  vec4 mvPosition = viewMatrix * wp;',
            '  gl_Position = projectionMatrix * mvPosition;',
            '  #include <fog_vertex>',
            '}'
        ].join('\n'),
        fragmentShader: [
            'uniform float uTime;',
            'uniform vec3 uDeep;',
            'uniform vec3 uShallow;',
            'uniform vec3 uSky;',
            'varying vec3 vWorldPos;',
            '#include <fog_pars_fragment>',
            'void main() {',
            '  float w1 = sin(vWorldPos.x * 0.17 + vWorldPos.z * 0.07 + uTime * 1.25);',
            '  float w2 = sin(vWorldPos.x * -0.10 + vWorldPos.z * 0.21 - uTime * 1.05);',
            '  float col_mix = clamp(0.48 + w1 * 0.17 + w2 * 0.17, 0.0, 1.0);',
            '  vec3 col = mix(uDeep, uShallow, col_mix);',
            '  float big = sin(vWorldPos.x * 0.031 + vWorldPos.z * 0.022 + uTime * 0.22);',
            '  col *= 0.95 + big * 0.07;',
            '  float spmask = clamp(sin(vWorldPos.x * 0.043 + uTime * 0.31) * sin(vWorldPos.z * 0.037 - uTime * 0.27) * 0.55 + 0.52, 0.0, 1.0);',
            '  float f1 = sin(dot(vWorldPos.xz, vec2(1.31, 0.47)) + uTime * 2.1);',
            '  float f2 = sin(dot(vWorldPos.xz, vec2(-0.53, 1.73)) - uTime * 1.7);',
            '  float f3 = sin(dot(vWorldPos.xz, vec2(0.71, -1.11)) + uTime * 2.6);',
            '  float spark = smoothstep(2.42, 2.9, f1 + f2 + f3) * spmask;',
            '  col += uSky * spark * 1.35;',
            '  float crest = sin(vWorldPos.x * 0.08 + vWorldPos.z * 0.55 + sin(vWorldPos.x * 0.06 + uTime * 0.4) * 1.5 + uTime * 0.7);',
            '  col += uSky * smoothstep(0.965, 1.0, crest) * 0.10;',
            '  gl_FragColor = vec4(col, 1.0);',
            '  #include <fog_fragment>',
            '  #include <tonemapping_fragment>',
            '  #include <colorspace_fragment>',
            '}'
        ].join('\n')
    });
    const seaGeo = new THREE.PlaneGeometry(2400, 2400, 80, 80);
    seaGeo.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.position.y = 0.05;
    scene.add(sea);

    // shoreline foam line
    (function buildFoam() {
        const pts = [];
        for (let x = -180; x <= 540; x += 6) {
            const y = coastY(x) + 2;
            pts.push(new THREE.Vector3(x + OX, 0.42, y + OZ));
        }
        const g = new THREE.BufferGeometry().setFromPoints(pts);
        const m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
        const line = new THREE.Line(g, m);
        scene.add(line);
        // northern/top-edge continuation of river beyond the map needs no foam
    })();

    // ---------- shared materials & geometry helpers ----------
    const matCache = {};
    function mat(hex) {
        if (!matCache[hex]) matCache[hex] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.92, metalness: 0.03, flatShading: true });
        return matCache[hex];
    }
    function glowMat(hex) {
        const k = 'g' + hex;
        if (!matCache[k]) matCache[k] = new THREE.MeshBasicMaterial({ color: hex });
        return matCache[k];
    }
    const geoCache = {};
    function boxGeo(w, h, d) { const k = 'b' + w + '_' + h + '_' + d; return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d)); }
    function cylGeo(rt, rb, h, seg) { const k = 'c' + rt + '_' + rb + '_' + h + '_' + seg; return geoCache[k] || (geoCache[k] = new THREE.CylinderGeometry(rt, rb, h, seg)); }
    function coneGeo(r, h, seg) { const k = 'k' + r + '_' + h + '_' + seg; return geoCache[k] || (geoCache[k] = new THREE.ConeGeometry(r, h, seg)); }
    function sphGeo(r, ws, hs) { const k = 's' + r + '_' + ws + '_' + hs; return geoCache[k] || (geoCache[k] = new THREE.SphereGeometry(r, ws, hs)); }

    function addMesh(g, geo, material, x, y, z, o) {
        const m = new THREE.Mesh(geo, material);
        m.position.set(x, y, z);
        if (o) {
            if (o.ry) m.rotation.y = o.ry;
            if (o.rx) m.rotation.x = o.rx;
            if (o.rz) m.rotation.z = o.rz;
            if (o.sx !== undefined) m.scale.set(o.sx, o.sy, o.sz);
        }
        m.castShadow = !(o && o.noShadow);
        m.receiveShadow = !(o && o.noRecv);
        g.add(m);
        return m;
    }
    function box(g, w, h, d, color, x, y, z, o) { return addMesh(g, boxGeo(w, h, d), mat(color), x, y, z, o); }
    function cyl(g, rt, rb, h, color, x, y, z, seg, o) { return addMesh(g, cylGeo(rt, rb, h, seg || 8), mat(color), x, y, z, o); }
    function cone(g, r, h, color, x, y, z, seg, o) { return addMesh(g, coneGeo(r, h, seg || 6), mat(color), x, y, z, o); }
    function glow(g, geo, color, x, y, z, o) { const oo = Object.assign({ noShadow: true, noRecv: true }, o || {}); return addMesh(g, geo, glowMat(color), x, y, z, oo); }

    // ---------- static mesh merging (모바일 draw call 절약) ----------
    //   같은 재질 종류(표준/발광)의 정적 메시들을 버텍스 컬러로 구워 하나의 메시로 합친다.
    const mergedStdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.03, flatShading: true });
    const mergedGlowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    function bakeColored(geo, matrix, color) {
        const g = geo.clone();
        g.applyMatrix4(matrix);
        const n = g.attributes.position.count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = color.r; col[i * 3 + 1] = color.g; col[i * 3 + 2] = color.b; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        if (g.attributes.uv) g.deleteAttribute('uv');
        if (g.attributes.uv1) g.deleteAttribute('uv1');
        return g;
    }
    function mergeGroupStatic(group, skipRoots) {
        group.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
        const stdGeos = [], glowGeos = [], removeList = [];
        const skipSet = skipRoots || [];
        group.traverse(function (o) {
            if (!o.isMesh) return;
            if (o.userData.noMerge) return;
            let p = o.parent, skip = false;
            while (p && p !== group) {
                if (p.userData.noMerge || skipSet.indexOf(p) !== -1) { skip = true; break; }
                p = p.parent;
            }
            if (skip) return;
            const m = o.material;
            if (!m || m.transparent || m.vertexColors) return;
            const mat4 = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
            if (m.isMeshBasicMaterial) glowGeos.push(bakeColored(o.geometry, mat4, m.color));
            else if (m.isMeshStandardMaterial) stdGeos.push(bakeColored(o.geometry, mat4, m.color));
            else return;
            removeList.push(o);
        });
        removeList.forEach(function (o) { if (o.parent) o.parent.remove(o); });
        if (stdGeos.length) {
            const g = mergeGeometries(stdGeos, false);
            stdGeos.forEach(function (x) { x.dispose(); });
            if (g) {
                const mesh = new THREE.Mesh(g, mergedStdMat);
                mesh.castShadow = true; mesh.receiveShadow = true;
                group.add(mesh);
            }
        }
        if (glowGeos.length) {
            const g = mergeGeometries(glowGeos, false);
            glowGeos.forEach(function (x) { x.dispose(); });
            if (g) {
                const mesh = new THREE.Mesh(g, mergedGlowMat);
                mesh.castShadow = false; mesh.receiveShadow = false;
                group.add(mesh);
            }
        }
    }

    // ---------- flags (cloth wave) ----------
    const flagList = [];
    function addFlag(group, x, y, z, color, o) {
        o = o || {};
        const poleH = o.poleH || 5;
        const fw = o.w || 4.2, fh = o.h || 2.6;
        addMesh(group, cylGeo(0.12, 0.12, poleH, 5), mat('#4a3a28'), x, y + poleH / 2, z);
        addMesh(group, sphGeo(0.24, 6, 5), mat('#e8c15a'), x, y + poleH + 0.1, z);
        const geo = new THREE.PlaneGeometry(fw, fh, 6, 3);
        geo.translate(fw / 2 + 0.08, 0, 0);
        const base = geo.attributes.position.array.slice();
        const material = new THREE.MeshStandardMaterial({ color: color, side: THREE.DoubleSide, roughness: 0.82, metalness: 0.0, flatShading: true });
        const mesh = new THREE.Mesh(geo, material);
        mesh.position.set(x, y + poleH - fh * 0.55, z);
        mesh.rotation.y = o.ry !== undefined ? o.ry : -0.25;
        mesh.castShadow = false;
        mesh.userData.noMerge = true;
        group.add(mesh);
        const rec = { mesh: mesh, mat: material, geo: geo, base: base, len: fw, phase: Math.random() * 6.28 };
        flagList.push(rec);
        return rec;
    }
    function waveFlag(rec, t) {
        const pos = rec.geo.attributes.position;
        const base = rec.base;
        for (let i = 0; i < pos.count; i++) {
            const bx = base[i * 3];
            const k = bx / rec.len;
            pos.setZ(i, Math.sin(bx * 1.5 - t * 5.5 + rec.phase) * 0.52 * (0.12 + k));
        }
        pos.needsUpdate = true;
    }
    function setFlagColor(rec, hex) {
        if (rec && rec._col !== hex) { rec._col = hex; rec.mat.color.set(hex); }
    }

    // ============================================================
    //  Town structure builders (true 3D miniatures)
    // ============================================================
    const STONE = '#cdc4ae', STONE_D = '#9d9480', STONE_L = '#e2dac6';
    const ROOF_BLUE = '#3f6cb4', ROOF_RED = '#a5472f', ROOF_GREEN = '#3f6b3a', ROOF_DARK = '#241a1d';
    const WOOD = '#8a5a34';

    function townKind(t) {
        if (t.id === 'home') return 'grandCastle';
        if (t.id === 'abyss') return 'darkSpires';
        if (t.id === 'blood_gate') return 'darkGate';
        if (t.id === 'low_bridge') return 'bridgeCitadel';
        if (t.terrain === 'bridge') return 'stoneBridge';
        if (t.id === 'south_port') return 'port';
        if (t.terrain === 'volcano') return 'volcanoFort';
        if (t.id === 'temple') return 'temple';
        if (t.id === 'mist_canyon') return 'ruinGate';
        if (t.terrain === 'plain') return 'farm';
        if (t.terrain === 'forest') return 'forestVillage';
        if (t.terrain === 'mountain') return 'mountainTower';
        return 'farm';
    }

    function buildGrandCastle(g) {
        const spin = [];
        box(g, 18, 1.4, 18, STONE_D, 0, 0.7, 0);
        // curtain walls
        box(g, 17, 3.2, 1.3, STONE, 0, 2.9, 8.4);
        box(g, 17, 3.2, 1.3, STONE, 0, 2.9, -8.4);
        box(g, 1.3, 3.2, 17, STONE, 8.4, 2.9, 0);
        box(g, 1.3, 3.2, 17, STONE, -8.4, 2.9, 0);
        // wall walks
        box(g, 17.2, 0.5, 1.5, STONE_L, 0, 4.7, 8.4);
        box(g, 17.2, 0.5, 1.5, STONE_L, 0, 4.7, -8.4);
        box(g, 1.5, 0.5, 17.2, STONE_L, 8.4, 4.7, 0);
        box(g, 1.5, 0.5, 17.2, STONE_L, -8.4, 4.7, 0);
        // corner towers
        [[8.4, 8.4], [-8.4, 8.4], [8.4, -8.4], [-8.4, -8.4]].forEach(function (p) {
            cyl(g, 1.7, 2.0, 7.4, STONE, p[0], 4.9, p[1], 8);
            cyl(g, 2.15, 2.15, 0.5, STONE_L, p[0], 8.8, p[1], 8);
            cone(g, 2.5, 3.0, ROOF_BLUE, p[0], 10.55, p[1], 8);
            box(g, 0.55, 1.3, 0.2, '#2b2419', p[0] - (p[0] > 0 ? 0.6 : -0.6), 6.6, p[1] + (p[1] > 0 ? 1.55 : -1.55), { ry: p[1] > 0 ? 0 : Math.PI });
        });
        // gatehouse (south front)
        box(g, 2.4, 5.0, 2.4, STONE, -2.9, 3.7, 8.4);
        box(g, 2.4, 5.0, 2.4, STONE, 2.9, 3.7, 8.4);
        cone(g, 1.9, 2.0, ROOF_BLUE, -2.9, 7.2, 8.4, 4, { ry: Math.PI / 4 });
        cone(g, 1.9, 2.0, ROOF_BLUE, 2.9, 7.2, 8.4, 4, { ry: Math.PI / 4 });
        box(g, 7.6, 1.3, 2.0, STONE_D, 0, 7.0, 8.4);
        box(g, 3.0, 3.4, 0.7, '#221b12', 0, 3.0, 8.55);
        // central keep
        box(g, 6.6, 8.2, 6.6, STONE_L, 0, 5.3, 0);
        box(g, 7.6, 0.8, 7.6, STONE, 0, 9.75, 0);
        cone(g, 5.6, 4.8, ROOF_BLUE, 0, 12.55, 0, 4, { ry: Math.PI / 4 });
        box(g, 0.8, 2.2, 0.25, '#2b2419', -1.8, 6.4, 3.36);
        box(g, 0.8, 2.2, 0.25, '#2b2419', 1.8, 6.4, 3.36);
        box(g, 1.8, 2.7, 0.25, '#2b2419', 0, 3.6, 3.36);
        // inner houses
        box(g, 3.2, 2.5, 3.0, '#d8cdb4', -4.4, 2.5, -3.2);
        cone(g, 2.5, 1.9, ROOF_RED, -4.4, 4.7, -3.2, 4, { ry: Math.PI / 4 });
        box(g, 3.0, 2.3, 2.8, '#d8cdb4', 4.2, 2.4, -3.6);
        cone(g, 2.4, 1.8, ROOF_RED, 4.2, 4.45, -3.6, 4, { ry: Math.PI / 4 });
        // courtyard well
        cyl(g, 0.7, 0.8, 0.8, STONE_D, 3.6, 1.9, 4.2, 6);
        const flag = addFlag(g, 0, 15.0, 0, '#3b82f6', { poleH: 5.2, w: 5.2, h: 3.2 });
        return { spin: spin, flag: flag, topY: 21.5 };
    }

    function buildDarkSpires(g) {
        const DARK = '#2c2438', DARK2 = '#3a2f4c', DARK3 = '#1e1828', GLOW = '#ff4fd8';
        box(g, 16, 1.8, 16, DARK2, 0, 0.9, 0);
        box(g, 5.4, 10, 5.4, DARK, 0, 6.8, 0);
        box(g, 6.4, 0.7, 6.4, DARK2, 0, 11.9, 0);
        cone(g, 4.2, 8.5, DARK3, 0, 16.45, 0, 4, { ry: Math.PI / 4 });
        [[6, 6], [-6, 6], [6, -6], [-6, -6]].forEach(function (p, i) {
            const h = 8.5 + (i % 2) * 1.6;
            cyl(g, 0.9, 1.6, h, DARK, p[0], 1.8 + h / 2, p[1], 6);
            cone(g, 1.7, 4.2, DARK3, p[0], 1.8 + h + 2.1, p[1], 5);
            glow(g, sphereGeo0(0.55), GLOW, p[0], 1.8 + h + 3.4, p[1]);
        });
        // glowing rune slits
        box(g, 0.55, 2.6, 0.2, DARK3, -1.5, 7.2, 2.74);
        box(g, 0.55, 2.6, 0.2, DARK3, 1.5, 7.2, 2.74);
        glow(g, boxGeo(0.3, 2.0, 0.14), GLOW, -1.5, 7.2, 2.84);
        glow(g, boxGeo(0.3, 2.0, 0.14), GLOW, 1.5, 7.2, 2.84);
        glow(g, boxGeo(3.2, 0.25, 0.2), GLOW, 0, 1.85, 8.05);
        // dark obelisks
        cone(g, 0.9, 3.4, DARK2, 0, 3.6, 8.6, 4);
        cone(g, 0.9, 3.4, DARK2, -5.5, 3.6, 2.5, 4);
        cone(g, 0.9, 3.4, DARK2, 5.5, 3.6, 2.5, 4);
        const flag = addFlag(g, 0, 20.7, 0, '#a855f7', { poleH: 4.6, w: 5, h: 3 });
        return { spin: [], flag: flag, topY: 27 };
    }
    let _sph0 = null;
    function sphereGeo0(r) { if (!_sph0) _sph0 = sphGeo(r, 8, 6); return _sph0; }

    function buildDarkGate(g) {
        const D1 = '#3b3039', D2 = '#4a3d48', D3 = '#241a22', RED = '#ff3a4a';
        box(g, 15, 1.4, 9, D2, 0, 0.7, 0);
        cyl(g, 1.9, 2.3, 9.5, D1, -4.8, 5.2, 0, 8);
        cyl(g, 1.9, 2.3, 9.5, D1, 4.8, 5.2, 0, 8);
        cone(g, 2.6, 3.4, '#5a2330', -4.8, 11.65, 0, 6);
        cone(g, 2.6, 3.4, '#5a2330', 4.8, 11.65, 0, 6);
        box(g, 7.2, 2.2, 2.4, D2, 0, 8.4, 0);
        box(g, 7.2, 0.6, 2.9, D1, 0, 9.8, 0);
        box(g, 3.2, 4.2, 0.7, '#150c10', 0, 2.8, 1.3);
        glow(g, boxGeo(0.6, 3.2, 0.16), RED, 0, 2.8, 1.72);
        glow(g, boxGeo(0.35, 1.8, 0.14), RED, -4.8, 6.4, 2.2);
        glow(g, boxGeo(0.35, 1.8, 0.14), RED, 4.8, 6.4, 2.2);
        // spikes
        cone(g, 0.5, 2.4, D3, -2.8, 10.9, 0, 4);
        cone(g, 0.5, 2.4, D3, 0, 11.1, 0, 4);
        cone(g, 0.5, 2.4, D3, 2.8, 10.9, 0, 4);
        box(g, 1.4, 4.6, 1.4, D1, -7.4, 3.0, 2.8, { ry: 0.5 });
        box(g, 1.4, 4.0, 1.4, D1, 7.6, 2.7, -2.4, { ry: -0.4 });
        const flag = addFlag(g, 4.8, 10.9, 0, '#a855f7', { poleH: 4.8, w: 4.4, h: 2.8 });
        return { spin: [], flag: flag, topY: 18.5 };
    }

    function buildBridgeCitadel(g) {
        const spin = [];
        box(g, 26, 0.8, 4.4, STONE, 0, 2.7, 0);
        box(g, 26, 0.42, 0.4, STONE_L, 0, 3.35, 2.0);
        box(g, 26, 0.42, 0.4, STONE_L, 0, 3.35, -2.0);
        box(g, 2.0, 4.6, 3.6, STONE_D, -6.2, 0.2, 0);
        box(g, 2.0, 4.6, 3.6, STONE_D, 6.2, 0.2, 0);
        // twin gate towers at both bridge ends
        [-11, 11].forEach(function (x) {
            cyl(g, 2.0, 2.3, 8.2, STONE, x, 4.1, 0, 8);
            cyl(g, 2.45, 2.45, 0.55, STONE_L, x, 8.4, 0, 8);
            cone(g, 2.8, 3.2, ROOF_RED, x, 10.25, 0, 8);
            box(g, 0.7, 1.5, 0.2, '#2b2419', x, 6.0, 2.15);
        });
        // gate arch over bridge center
        box(g, 2.0, 4.6, 2.2, STONE, -2.6, 4.2, 0);
        box(g, 2.0, 4.6, 2.2, STONE, 2.6, 4.2, 0);
        box(g, 7.2, 1.2, 2.2, STONE_D, 0, 7.1, 0);
        // keep north of bridge
        box(g, 11, 1.2, 6, STONE_D, 0, 0.6, -6.2);
        box(g, 5.4, 6.0, 4.6, STONE_L, 0, 4.1, -6.6);
        cone(g, 4.4, 3.6, ROOF_BLUE, 0, 8.9, -6.6, 4, { ry: Math.PI / 4 });
        box(g, 3.0, 2.6, 2.8, '#d8cdb4', 6.4, 2.5, -6.2);
        cone(g, 2.3, 1.8, ROOF_RED, 6.4, 4.7, -6.2, 4, { ry: Math.PI / 4 });
        box(g, 3.0, 2.6, 2.8, '#d8cdb4', -6.4, 2.5, -6.2);
        cone(g, 2.3, 1.8, ROOF_RED, -6.4, 4.7, -6.2, 4, { ry: Math.PI / 4 });
        const flag = addFlag(g, 0, 10.7, -6.6, '#22d3ee', { poleH: 4.8, w: 4.8, h: 3 });
        return { spin: spin, flag: flag, topY: 19 };
    }

    function buildStoneBridge(g) {
        box(g, 23, 0.8, 3.9, STONE, 0, 2.2, 0);
        box(g, 23, 0.38, 0.36, STONE_L, 0, 2.78, 1.75);
        box(g, 23, 0.38, 0.36, STONE_L, 0, 2.78, -1.75);
        box(g, 1.7, 3.9, 3.2, STONE_D, -5.6, 0.25, 0);
        box(g, 1.7, 3.9, 3.2, STONE_D, 5.6, 0.25, 0);
        // low arched supports
        box(g, 1.2, 2.0, 2.8, STONE_D, -9.4, 0.5, 0);
        box(g, 1.2, 2.0, 2.8, STONE_D, 9.4, 0.5, 0);
        // four corner posts with red tile caps
        [[-11, 1.7], [11, 1.7], [-11, -1.7], [11, -1.7]].forEach(function (p) {
            cyl(g, 0.75, 0.9, 3.4, STONE, p[0], 4.3, p[1], 6);
            cone(g, 1.2, 1.5, ROOF_RED, p[0], 6.75, p[1], 6);
        });
        // toll house
        box(g, 4.0, 3.6, 3.6, STONE_L, 0, 2.2, -4.2);
        cone(g, 3.1, 2.2, ROOF_RED, 0, 5.1, -4.2, 4, { ry: Math.PI / 4 });
        box(g, 1.2, 1.8, 0.2, '#2b2419', 0, 2.2, -2.35);
        const flag = addFlag(g, 0, 6.2, -4.2, '#22d3ee', { poleH: 4.4, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 14 };
    }

    function buildPort(g) {
        box(g, 14, 1.0, 11, '#cbbd97', 0, 0.5, 0);
        // warehouse
        box(g, 5.2, 3.2, 4.2, '#b08a5a', -3.0, 2.6, -1.4);
        cone(g, 3.5, 2.4, '#8a4a32', -3.0, 5.4, -1.4, 4, { ry: Math.PI / 4 });
        box(g, 1.4, 2.0, 0.2, '#3a2a18', -3.0, 2.2, 0.75);
        // house
        box(g, 3.4, 2.8, 3.2, '#d8cdb4', 2.6, 2.4, -2.2);
        cone(g, 2.6, 1.9, '#a8553a', 2.6, 4.75, -2.2, 4, { ry: Math.PI / 4 });
        // lighthouse
        cyl(g, 1.1, 1.5, 7.4, '#ece6d8', 5.4, 4.7, 1.8, 8);
        cyl(g, 1.28, 1.36, 1.2, '#c0392b', 5.4, 6.6, 1.8, 8);
        cyl(g, 1.5, 1.5, 0.5, '#5a4a36', 5.4, 8.6, 1.8, 8);
        cone(g, 1.5, 1.6, '#3f6cb4', 5.4, 9.65, 1.8, 6);
        glow(g, sphereGeo0(0.55), '#ffdf7a', 5.4, 8.3, 3.3);
        // wooden pier reaching into the southern sea
        box(g, 3.8, 0.5, 14, '#8a6a44', 0, 1.0, 11.5);
        [[-1.6, 6], [1.6, 6], [-1.6, 11], [1.6, 11], [-1.6, 16], [1.6, 16]].forEach(function (p) {
            cyl(g, 0.28, 0.28, 4.6, '#6b4f32', p[0], -0.4, p[1], 5);
        });
        // boat
        box(g, 2.2, 0.9, 5.0, '#7a5230', 5.8, 0.7, 12.5);
        box(g, 1.9, 0.4, 4.4, '#9a7248', 5.8, 1.25, 12.5);
        cyl(g, 0.09, 0.09, 4.4, '#5a4028', 5.8, 3.4, 12.5, 5);
        cone(g, 1.9, 3.4, '#f2ead8', 5.8, 3.6, 11.6, 3, { rx: Math.PI });
        // crates
        box(g, 1.0, 1.0, 1.0, '#a07a48', 2.8, 1.5, 1.6);
        box(g, 0.9, 0.9, 0.9, '#8e6a3c', 3.9, 1.45, 2.3, { ry: 0.4 });
        const flag = addFlag(g, -5.8, 1.0, -3.6, '#3b82f6', { poleH: 6.2, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 13 };
    }

    function buildVolcanoFort(g, t) {
        const big = t.id === 'lava_fort';
        const D1 = '#3a292b', D2 = '#2a1e21', D3 = '#1d1416', FIRE = '#ff7a24', FIRE2 = '#ffc24a';
        box(g, 13, 1.6, 13, D2, 0, 0.8, 0);
        box(g, 5.6, 6.4, 5.6, D1, 0, 4.8, 0);
        box(g, 6.6, 0.6, 6.6, D2, 0, 8.3, 0);
        cone(g, 4.0, 6.0, D3, 0, 11.6, 0, 4, { ry: Math.PI / 4 });
        [[5, 5], [-5, 5], [5, -5], [-5, -5]].forEach(function (p) {
            cyl(g, 1.0, 1.55, 7.2, D1, p[0], 5.2, p[1], 6);
            cone(g, 1.6, 3.0, D3, p[0], 10.3, p[1], 5);
            glow(g, sphereGeo0(0.4), FIRE, p[0], 12.2, p[1]);
        });
        glow(g, boxGeo(0.4, 2.2, 0.16), FIRE, -1.5, 5.4, 2.86);
        glow(g, boxGeo(0.4, 2.2, 0.16), FIRE, 1.5, 5.4, 2.86);
        glow(g, boxGeo(1.8, 2.8, 0.16), FIRE2, 0, 3.4, 2.86);
        // braziers
        cyl(g, 0.55, 0.35, 1.4, D3, -5.6, 2.3, 5.4, 6);
        glow(g, coneGeo(0.6, 1.4, 5), FIRE2, -5.6, 3.6, 5.4);
        cyl(g, 0.55, 0.35, 1.4, D3, 5.6, 2.3, 5.4, 6);
        glow(g, coneGeo(0.6, 1.4, 5), FIRE2, 5.6, 3.6, 5.4);
        if (big) {
            box(g, 17, 2.2, 1.4, D2, 0, 1.9, -6.4);
            box(g, 1.4, 2.2, 12, D2, -7.6, 1.9, -1.4);
            box(g, 1.4, 2.2, 12, D2, 7.6, 1.9, -1.4);
            cone(g, 0.8, 3.0, D3, -7.6, 4.5, 4.4, 4);
            cone(g, 0.8, 3.0, D3, 7.6, 4.5, 4.4, 4);
        }
        const flag = addFlag(g, 0, 14.4, 0, '#ef4444', { poleH: 4.8, w: 4.6, h: 2.9 });
        return { spin: [], flag: flag, topY: 21 };
    }

    function buildTemple(g) {
        box(g, 15, 0.9, 12, '#c4b79c', 0, 0.45, 0);
        box(g, 12, 0.6, 9, '#d4c8ad', 0, 1.1, 0);
        // colonnade
        [[-4.6, 3.2], [-1.6, 3.2], [1.6, 3.2], [4.6, 3.2], [-4.6, -3.2], [-1.6, -3.2], [1.6, -3.2], [4.6, -3.2]].forEach(function (p) {
            cyl(g, 0.5, 0.6, 5.6, '#e0d5bb', p[0], 4.2, p[1], 7);
            box(g, 1.3, 0.4, 1.3, '#c2b494', p[0], 7.1, p[1]);
        });
        box(g, 11.4, 0.7, 1.2, '#b7a98d', 0, 7.6, 3.2);
        box(g, 11.4, 0.7, 1.2, '#b7a98d', 0, 7.6, -3.2);
        box(g, 11.6, 3.8, 0.7, '#a99b80', 0, 3.3, -3.7);
        // altar & eternal flame
        box(g, 2.6, 1.6, 1.8, '#8f8068', 0, 2.0, -0.2);
        glow(g, coneGeo(0.9, 2.2, 6), '#ff7a24', 0, 4.0, -0.2);
        glow(g, coneGeo(0.5, 1.4, 5), '#ffd35a', 0, 4.3, -0.2);
        // braziers
        [[-5.2, 4.2], [5.2, 4.2]].forEach(function (p) {
            cyl(g, 0.45, 0.3, 1.5, '#7a6d58', p[0], 1.9, p[1], 6);
            glow(g, coneGeo(0.5, 1.1, 5), '#ffb347', p[0], 3.3, p[1]);
        });
        // toppled column
        cyl(g, 0.5, 0.55, 4.2, '#cfc3a6', 6.2, 1.5, -1.4, 7, { rz: Math.PI / 2, ry: 0.35 });
        const flag = addFlag(g, -6.4, 0.9, -4.2, '#ef4444', { poleH: 5.4, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 13.5 };
    }

    function buildRuinGate(g) {
        const P1 = '#6f6885', P2 = '#5d5670', P3 = '#4a445e', GLOW = '#b678ff';
        box(g, 12, 1.4, 10, P2, 0, 0.7, 0);
        box(g, 2.6, 7.6, 2.6, P1, -3.6, 4.6, 0, { rz: 0.04 });
        box(g, 2.6, 6.2, 2.6, P1, 3.6, 3.9, 0, { rz: -0.06 });
        box(g, 6.2, 1.3, 2.4, P2, -1.6, 8.6, 0, { rz: 0.16 });
        box(g, 1.8, 1.2, 1.8, P3, 4.2, 7.6, 0.6, { ry: 0.4 });
        box(g, 1.4, 1.0, 1.4, P3, -5.4, 1.6, 3.2, { ry: 0.7 });
        box(g, 1.1, 0.9, 1.1, P3, 5.6, 1.5, -2.6, { ry: 0.3 });
        // purple arcane core
        cone(g, 0.8, 2.4, P3, 0, 2.4, 1.6, 4);
        glow(g, sphereGeo0(0.55), GLOW, 0, 4.0, 1.6);
        glow(g, sphereGeo0(0.32), GLOW, -3.6, 8.9, 0.4);
        glow(g, sphereGeo0(0.28), GLOW, 3.6, 7.4, 0.4);
        glow(g, boxGeo(3.2, 0.3, 0.2), GLOW, 0, 1.45, 5.05);
        const flag = addFlag(g, -3.6, 8.4, 0, '#a855f7', { poleH: 4.4, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 14 };
    }

    function buildFarm(g) {
        const spin = [];
        // farm plots
        box(g, 13, 0.5, 12, '#cfb97c', 0, 0.25, 0);
        box(g, 5.6, 0.18, 4.4, '#e3c766', -3.4, 0.6, 1.2);
        box(g, 5.6, 0.18, 4.4, '#d4b04c', -3.4, 0.6, -3.6);
        [[-3.2, -1.8], [2.9, -1.6], [-0.4, 3.4]].forEach(function (p, i) {
            const cols = ['#e3d6ba', '#d8cdb4', '#e8dcc0'];
            const roofs = [ROOF_RED, '#a34a30', '#c68a3c'];
            box(g, 3.4, 2.6, 3.0, cols[i], p[0], 1.8, p[1]);
            cone(g, 2.7, 1.9, roofs[i], p[0], 4.05, p[1], 4, { ry: Math.PI / 4 });
            box(g, 0.8, 1.3, 0.16, '#3a2a18', p[0], 1.5, p[1] + 1.52);
        });
        // windmill with spinning blades
        cyl(g, 1.25, 1.65, 5.2, '#e3d6ba', 4.4, 3.1, 2.4, 7);
        cone(g, 1.6, 1.8, '#7a4c34', 4.4, 6.6, 2.4, 6);
        box(g, 0.9, 1.5, 0.16, '#4a3320', 4.4, 2.6, 4.0);
        const hub = new THREE.Group();
        hub.position.set(4.4, 5.6, 4.1);
        hub.userData.noMerge = true;
        for (let i = 0; i < 4; i++) {
            const blade = new THREE.Mesh(boxGeo(0.42, 4.0, 0.16), mat('#f2e8cf'));
            blade.position.set(0, 0, 0);
            blade.castShadow = true;
            const wrap = new THREE.Group();
            wrap.rotation.z = i * Math.PI / 2;
            blade.position.y = 1.85;
            wrap.add(blade);
            hub.add(wrap);
        }
        const hubCap = new THREE.Mesh(sphGeo(0.35, 6, 5), mat('#5a4028'));
        hub.add(hubCap);
        g.add(hub);
        spin.push({ obj: hub, speed: 1.1 });
        // haystacks + fence posts
        cyl(g, 0.7, 0.9, 0.9, '#d9b24a', 1.2, 1.0, 1.0, 6);
        const flag = addFlag(g, -5.6, 0.5, 3.4, '#3b82f6', { poleH: 5.8, w: 4.2, h: 2.6 });
        return { spin: spin, flag: flag, topY: 12.5 };
    }

    function buildForestVillage(g) {
        box(g, 12, 0.5, 11, '#6c8f4b', 0, 0.25, 0);
        box(g, 3.4, 2.5, 3.0, '#c9b992', -3.0, 1.75, -1.2);
        cone(g, 2.8, 2.0, ROOF_GREEN, -3.0, 4.0, -1.2, 4, { ry: Math.PI / 4 });
        box(g, 3.0, 2.3, 2.8, '#bfae86', 2.4, 1.65, 0.8);
        cone(g, 2.5, 1.8, ROOF_GREEN, 2.4, 3.7, 0.8, 4, { ry: Math.PI / 4 });
        // ancient tree
        cyl(g, 0.9, 1.4, 6.0, '#6b4a2e', 4.6, 3.2, -3.8, 7);
        cone(g, 4.2, 4.8, '#2f6b3a', 4.6, 8.2, -3.8, 7);
        cone(g, 3.3, 3.8, '#3c7c44', 4.6, 11.0, -3.8, 7);
        cone(g, 2.1, 2.8, '#4a8c4e', 4.6, 13.2, -3.8, 6);
        // smaller pines
        [[-5.6, -3.8], [-6.2, 2.6], [0.8, 4.4]].forEach(function (p, i) {
            cyl(g, 0.28, 0.36, 1.6, '#5a3f28', p[0], 1.0, p[1], 5);
            cone(g, 1.5, 3.4, i % 2 ? '#2f6b3a' : '#3a7742', p[0], 3.4, p[1], 6);
        });
        const flag = addFlag(g, -4.6, 0.4, 4.0, '#22c55e', { poleH: 5.6, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 17 };
    }

    function buildMountainTower(g, t) {
        const snowy = t.id === 'snow_watch';
        const R1 = snowy ? '#8f97a8' : '#8a8f9c';
        // rocky base
        box(g, 7.6, 2.6, 7.6, R1, 0, 1.3, 0, { ry: 0.25 });
        box(g, 5.6, 2.0, 5.6, '#7a808e', 0, 3.1, 0, { ry: 0.6 });
        cyl(g, 1.9, 2.4, 7.4, STONE, 0, 7.0, 0, 8);
        cyl(g, 2.45, 2.45, 0.8, STONE_L, 0, 10.8, 0, 8);
        cone(g, 2.7, 2.9, snowy ? '#eef3f8' : ROOF_BLUE, 0, 12.65, 0, 6);
        // gatehouse
        box(g, 3.2, 2.8, 3.0, STONE_D, 0, 4.4, 3.8);
        cone(g, 2.3, 1.8, snowy ? '#e8eef5' : ROOF_RED, 0, 6.7, 3.8, 4, { ry: Math.PI / 4 });
        box(g, 1.0, 1.7, 0.2, '#2b2419', 0, 4.1, 5.35);
        // snow drifts
        if (snowy) {
            box(g, 3.2, 0.5, 3.0, '#f2f6fa', -4.2, 2.8, 2.6);
            box(g, 2.6, 0.4, 2.4, '#eef3f8', 4.0, 2.7, -3.0);
        }
        const flag = addFlag(g, 0, 13.6, 0, snowy ? '#22c55e' : '#22c55e', { poleH: 4.6, w: 4.2, h: 2.6 });
        return { spin: [], flag: flag, topY: 19 };
    }

    function buildTownStructure(t) {
        const kind = townKind(t);
        const g = new THREE.Group();
        let out;
        if (kind === 'grandCastle') out = buildGrandCastle(g);
        else if (kind === 'darkSpires') out = buildDarkSpires(g);
        else if (kind === 'darkGate') out = buildDarkGate(g);
        else if (kind === 'bridgeCitadel') out = buildBridgeCitadel(g);
        else if (kind === 'stoneBridge') out = buildStoneBridge(g);
        else if (kind === 'port') out = buildPort(g);
        else if (kind === 'volcanoFort') out = buildVolcanoFort(g, t);
        else if (kind === 'temple') out = buildTemple(g);
        else if (kind === 'ruinGate') out = buildRuinGate(g);
        else if (kind === 'forestVillage') out = buildForestVillage(g);
        else if (kind === 'mountainTower') out = buildMountainTower(g, t);
        else out = buildFarm(g);
        out.kind = kind;
        out.group = g;
        return out;
    }

    // ---------- radial glow texture (town ownership disc) ----------
    const discTex = (function () {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,0.75)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
    })();

    // ---------- towns: build & place ----------
    const townRecs = {};
    const pickables = [];
    TOWNS.forEach(function (t) {
        const built = buildTownStructure(t);
        const wx = t.x + OX, wz = t.y + OZ, wy = heightAt(t.x, t.y);
        built.group.position.set(wx, wy, wz);
        built.group.traverse(function (o) { if (o.isMesh) o.receiveShadow = true; });
        mergeGroupStatic(built.group);
        scene.add(built.group);
        // pick sphere (invisible) for Raycaster tap selection
        const pickMesh = new THREE.Mesh(new THREE.SphereGeometry(15, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
        pickMesh.position.set(0, 8, 0);
        pickMesh.userData.pickType = 'town';
        pickMesh.userData.pickId = t.id;
        built.group.add(pickMesh);
        // territory ring (thin glowing loop following the ground)
        const ringPts = [];
        const rr = 27;
        for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            const px = t.x + Math.cos(a) * rr, py = t.y + Math.sin(a) * rr;
            ringPts.push(new THREE.Vector3(px + OX, Math.max(heightAt(px, py), 0.3) + 0.55, py + OZ));
        }
        const ringMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ringPts), ringMat);
        scene.add(ring);
        // soft ownership glow disc
        const discGeo = new THREE.CircleGeometry(15, 26);
        discGeo.rotateX(-Math.PI / 2);
        const discMat = new THREE.MeshBasicMaterial({ map: discTex, color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.position.set(wx, wy + 0.35, wz);
        disc.renderOrder = 1;
        scene.add(disc);
        townRecs[t.id] = {
            def: t, built: built.group, flag: built.flag, spin: built.spin, topY: built.topY,
            pick: pickMesh, ring: ring, ringMat: ringMat, disc: disc, discMat: discMat, color: null, padY: wy
        };
    });

    // selection ring (3D pulsing)
    const selRingGeo = new THREE.RingGeometry(12.5, 15.5, 48);
    selRingGeo.rotateX(-Math.PI / 2);
    const selRingMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const selRing = new THREE.Mesh(selRingGeo, selRingMat);
    selRing.visible = false;
    selRing.renderOrder = 2;
    scene.add(selRing);
    const selSquadGeo = new THREE.RingGeometry(4.4, 6.2, 32);
    selSquadGeo.rotateX(-Math.PI / 2);
    const selSquadRing = new THREE.Mesh(selSquadGeo, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    selSquadRing.visible = false;
    selSquadRing.renderOrder = 2;
    scene.add(selSquadRing);

    // ---------- roads (thin terrain-hugging ribbons) ----------
    (function buildRoads() {
        const pos = [], idx = [];
        let vi = 0;
        ROADS.forEach(function (r) {
            const a = TOWN_MAP[r.a], b = TOWN_MAP[r.b];
            if (!a || !b) return;
            const dx = b.x - a.x, dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const bend = len * 0.07;
            const mx = (a.x + b.x) / 2 + (-dy / len) * bend, my = (a.y + b.y) / 2 + (dx / len) * bend;
            const N = 16, hw = 0.82;
            const pts = [];
            for (let i = 0; i <= N; i++) {
                const t = i / N, u = 1 - t;
                const px = u * u * a.x + 2 * u * t * mx + t * t * b.x;
                const py = u * u * a.y + 2 * u * t * my + t * t * b.y;
                const t2 = Math.min(1, t + 0.01), u2 = 1 - t2;
                const qx = u2 * u2 * a.x + 2 * u2 * t2 * mx + t2 * t2 * b.x;
                const qy = u2 * u2 * a.y + 2 * u2 * t2 * my + t2 * t2 * b.y;
                let tx = qx - px, ty = qy - py;
                const tl = Math.hypot(tx, ty) || 1;
                tx /= tl; ty /= tl;
                const nx = -ty, ny = tx;
                // don't bury the road inside town pads' building zone
                const inTown = TOWNS.some(function (tt) { const d = Math.hypot(px - tt.x, py - tt.y); return d < 10.5; });
                const hw2 = inTown ? hw * 0.45 : hw;
                const x1 = px + nx * hw2, y1 = py + ny * hw2, x2 = px - nx * hw2, y2 = py - ny * hw2;
                const h1 = Math.max(heightAt(x1, y1), 0.3) + 0.22, h2 = Math.max(heightAt(x2, y2), 0.3) + 0.22;
                pts.push([x1 + OX, h1, y1 + OZ, x2 + OX, h2, y2 + OZ]);
            }
            for (let i = 0; i <= N; i++) { pos.push(pts[i][0], pts[i][1], pts[i][2], pts[i][3], pts[i][4], pts[i][5]); }
            for (let i = 0; i < N; i++) {
                const k = vi + i * 2;
                idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
            }
            vi += (N + 1) * 2;
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.MeshStandardMaterial({ color: '#a8946c', roughness: 1.0, metalness: 0, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
        const mesh = new THREE.Mesh(g, m);
        mesh.receiveShadow = true;
        scene.add(mesh);
    })();

    // ---------- lava cracks (emissive ribbons) ----------
    const lavaMats = [];
    (function buildLava() {
        LAVA_LINES.forEach(function (line) {
            // 갈라진 균열처럼 지그재그로 다듬고, 양쪽 끝은 가늘게
            const pts = [];
            for (let i = 0; i < line.length - 1; i++) {
                const a = line[i], b = line[i + 1];
                const dx = b[0] - a[0], dy = b[1] - a[1];
                const L = Math.hypot(dx, dy) || 1;
                const nx = -dy / L, ny = dx / L;
                for (let k = 0; k < 5; k++) {
                    const t = k / 5;
                    const jag = k === 0 ? 0 : (((i * 7 + k * 13) % 5) - 2) * 0.5;
                    pts.push([a[0] + dx * t + nx * jag, a[1] + dy * t + ny * jag]);
                }
            }
            pts.push(line[line.length - 1]);
            [0.75, 1.9].forEach(function (hw, wi) {
                const pos = [], idx = [];
                const N = pts.length - 1;
                for (let i = 0; i <= N; i++) {
                    const p = pts[i];
                    const q = pts[Math.min(N, i + 1)], o = pts[Math.max(0, i - 1)];
                    let tx = q[0] - o[0], ty = q[1] - o[1];
                    const tl = Math.hypot(tx, ty) || 1;
                    tx /= tl; ty /= tl;
                    const nx = -ty, ny = tx;
                    const wf = 0.22 + 0.78 * Math.pow(Math.sin(Math.PI * (i / N)), 0.6);
                    const w = hw * wf;
                    const x1 = p[0] + nx * w, y1 = p[1] + ny * w, x2 = p[0] - nx * w, y2 = p[1] - ny * w;
                    pos.push(x1 + OX, Math.max(heightAt(x1, y1), 0.3) + 0.3, y1 + OZ, x2 + OX, Math.max(heightAt(x2, y2), 0.3) + 0.3, y2 + OZ);
                }
                for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                g.setIndex(idx);
                const m = new THREE.MeshBasicMaterial({ color: wi ? 0xff4a10 : 0xff8a26, transparent: wi === 1, opacity: wi ? 0.18 : 1.0, blending: wi ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: wi === 0, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
                const mesh = new THREE.Mesh(g, m);
                scene.add(mesh);
                lavaMats.push({ mat: m, glow: wi === 1 });
            });
        });
        // volcano crater lava pool
        const vx = 333, vy = 182;
        const vg = new THREE.CircleGeometry(3.2, 18);
        vg.rotateX(-Math.PI / 2);
        const vm = new THREE.MeshBasicMaterial({ color: 0xff5210, toneMapped: false });
        const pool = new THREE.Mesh(vg, vm);
        pool.position.set(vx + OX, heightAt(vx, vy) + 0.8, vy + OZ);
        scene.add(pool);
        lavaMats.push({ mat: vm, glow: false });
        // point lights for local lava glow (few — forward rendering budget)
        const pl1 = new THREE.PointLight(0xff7a2a, 55, 95, 1.8);
        pl1.position.set(vx + OX, heightAt(vx, vy) + 9, vy + OZ);
        scene.add(pl1);
        const pl2 = new THREE.PointLight(0xff7a2a, 26, 60, 1.8);
        pl2.position.set(318 + OX, heightAt(318, 228) + 12, 228 + OZ);
        scene.add(pl2);
        const pl3 = new THREE.PointLight(0xb066ff, 34, 62, 1.8);
        pl3.position.set(188 + OX, heightAt(188, 38) + 16, 38 + OZ);
        scene.add(pl3);
    })();

    // ---------- instanced trees & rocks ----------
    (function buildFlora() {
        const pineTrunkGeo = cylGeo(0.26, 0.42, 1.8, 5);
        const pineConeGeo = coneGeo(1.75, 4.6, 6);
        const pineCone2Geo = coneGeo(1.25, 3.2, 6);
        const leafGeo = new THREE.IcosahedronGeometry(1.9, 0);
        const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
        const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a3f28', roughness: 1, flatShading: true });
        const pineMat = new THREE.MeshStandardMaterial({ color: '#2c6238', roughness: 0.95, flatShading: true });
        const pineMat2 = new THREE.MeshStandardMaterial({ color: '#3b7c46', roughness: 0.95, flatShading: true });
        const leafMat = new THREE.MeshStandardMaterial({ color: '#4f8a3e', roughness: 0.95, flatShading: true });
        const rockMat = new THREE.MeshStandardMaterial({ color: '#8a8f99', roughness: 1, flatShading: true });
        const snowPineMat = new THREE.MeshStandardMaterial({ color: '#dfe9ee', roughness: 0.95, flatShading: true });
        const purplePineMat = new THREE.MeshStandardMaterial({ color: '#3c6356', roughness: 0.95, flatShading: true });
        const purplePineMat2 = new THREE.MeshStandardMaterial({ color: '#4a7566', roughness: 0.95, flatShading: true });

        const pines = [], snowPines = [], purplePines = [], leaves = [], rocks = [];
        let seed = 1234567;
        function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 0) % 100000) / 100000; }
        function nearTown(x, y, r) {
            for (let i = 0; i < TOWNS.length; i++) { const t = TOWNS[i]; if (Math.hypot(x - t.x, y - t.y) < r) return true; }
            return false;
        }
        for (let i = 0; i < 9000; i++) {
            const x = -60 + rnd() * 480, y = -40 + rnd() * 520;
            if (y > coastY(x) - 16) continue;
            const w = biomeWeights(x, y);
            const h = heightAt(x, y);
            if (h < 0.7 || h > 26) continue;
            if (riverDist(x, y) < riverHalfW(y) + 2.2) continue;
            if (nearTown(x, y, 19)) continue;
            // avoid roads roughly: skip if close to any road curve sample
            const r = rnd();
            const pineP = 0.55 * w.forest + 0.85 * clamp01(w.sw * 1.3) + 0.20 * clamp01(w.purple * 1.2) + 0.05 * (1 - w.volc);
            if (w.volc > 0.45 || w.fields > 0.55) continue;
            if (r < pineP) {
                const rec = { x: x, y: y, h: h, s: 0.8 + rnd() * 0.75, rot: rnd() * 6.28 };
                if (w.sw > 0.45 && h > 7) snowPines.push(rec);
                else if (w.purple > 0.55) purplePines.push(rec);
                else pines.push(rec);
            } else if (r < pineP + 0.10 * (1 - w.purple) * (1 - w.sw * 0.7)) {
                leaves.push({ x: x, y: y, h: h, s: 0.7 + rnd() * 0.6, rot: rnd() * 6.28 });
            } else if (r > 0.965 && (w.sw > 0.2 || w.purple > 0.2 || w.volc > 0.2)) {
                rocks.push({ x: x, y: y, h: h, s: 0.7 + rnd() * 1.4, rot: rnd() * 6.28 });
            }
            if (pines.length + snowPines.length > 720) break;
        }
        rocks.push({ x: 320, y: 150, h: heightAt(320, 150), s: 2.6, rot: 0.4 });
        rocks.push({ x: 344, y: 210, h: heightAt(344, 210), s: 2.2, rot: 1.4 });

        function makeInstanced(geo, material, list, yOffFn, scaleY) {
            if (!list.length) return;
            const mesh = new THREE.InstancedMesh(geo, material, list.length);
            const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
            list.forEach(function (it, i) {
                e.set(0, it.rot, 0); q.setFromEuler(e);
                const o = yOffFn(it);
                p.set(it.x + OX, it.h + o.y, it.y + OZ);
                sc.set(it.s, it.s * (scaleY || 1), it.s);
                m4.compose(p, q, sc);
                mesh.setMatrixAt(i, m4);
            });
            mesh.instanceMatrix.needsUpdate = true;
            mesh.castShadow = true; mesh.receiveShadow = true;
            scene.add(mesh);
        }
        // pines: trunks + 2 cone tiers
        makeInstanced(pineTrunkGeo, trunkMat, pines, function (it) { return { y: 0.9 * it.s }; });
        makeInstanced(pineConeGeo, pineMat, pines, function (it) { return { y: (1.8 + 2.2) * it.s }; });
        makeInstanced(pineCone2Geo, pineMat2, pines, function (it) { return { y: (1.8 + 4.3) * it.s }; });
        if (snowPines.length) {
            makeInstanced(pineTrunkGeo, trunkMat, snowPines, function (it) { return { y: 0.9 * it.s }; });
            makeInstanced(pineConeGeo, snowPineMat, snowPines, function (it) { return { y: (1.8 + 2.2) * it.s }; });
            makeInstanced(pineCone2Geo, pineMat2, snowPines, function (it) { return { y: (1.8 + 4.3) * it.s }; });
        }
        if (purplePines.length) {
            makeInstanced(pineTrunkGeo, trunkMat, purplePines, function (it) { return { y: 0.9 * it.s }; });
            makeInstanced(pineConeGeo, purplePineMat, purplePines, function (it) { return { y: (1.8 + 2.2) * it.s }; });
            makeInstanced(pineCone2Geo, purplePineMat2, purplePines, function (it) { return { y: (1.8 + 4.3) * it.s }; });
        }
        // deciduous: trunk + icosahedron crown (stacked)
        makeInstanced(pineTrunkGeo, trunkMat, leaves, function (it) { return { y: 0.9 * it.s }; });
        makeInstanced(leafGeo, leafMat, leaves, function (it) { return { y: 3.4 * it.s }; });
        if (rocks.length) makeInstanced(rockGeo, rockMat, rocks, function (it) { return { y: 0.55 * it.s }; }, 0.9);
    })();

    // ---------- clouds & northern mist ----------
    const cloudClusters = [];
    (function buildClouds() {
        const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, flatShading: true });
        const puffGeo = new THREE.IcosahedronGeometry(1, 1);
        let seed = 4242;
        function rnd() { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return ((seed >>> 0) % 100000) / 100000; }
        for (let i = 0; i < 16; i++) {
            const c = new THREE.Group();
            const n = 3 + Math.floor(rnd() * 3);
            const baseS = 2.2 + rnd() * 2.2;
            const puffs = [];
            for (let k = 0; k < n; k++) {
                const gg = puffGeo.clone();
                const px = (k - (n - 1) / 2) * baseS * 0.85 + rnd() * 1.2, py = rnd() * 0.8, pz = rnd() * 3 - 1.5;
                const sx = baseS * (0.85 + rnd() * 0.45), sy = baseS * (0.3 + rnd() * 0.12), sz = baseS * (0.6 + rnd() * 0.28);
                gg.scale(sx, sy, sz);
                gg.translate(px, py, pz);
                puffs.push(gg);
            }
            const merged = mergeGeometries(puffs, false);
            puffs.forEach(function (x) { x.dispose(); });
            if (merged) c.add(new THREE.Mesh(merged, cloudMat));
            c.position.set(-280 + rnd() * 860, 40 + rnd() * 18, -230 + rnd() * 560);
            c.userData.speed = 1.0 + rnd() * 1.2;
            scene.add(c);
            cloudClusters.push(c);
        }
        // northern mist puffs
        const mistMat = new THREE.MeshBasicMaterial({ color: 0xe6dcf8, transparent: true, opacity: 0.12, depthWrite: false });
        const mistGeo = new THREE.SphereGeometry(1, 10, 6);
        for (let i = 0; i < 8; i++) {
            const m = new THREE.Mesh(mistGeo, mistMat);
            const mx = -60 + rnd() * 480, my = 8 + rnd() * 122;
            m.position.set(mx + OX, Math.max(heightAt(mx, my), 4) + 9 + rnd() * 9, my + OZ);
            m.scale.set(36 + rnd() * 26, 5.5 + rnd() * 3.5, 18 + rnd() * 12);
            m.userData.speed = 0.5 + rnd() * 0.7;
            scene.add(m);
            cloudClusters.push(m);
        }
    })();

    // ============================================================
    //  Territory borders & ownership rings
    // ============================================================
    let borderLine = null;
    const borderMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false });
    let territoryVersion = -1;
    function setTerritory(version, ownerOf, getFaction) {
        territoryVersion = version;
        // ---- thin Voronoi frontier lines ----
        const GW = 120, GH = 160, CW = MAP_W / GW, CH = MAP_H / GH;
        const own = new Array(GW * GH);
        for (let gy = 0; gy < GH; gy++) {
            const wy = (gy + 0.5) * CH;
            for (let gx = 0; gx < GW; gx++) {
                const wx = (gx + 0.5) * CW;
                let bi = -1, bd = 1e9;
                for (let i = 0; i < TOWNS.length; i++) {
                    const t = TOWNS[i];
                    const dx = wx - t.x, dy = wy - t.y;
                    const d = dx * dx + dy * dy;
                    if (d < bd) { bd = d; bi = i; }
                }
                own[gy * GW + gx] = (bi >= 0 && Math.sqrt(bd) < TER_REVEAL) ? TOWNS[bi].id : null;
            }
        }
        const pos = [], col = [];
        const c = new THREE.Color(), c2 = new THREE.Color();
        function seg(x1, y1, x2, y2, o1, o2) {
            c.set(getFaction(o1).color); c2.set(getFaction(o2).color);
            c.lerp(c2, 0.5);
            // brighten a little for glow
            c.r = Math.min(1, c.r * 1.02 + 0.02); c.g = Math.min(1, c.g * 1.02 + 0.02); c.b = Math.min(1, c.b * 1.02 + 0.02);
            const h1 = Math.max(heightAt(x1, y1), 0.3) + 0.55, h2 = Math.max(heightAt(x2, y2), 0.3) + 0.55;
            pos.push(x1 + OX, h1, y1 + OZ, x2 + OX, h2, y2 + OZ);
            col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        }
        for (let gy = 0; gy < GH; gy++) {
            for (let gx = 0; gx < GW; gx++) {
                const o = own[gy * GW + gx];
                if (!o) continue;
                if (gx + 1 < GW) {
                    const o2 = own[gy * GW + gx + 1];
                    if (o2 && o2 !== o) seg((gx + 1) * CW, gy * CH, (gx + 1) * CW, (gy + 1) * CH, o, o2);
                }
                if (gy + 1 < GH) {
                    const o2 = own[(gy + 1) * GW + gx];
                    if (o2 && o2 !== o) seg(gx * CW, (gy + 1) * CH, (gx + 1) * CW, (gy + 1) * CH, o, o2);
                }
            }
        }
        if (borderLine) { scene.remove(borderLine); borderLine.geometry.dispose(); borderLine = null; }
        if (pos.length) {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
            borderLine = new THREE.LineSegments(g, borderMat);
            borderLine.renderOrder = 3;
            scene.add(borderLine);
        }
        // ---- town ring & glow disc colors ----
        TOWNS.forEach(function (t) {
            const rec = townRecs[t.id];
            const f = getFaction(ownerOf(t.id));
            rec.ringMat.color.set(f.color);
            rec.discMat.color.set(f.color);
            rec.ownerColor = f.color;
        });
    }

    // ============================================================
    //  Miniatures (squads / enemies / field patrols / AI marches)
    // ============================================================
    const MINI = (function () {
        const legsGeo = boxGeo(0.95, 0.95, 0.65);
        const torsoGeo = boxGeo(1.22, 1.15, 0.8);
        const headGeo = sphGeo(0.42, 7, 6);
        const helmGeo = coneGeo(0.52, 0.58, 6);
        const spearGeo = cylGeo(0.06, 0.06, 3.3, 5);
        const tipGeo = coneGeo(0.16, 0.42, 5);
        const shieldGeo = boxGeo(0.16, 1.1, 0.85);
        const horseBodyGeo = boxGeo(0.92, 0.85, 2.1);
        const horseNeckGeo = boxGeo(0.5, 1.0, 0.6);
        const horseHeadGeo = boxGeo(0.5, 0.5, 0.95);
        const horseLegGeo = boxGeo(0.22, 0.85, 0.22);
        const hoodGeo = coneGeo(0.72, 1.5, 6);
        const robeGeo = coneGeo(0.86, 2.2, 6);
        const fringeGeo = new THREE.PlaneGeometry(1.9, 1.05, 4, 2);
        fringeGeo.translate(1.9 / 2 + 0.06, 0, 0);
        return {
            legsGeo: legsGeo, torsoGeo: torsoGeo, headGeo: headGeo, helmGeo: helmGeo, spearGeo: spearGeo, tipGeo: tipGeo, shieldGeo: shieldGeo,
            horseBodyGeo: horseBodyGeo, horseNeckGeo: horseNeckGeo, horseHeadGeo: horseHeadGeo, horseLegGeo: horseLegGeo,
            hoodGeo: hoodGeo, robeGeo: robeGeo, fringeGeo: fringeGeo,
            legsMat: mat('#3d4250'), skinMat: mat('#e8c39a'), steelMat: mat('#9aa3b2'), steelD: mat('#5e6675'),
            woodMat: mat('#5a4028'), horseMat: mat('#7a5a3a'), darkMat: mat('#2b2630')
        };
    })();
    const miniFlagList = [];

    function makeMini(colorHex, variant) {
        // variant: 'squad' (2 foot + 1 rider) | 'enemy' (dark) | 'patrol' (hooded) | 'ai'
        const g = new THREE.Group();
        const units = [];
        const tunicColor = variant === 'enemy' ? '#4b3b58' : (variant === 'patrol' ? '#6b4a35' : colorHex);
        const tunicMat = new THREE.MeshStandardMaterial({ color: tunicColor, roughness: 0.85, flatShading: true });
        const trimMat = variant === 'enemy' ? MINI.darkMat : MINI.steelMat;

        function footSoldier(x, z, rot) {
            const u = new THREE.Group();
            u.position.set(x, 0, z);
            u.rotation.y = rot || 0;
            const legs = new THREE.Mesh(MINI.legsGeo, MINI.legsMat); legs.position.y = 0.5; u.add(legs);
            const torso = new THREE.Mesh(MINI.torsoGeo, tunicMat); torso.position.y = 1.55; u.add(torso);
            const head = new THREE.Mesh(MINI.headGeo, MINI.skinMat); head.position.y = 2.45; u.add(head);
            const helm = new THREE.Mesh(MINI.helmGeo, trimMat); helm.position.y = 2.9; u.add(helm);
            const shield = new THREE.Mesh(MINI.shieldGeo, trimMat); shield.position.set(-0.68, 1.55, 0.1); u.add(shield);
            const spear = new THREE.Mesh(MINI.spearGeo, MINI.woodMat); spear.position.set(0.66, 1.9, 0.15); u.add(spear);
            const tip = new THREE.Mesh(MINI.tipGeo, trimMat); tip.position.set(0.66, 3.75, 0.15); u.add(tip);
            u.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
            g.add(u);
            units.push({ obj: u, baseY: 0, phase: Math.random() * 6.28 });
        }
        function rider(x, z, rot) {
            const u = new THREE.Group();
            u.position.set(x, 0, z);
            u.rotation.y = rot || 0;
            const body = new THREE.Mesh(MINI.horseBodyGeo, MINI.horseMat); body.position.y = 1.45; u.add(body);
            const neck = new THREE.Mesh(MINI.horseNeckGeo, MINI.horseMat); neck.position.set(0, 2.1, 1.0); u.add(neck);
            const head = new THREE.Mesh(MINI.horseHeadGeo, MINI.horseMat); head.position.set(0, 2.4, 1.45); u.add(head);
            [[-0.3, 0.75], [0.3, 0.75], [-0.3, -0.75], [0.3, -0.75]].forEach(function (p) {
                const leg = new THREE.Mesh(MINI.horseLegGeo, MINI.horseMat); leg.position.set(p[0], 0.44, p[1]); u.add(leg);
            });
            const torso = new THREE.Mesh(MINI.torsoGeo, tunicMat); torso.position.y = 2.75; u.add(torso);
            const head2 = new THREE.Mesh(MINI.headGeo, MINI.skinMat); head2.position.y = 3.6; u.add(head2);
            const helm = new THREE.Mesh(MINI.helmGeo, trimMat); helm.position.y = 4.05; u.add(helm);
            const lance = new THREE.Mesh(MINI.spearGeo, MINI.woodMat); lance.position.set(0.55, 3.0, 0.3); u.add(lance);
            u.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
            g.add(u);
            units.push({ obj: u, baseY: 0, phase: Math.random() * 6.28 });
        }
        function hooded(x, z, rot) {
            const u = new THREE.Group();
            u.position.set(x, 0, z);
            u.rotation.y = rot || 0;
            const robe = new THREE.Mesh(MINI.robeGeo, tunicMat); robe.position.y = 1.15; u.add(robe);
            const hood = new THREE.Mesh(MINI.hoodGeo, MINI.darkMat); hood.position.y = 2.75; u.add(hood);
            const blade = new THREE.Mesh(MINI.spearGeo, MINI.steelD); blade.position.set(0.6, 1.5, 0.2); blade.rotation.z = -0.3; u.add(blade);
            u.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
            g.add(u);
            units.push({ obj: u, baseY: 0, phase: Math.random() * 6.28 });
        }
        if (variant === 'patrol') {
            hooded(-1.25, 0.25, 0.2); hooded(1.25, -0.15, -0.2); hooded(0.1, -1.1, 0);
        } else if (variant === 'enemy' || variant === 'ai') {
            footSoldier(-1.3, 0.25, 0.15); footSoldier(1.3, -0.2, -0.15); rider(0, 0.35, 0);
        } else {
            footSoldier(-1.3, 0.25, 0.15); footSoldier(1.3, -0.2, -0.15); rider(0, 0.35, 0);
        }
        // banner pole (static — merged into the single body mesh below)
        const poleH = 6.4;
        const pole = new THREE.Mesh(cylGeo(0.07, 0.07, poleH, 5), MINI.woodMat);
        pole.position.set(0, poleH / 2, -1.4); pole.castShadow = true; g.add(pole);
        // merge all static body parts (units + pole) into ONE vertex-colored mesh
        mergeGroupStatic(g);
        // banner cloth (waving, separate mesh)
        const cloth = new THREE.PlaneGeometry(2.15, 1.25, 4, 2);
        cloth.translate(2.15 / 2 + 0.05, 0, 0);
        const base = cloth.attributes.position.array.slice();
        const flagMat = new THREE.MeshStandardMaterial({ color: colorHex, side: THREE.DoubleSide, roughness: 0.85, flatShading: true });
        const clothMesh = new THREE.Mesh(cloth, flagMat);
        clothMesh.position.set(0, poleH - 0.8, -1.4);
        clothMesh.userData.noMerge = true;
        g.add(clothMesh);
        const flagRec = { mesh: clothMesh, geo: cloth, base: base, len: 2.15, mat: flagMat, phase: Math.random() * 6.28 };
        miniFlagList.push(flagRec);

        // pick sphere
        const pick = new THREE.Mesh(new THREE.SphereGeometry(6.4, 7, 5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
        pick.position.set(0, 2.4, 0);
        pick.userData.noMerge = true;
        g.add(pick);

        g.scale.setScalar(1.45);
        return { group: g, flag: flagRec, pick: pick, variant: variant, color: colorHex, bobPhase: Math.random() * 6.28 };
    }

    function setMiniColor(rec, hex) {
        if (rec.color !== hex) {
            rec.color = hex;
            rec.flag.mat.color.set(hex);
            if (rec.variant === 'squad') {
                rec.group.traverse(function (o) {
                    if (o.isMesh && o.material && o.material.color && o.userData.tunic) o.material.color.set(hex);
                });
            }
        }
    }

    const miniPool = new Map();   // key -> rec
    function reconcileEntities(frame) {
        miniPool.forEach(function (rec) { rec.seen = false; });
        pickables.length = 0;
        TOWNS.forEach(function (t) { pickables.push(townRecs[t.id].pick); });
        const t = frame.time;
        let selectedSquadPos = null;

        function place(key, id, x, y, hex, variant, pickType, moving) {
            let rec = miniPool.get(key);
            if (!rec) {
                rec = makeMini(hex, variant);
                rec.key = key; rec.lastX = x; rec.lastY = y; rec.face = 0;
                rec.pick.userData.pickType = pickType; rec.pick.userData.pickId = id;
                scene.add(rec.group);
                miniPool.set(key, rec);
            }
            rec.seen = true;
            rec.group.visible = true;
            setMiniColor(rec, hex);
            const dx = x - rec.lastX, dy = y - rec.lastY;
            const moved = Math.abs(dx) + Math.abs(dy) > 0.02;
            if (moved) rec.face = Math.atan2(dx, dy);
            rec.lastX = x; rec.lastY = y;
            const gy = groundY(x, y);
            const isMove = moved || moving;
            const bob = isMove ? Math.abs(Math.sin(t * 8.5 + rec.bobPhase)) * 0.5 : Math.sin(t * 1.7 + rec.bobPhase) * 0.06;
            rec.group.position.set(x + OX, gy + bob, y + OZ);
            rec.group.rotation.y = rec.face;
            rec.group.rotation.z = isMove ? Math.sin(t * 8.5 + rec.bobPhase) * 0.035 : 0;
            // banner wave
            const pos = rec.flag.geo.attributes.position, base = rec.flag.base, len = rec.flag.len;
            for (let i = 0; i < pos.count; i++) {
                const bx = base[i * 3];
                pos.setZ(i, Math.sin(bx * 2.6 - t * 6.5 + rec.flag.phase) * 0.34 * (0.1 + bx / len));
            }
            pos.needsUpdate = true;
            pickables.push(rec.pick);
            return rec;
        }

        frame.squads.forEach(function (s) {
            const rec = place('sq_' + s.id, s.id, s.x, s.y, s.color, 'squad', 'squad', s.moving);
            if (rec.pick.userData.pickId !== s.id) rec.pick.userData.pickId = s.id;
            if (s.selected) selectedSquadPos = { x: s.x, y: s.y, hasHero: s.hasHero };
        });
        frame.patrols.forEach(function (p) {
            place('fp_' + p.id, p.id, p.x, p.y, p.color, 'patrol', 'fieldPatrol', true);
        });
        frame.enemies.forEach(function (e) {
            place('en_' + e.id, e.id, e.x, e.y, e.color, 'enemy', 'enemy', true);
        });
        frame.aiMarches.forEach(function (m) {
            place('ai_' + m.id, m.id, m.x, m.y, m.color, 'ai', 'ai', true);
        });

        miniPool.forEach(function (rec) { if (!rec.seen) rec.group.visible = false; });

        // selection rings
        if (frame.selectedTownId && townRecs[frame.selectedTownId]) {
            const rec = townRecs[frame.selectedTownId];
            const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
            selRing.visible = true;
            selRing.position.set(rec.def.x + OX, rec.padY + 0.75, rec.def.y + OZ);
            const sc = 1 + pulse * 0.08;
            selRing.scale.set(sc, 1, sc);
            selRingMat.opacity = 0.62 + pulse * 0.32;
        } else selRing.visible = false;
        if (selectedSquadPos) {
            selSquadRing.visible = true;
            selSquadRing.position.set(selectedSquadPos.x + OX, groundY(selectedSquadPos.x, selectedSquadPos.y) + 0.4, selectedSquadPos.y + OZ);
            selSquadRing.material.color.set(selectedSquadPos.hasHero ? 0xffe08a : 0xb8a98a);
            const sc = 1 + 0.07 * Math.sin(t * 4.6);
            selSquadRing.scale.set(sc, 1, sc);
        } else selSquadRing.visible = false;
    }

    // ============================================================
    //  Camera helpers
    // ============================================================
    const _ndc = new THREE.Vector2();
    const _v3 = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    let viewW = 390, viewH = 844, viewDpr = 2;

    function camDist(s) { return D0 / Math.max(0.2, s); }
    function applyCamera(cam, cw, ch) {
        const asp = cw / ch;
        if (Math.abs(camera.aspect - asp) > 0.0001) { camera.aspect = asp; camera.updateProjectionMatrix(); }
        const d = camDist(cam.s);
        const tx = cam.cx + OX, tz = cam.cy + OZ;
        const ty = Math.max(heightAt(cam.cx, cam.cy), 0.3) + 2;
        camera.position.set(tx, ty + d * Math.sin(PITCH), tz + d * Math.cos(PITCH));
        camera.lookAt(tx, ty, tz - 12);
        camera.updateMatrixWorld();
    }
    function projectWithCam(mx, my, cam, cw, ch, elev) {
        applyCamera(cam, cw, ch);
        const gy = groundY(mx, my) + (elev || 0);
        _v3.set(mx + OX, gy, my + OZ).project(camera);
        return { x: (_v3.x * 0.5 + 0.5) * cw, y: (-_v3.y * 0.5 + 0.5) * ch };
    }
    function mapFromClient(lx, ly, cam, cw, ch) {
        applyCamera(cam, cw, ch);
        _ndc.set((lx / cw) * 2 - 1, -(ly / ch) * 2 + 1);
        raycaster.setFromCamera(_ndc, camera);
        const o = raycaster.ray.origin, dir = raycaster.ray.direction;
        let prev = 4, t = 4;
        for (let i = 0; i < 220; i++) {
            const nx = o.x + dir.x * t, ny = o.y + dir.y * t, nz = o.z + dir.z * t;
            const mx = nx - OX, my = nz - OZ;
            if (ny <= heightAt(mx, my)) {
                let a = prev, b = t;
                for (let k = 0; k < 10; k++) {
                    const m = (a + b) / 2;
                    const qx = o.x + dir.x * m, qy = o.y + dir.y * m, qz = o.z + dir.z * m;
                    if (qy <= heightAt(qx - OX, qz - OZ)) b = m; else a = m;
                }
                const mm = (a + b) / 2;
                return { x: clamp(o.x + dir.x * mm - OX, 0, MAP_W), y: clamp(o.z + dir.z * mm - OZ, 0, MAP_H) };
            }
            prev = t; t += 6;
            if (t > 1800) break;
        }
        return { x: cam.cx, y: cam.cy };
    }
    function panScale(cam, cw, ch) {
        const d = camDist(cam.s);
        const visW = 2 * d * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (cw / ch);
        const x = visW / cw;
        return { x: x, y: x / Math.sin(PITCH) };
    }
    function pick(lx, ly, cam, cw, ch) {
        applyCamera(cam, cw, ch);
        scene.updateMatrixWorld();
        _ndc.set((lx / cw) * 2 - 1, -(ly / ch) * 2 + 1);
        raycaster.setFromCamera(_ndc, camera);
        const hits = raycaster.intersectObjects(pickables, false);
        let best = null, bestD = 1e9;
        for (let i = 0; i < hits.length; i++) {
            const h = hits[i];
            const ud = h.object.userData;
            if (!ud || !ud.pickType) continue;
            // screen-space centre distance to disambiguate overlapping spheres
            h.object.getWorldPosition(_v3);
            _v3.project(camera);
            const sx = (_v3.x * 0.5 + 0.5) * cw, sy = (-_v3.y * 0.5 + 0.5) * ch;
            const dd = Math.hypot(sx - lx, sy - ly);
            if (dd < bestD) { bestD = dd; best = ud; }
            if (h.distance > 0 && i > 6) break;
        }
        if (best) return { type: best.pickType, id: best.pickId };
        const pt = mapFromClient(lx, ly, cam, cw, ch);
        return { type: 'ground', point: pt };
    }

    // ============================================================
    //  Render
    // ============================================================
    function render(cam, cw, ch, frame, nowMs) {
        viewW = cw; viewH = ch;
        applyCamera(cam, cw, ch);
        const t = nowMs / 1000;
        seaMat.uniforms.uTime.value = t;
        // clouds & mist drift
        for (let i = 0; i < cloudClusters.length; i++) {
            const c = cloudClusters[i];
            c.position.x += c.userData.speed * 0.016;
            if (c.position.x > 620) c.position.x = -300;
        }
        // town flags & colors
        for (let i = 0; i < TOWNS.length; i++) {
            const tdef = TOWNS[i], rec = townRecs[tdef.id];
            if (rec.flag) waveFlag(rec.flag, t);
            for (let k = 0; k < rec.spin.length; k++) rec.spin[k].obj.rotation.z += rec.spin[k].speed * 0.016;
            const ft = frame.towns[i];
            if (rec.color !== ft.color) {
                rec.color = ft.color;
                if (rec.flag) setFlagColor(rec.flag, ft.color);
                rec.ringMat.color.set(ft.color);
                rec.discMat.color.set(ft.color);
            }
            // invasion / alert pulse on glow disc
            const invPulse = ft.inv ? (0.55 + 0.35 * Math.sin(t * 7)) : 0;
            rec.discMat.opacity = (ft.selected ? 0.8 : 0.52) + invPulse * 0.3;
            rec.ringMat.opacity = 0.4 + (ft.selected ? 0.4 : 0) + invPulse * 0.3;
            // subtle selected town lift scale
            const sc = ft.selected ? 1.06 + 0.02 * Math.sin(t * 4) : 1;
            if (rec.selScale !== sc) { rec.selScale = sc; rec.built.scale.setScalar(sc); }
        }
        // lava flicker
        const lf = 0.82 + 0.18 * Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1.3);
        for (let i = 0; i < lavaMats.length; i++) {
            const lm = lavaMats[i];
            if (lm.glow) lm.mat.opacity = 0.14 + 0.12 * lf;
            else if (lm.mat.color) lm.mat.color.setRGB(1.0 * lf, 0.30 * lf + 0.04, 0.03);
        }
        reconcileEntities(frame);
        renderer.render(scene, camera);
    }

    function resize(cw, ch, dpr) {
        viewW = cw; viewH = ch; viewDpr = dpr;
        renderer.setPixelRatio(Math.min(2, dpr || 1));
        renderer.setSize(cw, ch, false);
        camera.aspect = cw / ch;
        camera.updateProjectionMatrix();
    }

    function buildBiomeThumb(w, h) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        const img = x.createImageData(w, h);
        const d = img.data;
        const tmp = new THREE.Color();
        for (let j = 0; j < h; j++) {
            const my = (j + 0.5) * MAP_H / h;
            for (let i = 0; i < w; i++) {
                const mx = (i + 0.5) * MAP_W / w;
                const hh = heightAt(mx, my);
                const cc = terrainColor(mx, my, hh);
                tmp.copy(cc); // linear → convert to sRGB for canvas
                tmp.convertLinearToSRGB();
                const p = (j * w + i) * 4;
                d[p] = Math.round(clamp01(tmp.r) * 255);
                d[p + 1] = Math.round(clamp01(tmp.g) * 255);
                d[p + 2] = Math.round(clamp01(tmp.b) * 255);
                d[p + 3] = 255;
            }
        }
        x.putImageData(img, 0, 0);
        return c;
    }

    const stats = { mode: '3d', buildings: TOWNS.length, flags: 0, triangles: 0, calls: 0, borderVerts: 0 };
    function getStats() {
        stats.flags = flagList.length + miniFlagList.length;
        stats.triangles = renderer.info.render.triangles;
        stats.calls = renderer.info.render.calls;
        stats.borderVerts = borderLine ? borderLine.geometry.attributes.position.count : 0;
        stats.territoryVersion = territoryVersion;
        stats.pooledMinis = miniPool.size;
        stats.textures = renderer.info.memory.textures;
        stats.geometries = renderer.info.memory.geometries;
        return stats;
    }

    return {
        heightAt: heightAt, groundY: groundY,
        resize: resize, render: render,
        projectWithCam: projectWithCam, mapFromClient: mapFromClient, panScale: panScale, pick: pick,
        setTerritory: setTerritory, buildBiomeThumb: buildBiomeThumb, getStats: getStats,
        townTopY: function (id) { return townRecs[id] ? townRecs[id].topY : 10; },
        getRenderer: function () { return renderer; }
    };
}
