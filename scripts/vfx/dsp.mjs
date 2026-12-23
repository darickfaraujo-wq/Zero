/**
 * Pequena biblioteca de síntese de áudio por amostras (Float32Array, sem Web Audio): ruído, filtros biquad, envelopes, ressonadores modais,
 * corda de Karplus-Strong e saturação. Serve para montar efeitos «gravados» (estalos, impactos, rajadas) em vez de bipes de oscilador.
 */
export const TAU = Math.PI * 2;
export const rnd = (a, b) => a + Math.random() * (b - a);

export const zeros = (sr, seconds) => new Float32Array(Math.max(1, Math.floor(sr * seconds)));
export const noise = (sr, seconds) => { const out = zeros(sr, seconds); for (let i = 0; i < out.length; i++) out[i] = Math.random() * 2 - 1; return out; };
export const sine = (sr, seconds, f0, f1 = f0) => { const out = zeros(sr, seconds); let phase = 0; for (let i = 0; i < out.length; i++) { const u = i / out.length, f = f0 * (f1 / f0) ** u; phase += TAU * f / sr; out[i] = Math.sin(phase); } return out; };
export const saw = (sr, seconds, f) => { const out = zeros(sr, seconds); for (let i = 0; i < out.length; i++) out[i] = ((i * f / sr) % 1) * 2 - 1; return out; };

/** Biquad (RBJ). `fc` pode ser número ou função (u) → Hz para filtros que se movem (u de 0 a 1 ao longo do som). */
export function biquad(x, sr, type, fc, q = 0.707) {
  const out = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  const update = f => {
    const w = TAU * Math.min(Math.max(f, 20), sr * 0.45) / sr, cos = Math.cos(w), alpha = Math.sin(w) / (2 * q); let a0 = 1 + alpha;
    if (type === "lowpass") { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; } else if (type === "highpass") { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; } else { b0 = alpha; b1 = 0; b2 = -alpha; }
    a1 = -2 * cos / a0; a2 = (1 - alpha) / a0; b0 /= a0; b1 /= a0; b2 /= a0;
  };
  const dynamic = typeof fc === "function"; if (!dynamic) update(fc);
  for (let i = 0; i < x.length; i++) {
    if (dynamic && i % 32 === 0) update(fc(i / x.length));
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y;
  }
  return out;
}
export const lp = (x, sr, fc, q) => biquad(x, sr, "lowpass", fc, q);
export const hp = (x, sr, fc, q) => biquad(x, sr, "highpass", fc, q);
export const bp = (x, sr, fc, q = 1.5) => biquad(x, sr, "bandpass", fc, q);

/** Envelope: ataque linear curto e decaimento exponencial (`tau` em segundos). */
export const envAD = (x, sr, attack, tau) => { for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= (t < attack ? t / Math.max(attack, 1e-4) : 1) * Math.exp(-Math.max(0, t - attack) / tau); } return x; };
/** Envelope em sino (sobe e desce suavemente), para rajadas de ar. */
export const envBell = (x, peak = 0.35, power = 1.6) => { for (let i = 0; i < x.length; i++) { const u = i / x.length, k = u < peak ? u / peak : (1 - u) / (1 - peak); x[i] *= Math.max(0, k) ** power; } return x; };
export const gain = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
/** Modulação em amplitude (vibração/estalo): profundidade 0..1. */
export const am = (x, sr, hz, depth = 1, shape = "sine") => { for (let i = 0; i < x.length; i++) { const p = (i * hz / sr) % 1, m = shape === "square" ? (p < 0.5 ? 1 : 0) : 0.5 + 0.5 * Math.sin(TAU * p); x[i] *= 1 - depth + depth * m; } return x; };
/** Modulação lenta e irregular (rolar do trovão, rugido do fogo). */
export const wobble = (x, sr, hz = 3, depth = 0.5) => { const a = rnd(0, TAU), b = rnd(0, TAU); for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] *= 1 - depth + depth * (0.5 + 0.25 * Math.sin(TAU * hz * t + a) + 0.25 * Math.sin(TAU * hz * 1.7 * t + b)); } return x; };
export const softclip = (x, drive = 1.5) => { const norm = Math.tanh(drive); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * drive) / norm; return x; };

/** Soma `src` em `dst` a partir de `at` segundos. */
export const mix = (dst, src, sr, at = 0, g = 1) => { const o = Math.floor(at * sr); for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * g; return dst; };

/** Ressonadores: [[freq, amplitude, decaimento (s)], ...] excitados por um impulso (sino, metal, vidro, madeira). */
export function modal(sr, seconds, partials, jitter = 0.004) {
  const out = zeros(sr, seconds);
  for (const [f, a, d] of partials) { const f2 = f * (1 + rnd(-jitter, jitter)), ph = rnd(0, TAU); for (let i = 0; i < out.length; i++) { const t = i / sr; out[i] += a * Math.sin(TAU * f2 * t + ph) * Math.exp(-t / d) * Math.min(1, t * 2000); } }
  return out;
}
/** Estalo: impulso curtíssimo de ruído filtrado. */
export const click = (sr, ms = 3, fc = 3000) => { const x = noise(sr, ms / 1000 + 0.002); envAD(x, sr, 0.0002, ms / 3000); return hp(x, sr, fc); };
/** Corda dedilhada (Karplus-Strong): `damp` (0..1) apaga os agudos mais rápido. */
export function pluckString(sr, seconds, f, damp = 0.4) {
  const out = zeros(sr, seconds), period = Math.max(2, Math.round(sr / f)), buf = new Float32Array(period);
  for (let i = 0; i < period; i++) buf[i] = Math.random() * 2 - 1;
  let idx = 0;
  for (let i = 0; i < out.length; i++) { const a = buf[idx], b = buf[(idx + 1) % period]; out[i] = a; buf[idx] = (a + b) / 2 * (1 - damp * 0.02) * 0.998; idx = (idx + 1) % period; }
  return out;
}
/** Estalos aleatórios (fogo, gelo, eletricidade): `density` por segundo. */
export function crackles(sr, seconds, density, fc = 2500, g = 0.6) {
  const out = zeros(sr, seconds), n = Math.max(1, Math.round(density * seconds));
  for (let i = 0; i < n; i++) mix(out, click(sr, rnd(1, 4), fc * rnd(0.7, 1.6)), sr, rnd(0, seconds - 0.01), g * rnd(0.3, 1));
  return out;
}
export const normalize = (x, peak = 0.9) => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); if (m > 0) gain(x, peak / m); return x; };

/** Alarga o som para estéreo: graves no centro, agudos com um pequeno atraso no lado direito (efeito Haas). Devolve [esquerdo, direito]. */
export function widen(x, sr, ms = 11) {
  const low = lp(x, sr, 220), d = Math.floor(sr * ms / 1000), left = new Float32Array(x.length + d), right = new Float32Array(x.length + d);
  for (let i = 0; i < x.length; i++) { const high = x[i] - low[i]; left[i] += low[i] + high; right[i] += low[i]; right[i + d] += high * 0.95; }
  return [left, right];
}
