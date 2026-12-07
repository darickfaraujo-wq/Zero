import assert from "node:assert/strict";
import { installFoundry, log, rollQueue, defaultsFromSchema, StubDocument } from "./foundry-stub.mjs";
import { activityResourceCost } from "../scripts/rules/activities.mjs";
const env = installFoundry();

const entry = await import("../scripts/zero.mjs");          // carrega TODO o grafo de módulos
assert.ok(log.hooks.init?.length, "hook init registrado");
for (const fn of log.hooks.init) fn();
assert.ok(CONFIG.Actor.documentClass && CONFIG.Item.documentClass, "classes de documento registradas");
assert.deepEqual(Object.keys(CONFIG.Actor.dataModels), ["character", "creature"]);
assert.ok(Object.keys(CONFIG.Item.dataModels).includes("spell") && Object.keys(CONFIG.Item.dataModels).includes("talent"));
assert.equal(log.sheets.length, 3, "fichas de personagem, de criatura e de item registradas");
assert.deepEqual(Object.keys(CONFIG.Actor.dataModels), ["character", "creature"]);
assert.equal(CONFIG.Combat.initiative.formula, "1d20 + @initiative");
for (const hook of ["renderChatMessageHTML", "updateCombat", "updateWorldTime", "renderItemDirectory", "preUpdateToken"]) assert.ok(log.hooks[hook]?.length, `hook ${hook} registrado`);

// schemas: defaults coerentes
const ActorModel = CONFIG.Actor.dataModels.character;
const CreatureModel = CONFIG.Actor.dataModels.creature;
const creatureSchema = CreatureModel.defineSchema();
assert.ok(creatureSchema.details && creatureSchema.manual, "modelo de criatura define detalhes próprios e valores manuais");
const defaults = defaultsFromSchema(ActorModel.defineSchema());
for (const key of ["details", "attributes", "resources", "points", "magic", "skillTree", "counters", "damageLog", "pendingAttacks", "actions", "defense", "creation"]) assert.ok(key in defaults, `schema tem ${key}`);
assert.equal(Object.keys(defaults.skillTree.duras).length, 71);
for (const [type, Model] of Object.entries(CONFIG.Item.dataModels)) assert.ok(Object.keys(Model.defineSchema()).includes("description"), `schema de item ${type}`);

/* ---------- ator ---------- */
const { ZeroActor } = await import("../scripts/documents/actor.mjs");
const makeActor = () => {
  const system = defaults && JSON.parse(JSON.stringify(defaultsFromSchema(ActorModel.defineSchema())));
  const actor = new ZeroActor({ name: "Teste", type: "character", system });
  actor.prepareDerivedData();
  return actor;
};
const actor = makeActor();
assert.equal(actor.system.attributes.forca.mod, 0);
assert.equal(actor.system.defense.armorClass, 10, "CA base 10 + mod Des");
assert.ok(actor.system.counterCards.length === 7 && actor.system.interactions.length === 11);

// criação: rolar; atribuição opcional
rollQueue.push(...Array.from({ length: 21 }, (_, i) => (i % 4) + 1));
await actor.rollInitialAttributes();
assert.equal(actor.system.creation.attributeRolls.length, 7);
const keys = ["forca", "destreza", "constituicao", "vontade", "inteligencia", "sabedoria", "carisma"];
for (const [i, key] of keys.entries()) assert.equal(await actor.assignInitialAttribute(key, i), true);
assert.equal(await actor.assignInitialAttribute("forca", 1), false, "resultado já usado não pode ser repetido");
await actor.finishCharacterCreation();
assert.equal(actor.system.details.created, true);
assert.ok(actor.system.resources.life.max > 20);
const noAssignments = makeActor();
rollQueue.push(...Array.from({ length: 21 }, (_, i) => (i % 4) + 1));
await noAssignments.rollInitialAttributes();
assert.equal(await noAssignments.finishCharacterCreation(), true, "finaliza após as sete rolagens sem associar resultados");

// o multiplicador de vida vem da SUBCLASSE (Assassino/Marcial = 1,3; Merki/Místico = 1)
{
  const base = { ...actor.system.attributes };
  const lifeFor = async subclass => { await actor.update({ "system.details.class": subclass === "merki" ? "mistico" : "marcial", "system.details.subclass": subclass }); return actor.system.resources.life.max; };
  const assassino = await lifeFor("assassino"), merki = await lifeFor("merki"), arcanista = (await actor.update({ "system.details.class": "manipulador", "system.details.subclass": "arcanista" }), actor.system.resources.life.max);
  assert.ok(assassino > merki && merki > arcanista, `vida segue o valor da subclasse: ${assassino} > ${merki} > ${arcanista}`);
  await actor.update({ "system.details.class": "marcial", "system.details.subclass": "assassino" });
  void base;
}

// aprender perícia V gasta 1 ponto; Acerto armado passivo não rola sozinho
const spentBefore = actor.system.points.spent;
const learnId = Object.values((await import("../scripts/data/zero-data.mjs")).TREE_INDEX.duras).find(d => d.learn && d.attribute && !d.passive && !d.specs.length && !d.custom).id;
assert.equal(await actor.rollDura(learnId), null, "perícia V não aprendida não rola");
assert.equal(await actor.learnDura(learnId), true);
assert.equal(actor.system.skillTree.duras[learnId].level, 1);
assert.equal(actor.system.points.spent, spentBefore + 1, "aprender custa 1 ponto");
assert.equal(await actor.rollDura("acerto_armado"), null, "perícia passiva não rola sozinha");

// teste d20 bem-sucedido gera confirmação (perícia comum: percepção exige especialização só para subir)
rollQueue.push(18);
const result = await actor.rollDura("atletismo", { dc: 5 });
assert.ok(result?.success && result.confirmationId, "sucesso gera confirmação");
assert.ok(actor.system.skillTree.pendingSuccesses.length === 1);
assert.equal(await actor.confirmDuraSuccess(result.confirmationId), true);
assert.equal(actor.system.skillTree.duras.atletismo.successPoints, 1);
assert.equal(actor.system.skillTree.pendingSuccesses.length, 0);
assert.ok(log.chat.some(m => m.content.includes("zero-roll")), "cartão de teste publicado");

await actor.update({ "system.attributes.forca.value": 21 });
rollQueue.push(10);
const halfModifierTest = await actor.rollDura("atletismo", { dc: 5 });
assert.equal(halfModifierTest.parts.find(part => part.label === "for")?.value, 2, "teste soma metade do modificador de Força");

// perícia I: sucesso em teste não gera ponto (padrão)
const practice = Object.values((await import("../scripts/data/zero-data.mjs")).TREE_INDEX.duras).find(d => d.practice && d.attribute && !d.passive);
if (practice) {
  await actor.update({ [`system.skillTree.duras.${practice.id}.level`]: 1 });
  rollQueue.push(19);
  const practiced = await actor.rollDura(practice.id, { dc: 5 });
  assert.equal(practiced.confirmationId, null, "perícia I não gera confirmação por uso");
}

// especialização: subir exige escolher
await actor.updateTree(tree => { tree.duras.percepcao.specs.Visual = 1; tree.duras.percepcao.successPoints = 2; tree.aracnoids.perceptivo.attempts = 1; });
assert.equal(await actor.upgradeDura("percepcao"), false, "sem escolher especialização, o aprimoramento é recusado");
rollQueue.push(9, 9);
assert.equal(await actor.upgradeDura("percepcao", { spec: "Visual" }), true);
assert.equal(actor.system.skillTree.duras.percepcao.specs.Visual, 2, "o nível foi para a especialização");
// reverter remove a chave de histórico (bug antigo: o Foundry mesclava e deixava lixo)
await actor.downgradeDura("percepcao");
assert.equal(actor.system.skillTree.duras.percepcao.specs.Visual, 1);
assert.ok(!(2 in (actor._source.system.skillTree.duras.percepcao.levelHistory)), "histórico do nível revertido foi realmente removido");
assert.ok(actor._source.system.skillTree.duras.percepcao.redoLevels[2], "ficou registro para restaurar");
assert.equal(await actor.restoreDuraLevel("percepcao"), true);
assert.ok(!(2 in actor._source.system.skillTree.duras.percepcao.redoLevels), "registro de restauração removido");

// treino
const train = Object.values((await import("../scripts/data/zero-data.mjs")).TREE_INDEX.duras).find(d => d.practice && !d.specs.length && !d.custom);
await actor.update({ [`system.skillTree.duras.${train.id}.level`]: 1, [`system.skillTree.duras.${train.id}.successPoints`]: 2 });
rollQueue.push(5, 5);
assert.equal(await actor.trainDura(train.id), true, "treino com 10 ≥ 6");
assert.equal(actor.system.skillTree.duras[train.id].level, 2);
assert.equal(actor.system.skillTree.duras[train.id].successPoints, 0, "pontos de sucesso perdidos");

// talentos: pontos, pré-requisitos, upgrades
const talent = (await actor.createEmbeddedDocuments("Item", [{ name: "Talento X", type: "talent", system: { cost: 10, learned: false, upgrades: [{ name: "Up", cost: 5, requirements: "", refs: [] }], upgradeCostMode: "individual", upgradesBought: [], prerequisites: "Força 99+", prerequisiteRefs: [], tags: [] } }]))[0];
assert.equal(await actor.learnItem(talent), false, "requisito de atributo bloqueia");
talent.system.prerequisites = "Con 1+";
const pointsBefore = actor.system.points.spent;
assert.equal(await actor.learnItem(talent), true);
assert.equal(actor.system.points.spent, pointsBefore + 10);
assert.equal(await actor.buyUpgrade(talent, 0), true);
assert.equal(actor.system.points.spent, pointsBefore + 15);
assert.equal(await actor.forgetItem(talent), true);
assert.equal(actor.system.points.spent, pointsBefore, "esquecer devolve talento + upgrades");

// magia: custo do item (não da tabela), canalizador, sobrecarga
await actor.update({ "system.details.castingAttribute": "forca", "system.attributes.forca.value": 30 });
const essenceBefore = actor.system.magic.essence.max;
await actor.update({ "system.magic.essence.value": essenceBefore });
const spell = (await actor.createEmbeddedDocuments("Item", [{ name: "Faísca", type: "spell", system: { level: 1, essenceCost: 4, cost: 0, channelizerRequired: false, damage: "1d4", tags: [], description: "" } }]))[0];
const cast = await actor.castZeroSpell(spell);
assert.equal(cast.essenceCost, 4, "usa o custo de essência da própria magia");
assert.equal(cast.overload, 1, "sobrecarga vem da tabela do nível");
assert.equal(actor.system.magic.essence.value, essenceBefore - 4);

await spell.update({ "system.activities": { custo: { id: "custo", type: "utility", name: "Custo próprio", activation: "", cost: { resource: "essence", mode: "override", amount: 2 } } } });
const { useActivity } = await import("../scripts/documents/activities.mjs");
await useActivity(actor, spell, "custo");
assert.equal(actor.system.magic.essence.value, essenceBefore - 6, "atividade consume valor próprio de essência quando configurada como override");
await spell.update({ "system.staminaCost": 4, "system.activities": {
  sum: { id: "sum", type: "utility", name: "Custo somado", activation: "", cost: { resource: "essence", mode: "item", amount: 2 } },
  stamina: { id: "stamina", type: "utility", name: "Stamina", activation: "", cost: { resource: "stamina", mode: "item", amount: 2 } },
  parent: { id: "parent", type: "utility", name: "Atividade principal", activation: "", calls: { child: true } },
  child: { id: "child", type: "utility", name: "Efeito secundário", activation: "" }
} });
assert.equal(activityResourceCost(spell.system.activities.sum.cost, spell.system), 6);
await useActivity(actor, spell, "sum");
assert.equal(actor.system.magic.essence.value, essenceBefore - 12, "atividade soma 2 ao custo-base 4");
const staminaBeforeCost = actor.system.resources.stamina.value;
await useActivity(actor, spell, "stamina");
assert.equal(actor.system.resources.stamina.value, staminaBeforeCost - 6, "atividade soma stamina própria ao custo-base");
await useActivity(actor, spell, "parent");
assert.ok(log.chat.at(-1).content.includes('data-zero-call="child"'), "a atividade chamada aparece como botão separado no chat");

await actor.update({ "system.magic.essence.value": essenceBefore });
await actor.castZeroSpell(spell, { activityId: "sum" });
assert.equal(actor.system.magic.essence.value, essenceBefore - 6, "conjuração paga custo-base e extra da atividade sem duplicar o base");

// recuperação: valor fixo por clique, sem depender do tempo do mundo (detalhes em v09.test.mjs)
const recoveryActor = makeActor();
await recoveryActor.update({
  "system.details.created": true, "system.attributes.inteligencia.value": 30,
  "system.details.castingAttribute": "inteligencia", "system.skillTree.duras.recuperacao_magica.level": 2,
  "system.magic.essence.value": 0
});
const recovery = await recoveryActor.recoverEssence();
assert.equal(recovery.recovered, 3.24, "10% de T18% × essência-base 180");
assert.equal(recoveryActor.system.magic.essence.value, 3.24);
assert.equal(recoveryActor.needsWorldTimeUpdate(), false, "essência faltante não agenda recuperação por tick");
await recoveryActor.update({ "system.magic.essence.value": 0 });
const longRest = await recoveryActor.restInjuries({ long: true });
assert.equal(longRest.essenceRecovered, 98, "descanso longo recupera base × T × 3 arredondado para cima");

// armadura equipada muda a CA
await actor.createEmbeddedDocuments("Item", [{ name: "Couraça", type: "equipment", system: { equipped: true, armorBase: 18, armorAddsDex: false, armorClassBonus: 0 } }]);
assert.equal(actor.system.defense.armorClass, 18);

// ataque por atividade: alvo escolhido DEPOIS, redução e dano atômico
const { performApplication } = await import("../scripts/documents/activities.mjs");
const target = makeActor(); target.uuid = "Actor.alvo";
await target.update({ "system.skillTree.duras.constituicao.specs.Física": 2 });
assert.equal(target.system.defense.reductionPercent, 18, "Constituição Física nível 2 = 18% de redução");
await target.update({ "system.resources.life.value": target.system.resources.life.max, "system.resources.stamina.value": target.system.resources.stamina.max });
const lifeBefore = target.system.resources.life.value;
const pending = { id: "a1", kind: "attack", itemName: "Espada", activityName: "Golpe", attackerName: "Teste", applied: [], attack: { total: 20, critical: false }, damage: { applies: "both", parts: [{ formula: "20", total: 20, type: "cortante" }] } };
await actor.update({ "system.pendingAttacks": [pending] });
const updatesBefore = target.updates.length;
await performApplication({ attacker: actor, pending, target, decision: {} });
assert.equal(target.updates.length, updatesBefore + 1, "dano é aplicado com UMA atualização no alvo");
assert.equal(target.system.resources.life.value, lifeBefore - 16, "20 com 18% de redução = 16");
assert.equal(target.system.skillTree.duras.evasao.successPoints, 1, "acerto acima da CA concede sucesso à Evasão");
assert.ok(actor.system.pendingAttacks[0].applied.includes(target.uuid), "alvo registrado como já aplicado");

await target.updateTree(tree => { tree.aracnoids.deslocamento.level = 1; tree.aracnoids.deslocamento.webUses = 0; });
await target.restInjuries({ long: true });
assert.equal(target.system.skillTree.aracnoids.deslocamento.webUses, 1, "descanso longo recupera uma Teia por aracnoide");

// tempo do mundo: ator calmo não é tocado
const calm = makeActor();
await calm.update({ "system.magic.essence.value": calm.system.magic.essence.max });
const ticks = calm.updates.length;
if (!calm.needsWorldTimeUpdate()) { await calm.advanceWorldTime(86400 * 3); assert.equal(calm.updates.length, ticks, "ator calmo: nenhuma atualização"); }

// aspecto: quentura gera rolagens e dano periódico
await actor.adjustCounter("quentura", 40);
assert.ok(actor.system.counterTime.lastWorldTime >= 0);
rollQueue.push(15, 15);
await actor.advanceCounterRounds(1);
assert.ok(log.chat.some(m => /Quentura/.test(m.content)));

// XSS: nomes entram escapados no chat
await actor.update({ name: "<img src=x onerror=alert(1)>" });
log.chat.length = 0;
await actor.resetActions();
await actor.applyHealing(1);
const evil = (await actor.createEmbeddedDocuments("Item", [{ name: "<script>x</script>", type: "spell", system: { level: 1, essenceCost: 1, cost: 0, tags: [], description: "" } }]))[0];
await actor.castZeroSpell(evil);
assert.ok(log.chat.every(m => !m.content.includes("<script>")), "nome do item é escapado no cartão");

// nenhuma mensagem de chat pode trazer instruções/explicações de regra
{
  const banned = /compare|precisa superar|acima da evas|aplique |selecione|deve remover|não gera ponto|livre para|role \d+d/i;
  const offenders = log.chat.filter(message => banned.test(message.content)).map(message => message.content.replace(/<[^>]+>/g, " ").slice(0, 90));
  assert.deepEqual(offenders, [], "textos explicativos no chat");
}
console.log(`load-smoke ok (${log.chat.length} mensagens, avisos: ${log.warn.length}, erros: ${log.error.length})`);
assert.equal(log.error.length, 0, `erros inesperados: ${log.error.join(" | ")}`);
