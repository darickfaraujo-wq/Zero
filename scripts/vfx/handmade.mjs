/**
 * Acabamento de desenho à mão para todas as animações: 12 desenhos por segundo, borda trêmula de pincel,
 * cor chapada em poucos tons (sem brilho neon) e contorno de tinta.
 */
export const STEP_MS = 1000 / 12;

const FRAGMENT = `
precision mediump float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform highp vec4 inputSize;
uniform vec4 inputClamp;
uniform float uSeed, uWobble, uLine, uFlat, uOpacity;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec4 tap(vec2 uv) { return texture2D(uSampler, clamp(uv, inputClamp.xy, inputClamp.zw)); }

void main() {
  vec2 px = vTextureCoord * inputSize.xy;
  vec2 shift = vec2(noise(px / 13.0 + uSeed), noise(px / 13.0 + uSeed + 31.7)) - 0.5;
  shift += 0.35 * (vec2(noise(px / 4.0 + uSeed * 2.0), noise(px / 4.0 + uSeed * 3.0)) - 0.5);
  vec2 uv = vTextureCoord + shift * uWobble * inputSize.zw;
  vec4 c = tap(uv);
  vec3 rgb = c.a > 0.001 ? c.rgb / c.a : vec3(0.0);
  float a = c.a, edge = 0.0, around = 0.0;
  vec2 d = inputSize.zw * uLine * (0.6 + 0.8 * noise(px / 22.0 + uSeed)); // a pena engrossa e afina
  for (int i = 0; i < 8; i++) {
    float k = float(i) * 0.785398;
    vec4 n = tap(uv + vec2(cos(k), sin(k)) * d);
    around = max(around, n.a);
    if (n.a > 0.3 && c.a > 0.3) edge = max(edge, step(0.75, distance(n.rgb / n.a, rgb)));
  }
  float grain = noise(px / 2.5) - 0.5;
  if (uFlat > 0.5) {
    a = c.a < 0.1 ? 0.0 : (c.a < 0.3 ? 0.26 : (c.a < 0.55 ? 0.52 : (c.a < 0.8 ? 0.8 : 1.0)));
    rgb = floor(rgb * 7.0 + 0.5) / 7.0;
  }
  rgb = mix(rgb * (1.0 + grain * 0.14), vec3(0.09, 0.06, 0.08), edge * 0.6);
  vec4 color = vec4(rgb * a, a);
  if (c.a < 0.14 && around > 0.38) color = vec4(vec3(0.07, 0.045, 0.06) * 0.9, 0.9);
  gl_FragColor = color * uOpacity;
}`;

/**
 * Aplica o acabamento a um contêiner. `flat` achata os tons (efeitos rápidos); áreas em campo ficam sem isso, para não tampar o mapa.
 * Devolve { stop(), opacity(v) }.
 */
export function handmade(target, { opacity = 1, flat = true, wobble = 4.5, line = 1.7 } = {}) {
  let filter = null;
  try {
    filter = new PIXI.Filter(undefined, FRAGMENT, { uSeed: 0, uWobble: wobble, uLine: line, uFlat: flat ? 1 : 0, uOpacity: opacity });
    filter.padding = 14;
    filter.resolution = canvas.app.renderer.resolution || 1;
    target.filters = [filter];
  } catch (error) { console.warn("Zero | Acabamento das animações indisponível.", error); target.alpha = opacity; }
  let elapsed = 0;
  const tick = () => {
    elapsed += canvas.app.ticker.deltaMS;
    if (filter && elapsed >= STEP_MS * 2) { elapsed = 0; filter.uniforms.uSeed = Math.random() * 40; } // a linha «ferve» a cada dois desenhos
  };
  canvas.app.ticker.add(tick);
  return {
    stop() { canvas.app.ticker.remove(tick); filter?.destroy(); },
    opacity(value) { if (filter) filter.uniforms.uOpacity = value; }
  };
}

/* ---------- traços de pincel ---------- */
const between = (a, b) => a + Math.random() * (b - a);

/** Pincelada em arco: afina nas duas pontas, com a espessura irregular. */
export function crescent(g, c, radius, from, to, width, color, alpha = 1) {
  const steps = Math.max(6, Math.ceil(Math.abs(to - from) * 7)), outer = [], inner = [];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, a = from + (to - from) * k, w = width * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, k ** 0.75))) * between(0.75, 1.15), r = radius * between(0.985, 1.015);
    outer.push(c.x + Math.cos(a) * (r + w / 2), c.y + Math.sin(a) * (r + w / 2));
    inner.unshift(c.x + Math.cos(a) * (r - w / 2), c.y + Math.sin(a) * (r - w / 2));
  }
  g.beginFill(color, alpha).drawPolygon([...outer, ...inner]).endFill();
}

/** Mancha de tinta irregular. */
export function splat(g, x, y, radius, color, alpha = 1, points = 11) {
  const path = [];
  for (let i = 0; i < points; i++) { const a = i / points * Math.PI * 2 + between(-0.2, 0.2), r = radius * between(0.7, 1.25); path.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.beginFill(color, alpha).drawPolygon(path).endFill();
}
