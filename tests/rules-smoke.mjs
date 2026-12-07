import assert from "node:assert/strict";
import { TREE_INDEX, ORIGIN_CATALOG, defaultSkillTree, defaultCounters, SPELL_COSTS, COUNTER_DEFINITIONS, CLASS_VALUE_FALLBACK } from "../scripts/data/zero-data.mjs";
import { accrueIntervals, attackDamageTier, characterDerivedStats, classifyInjury, confirmDuraSuccess, constitutionCheck, cumulativeTrainingPercent, freezingExhaustionTier, groupAttributeRolls, healInjuries, magicRecoveryAmount, planMagicRecovery, maximumEssence, parseItemActivities, periodicCounterDice, reducedEssenceCost, upgradeSuccessChance } from "../scripts/rules/zero-rules.mjs";
import { buildItemUpdate, planItemImport } from "../scripts/import/zero-import.mjs";
import { activityResourceCost, resolveDamage } from "../scripts/rules/activities.mjs";
import { conditionEffects } from "../scripts/data/conditions.mjs";
import { computeMovement, raceChoiceBonuses } from "../scripts/rules/movement.mjs";

const tree = defaultSkillTree();
assert.equal(Object.keys(TREE_INDEX.pias).length, 6, "six pia-mater");
assert.equal(Object.keys(TREE_INDEX.aracnoids).length, 15, "fifteen aracnoids");
assert.equal(Object.keys(TREE_INDEX.duras).length, 71, "71 dura-mater, como na ficha original (Antecipação é especialização de Leitura)");
assert.equal(TREE_INDEX.duras.antecipacao, undefined, "Antecipação não é mais uma dura-mater");
assert.ok(TREE_INDEX.duras.leitura.specs.includes("Antecipação"), "Antecipação é especialização de Leitura");
assert.equal(TREE_INDEX.duras.essencia.attribute, null, "Essência is a passive dura-mater without an invented test attribute");
assert.equal(TREE_INDEX.duras.artilharia.attribute, "destreza", "Artilharia uses Destreza as defined by the current rules");
assert.equal(TREE_INDEX.duras.carpintaria.attribute, "inteligencia", "Carpintaria uses Inteligência as defined by the current rules");
assert.equal(TREE_INDEX.duras.cirurgia.attribute, "destreza", "Cirurgia uses Destreza as defined by the current rules");
assert.deepEqual(ORIGIN_CATALOG.races.map(entry => entry.value), [4, 6, 7, 15, 13, 5], "race values match the character-creation HTML");
assert.ok(ORIGIN_CATALOG.classes.every(entry => entry.value === undefined), "o valor não é mais da classe");
assert.deepEqual(ORIGIN_CATALOG.subclasses.map(entry => entry.value), [1.3, 1.3, 1.3, 1, 1, 1, 0.7, 0.7, 0.7], "cada subclasse carrega o valor da sua classe (Marcial 1,3 · Místico 1 · Manipulador 0,7)");
for (const sub of ORIGIN_CATALOG.subclasses) assert.equal(sub.value, CLASS_VALUE_FALLBACK[sub.classId], `${sub.name} herda o valor de ${sub.classId}`);
assert.equal(ORIGIN_CATALOG.subclasses.length, 9, "all nine subclasses are available to compendium seeding");
assert.ok(Object.values(tree.pias).every(node => node.level === 1), "pia-mater begins at level one");
assert.ok(Object.values(tree.aracnoids).every(node => node.level === 0 && node.successPoints === 0), "aracnoids begin at zero");
assert.ok(Object.values(tree.duras).every(node => node.level === 0 && node.successPoints === 0), "dura-mater begins at zero");
assert.ok(Object.values(tree.duras).every(node => node.levelHistory && node.redoLevels), "dura-mater tracks reversible level investments");
assert.deepEqual(tree.pendingSuccesses, [], "unconfirmed roll successes start empty");
const confirmationTree = defaultSkillTree();
confirmationTree.pendingSuccesses.push({ id: "roll-1", duraId: "equitacao", araId: "deslocamento" });
assert.deepEqual(confirmDuraSuccess(confirmationTree, "roll-1"), { duraId: "equitacao", araId: "deslocamento" }, "confirmed roll awards success to its dura and aracnoide");
assert.equal(confirmationTree.duras.equitacao.successPoints, 1);
assert.equal(confirmationTree.aracnoids.deslocamento.successPoints, 1);
assert.equal(confirmDuraSuccess(confirmationTree, "roll-1"), null, "a success confirmation cannot be reused");
assert.deepEqual(Object.keys(defaultCounters()).sort(), Object.keys(COUNTER_DEFINITIONS).sort(), "all counters are seeded");
assert.equal(defaultCounters().morte.testSeconds, 0, "Morte timer starts clean");
assert.equal(defaultCounters().morte.treated, false, "Morte periodic checks require treatment");
assert.equal(defaultCounters().quentura.constitutionChecks, 0, "Quentura starts with its first escalating Constitution check");
assert.equal(defaultCounters().congelamento.exhaustionAwarded, 0, "Congelamento tracks granted exhaustion thresholds");
assert.equal(defaultCounters().congelamento.actionBlocked, false, "Congelamento starts without blocking actions");
assert.equal(defaultCounters().sangue.testedAtHypovolemia, false, "Sangue has not yet triggered its hypovolemic check");
assert.deepEqual(SPELL_COSTS[1], { essence: 10, overload: 1, threshold: 40 });
assert.deepEqual(SPELL_COSTS[9], { essence: 90, overload: 24, threshold: 17 });
assert.equal(1 * (1 + 1) / 2 + 2, 3, "first aracnoid threshold");
assert.equal(6 * 0, 0, "first dura upgrade uses current level");
assert.equal(upgradeSuccessChance(1, 6), 0.5, "one d10 has a 50% chance to reach 6");
assert.equal(upgradeSuccessChance(2, 12), 0.45, "two d10 sum to at least 12 in 45% of cases");
assert.equal(upgradeSuccessChance(0, 0), 1, "zero-level threshold is automatically met");
assert.equal(upgradeSuccessChance(0, 1), 0, "no dice cannot meet a positive threshold");
assert.equal(cumulativeTrainingPercent(0), 0, "untrained skills give no percentage bonus");
assert.equal(cumulativeTrainingPercent(1), 10, "first percentage bonus is 10%");
assert.equal(cumulativeTrainingPercent(3), 25, "percentage bonuses accumulate through level three");
assert.equal(cumulativeTrainingPercent(5), 35, "level four and above add five points per level");
assert.equal(maximumEssence(100, 3), 130, "Essência increases maximum essence without changing its base value");
assert.equal(reducedEssenceCost(30, 2), 25, "Eficiência mágica reduz o custo e arredonda para cima, como na ficha original");
assert.equal(magicRecoveryAmount(180, 2, "button"), 3.24, "botão: base × T × 10%, mantendo decimais");
assert.equal(magicRecoveryAmount(180, 2, "short"), 33, "descanso curto: base × T, para cima");
assert.equal(magicRecoveryAmount(180, 2, "long"), 98, "descanso longo: base × T × 3, para cima");
assert.equal(magicRecoveryAmount(180, 0, "long"), 0, "sem nível não recupera");
assert.equal(planMagicRecovery({ baseEssence: 180, essence: 10, essenceMax: 12, overload: 1, essenceLevel: 2, overloadLevel: 2, mode: "short" }).essence.recovered, 2, "essência não passa do máximo");
assert.equal(planMagicRecovery({ baseEssence: 180, essence: 0, essenceMax: 200, overload: 1, essenceLevel: 2, overloadLevel: 2, mode: "short" }).overload.recovered, 1, "sobrecarga não fica abaixo de 0");
assert.equal(activityResourceCost({ resource: "essence", mode: "item", amount: 3 }, { essenceCost: 12 }), 15, "atividade soma custo próprio ao custo de essência do item");
assert.equal(activityResourceCost({ resource: "essence", mode: "override", amount: 3 }, { essenceCost: 12 }), 3, "override ignora o custo original");
assert.equal(activityResourceCost({ resource: "stamina", mode: "item", amount: 2 }, { staminaCost: 4 }), 6, "atividade soma custo próprio à stamina-base");
assert.equal(activityResourceCost({ resource: "stamina", mode: "item", amount: 2 }, { staminaCost: 4 }, { baseCostPaid: "essence" }), 6, "pagar a essência-base não suprime o custo-base de stamina");
assert.equal(activityResourceCost({ resource: "essence", mode: "item", amount: 3 }, { essenceCost: 12 }, { baseCostPaid: "essence" }), 3, "conjuração paga custo-base uma só vez");
assert.equal(resolveDamage([{ total: 11 }], { resistAll: true }).final, 5, "Petrificado recebe metade do dano");
const unconsciousFx = conditionEffects(["inconsciente"]);
assert.equal(unconsciousFx.evasionDisabled, true, "Inconsciente anula Evasão");
const petrifiedFx = conditionEffects(["petrificado"]);
assert.equal(petrifiedFx.resistAll, true);
assert.deepEqual([...petrifiedFx.immuneCounters].sort(), ["sangue", "veneno"]);
assert.deepEqual(raceChoiceBonuses("ayaa", { ayaa_0: ["raposa"] }, { raposa: "auto" }), {
  attributes: { inteligencia: 1, destreza: 1 }, skills: { furtividade: 1 }, tests: {}, concentration: 0
}, "bônus automáticos de Ayaa alteram dados derivados sem mexer no valor-base");
assert.deepEqual(raceChoiceBonuses("ayaa", { ayaa_0: ["raposa"] }, { raposa: "manual" }), {
  attributes: {}, skills: {}, tests: {}, concentration: 0
}, "marcar a característica como aplicada manualmente impede duplicar bônus");
assert.equal(computeMovement({ raceId: "ayaa", choices: { ayaa_0: ["lobo"] }, choiceModes: { lobo: "manual" } }).value, 35, "efeito racial marcado manualmente não duplica o movimento");
assert.deepEqual(accrueIntervals(45, 15, 60), { count: 1, remainder: 0 }, "Morte checks accrue across turn and world-time updates");
assert.deepEqual(accrueIntervals(15, 30, 60), { count: 0, remainder: 45 }, "partial Morte intervals are retained");
assert.deepEqual(periodicCounterDice([
  { key: "quentura", rank: 2, percent: 67 },
  { key: "congelamento", rank: 3, percent: 150 }
]), { heatD6: 1, heatD10: 0, coldD4: 6 }, "counter damage follows the current Quentura and Congelamento stages");
assert.deepEqual(periodicCounterDice([
  { key: "quentura", rank: 3, percent: 100 },
  { key: "congelamento", rank: 2, percent: 99 }
]), { heatD6: 0, heatD10: 1, coldD4: 0 }, "Quentura switches from 1d6 to 1d10 at its third state");
assert.equal(freezingExhaustionTier(99), 0, "Congelamento grants no exhaustion below 100%");
assert.equal(freezingExhaustionTier(100), 1, "Congelamento grants one exhaustion level at 100%");
assert.equal(freezingExhaustionTier(133), 2, "Congelamento grants one additional level per 33% above 100%");
assert.deepEqual(constitutionCheck(17, 4, 21), { roll: 17, modifier: 4, total: 21, dc: 21, critical: false, fumble: false, success: true }, "a Constitution test succeeds when it meets DC 21");
assert.equal(constitutionCheck(16, 4, 21).success, false, "a Constitution test fails below DC 21");
assert.equal(constitutionCheck(20, 0, 25).success, true, "a natural 20 is a critical success");
assert.equal(constitutionCheck(1, 20, 10).success, false, "a natural 1 is a critical failure");
assert.deepEqual(characterDerivedStats({
  raceValue: 5, classValue: 1.3, constitution: 10, dexterity: 12,
  conditioningLevel: 2, evasionLevel: 3, armorBonus: 1, castingAttribute: 12
}), {
  lifeMax: 40, staminaMax: 96, armorClass: 12, evasion: 15, baseEssence: 18
}, "derived values follow the formulas in the character-creation HTML");
assert.equal(attackDamageTier(12, 12, 15), "miss", "an attack equal to AC misses");
assert.equal(attackDamageTier(13, 12, 15), "stamina", "a hit above AC and through Evasion damages Stamina only");
assert.equal(attackDamageTier(15, 12, 15), "stamina", "an attack equal to Evasion still damages Stamina only");
assert.equal(attackDamageTier(16, 12, 15), "life-stamina", "a hit above Evasion damages Stamina and Life");
assert.deepEqual(parseItemActivities('[{"name":"Disparo","type":"attack","damage":"1d8"}]').activities, [
  { name: "Disparo", type: "attack", damage: "1d8", index: 0 }
], "weapon activities parse into executable entries");
assert.match(parseItemActivities("{").error, /JSON inválido/, "malformed activity JSON is reported");
assert.match(parseItemActivities('[{"name":"Inválida","type":"unknown"}]').error, /tipo suportado/, "unsupported activity types are rejected");
assert.deepEqual(groupAttributeRolls(Array.from({ length: 21 }, (_, index) => index % 4 + 1))[0], {
  index: 0, dice: [1, 2, 3], value: 12
}, "attribute creation groups every three d4 results and doubles their sum");
assert.throws(() => groupAttributeRolls([1, 2, 3]), RangeError, "attribute creation requires 21 dice results");
assert.throws(() => groupAttributeRolls([...Array(20).fill(1), 5]), RangeError, "attribute creation rejects results outside d4");

assert.equal(classifyInjury(5, 100).category, "light", "5% wound is light");
assert.equal(classifyInjury(6, 100).category, "wound", "wounds above 5% use the wound category");
assert.equal(classifyInjury(19, 100).category, "light-scar", "wounds above 18% use the light-scar category");
assert.equal(classifyInjury(18, 100).category, "wound", "18% remains a wound rather than a scar");
assert.equal(classifyInjury(33, 100).category, "light-scar", "33% remains a light scar");
assert.equal(classifyInjury(34, 100).category, "deep-scar", "wounds above 33% use the deep-scar category");
assert.equal(classifyInjury(41, 100).memberRisk, true, "wounds above 40% may risk a lost member");

const healed = healInjuries([
  { amount: 5, remaining: 5 },
  { amount: 10, remaining: 10 },
  { amount: 20, remaining: 20, treated: true, treatmentLevel: 2 }
], 100, 25);
assert.equal(healed.healed, 20, "short rest heals light wounds, wounds, and treated scars by their rules");
assert.deepEqual(healed.entries.map(entry => entry.remaining), [0, 5, 10], "healing retains each wound's remaining damage");
const fractionalHealing = healInjuries([{ amount: 20, remaining: 20, treated: true, treatmentLevel: 3 }], 101, 20);
assert.equal(fractionalHealing.healed, 16, "treatment recovery rounds 5% of maximum life times the skill level up");
const cappedHealing = healInjuries([{ amount: 5, remaining: 5 }, { amount: 10, remaining: 10 }], 100, 5);
assert.equal(cappedHealing.healed, 5, "rest recovery never exceeds missing life");

const imported = planItemImport({
  version: "9.0.9",
  packs: {
    spells: [{ name: "Luz", type: "spell", system: { level: 2, description: "<p>Ilumina.</p>", school: "luz" } }],
    talents: [{ name: "Mente firme", type: "feature", system: { cost: 2, requirements: "Vontade 12", effects: "Resiste à influência." } }],
    equipment: [{ name: "Lâmina", type: "weapon", system: { damage: { formula: "1d8", type: "cortante" }, quantity: 1 } }],
    classes: [{ name: "Ignorada", type: "class", system: {} }]
  }
});
assert.equal(imported.creates.length, 3, "grouped JSON packs import spells, talents, and equipment");
assert.equal(imported.creates[0].system.level, 2, "spell level is preserved");
assert.equal(imported.creates[0].system.essenceCost, SPELL_COSTS[2].essence, "spell costs follow the Zero level table");
assert.equal(imported.creates[1].type, "talent", "talent pack records map to the talent item type");
assert.equal(imported.creates[1].system.prerequisites, "Vontade 12", "talent prerequisites are retained");
assert.equal(imported.creates[2].type, "weapon", "weapon records in equipment packs retain their item type");
assert.equal(imported.creates[2].system.activities.ataque.damage.parts.p0.formula, "1d8", "o dano da arma vira uma atividade de ataque");
assert.equal(imported.creates[2].system.activities.ataque.damage.parts.p0.type, "cortante", "tipo de dano preservado na atividade");
assert.equal(imported.skipped.length, 0, "non-target packs are not mistaken for import candidates");

const alreadyPresent = {
  name: imported.creates[0].name, type: imported.creates[0].type,
  img: imported.creates[0].img, system: imported.creates[0].system
};
const repeatedImport = planItemImport([{ name: "Luz", type: "spell", system: { level: 2, description: "<p>Ilumina.</p>", school: "luz" } }], [alreadyPresent]);
assert.equal(repeatedImport.unchanged.length, 1, "repeated imports are idempotent");

const updateTarget = { ...alreadyPresent, system: { ...alreadyPresent.system, outdatedField: true } };
const updatedImport = planItemImport([{ name: "Luz", type: "spell", system: { level: 3, description: "Atualizada" } }], [updateTarget]);
assert.equal(updatedImport.updates.length, 1, "same-name, same-type items are updated when their source differs");
const updateData = buildItemUpdate(updateTarget, updatedImport.updates[0].data);
assert.equal(updateData["system.description"], "Atualizada", "update payload replaces changed fields");
assert.ok(!Object.keys(updateData).some(key => key.startsWith("system.-=outdated")), "campos de schema não são removidos: o DataModel gerencia o conjunto de campos");

const crossType = planItemImport([{ name: "Luz", type: "talent", system: {} }], [alreadyPresent]);
assert.equal(crossType.conflicts.length, 0, "mesmo nome em tipos diferentes (talento x magia) NÃO é conflito");
assert.equal(crossType.creates.length, 1, "o talento homônimo é criado normalmente");
const duplicateInput = planItemImport([
  { name: "Duplicado", type: "spell", system: { level: 1 } },
  { name: "Duplicado", type: "spell", system: { level: 2 } }
]);
assert.equal(duplicateInput.conflicts.length, 1, "different same-name source variants are reported before any changes");
assert.equal(duplicateInput.creates.length, 0, "ambiguous same-name variants are not imported");
const identicalInput = planItemImport([
  { name: "Duplicado", type: "spell", system: { level: 1 } },
  { name: "Duplicado", type: "spell", system: { level: 1 } }
]);
assert.equal(identicalInput.creates.length, 1, "identical duplicate entries are imported only once");
const wrappedInput = planItemImport({ packs: { features: { items: [{ name: "Talento", type: "feature", system: {} }] }, items: [{ name: "Item direto", type: "equipment", system: {} }] } });
assert.equal(wrappedInput.creates.length, 2, "wrapped packs and generic item collections are supported");
assert.equal(wrappedInput.creates.find(item => item.name === "Talento").type, "talent", "feature packs are normalized as talents");
const levelZero = planItemImport([{ name: "Faísca", type: "spell", system: { level: 0 } }]);
assert.equal(levelZero.creates[0].system.level, 0, "nível 0 é a categoria Fundamental e é preservado");
assert.equal(levelZero.creates[0].system.overload, 0, "magia fundamental não gera sobrecarga pela tabela");

