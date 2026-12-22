/**
 * Sons dos efeitos, sintetizados na hora com Web Audio (sem arquivos): cada nome abaixo é uma receita curta de osciladores e ruído.
 * Usa o contexto de áudio do Foundry e respeita o volume de interface e a opção «Sons dos efeitos» de cada jogador.
 */
import { ZERO_ID } from "../data/zero-data.mjs";

export const SOUND_OPTIONS = [
  ["", "Automático (pela animação)"], ["none", "Sem som"], ["slash", "Golpe de lâmina"], ["arrow", "Flecha"], ["shot", "Tiro"], ["zap", "Orbe mágico"], ["beam", "Raio"],
  ["boom", "Explosão"], ["nova", "Onda de energia"], ["chime", "Brilho (cura/aviso)"], ["murmur", "Murmúrio / vozes"], ["portal", "Portal arcano"], ["earth", "Terra se abrindo"],
  ["fire", "Chamas"], ["ice", "Gelo"], ["shadow", "Sombras"], ["holy", "Coro sagrado"],
  ["thunder", "Descarga elétrica"], ["electro", "Raio elétrico contínuo"], ["acid", "Ácido corroendo"], ["force", "Impacto de força"], ["fireball", "Bola de fogo"],
  ["frostray", "Raio de gelo"], ["necro", "Energia necrótica"], ["tar", "Breu viscoso"], ["bind", "Correntes mágicas"], ["seal", "Selo arcano"], ["hush", "Silêncio"],
  ["heal", "Cura"], ["haste", "Velocidade"], ["shield", "Proteção"], ["wind", "Vento"], ["arcane", "Brilho arcano"], ["trap", "Armadilha"]
];

export const soundsEnabled = () => { try { return game.settings.get(ZERO_ID, "animationSounds") !== false; } catch { return true; } };
const volume = () => { try { return Math.min(1, Math.max(0, Number(game.settings.get("core", "globalInterfaceVolume")) || 0)); } catch { return 0.5; } };

let noiseBuffer = null;
function noise(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/** Peças básicas: todas retornam o instante em que acabam. `t` é o início (segundos no relógio do contexto). */
const parts = ctx => ({
  tone(out, { type = "sine", from = 440, to = from, t = 0, dur = 0.3, gain = 0.3, attack = 0.005 }) {
    const osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + attack); amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(out); osc.start(t); osc.stop(t + dur + 0.05);
    return t + dur;
  },
  hiss(out, { filter = "bandpass", from = 1000, to = from, q = 1, t = 0, dur = 0.3, gain = 0.3, attack = 0.01 }) {
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), amp = ctx.createGain();
    src.buffer = noise(ctx); src.loop = true;
    flt.type = filter; flt.Q.value = q; flt.frequency.setValueAtTime(from, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    amp.gain.setValueAtTime(0.0001, t); amp.gain.exponentialRampToValueAtTime(gain, t + attack); amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(amp).connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
    return t + dur;
  }
});

const RECIPES = {
  slash: (p, o, t) => { p.hiss(o, { from: 500, to: 3500, q: 1.2, t, dur: 0.22, gain: 0.35 }); p.tone(o, { type: "triangle", from: 1800, to: 900, t: t + 0.2, dur: 0.12, gain: 0.08 }); },
  slashHit: (p, o, t) => { p.tone(o, { from: 170, to: 60, t, dur: 0.16, gain: 0.45 }); p.hiss(o, { filter: "highpass", from: 3000, to: 3000, t, dur: 0.08, gain: 0.25 }); },
  arrow: (p, o, t) => { p.tone(o, { type: "triangle", from: 260, to: 150, t, dur: 0.22, gain: 0.3 }); p.tone(o, { type: "sine", from: 520, to: 300, t, dur: 0.18, gain: 0.12 }); p.hiss(o, { from: 1200, to: 2500, q: 2, t: t + 0.04, dur: 0.3, gain: 0.12 }); },
  arrowHit: (p, o, t) => { p.tone(o, { from: 220, to: 90, t, dur: 0.1, gain: 0.4 }); p.tone(o, { type: "triangle", from: 700, to: 500, t, dur: 0.18, gain: 0.08 }); },
  shot: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 1500, to: 800, t, dur: 0.14, gain: 0.55, attack: 0.002 }); p.tone(o, { from: 120, to: 40, t, dur: 0.18, gain: 0.55, attack: 0.002 }); p.hiss(o, { filter: "lowpass", from: 900, to: 200, t: t + 0.05, dur: 0.4, gain: 0.12 }); },
  shotHit: (p, o, t) => { p.tone(o, { from: 140, to: 55, t, dur: 0.12, gain: 0.35 }); p.hiss(o, { from: 2500, to: 4000, t, dur: 0.09, gain: 0.2 }); },
  zap: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 1100, to: 220, t, dur: 0.28, gain: 0.18 }); p.tone(o, { type: "sine", from: 440, to: 880, t, dur: 0.25, gain: 0.12 }); p.hiss(o, { from: 2000, to: 800, t, dur: 0.25, gain: 0.1 }); },
  zapHit: (p, o, t) => { p.tone(o, { from: 200, to: 50, t, dur: 0.3, gain: 0.5 }); p.hiss(o, { filter: "lowpass", from: 2200, to: 300, t, dur: 0.35, gain: 0.3 }); },
  beam: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 90, to: 110, t, dur: 0.55, gain: 0.16, attack: 0.08 }); p.tone(o, { type: "square", from: 800, to: 1400, t, dur: 0.5, gain: 0.05, attack: 0.1 }); p.hiss(o, { from: 3000, to: 5000, q: 3, t, dur: 0.5, gain: 0.1, attack: 0.1 }); },
  boom: (p, o, t) => { p.tone(o, { from: 130, to: 32, t, dur: 0.7, gain: 0.65 }); p.hiss(o, { filter: "lowpass", from: 1800, to: 120, t, dur: 0.7, gain: 0.5, attack: 0.004 }); p.hiss(o, { filter: "highpass", from: 4000, to: 2500, t, dur: 0.2, gain: 0.15 }); },
  nova: (p, o, t) => { p.tone(o, { type: "sine", from: 140, to: 560, t, dur: 0.6, gain: 0.35, attack: 0.15 }); p.hiss(o, { from: 400, to: 3000, q: 0.8, t, dur: 0.65, gain: 0.2, attack: 0.2 }); },
  chime: (p, o, t) => { p.tone(o, { from: 880, t, dur: 0.9, gain: 0.22 }); p.tone(o, { from: 1320, t: t + 0.08, dur: 0.9, gain: 0.16 }); p.tone(o, { from: 1760, t: t + 0.16, dur: 1.0, gain: 0.1 }); },
  murmur: (p, o, t) => {
    // vozes ao longe: ruído filtrado em faixas de voz, com a "fala" subindo e descendo
    for (let i = 0; i < 7; i++) {
      const start = t + i * 0.16 + Math.random() * 0.08, f = 280 + Math.random() * 520;
      p.hiss(o, { from: f, to: f * (0.8 + Math.random() * 0.5), q: 4 + Math.random() * 4, t: start, dur: 0.18 + Math.random() * 0.22, gain: 0.16, attack: 0.04 });
    }
  },
  portal: (p, o, t) => { p.tone(o, { type: "sine", from: 90, to: 360, t, dur: 1.1, gain: 0.3, attack: 0.4 }); p.tone(o, { type: "triangle", from: 540, to: 1080, t: t + 0.3, dur: 0.9, gain: 0.12, attack: 0.3 }); p.hiss(o, { from: 600, to: 4000, q: 0.7, t, dur: 1.2, gain: 0.18, attack: 0.5 }); p.tone(o, { from: 1320, t: t + 1.0, dur: 0.8, gain: 0.14 }); },
  earth: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 55, to: 38, t, dur: 1.1, gain: 0.25, attack: 0.15 }); p.hiss(o, { filter: "lowpass", from: 500, to: 90, t, dur: 1.2, gain: 0.55, attack: 0.1 }); p.tone(o, { from: 100, to: 30, t: t + 0.7, dur: 0.5, gain: 0.5 }); p.hiss(o, { filter: "highpass", from: 2500, to: 1500, t: t + 0.7, dur: 0.4, gain: 0.12 }); },
  fire: (p, o, t) => { p.hiss(o, { filter: "lowpass", from: 600, to: 2600, t, dur: 0.5, gain: 0.45, attack: 0.1 }); p.hiss(o, { from: 1800, to: 900, q: 0.6, t: t + 0.2, dur: 0.9, gain: 0.2 }); p.tone(o, { from: 95, to: 50, t, dur: 0.6, gain: 0.35 }); },
  shadow: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 70, to: 48, t, dur: 1.2, gain: 0.2, attack: 0.5 }); p.tone(o, { type: "sine", from: 140, to: 96, t, dur: 1.2, gain: 0.12, attack: 0.5 }); p.hiss(o, { filter: "lowpass", from: 700, to: 200, t, dur: 1.2, gain: 0.25, attack: 0.5 }); },
  ice: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 3500, to: 6500, t, dur: 0.7, gain: 0.2, attack: 0.1 }); for (const [i, f] of [[0, 2093], [1, 2637], [2, 3136], [3, 2349]]) p.tone(o, { from: f, t: t + i * 0.07, dur: 0.7, gain: 0.08 }); p.tone(o, { from: 110, to: 60, t: t + 0.3, dur: 0.5, gain: 0.3 }); },
  thunder: (p, o, t) => { for (let i = 0; i < 6; i++) p.hiss(o, { filter: "highpass", from: 2500 + Math.random() * 3000, to: 1500, t: t + i * 0.035 + Math.random() * 0.02, dur: 0.05, gain: 0.28, attack: 0.002 }); p.tone(o, { type: "sawtooth", from: 1800, to: 120, t, dur: 0.3, gain: 0.18 }); p.tone(o, { from: 80, to: 40, t: t + 0.05, dur: 0.45, gain: 0.25 }); },
  electro: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 110, to: 130, t, dur: 0.6, gain: 0.14, attack: 0.06 }); p.tone(o, { type: "square", from: 60, to: 60, t, dur: 0.6, gain: 0.08, attack: 0.06 }); for (let i = 0; i < 9; i++) p.hiss(o, { filter: "highpass", from: 3000, to: 2000, t: t + i * 0.06 + Math.random() * 0.03, dur: 0.04, gain: 0.2, attack: 0.002 }); },
  acid: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 5000, to: 3500, t, dur: 0.6, gain: 0.16, attack: 0.03 }); for (let i = 0; i < 5; i++) { const f = 300 + Math.random() * 500; p.tone(o, { from: f, to: f * 2, t: t + 0.05 + i * 0.09, dur: 0.07, gain: 0.12 }); } p.tone(o, { type: "sawtooth", from: 500, to: 200, t, dur: 0.25, gain: 0.08 }); },
  acidHit: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 6000, to: 3000, t, dur: 0.5, gain: 0.25, attack: 0.005 }); p.tone(o, { from: 220, to: 70, t, dur: 0.12, gain: 0.3 }); },
  force: (p, o, t) => { p.tone(o, { from: 90, to: 30, t, dur: 0.35, gain: 0.6 }); p.hiss(o, { filter: "lowpass", from: 1500, to: 150, t, dur: 0.3, gain: 0.4, attack: 0.003 }); p.tone(o, { type: "square", from: 400, to: 120, t, dur: 0.15, gain: 0.1 }); },
  fireball: (p, o, t) => { p.hiss(o, { filter: "lowpass", from: 300, to: 2200, t, dur: 0.5, gain: 0.4, attack: 0.15 }); for (let i = 0; i < 8; i++) p.hiss(o, { filter: "highpass", from: 3000, to: 2000, t: t + i * 0.06 + Math.random() * 0.03, dur: 0.04, gain: 0.12, attack: 0.002 }); p.tone(o, { type: "sawtooth", from: 150, to: 300, t, dur: 0.5, gain: 0.1, attack: 0.2 }); },
  fireballHit: (p, o, t) => { p.tone(o, { from: 120, to: 30, t, dur: 0.7, gain: 0.6 }); p.hiss(o, { filter: "lowpass", from: 2400, to: 150, t, dur: 0.8, gain: 0.5, attack: 0.004 }); p.hiss(o, { from: 1500, to: 700, q: 0.6, t: t + 0.1, dur: 0.6, gain: 0.15 }); },
  frostray: (p, o, t) => { p.hiss(o, { filter: "highpass", from: 4000, to: 7500, t, dur: 0.6, gain: 0.2, attack: 0.08 }); for (const [i, f] of [[0, 2093], [1, 2637], [2, 3136], [3, 3951], [4, 3136]]) p.tone(o, { from: f, t: t + i * 0.08, dur: 0.35, gain: 0.07 }); for (let i = 0; i < 6; i++) p.hiss(o, { filter: "highpass", from: 5000, to: 4000, t: t + i * 0.08, dur: 0.03, gain: 0.18, attack: 0.002 }); },
  frostHit: (p, o, t) => { for (let i = 0; i < 9; i++) p.tone(o, { from: 1800 + Math.random() * 3500, t: t + i * 0.02 + Math.random() * 0.03, dur: 0.18, gain: 0.07 }); p.hiss(o, { filter: "highpass", from: 5000, to: 3000, t, dur: 0.3, gain: 0.25, attack: 0.002 }); p.tone(o, { from: 160, to: 70, t, dur: 0.15, gain: 0.3 }); },
  necro: (p, o, t) => { p.tone(o, { type: "sawtooth", from: 220, to: 110, t, dur: 0.9, gain: 0.14, attack: 0.3 }); p.hiss(o, { from: 400, to: 200, q: 6, t, dur: 0.9, gain: 0.2, attack: 0.2 }); for (let i = 0; i < 4; i++) p.hiss(o, { from: 1200 + Math.random() * 1300, to: 900, q: 8, t: t + i * 0.16, dur: 0.2, gain: 0.08, attack: 0.05 }); },
  necroHit: (p, o, t) => { p.tone(o, { from: 100, to: 35, t, dur: 0.5, gain: 0.5 }); p.tone(o, { type: "sawtooth", from: 330, to: 90, t, dur: 0.6, gain: 0.12 }); p.hiss(o, { filter: "lowpass", from: 900, to: 150, t, dur: 0.5, gain: 0.25 }); },
  tar: (p, o, t) => { for (let i = 0; i < 6; i++) p.tone(o, { from: 120 + Math.random() * 80, to: 55, t: t + i * 0.08, dur: 0.12, gain: 0.3 }); p.hiss(o, { filter: "lowpass", from: 400, to: 150, t, dur: 0.7, gain: 0.3, attack: 0.05 }); },
  bind: (p, o, t) => { for (let i = 0; i < 7; i++) p.tone(o, { type: "triangle", from: 2500 + Math.random() * 600, to: 1800, t: t + i * 0.05, dur: 0.06, gain: 0.09 }); p.tone(o, { from: 120, t, dur: 0.6, gain: 0.2, attack: 0.1 }); p.hiss(o, { filter: "highpass", from: 3000, to: 2500, t, dur: 0.35, gain: 0.08 }); },
  seal: (p, o, t) => { p.tone(o, { type: "triangle", from: 660, t, dur: 0.6, gain: 0.14 }); p.tone(o, { type: "triangle", from: 990, t: t + 0.04, dur: 0.6, gain: 0.1 }); p.tone(o, { from: 150, to: 60, t: t + 0.12, dur: 0.2, gain: 0.5 }); p.hiss(o, { from: 2500, to: 1500, q: 3, t: t + 0.12, dur: 0.15, gain: 0.12 }); },
  hush: (p, o, t) => { p.hiss(o, { from: 2500, to: 200, q: 1, t, dur: 1.0, gain: 0.25, attack: 0.05 }); p.tone(o, { from: 300, to: 60, t, dur: 1.0, gain: 0.15 }); },
  heal: (p, o, t) => { [523, 659, 784, 1047].forEach((f, i) => p.tone(o, { type: "triangle", from: f, t: t + i * 0.09, dur: 0.55, gain: 0.12 })); p.tone(o, { from: 1568, t: t + 0.36, dur: 0.8, gain: 0.07 }); },
  haste: (p, o, t) => { p.hiss(o, { from: 400, to: 4000, q: 1, t, dur: 0.25, gain: 0.35 }); p.hiss(o, { from: 600, to: 5000, q: 1, t: t + 0.1, dur: 0.22, gain: 0.25 }); p.tone(o, { from: 300, to: 900, t, dur: 0.2, gain: 0.12 }); },
  shield: (p, o, t) => { p.tone(o, { type: "triangle", from: 440, t, dur: 0.7, gain: 0.15 }); p.tone(o, { from: 880, t: t + 0.02, dur: 0.7, gain: 0.1 }); p.hiss(o, { from: 1500, to: 1500, q: 5, t, dur: 0.4, gain: 0.1 }); p.tone(o, { type: "square", from: 1760, to: 1700, t, dur: 0.25, gain: 0.04 }); },
  wind: (p, o, t) => { p.hiss(o, { from: 300, to: 900, q: 2, t, dur: 1.4, gain: 0.35, attack: 0.4 }); p.hiss(o, { from: 700, to: 1500, q: 2, t: t + 0.1, dur: 1.2, gain: 0.2, attack: 0.5 }); p.tone(o, { type: "triangle", from: 200, to: 300, t, dur: 1.2, gain: 0.05, attack: 0.4 }); },
  arcane: (p, o, t) => { for (let i = 0; i < 6; i++) p.tone(o, { from: 1500 + Math.random() * 2000, t: t + i * 0.045, dur: 0.25, gain: 0.07 }); p.tone(o, { from: 880, t: t + 0.1, dur: 0.6, gain: 0.1 }); },
  trap: (p, o, t) => { p.tone(o, { type: "square", from: 900, to: 300, t, dur: 0.08, gain: 0.3 }); p.hiss(o, { filter: "highpass", from: 2000, to: 1500, t, dur: 0.1, gain: 0.4, attack: 0.002 }); p.tone(o, { from: 200, to: 60, t: t + 0.03, dur: 0.2, gain: 0.4 }); },
  holy: (p, o, t) => { for (const [i, f] of [[0, 392], [1, 494], [2, 587], [3, 784]]) p.tone(o, { type: "triangle", from: f, t: t + i * 0.06, dur: 1.3, gain: 0.1, attack: 0.25 }); p.tone(o, { from: 1568, t: t + 0.4, dur: 1.0, gain: 0.07 }); }
};

/** Toca uma receita (com `delay` em milissegundos). */
export function playSound(name, { delay = 0 } = {}) {
  if (!name || name === "none" || !soundsEnabled()) return;
  const recipe = RECIPES[name], ctx = game.audio?.context;
  const level = volume();
  if (!recipe || !ctx || level <= 0) return;
  try {
    if (ctx.state === "suspended") ctx.resume?.();
    const master = ctx.createGain();
    master.gain.value = 0.55 * level;
    master.connect(ctx.destination);
    recipe(parts(ctx), master, ctx.currentTime + Math.max(0, delay) / 1000 + 0.01);
  } catch (error) { console.warn("Zero | Falha ao tocar o som.", error); }
}
