/**
 * Regras puras das animações de ataque: qual animação cada atividade usa (a escolhida ou a automática) e a cor,
 * que vem do tipo de dano. Sem dependência do Foundry.
 */
import { slug } from "../util.mjs";

export const ANIMATION_PRESETS = [
  ["", "Automática"], ["none", "Nenhuma"], ["slash", "Golpe (corte do atacante até o alvo)"], ["thrust", "Estocada (lança, rapieira)"], ["smash", "Pancada (maça, martelo, clava)"], ["arrow", "Flecha / virote"], ["projectile", "Projétil (pedra, arremesso…)"], ["tracer", "Tiro (traçante)"],
  ["bolt", "Orbe mágico"], ["beam", "Raio contínuo"], ["burst", "Explosão no alvo"], ["nova", "Onda ao redor de quem usa"], ["pulse", "Pulso (cura/aura)"],
  ["lightning", "Relâmpago ramificado"], ["missiles", "Dardos mágicos (3)"], ["fireball", "Bola de fogo"], ["frostray", "Raio de gelo"], ["iceburst", "Estilhaços de gelo"], ["acid", "Respingo de ácido"],
  ["shockwave", "Onda de choque"], ["heal", "Cura (espiral de luz)"], ["bless", "Bênção"], ["barrier", "Barreira (cúpula)"], ["haste", "Velocidade"], ["wind", "Vento em espiral"],
  ["arcane", "Brilho arcano"], ["chains", "Correntes"], ["seal", "Selo arcano"], ["silence", "Silêncio"], ["tar", "Breu"], ["necro", "Necromancia"], ["trap", "Armadilha"], ["firepillar", "Coluna de fogo"]
];

/** Cor por palavra-chave do nome do tipo de dano (a primeira que casar vale). */
const COLOR_RULES = [
  [/fogo|calor|quent|queim|flamej|ignea|incend/, 0xff7a1a], [/gelo|frio|cong|glacia|gelad/, 0x7fd4ff], [/veneno|acid|toxic|corros|peconh/, 0x6bdc3b],
  [/radiant|luz|sagrad|divin|sol/, 0xffe066], [/morte|necrot|sombr|trevas|vazio/, 0x9b59d0], [/eletric|raio|trovao|choque/, 0xfff04d],
  [/psiqu|mental|ment/, 0xff66cc], [/perfur/, 0xffe9b0], [/cortan/, 0xdfe6ee], [/contund/, 0xcfc6bb]
];
/** Som padrão de cada animação (ids de vfx/sounds.mjs). */
export const DEFAULT_SOUND = { slash: "slash", thrust: "slash", smash: "slash", arrow: "arrow", projectile: "slash", tracer: "shot", bolt: "zap", beam: "beam", burst: "boom", nova: "nova", pulse: "chime", lightning: "thunder", missiles: "missile", fireball: "fireball", frostray: "frostray", iceburst: "ice", acid: "acid", shockwave: "force", heal: "heal", bless: "holy", barrier: "shield", haste: "haste", wind: "wind", arcane: "arcane", chains: "bind", seal: "seal", silence: "hush", tar: "tar", necro: "necro", trap: "trap", firepillar: "fire" };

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

const norm = text => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Elemento do dano (para o rastro e o impacto do projétil), pelo nome dos tipos de dano. */
const ELEMENT_RULES = [[/fogo|calor|quent|queim|flamej|incend/, "fire"], [/gelo|frio|cong|glacia|gelad/, "cold"], [/veneno|acid|toxic|corros|peconh/, "acid"], [/eletric|raio|trovao|choque/, "lightning"], [/morte|necrot|sombr|trevas|vazio/, "necrotic"], [/radiant|luz|sagrad|divin|sol/, "radiant"], [/psiqu|mental/, "psychic"], [/forca|impacto/, "force"]];
export function elementOf(typeNames = []) { for (const name of typeNames) { const key = norm(name), rule = ELEMENT_RULES.find(([pattern]) => pattern.test(key)); if (rule) return rule[1]; } return ""; }
/** Como a arma ataca (como o D&D faz por tipo de arma): estocada de lança, pancada de maça ou martelo, corte (rápido de arma curta, pesado de arma grande ou machado). */
export function meleeStyle(weaponName = "") {
  const key = norm(weaponName);
  if (/lanca|estoc|rapiera|florete|pique/.test(key)) return { preset: "thrust", style: "" };
  if (/martelo|maca|clava|porrete|bastao|malho|cajado/.test(key)) return { preset: "smash", style: "" };
  if (/machado|montante|grande|alabarda|foice/.test(key)) return { preset: "slash", style: "heavy" };
  if (/adaga|faca|punhal|curta|estilete/.test(key)) return { preset: "slash", style: "quick" };
  return { preset: "slash", style: "" };
}

/**
 * Animação de uma atividade: { preset, color, sound } ou null (sem animação nem som).
 * `kind`: tipo do item (weapon, spell…); `firearm`: a arma é de fogo; `archery`: arco/besta/flecha. Utilidades só animam/soam se
 * a atividade tiver animação ou som escolhidos (um «efeito só sonoro» usa a animação «Nenhuma» com um som).
 */
export function resolveAnimation(activity, { kind = "weapon", firearm = false, archery = false, damageTypeNames = [], weaponName = "" } = {}) {
  const config = activity?.animation ?? {};
  const type = activity?.type;
  const soundFile = String(config.soundFile ?? "").trim(), soundOnly = Boolean(soundFile) || (config.sound && config.sound !== "none");
  if (["reload", "light", "multiattack", "summon"].includes(type)) return null;
  if (type === "utility" && !config.preset && !soundOnly) return null;
  if (config.preset === "none" && !soundOnly) return null;
  const spell = kind === "spell" || activity?.attack?.skill === "precisao_magica";
  const area = activity?.target?.type === "area", self = activity?.target?.type === "self";
  let preset = config.preset, style = "";
  if (!preset) {
    if (type === "utility") preset = "none";
    else if (type === "attack") { if (activity.attack?.melee) ({ preset, style } = meleeStyle(`${weaponName} ${activity.name ?? ""}`)); else preset = spell ? "bolt" : archery ? "arrow" : firearm ? "tracer" : "projectile"; }
    else if (type === "heal") preset = "heal";
    else if (type === "effect") preset = self ? "nova" : "pulse";
    else preset = area ? "burst" : spell ? "bolt" : "burst"; // dano e salvaguarda
  }
  const custom = config.customColor ? hexToNumber(config.color) : null;
  const color = custom ?? (type === "heal" ? HEAL_COLOR : type === "effect" && !damageTypeNames.length ? EFFECT_COLOR : colorForDamage(damageTypeNames));
  const sound = soundFile || (config.sound === "none" ? "none" : config.sound || DEFAULT_SOUND[preset] || "");
  if (preset === "slash" && !style) style = meleeStyle(`${weaponName} ${activity?.name ?? ""}`).style; // golpe de «slash» escolhido à mão também pesa ou apressa conforme a arma
  return { preset, color, sound, style, element: elementOf(damageTypeNames) };
}
