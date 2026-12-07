/**
 * Regras puras do sistema Zero. Nada aqui depende do Foundry; tudo é testado em tests/.
 */
import { n, integer, tableT } from "../util.mjs";

export function upgradeSuccessChance(diceCount, target) {
  const dice = Math.max(0, Math.floor(Number(diceCount) || 0));
  const threshold = Number(target) || 0;
  let distribution = new Float64Array(1);
  distribution[0] = 1;
  for (let count = 0; count < dice; count++) {
    const next = new Float64Array(10 * (count + 1) + 1);
    let window = 0;
    for (let total = count + 1; total <= 10 * (count + 1); total++) {
      const added = total - 1;
      const removed = total - 11;
      if (added < distribution.length) window += distribution[added];
      if (removed >= 0 && removed < distribution.length) window -= distribution[removed];
      next[total] = window / 10;
    }
    distribution = next;
  }
  let chance = 0;
  for (let total = 0; total < distribution.length; total++) if (total >= threshold) chance += distribution[total];
  return Math.min(1, Math.max(0, chance));
}

/** Tabela T acumulada: 10%, 18%, 25% e +5% por nível. */
export const cumulativeTrainingPercent = tableT;

export function maximumEssence(baseEssence, essenceLevel) {
  const base = Math.max(0, Number(baseEssence) || 0);
  const level = Math.max(0, Math.floor(Number(essenceLevel) || 0));
  return Math.ceil(base * (1 + level * 0.1));
}

/** Custo de essência com Eficiência mágica (tabela T), arredondado para cima como na ficha original. */
export function reducedEssenceCost(baseCost, efficiencyLevel) {
  const cost = Math.max(0, Number(baseCost) || 0);
  return Math.max(0, Math.ceil(cost * (1 - tableT(efficiencyLevel) / 100)));
}

/** Fator da recuperação em relação a base × T: botão = 10% (valor fixo por clique), descanso curto = 1×, descanso longo = 3×. */
export const MAGIC_RECOVERY_FACTORS = { button: 0.1, short: 1, long: 3 };
const RECOVERY_SKILL_NAMES = { essence: "Recuperação mágica", overload: "Recuperação sobrecarregada" };

/**
 * Quantidade de uma recuperação mágica: essência inicial (nunca o máximo aumentado) × T(nível) × fator.
 * No botão mantém decimais; nos descansos arredonda para cima.
 */
export function magicRecoveryAmount(baseEssence, recoveryLevel, mode = "button") {
  const base = Math.max(0, Number(baseEssence) || 0);
  const raw = Math.round(base * tableT(recoveryLevel) * (MAGIC_RECOVERY_FACTORS[mode] ?? 0) / 100 * 1e6) / 1e6;
  return mode === "button" ? raw : Math.ceil(raw);
}

/**
 * Plano de recuperação de essência e de sobrecarga. Essência usa a dura-mater Recuperação mágica; sobrecarga usa
 * Recuperação sobrecarregada. A essência não passa do máximo e a sobrecarga não fica abaixo de 0.
 * Cada recurso devolve `recovered` e, se for 0, o `reason`.
 */
export function planMagicRecovery({ baseEssence = 0, essence = 0, essenceMax = 0, overload = 0, essenceLevel = 0, overloadLevel = 0, mode = "button" } = {}) {
  const base = Math.max(0, Number(baseEssence) || 0);
  const entry = (key, level, room, fullReason) => {
    const amount = magicRecoveryAmount(base, level, mode);
    const recovered = Math.round(Math.min(amount, Math.max(0, room)) * 1e6) / 1e6;
    let reason = "";
    if (recovered <= 0) reason = base <= 0 ? "essência inicial 0" : tableT(level) <= 0 ? `sem a perícia ${RECOVERY_SKILL_NAMES[key]}` : fullReason;
    return { amount, recovered, reason };
  };
  return {
    essence: entry("essence", essenceLevel, (Number(essenceMax) || 0) - (Number(essence) || 0), "essência já cheia"),
    overload: entry("overload", overloadLevel, Number(overload) || 0, "sobrecarga já zerada")
  };
}

export function accrueIntervals(progress, elapsed, interval) {
  const total = Math.max(0, Number(progress) || 0) + Math.max(0, Number(elapsed) || 0);
  const duration = Math.max(1, Number(interval) || 1);
  const count = Math.floor(total / duration);
  return { count, remainder: total - count * duration };
}

export function periodicCounterDice(cards) {
  const by = Object.fromEntries(cards.map(card => [card.key, card]));
  const heat = by.quentura;
  const cold = by.congelamento;
  return {
    heatD6: heat?.rank === 2 ? 1 : 0,
    heatD10: (heat?.rank ?? 0) >= 3 ? 1 : 0,
    coldD4: (cold?.rank ?? 0) >= 3 ? 1 + Math.max(0, Math.floor((cold.percent - 100) / 10)) : 0
  };
}

export function freezingExhaustionTier(percent) {
  const value = Number(percent) || 0;
  return value < 100 ? 0 : 1 + Math.floor((value - 100) / 33);
}

/* ------------------------------------------------------------------ */
/* Teste único: toda rolagem do sistema passa por resolveTest()        */
/* ------------------------------------------------------------------ */

export const TEST_CLASSIFICATION = Object.freeze({
  critical: "critical", success: "success", failure: "failure", fumble: "fumble"
});

/**
 * Resolve um teste d20 com as regras do Zero.
 * - Normal/vantagem: vale o melhor dado; o crítico exige o melhor resultado em TODOS os dados.
 * - Desvantagem: vale o pior dado; basta um dado com 1 para o erro crítico.
 * - Teia reduz o alvo do crítico, o número de dados exigidos para o crítico ou a CD (informados pelo chamador).
 */
export function resolveTest({
  results, modifier = 0, dc = 10, mode = "normal", criticalTarget = 20,
  requiredCriticalDice = null, forcedFailure = false
}) {
  if (!Array.isArray(results) || !results.length) throw new RangeError("resolveTest exige ao menos um dado.");
  const dice = results.map(value => integer(value));
  const disadvantage = mode === "disadvantage";
  const chosen = disadvantage ? Math.min(...dice) : Math.max(...dice);
  const bonus = n(modifier);
  const total = chosen + bonus;
  const target = Math.max(1, n(dc));
  const required = Math.max(1, integer(requiredCriticalDice ?? dice.length));
  const highDice = dice.filter(value => value >= criticalTarget).length;
  const critical = highDice >= required;
  const fumble = disadvantage ? dice.includes(1) : dice.every(value => value === 1);
  const success = !forcedFailure && !fumble && (critical || total >= target);
  const classification = forcedFailure ? TEST_CLASSIFICATION.failure
    : fumble ? TEST_CLASSIFICATION.fumble
      : critical ? TEST_CLASSIFICATION.critical
        : success ? TEST_CLASSIFICATION.success : TEST_CLASSIFICATION.failure;
  return {
    dice, chosen, modifier: bonus, total, dc: target, margin: total - target,
    success, critical, fumble, classification, mode, criticalTarget, requiredCriticalDice: required
  };
}

/** Teste de Constituição periódico (1d20): 20 sempre passa, 1 sempre falha. */
export function constitutionCheck(die, modifier, dc) {
  const roll = Math.floor(Number(die));
  const bonus = Number(modifier) || 0;
  const target = Number(dc) || 0;
  if (!Number.isInteger(roll) || roll < 1 || roll > 20) throw new RangeError("O teste de Constituição exige um resultado de d20 entre 1 e 20.");
  const total = roll + bonus;
  const critical = roll === 20, fumble = roll === 1;
  return { roll, modifier: bonus, total, dc: target, critical, fumble, success: !fumble && (critical || total >= target) };
}

/* ------------------------------------------------------------------ */
/* Valores derivados                                                   */
/* ------------------------------------------------------------------ */

/**
 * @param armorBase     CA base de uma armadura equipada (0 = sem armadura: usa 10).
 * @param armorAddsDex  se a armadura soma o modificador de Destreza ("11+dex") ou não ("18").
 * @param armorBonus    soma dos bônus de CA de escudos e outros equipamentos.
 */
export function characterDerivedStats({
  raceValue, classValue, constitution, dexterity, conditioningLevel = 0,
  evasionLevel = 0, armorBonus = 0, castingAttribute = 10, armorBase = 0, armorAddsDex = true, armorDexMax = 0
}) {
  const race = Number(raceValue) || 0;
  const classMultiplier = Number(classValue) || 0;
  const con = Number(constitution) || 0;
  const dex = Number(dexterity) || 0;
  const conditioning = Math.max(0, Math.floor(Number(conditioningLevel) || 0));
  const evasion = Math.max(0, Math.floor(Number(evasionLevel) || 0));
  const bonus = Number(armorBonus) || 0;
  const casting = Number(castingAttribute) || 0;
  const dexMod = Math.floor((dex - 10) / 2);
  const base = n(armorBase) > 0 ? n(armorBase) + (armorAddsDex ? (n(armorDexMax) > 0 ? Math.min(dexMod, n(armorDexMax)) : dexMod) : 0) : 10 + dexMod;
  const armorClass = base + bonus;
  const baseEssence = Math.max(0, 9 * casting - 90);
  return {
    lifeMax: Math.ceil(20 + classMultiplier * (race + con)),
    staminaMax: Math.ceil(20 * classMultiplier + 5 * (dex + conditioning)),
    armorClass,
    evasion: armorClass + evasion,
    baseEssence
  };
}

/** Escolhe a melhor armadura equipada (a de maior CA resultante) e soma os demais bônus. */
export function resolveArmor(equippedItems, dexterity) {
  const dexMod = Math.floor((n(dexterity, 10) - 10) / 2);
  let best = null, bonus = 0, flatReduction = 0;
  for (const item of equippedItems) {
    const base = n(item.armorBase);
    if (base > 0) {
      const cap = n(item.armorDexMax) > 0 ? n(item.armorDexMax) : Infinity;
      const value = base + (item.armorAddsDex === false ? 0 : Math.min(dexMod, cap));
      if (!best || value > best.value) best = { value, base, addsDex: item.armorAddsDex !== false, dexMax: n(item.armorDexMax), name: item.name };
    }
    bonus += n(item.armorClassBonus);
    flatReduction += Math.max(0, n(item.damageReduction)); // redução fixa de dano da armadura equipada
  }
  return { armorBase: best?.base ?? 0, armorAddsDex: best?.addsDex ?? true, armorDexMax: best?.dexMax ?? 0, armorBonus: bonus, armorName: best?.name ?? "", flatReduction };
}

export function attackDamageTier(total, armorClass, evasion) {
  const result = Number(total) || 0;
  const defense = Number(armorClass) || 0;
  const dodge = Number(evasion) || defense;
  if (result <= defense) return "miss";
  return result <= dodge ? "stamina" : "life-stamina";
}

/**
 * Redução de dano físico da ficha original: Constituição (Física) pela tabela T e,
 * ao defender, Defesa pela tabela T somada. Limite de 90% por segurança.
 */
export function physicalDamageReduction({ constitutionPhysical = 0, defenseLevel = 0, defending = false }) {
  const passive = tableT(constitutionPhysical);
  const active = defending ? tableT(defenseLevel) : 0;
  return Math.min(90, passive + active);
}

export function applyDamageReduction(damage, percent) {
  const amount = Math.max(0, n(damage));
  const reduction = Math.min(100, Math.max(0, n(percent)));
  return Math.max(0, Math.floor(amount * (1 - reduction / 100)));
}

export function parseItemActivities(value) {
  let activities;
  try {
    activities = typeof value === "string" ? JSON.parse(value || "[]") : value;
  } catch (error) {
    return { activities: [], error: `JSON inválido: ${error.message}` };
  }
  if (!Array.isArray(activities)) return { activities: [], error: "As atividades precisam ser uma lista JSON." };
  const supported = new Set(["attack", "aspect", "stamina"]);
  if (activities.some(activity => !activity || typeof activity.name !== "string" || !supported.has(activity.type))) {
    return { activities: [], error: "Cada atividade precisa de nome e tipo suportado (attack, aspect ou stamina)." };
  }
  return { activities: activities.map((activity, index) => ({ ...activity, index })), error: "" };
}

export function confirmDuraSuccess(tree, rollId) {
  const pendingIndex = (tree.pendingSuccesses ?? []).findIndex(entry => entry.id === rollId);
  if (pendingIndex < 0) return null;
  const [pending] = tree.pendingSuccesses.splice(pendingIndex, 1);
  const dura = tree.duras?.[pending.duraId];
  const ara = tree.aracnoids?.[pending.araId];
  if (!dura || !ara) return null;
  dura.successPoints = Math.max(0, Math.floor(Number(dura.successPoints) || 0)) + 1;
  ara.successPoints = Math.max(0, Math.floor(Number(ara.successPoints) || 0)) + 1;
  return { duraId: pending.duraId, araId: pending.araId };
}

export function groupAttributeRolls(diceResults) {
  if (!Array.isArray(diceResults) || diceResults.length !== 21) {
    throw new RangeError("A criação exige exatamente 21 resultados de d4 para formar sete atributos.");
  }
  return Array.from({ length: 7 }, (_, index) => {
    const dice = diceResults.slice(index * 3, index * 3 + 3).map(Number);
    if (dice.some(value => !Number.isInteger(value) || value < 1 || value > 4)) throw new RangeError("Cada resultado de atributo deve ser um valor de d4 entre 1 e 4.");
    return { index, dice, value: dice.reduce((sum, value) => sum + value, 0) * 2 };
  });
}

export function classifyInjury(damage, maxLife) {
  const amount = Math.max(0, Number(damage) || 0);
  const maximum = Math.max(0, Number(maxLife) || 0);
  const percent = maximum > 0 ? amount / maximum * 100 : 0;
  const thresholds = [0.05, 0.18, 0.33, 0.4].map(rate => Math.ceil(maximum * rate));
  let category = "deep-scar";
  if (amount <= thresholds[0]) category = "light";
  else if (amount <= thresholds[1]) category = "wound";
  else if (amount <= thresholds[2]) category = "light-scar";
  const labels = { light: "Leve", wound: "Ferida", "light-scar": "Cicatriz leve", "deep-scar": "Cicatriz profunda" };
  return {
    category,
    label: amount > 0 ? labels[category] : "Sem ferimento",
    percent,
    memberRisk: amount > thresholds[3]
  };
}

/**
 * Cura de ferimentos em um descanso.
 * @param kind "short" | "long": o bônus de tratamento só vale no(s) descanso(s) marcados na ferida (restBonus).
 *             Sem `kind`, uma ferida tratada recebe o bônus em qualquer descanso (comportamento antigo).
 */
export function healInjuries(entries, maxLife, lifeMissing, kind = null) {
  const maximum = Math.max(0, Number(maxLife) || 0);
  let remainingCapacity = Math.max(0, Number(lifeMissing) || 0);
  let healed = 0;
  const baseRecovery = Math.ceil(maximum * 0.05);
  const updated = entries.map(entry => {
    const remaining = Math.max(0, Number(entry.remaining ?? entry.amount) || 0);
    const injury = classifyInjury(entry.amount, maximum);
    const treatmentLevel = Math.max(0, Math.floor(Number(entry.treatmentLevel) || 0));
    const bonusActive = Boolean(entry.treated) && (kind ? Boolean(entry.restBonus?.[kind]) : true);
    const treatmentRecovery = bonusActive ? Math.ceil(maximum * 0.05 * Math.max(1, treatmentLevel)) : 0;
    let recovery = 0;
    if (injury.category === "light") recovery = remaining;
    else if (injury.category === "wound") recovery = baseRecovery + treatmentRecovery;
    else recovery = treatmentRecovery;
    const actual = Math.min(remaining, recovery, remainingCapacity);
    remainingCapacity -= actual;
    healed += actual;
    return { ...entry, remaining: remaining - actual, treatmentLevel };
  });
  return { entries: updated, healed };
}

/**
 * Exaustão gerada por uma conjuração: um ponto para cada nível k, de 1 até o nível da magia,
 * cujo limiar de exaustão a sobrecarga ANTES de lançar já alcançou (mesma conta da ficha original).
 */
export function overloadExhaustion(overload, spellLevel, thresholds) {
  const current = n(overload);
  let points = 0;
  for (let level = 1; level <= integer(spellLevel); level++) {
    const row = thresholds[level];
    if (row && current >= row.threshold) points += 1;
  }
  return points;
}
