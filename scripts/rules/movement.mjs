/**
 * Deslocamento do personagem: base da raça, escolhas de raça, bônus manual, condições, exaustão e aspectos.
 * Valores em pés (ft); 5 ft = 1,5 m.
 */
import { n, integer } from "../util.mjs";

export const RACE_MOVEMENT = { arctive: 20, amaldicoado: 30, ayaa: 35, constructo: 15, draconato: 30, humano: 30 };

/** Efeitos mecânicos de qualidades de raça escolhidas ("raça:opção"). */
export const RACE_CHOICE_EFFECTS = {
  "amaldicoado:acorrentado": { label: "Acorrentado (penalidades)", attributes: { carisma: -2, forca: -5, destreza: -5 }, incomplete: "Distribua manualmente os 8 pontos entre Inteligência e Sabedoria." },
  "amaldicoado:pele_escamosa": { label: "Pele escamosa", attributes: { carisma: -2 }, movement: { add: -10 }, armorClass: 2, incomplete: "A vantagem contra agarrões continua contextual." },
  "amaldicoado:esquecidos": { label: "Esquecidos", concentration: 3, incomplete: "A perda de memória é narrativa." },
  "amaldicoado:escravo": { label: "Escravo", attributes: { carisma: -1 }, tests: { todos: -1 }, incomplete: "Ordens e seus bônus são contextuais." },
  "amaldicoado:fragil": { label: "Frágil", attributes: { carisma: -1 }, incomplete: "A proibição de resistências e a retaliação exigem adjudicação." },
  "amaldicoado:instavel": { label: "Instável", attributes: { carisma: -2, constituicao: -2 }, incomplete: "Queda e perda aleatória de itens são contextuais." },
  "ayaa:raposa": { label: "Raposa", attributes: { inteligencia: 1, destreza: 1 }, skills: { furtividade: 1 } },
  "ayaa:lobo": { label: "Lobo", movement: { set: 40 }, incomplete: "+1 em Intuição é registrado manualmente se a mesa não usar esse bônus como nível de perícia." },
  "ayaa:zebra": { label: "Zebra", attributes: { forca: 1, constituicao: 2 } },
  "ayaa:urso": { label: "Urso", attributes: { forca: 2 }, incomplete: "+1 em agarramento desarmado é contextual." },
  "ayaa:cabra": { label: "Cabra", skills: { acrobacia: 2 }, incomplete: "Escolha manualmente +1 em Inteligência ou Sabedoria; imunidade a terreno difícil por relevo é contextual." },
  "ayaa:tartaruga": { label: "Tartaruga", armorClass: 2, incomplete: "Prender a respiração por horas é contextual." }
};

export const ftToMeters = ft => Math.round(n(ft) * 0.3 * 10) / 10;

/** Efeitos das escolhas feitas: lista de {id, label, effect}. */
export function chosenRaceEffects(raceId, choices = {}, modes = {}) {
  const found = [];
  for (const [key, selected] of Object.entries(choices ?? {})) {
    if (!key.startsWith(`${raceId}_`)) continue;
    for (const optionId of selected ?? []) {
      const effect = RACE_CHOICE_EFFECTS[`${raceId}:${optionId}`];
      if (effect && (modes?.[optionId] ?? "auto") === "auto") found.push({ id: `${raceId}:${optionId}`, label: effect.label, effect });
    }
  }
  return found;
}

export function raceChoiceBonuses(raceId, choices = {}, modes = {}) {
  const result = { attributes: {}, skills: {}, tests: {}, concentration: 0 };
  for (const { effect } of chosenRaceEffects(raceId, choices, modes)) {
    for (const [key, value] of Object.entries(effect.attributes ?? {})) result.attributes[key] = (result.attributes[key] ?? 0) + n(value);
    for (const [key, value] of Object.entries(effect.skills ?? {})) result.skills[key] = (result.skills[key] ?? 0) + n(value);
    for (const [key, value] of Object.entries(effect.tests ?? {})) result.tests[key] = (result.tests[key] ?? 0) + n(value);
    result.concentration += n(effect.concentration);
  }
  return result;
}

export const raceArmorBonus = (raceId, choices, modes) => chosenRaceEffects(raceId, choices, modes).reduce((sum, entry) => sum + n(entry.effect.armorClass), 0);

/**
 * @param effects  saída de conditionEffects() (move, halveMove)
 * @param immobilized  Congelamento ≥ 150% (imobilizado)
 */
export function computeMovement({ raceId, choices = {}, choiceModes = {}, manualBase = null, bonus = 0, effects = null, immobilized = false }) {
  const mods = [];
  let base = manualBase !== null && manualBase !== undefined ? n(manualBase) : n(RACE_MOVEMENT[raceId], 30);
  mods.push({ label: manualBase !== null && manualBase !== undefined ? "Base" : "Base da raça", text: `${base} ft` });
  for (const { label, effect } of chosenRaceEffects(raceId, choices, choiceModes)) {
    if (effect.movement?.set !== undefined) { base = n(effect.movement.set); mods.push({ label, text: `movimento inicial ${base} ft` }); }
    else if (effect.movement?.add) { base += n(effect.movement.add); mods.push({ label, text: `${effect.movement.add > 0 ? "+" : "−"}${Math.abs(effect.movement.add)} ft` }); }
  }
  if (integer(bonus)) { base += integer(bonus); mods.push({ label: "Bônus manual", text: `${bonus > 0 ? "+" : "−"}${Math.abs(bonus)} ft` }); }
  let value = Math.max(0, base);
  let note = "";
  if (effects?.halveMove) {
    // Metade, em múltiplos de 5 ft. Se o deslocamento for 5 ft, ou se tornar 5 depois da redução, cai para 0.
    const half = Math.floor(value / 2 / 5) * 5;
    value = value <= 5 || half <= 5 ? 0 : half;
    mods.push({ label: "Exaustão (nível 2+)", text: value === 0 ? "cai para 0" : "metade" });
  }
  if (effects?.move === "zero" || immobilized) { value = 0; mods.push({ label: immobilized ? "Congelamento" : "Condição", text: "deslocamento 0" }); }
  else if (effects?.move === "crawl") { note = "rastejando"; mods.push({ label: "Caído", text: "anda rastejando" }); }
  return { base, value, meters: ftToMeters(value), mods, note, zero: value === 0 };
}
