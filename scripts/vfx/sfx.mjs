/**
 * Receitas dos efeitos sonoros (síntese por amostras, ver dsp.mjs). O objetivo é o timbre de efeitos gravados: um estalo seco no começo,
 * um corpo grave que dá peso e um brilho agudo que some rápido; elementos (raio, gelo, fogo, ácido) feitos de ruído filtrado, estalos e
 * ressonâncias, sem notas que sobem. Cada receita devolve um Float32Array (mono) e é chamada de novo a cada vez (pequena variação natural).
 */
import { TAU, rnd, zeros, noise, sine, saw, lp, hp, bp, envAD, envBell, gain, am, wobble, softclip, mix, modal, click, pluckString, crackles, normalize, widen } from "./dsp.mjs";

const thump = (sr, f0, f1, dur, tau) => envAD(sine(sr, dur, f0, f1), sr, 0.002, tau);
const burst = (sr, dur, filter, fc, tau, q) => envAD(filter(noise(sr, dur), sr, fc, q), sr, 0.001, tau);
const whoosh = (sr, dur, f0, f1, q = 1.2) => envBell(bp(noise(sr, dur), sr, u => f0 * (f1 / f0) ** u, q), 0.4, 1.5);
/** Brilho com «coro»: dois parciais quase iguais batem entre si e dão o cintilar das pedras mágicas. */
const ping = (sr, f, decay = 0.2, g = 1) => gain(modal(sr, decay * 5, [[f, 1, decay], [f * 1.006, 0.6, decay * 0.9], [f * 2.41, 0.2, decay * 0.45]]), g);
const pings = (sr, out, count, fLow, fHigh, spread, g = 0.12, decay = [0.08, 0.3]) => { for (let i = 0; i < count; i++) mix(out, ping(sr, rnd(fLow, fHigh), rnd(decay[0], decay[1])), sr, rnd(0, spread), g * rnd(0.5, 1)); return out; };
const shuffled = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);

export const RECIPES = {
  /* ---- armas ---- */
  slash: sr => { const o = zeros(sr, 1.0); mix(o, burst(sr, 0.08, lp, 1300, 0.03), sr, 0, 0.18); mix(o, envBell(bp(noise(sr, 0.28), sr, u => 700 + 3000 * Math.sin(Math.PI * u), 0.9), 0.42, 1.4), sr, 0, 0.95); mix(o, burst(sr, 0.2, hp, 5200, 0.05), sr, 0.11, 0.3); mix(o, modal(sr, 0.9, [[3100, 0.5, 0.45], [4700, 0.4, 0.32], [6900, 0.3, 0.22], [9400, 0.18, 0.15]]), sr, 0.12, 0.2); return o; },
  slashHit: sr => { const o = zeros(sr, 0.9); mix(o, thump(sr, 165, 58, 0.34, 0.11), sr, 0, 0.9); mix(o, thump(sr, 72, 42, 0.5, 0.16), sr, 0, 0.35); mix(o, envAD(bp(noise(sr, 0.2), sr, 1300, 0.8), sr, 0.001, 0.05), sr, 0, 0.55); mix(o, envAD(lp(noise(sr, 0.14), sr, 700), sr, 0.002, 0.045), sr, 0.01, 0.4); mix(o, modal(sr, 0.6, [[1250, 0.5, 0.2], [2150, 0.35, 0.14], [3600, 0.2, 0.1], [5400, 0.12, 0.07]]), sr, 0, 0.14); mix(o, click(sr, 3, 3500), sr, 0, 0.9); return softclip(o, 1.4); },
  arrow: sr => { const o = zeros(sr, 1.0), t = 0.1; mix(o, am(envBell(bp(noise(sr, 0.12), sr, 650, 6), 0.7, 1), sr, 38, 0.8), sr, 0, 0.14); mix(o, lp(pluckString(sr, 0.5, rnd(105, 135), 0.5), sr, 1300), sr, t, 1.0); mix(o, thump(sr, 95, 68, 0.2, 0.06), sr, t, 0.55); mix(o, click(sr, 2, 2600), sr, t, 0.5); mix(o, whoosh(sr, 0.4, 1700, 3900, 1.5), sr, t + 0.05, 0.18); mix(o, envBell(bp(noise(sr, 0.4), sr, u => 3300 + 700 * Math.sin(TAU * u), 12), 0.4, 1), sr, t + 0.05, 0.1); return o; },
  arrowHit: sr => { const o = zeros(sr, 0.5); mix(o, thump(sr, 200, 80, 0.18, 0.045), sr, 0, 0.95); mix(o, click(sr, 3, 2300), sr, 0, 0.7); mix(o, modal(sr, 0.4, [[520, 0.5, 0.08], [910, 0.3, 0.06], [1500, 0.15, 0.04]]), sr, 0, 0.16); mix(o, envAD(bp(noise(sr, 0.12), sr, 1800, 2), sr, 0.001, 0.04), sr, 0.01, 0.35); return o; },
  shot: sr => { const o = zeros(sr, 1.0); mix(o, click(sr, 8, 1500), sr, 0, 1.0); mix(o, burst(sr, 0.14, hp, 1200, 0.035), sr, 0, 0.8); mix(o, thump(sr, 88, 34, 0.4, 0.13), sr, 0, 1.0); mix(o, burst(sr, 0.7, lp, 750, 0.2), sr, 0.02, 0.45); mix(o, crackles(sr, 0.5, 14, 1800, 0.5), sr, 0.08, 0.2); return softclip(o, 1.6); },
  shotHit: sr => { const o = zeros(sr, 0.4); mix(o, thump(sr, 150, 60, 0.16, 0.045), sr, 0, 0.7); mix(o, click(sr, 3, 3000), sr, 0, 0.6); mix(o, burst(sr, 0.1, bp, 3000, 0.03, 1.2), sr, 0, 0.4); return o; },
  /* ---- magia genérica ---- */
  zap: sr => { const o = zeros(sr, 0.7); mix(o, whoosh(sr, 0.45, 900, 3200, 1.0), sr, 0, 0.55); mix(o, crackles(sr, 0.4, 38, 3500, 0.8), sr, 0.02, 0.5); pings(sr, o, 4, 2500, 6000, 0.35, 0.12); return o; },
  zapHit: sr => { const o = zeros(sr, 0.7); mix(o, click(sr, 5, 3000), sr, 0, 1.0); mix(o, am(burst(sr, 0.3, hp, 3500, 0.1), sr, 85, 0.8), sr, 0.004, 0.6); mix(o, thump(sr, 125, 50, 0.3, 0.09), sr, 0, 0.7); return softclip(o, 1.3); },
  missile: sr => { const o = zeros(sr, 0.9); for (let i = 0; i < 3; i++) { const at = i * 0.12 + rnd(0, 0.02); mix(o, whoosh(sr, 0.22, 1600, 5200, 1.4), sr, at, 0.5); mix(o, ping(sr, rnd(3500, 5500), 0.12), sr, at + 0.12, 0.12); } return o; },
  beam: sr => { const o = zeros(sr, 0.8); mix(o, envBell(lp(saw(sr, 0.8, 110), sr, 900), 0.2, 0.8), sr, 0, 0.3); mix(o, envBell(am(hp(noise(sr, 0.8), sr, 3000), sr, 45, 0.7), 0.25, 0.9), sr, 0, 0.35); mix(o, crackles(sr, 0.7, 30, 3500, 0.7), sr, 0.05, 0.3); return o; },
  boom: sr => { const o = zeros(sr, 1.5); mix(o, thump(sr, 112, 28, 1.0, 0.36), sr, 0, 1.0); mix(o, burst(sr, 1.0, lp, 2200, 0.28), sr, 0, 0.7); mix(o, burst(sr, 0.35, hp, 3000, 0.06), sr, 0, 0.3); mix(o, crackles(sr, 0.8, 18, 1800, 0.6), sr, 0.12, 0.25); return softclip(o, 1.5); },
  nova: sr => { const o = zeros(sr, 1.2); mix(o, envBell(lp(noise(sr, 0.7), sr, u => 300 + 2500 * u), 0.8, 1.2), sr, 0, 0.6); mix(o, thump(sr, 92, 40, 0.5, 0.14), sr, 0.45, 0.8); mix(o, modal(sr, 0.9, [[1320, 0.3, 0.6], [3640, 0.15, 0.3]]), sr, 0.45, 0.12); return o; },
  chime: sr => { const o = zeros(sr, 1.6); mix(o, modal(sr, 1.4, [[1046, 1, 1.0], [2886, 0.5, 0.6], [5648, 0.3, 0.4], [9340, 0.16, 0.25]]), sr, 0, 0.22); mix(o, modal(sr, 1.2, [[1568, 1, 0.8], [4328, 0.4, 0.5]]), sr, 0.1, 0.13); return o; },
  murmur: sr => { const o = zeros(sr, 1.7); for (let i = 0; i < 10; i++) mix(o, envBell(bp(noise(sr, rnd(0.18, 0.4)), sr, rnd(260, 820), rnd(5, 9)), 0.4, 1.2), sr, i * 0.14 + rnd(0, 0.08), 0.5); mix(o, envBell(lp(noise(sr, 1.5), sr, 500), 0.5, 1), sr, 0, 0.08); return o; },
  /* ---- elementos ---- */
  thunder: sr => {
    const o = zeros(sr, 3.0);
    mix(o, click(sr, 4, 2500), sr, 0, 1.0); mix(o, burst(sr, 0.07, hp, 3500, 0.016), sr, 0, 0.9);
    mix(o, envAD(am(hp(noise(sr, 0.25), sr, 3000), sr, rnd(80, 110), 0.85), sr, 0.001, 0.09), sr, 0.004, 0.55);
    mix(o, envAD(lp(saw(sr, 0.12, 118), sr, 1800), sr, 0.002, 0.05), sr, 0.002, 0.35);
    mix(o, envAD(wobble(lp(noise(sr, 2.6), sr, u => 700 - 450 * u), sr, 2.5, 0.75), sr, 0.15, 0.9), sr, 0.06, 0.95);
    mix(o, thump(sr, 56, 36, 2.0, 0.7), sr, 0.08, 0.55); mix(o, thump(sr, 48, 30, 1.6, 0.6), sr, 0, 0.5);
    mix(o, click(sr, 5, 2200), sr, 0.34, 0.3); mix(o, burst(sr, 0.4, hp, 2600, 0.1), sr, 0.34, 0.25);
    mix(o, envAD(wobble(lp(noise(sr, 1.8), sr, 320), sr, 3.2, 0.8), sr, 0.4, 0.7), sr, 0.55, 0.5);
    return softclip(o, 1.4);
  },
  electro: sr => { const o = zeros(sr, 0.9); mix(o, crackles(sr, 0.85, 36, 3200, 0.9), sr, 0, 0.8); mix(o, envBell(am(hp(noise(sr, 0.85), sr, 2500), sr, 100, 0.8), 0.2, 0.8), sr, 0, 0.4); mix(o, envBell(lp(saw(sr, 0.85, 60), sr, 500), 0.2, 0.7), sr, 0, 0.3); return o; },
  acid: sr => { const o = zeros(sr, 0.9); mix(o, envBell(am(hp(noise(sr, 0.8), sr, 4500), sr, 22, 0.9), 0.25, 1), sr, 0, 0.35); for (let i = 0; i < 7; i++) { const f = rnd(250, 520); mix(o, envAD(sine(sr, 0.07, f, f * 1.7), sr, 0.002, 0.025), sr, rnd(0, 0.65), 0.3); } mix(o, burst(sr, 0.2, hp, 3000, 0.06), sr, 0, 0.25); return o; },
  acidHit: sr => { const o = zeros(sr, 0.9); mix(o, burst(sr, 0.13, bp, 2200, 0.035, 1.1), sr, 0, 0.9); mix(o, thump(sr, 190, 70, 0.12, 0.035), sr, 0, 0.45); mix(o, envBell(am(hp(noise(sr, 0.6), sr, 4800), sr, 25, 0.9), 0.1, 1.2), sr, 0.03, 0.3); for (let i = 0; i < 5; i++) mix(o, envAD(sine(sr, 0.06, rnd(300, 600), rnd(700, 1100)), sr, 0.002, 0.02), sr, rnd(0.05, 0.5), 0.25); return o; },
  force: sr => { const o = zeros(sr, 0.9); mix(o, thump(sr, 100, 32, 0.45, 0.12), sr, 0, 1.0); mix(o, burst(sr, 0.3, lp, 1500, 0.08), sr, 0, 0.7); mix(o, click(sr, 3, 1800), sr, 0, 0.6); mix(o, modal(sr, 0.6, [[420, 0.4, 0.25], [880, 0.2, 0.15]]), sr, 0.01, 0.12); return softclip(o, 1.4); },
  fireball: sr => { const o = zeros(sr, 0.9); mix(o, envBell(lp(noise(sr, 0.75), sr, u => 300 + 2200 * u), 0.8, 1.5), sr, 0, 0.6); mix(o, crackles(sr, 0.6, 30, 2800, 0.8), sr, 0.02, 0.4); mix(o, thump(sr, 80, 60, 0.4, 0.2), sr, 0.1, 0.25); return o; },
  fireballHit: sr => { const o = zeros(sr, 1.8); mix(o, thump(sr, 118, 28, 1.0, 0.34), sr, 0, 1.0); mix(o, burst(sr, 1.0, lp, 2600, 0.3), sr, 0, 0.7); mix(o, envAD(wobble(lp(noise(sr, 1.3), sr, 650), sr, 3, 0.6), sr, 0.05, 0.5), sr, 0.05, 0.5); mix(o, crackles(sr, 1.1, 30, 2000, 0.6), sr, 0.15, 0.35); mix(o, click(sr, 5, 2000), sr, 0, 0.7); return softclip(o, 1.5); },
  fire: sr => { const o = zeros(sr, 1.8); mix(o, envBell(wobble(lp(noise(sr, 1.6), sr, 750), sr, 3, 0.55), 0.3, 1), sr, 0, 0.65); mix(o, crackles(sr, 1.5, 28, 2200, 0.7), sr, 0.05, 0.45); mix(o, whoosh(sr, 0.6, 500, 1900, 0.8), sr, 0, 0.35); mix(o, thump(sr, 80, 45, 0.5, 0.2), sr, 0, 0.35); return o; },
  ice: sr => { const o = zeros(sr, 1.3); mix(o, crackles(sr, 1.0, 20, 4200, 0.9), sr, 0, 0.7); pings(sr, o, 11, 2200, 7500, 0.8, 0.13, [0.1, 0.35]); mix(o, envBell(hp(noise(sr, 1.1), sr, 5200), 0.3, 1.2), sr, 0, 0.12); mix(o, burst(sr, 0.13, lp, 900, 0.035), sr, 0.15, 0.5); mix(o, thump(sr, 150, 60, 0.2, 0.05), sr, 0.15, 0.35); return o; },
  frostray: sr => { const o = zeros(sr, 1.1); mix(o, envBell(am(hp(noise(sr, 0.9), sr, 4500), sr, 28, 0.6), 0.35, 1), sr, 0, 0.3); mix(o, crackles(sr, 0.85, 28, 5200, 0.8), sr, 0, 0.6); pings(sr, o, 5, 3000, 6500, 0.55, 0.12, [0.15, 0.4]); return o; },
  frostHit: sr => { const o = zeros(sr, 1.1); mix(o, burst(sr, 0.3, hp, 2800, 0.07), sr, 0, 0.9); pings(sr, o, 16, 2000, 7500, 0.28, 0.14, [0.08, 0.3]); mix(o, burst(sr, 0.14, lp, 900, 0.035), sr, 0, 0.7); mix(o, thump(sr, 165, 70, 0.18, 0.045), sr, 0, 0.45); mix(o, click(sr, 3, 4000), sr, 0, 0.7); return o; },
  necro: sr => { const o = zeros(sr, 1.6); const drone = zeros(sr, 1.4); mix(drone, saw(sr, 1.4, 55), sr, 0, 0.5); mix(drone, saw(sr, 1.4, 58.4), sr, 0, 0.5); mix(o, envBell(lp(drone, sr, 420), 0.5, 1), sr, 0, 0.55); for (let i = 0; i < 5; i++) mix(o, envBell(am(bp(noise(sr, 0.3), sr, rnd(1200, 2600), 8), sr, 14, 0.5), 0.4, 1), sr, i * 0.17, 0.2); mix(o, modal(sr, 1.2, [[233, 0.5, 1.2], [367, 0.3, 1.0], [511, 0.2, 0.8]]), sr, 0.45, 0.1); return o; },
  necroHit: sr => { const o = zeros(sr, 0.9); mix(o, thump(sr, 100, 33, 0.6, 0.18), sr, 0, 0.85); mix(o, envAD(lp(noise(sr, 0.6), sr, 900), sr, 0.005, 0.15), sr, 0, 0.4); mix(o, modal(sr, 0.8, [[233, 0.5, 0.5]]), sr, 0, 0.1); return o; },
  tar: sr => { const o = zeros(sr, 1.0); mix(o, envBell(lp(noise(sr, 0.9), sr, 420), 0.3, 1), sr, 0, 0.3); for (let i = 0; i < 8; i++) { const at = i * 0.075 + rnd(0, 0.02); mix(o, thump(sr, rnd(110, 200), 50, 0.14, 0.035), sr, at, 0.6); mix(o, burst(sr, 0.1, lp, 520, 0.03), sr, at, 0.45); } return o; },
  bind: sr => { const o = zeros(sr, 1.2); for (let i = 0; i < 13; i++) { const at = rnd(0, 0.55); mix(o, modal(sr, 0.3, [[rnd(1800, 4200), 1, rnd(0.04, 0.1)], [rnd(5000, 8000), 0.4, 0.05]]), sr, at, 0.2); mix(o, click(sr, 2, 3500), sr, at, 0.3); } mix(o, thump(sr, 170, 58, 0.3, 0.07), sr, 0.6, 0.9); mix(o, modal(sr, 0.6, [[1100, 0.5, 0.3], [2200, 0.3, 0.2]]), sr, 0.6, 0.14); mix(o, click(sr, 3, 2500), sr, 0.6, 0.7); return o; },
  seal: sr => { const o = zeros(sr, 1.3); mix(o, thump(sr, 115, 48, 0.4, 0.1), sr, 0, 0.95); mix(o, click(sr, 3, 2500), sr, 0, 0.7); mix(o, modal(sr, 1.0, [[900, 0.4, 0.9], [1530, 0.3, 0.7], [2400, 0.2, 0.5], [3700, 0.1, 0.3]]), sr, 0.02, 0.18); mix(o, envBell(am(hp(noise(sr, 0.7), sr, 6000), sr, 18, 0.7), 0.3, 1), sr, 0.05, 0.1); return o; },
  hush: sr => { const o = zeros(sr, 1.3); mix(o, envBell(bp(noise(sr, 1.1), sr, u => 3200 * 0.06 ** u, 1.0), 0.15, 1.2), sr, 0, 0.55); mix(o, envAD(sine(sr, 1.0, 150, 60), sr, 0.05, 0.4), sr, 0, 0.2); return o; },
  /* ---- cura e proteção ---- */
  heal: sr => { const o = zeros(sr, 2.4); shuffled([262, 330, 392, 523, 659]).forEach((f, i) => mix(o, lp(pluckString(sr, 1.3, f, 0.3), sr, 3200), sr, i * 0.05 + rnd(0, 0.015), 0.32)); pings(sr, o, 9, 2000, 5200, 0.9, 0.12, [0.25, 0.7]); mix(o, envBell(lp(noise(sr, 1.6), sr, 2200), 0.5, 1), sr, 0, 0.04); mix(o, crackles(sr, 1.3, 26, 7500, 0.25), sr, 0.1, 0.4); mix(o, modal(sr, 1.8, [[1046, 1, 1.1], [1568, 0.6, 0.9], [2093, 0.35, 0.7]]), sr, 0.25, 0.11); return o; },
  haste: sr => { const o = zeros(sr, 0.8); mix(o, whoosh(sr, 0.26, 400, 4600, 1.0), sr, 0, 0.75); mix(o, whoosh(sr, 0.22, 600, 5400, 1.0), sr, 0.09, 0.5); mix(o, ping(sr, 2093, 0.4), sr, 0.2, 0.06); return o; },
  shield: sr => { const o = zeros(sr, 1.7); mix(o, whoosh(sr, 0.22, 800, 5000, 1.0), sr, 0, 0.5); mix(o, modal(sr, 1.4, [[1320, 1, 0.9], [1980, 0.6, 0.8], [2640, 0.45, 0.6], [3960, 0.25, 0.4]]), sr, 0.05, 0.14); mix(o, envAD(modal(sr, 1.4, [[110, 1, 1.1], [165, 0.7, 1.0], [220, 0.5, 0.9]]), sr, 0.08, 1.0), sr, 0.04, 0.2); mix(o, thump(sr, 150, 60, 0.25, 0.07), sr, 0.05, 0.5); pings(sr, o, 6, 3000, 6500, 0.5, 0.08, [0.15, 0.4]); return o; },
  wind: sr => { const o = zeros(sr, 1.8); mix(o, envBell(wobble(bp(noise(sr, 1.7), sr, u => 350 + 650 * Math.sin(Math.PI * u), 1.4), sr, 2, 0.6), 0.45, 1.1), sr, 0, 0.65); mix(o, envBell(bp(noise(sr, 1.4), sr, u => 1150 + 250 * Math.sin(TAU * u * 1.5), 14), 0.5, 1), sr, 0.1, 0.12); return o; },
  arcane: sr => { const o = zeros(sr, 1.0); pings(sr, o, 13, 1500, 4300, 0.38, 0.11, [0.1, 0.3]); mix(o, envBell(hp(noise(sr, 0.7), sr, 7000), 0.3, 1), sr, 0, 0.1); mix(o, whoosh(sr, 0.35, 700, 2500, 1.0), sr, 0, 0.22); return o; },
  trap: sr => { const o = zeros(sr, 0.6); mix(o, click(sr, 3, 2500), sr, 0, 0.95); mix(o, modal(sr, 0.4, [[700, 0.5, 0.12], [1400, 0.35, 0.09], [2300, 0.2, 0.07]]), sr, 0, 0.27); mix(o, thump(sr, 200, 60, 0.24, 0.06), sr, 0.01, 0.8); mix(o, burst(sr, 0.09, hp, 2500, 0.025), sr, 0, 0.5); return softclip(o, 1.3); },
  /* ---- invocações ---- */
  portal: sr => { const o = zeros(sr, 2.2), chord = zeros(sr, 1.6); for (const f of [130.8, 155.6, 196]) { mix(chord, saw(sr, 1.6, f), sr, 0, 0.33); mix(chord, saw(sr, 1.6, f * 1.006), sr, 0, 0.33); } mix(o, envBell(lp(chord, sr, 1500), 0.65, 1.1), sr, 0, 0.5); mix(o, envBell(lp(noise(sr, 1.5), sr, u => 400 + 3000 * u), 0.8, 1.3), sr, 0, 0.35); pings(sr, o, 10, 1600, 4200, 1.3, 0.1, [0.15, 0.4]); mix(o, thump(sr, 140, 40, 0.7, 0.2), sr, 1.45, 0.7); mix(o, burst(sr, 0.3, lp, 1800, 0.08), sr, 1.45, 0.4); return o; },
  earth: sr => { const o = zeros(sr, 2.2); mix(o, envAD(wobble(lp(noise(sr, 1.9), sr, u => 270 - 170 * u), sr, 2.2, 0.7), sr, 0.12, 0.85), sr, 0, 0.9); mix(o, thump(sr, 50, 34, 1.7, 0.7), sr, 0, 0.55); mix(o, crackles(sr, 1.0, 15, 1100, 0.9), sr, 0.2, 0.5); mix(o, thump(sr, 100, 30, 0.6, 0.16), sr, 0.75, 0.9); mix(o, burst(sr, 0.5, lp, 1100, 0.12), sr, 0.75, 0.5); mix(o, crackles(sr, 0.7, 20, 1500, 0.7), sr, 0.8, 0.3); return softclip(o, 1.4); },
  shadow: sr => { const o = zeros(sr, 2.0), drone = zeros(sr, 1.6); mix(drone, saw(sr, 1.6, 65.4), sr, 0, 0.4); mix(drone, saw(sr, 1.6, 98), sr, 0, 0.3); mix(drone, saw(sr, 1.6, 130.8), sr, 0, 0.3); mix(o, envBell(lp(drone, sr, 380), 0.55, 1), sr, 0, 0.55); mix(o, envBell(lp(noise(sr, 1.5), sr, 650), 0.55, 1), sr, 0, 0.22); for (let i = 0; i < 5; i++) mix(o, envBell(am(bp(noise(sr, 0.35), sr, rnd(1100, 2400), 8), sr, 12, 0.5), 0.4, 1), sr, 0.3 + i * 0.2, 0.15); mix(o, modal(sr, 1.4, [[277, 0.5, 1.4], [415, 0.3, 1.1]]), sr, 0.7, 0.09); return o; },
  holy: sr => { const o = zeros(sr, 2.7), choir = zeros(sr, 2.0), vowel = zeros(sr, 2.0); for (const f of [261.6, 329.6, 392, 523.3, 659.3]) { mix(choir, saw(sr, 2.0, f), sr, 0, 0.2); mix(choir, saw(sr, 2.0, f * 1.005), sr, 0, 0.2); } for (const [fc, q, g] of [[800, 6, 1], [1150, 7, 0.6], [2900, 9, 0.25]]) mix(vowel, bp(choir, sr, fc, q), sr, 0, g); mix(o, envBell(vowel, 0.5, 1), sr, 0, 1.2); mix(o, modal(sr, 2.0, [[1046, 1, 1.3], [2886, 0.5, 0.8], [5648, 0.3, 0.5]]), sr, 0.3, 0.14); pings(sr, o, 8, 2500, 6000, 1.2, 0.08, [0.3, 0.9]); mix(o, thump(sr, 82, 50, 0.9, 0.3), sr, 0.05, 0.25); return o; }
};

/** Gera as amostras de uma receita em estéreo ([esquerdo, direito]), normalizadas para um pico confortável, ou null se não existir. */
export function renderSound(name, sr) {
  const recipe = RECIPES[name];
  if (!recipe) return null;
  const [left, right] = widen(normalize(recipe(sr), 0.9), sr);
  let peak = 0; for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const g = peak > 0 ? 0.9 / peak : 1; for (let i = 0; i < left.length; i++) { left[i] *= g; right[i] *= g; }
  return [left, right];
}
