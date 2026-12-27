// ============================================================
//  LEGION 3D — Zero-bloat procedural Web Audio sound engine
//  No external MP3/OGG: every effect is synthesized on the fly.
//  Unlocks cleanly on the first user gesture; persisted toggle.
// ============================================================

const STORAGE_KEY = 'legion3d_audio_v1';

let enabled = true;
let ctx = null;
let master = null;
let noiseBuf = null;
let ambientOn = false;
let ambientTimer = 0;
let ambientBeat = 0;
let unlockedOnce = false;

const lastAt = {};
const THROTTLE = {
    slash: 55, axe: 70, bow: 60, firecast: 85, fireboom: 120, hit: 70,
    smash: 140, click: 28, coin: 70, horn: 400, dash: 120, heal: 200
};

function loadPref() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw === '0') enabled = false;
        else if (raw === '1') enabled = true;
    } catch (e) { /* storage unavailable */ }
}

function savePref() {
    try { localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0'); } catch (e) { /* ignore */ }
}

function makeNoiseBuffer() {
    if (noiseBuf || !ctx) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return noiseBuf;
}

export function unlock() {
    if (ctx) {
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
        return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.knee.value = 20;
        comp.ratio.value = 6;
        comp.attack.value = 0.003;
        comp.release.value = 0.18;
        master.connect(comp);
        comp.connect(ctx.destination);
        makeNoiseBuffer();
        if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
    } catch (e) {
        ctx = null;
        master = null;
    }
    return ctx;
}

export function init() {
    loadPref();
    if (unlockedOnce) return;
    unlockedOnce = true;
    const onFirst = function () {
        unlock();
        window.removeEventListener('pointerdown', onFirst, true);
        window.removeEventListener('keydown', onFirst, true);
        window.removeEventListener('touchstart', onFirst, true);
    };
    window.addEventListener('pointerdown', onFirst, true);
    window.addEventListener('keydown', onFirst, true);
    window.addEventListener('touchstart', onFirst, true);
}

export function isEnabled() { return enabled; }
export function isAmbientOn() { return ambientOn; }
// 📱 화면 숨김(visibilitychange) 대응 — WebAudio 안전 일시정지 / 복귀 시 재개
export function suspendForHidden() {
    try { if (ctx && ctx.state === 'running') ctx.suspend(); } catch (e) { /* ignore */ }
}
export function resumeFromHidden() {
    try { if (ctx && enabled && ctx.state === 'suspended') ctx.resume(); } catch (e) { /* ignore */ }
}
export function audioState() { return ctx ? ctx.state : 'none'; }

export function setEnabled(v) {
    enabled = !!v;
    savePref();
    if (enabled) unlock();
    return enabled;
}

export function toggle() { return setEnabled(!enabled); }

// ---------- low-level synths ----------
function tone(o) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t0 + o.dur);
    const a = o.attack === undefined ? 0.005 : o.attack;
    const vol = Math.max(0.0002, o.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    let node = osc;
    if (o.filter) {
        const f = ctx.createBiquadFilter();
        f.type = o.filter;
        f.frequency.setValueAtTime(o.filterFreq || 1000, t0);
        if (o.filterEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filterEnd), t0 + o.dur);
        f.Q.value = o.q || 0.8;
        node.connect(f);
        node = f;
    }
    node.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.06);
}

function noise(o) {
    if (!ctx) return;
    makeNoiseBuffer();
    const t0 = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.Q.value = o.q || 1.0;
    f.frequency.setValueAtTime(Math.max(20, o.freq), t0);
    if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t0 + o.dur);
    const a = o.attack === undefined ? 0.004 : o.attack;
    const vol = Math.max(0.0002, o.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0, Math.random() * 0.45);
    src.stop(t0 + o.dur + 0.06);
}

// ---------- procedural SFX ----------
function synth(name, vol, p) {
    switch (name) {
        case 'click':
            tone({ type: 'sine', freq: 720 * p, freqEnd: 920 * p, dur: 0.055, gain: 0.1 * vol });
            break;
        case 'slash':
            noise({ type: 'bandpass', freq: 2700 * p, freqEnd: 900 * p, q: 1.3, dur: 0.16, gain: 0.2 * vol });
            tone({ type: 'sawtooth', freq: 210 * p, freqEnd: 90 * p, dur: 0.12, gain: 0.045 * vol, filter: 'lowpass', filterFreq: 900 });
            break;
        case 'axe':
            noise({ type: 'lowpass', freq: 620 * p, freqEnd: 120 * p, dur: 0.27, gain: 0.26 * vol });
            tone({ type: 'sine', freq: 112 * p, freqEnd: 48 * p, dur: 0.28, gain: 0.17 * vol });
            tone({ type: 'triangle', freq: 330 * p, freqEnd: 240 * p, dur: 0.16, gain: 0.045 * vol });
            break;
        case 'bow':
            tone({ type: 'triangle', freq: 520 * p, freqEnd: 235 * p, dur: 0.13, gain: 0.12 * vol });
            noise({ type: 'highpass', freq: 2300 * p, dur: 0.07, gain: 0.05 * vol });
            break;
        case 'firecast':
            noise({ type: 'bandpass', freq: 380 * p, freqEnd: 1700 * p, q: 0.8, dur: 0.32, gain: 0.13 * vol });
            tone({ type: 'sawtooth', freq: 180 * p, freqEnd: 440 * p, dur: 0.3, gain: 0.045 * vol, filter: 'lowpass', filterFreq: 1300 });
            break;
        case 'fireboom':
            noise({ type: 'lowpass', freq: 1200 * p, freqEnd: 90 * p, dur: 0.46, gain: 0.3 * vol });
            tone({ type: 'sine', freq: 84 * p, freqEnd: 38 * p, dur: 0.42, gain: 0.2 * vol });
            break;
        case 'dash':
            noise({ type: 'bandpass', freq: 480, freqEnd: 3400, q: 0.9, dur: 0.28, gain: 0.22 * vol });
            tone({ type: 'triangle', freq: 300 * p, freqEnd: 1150 * p, dur: 0.26, gain: 0.08 * vol });
            noise({ type: 'bandpass', freq: 3200, freqEnd: 1200, q: 1.4, dur: 0.14, gain: 0.12 * vol, delay: 0.14 });
            break;
        case 'heal': {
            const chord = [523.25, 659.25, 783.99, 1046.5];
            for (let i = 0; i < chord.length; i++) {
                tone({ type: i % 2 ? 'sine' : 'triangle', freq: chord[i] * p, dur: 1.15, attack: 0.06, gain: 0.06 * vol, delay: i * 0.06 });
                tone({ type: 'sine', freq: chord[i] * 2 * p, dur: 0.8, attack: 0.08, gain: 0.02 * vol, delay: 0.05 + i * 0.06 });
            }
            tone({ type: 'sine', freq: 1568 * p, dur: 0.9, attack: 0.1, gain: 0.03 * vol, delay: 0.16 });
            break;
        }
        case 'victory': {
            const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
            const dly = [0, 0.12, 0.24, 0.36, 0.58, 0.70, 0.86];
            for (let i = 0; i < seq.length; i++) {
                tone({ type: 'triangle', freq: seq[i] * p, dur: i === seq.length - 1 ? 0.85 : 0.42, gain: 0.11 * vol, delay: dly[i] });
                tone({ type: 'sine', freq: seq[i] * 0.5 * p, dur: 0.45, gain: 0.045 * vol, delay: dly[i] });
            }
            const chord = [1046.5, 1318.5, 1568.0];
            for (let i = 0; i < chord.length; i++) tone({ type: 'triangle', freq: chord[i] * p, dur: 1.0, attack: 0.03, gain: 0.055 * vol, delay: 1.0 });
            break;
        }
        case 'hero': {
            const chime = [783.99, 987.77, 1174.66, 1567.98];
            for (let i = 0; i < chime.length; i++) {
                tone({ type: 'sine', freq: chime[i] * p, dur: 0.95, attack: 0.01, gain: 0.09 * vol, delay: i * 0.095 });
                tone({ type: 'sine', freq: chime[i] * 2.01 * p, dur: 0.55, attack: 0.01, gain: 0.025 * vol, delay: i * 0.095 });
            }
            break;
        }
        case 'defeat': {
            const seq = [220, 174.61, 146.83, 110];
            for (let i = 0; i < seq.length; i++) {
                tone({ type: 'sawtooth', freq: seq[i] * p, dur: i === 3 ? 1.1 : 0.5, attack: 0.02, gain: 0.055 * vol, delay: i * 0.22, filter: 'lowpass', filterFreq: 700 });
            }
            tone({ type: 'sine', freq: 55 * p, dur: 1.2, attack: 0.08, gain: 0.12 * vol, delay: 0.55 });
            break;
        }
        case 'smash':
            noise({ type: 'lowpass', freq: 520 * p, freqEnd: 60 * p, dur: 0.5, gain: 0.34 * vol });
            tone({ type: 'sine', freq: 62 * p, freqEnd: 30 * p, dur: 0.5, gain: 0.24 * vol });
            tone({ type: 'sawtooth', freq: 120 * p, freqEnd: 50 * p, dur: 0.35, gain: 0.06 * vol, filter: 'lowpass', filterFreq: 400 });
            break;
        case 'hit':
            noise({ type: 'bandpass', freq: 1300 * p, freqEnd: 700 * p, q: 1.4, dur: 0.07, gain: 0.11 * vol });
            break;
        case 'coin':
            tone({ type: 'square', freq: 1318 * p, dur: 0.06, gain: 0.055 * vol });
            tone({ type: 'square', freq: 1760 * p, dur: 0.09, gain: 0.055 * vol, delay: 0.06 });
            break;
        case 'levelup': {
            const seq = [440, 554.37, 659.25, 880];
            for (let i = 0; i < seq.length; i++) tone({ type: 'triangle', freq: seq[i] * p, dur: 0.3, gain: 0.085 * vol, delay: i * 0.075 });
            break;
        }
        case 'recruit':
            noise({ type: 'bandpass', freq: 900, freqEnd: 500, dur: 0.08, gain: 0.12 * vol });
            tone({ type: 'triangle', freq: 440 * p, freqEnd: 660 * p, dur: 0.14, gain: 0.09 * vol, delay: 0.03 });
            break;
        case 'horn':
            tone({ type: 'sawtooth', freq: 130.81 * p, dur: 0.55, attack: 0.09, gain: 0.085 * vol, filter: 'lowpass', filterFreq: 520 });
            tone({ type: 'sawtooth', freq: 196 * p, dur: 0.5, attack: 0.09, gain: 0.05 * vol, delay: 0.06, filter: 'lowpass', filterFreq: 640 });
            break;
        default:
            break;
    }
}

export function play(name, opts) {
    if (!enabled) return;
    if (!ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignore */ } }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const gap = THROTTLE[name] || 40;
    if (lastAt[name] && now - lastAt[name] < gap) return;
    lastAt[name] = now;
    const vol = (opts && opts.vol !== undefined) ? opts.vol : 1;
    const pitch = (opts && opts.pitch) ? opts.pitch : (0.96 + Math.random() * 0.08);
    try { synth(name, vol, pitch); } catch (e) { /* never let audio break gameplay */ }
}

// ---------- optional subtle medieval ambient pulse (drum + harp) ----------
const HARP_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

function ambientTick() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    ambientBeat++;
    const vol = 0.5;
    // soft frame drum
    if (ambientBeat % 2 === 1) {
        tone({ type: 'sine', freq: 74, freqEnd: 46, dur: 0.24, gain: 0.055 * vol, attack: 0.008 });
        noise({ type: 'lowpass', freq: 190, dur: 0.1, gain: 0.022 * vol });
    } else {
        tone({ type: 'sine', freq: 66, freqEnd: 42, dur: 0.2, gain: 0.032 * vol, attack: 0.008 });
    }
    // gentle harp pluck every 2 bars
    if (ambientBeat % 8 === 3 || ambientBeat % 8 === 6) {
        const note = HARP_SCALE[(ambientBeat * 3 + Math.floor(Math.random() * 2)) % HARP_SCALE.length];
        tone({ type: 'triangle', freq: note * 2, dur: 1.3, attack: 0.02, gain: 0.03 * vol });
        tone({ type: 'sine', freq: note * 4, dur: 0.8, attack: 0.02, gain: 0.012 * vol });
    }
    if (ambientBeat % 16 === 1) {
        tone({ type: 'sine', freq: 130.81, dur: 2.4, attack: 0.4, gain: 0.022 * vol });
    }
}

export function startAmbient() {
    if (ambientOn) return;
    ambientOn = true;
    if (!ctx) unlock();
    if (ambientTimer) clearInterval(ambientTimer);
    ambientTimer = setInterval(ambientTick, 1150);
}

export function stopAmbient() {
    ambientOn = false;
    if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = 0; }
}
