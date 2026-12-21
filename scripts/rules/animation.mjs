/**
 * Regras puras das animações de ataque: qual animação cada atividade usa (a escolhida ou a automática) e a cor,
 * que vem do tipo de dano. Sem dependência do Foundry.
 */
import { slug } from "../util.mjs";

export const ANIMATION_PRESETS = [
  ["", "Automática"], ["none", "Nenhuma"], ["slash", "Golpe (corte em arco)"], ["projectile", "Projétil (flecha, pedra…)"], ["tracer", "Tiro (traçante)"],
  ["bolt", "Orbe mágico"], ["beam", "Raio contínuo"], ["burst", "Explosão no alvo"], ["nova", "Onda ao redor de quem usa"], ["pulse", "Pulso (cura/aura)"]
];

/** Cor por palavra-chave do nome do tipo de dano (a primeira que casar vale). */
const COLOR_RULES = [
  [/fogo|calor|quent|queim|flamej|ignea|incend/, 0xff7a1a], [/gelo|frio|cong|glacia|gelad/, 0x7fd4ff], [/veneno|acid|toxic|corros|peconh/, 0x6bdc3b],
  [/radiant|luz|sagrad|divin|sol/, 0xffe066], [/morte|necrot|sombr|trevas|vazio/, 0x9b59d0], [/eletric|raio|trovao|choque/, 0xfff04d],
  [/psiqu|mental|ment/, 0xff66cc], [/perfur/, 0xffe9b0], [/cortan/, 0xdfe6ee], [/contund/, 0xcfc6bb]
];
export const HEAL_COLOR = 0x5be08a;
export const EFFECT_COLOR = 0xc9a0ff;

const hexToNumber = value => /^#[0-9a-f]{6}$/i.test(String(value ?? "")) ? parseInt(String(value).slice(1), 16) : null;

/** Cor (número 0xRRGGBB) pelos tipos de dano (nomes) da atividade. */
export function colorForDamage(typeNames = []) {
  for (const name of typeNames) {
    const key = slug(name);
    const rule = key && COLOR_RULES.find(([pattern]) => pattern.test(key));
    if (rule) return rule[1];
  }
  return 0xffffff;
}

/**
 * Animação de uma atividade: { preset, color } ou null (sem animação).
 * `kind`: tipo do item (weapon, spell…); `firearm`: a arma é de fogo (pente/recarga).
 */
export function resolveAnimation(activity, { kind = "weapon", firearm = false, damageTypeNames = [] } = {}) {
  const config = activity?.animation ?? {};
  if (config.preset === "none" || ["reload", "light", "utility", "multiattack"].includes(activity?.type)) return null;
  const spell = kind === "spell" || activity?.attack?.skill === "precisao_magica";
  const area = activity?.target?.type === "area", self = activity?.target?.type === "self";
  let preset = config.preset;
  if (!preset) {
    if (activity.type === "attack") preset = activity.attack?.melee ? "slash" : spell ? "bolt" : firearm ? "tracer" : "projectile";
    else if (activity.type === "heal") preset = "pulse";
    else if (activity.type === "effect") preset = self ? "nova" : "pulse";
    else preset = area ? "burst" : spell ? "bolt" : "burst"; // dano e salvaguarda
  }
  const custom = config.customColor ? hexToNumber(config.color) : null;
  const color = custom ?? (activity.type === "heal" ? HEAL_COLOR : activity.type === "effect" && !damageTypeNames.length ? EFFECT_COLOR : colorForDamage(damageTypeNames));
  return { preset, color };
}
