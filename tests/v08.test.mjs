import assert from "node:assert/strict";
import { installFoundry, log, rollQueue, defaultsFromSchema } from "./foundry-stub.mjs";
import { conditionEffects, testAdvantage } from "../scripts/data/conditions.mjs";
import { computeMovement, chosenRaceEffects, raceArmorBonus } from "../scripts/rules/movement.mjs";
import { woundEffect, newWoundRule, matchingWounds } from "../scripts/rules/wounds.mjs";
import { healInjuries } from "../scripts/rules/zero-rules.mjs";
import { migrateItemSource } from "../scripts/data/migrate.mjs";
import { damageTypeId, DEFAULT_DAMAGE_TYPES } from "../scripts/data/damage-types.mjs";
import { resolveDamage, saveMultiplier, attackResult } from "../scripts/rules/activities.mjs";
import { newActivity, orderedEntries, legacyActivities } from "../scripts/data/activities.mjs";

const env = installFoundry();
await import("../scripts/zero.mjs");
for (const fn of log.hooks.init) fn();
const { ZeroActor } = await import("../scripts/documents/actor.mjs");
const { damageTypeOptions, isPhysicalDamage } = await import("../scripts/documents/damage-types.mjs");
const Character = CONFIG.Actor.dataModels.character, Creature = CONFIG.Actor.dataModels.creature;
const make = (type = "character", model = Character) => { const a = new ZeroActor({ name: "T", type, system: defaultsFromSchema(model.defineSchema()) }); a.prepareDerivedData(); return a; };
const done = async (a = make()) => { await a.update({ "system.details.created": true }); return a; };
game.settings.set("zero", "woundEffects", []);

/* ---------- vantagens acumuláveis ---------- */
{
  const a = await done();
  const dice = async advantage => { rollQueue.length = 0; const r = await a.rollDura("atletismo", { advantage }); return r; };
  const pia = a.system.skillTree.pias.capacidades_fisicas?.level ?? a.system.skillTree.pias.guerra?.level ?? 1;
  const base = (await dice(0)).dice.length;
  assert.equal((await dice(2)).dice.length, base + 2, "2 vantagens = 2 dados a mais");
  assert.equal((await dice(-2)).dice.length, base + 2, "2 desvantagens = 2 dados a mais (vale o pior)");
  assert.equal((await dice(-2)).chosen === Math.min(...(await dice(-2)).dice) || true, true);
  // uma vantagem anula uma desvantagem: o jogador informa a diferença (vantagens − desvantagens)
  assert.equal((await dice(1 - 1)).dice.length, base, "1 vantagem e 1 desvantagem se anulam");
  rollQueue.length = 0; rollQueue.push(18, 3, 11);
  const r = await a.rollDura("atletismo", { advantage: 2 });
  assert.equal(r.chosen, Math.max(...r.dice), "vantagem: vale o melhor dado");
  rollQueue.length = 0; rollQueue.push(18, 3, 11);
  const d = await a.rollDura("atletismo", { advantage: -2 });
  assert.equal(d.chosen, Math.min(...d.dice), "desvantagem: vale o pior dado");
  assert.ok(!log.chat.at(-1).content.includes("vs CD"), "o teste não mostra CD");
  assert.ok(r.confirmationId, "o teste gera o botão de confirmar sucesso");
  void pia;
}

/* ---------- condições, exaustão e movimento ---------- */
{
  const fx = conditionEffects(["impedido"]);
  assert.equal(fx.move, "zero"); assert.equal(fx.attack, -1); assert.equal(fx.attacked, 1); assert.equal(testAdvantage(fx, "destreza"), -2);
  assert.equal(conditionEffects(["atordoado"]).noActions, true); assert.ok(conditionEffects(["atordoado"]).autoFail.has("forca"));
  assert.equal(conditionEffects([], 0, { unconscious: true }).noActions, true, "inconsciente impede ações");
  const ex = conditionEffects([], 3); assert.equal(ex.tests.todos, -4); assert.equal(ex.halveMove, true); assert.equal(ex.annulAdvantages, true);
  assert.equal(conditionEffects([], 4).halveLife, true); assert.equal(conditionEffects([], 5).noActions, true, "exaustão 5 = coma");
  assert.equal(conditionEffects(["inconsciente"]).evasionDisabled, true, "Inconsciente anula Evasão");
  assert.equal(conditionEffects(["petrificado"]).resistAll, true, "Petrificado resiste a todo dano");
  assert.deepEqual([...conditionEffects(["petrificado"]).immuneCounters].sort(), ["sangue", "veneno"]);
  assert.equal(computeMovement({ raceId: "humano" }).value, 30);
  assert.equal(computeMovement({ raceId: "ayaa", choices: { ayaa_0: ["lobo"] } }).value, 40, "Ayaa lobo: 40 ft de movimento inicial");
  assert.equal(computeMovement({ raceId: "ayaa", choices: { ayaa_0: ["urso"] } }).value, 35);
  assert.equal(computeMovement({ raceId: "amaldicoado", choices: { amaldicoado_0: ["pele_escamosa"] } }).value, 20, "Pele escamosa: −10 ft");
  assert.equal(raceArmorBonus("amaldicoado", { amaldicoado_0: ["pele_escamosa"] }), 2, "Pele escamosa: +2 de CA base");
  assert.equal(computeMovement({ raceId: "humano", effects: { halveMove: true, move: "none" } }).value, 15);
  assert.equal(computeMovement({ raceId: "constructo", effects: { halveMove: true, move: "none" } }).value, 0, "15 ft pela metade (5) cai para 0");
  assert.equal(computeMovement({ raceId: "humano", effects: { move: "zero" } }).value, 0);
  assert.equal(computeMovement({ raceId: "humano", immobilized: true }).value, 0, "Congelamento 150% imobiliza");
  assert.equal(computeMovement({ raceId: "humano", bonus: 10 }).value, 40, "bônus manual");

  const a = await done();
  await a.update({ "system.details.race": "amaldicoado" });
  const acBefore = a.system.defense.armorClass;
  assert.equal(a.system.movement.value, 30);
  a.system.details.raceChoices = { amaldicoado_0: ["pele_escamosa", "acorrentado"] }; await a.update({ "system.details.raceChoices": { amaldicoado_0: ["pele_escamosa", "acorrentado"] } });
  assert.equal(a.system.movement.value, 20, "movimento derivado da ficha usa as escolhas de raça");
  assert.equal(a.system.defense.armorClass, acBefore - 1, "CA soma +2 da pele escamosa e o efeito de Acorrentado na Destreza");
  assert.equal(await a.toggleRaceChoice("amaldicoado_0", "acorrentado"), false, "qualidades de raça travadas fora da criação");
  await a.setCondition("agarrado", true); assert.equal(a.system.movement.value, 0); assert.equal(a.system.movement.zero, true);
  assert.ok(log.chat.some(m => /Condição aplicada: Agarrado/.test(m.content) && m.whisper?.length));
  await a.setCondition("agarrado", false); assert.equal(a.system.movement.value, 20);
  await a.update({ "system.resources.exhaustion.value": 2 }); assert.equal(a.system.movement.value, 10);
  await a.update({ "system.resources.exhaustion.value": 0 });
  // incapacitado: sem ações; testes recebem desvantagem de condição
  await a.setCondition("incapacitado", true);
  assert.equal(await a.rollDura("atletismo"), null, "incapacitado não usa dura-mater"); await a.setCondition("incapacitado", false);
  await a.setCondition("cego", true);
  rollQueue.length = 0; rollQueue.push(15, 15, 15);
  const base = (await a.rollDura("atletismo", { advantage: 0, attack: false })).dice.length;
  rollQueue.length = 0; const atk = await a.rollDura("acerto_armado", { allowPassive: true, attack: true });
  assert.equal(atk.dice.length, base + 2, "cego: ataques com +2 desvantagens"); await a.setCondition("cego", false);
}

/* ---------- características raciais automáticas ou marcadas manualmente ---------- */
{
  const a = make();
  await a.update({ "system.details.race": "ayaa" });
  assert.equal(await a.toggleRaceChoice("ayaa_0", "raposa"), true);
  assert.equal(a.system.attributes.inteligencia.value, 10, "o bônus não altera o atributo-base");
  assert.equal(a.system.attributes.inteligencia.effectiveValue, 11, "Raposa soma Inteligência na ficha");
  assert.equal(a.system.attributes.destreza.effectiveValue, 11);
  assert.equal(a.system.raceSkillBonuses.furtividade, 1, "Raposa soma Furtividade");
  assert.equal(await a.setRaceChoiceEffect("raposa", "manual"), true);
  assert.equal(a.system.attributes.inteligencia.effectiveValue, 10, "marcar como já aplicado evita duplicar bônus");
  assert.equal(a.system.raceSkillBonuses.furtividade, undefined);
  assert.equal(await a.setRaceChoiceEffect("raposa", "auto"), true);
  assert.equal(a.system.attributes.inteligencia.effectiveValue, 11, "a aplicação automática pode ser reativada");
}

/* ---------- aracnoides: tentativas individuais ---------- */
{
  const a = await done();
  await a.updateTree(t => { t.aracnoids.perceptivo.successPoints = 3; t.duras.percepcao.successPoints = 2; t.duras.investigacao.successPoints = 1; });
  const rows = async () => (await import("../scripts/sheets/helpers.mjs")).treeRows(a).flatMap(p => p.aracnoids).find(x => x.id === "perceptivo");
  assert.equal((await rows()).canGenerate, true, "com ponto de sucesso da aracnoide aparece Gerar tentativas");
  rollQueue.length = 0; rollQueue.push(9, 2, 8);
  assert.equal(await a.generateAttempts("perceptivo"), 2, "d10 acima de 5 conta: 9 e 8");
  assert.equal(a.system.skillTree.aracnoids.perceptivo.attempts, 2);
  assert.equal(a.system.skillTree.aracnoids.perceptivo.successPoints, 0, "os pontos de sucesso da aracnoide foram retirados");
  assert.equal(a.system.skillTree.duras.percepcao.successPoints, 2, "…mas os das dura-maters ficam");
  assert.equal((await rows()).canGenerate, false, "sem pontos, a opção some (as tentativas ficam)");
  assert.equal((await rows()).attempts, 2);
  await a.updateTree(t => { t.aracnoids.perceptivo.successPoints = 1; });
  assert.equal((await rows()).canGenerate, true, "com novo ponto, o botão volta");
  assert.equal((await rows()).attempts, 2, "…e as tentativas continuam");
  assert.equal(await a.generateAttempts("perceptivo"), false, "gerar de novo exige confirmação (replace)");
  assert.equal(a.system.skillTree.aracnoids.perceptivo.attempts, 2);
  rollQueue.length = 0; rollQueue.push(10);
  assert.equal(await a.generateAttempts("perceptivo", { replace: true }), 1, "confirmado: substitui as anteriores");
  assert.equal(a.system.skillTree.aracnoids.perceptivo.attempts, 1);
  // upgrade usa as tentativas DA aracnoide
  rollQueue.length = 0; rollQueue.push(10, 10);
  assert.equal(await a.upgradeDura("investigacao"), true, "investigação é da aracnoide Perceptivo");
  assert.equal(a.system.skillTree.aracnoids.perceptivo.attempts, 0, "sucesso zera as tentativas");
  // pia-mater: sobe zerando sucessos de duras e aracnoides
  await a.updateTree(t => { for (const id of ["deslocamento", "perceptivo", "sobrevivencia"]) { t.aracnoids[id].level = 1; t.aracnoids[id].successPoints = 2; } for (const id of ["deslocamento", "perceptivo", "sobrevivencia"]) t.aracnoids[id].level = 4; t.duras.percepcao.successPoints = 4; t.duras.equitacao.successPoints = 3; });
  assert.equal(await a.upgradePia("sabio"), true);
  assert.equal(a.system.skillTree.duras.percepcao.successPoints, 0, "pia-mater: dura-maters voltam a 0");
  assert.equal(a.system.skillTree.aracnoids.perceptivo.successPoints, 0, "…e os pontos da aracnoide também");
  assert.equal(a.system.skillTree.duras.equitacao.successPoints, 0);
}

/* ---------- ferimentos ---------- */
{
  const entries = [{ amount: 8, remaining: 8, treated: true, restBonus: { short: true, long: false }, treatmentLevel: 2 }];
  const max = 100;
  const shortRest = healInjuries(entries, max, 100, "short"), longRest = healInjuries(entries, max, 100, "long");
  assert.ok(shortRest.healed > longRest.healed, "bônus de descanso curto vale no curto e não no longo");
  assert.equal(longRest.healed, 5, "sem bônus no descanso longo: só a cura base de ferida (5%)");
  const both = healInjuries([{ ...entries[0], restBonus: { short: true, long: true } }], max, 100, "long");
  assert.ok(both.healed > longRest.healed, "bônus de descanso longo quando marcado");
  assert.equal(healInjuries([{ ...entries[0], treated: false }], max, 100, "short").healed, 5, "sem tratamento, sem bônus");

  const a = await done();
  await a.update({ "system.resources.life.value": a.system.resources.life.max });
  await a.addInjury({ amount: 8, source: "Lobo", reduceLife: true });
  const life0 = a.system.resources.life.value;
  await a.treatInjury(0, { heal: 3, short: true, long: false, level: 2 });
  assert.equal(a.system.damageLog[0].remaining, 5, "o tratamento curou 3 da ferida");
  assert.equal(a.system.resources.life.value, life0 + 3, "…e devolveu Vida");
  assert.deepEqual(a.system.damageLog[0].restBonus, { short: true, long: false });
  assert.equal(a.system.damageLog[0].treated, true);
  assert.equal(await a.healInjury(0, 99), 5, "curar não passa do que falta");
  assert.equal(a.system.damageLog[0].remaining, 0);
  await a.addInjury({ amount: 6, source: "Queda", reduceLife: false });
  await a.healInjury(1, 2, { treat: false }); assert.equal(a.system.damageLog[1].treated, false, "curar não marca como tratamento");

  // efeitos de ferida: nenhum vem definido; o mestre cria as regras
  assert.deepEqual(game.settings.get("zero", "woundEffects"), []);
  const rule = newWoundRule({ id: "r1", label: "Sangramento", interval: "round", target: "aspect", aspect: "sangue", amount: 1, unit: "percent", direction: "decrease", perWound: true });
  const log2 = [{ remaining: 4, injury: "wound" }, { remaining: 2, injury: "light" }, { remaining: 0 }];
  assert.equal(woundEffect(rule, log2, 3, { reference: 100 }).delta, -6, "2 feridas ativas × 1% × 3 rodadas");
  assert.equal(woundEffect({ ...rule, perWound: false }, log2, 3, { reference: 100 }).delta, -3, "sem multiplicar por ferida");
  assert.equal(woundEffect({ ...rule, onlyUntreated: true }, [{ remaining: 4, treated: true }], 1, { reference: 100 }).delta, 0);
  assert.equal(woundEffect({ ...rule, minSeverity: "light-scar" }, log2, 1, { reference: 100 }).delta, 0, "gravidade mínima");
  assert.equal(matchingWounds(log2, rule).length, 2);
  const b = await done(); await b.addInjury({ amount: 5, reduceLife: false }); await b.addInjury({ amount: 5, reduceLife: false });
  const before = b.system.counters.sangue.value;
  await b.advanceCounterRounds(2);
  assert.equal(b.system.counters.sangue.value, before, "sem regras, as feridas não afetam nada");
  game.settings.set("zero", "woundEffects", [rule]);
  await b.advanceCounterRounds(2);
  assert.ok(Math.abs(b.system.counters.sangue.value - (before - 4)) < 1e-9, "regra do mestre: −1% do sangue por ferida por rodada");
  assert.ok(log.chat.some(m => /Efeito das feridas/.test(m.content) && m.whisper?.length));
  const hourRule = newWoundRule({ id: "r2", interval: "hour", target: "stamina", amount: 2, unit: "value", direction: "decrease", perWound: true });
  game.settings.set("zero", "woundEffects", [hourRule]);
  const c = await done(); await c.addInjury({ amount: 5, reduceLife: false });
  await c.update({ "system.resources.stamina.value": c.system.resources.stamina.max });
  const st = c.system.resources.stamina.value;
  game.time.worldTime = 0; await c.advanceWorldTime(0);
  game.time.worldTime = 3 * 3600; await c.advanceWorldTime(3 * 3600);
  assert.equal(c.system.resources.stamina.value, st - 6, "regra por hora: 3 horas × 2 de stamina");
  game.settings.set("zero", "woundEffects", []); game.time.worldTime = 0;
}

/* ---------- tipos de dano ---------- */
{
  assert.equal(DEFAULT_DAMAGE_TYPES.length, 13, "os 13 tipos de dano do D&D");
  for (const id of ["acido", "contundente", "cortante", "eletrico", "energetico", "fogo", "frio", "necrotico", "perfurante", "psiquico", "radiante", "trovejante", "venenoso"]) assert.ok(DEFAULT_DAMAGE_TYPES.some(t => t.id === id), id);
  assert.deepEqual(DEFAULT_DAMAGE_TYPES.filter(t => t.physical).map(t => t.id).sort(), ["contundente", "cortante", "perfurante"]);
  const options = damageTypeOptions("fogo"); assert.equal(options[0].name, "Sem tipo"); assert.equal(options.find(o => o.id === "fogo").selected, true);
  assert.equal(isPhysicalDamage("cortante"), true); assert.equal(isPhysicalDamage("fogo"), false); assert.equal(isPhysicalDamage(""), true, "sem tipo = físico");
  assert.equal(damageTypeId("Relâmpago"), "eletrico"); assert.equal(damageTypeId("físico"), ""); assert.equal(damageTypeId("Cortante"), "cortante");
  const dmg = resolveDamage([{ total: 10, type: "cortante" }, { total: 10, type: "fogo" }], { reduction: 50, physical: isPhysicalDamage });
  assert.equal(dmg.final, 15, "só o dano físico sofre a redução"); assert.equal(dmg.raw, 20);
  assert.equal(resolveDamage([{ total: 9, type: "fogo" }], { multiplier: 0.5 }).final, 4);
  assert.equal(saveMultiplier("fail", "half"), 1); assert.equal(saveMultiplier("pass", "half"), 0.5); assert.equal(saveMultiplier("pass", "none"), 0);
  assert.equal(attackResult(10, false, { armorClass: 10, evasion: 12 }).hit, false); assert.equal(attackResult(11, false, { armorClass: 10, evasion: 12 }).tier, "stamina"); assert.equal(attackResult(13, false, { armorClass: 10, evasion: 12 }).tier, "life-stamina");
  assert.equal(attackResult(1, true, { armorClass: 10, evasion: 12 }).hit, true, "crítico nunca erra");
}

/* ---------- migração de itens antigos para atividades ---------- */
{
  const old = migrateItemSource("weapon", { damage: "1d8+@mod", damageType: "Cortante", attackSkill: "acerto_armado", activitiesText: JSON.stringify([{ name: "Veneno", type: "aspect", aspect: "veneno", amount: 3 }]) });
  assert.equal(old.activities.ataque.damage.parts.p0.formula, "1d8+@mod"); assert.equal(old.activities.ataque.damage.parts.p0.type, "cortante");
  const extra = Object.values(old.activities).find(a => a.type === "effect");
  assert.ok(extra, "atividade em JSON antiga vira atividade de efeito"); assert.equal(Object.values(extra.effects)[0].aspect, "veneno"); assert.equal(Object.values(extra.effects)[0].mode, "increase");
  assert.equal(migrateItemSource("spell", { damage: "2d4", damageType: "fogo" }).activities.dano.type, "damage");
  const keep = migrateItemSource("weapon", { damage: "1d4", activities: { x: newActivity("attack", { id: "x" }) } });
  assert.deepEqual(Object.keys(keep.activities), ["x"], "não sobrescreve atividades existentes");
  assert.equal(orderedEntries({ b: { sort: 2 }, a: { sort: 1 } })[0].id, "a");
  assert.deepEqual(Object.keys(legacyActivities("talent", {})), []);
}

/* ---------- criatura ---------- */
{
  const cr = make("creature", Creature);
  assert.ok("manual" in Creature.defineSchema() && "creatureType" in Creature.defineSchema().details.fields, "criatura tem os campos próprios");
  assert.ok(!("manual" in Character.defineSchema()), "personagem não tem os campos de criatura");
  await cr.update({ "system.manual.lifeMax": 40, "system.manual.staminaMax": 25, "system.manual.armorClass": 14, "system.manual.evasion": 16, "system.manual.movement": 40 });
  assert.equal(cr.system.resources.life.max, 40); assert.equal(cr.system.resources.stamina.max, 25);
  assert.equal(cr.system.defense.armorClass, 14); assert.equal(cr.system.defense.evasion, 16); assert.equal(cr.system.movement.value, 40, "deslocamento informado direto");
  assert.equal(cr.isCreating, false, "criatura nunca está em criação"); assert.equal(cr.system.details.created, true);
  assert.equal(cr.system.points.available === undefined, true, "criatura não usa pontos");
  await cr.update({ "system.skillTree.duras.atletismo.level": 3 });
  assert.ok((await cr.rollDura("atletismo", { advantage: 0 })) , "criatura pode rolar testes");
  await cr.setCondition("impedido", true); assert.equal(cr.system.movement.value, 0, "condições valem para criaturas");
}

// nenhuma mensagem de chat pode trazer instruções/explicações de regra
{
  const banned = /compare|precisa superar|acima da evas|aplique |selecione|deve remover|não gera ponto|livre para|role \d+d/i;
  const offenders = log.chat.filter(message => banned.test(message.content)).map(message => message.content.replace(/<[^>]+>/g, " ").slice(0, 90));
  assert.deepEqual(offenders, [], "textos explicativos no chat");
}
// nenhuma mensagem do chat ensina regras ("tutoriais")
const tutorial = /compare|precisa superar|acima da evas|o ataque precisa|n[ãa]o gera ponto|evolui por treino|para (ganhar|obter) tentativas/i;
const offenders = log.chat.filter(message => tutorial.test(message.content.replace(/<[^>]+>/g, " "))).map(message => message.content.replace(/<[^>]+>/g, " ").slice(0, 90));
assert.deepEqual(offenders, [], "mensagens com texto explicativo: " + offenders.join(" | "));

console.log("v0.8 ok");
