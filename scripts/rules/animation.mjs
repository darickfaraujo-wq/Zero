/**
 * Regras puras das animações de ataque: qual animação cada atividade usa (a escolhida ou a automática) e a cor,
 * que vem do tipo de dano. Sem dependência do Foundry.
 */
import { lookId, lookById } from "./looks.mjs";
import { officialDefault } from "../import/official-animations.mjs";
import { slug } from "../util.mjs";

export const ANIMATION_PRESETS = [
  ["", "Automática"], ["none", "Nenhuma"], ["slash", "Golpe (corte do atacante até o alvo)"], ["thrust", "Estocada (lança, rapieira)"], ["smash", "Pancada (maça, martelo, clava)"], ["arrow", "Flecha / virote"], ["projectile", "Projétil (pedra, arremesso…)"], ["tracer", "Tiro (traçante)"],
  ["bolt", "Orbe mágico"], ["beam", "Raio contínuo"], ["burst", "Explosão no alvo"], ["nova", "Onda ao redor de quem usa"], ["pulse", "Pulso (cura/aura)"],
  ["lightning", "Relâmpago ramificado"], ["missiles", "Dardos mágicos (3)"], ["fireball", "Bola de fogo"], ["frostray", "Raio de gelo"], ["iceburst", "Estilhaços de gelo"], ["acid", "Respingo de ácido"],
  ["shockwave", "Onda de choque"], ["heal", "Cura (espiral de luz)"], ["bless", "Bênção"], ["barrier", "Barreira (cúpula)"], ["haste", "Velocidade"], ["wind", "Vento em espiral"],
  ["arcane", "Brilho arcano"], ["chains", "Correntes"], ["seal", "Selo arcano"], ["silence", "Silêncio"], ["tar", "Breu"], ["necro", "Necromancia"], ["trap", "Armadilha"], ["firepillar", "Coluna de fogo"],
  ["wave", "Onda que sai de quem usa"],
  ["sig-necro", "Espinho do ossário (Morte)"], ["sig-frost", "Coroa de geada (Congelamento)"], ["sig-pyre", "Pira espiralada (Quentura)"], ["sig-venom", "Frasco corrosivo (Veneno e Sombra)"], ["sig-hush", "Lacre do silêncio (arcano)"],
  ["howl-wolf", "Uivo (lobo, matilha)"], ["roar-beast", "Rugido de fera"], ["roar-dragon", "Rugido de dragão"], ["screech", "Guincho (harpia, grifo)"], ["wail", "Lamento espectral (banshee)"], ["false-hydra", "Canto da Falsa Hydra"]
];

/** Cor por palavra-chave do nome do tipo de dano (a primeira que casar vale). */
const COLOR_RULES = [
  [/fogo|calor|quent|queim|flamej|ignea|incend/, 0xff7a1a], [/gelo|frio|cong|glacia|gelad/, 0x7fd4ff], [/veneno|acid|toxic|corros|peconh/, 0x6bdc3b],
  [/radiant|luz|sagrad|divin|sol/, 0xffe066], [/morte|necrot|sombr|trevas|vazio/, 0x9b59d0], [/eletric|raio|trovao|choque/, 0xfff04d],
  [/psiqu|mental|ment/, 0xff66cc], [/perfur/, 0xffe9b0], [/cortan/, 0xdfe6ee], [/contund/, 0xcfc6bb]
];
/** Som padrão de cada animação (ids de vfx/sounds.mjs). */
export const DEFAULT_SOUND = { slash: "slash", thrust: "slash", smash: "slash", arrow: "arrow", projectile: "slash", tracer: "shot", bolt: "zap", beam: "beam", burst: "boom", nova: "nova", pulse: "chime", lightning: "thunder", missiles: "missile", fireball: "fireball", frostray: "frostray", iceburst: "ice", acid: "acid", shockwave: "force", heal: "heal", bless: "holy", barrier: "shield", haste: "haste", wind: "wind", arcane: "arcane", chains: "bind", seal: "seal", silence: "hush", tar: "tar", necro: "necro", trap: "trap", firepillar: "fire", wave: "nova", "sig-necro": "boneneedle", "sig-frost": "frostcrown", "sig-pyre": "pyre", "sig-venom": "venomshade", "sig-hush": "voidhush", "howl-wolf": "howl", "roar-beast": "roar", "roar-dragon": "dragonroar", screech: "screech", wail: "wail", "false-hydra": "falsehydra" };
/** Paletas próprias (principal, secundária, brilho): valem quando a atividade não escolhe outras cores. */
export const PALETTES = {
  "sig-necro": [0x6b3fa0, 0x1a0f24, 0xc8f7c5], "sig-frost": [0x7fd4ff, 0x2b5d8c, 0xeffbff], "sig-pyre": [0xff7a1a, 0x8c1c13, 0xffe08a], "sig-venom": [0x6bdc3b, 0x2a1538, 0xd8ff6a], "sig-hush": [0xb9c2d8, 0x4a5170, 0xffffff],
  "howl-wolf": [0x9fc3e8, 0x3a4a6b, 0xffffff], "roar-beast": [0xe8a23a, 0x6b3a12, 0xfff0c8], "roar-dragon": [0xff4a1f, 0x5a0d0d, 0xffd27a], screech: [0xd9e85a, 0x5a6b1a, 0xffffff], wail: [0x8fe8d8, 0x1f4a52, 0xeafffb], "false-hydra": [0xe8ddd0, 0x4a3a46, 0xff9aa8]
};

export const SIGNATURE_SPELLS = { "projetil-necrosado": "sig-necro", "area-congelada": "sig-frost", "torre-de-fogo": "sig-pyre", corrosao: "sig-venom", silencio: "sig-hush" };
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
  // aparência do compêndio: vale enquanto o mestre não escolher outra animação, vídeo ou som
  const defaults = activity?.official ? officialDefault(weaponName, activity) : null;
  const found = ["light", "multiattack", "summon"].includes(type) ? "" : lookId(kind, weaponName, activity);
  const mine = !config.asset && (!config.preset || (activity?.official && (config.preset === "none" || config.preset === lookById(found)?.preset || defaults?.presets.includes(config.preset))));
  const scene = mine ? found : "";
  const look = lookById(scene);
  const ownSound = !soundFile && (!config.sound || (activity?.official && (config.preset === "none" || defaults?.sounds.includes(config.sound) || look?.own.some(entry => entry.key === config.sound))));
  if (["reload", "light", "multiattack", "summon"].includes(type) && !look) return null;
  if (!look && type === "utility" && !config.preset && !soundOnly) return null;
  if (!look && config.preset === "none" && !soundOnly) return null;
  const spell = kind === "spell" || activity?.attack?.skill === "precisao_magica";
  const area = activity?.target?.type === "area", self = activity?.target?.type === "self";
  let preset = look?.preset ?? config.preset, style = "";
  // magias com identidade própria: valem no «Automática» da atividade principal (as encadeadas não repetem a animação)
  if (!preset && spell && activity?.activation && ["attack", "damage", "save"].includes(type)) preset = SIGNATURE_SPELLS[slug(weaponName)];
  if (!preset) {
    if (type === "utility") preset = "none";
    else if (type === "attack") { if (activity.attack?.melee) ({ preset, style } = meleeStyle(`${weaponName} ${activity.name ?? ""}`)); else preset = spell ? "bolt" : archery ? "arrow" : firearm ? "tracer" : "projectile"; }
    else if (type === "heal") preset = "heal";
    else if (type === "effect") preset = self ? "nova" : "pulse";
    else preset = area ? "burst" : spell ? "bolt" : "burst"; // dano e salvaguarda
  }
  // a cor gravada pela importação não é escolha do mestre
  const chosen = config.customColor && !(look && defaults?.color?.toLowerCase() === String(config.color).toLowerCase());
  const custom = chosen ? hexToNumber(config.color) : null;
  const palette = PALETTES[preset];
  const color2 = (config.customColor2 ? hexToNumber(config.color2) : null) ?? palette?.[1] ?? null;
  const opacity = Math.min(100, Math.max(10, Number(config.opacity) || 100)) / 100, count = Math.max(0, Math.trunc(Number(config.count) || 0)), scale = (Number(config.scale) || 100) / 100;
  const color = custom ?? palette?.[0] ?? (look && defaults?.color ? hexToNumber(defaults.color) : null) ?? (type === "heal" ? HEAL_COLOR : type === "effect" && !damageTypeNames.length ? EFFECT_COLOR : colorForDamage(damageTypeNames));
  const sound = soundFile || (look && ownSound ? "" : config.sound === "none" ? "none" : config.sound || DEFAULT_SOUND[preset] || "");
  if (preset === "slash" && !style) style = meleeStyle(`${weaponName} ${activity?.name ?? ""}`).style; // golpe de «slash» escolhido à mão também pesa ou apressa conforme a arma
  return { preset, color, sound, style, element: elementOf(damageTypeNames), color2, opacity, count, scale, asset: config.asset || "", assetMode: config.assetMode || "", custom: custom !== null, scene, sceneSound: Boolean(look && ownSound) };
}
