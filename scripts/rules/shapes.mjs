/** Formas de área (puras): definição, geometria em pixels da cena e quem está dentro. */
const num = value => Number(value) || 0;
const TAU = Math.PI * 2, RAD = Math.PI / 180;

export const ZONE_SHAPES = [["", "Sem área"], ["rect", "Quadrado / retângulo"], ["circle", "Círculo"], ["emanation", "Emanação (em volta de quem usa)"], ["cone", "Cone (sai de quem usa)"], ["line", "Linha (sai de quem usa)"], ["cross", "Cruz"], ["ring", "Anel"]];
export const ZONE_DIRECTIONS = [["all", "Todas (360°)"], ["front", "Um arco, escolhido no mapa"], ["cross", "4 retas (cruz)"], ["diagonal", "4 diagonais"], ["eight", "8 retas"]];
/** Nomes dos campos de tamanho de cada forma (casas). */
export const SHAPE_LABELS = { rect: ["Largura", "Altura"], circle: ["Diâmetro", ""], emanation: ["Alcance a partir do token", ""], cone: ["Comprimento", ""], line: ["Comprimento", "Espessura"], cross: ["Ponta a ponta", "Espessura dos braços"], ring: ["Diâmetro externo", "Diâmetro do buraco"] };

export const fromCaster = shape => shape === "emanation" || shape === "cone" || shape === "line";
/** Precisa escolher uma direção no mapa? */
export const aimed = zone => zone?.shape === "cone" || zone?.shape === "line" || (zone?.shape === "emanation" && zone.directions === "front");

export function shapeSummary(zone) {
  const w = num(zone?.width), h = num(zone?.height);
  const text = { rect: `área ${w}×${h || w}`, circle: `círculo ${w}`, emanation: `emanação ${w}`, cone: `cone ${w}`, line: `linha ${w}×${h || 1}`, cross: `cruz ${w}`, ring: `anel ${w}` }[zone?.shape];
  return text ?? "";
}

const arc = (o, r, from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * i / steps; return [o.x + Math.cos(a) * r, o.y + Math.sin(a) * r]; });
const band = (o, angle, start, end, half) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[start, -half], [end, -half], [end, half], [start, half]].flatMap(([d, k]) => [o.x + c * d - s * k, o.y + s * d + c * k]);
};

/**
 * `center` = ponto escolhido (ou o centro do token que usa); `angle` em radianos; `tokenRadius` em pixels.
 * Quadrado e círculo mantêm o formato antigo; o resto vira polígonos { polys, holes } com a caixa { x, y, w, h }.
 */
export function zoneGeometry(zone, center, grid, { angle = 0, tokenRadius = 0 } = {}) {
  const size = num(zone.width) * grid, second = num(zone.height) * grid, o = { x: center.x, y: center.y };
  if (zone.shape === "circle") return { shape: "circle", x: o.x, y: o.y, w: size, h: size, r: size / 2, cx: o.x, cy: o.y, reach: size / 2, angle: 0, spread: TAU, cell: grid };
  if (!zone.shape || zone.shape === "rect") { const h = second || size; return { shape: "rect", x: o.x - size / 2, y: o.y - h / 2, w: size, h, cx: o.x, cy: o.y, reach: Math.hypot(size, h) / 2, angle: 0, spread: TAU, cell: grid }; }
  let polys = [], holes = [], spread = TAU, rays = null, reach = size, inner = 0;
  const half = Math.max(0.2 * grid, (second || grid) / 2);
  if (zone.shape === "ring") {
    reach = size / 2; inner = Math.min(reach * 0.9, second / 2 || reach / 2);
    polys = [arc(o, reach, 0, TAU, 48).flat()]; holes = [arc(o, inner, 0, TAU, 40).flat()];
  } else if (zone.shape === "cross") {
    reach = size / 2; const a = reach, b = Math.min(half, a);
    polys = [[[-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]].flatMap(([x, y]) => [o.x + x, o.y + y])];
  } else if (zone.shape === "cone") {
    spread = Math.min(180, num(zone.angle) || 60) * RAD;
    polys = [[o.x, o.y, ...arc(o, size, angle - spread / 2, angle + spread / 2, 20).flat()]];
  } else if (zone.shape === "line") {
    spread = 0; rays = [angle]; reach = size + tokenRadius;
    polys = [band(o, angle, tokenRadius, reach, half)];
  } else if (zone.shape === "emanation") {
    reach = size + tokenRadius;
    const directions = zone.directions || "all";
    if (directions === "all") polys = [arc(o, reach, 0, TAU, 48).flat()];
    else if (directions === "front") { spread = Math.min(360, num(zone.angle) || 90) * RAD; polys = [[o.x, o.y, ...arc(o, reach, angle - spread / 2, angle + spread / 2, 32).flat()]]; }
    else {
      const count = directions === "eight" ? 8 : 4, offset = directions === "diagonal" ? Math.PI / 4 : 0;
      rays = Array.from({ length: count }, (_, i) => offset + i * TAU / count);
      polys = rays.map(ray => band(o, ray, 0, reach, half));
    }
  }
  const xs = polys.flatMap(points => points.filter((_, i) => i % 2 === 0)), ys = polys.flatMap(points => points.filter((_, i) => i % 2 === 1));
  const x = Math.min(...xs), y = Math.min(...ys);
  return { shape: "poly", kind: zone.shape, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, cx: o.x, cy: o.y, polys, holes, reach, inner, angle, spread, rays, cell: grid };
}

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
    const xi = points[i], yi = points[i + 1], xj = points[j], yj = points[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function pointInGeom(x, y, geom) {
  if (geom.shape === "circle") return Math.hypot(x - geom.x, y - geom.y) <= geom.r;
  if (geom.shape === "rect") return x >= geom.x && x <= geom.x + geom.w && y >= geom.y && y <= geom.y + geom.h;
  return geom.polys.some(points => inPolygon(x, y, points)) && !geom.holes.some(points => inPolygon(x, y, points));
}

/** O retângulo de um token (px) toca a área? Nas formas poligonais, vale o miolo de alguma casa do token estar dentro. */
export function rectTouchesZone(rect, geom) {
  if (geom.shape === "circle") {
    const cx = Math.max(rect.x, Math.min(geom.x, rect.x + rect.w)), cy = Math.max(rect.y, Math.min(geom.y, rect.y + rect.h));
    return Math.hypot(cx - geom.x, cy - geom.y) <= geom.r;
  }
  if (geom.shape === "rect") return rect.x < geom.x + geom.w && rect.x + rect.w > geom.x && rect.y < geom.y + geom.h && rect.y + rect.h > geom.y;
  const cell = geom.cell || rect.w, cols = Math.max(1, Math.round(rect.w / cell)), rows = Math.max(1, Math.round(rect.h / cell));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const fx of [0.25, 0.5, 0.75]) for (const fy of [0.25, 0.5, 0.75]) {
    if (pointInGeom(rect.x + (i + fx) * rect.w / cols, rect.y + (j + fy) * rect.h / rows, geom)) return true;
  }
  return false;
}

/** Desenha o contorno da área num PIXI.Graphics (chamar dentro de beginFill/lineStyle). */
export function shapePath(graphics, geom) {
  if (geom.shape === "circle") graphics.drawCircle(geom.x, geom.y, geom.r);
  else if (geom.shape === "rect") graphics.drawRect(geom.x, geom.y, geom.w, geom.h);
  else {
    for (const points of geom.polys) graphics.drawPolygon(points);
    if (geom.holes.length) { graphics.beginHole?.(); for (const points of geom.holes) graphics.drawPolygon(points); graphics.endHole?.(); }
  }
}
