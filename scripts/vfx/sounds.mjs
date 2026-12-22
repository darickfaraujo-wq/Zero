/**
 * Sons dos efeitos, sintetizados na hora com Web Audio (sem arquivos), no estilo de jogos de fantasia: lâminas que tinem, cordas de harpa,
 * sinos, coros, estalos de fogo e gelo, trovões, tudo com um pouco de reverberação. Cada nome é uma receita curta; as que terminam em
 * «Hit» são o som da chegada (impacto) de uma animação que viaja. Respeita o volume de interface e a opção «Sons dos efeitos».
 */
import { ZERO_ID } from "../data/zero-data.mjs";

export const SOUND_OPTIONS = [
  ["", "Automático (pela animação)"], ["none", "Sem som"], ["slash", "Lâmina cortando"], ["arrow", "Flecha"], ["shot", "Tiro"], ["zap", "Orbe mágico"], ["missile", "Dardos mágicos"],
  ["beam", "Raio de energia"], ["boom", "Explosão"], ["nova", "Onda de energia"], ["chime", "Sino cristalino"], ["murmur", "Murmúrio / vozes"], ["portal", "Portal arcano"],
  ["earth", "Terra se abrindo"], ["fire", "Chamas"], ["ice", "Gelo"], ["shadow", "Sombras"], ["holy", "Coro sagrado"], ["thunder", "Relâmpago e trovão"], ["electro", "Arco elétrico"],
  ["acid", "Ácido corroendo"], ["force", "Impacto de força"], ["fireball", "Bola de fogo"], ["frostray", "Raio de gelo"], ["necro", "Energia necrótica"], ["tar", "Breu viscoso"],
  ["bind", "Correntes mágicas"], ["seal", "Selo arcano"], ["hush", "Silêncio"], ["heal", "Cura (harpa)"], ["haste", "Velocidade"], ["shield", "Barreira mágica"], ["wind", "Vento"],
  ["arcane", "Brilho arcano"], ["trap", "Armadilha"]
];

export const soundsEnabled = () => { try { return game.settings.get(ZERO_ID, "animationSounds") !== false; } catch { return true; } };
const volume = () => { try { return Math.min(1, Math.max(0, Number(game.settings.get("core", "globalInterfaceVolume")) || 0)); } catch { return 0.5; } };

let noiseBuffer = null, reverbBuffer = null, reverbRate = 0;
function noise(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}
/** Resposta ao impulso (ruído que decai): dá a sensação de um salão de pedra. */
function reverb(ctx) {
  if (reverbBuffer && reverbRate === ctx.sampleRate) return reverbBuffer;
  const length = Math.floor(ctx.sampleRate * 1.7);
  reverbBuffer = ctx.createBuffer(2, length, ctx.sampleRate); reverbRate = ctx.sampleRate;
  for (let channel = 0; channel < 2; channel++) { const data = reverbBuffer.getChannelData(channel); for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.6; }
  return reverbBuffer;
}

const rnd = (a, b) => a + Math.random() * (b - a);

/** Peças básicas: todas recebem `t` (início, em segundos do relógio do contexto). */
const parts = ctx => {
  const tone = (out, { type = "sine", from = 440, to = from, t = 0, dur = 0.3, gain = 0.3, attack = 0.005, detune = 0 }) => {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type; osc.detune.value = detune; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + attack); amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(out); osc.start(t); osc.stop(t + dur + 0.05);
  };
  const hiss = (out, { filter = "bandpass", from = 1000, to = from, q = 1, t = 0, dur = 0.3, gain = 0.3, attack = 0.01 }) => {
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), amp = ctx.createGain();
    src.buffer = noise(ctx); src.loop = true;
    flt.type = filter; flt.Q.value = q; flt.frequency.setValueAtTime(from, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + attack); amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(amp).connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  };
  /** Corda dedilhada (harpa, alaúde, arco): ataque seco e decaimento natural com harmônicos. */
  const pluck = (out, { from = 440, t = 0, dur = 0.7, gain = 0.2 }) => { tone(out, { type: "triangle", from, t, dur, gain, attack: 0.003 }); tone(out, { from: from * 2, t, dur: dur * 0.6, gain: gain * 0.45, attack: 0.003 }); tone(out, { from: from * 3, t, dur: dur * 0.35, gain: gain * 0.2, attack: 0.003 }); };
  /** Sino/metal: parciais inarmônicas que somem em ritmos diferentes. */
  const bell = (out, { from = 880, t = 0, dur = 1.2, gain = 0.15 }) => { [[1, 1], [2.76, 0.55], [5.4, 0.3], [8.93, 0.16]].forEach(([k, g], i) => tone(out, { from: from * k, t, dur: dur / (1 + i * 0.7), gain: gain * g, attack: 0.002 })); };
  /** Coro/pad: vozes levemente desafinadas com ataque lento. */
  const pad = (out, { freqs = [262, 330, 392], t = 0, dur = 1.5, gain = 0.07, attack = 0.4, type = "sawtooth" }) => { for (const f of freqs) for (const d of [-9, 9]) tone(out, { type, from: f, t, dur, gain, attack, detune: d }); };
  /** Estalos (fogo, eletricidade, gelo): rajadas curtas de ruído agudo. */
  const crackle = (out, { t = 0, dur = 0.6, count = 10, gain = 0.2, from = 3000 }) => { for (let i = 0; i < count; i++) hiss(out, { filter: "highpass", from: from + rnd(0, 2500), to: from, t: t + rnd(0, dur), dur: 0.03 + rnd(0, 0.03), gain: gain * rnd(0.5, 1), attack: 0.002 }); };
  return { tone, hiss, pluck, bell, pad, crackle };
};

const RECIPES = {
  // Armas
  slash: (p, o, t) => { p.hiss(o, { from: 600, to: 4200, q: 1.1, t, dur: 0.2, gain: 0.35 }); p.bell(o, { from: 2600, t: t + 0.14, dur: 0.6, gain: 0.06 }); p.tone(o, { type: "triangle", from: 2200, to: 1300, t: t + 0.12, dur: 0.14, gain: 0.07 }); },
  slashHit: (p, o, t) => { p.tone(o, { from: 170, to: 55, t, dur: 0.18, gain: 0.5 }); p.hiss(o, { filter: "highpass", from: 3500, to: 3000, t, dur: 0.09, gain: 0.3 }); p.bell(o, { from: 1900, t, dur: 0.5, gain: 0.09 }); },
  arrow: (p, o, t) => { p.pluck(o, { from: 150, t, dur: 0.35, gain: 0.35 }); p.hiss(o, { from: 1400, to: 3200, q: 2, t: t + 0.05, dur: 0.3, gain: 0.14 }); },
  arrowHit: (p, o, t) => { p.tone(o, { from: 210, to: 80, t, dur: 0.1, gain: 0.45 }); p.hiss(o, { filter: "highpass", from: 2800, to: 2800, t, dur: 0.05, gain: 0.2 }); p.tone(o, { type: "triangle", from: 640, to: 560, t: t + 0.02, dur: 0.22, gain: 0.07 }); },
  shot: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 1500, to: 700, t, dur: 0.16, gain: 0.6, attack: 0.002 }); p.tone(o, { from: 120, to: 38, t, dur: 0.2, gain: 0.6, attack: 0.002 }); p.hiss(o, { filter: "lowpass", from: 1000, to: 180, t: t + 0.05, dur: 0.5, gain: 0.14 }); },
  shotHit: (p, o, t) => { p.tone(o, { from: 140, to: 50, t, dur: 0.13, gain: 0.35 }); p.hiss(o, { from: 2500, to: 4200, t, dur: 0.09, gain: 0.2 }); },
  // Magia genérica
  zap: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 1200, to: 240, t, dur: 0.3, gain: 0.13 }); p.tone(o, { from: 420, to: 1100, t, dur: 0.28, gain: 0.1 }); p.hiss(o, { from: 2200, to: 800, t, dur: 0.25, gain: 0.1 }); for (let i = 0; i < 4; i++) p.bell(o, { from: rnd(1800, 3600), t: t + 0.05 + i * 0.05, dur: 0.4, gain: 0.04 }); },
  zapHit: (p, o, t) => { p.tone(o, { from: 200, to: 50, t, dur: 0.32, gain: 0.5 }); p.hiss(o, { filter: "lowpass", from: 2400, to: 300, t, dur: 0.35, gain: 0.3 }); p.bell(o, { from: 1400, t, dur: 0.7, gain: 0.07 }); },
  missile: (p, o, t) => { for (let i = 0; i < 3; i++) { const s = t + i * 0.12; p.tone(o, { from: 500, to: 1900, t: s, dur: 0.2, gain: 0.13 }); p.hiss(o, { from: 1500, to: 4500, q: 2, t: s, dur: 0.18, gain: 0.09 }); p.bell(o, { from: 2400 + i * 300, t: s + 0.1, dur: 0.4, gain: 0.04 }); } },
  beam: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 95, to: 115, t, dur: 0.6, gain: 0.13, attack: 0.08 }); p.tone(o, { type: "square", from: 760, to: 1500, t, dur: 0.55, gain: 0.04, attack: 0.1 }); p.pad(o, { freqs: [330, 495], t, dur: 0.6, gain: 0.03, attack: 0.1 }); p.hiss(o, { from: 3000, to: 5200, q: 3, t, dur: 0.55, gain: 0.08, attack: 0.1 }); },
  boom: (p, o, t) => { p.tone(o, { from: 130, to: 30, t, dur: 0.8, gain: 0.7 }); p.hiss(o, { filter: "lowpass", from: 2000, to: 110, t, dur: 0.8, gain: 0.55, attack: 0.004 }); p.crackle(o, { t: t + 0.05, dur: 0.5, count: 8, gain: 0.12 }); },
  nova: (p, o, t) => { p.tone(o, { from: 140, to: 620, t, dur: 0.7, gain: 0.3, attack: 0.18 }); p.hiss(o, { from: 400, to: 3400, q: 0.8, t, dur: 0.7, gain: 0.2, attack: 0.2 }); p.bell(o, { from: 1320, t: t + 0.45, dur: 1.0, gain: 0.1 }); },
  chime: (p, o, t) => { p.bell(o, { from: 1046, t, dur: 1.2, gain: 0.16 }); p.bell(o, { from: 1568, t: t + 0.1, dur: 1.0, gain: 0.1 }); },
  murmur: (p, o, t) => { for (let i = 0; i < 8; i++) { const f = rnd(260, 800); p.hiss(o, { from: f, to: f * rnd(0.8, 1.4), q: rnd(4, 9), t: t + i * 0.15 + rnd(0, 0.08), dur: rnd(0.16, 0.4), gain: 0.15, attack: 0.04 }); } },
  // Elementos
  thunder: (p, o, t) => { p.crackle(o, { t, dur: 0.22, count: 8, gain: 0.3 }); p.tone(o, { type: "sawtooth", from: 2000, to: 100, t, dur: 0.3, gain: 0.2 }); p.hiss(o, { filter: "lowpass", from: 600, to: 70, t: t + 0.08, dur: 1.1, gain: 0.45, attack: 0.05 }); p.tone(o, { from: 70, to: 38, t: t + 0.1, dur: 0.9, gain: 0.35, attack: 0.1 }); },
  electro: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 110, to: 135, t, dur: 0.65, gain: 0.13, attack: 0.05 }); p.tone(o, { type: "square", from: 62, t, dur: 0.65, gain: 0.07, attack: 0.05 }); p.crackle(o, { t, dur: 0.6, count: 12, gain: 0.22 }); p.bell(o, { from: 2400, t, dur: 0.6, gain: 0.04 }); },
  acid: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 5200, to: 3500, t, dur: 0.65, gain: 0.17, attack: 0.03 }); for (let i = 0; i < 6; i++) { const f = rnd(280, 800); p.tone(o, { from: f, to: f * 2.2, t: t + 0.05 + i * 0.09, dur: 0.07, gain: 0.13 }); } p.tone(o, { type: "sawtooth", from: 520, to: 190, t, dur: 0.25, gain: 0.07 }); },
  acidHit: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 6500, to: 3000, t, dur: 0.6, gain: 0.26, attack: 0.005 }); p.tone(o, { from: 230, to: 65, t, dur: 0.12, gain: 0.3 }); for (let i = 0; i < 4; i++) p.tone(o, { from: rnd(300, 700), to: rnd(700, 1400), t: t + 0.08 + i * 0.07, dur: 0.06, gain: 0.1 }); },
  force: (p, o, t) => { p.tone(o, { from: 95, to: 28, t, dur: 0.45, gain: 0.7 }); p.hiss(o, { filter: "lowpass", from: 1800, to: 130, t, dur: 0.4, gain: 0.45, attack: 0.003 }); p.tone(o, { type: "square", from: 420, to: 110, t, dur: 0.15, gain: 0.1 }); p.bell(o, { from: 520, t: t + 0.05, dur: 0.9, gain: 0.07 }); },
  fireball: (p, o, t) => { p.hiss(o, { filter: "lowpass", from: 280, to: 2400, t, dur: 0.55, gain: 0.42, attack: 0.15 }); p.crackle(o, { t, dur: 0.5, count: 10, gain: 0.14 }); p.tone(o, { type: "sawtooth", from: 140, to: 320, t, dur: 0.55, gain: 0.1, attack: 0.25 }); },
  fireballHit: (p, o, t) => { p.tone(o, { from: 120, to: 28, t, dur: 0.9, gain: 0.7 }); p.hiss(o, { filter: "lowpass", from: 2600, to: 120, t, dur: 0.9, gain: 0.55, attack: 0.004 }); p.hiss(o, { from: 1600, to: 700, q: 0.6, t: t + 0.1, dur: 0.7, gain: 0.16 }); p.crackle(o, { t: t + 0.1, dur: 0.7, count: 12, gain: 0.14 }); },
  frostray: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 4200, to: 8000, t, dur: 0.65, gain: 0.18, attack: 0.08 }); [2093, 2637, 3136, 3951, 3136].forEach((f, i) => p.bell(o, { from: f, t: t + i * 0.08, dur: 0.5, gain: 0.07 })); p.crackle(o, { t, dur: 0.55, count: 7, gain: 0.14, from: 5000 }); p.tone(o, { type: "sine", from: 800, to: 2400, t, dur: 0.6, gain: 0.06, attack: 0.2 }); },
  frostHit: (p, o, t) => { for (let i = 0; i < 12; i++) p.tone(o, { from: rnd(1800, 5200), t: t + i * 0.02 + rnd(0, 0.03), dur: 0.22, gain: 0.07 }); p.hiss(o, { filter: "highpass", from: 5200, to: 3000, t, dur: 0.35, gain: 0.26, attack: 0.002 }); p.tone(o, { from: 170, to: 65, t, dur: 0.16, gain: 0.3 }); },
  necro: (p, o, t) => { p.pad(o, { freqs: [110, 130.8, 164.8], t, dur: 1.2, gain: 0.06, attack: 0.4 }); p.hiss(o, { from: 420, to: 190, q: 6, t, dur: 1.0, gain: 0.2, attack: 0.2 }); for (let i = 0; i < 5; i++) p.hiss(o, { from: rnd(1200, 2600), to: 900, q: 9, t: t + i * 0.15, dur: 0.22, gain: 0.08, attack: 0.05 }); p.bell(o, { from: 311, t: t + 0.5, dur: 1.4, gain: 0.07 }); },
  necroHit: (p, o, t) => { p.tone(o, { from: 100, to: 33, t, dur: 0.55, gain: 0.55 }); p.tone(o, { type: "sawtooth", from: 340, to: 85, t, dur: 0.65, gain: 0.12 }); p.hiss(o, { filter: "lowpass", from: 950, to: 140, t, dur: 0.55, gain: 0.25 }); },
  tar: (p, o, t) => { for (let i = 0; i < 7; i++) p.tone(o, { from: rnd(110, 210), to: 52, t: t + i * 0.075, dur: 0.13, gain: 0.3 }); p.hiss(o, { filter: "lowpass", from: 420, to: 140, t, dur: 0.8, gain: 0.3, attack: 0.05 }); },
  bind: (p, o, t) => { for (let i = 0; i < 8; i++) p.bell(o, { from: rnd(2200, 3200), t: t + i * 0.05, dur: 0.2, gain: 0.06 }); p.tone(o, { from: 118, t, dur: 0.7, gain: 0.2, attack: 0.1 }); p.hiss(o, { filter: "highpass", from: 3200, to: 2500, t, dur: 0.4, gain: 0.08 }); p.tone(o, { from: 170, to: 60, t: t + 0.4, dur: 0.2, gain: 0.4 }); },
  seal: (p, o, t) => { p.bell(o, { from: 660, t, dur: 1.2, gain: 0.14 }); p.bell(o, { from: 990, t: t + 0.05, dur: 1.2, gain: 0.1 }); p.tone(o, { from: 150, to: 55, t: t + 0.14, dur: 0.25, gain: 0.55 }); p.crackle(o, { t: t + 0.14, dur: 0.2, count: 5, gain: 0.12 }); },
  hush: (p, o, t) => { p.hiss(o, { from: 2600, to: 180, q: 1, t, dur: 1.1, gain: 0.26, attack: 0.05 }); p.tone(o, { from: 320, to: 55, t, dur: 1.1, gain: 0.16 }); },
  // Cura e proteção
  heal: (p, o, t) => { [523, 659, 784, 988, 1175].forEach((f, i) => p.pluck(o, { from: f, t: t + i * 0.08, dur: 0.9, gain: 0.16 })); p.bell(o, { from: 1568, t: t + 0.4, dur: 1.4, gain: 0.1 }); p.pad(o, { freqs: [523, 659, 784], t: t + 0.1, dur: 1.4, gain: 0.03, attack: 0.5, type: "triangle" }); },
  haste: (p, o, t) => { p.hiss(o, { from: 400, to: 4600, q: 1, t, dur: 0.25, gain: 0.35 }); p.hiss(o, { from: 600, to: 5400, q: 1, t: t + 0.1, dur: 0.22, gain: 0.25 }); p.tone(o, { from: 300, to: 1000, t, dur: 0.22, gain: 0.12 }); p.bell(o, { from: 2093, t: t + 0.2, dur: 0.6, gain: 0.06 }); },
  shield: (p, o, t) => { p.tone(o, { type: "triangle", from: 392, t, dur: 0.9, gain: 0.14 }); p.tone(o, { from: 784, t: t + 0.02, dur: 0.9, gain: 0.1 }); p.hiss(o, { from: 1600, q: 5, t, dur: 0.45, gain: 0.1 }); p.bell(o, { from: 1175, t: t + 0.03, dur: 1.0, gain: 0.09 }); p.tone(o, { from: 140, to: 60, t, dur: 0.2, gain: 0.35 }); },
  wind: (p, o, t) => { p.hiss(o, { from: 280, to: 950, q: 2, t, dur: 1.5, gain: 0.36, attack: 0.45 }); p.hiss(o, { from: 700, to: 1600, q: 2, t: t + 0.1, dur: 1.3, gain: 0.2, attack: 0.5 }); p.tone(o, { type: "triangle", from: 190, to: 310, t, dur: 1.3, gain: 0.05, attack: 0.45 }); },
  arcane: (p, o, t) => { for (let i = 0; i < 7; i++) p.bell(o, { from: rnd(1500, 3800), t: t + i * 0.045, dur: 0.5, gain: 0.05 }); p.tone(o, { from: 300, to: 1200, t, dur: 0.4, gain: 0.08, attack: 0.1 }); p.hiss(o, { from: 1000, to: 5000, q: 1, t, dur: 0.4, gain: 0.08, attack: 0.1 }); },
  trap: (p, o, t) => { p.tone(o, { type: "square", from: 900, to: 280, t, dur: 0.08, gain: 0.3 }); p.hiss(o, { filter: "highpass", from: 2200, to: 1500, t, dur: 0.1, gain: 0.45, attack: 0.002 }); p.tone(o, { from: 210, to: 55, t: t + 0.03, dur: 0.22, gain: 0.45 }); p.bell(o, { from: 1500, t: t + 0.05, dur: 0.4, gain: 0.07 }); },
  // Invocações
  portal: (p, o, t) => { p.pad(o, { freqs: [110, 165, 220], t, dur: 1.5, gain: 0.05, attack: 0.7 }); p.tone(o, { from: 90, to: 360, t, dur: 1.2, gain: 0.25, attack: 0.5 }); p.hiss(o, { from: 600, to: 4200, q: 0.7, t, dur: 1.3, gain: 0.17, attack: 0.6 }); for (let i = 0; i < 6; i++) p.bell(o, { from: rnd(1500, 3500), t: t + 0.5 + i * 0.1, dur: 0.6, gain: 0.05 }); p.tone(o, { from: 140, to: 40, t: t + 1.45, dur: 0.6, gain: 0.5 }); },
  earth: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 52, to: 36, t, dur: 1.2, gain: 0.25, attack: 0.15 }); p.hiss(o, { filter: "lowpass", from: 520, to: 80, t, dur: 1.3, gain: 0.58, attack: 0.1 }); p.crackle(o, { t: t + 0.2, dur: 0.7, count: 10, gain: 0.12, from: 1500 }); p.tone(o, { from: 100, to: 28, t: t + 0.75, dur: 0.6, gain: 0.55 }); },
  fire: (p, o, t) => { p.hiss(o, { filter: "lowpass", from: 600, to: 2800, t, dur: 0.55, gain: 0.46, attack: 0.1 }); p.hiss(o, { from: 1800, to: 900, q: 0.6, t: t + 0.2, dur: 1.0, gain: 0.2 }); p.crackle(o, { t, dur: 1.0, count: 16, gain: 0.14 }); p.tone(o, { from: 90, to: 46, t, dur: 0.7, gain: 0.4 }); },
  ice: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 3500, to: 6800, t, dur: 0.75, gain: 0.2, attack: 0.1 }); [2093, 2637, 3136, 2349, 3951].forEach((f, i) => p.bell(o, { from: f, t: t + i * 0.07, dur: 0.8, gain: 0.07 })); p.tone(o, { from: 120, to: 55, t: t + 0.3, dur: 0.55, gain: 0.3 }); p.crackle(o, { t: t + 0.2, dur: 0.5, count: 8, gain: 0.12, from: 4500 }); },
  shadow: (p, o, t) => { p.pad(o, { freqs: [65.4, 98, 130.8], t, dur: 1.4, gain: 0.06, attack: 0.6 }); p.tone(o, { type: "sine", from: 140, to: 96, t, dur: 1.3, gain: 0.12, attack: 0.5 }); p.hiss(o, { filter: "lowpass", from: 720, to: 190, t, dur: 1.3, gain: 0.26, attack: 0.5 }); p.bell(o, { from: 277, t: t + 0.7, dur: 1.5, gain: 0.07 }); },
  holy: (p, o, t) => { p.pad(o, { freqs: [262, 330, 392, 523], t, dur: 1.7, gain: 0.045, attack: 0.5, type: "triangle" }); p.bell(o, { from: 1046, t: t + 0.3, dur: 1.6, gain: 0.13 }); p.bell(o, { from: 1568, t: t + 0.45, dur: 1.4, gain: 0.08 }); for (let i = 0; i < 5; i++) p.pluck(o, { from: rnd(1200, 2600), t: t + 0.5 + i * 0.1, dur: 0.6, gain: 0.05 }); }
};

/** Toca uma receita (com `delay` em milissegundos). */
export function playSound(name, { delay = 0 } = {}) {
  if (!name || name === "none" || !soundsEnabled()) return;
  const recipe = RECIPES[name], ctx = game.audio?.context, level = volume();
  if (!recipe || !ctx || level <= 0) return;
  try {
    if (ctx.state === "suspended") ctx.resume?.();
    const master = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
    master.gain.value = 0.55 * level; wet.gain.value = 0.28; room.buffer = reverb(ctx);
    master.connect(ctx.destination); master.connect(wet); wet.connect(room); room.connect(ctx.destination);
    recipe(parts(ctx), master, ctx.currentTime + Math.max(0, delay) / 1000 + 0.01);
  } catch (error) { console.warn("Zero | Falha ao tocar o som.", error); }
}
