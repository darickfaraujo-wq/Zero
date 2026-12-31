/**
 * Ator do sistema Zero: derivados, criação, árvore de perícias, magia, combate, aspectos e tempo.
 */
import { consumableState } from "../rules/activities.mjs";
import { canStore, carriedWeight, carryCapacity, carryView, containerSummaries } from "../rules/carry.mjs";
import { anchorFor, combatState, durationLeft, unitLabel } from "../rules/duration.mjs";
import { combatOf } from "../combat/durations.mjs";
import { ASPECT_MAX_KEYS, ATTRIBUTES, CLASS_VALUE_FALLBACK, COUNTER_DEFINITIONS, DEFAULT_ASPECT_MAX, SPELL_COSTS, TREE_INDEX, BLOOD_REGEN, ZERO_ID, defaultCounters, defaultSkillTree } from "../data/zero-data.mjs";
import { n, integer, clamp, clone, esc, signed, slug, mergeDefaults, modifier as attrModifier, objectUpdate, parseAdjust, specKey } from "../util.mjs";
import {
  accrueIntervals, applyDamageReduction, attackDamageTier, characterDerivedStats, classifyInjury, confirmDuraSuccess as confirmDuraSuccessInTree,
  constitutionCheck, cumulativeTrainingPercent, freezingExhaustionTier, groupAttributeRolls, healInjuries,
  maximumEssence, overloadExhaustion, parseItemActivities, periodicCounterDice, physicalDamageReduction, planMagicRecovery,
  reducedEssenceCost, resolveArmor, upgradeSuccessChance
} from "../rules/zero-rules.mjs";
import {
  araLevelForTotal, araRequirement, araTotal, bestSpec, duraLevel, getTree, isLearned, levelForSpec, levelOf, limitedAttributeFor, normalizeTree, specNames,
  piaRequirement, resolveTraining, rollBlockReason, specLevel, stressFor
} from "../rules/tree.mjs";
import { COUNTER_ICONS, aspectChanges, bloodMaximum, computeAspectMaxima, counterCards, counterStage, counterTestRule, countersAreQuiet, hasLegacyCounterMax, interactionCards, interactionChanges, legacyCounterMigration } from "../rules/counters.mjs";
import { checkPrerequisites } from "../rules/prerequisites.mjs";
import { WOUND_INTERVALS, woundEffect, matchingWounds } from "../rules/wounds.mjs";
import { damageRollData, weaponModifier } from "../rules/items.mjs";
import { ActorBase, RollClass, randomID, removeKey } from "../compat.mjs";
import { catalogOrigin, normalizeOriginId, originList } from "./origins.mjs";
import { RACE_DETAILS } from "../data/races.mjs";
import { conditionEffects, testAdvantage } from "../data/conditions.mjs";
import { computeMovement, raceArmorBonus, raceChoiceBonuses, RACE_CHOICE_EFFECTS } from "../rules/movement.mjs";
import { isPhysicalDamage } from "./damage-types.mjs";
import { chat } from "../chat/chat.mjs";
import { chatButton, checkLineHtml } from "../chat/cards.mjs";
import { evaluateTest, postTest, rollPool, rollResults } from "./rolls.mjs";
import { requestGM, registerSocketHandler } from "../socket/socket.mjs";
import { ATTRIBUTE_ABBR } from "../data/zero-data.mjs";
import { CONDITIONS } from "../data/conditions.mjs";
import { prepareActivityUse, useActivity, applyPending, registerActivitySocketHandlers } from "./activities.mjs";

export function armorItemsOf(items) {
  return items.filter(item => item.type === "equipment" && item.system.equipped).map(item => ({
    name: item.name, armorBase: item.system.armorBase, armorAddsDex: item.system.armorAddsDex, armorClassBonus: item.system.armorClassBonus,
    armorDexMax: item.system.armorDexMax, damageReduction: item.system.damageReduction
  }));
}

export function derivedActorStats(system, items = []) {
  const race = catalogOrigin("races", system.details?.race);
  const subclass = catalogOrigin("subclasses", system.details?.subclass);
  // O valor de vida/stamina é da SUBCLASSE; se estiver ausente, usa o valor da classe de origem (mundos antigos).
  const classValue = n(subclass?.value) > 0 ? n(subclass.value) : n(CLASS_VALUE_FALLBACK[system.details?.class]);
  const tree = getTree(system.skillTree);
  const raceBonuses = raceChoiceBonuses(system.details?.race, system.details?.raceChoices, system.details?.raceChoiceEffects);
  const attributeValue = key => n(system.attributes?.[key]?.value) + n(raceBonuses.attributes[key]);
  const armor = resolveArmor(armorItemsOf(items), attributeValue("destreza"));
  return {
    ...characterDerivedStats({
      raceValue: race?.value, classValue,
      constitution: attributeValue("constituicao"), dexterity: attributeValue("destreza"),
      conditioningLevel: levelOf(tree, "condicionamento"), evasionLevel: levelOf(tree, "evasao"),
      armorBonus: armor.armorBonus + raceArmorBonus(system.details?.race, system.details?.raceChoices, system.details?.raceChoiceEffects), armorBase: armor.armorBase, armorAddsDex: armor.armorAddsDex, armorDexMax: armor.armorDexMax,
      castingAttribute: attributeValue(system.details?.castingAttribute)
    }),
    armorName: armor.armorName, armorBonus: armor.armorBonus, flatReduction: armor.flatReduction, raceBonuses
  };
}

const actorInActiveCombat = actor => {
  const combat = game.combat;
  return Boolean(combat?.started && combat.combatants.some(combatant => combatant.actor?.id === actor.id));
};

/** Avisos de recusa: exibem a notificação e retornam false (nunca o id da notificação, que é truthy). */
const warn = message => { ui.notifications.warn(message); return false; };
const fail = message => { ui.notifications.error(message); return false; };

/** Número para o chat: até 2 decimais, com vírgula. */
const fmtNumber = value => String(Math.round(n(value) * 100) / 100).replace(".", ",");

/** Linhas de essência/sobrecarga dos cartões de descanso: o que foi recuperado ou o motivo de não ter recuperado. */
const magicRecoveryLines = (plan, baseEssence) => {
  if (n(baseEssence) <= 0) return `<ul><li>Essência e sobrecarga: ${esc(plan.essence.reason)}.</li></ul>`;
  const line = (label, entry, sign) => `<li>${label}: ${entry.recovered > 0 ? `${sign}${fmtNumber(entry.recovered)}` : `sem recuperação (${esc(entry.reason)})`}</li>`;
  return `<ul>${line("Essência", plan.essence, "+")}${line("Sobrecarga", plan.overload, "−")}</ul>`;
};

const isZeroActor = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);

export class ZeroActor extends ActorBase() {
  /* ---------------------------------------------------------------- */
  /* Criação e dados derivados                                         */
  /* ---------------------------------------------------------------- */

  /** Valores iniciais só para atores NOVOS (cópias e importações trazem seus próprios dados). */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    // Visão do token ativada por padrão em personagens NOVOS (cópias e importações mantêm a própria configuração).
    if (this.type === "character" && data.prototypeToken?.sight?.enabled === undefined) {
      this.updateSource({ prototypeToken: { sight: { enabled: true } } });
    }
    if (data.system?.resources?.life?.max !== undefined) return;
    const system = this.system;
    const derived = derivedActorStats({ ...system, skillTree: defaultSkillTree() }, []);
    const now = game.time?.worldTime ?? 0;
    const tree = defaultSkillTree();
    for (const ara of Object.values(tree.aracnoids)) ara.lastWebRecovery = now;
    this.updateSource({
      system: {
        resources: { life: { value: derived.lifeMax, max: derived.lifeMax }, stamina: { value: derived.staminaMax, max: derived.staminaMax } },
        defense: { armorClass: derived.armorClass, evasion: derived.evasion },
        magic: { baseEssence: derived.baseEssence, essence: { value: derived.baseEssence, max: derived.baseEssence } },
        counterTime: { lastWorldTime: now, lastMorteTime: now, deathClockInitialized: true },
        skillTree: tree
      }
    });
  }

  get isCreature() { return this.type === "creature"; }
  /** Personagem ainda em criação (criaturas nunca estão). */
  get isCreating() { return !this.isCreature && this.system.details.created !== true; }

  prepareDerivedData() {
    super.prepareDerivedData();
    const system = this.system;
    const raceBonuses = raceChoiceBonuses(system.details?.race, system.details?.raceChoices, system.details?.raceChoiceEffects);
    for (const [key] of ATTRIBUTES) {
      const base = n(system.attributes[key].value), bonus = n(raceBonuses.attributes[key]);
      system.attributes[key].effectiveValue = base + bonus;
      system.attributes[key].raceBonus = bonus;
      system.attributes[key].mod = attrModifier(base + bonus);
    }
    if (!ATTRIBUTES.some(([key]) => key === system.details.castingAttribute)) system.details.castingAttribute = "inteligencia";
    const tree = normalizeTree(getTree(system.skillTree), { foldSpecs: !this.isCreature });
    system.skillTree = tree;
    system.raceSkillBonuses = raceBonuses.skills;
    const items = this.items.contents;
    system.conditions.active = [...new Set(system.conditions.active ?? [])];
    system.fx = conditionEffects(system.conditions.active, n(system.resources.exhaustion.value), { unconscious: system.conditions.unconscious });
    for (const [key, value] of Object.entries(raceBonuses.tests)) system.fx.tests[key] = (system.fx.tests[key] ?? 0) + value;
    system.fx.concentration += raceBonuses.concentration;
    system.counters = mergeDefaults(defaultCounters(), system.counters ?? {});
    // Máximo dos aspectos: raça → talentos ativos → ajuste manual. Só é calculado aqui; nada é gravado.
    const raceMax = this.isCreature ? {} : catalogOrigin("races", normalizeOriginId("races", system.details?.race))?.aspectMax ?? {};
    const aspectModifiers = items.filter(item => item.type === "talent" && item.isActive).flatMap(item => Array.isArray(item.system.aspectModifiers) ? item.system.aspectModifiers : []);
    const maxima = computeAspectMaxima({ raceMax, modifiers: aspectModifiers, overrides: Object.fromEntries(ASPECT_MAX_KEYS.map(key => [key, system.counters[key]?.maxOverride])) });
    system.counterMax = Object.fromEntries(Object.entries(maxima).map(([key, entry]) => [key, entry.value]));
    system.counterMaxInfo = maxima;
    system.counterCards = counterCards(system);
    system.interactions = interactionCards(system.counterCards);
    const immobilized = Boolean(system.counterCards.find(card => card.key === "congelamento")?.immobilized);

    if (this.isCreature) {
      // Criatura: valores informados direto na ficha.
      system.details.created = true;
      const manual = system.manual;
      system.resources.life.max = n(manual.lifeMax);
      system.resources.stamina.max = n(manual.staminaMax);
      system.defense.armorClass = integer(manual.armorClass);
      system.defense.evasion = integer(manual.evasion);
      system.defense.armorName = "";
      system.magic.baseEssence = n(manual.essenceMax);
      system.magic.essence.max = n(manual.essenceMax);
      system.movement = computeMovement({ raceId: "", manualBase: n(manual.movement), bonus: system.movementBonus, effects: system.fx, immobilized });
    } else {
      system.details.race = normalizeOriginId("races", system.details.race);
      system.details.class = normalizeOriginId("classes", system.details.class);
      system.details.subclass = normalizeOriginId("subclasses", system.details.subclass);
      system.points.available = Math.max(0, n(system.points.total) - n(system.points.spent));
      const derived = derivedActorStats(system, items);
      system.defense.armorClass = derived.armorClass;
      system.defense.evasion = derived.evasion;
      system.defense.armorBonus = derived.armorBonus;
      system.defense.armorName = derived.armorName;
      system.defense.flatReduction = derived.flatReduction; // redução fixa de dano das armaduras equipadas
      // Exaustão nível 4: Vida máxima pela metade; a perda por Morte também reduz o máximo.
      const baseLife = system.fx.halveLife ? Math.ceil(derived.lifeMax / 2) : derived.lifeMax;
      system.resources.life.max = Math.max(0, baseLife - Math.max(0, n(system.resources.life.maxLoss)));
      system.resources.stamina.max = derived.staminaMax;
      system.magic.baseEssence = derived.baseEssence;
      system.magic.essence.max = maximumEssence(derived.baseEssence, levelOf(tree, "essencia"));
      // Carga: peso de tudo que carrega × capacidade (Força efetiva × 15 + bônus manual); só informa, não aplica penalidades.
      system.carry = { ...carryView(carriedWeight(items), carryCapacity(system.attributes.forca.effectiveValue, system.carryBonus)), containers: containerSummaries(items) };
      system.movement = computeMovement({ raceId: system.details.race, choices: system.details.raceChoices, choiceModes: system.details.raceChoiceEffects, bonus: system.movementBonus, effects: system.fx, immobilized });
    }
    system.resources.life.value = clamp(system.resources.life.value, 0, system.resources.life.max);
    system.resources.stamina.value = clamp(system.resources.stamina.value, 0, system.resources.stamina.max);
    system.magic.essence.value = clamp(system.magic.essence.value, 0, system.magic.essence.max);
    system.defense.reductionPercent = physicalDamageReduction({
      constitutionPhysical: specLevel(tree, "constituicao", "Física"), defenseLevel: levelOf(tree, "defesa"), defending: system.defense.defending
    });
    // Canalizador vem só dos itens equipados (ex.: Catalizador), não de uma característica da ficha.
    system.magic.hasChannelizer = items.some(item => ["weapon", "equipment"].includes(item.type) && item.system.equipped && item.system.channeler);
    system.exhaustionFromOverload = this.overloadExhaustion(1);
  }

  getRollData() {
    const data = super.getRollData();
    const tree = this.system.skillTree;
    const initiative = this.attributeModifier("sabedoria") + (tree ? levelOf(tree, "iniciativa") - stressFor(tree.duras.iniciativa) : 0);
    return { ...data, initiative, mods: this.modifiers() };
  }

  attributeModifier(key) { return n(this.system.attributes?.[key]?.mod); }

  modifiers() {
    const mods = Object.fromEntries(ATTRIBUTES.map(([key]) => [key, this.attributeModifier(key)]));
    mods.conjuracao = this.attributeModifier(this.system.details?.castingAttribute);
    return mods;
  }

  /** Na criação não se usa dura-mater, habilidade nem magia: só se monta a ficha. */
  playBlockedReason() {
    return this.isCreating ? "Na criação do personagem não é possível usar dura-maters, habilidades ou magias. Finalize a criação primeiro." : "";
  }

  checkActionAllowed({ silent = false } = {}) {
    const say = message => { if (!silent) ui.notifications.warn(message); return false; };
    const fx = this.system.fx;
    if (this.system.conditions?.unconscious) return say("O personagem está inconsciente e não pode realizar ações.");
    if (fx?.noActions) return say(`Não pode realizar ações (${fx.names.join(", ")}).`);
    if (this.system.counters?.congelamento?.actionBlocked) return say("O personagem falhou no teste de Congelamento e não pode realizar ações nesta rodada.");
    return true;
  }

  /** Aplica um mutator à árvore e grava só as diferenças (incluindo remoções de chaves). */
  async updateTree(mutator, extra = {}) {
    const source = this._source.system.skillTree ?? {};
    const tree = getTree(source);
    await mutator(tree);
    const update = objectUpdate("system.skillTree", getTree(source), normalizeTree(tree, { foldSpecs: !this.isCreature }));
    return this.update({ ...update, ...extra });
  }

  /* ---------------------------------------------------------------- */
  /* Testes de aspecto / constituição                                  */
  /* ---------------------------------------------------------------- */

  async setAspectTestDc(key, value) {
    if (!game.user.isGM) return warn("Somente o mestre pode ajustar a CD dos testes de aspecto.");
    if (!["quentura", "sangue"].includes(key)) return fail("Este aspecto não possui ajuste manual de CD.");
    const dc = Math.max(0, integer(value));
    await this.update({ [`system.counters.${key}.testDcOverride`]: dc });
    return dc;
  }

  async resolveConstitutionCheck(dc, title, unconsciousReason, failureText) {
    const { roll, results } = await rollPool("1d20");
    const outcome = constitutionCheck(results[0], this.attributeModifier("constituicao"), dc);
    if (!outcome.success) await this.update({ "system.conditions.unconscious": true, "system.conditions.unconsciousReason": unconsciousReason });
    await chat(this, title, `<p>${esc(checkLineHtml({ roll: outcome.roll, modifier: outcome.modifier, total: outcome.total, dc: outcome.dc, success: outcome.success }))}</p><p><b>${outcome.success ? "Sucesso" : `Falha: ${esc(failureText)}`}</b></p>`, { rolls: [roll] });
    return outcome;
  }

  async resolveBloodTest() {
    const blood = this.system.counterCards?.find(card => card.key === "sangue");
    if (!blood || blood.percent > 50) return warn("O teste de hipovolemia só é feito com Sangue em 50% ou menos.");
    const raw = this.system.counters?.sangue ?? {};
    const dc = Math.max(1, integer(raw.testDcOverride) || 20 + 5 * integer(raw.constitutionChecks));
    await this.update({
      "system.counters.sangue.constitutionChecks": integer(raw.constitutionChecks) + 1,
      "system.counters.sangue.testedAtHypovolemia": true
    });
    return this.resolveConstitutionCheck(dc, "Teste de Sangue hipovolêmico", "Sangue hipovolêmico", "o personagem perde a consciência.");
  }

  async clearUnconscious() {
    if (!game.user.isGM) return warn("Somente o mestre pode registrar o despertar do personagem.");
    await this.update({ "system.conditions.unconscious": false, "system.conditions.unconsciousReason": "" });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Criação de personagem                                             */
  /* ---------------------------------------------------------------- */

  async rollInitialAttributes() {
    if (this.system.details?.created) { ui.notifications.warn("Os atributos não podem ser rolados novamente depois que o personagem for criado."); return null; }
    const { roll, results } = await rollPool("21d4");
    const attributeRolls = groupAttributeRolls(results);
    const update = {
      "system.creation.attributeRolls": attributeRolls,
      "system.creation.assignments": Object.fromEntries(ATTRIBUTES.map(([key]) => [key, -1]))
    };
    for (const [key] of ATTRIBUTES) if (integer(this.system.creation?.assignments?.[key], -1) >= 0) update[`system.attributes.${key}.value`] = 10;
    await this.update(update);
    const lines = attributeRolls.map(entry => `<li>Rolagem ${entry.index + 1}: ${entry.dice.join(" + ")} × 2 = <b>${entry.value}</b></li>`).join("");
    await chat(this, "Rolagem de atributos", `<p>Sete resultados de 3d4 × 2:</p><ol>${lines}</ol>`, { rolls: [roll] });
    return attributeRolls;
  }

  async assignInitialAttribute(key, index) {
    if (this.system.details?.created) { ui.notifications.warn("Os atributos não podem ser alterados pela rolagem depois que o personagem for criado."); return false; }
    if (!ATTRIBUTES.some(([attribute]) => attribute === key)) { ui.notifications.error("Atributo inválido para a criação do personagem."); return false; }
    const rollIndex = integer(index, -1);
    if (rollIndex < 0) {
      if (integer(this.system.creation?.assignments?.[key], -1) < 0) return false;
      await this.update({ [`system.creation.assignments.${key}`]: -1, [`system.attributes.${key}.value`]: 10 });
      return true;
    }
    const result = this.system.creation?.attributeRolls?.find(entry => integer(entry.index, -1) === rollIndex);
    if (!result) { ui.notifications.warn("Faça a rolagem dos atributos antes de atribuir os resultados."); return false; }
    const assignments = this.system.creation?.assignments ?? {};
    if (ATTRIBUTES.find(([attribute]) => attribute !== key && integer(assignments[attribute], -1) === rollIndex)) {
      ui.notifications.warn("Cada resultado só pode ser atribuído a um atributo."); return false;
    }
    await this.update({ [`system.creation.assignments.${key}`]: rollIndex, [`system.attributes.${key}.value`]: integer(result.value) });
    return true;
  }

  async finishCharacterCreation() {
    const creation = this.system.creation ?? {};
    if ((creation.attributeRolls ?? []).length !== 7) return warn("Faça as sete rolagens de atributos antes de finalizar a criação.");
    const incomplete = this.raceChoiceStatus().filter(rule => !rule.ok);
    if (incomplete.length) return warn(`Escolha as qualidades de raça: ${incomplete.map(rule => `${rule.title} (${rule.min === rule.max ? rule.min : `${rule.min} a ${rule.max}`})`).join("; ")}.`);
    const derived = derivedActorStats(this.system, this.items.contents);
    const essenceMax = maximumEssence(derived.baseEssence, levelOf(this.system.skillTree, "essencia"));
    await this.update({
      "system.details.created": true,
      "system.resources.life.value": derived.lifeMax, "system.resources.life.max": derived.lifeMax, "system.resources.life.maxLoss": 0,
      "system.resources.stamina.value": derived.staminaMax, "system.resources.stamina.max": derived.staminaMax,
      "system.magic.baseEssence": derived.baseEssence, "system.magic.essence.value": essenceMax, "system.magic.essence.max": essenceMax
    });
    await chat(this, "Criação concluída", "<p>Personagem pronto.</p>");
    return true;
  }

  async reopenCharacterCreation() {
    if (!game.user.isGM) return warn("Somente o mestre pode reabrir a criação do personagem.");
    await this.update({ "system.details.created": false });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Testes e evolução de perícias                                     */
  /* ---------------------------------------------------------------- */

  /** Vantagens líquidas: positivo = vantagens, negativo = desvantagens (acumuláveis; uma vantagem anula uma desvantagem). */
  _netAdvantage(base, { attribute = null, attack = false, concentration = false } = {}) {
    const fx = this.system.fx;
    let net = integer(base) + testAdvantage(fx, attribute) + (attack ? fx.attack : 0) + (concentration ? fx.concentration : 0);
    if (fx.annulAdvantages && net > 0) net = 0;
    return net;
  }

  /** Teste simples de atributo: 1d20 + modificador. Só se informam as vantagens líquidas. */
  async rollAttribute(key, { advantage = 0, sense = null, rollMode = null } = {}) {
    if (!this.checkActionAllowed()) return null;
    const label = ATTRIBUTES.find(([attribute]) => attribute === key)?.[1];
    if (!label) return null;
    const blocked = this.playBlockedReason();
    if (blocked) { warn(blocked); return null; }
    const net = this._netAdvantage(advantage, { attribute: key });
    const forced = this.system.fx.autoFail.has(key) || Boolean(sense && this.system.fx.autoFail.has(sense));
    const evaluated = await evaluateTest({ count: 1 + Math.abs(net), parts: [{ label: "mod", value: this.attributeModifier(key) }], dc: 1, mode: net < 0 ? "disadvantage" : net > 0 ? "advantage" : "normal", forcedFailure: forced });
    evaluated.result.hideDc = true;
    await postTest(this, `Teste de ${label}`, evaluated, { notes: forced ? ["Falha automática por condição."] : [], rollMode });
    return evaluated.result;
  }

  /**
   * Teste de dura-mater: 1d20 (melhor dado entre os dados da pia-mater) + atributo + nível − estresse.
   * `advantage` = vantagens líquidas informadas; condições, aspectos e exaustão somam sozinhos.
   * Cria um botão para o jogador confirmar o sucesso (ponto de sucesso) quando `confirm` não for falso.
   */
  async rollDura(duraId, {
    advantage = 0, web = { type: "none", amount: 0 }, postToChat = true, allowPassive = false, attack = false,
    attributeMod = null, attributeLabel = "", bonus = 0, bonusLabel = "bônus", confirm = true, dc = null, confirmLabel = "", sense = null, spec = null, rollMode = null
  } = {}) {
    if (!this.checkActionAllowed()) return null;
    const blocked = this.playBlockedReason();
    if (blocked) { warn(blocked); return null; }
    const definition = TREE_INDEX.duras[duraId];
    if (!definition) return null;
    const noDc = dc === null || dc === undefined;
    const tree = getTree(this.system.skillTree), dura = tree.duras[duraId], ara = tree.aracnoids[definition.araId], pia = tree.pias[definition.piaId];
    const block = rollBlockReason(definition, dura, { allowPassive });
    if (block) { ui.notifications.warn(block); return null; }

    const amount = Math.max(0, integer(web.amount));
    const stackAllowed = game.settings.get(ZERO_ID, "stackWeb");
    const spent = web.type === "none" ? 0 : Math.min(ara.webUses, stackAllowed ? amount : Math.min(1, amount));
    const rule = counterTestRule(this.system.counterCards ?? counterCards(this.system), definition);
    const fx = this.system.fx;
    const net = this._netAdvantage(advantage - (rule.disadvantaged ? 1 : 0), { attribute: definition.attribute, attack, concentration: duraId === "concentracao_magica" });
    const forcedFailure = rule.automaticFailure || fx.autoFail.has(definition.attribute) || Boolean(sense && fx.autoFail.has(sense)) || (duraId === "concentracao_magica" && fx.concentrationImpossible);
    // Com especializações, o teste soma o nível de UMA delas (a escolhida; no acerto, a de maior nível se nenhuma foi informada)
    // e não a soma de todas. Sem escolha e fora de um acerto, vale o nível da dura-mater (a soma).
    const ownedSpecs = Object.keys(dura.specs ?? {});
    const usedSpec = spec && (ownedSpecs.includes(spec) || definition.specs.includes(spec)) ? spec : (attack && ownedSpecs.length ? bestSpec(dura) : null);
    const level = levelForSpec(dura, usedSpec) + n(raceChoiceBonuses(this.system.details?.race, this.system.details?.raceChoices, this.system.details?.raceChoiceEffects).skills[duraId]), stress = stressFor(dura);
    const count = Math.max(1, integer(pia.level) + Math.abs(net));
    const fullAttributeValue = attributeMod ?? this.attributeModifier(definition.attribute);
    const attributeValue = Math.trunc(n(fullAttributeValue) / 2);
    const parts = [
      { label: attributeLabel || definition.attribute.slice(0, 3), value: attributeValue },
      { label: "nível", value: level }, { label: "estresse", value: -stress }
    ];
    if (n(bonus)) parts.push({ label: bonusLabel, value: n(bonus) });

    const evaluated = await evaluateTest({
      count, parts, mode: net < 0 ? "disadvantage" : net > 0 ? "advantage" : "normal", forcedFailure,
      dc: noDc ? 1 : Math.max(1, integer(dc) - (web.type === "success" ? spent : 0)),
      criticalTarget: 20 - (web.type === "critical" ? spent : 0),
      requiredCriticalDice: Math.max(1, count - (web.type === "dice" ? spent : 0))
    });
    const { result } = evaluated;
    if (noDc) result.hideDc = true;
    const practiceOnly = game.settings.get(ZERO_ID, "practiceOnly") && definition.practice;
    const confirmationId = confirm && !practiceOnly ? randomID() : null;
    const now = n(game.time?.worldTime);
    if (spent || confirmationId) {
      await this.updateTree(next => {
        const current = next.aracnoids[definition.araId];
        if (spent) {
          if (integer(current.webUses) >= integer(current.level)) current.lastWebRecovery = now;
          current.webUses -= spent;
        }
        if (confirmationId) next.pendingSuccesses.push({
          id: confirmationId, duraId, araId: definition.araId, duraLevel: duraLevel(dura), araLevel: integer(ara.level), createdAt: now
        });
      });
    }
    const notes = [];
    if (net) notes.push(`${Math.abs(net)} ${net > 0 ? (net === 1 ? "vantagem" : "vantagens") : (net === -1 ? "desvantagem" : "desvantagens")}`);
    if (usedSpec) notes.push(`Especialização ${usedSpec} (nível ${levelForSpec(dura, usedSpec)})`);
    if (stress) notes.push(`Estresse ${stress}`);
    if (forcedFailure) notes.push("Falha automática por condição ou aspecto.");
    if (spent) notes.push(`Teia usada: ${spent}`);
    const extraHtml = confirmationId
      ? `<div class="zero-chat-actions">${chatButton({ attr: "zero-success", value: confirmationId, actorUuid: this.uuid, extra: 'data-gm-only="true"', label: confirmLabel || `Confirmar sucesso: ${definition.name}` })}</div>` : "";
    if (postToChat) await postTest(this, definition.name, evaluated, { notes, extraHtml, rollMode });
    return { ...result, spec: usedSpec, confirmationId, roll: evaluated.roll, parts: evaluated.parts, notes, extraHtml, label: definition.name };
  }

  async confirmDuraSuccess(confirmationId) {
    if (!game.user.isGM) return warn("Somente o mestre pode confirmar acertos e sucessos.");
    const tree = getTree(this.system.skillTree);
    const pending = tree.pendingSuccesses.find(entry => entry.id === confirmationId);
    if (!pending) return warn("Este sucesso já foi confirmado ou não está mais disponível.");
    const dura = tree.duras[pending.duraId], ara = tree.aracnoids[pending.araId];
    if (!dura || !ara || duraLevel(dura) !== integer(pending.duraLevel) || integer(ara.level) !== integer(pending.araLevel)) {
      await this.updateTree(next => { next.pendingSuccesses = next.pendingSuccesses.filter(entry => entry.id !== confirmationId); });
      return warn("A ficha evoluiu desde o teste; a confirmação antiga foi descartada.");
    }
    let awarded = null;
    await this.updateTree(next => { awarded = confirmDuraSuccessInTree(next, confirmationId); });
    if (!awarded) return warn("Este sucesso já foi confirmado ou não está mais disponível.");
    await chat(this, "Sucesso confirmado", `<p>+1 ponto de sucesso para ${esc(TREE_INDEX.duras[awarded.duraId].name)} e ${esc(TREE_INDEX.aracnoids[awarded.araId].name)}.</p>`);
    return true;
  }

  /** Criação: 1 ponto compra 1 tentativa de evoluir uma dura-mater desta aracnoide. */
  async buyAttempt(araId) {
    const definition = TREE_INDEX.aracnoids[araId];
    if (!definition) return false;
    if (this.system.details?.created) return warn("Depois da criação, as tentativas vêm dos pontos de sucesso da aracnoide e não podem ser compradas.");
    if (n(this.system.points?.total) - n(this.system.points?.spent) < 1) return warn("Não há pontos disponíveis para comprar uma tentativa.");
    await this.updateTree(next => { next.aracnoids[araId].attempts += 1; }, { "system.points.spent": n(this.system.points?.spent) + 1 });
    await chat(this, `${definition.name}: tentativa comprada`, "<p>1 ponto gasto: +1 tentativa nesta aracnoide.</p>");
    return true;
  }

  /**
   * Gera tentativas a partir dos pontos de sucesso da aracnoide (d10 por ponto; acima de 5 é uma tentativa).
   * Os pontos de sucesso da aracnoide são consumidos; as tentativas ficam. Gerar de novo substitui as anteriores
   * (a ficha pede confirmação antes; pela API, use replace: true).
   */
  async generateAttempts(araId, { replace = false } = {}) {
    if (!this.checkActionAllowed()) return null;
    const definition = TREE_INDEX.aracnoids[araId];
    if (!definition) return false;
    if (this.isCreating) return warn("Na criação, as tentativas são compradas com pontos.");
    const tree = getTree(this.system.skillTree), ara = tree.aracnoids[araId];
    if (integer(ara.successPoints) < 1) return warn("Esta aracnoide não possui pontos de sucesso.");
    if (integer(ara.attempts) > 0 && !replace) return warn("Esta aracnoide já tem tentativas; confirme para substituí-las.");
    const { roll, results } = await rollPool(`${integer(ara.successPoints)}d10`);
    const gained = results.filter(value => value > 5).length;
    await this.updateTree(next => { next.aracnoids[araId].attempts = gained; next.aracnoids[araId].successPoints = 0; });
    await chat(this, `${definition.name}: tentativas`, `<p>${results.join(", ")} → <b>${gained}</b> tentativa(s).</p>${replace ? "<p>As tentativas anteriores foram substituídas.</p>" : ""}`, { rolls: [roll] });
    return gained;
  }

  async buyDuraSuccess(duraId) {
    if (this.system.details?.created) return warn("No modo de edição, sucessos vêm dos testes e não podem ser comprados com pontos.");
    const definition = TREE_INDEX.duras[duraId];
    if (!definition) return false;
    if (n(this.system.points?.total) - n(this.system.points?.spent) < 1) return warn("Não há pontos disponíveis para comprar um sucesso.");
    await this.updateTree(next => {
      next.duras[duraId].successPoints += 1;
      next.aracnoids[definition.araId].successPoints += 1;
    }, { "system.points.spent": n(this.system.points?.spent) + 1 });
    await chat(this, `${definition.name}: sucesso comprado`, "<p>1 ponto foi gasto para adicionar um ponto de sucesso à dura-mater e à aracnoide.</p>");
    return true;
  }

  /** Níveis de dura-mater limitados por atributo (Eficiência/Recuperações). */
  _levelCapMessage(duraId, nextLevel) {
    const limitedAttribute = limitedAttributeFor(duraId);
    if (!limitedAttribute) return "";
    const maximum = Math.max(0, integer(this.system.attributes?.[limitedAttribute]?.value));
    return nextLevel > maximum ? `O nível desta dura-mater não pode superar ${maximum}, o valor de ${limitedAttribute}.` : "";
  }

  _needsSpec(definition, dura) { return definition.specs.length > 0 || Object.keys(dura.specs ?? {}).length > 0; }

  /** O nível geral de uma dura-mater com especialização é a soma delas e não sobe sozinho: "__base" não é mais uma opção. */
  _specPick(spec) { return spec === "__base" ? null : spec; }

  /** Especializações que a dura-mater oferece (as da definição e as da ficha) com o nível de cada uma. */
  specChoices(duraId, { owned = false } = {}) {
    const definition = TREE_INDEX.duras[duraId], dura = getTree(this.system.skillTree).duras[duraId];
    if (!definition || !dura) return [];
    // `owned`: só as que o personagem tem (testes); sem isso, todas as que existem (evoluir/aprender)
    const names = owned ? Object.keys(dura.specs ?? {}) : specNames(definition, dura);
    return names.map(name => ({ name, level: levelForSpec(dura, name) }));
  }

  /** Sobe 1 nível na dura-mater (ou na especialização escolhida) e registra o histórico. */
  _applyLevelGain(current, spec, history) {
    const nextLevel = duraLevel(current) + 1;
    if (!spec && Object.keys(current.specs ?? {}).length) spec = bestSpec(current); // nunca sobe o nível geral de quem tem especialização
    if (spec) current.specs[specKey(spec)] = integer(current.specs[specKey(spec)]) + 1; else current.level += 1;
    current.levelHistory[nextLevel] = { ...history, ...(spec ? { spec: specKey(spec) } : {}) };
    delete current.redoLevels[nextLevel];
  }

  /** Aprender de 0 → 1 (marca V e qualquer perícia sem nível): custa 1 ponto, ou é grátis "na história" (mestre). */
  async learnDura(duraId, { spec = null, free = false } = {}) {
    const definition = TREE_INDEX.duras[duraId], tree = getTree(this.system.skillTree), dura = tree.duras[duraId];
    if (!definition || !dura) return false;
    if (duraLevel(dura) >= 1) return warn("Esta perícia já foi aprendida.");
    spec = this._specPick(spec);
    if (this._needsSpec(definition, dura) && !spec) return warn("Escolha a especialização que será aprendida.");
    const waived = free && game.user.isGM;
    const available = n(this.system.points?.total) - n(this.system.points?.spent);
    if (!waived && available < 1) return warn("Não há pontos disponíveis para aprender esta perícia.");
    await this.updateTree(next => this._applyLevelGain(next.duras[duraId], spec, { pointCost: waived ? 0 : 1, successPointsUsed: 0, attemptsUsed: 0 }),
      waived ? {} : { "system.points.spent": n(this.system.points?.spent) + 1 });
    await chat(this, `${definition.name}: aprendida`, `<p>Nível 1${spec ? ` em ${esc(spec)}` : ""}${waived ? " (aprendida na história, sem custo)" : " por 1 ponto"}.</p>`);
    return true;
  }

  /** `basis`: "general" calcula a dificuldade (6 × nível) pelo nível geral; "spec", pelo nível da especialização que sobe. */
  async upgradeDura(duraId, { useGreatSuccess = false, spec = null, basis = "general" } = {}) {
    const definition = TREE_INDEX.duras[duraId], tree = getTree(this.system.skillTree), dura = tree.duras[duraId];
    if (!definition || !dura) return false;
    const ara = tree.aracnoids[definition.araId];
    if (integer(ara.attempts) < 1) return warn("A aracnoide desta dura-mater não tem tentativas de evolução.");
    if (definition.learn && duraLevel(dura) < 1) return warn("Esta perícia precisa ser aprendida (nível 1) antes de evoluir.");
    if (integer(dura.successPoints) < 1) return warn("Esta dura-mater não possui pontos de sucesso.");
    spec = this._specPick(spec);
    if (this._needsSpec(definition, dura) && !spec) return warn("Escolha a especialização que sobe se a evolução der certo.");
    const difficultyLevel = basis === "spec" && spec ? levelForSpec(dura, specKey(spec)) : duraLevel(dura);
    const cap = this._levelCapMessage(duraId, duraLevel(dura) + 1);
    if (cap) return warn(cap);
    const great = useGreatSuccess && tree.greatSuccesses.includes(duraId);
    const { roll, results } = await rollPool(`${integer(dura.successPoints) * (great ? 2 : 1)}d10`);
    const total = results.reduce((sum, value) => sum + value, 0), target = 6 * difficultyLevel, success = total >= target;
    await this.updateTree(next => {
      if (great) next.greatSuccesses = next.greatSuccesses.filter(id => id !== duraId);
      const current = next.duras[duraId], currentAra = next.aracnoids[definition.araId];
      // Cada tentativa tenta evoluir uma dura-mater desta aracnoide. Falha gasta 1; sucesso zera todas.
      if (!success) { currentAra.attempts = Math.max(0, integer(currentAra.attempts) - 1); return; }
      this._applyLevelGain(current, spec, { pointCost: 0, successPointsUsed: integer(current.successPoints), attemptsUsed: integer(currentAra.attempts) });
      current.upgradeInvestment = 0; current.successPoints = 0; current.stress = 0; currentAra.attempts = 0;
    });
    await chat(this, `${definition.name}: evolução`, `<p>${results.join(" + ")} = <b>${total}</b> (necessário ${target}${spec ? ` · dificuldade pelo ${basis === "spec" ? `nível de ${esc(spec)}` : "nível da dura-mater"}` : ""}).</p><p><b>${success ? `Nível aumentado${spec ? ` em ${esc(spec)}` : ""}.` : "Falhou."}</b>${great ? " Grande sucesso usado." : ""}</p>`, { rolls: [roll] });
    return success;
  }

  /** Treino/estudo (marca I): não gasta tentativa; os pontos de sucesso da dura-mater se perdem, passe ou falhe. Aprendizado soma. */
  async trainDura(duraId, { spec = null, basis = "general" } = {}) {
    const definition = TREE_INDEX.duras[duraId], tree = getTree(this.system.skillTree), dura = tree.duras[duraId];
    const editing = this.system.details?.created === true;
    if (!definition?.practice) return warn("Só perícias marcadas com I evoluem por treino.");
    if (integer(dura.successPoints) < 1) return warn("Esta dura-mater não possui pontos de sucesso para treinar.");
    if (duraLevel(dura) < 1) return warn("Aprenda a perícia (nível 1) antes de treiná-la.");
    spec = this._specPick(spec);
    if (this._needsSpec(definition, dura) && !spec) return warn("Escolha a especialização que sobe se o treino der certo.");
    const difficultyLevel = basis === "spec" && spec ? levelForSpec(dura, specKey(spec)) : duraLevel(dura);
    const cap = this._levelCapMessage(duraId, duraLevel(dura) + 1);
    if (cap) return warn(cap);
    const bonus = levelOf(tree, "aprendizado");
    const { roll, results } = await rollPool(`${integer(dura.successPoints)}d10`);
    const outcome = resolveTraining({ successPoints: dura.successPoints, level: difficultyLevel, rolls: results, bonus });
    await this.updateTree(next => {
      const current = next.duras[duraId];
      if (outcome.success) this._applyLevelGain(current, spec, { pointCost: 0, successPointsUsed: integer(current.successPoints), attemptsUsed: 0 });
      current.successPoints = 0; current.stress = 0; current.upgradeInvestment = 0;
    });
    await chat(this, `${definition.name}: treino`, `<p>${results.join(" + ")}${bonus ? ` + ${bonus} (Aprendizado)` : ""} = <b>${outcome.total}</b>; necessário ≥ ${outcome.target}.</p><p><b>${outcome.success ? `Treino bem-sucedido: nível aumentado${spec ? ` em ${esc(spec)}` : ""}.` : "O treino não foi suficiente."}</b></p>`, { rolls: [roll] });
    return outcome.success;
  }

  async addCustomSpec(duraId, name) {
    const definition = TREE_INDEX.duras[duraId], key = specKey(name);
    if (!definition?.custom) return warn("Esta perícia não aceita especializações personalizadas (marca c).");
    if (!key) return false;
    await this.updateTree(next => { next.duras[duraId].specs[key] ??= 0; });
    return key;
  }

  async downgradeDura(duraId) {
    const definition = TREE_INDEX.duras[duraId], tree = getTree(this.system.skillTree), dura = tree.duras[duraId];
    if (!definition || !dura || duraLevel(dura) < 1) return warn("Esta dura-mater não possui nível para reverter.");
    const previousLevel = duraLevel(dura);
    const history = dura.levelHistory[previousLevel];
    const editing = this.system.details?.created === true;
    const refund = editing ? 0 : Math.min(n(this.system.points?.spent), Math.max(0, n(history?.pointCost)));
    await this.updateTree(next => {
      const current = next.duras[duraId];
      if (history) current.redoLevels[previousLevel] = { ...clone(history), pointCost: refund };
      delete current.levelHistory[previousLevel];
      const target = history?.spec && integer(current.specs[history.spec]) > 0 ? history.spec
        : integer(current.level) > 0 ? null
          : Object.entries(current.specs).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      if (target) current.specs[target] -= 1; else current.level -= 1;
      current.successPoints = 0; current.stress = 0; current.upgradeInvestment = 0;

      const ara = next.aracnoids[definition.araId], araDefinition = TREE_INDEX.aracnoids[definition.araId];
      const maxAraLevel = araLevelForTotal(araDefinition.duras.reduce((sum, item) => sum + levelOf(next, item.id), 0));
      if (integer(ara.level) > maxAraLevel) {
        ara.level = maxAraLevel; ara.successPoints = 0; ara.webUses = Math.min(integer(ara.webUses), maxAraLevel);
        for (const item of araDefinition.duras) next.duras[item.id].successPoints = 0;
      }
      const pia = next.pias[definition.piaId], piaDefinition = TREE_INDEX.pias[definition.piaId];
      const araLevels = piaDefinition.aracnoids.map(item => integer(next.aracnoids[item.id].level));
      const totalAraLevels = araLevels.reduce((sum, level) => sum + level, 0);
      const before = integer(pia.level);
      while (integer(pia.level) > 1 && (totalAraLevels < piaRequirement(integer(pia.level)) || Math.min(...araLevels) < integer(pia.level))) pia.level -= 1;
      if (integer(pia.level) < before) for (const araDef of piaDefinition.aracnoids) {
        next.aracnoids[araDef.id].successPoints = 0;
        for (const item of araDef.duras) { next.duras[item.id].successPoints = 0; next.duras[item.id].stress = 0; }
      }
    }, refund ? { "system.points.spent": Math.max(0, n(this.system.points?.spent) - refund) } : {});
    await chat(this, `${definition.name}: nível revertido`, `<p>Nível ${previousLevel} → ${previousLevel - 1}. ${refund ? `${refund} ponto(s) devolvido(s); o nível pode ser restaurado pelo mesmo custo, sem novos sucessos.` : "Não havia custo registrado para devolver neste nível."}</p>`);
    return true;
  }

  async restoreDuraLevel(duraId) {
    const definition = TREE_INDEX.duras[duraId], tree = getTree(this.system.skillTree), dura = tree.duras[duraId];
    const nextLevel = duraLevel(dura) + 1;
    const record = dura?.redoLevels?.[nextLevel];
    if (!definition || !record) return false;
    const editing = this.system.details?.created === true;
    const pointCost = editing ? 0 : Math.max(0, integer(record.pointCost));
    const cap = this._levelCapMessage(duraId, nextLevel);
    if (cap) return warn(cap);
    const available = n(this.system.points?.total) - n(this.system.points?.spent);
    if (!editing && available < pointCost) return warn(`São necessários ${pointCost} pontos para restaurar esse nível; disponíveis: ${available}.`);
    await this.updateTree(next => {
      const current = next.duras[duraId];
      if (record.spec) current.specs[record.spec] = integer(current.specs[record.spec]) + 1; else current.level += 1;
      current.successPoints = 0; current.stress = 0;
      current.levelHistory[nextLevel] = { ...clone(record), pointCost };
      delete current.redoLevels[nextLevel];
    }, !editing && pointCost ? { "system.points.spent": n(this.system.points?.spent) + pointCost } : {});
    await chat(this, `${definition.name}: nível restaurado`, `<p>Nível ${nextLevel} restaurado${editing ? "" : ` por ${pointCost} ponto(s)`}.</p>`);
    return true;
  }

  async upgradeAra(araId) {
    const definition = TREE_INDEX.aracnoids[araId], tree = getTree(this.system.skillTree), ara = tree.aracnoids[araId];
    if (!definition || !ara) return false;
    const target = integer(ara.level) + 1, required = araRequirement(target), total = araTotal(tree, araId);
    if (total < required) return warn(`São necessários ${required} níveis de dura-mater; atual: ${total}.`);
    await this.updateTree(next => {
      const current = next.aracnoids[araId];
      current.level = target; current.successPoints = 0; current.webUses = target; current.lastWebRecovery = n(game.time?.worldTime);
      for (const dura of definition.duras) { next.duras[dura.id].successPoints = 0; next.duras[dura.id].stress = 0; }
    });
    await chat(this, `${definition.name}: nível ${target}`, "<p>Pontos de sucesso da aracnoide e das dura-maters zerados.</p>");
    return true;
  }

  async upgradePia(piaId) {
    const definition = TREE_INDEX.pias[piaId], tree = getTree(this.system.skillTree), pia = tree.pias[piaId];
    if (!definition || !pia) return false;
    const target = integer(pia.level) + 1;
    const aras = definition.aracnoids.map(ara => tree.aracnoids[ara.id]);
    const total = aras.reduce((sum, ara) => sum + integer(ara.level), 0), required = piaRequirement(target);
    if (total < required || aras.some(ara => integer(ara.level) < target)) return warn(`Pia-mater exige ${required} níveis somados e todas as aracnoides no nível ${target}.`);
    await this.updateTree(next => {
      next.pias[piaId].level = target;
      for (const araDef of definition.aracnoids) {
        next.aracnoids[araDef.id].successPoints = 0;
        for (const dura of araDef.duras) { next.duras[dura.id].successPoints = 0; next.duras[dura.id].stress = 0; }
      }
    });
    await chat(this, `${definition.name}: nível ${target}`, "<p>Pontos de sucesso das aracnoides e dura-maters zerados.</p>");
    return true;
  }

  async grantGreatSuccess(duraId, replace = null) {
    if (!TREE_INDEX.duras[duraId]) return false;
    const tree = getTree(this.system.skillTree);
    if (tree.greatSuccesses.includes(duraId)) return warn("Esta dura-mater já possui um grande sucesso.");
    if (tree.greatSuccesses.length >= 2 && !tree.greatSuccesses.includes(replace)) return false;
    await this.updateTree(next => {
      if (next.greatSuccesses.length >= 2) next.greatSuccesses = next.greatSuccesses.filter(id => id !== replace);
      next.greatSuccesses.push(duraId);
    });
    return true;
  }

  async restoreWebs(worldTime = game.time?.worldTime ?? 0) {
    const now = n(worldTime);
    const tree = getTree(this.system.skillTree);
    const needs = Object.values(tree.aracnoids).some(ara => integer(ara.webUses) < integer(ara.level));
    if (!needs) return null;
    return this.updateTree(next => {
      for (const ara of Object.values(next.aracnoids)) {
        const last = n(ara.lastWebRecovery, now);
        const days = Math.max(0, Math.floor((now - last) / 86400));
        if (days) { ara.webUses = Math.min(integer(ara.level), integer(ara.webUses) + days); ara.lastWebRecovery = last + days * 86400; }
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Magia                                                             */
  /* ---------------------------------------------------------------- */

  /** Plano de recuperação (essência e sobrecarga) com os dados atuais da ficha. */
  _magicRecoveryPlan(mode) {
    const magic = this.system.magic ?? {}, tree = this.system.skillTree;
    return planMagicRecovery({
      baseEssence: magic.baseEssence, essence: magic.essence?.value, essenceMax: magic.essence?.max, overload: magic.overload,
      essenceLevel: levelOf(tree, "recuperacao_magica"), overloadLevel: levelOf(tree, "recuperacao_sobrecarregada"), mode
    });
  }

  /** Botão "Recuperar essência"/"Recuperar sobrecarga": valor fixo por clique (base × T × 10%), sem depender do tempo do mundo. */
  async _recoverMagicResource(key) {
    if (!this.isOwner && !game.user.isGM) return warn(`Você não tem permissão para recuperar ${key === "essence" ? "a essência" : "a sobrecarga"} deste personagem.`);
    if (actorInActiveCombat(this)) return warn(`${key === "essence" ? "A essência" : "A sobrecarga"} não pode ser recuperada durante o combate.`);
    const result = this._magicRecoveryPlan("button")[key], magic = this.system.magic ?? {};
    if (result.recovered <= 0) { warn(`Nada a recuperar: ${result.reason}.`); return { recovered: 0, reason: result.reason }; }
    const round = value => Math.round(value * 1e6) / 1e6;
    if (key === "essence") {
      const before = n(magic.essence?.value), after = round(before + result.recovered);
      await this.update({ "system.magic.essence.value": after });
      await chat(this, "Recuperação de essência", `<p>Essência: ${fmtNumber(before)} → ${fmtNumber(after)} (+${fmtNumber(result.recovered)}).</p>`);
    } else {
      const before = n(magic.overload), after = Math.max(0, round(before - result.recovered));
      await this.update({ "system.magic.overload": after });
      await chat(this, "Recuperação de sobrecarga", `<p>Sobrecarga: ${fmtNumber(before)} → ${fmtNumber(after)} (−${fmtNumber(result.recovered)}).</p>`);
    }
    return { recovered: result.recovered, reason: "" };
  }

  recoverEssence() { return this._recoverMagicResource("essence"); }
  recoverOverload() { return this._recoverMagicResource("overload"); }
  /** Compatibilidade com macros antigas: um clique de cada recuperação. */
  async recoverMagic() { return { essence: await this.recoverEssence(), overload: await this.recoverOverload() }; }

  /**
   * Exaustão por sobrecarga ao conjurar uma magia de nível `spellLevel`: +1 para cada limiar (nível 9 = 17 … nível 1 = 40) de nível
   * até o da magia que a sobrecarga TOTAL (já com a gerada pela própria magia) alcança. Magias fundamentais (nível 0) não geram.
   */
  overloadExhaustion(spellLevel, total = this.system.magic?.overload) { return overloadExhaustion(total, spellLevel, SPELL_COSTS); }

  /**
   * Conjura uma magia: paga essência, sobrecarga e exaustão e, em seguida, usa a atividade escolhida
   * (ou a única que a magia tiver).
   */
  async castZeroSpell(item, { activityId = null, advantage = 0, spec = null, attackChoices = null, rollMode = null, freeEssence = false, noOverload = false } = {}) {
    if (!item || item.type !== "spell") return warn("A magia selecionada não existe mais.");
    if (!this.checkActionAllowed()) return null;
    const blocked = this.playBlockedReason();
    if (blocked) return warn(blocked);
    if (n(item.system.cost) > 0 && !item.system.learned) return warn(`Aprenda ${item.name} (${item.system.cost} pt) antes de conjurar.`);
    if (this.system.fx.noSpeak && /\b(?:verbal|v)\b/i.test(String(item.system.components ?? ""))) return warn("A condição Mudo impede conjurar esta magia verbal.");
    const level = clamp(integer(item.system.level, 1), 0, 9);
    const table = level >= 1 ? SPELL_COSTS[level] : null;
    const magic = this.system.magic ?? {}, essence = n(magic.essence?.value);
    const efficiencyLevel = levelOf(this.system.skillTree, "eficiencia_magica");
    const efficiencyPercent = cumulativeTrainingPercent(efficiencyLevel);
    const baseCost = Number.isFinite(Number(item.system.essenceCost)) ? n(item.system.essenceCost) : (table?.essence ?? 0);
    const essenceCost = freeEssence ? 0 : reducedEssenceCost(baseCost, efficiencyLevel); // «sem essência»: escolhido ao conjurar
    const overload = table && !(freeEssence && noOverload) ? table.overload : 0; // fundamental (nível 0): nunca gera sobrecarga
    if (essence < essenceCost) return warn("Essência insuficiente para conjurar esta magia.");
    if (item.system.channelizerRequired && !magic.hasChannelizer) return warn("Esta magia requer um canalizador equipado.");
    const exhaustion = level >= 1 ? this.overloadExhaustion(level, n(magic.overload) + overload) : 0;
    // A atividade é validada e perguntada ANTES de cobrar a essência: carga consumível, multi-ataque e cancelamentos não custam nada.
    const activityIds = Object.keys(item.system.activities ?? {});
    const chosen = activityId ?? (activityIds.length === 1 ? activityIds[0] : null);
    let prepared = null;
    if (chosen && item.system.activities[chosen]) {
      prepared = await prepareActivityUse(this, item, item.system.activities[chosen], { attackChoices });
      if (!prepared) return null;
      if (prepared.error) return warn(prepared.error);
    }
    await this.update({
      "system.magic.essence.value": essence - essenceCost,
      "system.magic.overload": n(magic.overload) + overload,
      "system.resources.exhaustion.value": Math.max(0, integer(this.system.resources?.exhaustion?.value) + exhaustion)
    });
    const info = [item.system.time, item.system.range, item.system.target, item.system.duration].filter(Boolean).map(esc).join(" · ");
    await chat(this, `Conjuração: ${item.name}`,
      `<ul><li>${level === 0 ? "Magia fundamental" : `Magia nível ${level}`}</li><li>Essência: ${essence} → ${essence - essenceCost} (custo ${essenceCost}${efficiencyPercent ? `; redução de ${efficiencyPercent}%` : ""})</li><li>Sobrecarga: +${overload}</li>${exhaustion ? `<li><b>Exaustão: +${exhaustion}</b></li>` : ""}${info ? `<li>${info}</li>` : ""}</ul>${item.system.description ?? ""}`,
      { kind: "spell" });
    if (chosen) await this.useActivity(item, chosen, { advantage, spec, rollMode, baseCostPaid: "essence", prepared });
    return { level, essenceCost, overload, efficiencyPercent, exhaustion };
  }

  async swapSpellModification(item, material) {
    const actions = this.system.actions ?? {};
    if (["action", "bonus", "movement", "reaction"].some(key => n(actions[key]) < 1)) return warn("Trocar o material exige ação, ação rápida, movimento e reação disponíveis.");
    await item.update({ "system.modificationMaterial": material });
    await this.update({ "system.actions.action": 0, "system.actions.bonus": 0, "system.actions.movement": 0, "system.actions.reaction": 0 });
  }

  /* ---------------------------------------------------------------- */
  /* Talentos e magias: aprender, esquecer, upgrades                    */
  /* ---------------------------------------------------------------- */

  prerequisiteSnapshot() {
    const tree = this.system.skillTree;
    const ownedNames = new Set(), knownNames = new Set();
    for (const item of this.items) {
      knownNames.add(slug(item.name));
      if (!["talent", "spell"].includes(item.type) || !(item.system.learned || n(item.system.cost) === 0)) continue;
      ownedNames.add(slug(item.name));
      for (const index of item.system.upgradesBought ?? []) {
        const upgrade = item.system.upgrades?.[index];
        if (upgrade?.name) ownedNames.add(slug(upgrade.name));
      }
    }
    for (const item of game.items ?? []) knownNames.add(slug(item.name));
    return {
      attributes: Object.fromEntries(ATTRIBUTES.map(([key]) => [key, n(this.system.attributes[key].value)])),
      classId: this.system.details.class, subclassId: this.system.details.subclass,
      skillLevel: (duraId, spec) => spec ? specLevel(tree, duraId, spec) + 0 : levelOf(tree, duraId),
      ownedNames, knownNames
    };
  }

  checkItemPrerequisites(item, upgrade = null) {
    const source = upgrade ?? item.system;
    return checkPrerequisites(this.prerequisiteSnapshot(), {
      prerequisites: upgrade ? upgrade.requirements : source.prerequisites,
      prerequisiteRefs: upgrade ? upgrade.refs : source.prerequisiteRefs
    });
  }

  async learnItem(item, { force = false } = {}) {
    if (!["talent", "spell"].includes(item?.type) || item.parent !== this) return false;
    if (item.system.learned) return warn(`${item.name} já foi aprendido.`);
    const waived = force && game.user.isGM;
    const check = this.checkItemPrerequisites(item);
    if (!check.met && !waived) return warn(`Pré-requisitos não atendidos: ${check.missing.join("; ")}.`);
    const cost = n(item.system.cost);
    if (!waived && cost > n(this.system.points.available)) return warn(`Pontos insuficientes: ${item.name} custa ${cost} e há ${this.system.points.available} disponíveis.`);
    await item.update({ "system.learned": true, "system.paid": waived ? 0 : cost, "system.extra": { ...(item.system.extra ?? {}), free: waived } });
    if (!waived && cost) await this.update({ "system.points.spent": n(this.system.points.spent) + cost });
    await chat(this, `${item.name}: aprendido`, `<p>${waived ? "Concedido pelo mestre (sem custo)." : `${cost} ponto(s) gasto(s).`}</p>${check.warnings.length ? `<p><small>${check.warnings.map(esc).join("<br>")}</small></p>` : ""}`);
    return true;
  }

  async forgetItem(item) {
    if (!item?.system?.learned || item.parent !== this) return false;
    const refund = this._upgradePaid(item) + this._paidFor(item);
    await item.update({ "system.learned": false, "system.upgradesBought": [], "system.paid": 0 });
    await this.update({ "system.points.spent": Math.max(0, n(this.system.points.spent) - refund) });
    await chat(this, `${item.name}: esquecido`, `<p>${refund} ponto(s) devolvido(s).</p>`);
    return true;
  }

  _upgradePaid(item) {
    const bought = item.system.upgradesBought ?? [];
    if (!bought.length) return 0;
    if (item.system.upgradeCostMode === "unico") return n(item.system.upgradeCostSingle);
    return bought.reduce((sum, index) => sum + n(item.system.upgrades?.[index]?.cost), 0);
  }

  async buyUpgrade(item, index, { force = false } = {}) {
    const upgrade = item?.system?.upgrades?.[index];
    if (!upgrade) return false;
    if (!item.system.learned && n(item.system.cost) > 0) return warn(`Aprenda ${item.name} antes de comprar seus upgrades.`);
    const bought = item.system.upgradesBought ?? [];
    if (bought.includes(index)) return warn("Este upgrade já foi comprado.");
    const waived = force && game.user.isGM;
    const check = this.checkItemPrerequisites(item, upgrade);
    if (!check.met && !waived) return warn(`Pré-requisitos do upgrade não atendidos: ${check.missing.join("; ")}.`);
    const cost = item.system.upgradeCostMode === "unico" ? (bought.length ? 0 : n(item.system.upgradeCostSingle)) : n(upgrade.cost);
    if (!waived && cost > n(this.system.points.available)) return warn(`Pontos insuficientes: o upgrade custa ${cost}.`);
    await item.update({ "system.upgradesBought": [...bought, index] });
    if (!waived && cost) await this.update({ "system.points.spent": n(this.system.points.spent) + cost });
    await chat(this, `${item.name}: ${upgrade.name}`, `<p>Upgrade adquirido${waived ? " (concedido pelo mestre)" : ` por ${cost} ponto(s)`}.</p>`, { gmOnly: true });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Origens e itens rápidos                                            */
  /* ---------------------------------------------------------------- */

  async setOrigin(kind, id) {
    if (kind === "classes") {
      const classId = normalizeOriginId("classes", id);
      const valid = originList("subclasses").filter(origin => origin.classId === classId);
      const subclassId = valid.some(origin => origin.id === this.system.details.subclass) ? this.system.details.subclass : valid[0]?.id ?? "";
      return this.update({ "system.details.class": classId, "system.details.subclass": subclassId });
    }
    if (kind === "races") return this.update({ "system.details.race": normalizeOriginId("races", id) });
    if (kind === "subclasses") {
      const subclass = originList("subclasses").find(origin => origin.id === id);
      if (!subclass || subclass.classId !== this.system.details.class) return warn("A subclasse selecionada não pertence à classe atual.");
      return this.update({ "system.details.subclass": subclass.id });
    }
    return false;
  }

  async createQuickItem(type) {
    const defaults = {
      spell: { name: "Nova magia", img: "icons/magic/symbols/rune-sigil-black-pink.webp" },
      weapon: { name: "Nova arma", img: "icons/weapons/swords/sword-broad-steel.webp" },
      equipment: { name: "Novo equipamento", img: "icons/containers/chest/chest-simple-brown.webp" },
      talent: { name: "Novo talento", img: "icons/sundries/scrolls/scroll-rolled-brown.webp" },
      feature: { name: "Nova característica", img: "icons/sundries/scrolls/scroll-rolled-brown.webp" },
      condition: { name: "Nova condição", img: "icons/svg/aura.svg" },
      modification: { name: "Nova modificação", img: "icons/svg/item-bag.svg" }
    };
    const itemData = defaults[type];
    if (!itemData) return fail("Tipo de item inválido para criação rápida.");
    const [item] = await this.createEmbeddedDocuments("Item", [{ ...itemData, type }]);
    item.sheet.render(true);
    return item;
  }

  /* ---------------------------------------------------------------- */
  /* Ações por turno                                                   */
  /* ---------------------------------------------------------------- */

  async resetActions() {
    return this.update({ "system.actions.action": 1, "system.actions.bonus": 1, "system.actions.movement": 1, "system.actions.reaction": 1, "system.defense.defending": false });
  }

  async toggleAction(key) {
    if (!["action", "bonus", "movement", "reaction"].includes(key)) return false;
    return this.update({ [`system.actions.${key}`]: n(this.system.actions[key]) >= 1 ? 0 : 1 });
  }

  /* ---------------------------------------------------------------- */
  /* Atividades de itens                                                 */
  /* ---------------------------------------------------------------- */

  /** Usa uma atividade de um item (ataque, dano, salvaguarda, cura, efeito, utilidade). */
  useActivity(item, activityId, options = {}) { return useActivity(this, item, activityId, options); }

  /** Botão "Aplicar" do chat: aplica ao(s) alvo(s) selecionado(s) no momento do clique, perguntando antes. */
  async applyPending(pendingId) {
    if (!this.isOwner && !game.user.isGM) return warn("Você não tem permissão para aplicar esta atividade.");
    return applyPending(this, pendingId);
  }

  userTargets() {
    return [...new Set([...(game.user.targets ?? [])].map(token => token.actor).filter(isZeroActor))];
  }

  /** Cria um botão de confirmação de sucesso para uma dura-mater (ex.: Força mágica numa salvaguarda). */
  async createPendingConfirmation(duraId) {
    const definition = TREE_INDEX.duras[duraId];
    if (!definition) return null;
    if (game.settings.get(ZERO_ID, "practiceOnly") && definition.practice) return null;
    const tree = getTree(this.system.skillTree);
    const id = randomID();
    await this.updateTree(next => next.pendingSuccesses.push({
      id, duraId, araId: definition.araId, duraLevel: duraLevel(next.duras[duraId]), araLevel: integer(tree.aracnoids[definition.araId].level), createdAt: n(game.time?.worldTime)
    }));
    return id;
  }

  /** Altera um aspecto em qualquer ator; jogadores sem permissão pedem ao mestre ativo. */
  async changeAspect(key, amount, source = null) {
    if (this.isOwner || game.user.isGM) return this.adjustCounter(key, amount);
    return requestGM("adjustCounter", { targetUuid: this.uuid, key, amount, sourceUuid: source?.uuid ?? null });
  }

  async changeStamina(amount, source = null) {
    if (this.isOwner || game.user.isGM) return this._applyStaminaDelta(amount);
    return requestGM("staminaDelta", { targetUuid: this.uuid, amount, sourceUuid: source?.uuid ?? null });
  }

  async _applyStaminaDelta(amount) {
    const stamina = this.system.resources.stamina;
    return this.update({ "system.resources.stamina.value": clamp(n(stamina.value) + n(amount), 0, n(stamina.max)) });
  }

  /* ---------------------------------------------------------------- */
  /* Condições e sentidos                                                */
  /* ---------------------------------------------------------------- */

  async setCondition(id, on) {
    if (!CONDITIONS.some(condition => condition.id === id)) return false;
    const active = new Set(this.system.conditions.active ?? []);
    const had = active.has(id);
    if (on) active.add(id); else active.delete(id);
    if (!on) await this.clearEffectTimer("condition", id); // tirada à mão: a contagem antiga não pode encurtar a próxima
    if (had === Boolean(on)) return true;
    const update = { "system.conditions.active": [...active] };
    if (id === "inconsciente") update["system.conditions.unconscious"] = Boolean(on);
    await this.update(update);
    const condition = CONDITIONS.find(entry => entry.id === id);
    await chat(this, `Condição ${on ? "aplicada" : "removida"}: ${condition.name}`, `<p><b>${esc(condition.name)}</b></p>`, { whisper: this._notifyIds(), kind: "condition", subtitle: this.name });
    return true;
  }

  toggleCondition(id) { return this.setCondition(id, !(this.system.conditions.active ?? []).includes(id)); }

  async setSense(id, on, distance = 0) {
    if (on) return this.update({ [`system.senses.${id}`]: { distance: Math.max(0, integer(distance)) } });
    if (!(id in (this.system.senses ?? {}))) return this;
    return this.update(removeKey({}, "system.senses", id));
  }

  /* ---------------------------------------------------------------- */
  /* Vida e ferimentos                                                  */
  /* ---------------------------------------------------------------- */

  /**
   * Dano à Vida: a vida temporária absorve primeiro; só o que sobra reduz a Vida e vira ferimento no registro.
   * `ignoreTemp` (ferimento manual, perda máxima por Morte) não passa pela vida temporária.
   * Retorna null (dano zero) ou { value (dano que chegou à Vida), absorbed, updates }.
   */
  _lifeDamageUpdate(amount, { source = "", reason = "", location = "", damageType = "", continuous = false, ignoreTemp = false } = {}) {
    let value = Math.max(0, n(amount));
    if (continuous && (this.system.counterCards ?? counterCards(this.system)).find(card => card.key === "morte")?.rank >= 1) value *= 1.25;
    if (value <= 0) return null;
    const life = this.system.resources.life;
    const temp = ignoreTemp ? 0 : Math.max(0, n(life.temp));
    const absorbed = Math.min(temp, value), reaching = value - absorbed;
    const updates = {};
    if (absorbed > 0) updates["system.resources.life.temp"] = Math.round((temp - absorbed) * 1e6) / 1e6;
    if (reaching <= 0) return { value: 0, absorbed, updates };
    const injury = classifyInjury(reaching, life.max);
    const entry = {
      time: game.time?.worldTime ?? 0, amount: reaching, remaining: reaching, source, reason, location, damageType,
      treated: false, treatmentLevel: 0, injury: injury.category, percent: injury.percent, continuous, ...(absorbed > 0 ? { absorbed } : {})
    };
    updates["system.resources.life.value"] = Math.max(0, n(life.value) - reaching);
    updates["system.damageLog"] = [...(this.system.damageLog ?? []), entry].slice(-100);
    return { value: reaching, absorbed, updates };
  }

  /**
   * Marcas ativas no corpo: { id, name, uses (restantes), maxUses, duration, note, source }. Marcar de novo com o mesmo nome
   * renova a marca (não acumula).
   */
  async addMark({ name = "", uses = 0, duration = "", note = "", source = "", rounds = 0, unit = "rounds" } = {}) {
    const clean = String(name ?? "").trim();
    if (!clean) return warn("A marca precisa de um nome.");
    const count = Math.max(0, Math.trunc(n(uses)));
    const mark = { id: randomID(), name: clean, uses: count, maxUses: count, duration: String(duration || (Number(rounds) > 0 ? `${rounds} ${unitLabel(unit, Number(rounds))}` : "")), note: String(note ?? ""), source: String(source ?? ""), time: game.time?.worldTime ?? 0 };
    const others = (this.system.marks ?? []).filter(entry => entry.name !== clean);
    const replaced = others.length !== (this.system.marks ?? []).length;
    await this.update({ "system.marks": [...others, mark] });
    if (Number(rounds) > 0) await this.addEffectTimer({ kind: "mark", key: clean, rounds, unit, label: clean, source }); else await this.clearEffectTimer("mark", clean);
    await chat(this, replaced ? "Marca renovada" : "Marca no corpo", `<p><b>${esc(clean)}</b>${count ? ` · ${count} uso(s)` : ""}${mark.duration ? ` · ${esc(mark.duration)}` : ""}</p>`, { kind: "applied" });
    return mark;
  }

  /** Usa uma marca contada: gasta 1 uso e a remove quando acaba. Retorna os usos que restam (ou null se não existe). */
  async useMark(id) {
    const marks = this.system.marks ?? [], mark = marks.find(entry => entry.id === id);
    if (!mark) return warn("A marca não existe mais.");
    if (!(n(mark.uses) > 0)) return warn(`${mark.name} não tem usos contados: remova a marca quando acabar.`);
    const left = n(mark.uses) - 1;
    if (left <= 0) await this.clearEffectTimer("mark", mark.name);
    await this.update({ "system.marks": left > 0 ? marks.map(entry => entry.id === id ? { ...entry, uses: left } : entry) : marks.filter(entry => entry.id !== id) });
    await chat(this, left > 0 ? "Marca usada" : "Marca esgotada", `<p><b>${esc(mark.name)}</b>${left > 0 ? `: restam ${left} uso(s)` : " acabou e saiu do corpo"}</p>`, { kind: "applied" });
    return left;
  }

  async removeMark(id) {
    const marks = this.system.marks ?? [];
    const mark = marks.find(entry => entry.id === id);
    if (!mark) return false;
    await this.clearEffectTimer("mark", mark.name);
    await this.update({ "system.marks": marks.filter(entry => entry.id !== id) });
    return true;
  }

  /** Edita os campos de uma marca: usos restantes, duração e observação. */
  async editMark(id, { uses, duration, note } = {}) {
    const marks = this.system.marks ?? [];
    if (!marks.some(entry => entry.id === id)) return false;
    await this.update({ "system.marks": marks.map(entry => entry.id !== id ? entry : { ...entry, ...(uses !== undefined ? { uses: Math.max(0, Math.trunc(n(uses))) } : {}), ...(duration !== undefined ? { duration: String(duration) } : {}), ...(note !== undefined ? { note: String(note) } : {}) }) });
    return true;
  }

  /** Guarda um item em um contêiner do personagem (ou tira, com `containerId` vazio), respeitando slots e kg. */
  async storeItem(itemId, containerId = "") {
    const item = this.items.get(itemId);
    if (!item) return warn("O item não existe mais.");
    const verdict = canStore(this.items, itemId, containerId);
    if (!verdict.ok) return warn(verdict.reason);
    await item.update({ "system.containerId": containerId });
    return true;
  }

  /** Vida temporária: Necrose (Morte em estágio 1 ou mais) impede de receber. */
  get cannotReceiveTempLife() { return (this.system.counterCards ?? counterCards(this.system)).find(card => card.key === "morte")?.rank >= 1; }

  /**
   * Concede vida temporária. `mode` "highest" (padrão): não acumula, vale a maior; "add": soma à atual.
   * Retorna o novo valor ou false (sem efeito).
   */
  async grantTempLife(amount, { mode = "highest" } = {}) {
    const value = Math.max(0, n(amount));
    if (!value) return warn("A vida temporária precisa ser maior que zero.");
    if (this.cannotReceiveTempLife) return warn("Necrose: o alvo não pode receber vida temporária.");
    const current = Math.max(0, n(this.system.resources.life.temp));
    const next = Math.round((mode === "add" ? current + value : Math.max(current, value)) * 1e6) / 1e6;
    if (next === current) return warn(`Já tem ${next} de vida temporária (não acumula).`);
    await this.update({ "system.resources.life.temp": next });
    return next;
  }

  async applyLifeDamage(amount, meta = {}) {
    const built = this._lifeDamageUpdate(amount, meta);
    if (!built) { ui.notifications.warn("O dano vital precisa ser maior que zero."); return 0; }
    await this.update(built.updates);
    return built.value;
  }

  async applyHealing(amount) {
    const value = Math.max(0, n(amount));
    if (!value) return 0;
    const life = this.system.resources.life;
    await this.update({ "system.resources.life.value": clamp(n(life.value) + value, 0, n(life.max)) });
    return value;
  }

  async setMorteTreated(treated) {
    await this.update({ "system.counters.morte.treated": Boolean(treated), "system.counters.morte.testSeconds": 0 });
  }

  async resolveMorteChecks(count = 1) {
    const checks = Math.max(0, integer(count));
    if (!checks) return { checks: 0, successes: 0, failures: 0 };
    const cards = this.system.counterCards ?? counterCards(this.system);
    const death = cards.find(card => card.key === "morte"), blood = cards.find(card => card.key === "sangue");
    const disadvantaged = death?.rank >= 1 && blood?.rank >= 1 ? 1 + (death.rank >= 2 || blood.rank >= 2 ? 1 : 0) : 0;
    const dicePerCheck = 1 + disadvantaged;
    const { roll, results } = await rollPool(`${checks * dicePerCheck}d20`);
    const mod = this.attributeModifier("constituicao");
    const outcomes = [];
    for (let index = 0; index < checks; index++) {
      const dice = results.slice(index * dicePerCheck, (index + 1) * dicePerCheck);
      const chosen = disadvantaged ? Math.min(...dice) : Math.max(...dice);
      outcomes.push({ dice, chosen, total: chosen + mod, success: chosen + mod >= 15 });
    }
    const failures = outcomes.filter(outcome => !outcome.success).length, successes = checks - failures;
    let lifeLoss = 0, lifeMax = n(this.system.resources?.life?.max);
    const rolls = [roll];
    if (failures) {
      const damageRoll = await new (RollClass())(`${failures}d4`).evaluate();
      rolls.push(damageRoll);
      lifeLoss = n(damageRoll.total);
      lifeMax = Math.max(0, lifeMax - lifeLoss);
      const built = this._lifeDamageUpdate(lifeLoss, { source: "Morte", reason: `Falha em ${failures} teste(s) periódico(s) de Constituição`, ignoreTemp: true });
      await this.update({
        ...(built?.updates ?? {}),
        "system.resources.life.maxLoss": n(this.system.resources.life.maxLoss) + lifeLoss,
        "system.resources.life.value": Math.min(lifeMax, Math.max(0, n(this.system.resources.life.value) - lifeLoss))
      });
    }
    const displayed = outcomes.slice(0, 12).map(outcome => `${outcome.dice.join("/")}${outcome.dice.length > 1 ? ` → ${outcome.chosen}` : ""} ${signed(mod)} = ${outcome.total} (${outcome.success ? "sucesso" : "falha"})`);
    if (outcomes.length > displayed.length) displayed.push(`… e mais ${outcomes.length - displayed.length} teste(s)`);
    await chat(this, "Testes periódicos de Morte", `<p>${displayed.map(esc).join("<br>")}</p><p>CD 15 · Sucessos: ${successes} · Falhas: ${failures}${failures ? ` · Perda de Vida máxima: ${lifeLoss}; novo máximo ${lifeMax}.` : "; o efeito continua até tratamento."}</p>`, { rolls });
    return { checks, successes, failures, lifeLoss, lifeMax, outcomes };
  }

  /**
   * Trata uma ferida: marca como tratada, aplica a cura que o tratamento deu (reduz o que falta curar e devolve Vida)
   * e define em quais descansos (curto, longo ou ambos) vale o bônus de cura.
   */
  async treatInjury(index, { heal = 0, short = false, long = false, level = 1 } = {}) {
    const log = clone(this.system.damageLog ?? []), entry = log[integer(index, -1)];
    if (!entry) return false;
    const healed = Math.min(Math.max(0, n(heal)), Math.max(0, n(entry.remaining ?? entry.amount)));
    entry.remaining = Math.max(0, n(entry.remaining ?? entry.amount) - healed);
    entry.treated = true;
    entry.restBonus = { short: Boolean(short), long: Boolean(long) };
    entry.treatmentLevel = Math.max(1, integer(level, 1));
    const life = this.system.resources.life;
    const updates = { "system.damageLog": log };
    if (healed) updates["system.resources.life.value"] = clamp(n(life.value) + healed, 0, n(life.max));
    await this.update(updates);
    const bonus = [short ? "descanso curto" : "", long ? "descanso longo" : ""].filter(Boolean).join(" e ");
    await chat(this, "Ferida tratada", `<p>${esc(entry.source || "Ferida")}${entry.reason ? ` (${esc(entry.reason)})` : ""}: ${healed ? `curou <b>${healed}</b>` : "sem cura imediata"}${bonus ? `; bônus de ${bonus}` : "; sem bônus de descanso"}.</p>`, { whisper: this._notifyIds(), kind: "wound", subtitle: this.name });
    return true;
  }

  /** Cura uma ferida específica (uma cura mágica, por exemplo); `treat` registra também como tratamento. */
  async healInjury(index, amount, { treat = false, short = false, long = false } = {}) {
    const log = clone(this.system.damageLog ?? []), entry = log[integer(index, -1)];
    if (!entry) return 0;
    const healed = Math.min(Math.max(0, n(amount)), Math.max(0, n(entry.remaining ?? entry.amount)));
    entry.remaining = Math.max(0, n(entry.remaining ?? entry.amount) - healed);
    if (treat) { entry.treated = true; entry.restBonus = { short, long }; entry.treatmentLevel = Math.max(1, integer(entry.treatmentLevel, 1)); }
    const life = this.system.resources.life;
    await this.update({ "system.damageLog": log, "system.resources.life.value": clamp(n(life.value) + healed, 0, n(life.max)) });
    return healed;
  }

  async restInjuries({ long = false } = {}) {
    const life = this.system.resources?.life ?? { value: 0, max: 0 };
    const healing = healInjuries(this.system.damageLog ?? [], life.max, Math.max(0, n(life.max) - n(life.value)), long ? "long" : "short");
    const updates = {
      "system.damageLog": healing.entries,
      "system.resources.life.value": Math.min(n(life.max), n(life.value) + healing.healed)
    };
    // Descansos recuperam essência (curto = base × T; longo = base × T × 3) e sobrecarga, sempre sobre a essência inicial.
    const recovery = this._magicRecoveryPlan(long ? "long" : "short"), magic = this.system.magic ?? {};
    const essenceRecovered = recovery.essence.recovered, overloadRecovered = recovery.overload.recovered;
    if (essenceRecovered) updates["system.magic.essence.value"] = n(magic.essence?.value) + essenceRecovered;
    if (overloadRecovered) updates["system.magic.overload"] = Math.max(0, n(magic.overload) - overloadRecovered);
    if (long) { updates["system.actions.action"] = 1; updates["system.actions.bonus"] = 1; updates["system.actions.movement"] = 1; updates["system.actions.reaction"] = 1; }
    await this.update(updates);
    if (long) await this.updateTree(next => {
      const now = n(game.time?.worldTime);
      for (const ara of Object.values(next.aracnoids)) {
        ara.webUses = Math.min(integer(ara.level), integer(ara.webUses) + 1);
        ara.lastWebRecovery = now;
      }
    });
    // atividades consumíveis que reabastecem no descanso (ex.: habilidades "uma vez por descanso longo")
    const refilled = [];
    for (const item of this.items) {
      const itemUpdates = {};
      for (const [id, activity] of Object.entries(item.system.activities ?? {})) {
        const store = consumableState(activity);
        if (!store || !store.max || store.value >= store.max || !(store.rest === "short" || (store.rest === "long" && long))) continue;
        itemUpdates[`system.activities.${id}.consumable.value`] = store.max;
        refilled.push(`${item.name}: ${activity.name}`);
      }
      if (Object.keys(itemUpdates).length) await item.update(itemUpdates);
    }
    await chat(this, long ? "Descanso longo" : "Descanso curto", `<p>Ferimentos curados: <b>${healing.healed}</b>.</p>${magicRecoveryLines(recovery, n(magic.baseEssence))}${refilled.length ? `<p>Reabastecido: ${refilled.map(esc).join(" · ")}</p>` : ""}`);
    return { healed: healing.healed, essenceRecovered, overloadRecovered };
  }

  /* ---------------------------------------------------------------- */
  /* Aspectos (contadores)                                              */
  /* ---------------------------------------------------------------- */

  /** Usuários que devem ver avisos deste personagem: todos os GMs e quem é dono da ficha. */
  _notifyIds() {
    const ids = new Set();
    for (const user of game.users.filter(entry => entry.isGM || this.testUserPermission(entry, "OWNER"))) ids.add(user.id);
    return [...ids];
  }

  /** Mensagem sussurrada (mestre + donos) quando aspectos ou interações ativam, desativam ou mudam de estágio. */
  async _announceCounterChanges(beforeCards, afterCards, beforeInteractions) {
    const aspects = aspectChanges(beforeCards, afterCards);
    const interactions = interactionChanges(beforeInteractions, interactionCards(afterCards));
    const whisper = this._notifyIds();
    for (const change of aspects) {
      const measure = change.numeric ? `${Math.round(change.value * 100) / 100} / ${Math.round(change.reference * 100) / 100} (${Math.round(change.percent)}%)` : `${Math.round(change.percent)}%`;
      const title = change.kind === "activated" ? `Aspecto ativado: ${change.label}` : change.kind === "deactivated" ? `Aspecto desativado: ${change.label}` : `Aspecto mudou de estágio: ${change.label}`;
      await chat(this, title, `<p><b>${esc(change.to)}</b> (antes: ${esc(change.from)}).</p><p>Valor atual: ${esc(measure)}.</p>`, { whisper, kind: "aspect", subtitle: this.name });
    }
    for (const interaction of interactions) {
      const on = interaction.kind === "activated";
      await chat(this, `${on ? "Interação ativada" : "Interação desativada"}: ${interaction.name}`,
        `<p>${esc(interaction.description)}</p>${on ? `<div class="zero-chat-actions">${chatButton({ attr: "zero-interaction", value: interaction.id, actorUuid: this.uuid, label: "Confirmar consequência (mestre)" })}</div>` : ""}`,
        { whisper, kind: "aspect", subtitle: this.name });
    }
  }

  /** Ficha antiga (máximo em `reference`): converte uma única vez, de forma atômica, antes de qualquer alteração. */
  get hasLegacyCounterMax() { return Object.values(this.system.counters ?? {}).some(hasLegacyCounterMax); }

  async migrateAspectMax() {
    const changes = legacyCounterMigration(this.system.counters ?? {});
    if (!changes.length) return false;
    const updates = {};
    for (const change of changes) {
      if (change.value !== undefined) updates[`system.counters.${change.key}.value`] = change.value;
      if (change.maxOverride !== undefined) updates[`system.counters.${change.key}.maxOverride`] = change.maxOverride;
      removeKey(updates, `system.counters.${change.key}`, "reference");
    }
    await this.update(updates);
    return true;
  }

  async updateCounters(mutator, { interactionNotice = true } = {}) {
    if (this.hasLegacyCounterMax) await this.migrateAspectMax();
    const quietBefore = countersAreQuiet(this.system);
    const beforeCards = counterCards(this.system);
    const before = interactionCards(beforeCards);
    const counters = mergeDefaults(defaultCounters(), this.system.counters ?? {});
    const valuesBefore = Object.fromEntries(Object.entries(counters).map(([key, raw]) => [key, raw.value]));
    await mutator(counters);
    // Só valores alterados são limitados ao teto: o acumulado dos demais não é apagado quando o máximo diminui.
    for (const [key, raw] of Object.entries(counters)) if (raw.value !== valuesBefore[key]) raw.value = counterStage(key, raw, this.system).value;
    const update = { "system.counters": counters };
    if (quietBefore && !countersAreQuiet({ ...this.system, counters })) {
      const now = n(game.time?.worldTime);
      update["system.counterTime.lastWorldTime"] = now;
      update["system.counterTime.lastMorteTime"] = now;
      update["system.counterTime.deathClockInitialized"] = true;
    }
    await this.update(update);
    if (interactionNotice) await this._announceCounterChanges(beforeCards, counterCards({ ...this.system, counters }), before);
  }

  /** Aceita "+10"/"-5" (soma ao valor atual) ou "30" (define o valor). */
  async setCounterFromText(key, text) {
    if (!COUNTER_DEFINITIONS[key]) return false;
    const parsed = parseAdjust(text, this.system.counters?.[key]?.value);
    if (!parsed) return warn("Digite um número. Use + ou − para somar ao valor atual (ex.: +10).");
    return this.setCounterValue(key, parsed.value);
  }

  /** Ajuste manual do máximo (valor equivalente a 100%) de um aspecto numérico; prevalece sobre o cálculo por raça e talentos. */
  async setCounterMax(key, text) {
    if (!COUNTER_DEFINITIONS[key] || !ASPECT_MAX_KEYS.includes(key)) return warn("Sangue e Sombra usam porcentagem e não têm máximo editável.");
    if (this.hasLegacyCounterMax) await this.migrateAspectMax();
    const current = this.system.counterCards?.find(card => card.key === key)?.reference ?? DEFAULT_ASPECT_MAX;
    const parsed = parseAdjust(text, current);
    if (!parsed || parsed.value < 1) return warn("Digite um máximo maior que zero (use + ou − para somar ao atual).");
    await this.updateCounters(counters => { counters[key].maxOverride = Math.round(parsed.value * 100) / 100; }, { interactionNotice: true });
    return this.applyCounterConsequences(key);
  }

  /** Remove o ajuste manual: o máximo volta a ser o calculado (raça e talentos). */
  async clearCounterMax(key) {
    if (!ASPECT_MAX_KEYS.includes(key)) return false;
    if (this.hasLegacyCounterMax) await this.migrateAspectMax();
    if (!(n(this.system.counters?.[key]?.maxOverride) > 0)) return false;
    await this.updateCounters(counters => { counters[key].maxOverride = 0; }, { interactionNotice: true });
    return this.applyCounterConsequences(key);
  }

  async setCounterValue(key, value) {
    if (!COUNTER_DEFINITIONS[key]) return false;
    await this.updateCounters(counters => { counters[key].value = n(value); });
    return this.applyCounterConsequences(key);
  }

  async applyCounterConsequences(key) {
    const after = (this.system.counterCards ?? counterCards(this.system)).find(card => card.key === key);
    if (key === "sangue") {
      const blood = this.system.counters?.sangue ?? {};
      if (after?.percent > 50 && blood.testedAtHypovolemia) await this.update({ "system.counters.sangue.testedAtHypovolemia": false });
      else if (after?.percent <= 50 && !blood.testedAtHypovolemia) await this.resolveBloodTest();
      if (after?.percent <= 30 && n(this.system.resources?.life?.value) > 0) {
        await this.update({ "system.resources.life.value": 0 });
        await chat(this, "Sangue crítico", "<p>Sangue em 30% ou menos: Vida reduzida a 0.</p>");
      }
    }
    if (key === "morte" && after?.rank >= 3) {
      await this.updateCounters(counters => { counters.morte.value = Math.round(counterStage("morte", counters.morte, this.system).normalMax * 67) / 100; }, { interactionNotice: false });
      await this.update({ "system.resources.life.value": 0 });
      await chat(this, "Morte", "<p>Vida reduzida a 0; o contador de Morte voltou a 67% após a resolução.</p>");
    }
    if (key === "quentura" && after?.percent >= 150) {
      await this.update({ "system.resources.life.value": 0 });
      await chat(this, "Quentura fatal", "<p>Quentura atingiu 150%: Vida reduzida a 0.</p>");
    }
    if (key === "quentura") {
      const heat = this.system.counters?.quentura ?? {};
      if (after?.rank < 3 && heat.organFailureTested) await this.update({ "system.counters.quentura.organFailureTested": false });
      else if (after?.percent >= 100 && after.percent < 150 && !heat.organFailureTested) {
        await this.update({ "system.counters.quentura.organFailureTested": true });
        await this.resolveConstitutionCheck(21, "Falência nos órgãos por Quentura", "Falência nos órgãos", "o personagem perde a consciência até receber tratamento.");
      }
    }
    if (key === "congelamento") {
      const awarded = integer(this.system.counters?.congelamento?.exhaustionAwarded);
      const reached = freezingExhaustionTier(after?.percent);
      if (reached > awarded) {
        const gained = reached - awarded;
        await this.update({
          "system.resources.exhaustion.value": integer(this.system.resources?.exhaustion?.value) + gained,
          "system.counters.congelamento.exhaustionAwarded": reached
        });
        await chat(this, "Exaustão por Congelamento", `<p>Congelamento concedeu ${gained} nível(is) de exaustão por atingir ${Math.round(after.percent)}%.</p>`);
      }
      if (after?.rank < 3 && this.system.counters?.congelamento?.actionBlocked) await this.update({ "system.counters.congelamento.actionBlocked": false });
    }
    return true;
  }

  async adjustCounter(key, amount) {
    if (!COUNTER_DEFINITIONS[key]) return false;
    if (this.system.fx?.immuneCounters?.has(key)) return warn(`${this.system.fx.names.join(", ")} impede alterar ${COUNTER_DEFINITIONS[key].label}.`);
    const cards = this.system.counterCards ?? counterCards(this.system);
    const coldRank = cards.find(card => card.key === "congelamento")?.rank ?? 0;
    let applied = n(amount);
    if (key === "veneno" && applied > 0 && coldRank >= 1) {
      applied *= 2;
      if (coldRank === 1) applied = Math.min(applied, 3);
      if (coldRank === 2) applied = Math.min(applied, 6);
    }
    await this.updateCounters(counters => { counters[key].value = n(counters[key].value) + applied; });
    return this.applyCounterConsequences(key);
  }

  _formatChecks(outcomes) {
    const lines = outcomes.slice(0, 12).map(outcome => `${checkLineHtml(outcome)}`);
    if (outcomes.length > lines.length) lines.push(`… e mais ${outcomes.length - lines.length} teste(s)`);
    return lines.map(esc).join("<br>");
  }

  /** Contagens de duração (condições e marcas) deste personagem, com o que ainda resta. */
  get effectTimers() { return this.getFlag(ZERO_ID, "timers") ?? []; }

  async _saveTimers(timers) {
    if (timers.length) await this.setFlag(ZERO_ID, "timers", timers);
    else await this.unsetFlag(ZERO_ID, "timers");
  }

  /** Condição ou marca com duração em rodadas ou turnos: guarda a contagem (reaplicar reinicia). */
  async addEffectTimer({ kind, key, rounds, unit = "rounds", label = "", source = "" }) {
    const count = Math.trunc(Number(rounds) || 0);
    if (count <= 0 || !key) return;
    const timers = this.effectTimers.filter(timer => !(timer.kind === kind && timer.key === key));
    timers.push({ id: foundry.utils.randomID(), kind, key, duration: count, remaining: count, unit, ...anchorFor(combatState(combatOf(this))), label: label || key, source });
    await this._saveTimers(timers);
  }

  async clearEffectTimer(kind, key) {
    const timers = this.effectTimers;
    if (timers.some(timer => timer.kind === kind && timer.key === key)) await this._saveTimers(timers.filter(timer => !(timer.kind === kind && timer.key === key)));
  }

  /** Grava as contagens que continuam e encerra (removendo a condição ou marca) as que acabaram. */
  async _settleTimers(keep, ended) {
    await this._saveTimers(keep);
    for (const timer of ended) {
      if (timer.kind === "condition") await this.setCondition(timer.key, false);
      else { const mark = (this.system.marks ?? []).find(entry => entry.name === timer.key); if (mark) await this.removeMark(mark.id); }
      await chat(this, "Efeito terminou", `<p><b>${esc(timer.label)}</b> terminou em ${esc(this.name)}.</p>`, { kind: "applied", whisper: this._notifyIds() });
    }
  }

  /** Acompanha o combate a cada mudança de turno ou rodada. */
  async syncEffectTimers(state) {
    const timers = this.effectTimers;
    if (!timers.length || !state || state.round < 1) return;
    const keep = [], ended = [];
    let changed = false;
    for (const timer of timers) {
      if (!timer.combatId) { // aplicada fora de combate (ou de versão anterior): começa a contar agora
        const count = Math.trunc(n(timer.remaining));
        keep.push({ ...timer, duration: count, remaining: count, unit: timer.unit ?? "rounds", ...anchorFor(state) }); changed = true;
        continue;
      }
      const left = durationLeft(timer, state);
      if (left === null || (left > 0 && left === timer.remaining)) { keep.push(timer); continue; }
      (left > 0 ? keep : ended).push({ ...timer, remaining: left }); changed = true;
    }
    if (changed) await this._settleTimers(keep, ended);
  }

  /** O combate acabou: as durações contadas nele terminam. */
  async endEffectTimers(combatId) {
    const timers = this.effectTimers, ended = timers.filter(timer => timer.combatId === combatId);
    if (ended.length) await this._settleTimers(timers.filter(timer => timer.combatId !== combatId), ended);
  }

  /** Avanço manual de rodadas (botão da ficha). */
  async advanceEffectTimers(rounds = 1) {
    const timers = this.effectTimers;
    if (!timers.length || !rounds) return;
    const keep = [], ended = [];
    for (const timer of timers) {
      const remaining = timer.remaining - rounds;
      (remaining > 0 ? keep : ended).push({ ...timer, remaining, ...(timer.combatId ? { startRound: timer.startRound - rounds } : {}) });
    }
    await this._settleTimers(keep, ended);
  }

  async advanceCounterRounds(rounds = 1, { timers = true } = {}) {
    const count = Math.max(0, integer(rounds));
    if (!count) return;
    if (timers) await this.advanceEffectTimers(count); // no combate as durações seguem o turno (syncEffectTimers)
    const damageDice = { heatD6: 0, heatD10: 0, coldD4: 0 };
    const roundCards = this.system.counterCards ?? counterCards(this.system);
    const coldRank = roundCards.find(card => card.key === "congelamento")?.rank ?? 0;
    const heatRank = roundCards.find(card => card.key === "quentura")?.rank ?? 0;
    const allRolls = [];
    const coldRoll = coldRank >= 3 ? await rollPool(`${count}d20`) : null;
    const heatRoll = heatRank >= 1 ? await rollPool(`${count}d20`) : null;
    if (coldRoll) allRolls.push(coldRoll.roll);
    if (heatRoll) allRolls.push(heatRoll.roll);
    const coldRolls = coldRoll?.results ?? [], heatRolls = heatRoll?.results ?? [];
    const constitutionModifier = this.attributeModifier("constituicao");
    const coldOutcomes = [], heatOutcomes = [];
    let deathChecks = 0;
    await this.updateCounters(counters => {
      let coldIndex = 0, heatIndex = 0;
      for (let round = 0; round < count; round++) {
        const cards = counterCards({ ...this.system, counters });
        const periodic = periodicCounterDice(cards);
        for (const key of Object.keys(damageDice)) damageDice[key] += periodic[key];
        const heat = cards.find(card => card.key === "quentura"), heatCounter = counters.quentura;
        if (heat.rank >= 1) {
          const checkCount = integer(heatCounter.constitutionChecks);
          const dc = integer(heatCounter.testDcOverride) || 10 + 5 * checkCount;
          const outcome = constitutionCheck(heatRolls[heatIndex++], constitutionModifier, dc);
          heatCounter.constitutionChecks = checkCount + 1;
          heatOutcomes.push({ ...outcome, dc });
        } else { heatCounter.constitutionChecks = 0; heatCounter.organFailureTested = false; }
        const freezing = cards.find(card => card.key === "congelamento");
        if (freezing.rank >= 3) {
          const outcome = constitutionCheck(coldRolls[coldIndex++], constitutionModifier, 21);
          counters.congelamento.actionBlocked = !outcome.success;
          coldOutcomes.push({ ...outcome, dc: 21 });
        } else counters.congelamento.actionBlocked = false;
        const death = cards.find(card => card.key === "morte"), deathCounter = counters.morte;
        if (death.rank >= 2 && !deathCounter.treated) {
          const progress = accrueIntervals(deathCounter.testSeconds, 15, 60);
          deathCounter.testSeconds = progress.remainder;
          deathChecks += progress.count;
        } else deathCounter.testSeconds = 0;
        for (const card of cards) {
          const raw = counters[card.key];
          if (card.key === "sangue" || card.key === "sombra" || n(raw.value) <= 0) continue;
          if ((card.key === "radiante" || card.key === "congelamento") && card.rank >= 3) continue;
          raw.rounds = integer(raw.rounds) + 1;
          if (raw.rounds >= 2 * (2 ** card.rank)) { raw.value = Math.max(0, n(raw.value) - 1); raw.rounds = 0; }
        }
        const shadow = counters.sombra;
        if (!shadow.held) { shadow.rounds = integer(shadow.rounds) + 1; if (shadow.rounds >= 4) { shadow.value += 1.5; shadow.rounds = 0; } }
      }
    });

    if (heatOutcomes.length) {
      const failures = heatOutcomes.filter(outcome => !outcome.success).length;
      await chat(this, "Testes de Quentura", `<p>${this._formatChecks(heatOutcomes)}</p><p>Falhas: ${failures}.</p>`, { rolls: allRolls });
    }
    if (coldOutcomes.length) {
      const failures = coldOutcomes.filter(outcome => !outcome.success).length;
      await chat(this, "Testes de Congelamento", `<p>${this._formatChecks(coldOutcomes)}</p><p>CD 21 · Falhas: ${failures}.</p>`);
    }
    const heatTerms = [];
    if (damageDice.heatD6) heatTerms.push(`${damageDice.heatD6}d6`);
    if (damageDice.heatD10) heatTerms.push(`${damageDice.heatD10}d10`);
    if (heatTerms.length) {
      const roll = await new (RollClass())(heatTerms.join(" + ")).evaluate();
      const damage = await this.applyLifeDamage(roll.total, { source: "Quentura", reason: `Dano periódico em ${count} rodada(s)`, continuous: true });
      await chat(this, "Dano periódico de Quentura", `<p>${count} rodada(s): ${esc(roll.formula)} = ${roll.total}; dano direto à Vida: <b>${damage}</b>.</p>`, { rolls: [roll] });
    }
    if (damageDice.coldD4) {
      const roll = await new (RollClass())(`${damageDice.coldD4}d4`).evaluate();
      await chat(this, "Dano periódico de Congelamento", `<p>${count} rodada(s): ${esc(roll.formula)} = <b>${roll.total}</b>.</p>`, { rolls: [roll] });
    }
    await this.applyWoundEffects("round", count);
    await this.resolveMorteChecks(deathChecks);
  }

  /** Há algo a recuperar/contar? Atores "calmos" são ignorados pelo avanço do tempo do mundo. */
  /** Regras de efeito de ferida definidas pelo mestre (ligadas), opcionalmente de um intervalo. */
  woundRules(interval = null) {
    return (game.settings.get(ZERO_ID, "woundEffects") ?? []).filter(rule => rule.enabled !== false && (!interval || rule.interval === interval));
  }

  /** Aplica as regras de ferida de um intervalo, `times` vezes. */
  async applyWoundEffects(interval, times) {
    const rules = this.woundRules(interval);
    if (!rules.length || !integer(times)) return;
    const lines = [];
    for (const rule of rules) {
      const card = rule.target === "aspect" ? this.system.counterCards.find(entry => entry.key === rule.aspect) : null;
      const { delta, count } = woundEffect(rule, this.system.damageLog, times, { reference: card?.reference, lifeMax: this.system.resources.life.max, staminaMax: this.system.resources.stamina.max });
      if (!delta) continue;
      if (rule.target === "aspect" && COUNTER_DEFINITIONS[rule.aspect]) await this.adjustCounter(rule.aspect, delta);
      else if (rule.target === "life") { if (delta < 0) await this.applyLifeDamage(-delta, { source: "Ferida", reason: rule.label }); else await this.applyHealing(delta); }
      else if (rule.target === "stamina") await this._applyStaminaDelta(delta);
      else continue;
      lines.push(`${esc(rule.label)}: ${delta > 0 ? "+" : "−"}${Math.round(Math.abs(delta) * 10) / 10} (${count} ferida${count === 1 ? "" : "s"})`);
    }
    if (lines.length) await chat(this, "Efeito das feridas", `<ul>${lines.map(line => `<li>${line}</li>`).join("")}</ul>`, { whisper: this._notifyIds(), kind: "wound", subtitle: this.name });
  }

  /** Avança os relógios das regras por minuto/hora/dia, mantendo o resto de cada intervalo. */
  async advanceWoundClocks(now) {
    const clocks = clone(this.system.counterTime?.woundClock ?? {});
    const updates = {};
    const hasWounds = matchingWounds(this.system.damageLog, { }).length > 0;
    for (const interval of ["minute", "hour", "day"]) {
      const anchor = n(clocks[interval], now);
      if (!hasWounds || !this.woundRules(interval).length) { if (anchor !== now) updates[`system.counterTime.woundClock.${interval}`] = now; else if (!(interval in clocks)) updates[`system.counterTime.woundClock.${interval}`] = now; continue; }
      const seconds = WOUND_INTERVALS[interval], times = Math.floor(Math.max(0, now - anchor) / seconds);
      if (!(interval in clocks)) { updates[`system.counterTime.woundClock.${interval}`] = now; continue; }
      if (times > 0) { await this.applyWoundEffects(interval, times); updates[`system.counterTime.woundClock.${interval}`] = anchor + times * seconds; }
    }
    if (Object.keys(updates).length) await this.update(updates);
  }

  needsWorldTimeUpdate() {
    const tree = this.system.skillTree;
    const woundWatch = matchingWounds(this.system.damageLog, {}).length > 0 && ["minute", "hour", "day"].some(interval => this.woundRules(interval).length);
    return woundWatch || !countersAreQuiet(this.system)
      || Object.values(tree.aracnoids).some(ara => integer(ara.webUses) < integer(ara.level));
  }

  async advanceWorldTime(worldTime = game.time?.worldTime ?? 0) {
    if (!this.needsWorldTimeUpdate()) return;
    const prior = n(this.system.counterTime?.lastWorldTime, worldTime), now = n(worldTime), days = Math.max(0, Math.floor((now - prior) / 86400));
    const deathClockReady = this.system.counterTime?.deathClockInitialized === true;
    const priorMorteTime = n(this.system.counterTime?.lastMorteTime, now);
    const elapsedMorteTime = deathClockReady ? Math.max(0, now - priorMorteTime) : 0;
    const inCombat = actorInActiveCombat(this);
    let deathChecks = 0;
    if (days) await this.updateCounters(counters => {
      counters.sangue.value += (BLOOD_REGEN[this.system.details?.race] ?? BLOOD_REGEN.humano) * days;
      if (counterStage("radiante", counters.radiante, this.system).rank >= 3) counters.radiante.value += days;
    });
    if (days) await this.applyCounterConsequences("sangue");
    if (elapsedMorteTime && !inCombat) await this.updateCounters(counters => {
      const death = counterStage("morte", counters.morte, this.system), deathCounter = counters.morte;
      if (death.rank >= 2 && !deathCounter.treated) {
        const progress = accrueIntervals(deathCounter.testSeconds, elapsedMorteTime, 60);
        deathCounter.testSeconds = progress.remainder; deathChecks = progress.count;
      } else deathCounter.testSeconds = 0;
    });
    const timeUpdates = { "system.counterTime.lastMorteTime": now, "system.counterTime.deathClockInitialized": true };
    if (days) timeUpdates["system.counterTime.lastWorldTime"] = prior + days * 86400;
    await this.update(timeUpdates);
    await this.restoreWebs(now);
    await this.advanceWoundClocks(now);
    await this.resolveMorteChecks(deathChecks);
  }

  async restCounters() {
    if (this.system.counters?.sombra?.held) return warn("A Sombra não pode ser recuperada enquanto estiver em posse de alguém.");
    await this.updateCounters(counters => { counters.sombra.value = 100; counters.sombra.rounds = 0; });
  }

  async resolveInteraction(id) {
    if (id === "choque") {
      await this.updateCounters(counters => { counters.quentura.value -= 3; counters.congelamento.value -= 3; });
      return chat(this, "Choque Térmico confirmado", "<p>Quentura e Congelamento reduzidos em 3.</p>");
    }
    if (id === "combustao") return chat(this, "Combustão Espiritual confirmada", "<p>4d6 radiante e 4d6 necrótico (dobro com Morte no segundo estado).</p>");
    return chat(this, "Consequência confirmada", "<p>Interação confirmada.</p>");
  }

  /* ---------------------------------------------------------------- */
  /* Inserir itens: custo em pontos                                      */
  /* ---------------------------------------------------------------- */

  /** Pontos pagos por um item aprendido (itens antigos sem registro valem pelo custo, exceto os concedidos sem custo). */
  _paidFor(item) {
    if (n(item.system.paid) > 0) return n(item.system.paid);
    return item.system.extra?.free === true ? 0 : n(item.system.cost);
  }

  /** Talentos e magias custam pontos sempre; armas e equipamentos só durante a criação. */
  acquisitionCost(source) {
    const cost = n(source.system?.cost);
    if (["talent", "spell"].includes(source.type)) return cost;
    if (["weapon", "equipment"].includes(source.type)) return this.system.details.created ? 0 : cost;
    return 0;
  }

  canWaiveCost() { return game.user.isGM || game.settings.get(ZERO_ID, "playersFreeInsert") === true; }

  /**
   * Insere itens na ficha cobrando os pontos. `free` (mestre, ou jogadores se a configuração permitir) insere sem custo.
   * Talentos e magias entram já aprendidos; requisitos continuam valendo (o mestre pode ignorá-los ao inserir sem custo).
   */
  async acquireItems(sources, { free = false } = {}) {
    const waived = free && this.canWaiveCost();
    const ignoreRequirements = waived && game.user.isGM;
    const queue = [], blocked = [];
    let total = 0;
    for (const source of sources) {
      if (["race", "class", "subclass"].includes(source.type)) {
        const kind = source.type === "race" ? "races" : source.type === "class" ? "classes" : "subclasses";
        await this.setOrigin(kind, source.system.originId);
        continue;
      }
      const data = source.toObject ? source.toObject() : clone(source);
      delete data._id;
      data.system ??= {};
      if (["talent", "spell"].includes(data.type)) {
        const check = checkPrerequisites(this.prerequisiteSnapshot(), { prerequisites: data.system.prerequisites, prerequisiteRefs: data.system.prerequisiteRefs ?? [] });
        if (!check.met && !ignoreRequirements) { blocked.push(`${data.name}: faltam ${check.missing.join("; ")}`); continue; }
        data.system.learned = true;
        data.system.upgradesBought = [];
      }
      const cost = waived ? 0 : this.acquisitionCost(data);
      data.system.paid = cost;
      data.system.extra = { ...(data.system.extra ?? {}), free: waived };
      total += cost;
      queue.push({ data, cost });
    }
    if (blocked.length) warn(`Não inseridos: ${blocked.join(" | ")}`);
    if (!queue.length) return [];
    const available = n(this.system.points.available);
    if (!waived && total > available) { warn(`Pontos insuficientes: custo total ${total}, disponíveis ${available}.`); return []; }
    const created = await this.createEmbeddedDocuments("Item", queue.map(entry => entry.data));
    if (total) await this.update({ "system.points.spent": n(this.system.points.spent) + total });
    const lines = queue.map(entry => `<li>${esc(entry.data.name)} — ${entry.cost ? `${entry.cost} ponto(s)` : "sem custo"}</li>`).join("");
    await chat(this, "Itens inseridos", `<ul>${lines}</ul><p>${waived ? "Inseridos sem custo de pontos." : `Total: ${total} ponto(s). Disponíveis agora: ${Math.max(0, n(this.system.points.total) - n(this.system.points.spent))}.`}</p>`);
    return created;
  }

  /** Remove um item devolvendo os pontos pagos (armas/equipamentos só enquanto o personagem está em criação). */
  async removeItem(item) {
    if (["talent", "spell"].includes(item.type) && item.system.learned) await this.forgetItem(item);
    else if (["weapon", "equipment"].includes(item.type) && n(item.system.paid) > 0 && !this.system.details.created) {
      await this.update({ "system.points.spent": Math.max(0, n(this.system.points.spent) - n(item.system.paid)) });
    }
    await item.delete();
  }

  /* ---------------------------------------------------------------- */
  /* Favoritas, pontos concedidos, qualidades de raça                    */
  /* ---------------------------------------------------------------- */

  async toggleFavorite(duraId) {
    if (!TREE_INDEX.duras[duraId]) return false;
    const favorites = [...(this.system.favorites ?? [])];
    const index = favorites.indexOf(duraId);
    if (index >= 0) favorites.splice(index, 1); else favorites.push(duraId);
    await this.update({ "system.favorites": favorites });
    return index < 0;
  }

  /** Somente o mestre concede (ou retira) pontos. */
  async grantPoints(amount, reason = "") {
    if (!game.user.isGM) return warn("Somente o mestre pode conceder pontos.");
    const value = integer(amount);
    if (!value) return warn("Informe uma quantidade de pontos diferente de zero.");
    const oldTotal = n(this.system.points.total), spent = n(this.system.points.spent);
    const total = Math.max(0, oldTotal + value);
    const update = { "system.points.total": total };
    // Personagem que gastou além do total (ex.: 0/0 com pontos gastos): a concessão cobre o excesso,
    // para o valor atual subir exatamente o que foi concedido (disponível = total − gastos nunca fica abaixo de 0).
    if (value > 0 && spent > oldTotal) update["system.points.spent"] = oldTotal;
    await this.update(update);
    await chat(this, value > 0 ? "Pontos concedidos" : "Pontos retirados", `<p>${value > 0 ? "O mestre concedeu" : "O mestre retirou"} <b>${Math.abs(value)}</b> ponto(s).${reason ? ` Motivo: ${esc(reason)}.` : ""}</p><p>Total: ${total} · gastos: ${n(this.system.points.spent)} · disponíveis: ${Math.max(0, total - n(this.system.points.spent))}.</p>`, { whisper: this._notifyIds(), kind: "points", subtitle: this.name });
    return value;
  }

  raceChoiceStatus() {
    const chosen = this.system.details.raceChoices ?? {};
    const modes = this.system.details.raceChoiceEffects ?? {};
    return (RACE_DETAILS[this.system.details.race]?.choices ?? []).map(rule => {
      const selected = (chosen[rule.key] ?? []).filter(id => rule.options.some(option => option.id === id));
      return {
        ...rule, selected, ok: selected.length >= rule.min && selected.length <= rule.max,
        options: rule.options.map(option => {
          const effect = RACE_CHOICE_EFFECTS[`${this.system.details.race}:${option.id}`];
          return {
            ...option, effectMode: modes[option.id] ?? (effect ? "auto" : "none"),
            automaticAvailable: Boolean(effect), effectNote: effect?.incomplete ?? ""
          };
        })
      };
    });
  }

  async toggleRaceChoice(key, id) {
    if (!this.isCreating) return warn("As qualidades de raça só podem ser alteradas durante a criação do personagem.");
    const rule = this.raceChoiceStatus().find(entry => entry.key === key);
    if (!rule || !rule.options.some(option => option.id === id)) return false;
    let selected = [...rule.selected];
    if (selected.includes(id)) selected = selected.filter(entry => entry !== id);
    else if (rule.max === 1) selected = [id];
    else if (selected.length >= rule.max) return warn(`Você já escolheu o máximo (${rule.max}).`);
    else selected.push(id);
    const effects = this.system.details.raceChoiceEffects ?? {};
    const updates = { [`system.details.raceChoices.${key}`]: selected };
    // Opções do mesmo grupo que deixaram de estar escolhidas perdem o modo gravado (também ao trocar numa escolha única).
    for (const option of rule.options) if (!selected.includes(option.id) && option.id in effects) removeKey(updates, "system.details.raceChoiceEffects", option.id);
    if (selected.includes(id) && RACE_CHOICE_EFFECTS[`${this.system.details.race}:${id}`]) updates[`system.details.raceChoiceEffects.${id}`] = "auto";
    await this.update(updates);
    return true;
  }

  async setRaceChoiceEffect(id, mode) {
    if (!this.isOwner && !game.user.isGM) return warn("Você não tem permissão para ajustar os efeitos raciais desta ficha.");
    if (!this.isCreating) return warn("Os efeitos raciais só podem ser ajustados durante a criação.");
    const selected = Object.values(this.system.details.raceChoices ?? {}).some(options => options.includes(id));
    if (!selected) return false;
    if (!["auto", "manual", "none"].includes(mode)) return false;
    if (mode === "auto" && !RACE_CHOICE_EFFECTS[`${this.system.details.race}:${id}`]) return warn("Esta característica precisa ser aplicada manualmente; o sistema não automatiza seus efeitos contextuais.");
    // "none" é gravado explicitamente: chave ausente é lida como "auto" em chosenRaceEffects.
    await this.update({ [`system.details.raceChoiceEffects.${id}`]: mode });
    const definition = RACE_CHOICE_EFFECTS[`${this.system.details.race}:${id}`];
    if (mode === "manual") ui.notifications.info("Característica marcada como já aplicada manualmente; os bônus automáticos desta escolha não serão somados.");
    else if (mode === "auto" && definition?.incomplete) ui.notifications.info(`Parte automática aplicada. ${definition.incomplete}`);
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Ferimentos manuais                                                  */
  /* ---------------------------------------------------------------- */

  async addInjury({ amount, source = "", reason = "", location = "", reduceLife = true, treated = false } = {}) {
    const value = Math.max(0, n(amount));
    if (!value) return warn("O ferimento precisa ter dano maior que zero.");
    const built = this._lifeDamageUpdate(value, { source: source || "Manual", reason, location, ignoreTemp: true });
    const log = clone(built.updates["system.damageLog"]);
    if (treated) log.at(-1).treated = true;
    const updates = { "system.damageLog": log };
    if (reduceLife) updates["system.resources.life.value"] = built.updates["system.resources.life.value"];
    await this.update(updates);
    return true;
  }

  async removeInjury(index) {
    const log = clone(this.system.damageLog ?? []);
    if (!log[integer(index, -1)]) return false;
    log.splice(integer(index), 1);
    await this.update({ "system.damageLog": log });
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* Turno do Foundry                                                    */
  /* ---------------------------------------------------------------- */

  /** Estado do combate atual do ponto de vista deste personagem (null se não houver combate). */
  combatInfo() {
    const combat = game.combat;
    if (!combat) return null;
    const combatant = combat.combatants.find(entry => this.isToken ? entry.tokenId === this.token?.id : entry.actorId === this.id);
    const current = combat.combatant;
    return {
      id: combat.id, round: n(combat.round), started: Boolean(combat.started), inCombat: Boolean(combatant), combatantId: combatant?.id ?? null,
      initiative: combatant?.initiative ?? null, currentName: current?.name ?? "",
      isMyTurn: Boolean(combat.started && combatant && current?.id === combatant.id)
    };
  }

  async rollCombatInitiative() {
    if (!game.combat) return warn("Não há combate ativo nesta cena.");
    try { await this.rollInitiative({ createCombatants: true }); return true; }
    catch (error) { console.error("Zero | Falha ao rolar iniciativa.", error); return fail(`Não foi possível rolar a iniciativa: ${error.message}`); }
  }

  /** Encerra o turno no Foundry (jogadores pedem ao mestre ativo, que valida de quem é o turno). */
  async endCombatTurn() {
    if (!this.combatInfo()?.isMyTurn) return warn("Não é o turno deste personagem.");
    if (game.user.isGM) { await game.combat.nextTurn(); return true; }
    try { await requestGM("endTurn", { actorUuid: this.uuid }); return true; }
    catch (error) { return warn(error.message); }
  }

  /** Impede que jogadores reabram a criação (a trava vale no servidor de dados, não só no botão). */
  async _preUpdate(changes, options, user) {
    const allowed = await super._preUpdate(changes, options, user);
    if (allowed === false) return false;
    const created = changes?.system?.details?.created ?? changes?.["system.details.created"];
    if (created === false && this.system.details.created === true && !user.isGM) {
      if (user.id === game.user?.id) ui.notifications.warn("Somente o mestre pode voltar a ficha para o estado de criação.");
      return false;
    }
  }
}

/** Pedidos de jogadores executados pelo mestre ativo, sempre validando quem pediu. */
export function registerActorSocketHandlers() {
  registerActivitySocketHandlers();
  registerSocketHandler("adjustCounter", async ({ targetUuid, key, amount, sourceUuid }, user) => {
    const target = await fromUuid(targetUuid);
    if (!isZeroActor(target)) throw new Error("Alvo inválido.");
    const source = sourceUuid ? await fromUuid(sourceUuid) : null;
    if (!source || !source.testUserPermission(user, "OWNER")) throw new Error("Você não controla a origem deste efeito.");
    if (!COUNTER_DEFINITIONS[key] || !Number.isFinite(Number(amount)) || Math.abs(Number(amount)) > 100) throw new Error("Efeito inválido.");
    await target.adjustCounter(key, Number(amount));
    return true;
  });
  registerSocketHandler("endTurn", async ({ actorUuid }, user) => {
    const actor = await fromUuid(actorUuid);
    if (!isZeroActor(actor)) throw new Error("Personagem inválido.");
    if (!actor.testUserPermission(user, "OWNER")) throw new Error("Você não controla este personagem.");
    if (!actor.combatInfo()?.isMyTurn) throw new Error("Não é o turno deste personagem.");
    await game.combat.nextTurn();
    return true;
  });
  registerSocketHandler("staminaDelta", async ({ targetUuid, amount, sourceUuid }, user) => {
    const target = await fromUuid(targetUuid);
    if (!isZeroActor(target)) throw new Error("Alvo inválido.");
    const source = sourceUuid ? await fromUuid(sourceUuid) : null;
    if (!source || !source.testUserPermission(user, "OWNER")) throw new Error("Você não controla a origem deste efeito.");
    if (!Number.isFinite(Number(amount)) || Math.abs(Number(amount)) > 1000) throw new Error("Valor inválido.");
    await target._applyStaminaDelta(Number(amount));
    return true;
  });
}
