/**
 * soundEngine.js
 * Motor de sons do Denarius gerados via Web Audio API.
 * Não requer arquivos de áudio externos.
 */

let audioCtx = null;
let masterGain = null;
let enabled = true;

function getCtx() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(0.6, audioCtx.currentTime);
        masterGain.connect(audioCtx.destination);
    }
    // Retoma se suspenso (política de autoplay dos navegadores)
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

function connect(node) {
    node.connect(masterGain);
}

// ─── Controles Globais ────────────────────────────────────────────────────────

export function setSoundEnabled(value) {
    enabled = value;
}

export function isSoundEnabled() {
    return enabled;
}

export function setVolume(v) {
    if (masterGain) masterGain.gain.setValueAtTime(v, audioCtx.currentTime);
}

// ─── Utilitários internos ─────────────────────────────────────────────────────

function noise(duration = 0.08, freq = 1000, q = 1, vol = 0.3) {
    const ctx = getCtx();
    const bufferSize = ctx.sampleRate * duration;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    source.connect(filter);
    filter.connect(gain);
    connect(gain);
    source.start();
}

function tone(freq, duration = 0.15, vol = 0.3, type = 'sine', delay = 0) {
    const ctx = getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);

    gain.gain.setValueAtTime(0.001, ctx.currentTime + delay);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);

    osc.connect(gain);
    connect(gain);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration + 0.05);
}

// ─── Sons do Jogo ─────────────────────────────────────────────────────────────

/** Rolagem de dados — ruído curto e ritmado */
export function playDiceRoll() {
    if (!enabled) return;
    const times = [0, 0.07, 0.14, 0.20, 0.26, 0.30];
    times.forEach(t => {
        setTimeout(() => noise(0.06, 600 + Math.random() * 800, 2, 0.35), t * 1000);
    });
    // Tom final de "parou"
    setTimeout(() => tone(220, 0.12, 0.2, 'triangle'), 350);
}

/** Passo do peão no tabuleiro — tick suave */
export function playStep() {
    if (!enabled) return;
    noise(0.04, 1200, 5, 0.15);
}

/** Compra de propriedade — moedas ascendentes triumfantes */
export function playBuyProperty() {
    if (!enabled) return;
    const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
    notes.forEach((f, i) => tone(f, 0.18, 0.28, 'sine', i * 0.09));
}

/** Passar pela Partida — fanfarra animada */
export function playPassGo() {
    if (!enabled) return;
    const melody = [
        [523, 0],   // C5
        [659, 0.1], // E5
        [784, 0.2], // G5
        [1047, 0.3], // C6
        [1047, 0.45],
        [784, 0.55],
        [1047, 0.65],
    ];
    melody.forEach(([f, t]) => tone(f, 0.2, 0.3, 'sine', t));
}

/** Pagar aluguel — som negativo descendente */
export function playPayRent() {
    if (!enabled) return;
    const notes = [440, 349, 293, 220]; // A4, F4, D4, A3
    notes.forEach((f, i) => tone(f, 0.2, 0.25, 'sawtooth', i * 0.1));
}

/** Ir para a prisão — dramático com grave */
export function playGoToJail() {
    if (!enabled) return;
    tone(110, 0.4, 0.4, 'sawtooth', 0);
    tone(98, 0.4, 0.3, 'sawtooth', 0.08);
    tone(73, 0.5, 0.35, 'sawtooth', 0.2);
    // Impacto de noise
    noise(0.15, 200, 0.5, 0.5);
}

/** Carta de Milagre — celestial e positivo */
export function playMiracleCard() {
    if (!enabled) return;
    const notes = [784, 988, 1175, 1568]; // G5, B5, D6, G6
    notes.forEach((f, i) => tone(f, 0.25, 0.22, 'sine', i * 0.08));
    // Shimmer: noises agudos
    [0, 0.12, 0.25].forEach(t => setTimeout(() => noise(0.05, 4000, 8, 0.12), t * 1000));
}

/** Carta de Desafio — tenso e descendente */
export function playChallengeCard() {
    if (!enabled) return;
    tone(440, 0.15, 0.3, 'square', 0);
    tone(330, 0.15, 0.3, 'square', 0.12);
    tone(220, 0.3, 0.35, 'square', 0.25);
}

/** Início do leilão — sino de leilão */
export function playAuctionStart() {
    if (!enabled) return;
    // Bell-like: sine + harmônicos
    tone(880, 0.6, 0.35, 'sine', 0);
    tone(1760, 0.4, 0.12, 'sine', 0);
    tone(2640, 0.2, 0.06, 'sine', 0);
    setTimeout(() => tone(880, 0.4, 0.2, 'sine', 0), 700);
}

/** Lance no leilão — clique rápido */
export function playBid() {
    if (!enabled) return;
    tone(660, 0.08, 0.3, 'sine', 0);
    tone(880, 0.08, 0.2, 'sine', 0.08);
}

/** Vitória no leilão — vencedor */
export function playAuctionWin() {
    if (!enabled) return;
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((f, i) => tone(f, 0.15, 0.3, 'sine', i * 0.08));
}

/** Proposta de negociação — ping de notificação */
export function playTradePropose() {
    if (!enabled) return;
    tone(880, 0.12, 0.25, 'sine', 0);
    tone(1108, 0.12, 0.2, 'sine', 0.13);
}

/** Negociação aceita — acordo firmado */
export function playTradeAccept() {
    if (!enabled) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => tone(f, 0.15, 0.28, 'sine', i * 0.07));
}

/** Negociação recusada — rejected */
export function playTradeDecline() {
    if (!enabled) return;
    tone(330, 0.2, 0.3, 'sawtooth', 0);
    tone(220, 0.25, 0.3, 'sawtooth', 0.15);
}

/** Falência declarada — trombone triste */
export function playBankrupt() {
    if (!enabled) return;
    const notes = [349, 294, 247, 196, 165]; // F4 descendente
    notes.forEach((f, i) => tone(f, 0.3, 0.35, 'sawtooth', i * 0.15));
    noise(0.3, 120, 0.3, 0.3);
}

/** Vitória final — fanfarra épica */
export function playVictory() {
    if (!enabled) return;
    const melody = [
        [523, 0, 0.15],
        [523, 0.12, 0.15],
        [523, 0.24, 0.15],
        [415, 0.36, 0.25],
        [466, 0.52, 0.4],
        [523, 0.9, 0.6],
        [415, 0.88, 0.1],
        [466, 0.98, 0.1],
        [523, 1.1, 0.5],
        [784, 1.1, 0.5],
        [659, 1.5, 0.8],
        [698, 1.5, 0.8],
    ];
    melody.forEach(([f, t, d]) => tone(f, d, 0.3, 'sine', t));
}

/** Tributo Imperial — sombrio */
export function playTribute() {
    if (!enabled) return;
    tone(220, 0.3, 0.3, 'square', 0);
    tone(196, 0.3, 0.25, 'square', 0.15);
    noise(0.1, 300, 1, 0.25);
}

/** Hipoteca realizada */
export function playMortgage() {
    if (!enabled) return;
    tone(440, 0.1, 0.2, 'sine', 0);
    tone(330, 0.15, 0.25, 'sine', 0.1);
}

/** Construção de casa */
export function playBuildHouse() {
    if (!enabled) return;
    noise(0.05, 800, 3, 0.2);
    tone(523, 0.12, 0.3, 'sine', 0.05);
    tone(659, 0.12, 0.25, 'sine', 0.15);
}
