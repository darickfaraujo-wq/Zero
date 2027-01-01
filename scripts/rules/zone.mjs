/** Regras puras das áreas em campo: definição, geometria (em pixels da cena), estilo do efeito contínuo e quando expiram (rodadas/turnos). */

export { ZONE_SHAPES, zoneGeometry, rectTouchesZone } from "./shapes.mjs";
export const ZONE_UNITS = [["rounds", "Rodadas"], ["turns", "Turnos"]];
export const ZONE_STYLES = [["", "Automático (pela animação)"], ["fire", "Chamas"], ["ice", "Gelo"], ["acid", "Ácido"], ["shadow", "Sombras"], ["holy", "Luz sagrada"], ["wall", "Parede de terra e pedra"], ["nature", "Natureza"], ["arcane", "Arcano"], ["storm", "Tempestade"]];

import { durationLeft } from "./duration.mjs";

const num = value => Number(value) || 0;
export const zoneDefined = activity => Boolean(activity?.zone?.shape) && num(activity.zone.width) > 0;
/** Toda atividade com área deixa a área em campo: pela duração (rodadas/turnos); sem duração, 1 rodada em combate ou até ser removida à mão fora dele. */
export const zonePersists = activity => zoneDefined(activity);

/** Estilo do efeito contínuo pela animação do ataque. */
const STYLE_BY_PRESET = { fireball: "fire", firepillar: "fire", burst: "arcane", iceburst: "ice", frostray: "ice", acid: "acid", tar: "shadow", necro: "shadow", silence: "shadow", bless: "holy", heal: "holy", wind: "nature", lightning: "storm", shockwave: "arcane", "sig-necro": "shadow", "sig-frost": "ice", "sig-pyre": "fire", "sig-venom": "acid", "sig-hush": "shadow", "roar-dragon": "fire", "false-hydra": "shadow" };
export const zoneStyleFor = (zone, preset) => zone?.style || STYLE_BY_PRESET[preset] || "arcane";

/** A área já acabou? `zone` = dados gravados na criação; `combat` = { id, round, turn, turnIds }. */
export const zoneExpired = (zone, combat) => zoneRemaining(zone, combat) === 0;

/** Rodadas (ou turnos) que ainda restam à área; null se ela não conta tempo (sem combate ou sem duração). */
export const zoneRemaining = (zone, combat) => durationLeft(zone, combat);

/** Intensidade visual (0,45 a 1) conforme o que resta da duração: a área enfraquece até o fim. */
export function zonePower(zone) {
  if (!zone || num(zone.duration) <= 0 || zone.remaining === null || zone.remaining === undefined) return 1;
  return 0.45 + 0.55 * Math.max(0, Math.min(1, num(zone.remaining) / num(zone.duration)));
}

/**
 * Área efetiva da atividade: com a melhoria indicada em `zone.extended.upgrade` adquirida, a própria atividade passa a ter a duração, a
 * manutenção de essência e o dano por rodada da melhoria (em vez de existir uma atividade à parte).
 */
export function effectiveZone(system, activity) {
  const zone = activity?.zone ?? {}, extended = zone.extended ?? {}, raw = extended.upgrade;
  if (raw === "" || raw === undefined || raw === null) return zone;
  const index = Number(raw), bought = Number.isInteger(index) && (system?.upgradesBought ?? []).map(Number).includes(index);
  if (!bought) return zone;
  return { ...zone, duration: num(extended.duration) > 0 ? num(extended.duration) : zone.duration, unit: extended.unit || zone.unit, perRound: Boolean(extended.perRound) || Boolean(zone.perRound), upkeep: num(extended.upkeep) || num(zone.upkeep) };
}
