/** Regras puras das áreas em campo: definição, geometria (em pixels da cena), estilo do efeito contínuo e quando expiram (rodadas/turnos). */

export const ZONE_SHAPES = [["", "Sem área"], ["rect", "Quadrado / retângulo"], ["circle", "Círculo (diâmetro = largura)"]];
export const ZONE_UNITS = [["rounds", "Rodadas"], ["turns", "Turnos"]];
export const ZONE_STYLES = [["", "Automático (pela animação)"], ["fire", "Chamas"], ["ice", "Gelo"], ["acid", "Ácido"], ["shadow", "Sombras"], ["holy", "Luz sagrada"], ["nature", "Natureza"], ["arcane", "Arcano"], ["storm", "Tempestade"]];

const num = value => Number(value) || 0;
export const zoneDefined = activity => Boolean(activity?.zone?.shape) && num(activity.zone.width) > 0;
/** Toda atividade com área deixa a área em campo: pela duração (rodadas/turnos); sem duração, 1 rodada em combate ou até ser removida à mão fora dele. */
export const zonePersists = activity => zoneDefined(activity);

/** Geometria em pixels: retângulo { x, y, w, h } (canto) ou círculo { x, y, r } (centro), conforme o ponto escolhido (centro). */
export function zoneGeometry(zone, center, grid) {
  const w = num(zone.width) * grid, h = (zone.shape === "circle" ? num(zone.width) : (num(zone.height) || num(zone.width))) * grid;
  return zone.shape === "circle" ? { shape: "circle", x: center.x, y: center.y, w, h: w, r: w / 2 } : { shape: "rect", x: center.x - w / 2, y: center.y - h / 2, w, h, cx: center.x, cy: center.y };
}

/** Estilo do efeito contínuo pela animação do ataque. */
const STYLE_BY_PRESET = { fireball: "fire", firepillar: "fire", burst: "arcane", iceburst: "ice", frostray: "ice", acid: "acid", tar: "shadow", necro: "shadow", silence: "shadow", bless: "holy", heal: "holy", wind: "nature", lightning: "storm", shockwave: "arcane" };
export const zoneStyleFor = (zone, preset) => zone?.style || STYLE_BY_PRESET[preset] || "arcane";

/** Contagem de turnos do combate (para a unidade «turnos»). */
export const absoluteTurn = combat => Math.max(0, (num(combat.round) - 1)) * Math.max(1, num(combat.turnCount)) + num(combat.turn);

/** A área já acabou? `zone` = dados gravados na criação; `combat` = { id, round, turn, turnCount }. */
export function zoneExpired(zone, combat) {
  if (!zone || !combat || zone.combatId !== combat.id || num(zone.duration) <= 0) return false;
  return zone.unit === "turns" ? absoluteTurn(combat) >= num(zone.startAbs) + num(zone.duration) : num(combat.round) >= num(zone.startRound) + num(zone.duration);
}
