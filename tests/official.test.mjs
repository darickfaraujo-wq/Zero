/** Compêndios oficiais: os 237 registros do grimório + contêineres + variantes, convertidos e usados de ponta a ponta. */
import assert from "node:assert/strict";
import { installFoundry, log, rollQueue, defaultsFromSchema } from "./foundry-stub.mjs";
import { planItemImport } from "../scripts/import/zero-import.mjs";
import { GRIMORIO_SEED } from "../scripts/data/grimorio-seed.mjs";
import { officialPayload, OFFICIAL_SIZES, OFFICIAL_USES, OFFICIAL_CONTAINERS, markUses, activationOf } from "../scripts/import/official-items.mjs";
import { SIZES, itemWeight, containerSummaries } from "../scripts/rules/carry.mjs";
import { OFFICIAL_SEED_VERSION } from "../scripts/import/official-seed.mjs";
import { TREE_INDEX, SPELL_COSTS } from "../scripts/data/zero-data.mjs";

installFoundry();
await import("../scripts/zero.mjs");
for (const fn of log.hooks.init) fn();
const { ZeroActor } = await import("../scripts/documents/actor.mjs");
const { performApplication } = await import("../scripts/documents/activities.mjs");
const Character = CONFIG.Actor.dataModels.character;
const plan = planItemImport(officialPayload(GRIMORIO_SEED), []);
const norm = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const byName = name => plan.creates.find(item => norm(item.name) === norm(name));
const clone = value => JSON.parse(JSON.stringify(value));
const newActor = async () => {
  const actor = new ZeroActor({ name: "T", type: "character", system: defaultsFromSchema(Character.defineSchema()) });
  actor.prepareDerivedData();
  await actor.update({ "system.details.created": true, "system.attributes.inteligencia.value": 30, "system.details.castingAttribute": "inteligencia", "system.magic.essence.value": 100, "system.resources.stamina.value": 50 });
  return actor;
};
const give = async (actor, name, patch = {}) => {
  const data = clone(byName(name));
  Object.assign(data.system, patch);
  const [item] = await actor.createEmbeddedDocuments("Item", [data]);
  return item;
};
const refresh = actor => { actor.system = clone(actor._source.system); actor.prepareDerivedData(); return actor; };
const pool = (item, id) => item._source.system.activities[id].consumable.value;

/* ---------- o conteúdo ---------- */
assert.equal(plan.conflicts.length, 0); assert.equal(plan.skipped.length, 0);
assert.deepEqual([147, 49].map(count => count), [plan.creates.filter(i => i.type === "talent").length, plan.creates.filter(i => i.type === "spell").length], "147 talentos e 49 magias");
const gear = plan.creates.filter(i => ["weapon", "equipment"].includes(i.type));
assert.equal(gear.length, 41 + OFFICIAL_CONTAINERS.length + 1 + 3, "41 equipamentos + 11 contêineres + Dinheiro (todos do grimório) + 3 variantes de arma de fogo");
assert.equal(new Set(plan.creates.map(item => item.system.sourceId)).size, plan.creates.length, "ids de origem únicos");

// tudo o que o importador gera cabe nos modelos (campos desconhecidos seriam descartados pelo Foundry)
for (const item of plan.creates) {
  const schema = CONFIG.Item.dataModels[item.type]?.defineSchema();
  assert.ok(schema, `modelo de ${item.type}`);
  const unknown = Object.keys(item.system).filter(key => !(key in schema));
  assert.deepEqual(unknown, [], `${item.name}: campos fora do modelo`);
}

// tamanho (slots) e peso em kg
for (const [slugName, code] of Object.entries(OFFICIAL_SIZES)) {
  const item = gear.find(entry => entry.system.sourceId && entry.name && entry.system.sizeCode === code && entry.system.tags?.length >= 0 && entry.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === slugName);
  assert.ok(item, `${slugName} tem tamanho ${code}`);
}
const slots = name => SIZES[byName(name).system.sizeCode].slots;
assert.deepEqual(["Arma Curta", "Arma Média", "Arma Grande", "Armadura Pesada", "Escudo Pequeno", "Catalizador", "Kit De Ferraria"].map(slots), [1, 3, 4, 5, 1, 2, 3], "slots pelo tamanho (P=1 … E=5)");
assert.equal(byName("Arma Curta").system.weight, 0.5); assert.equal(byName("Armadura Pesada").system.weight, 30, "peso do grimório em kg, total do item");
assert.ok(gear.filter(item => !item.system.container?.enabled).every(item => item.system.sizeCode), "todo equipamento tem tamanho");

// contêineres da tabela
for (const [nome, size, weight, capacityKg, containerSlots, cost] of OFFICIAL_CONTAINERS) {
  const item = byName(nome);
  assert.ok(item, nome);
  assert.deepEqual([item.system.sizeCode, item.system.weight, item.system.container.capacityKg, item.system.container.slots, item.system.cost, item.system.container.enabled], [size, weight, capacityKg, containerSlots, cost, true], `${nome} confere com a tabela`);
}

// itens em lote: peso cai com o uso e somem ao zerar (menos "em caixa")
for (const [slugName, uses] of Object.entries(OFFICIAL_USES)) {
  const item = gear.find(entry => entry.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === slugName);
  assert.ok(item, slugName);
  const activity = item.system.activities[item.system.weightActivity];
  assert.deepEqual([activity.consumable.enabled, activity.consumable.value, activity.consumable.max, item.system.boxed], [true, uses, uses, false], `${item.name}: ${uses} usos, peso ligado ao uso`);
}
assert.equal(markUses("3 usos"), 3); assert.equal(markUses("1 uso"), 1); assert.equal(markUses("5 munições"), 5); assert.equal(markUses("Até sair de combate"), 0);
assert.deepEqual(["Ação", "Ação Rápida", "Reação", "", "variável"].map(activationOf), ["action", "bonus", "reaction", "", ""]);

/* ---------- arma de fogo + munição ---------- */
{
  const a = await newActor();
  const gun = await give(a, "Arma De Fogo Curta"), ammo = await give(a, "Munição .45");
  assert.equal(pool(gun, "disparo"), 10, "pente de 10"); assert.ok(ammo._source.system.tags.includes(".45"), "a munição é achada pela etiqueta do calibre");
  rollQueue.length = 0;
  await a.update({ "system.actions.action": 1 });
  const shot = await a.useActivity(gun, "disparo");
  assert.ok(shot.attack); assert.equal(pool(gun, "disparo"), 9, "cada disparo gasta 1 do pente"); assert.equal(a.system.actions.action, 0);
  await a.update({ "system.actions.action": 1 });
  const burst = await a.useActivity(gun, "rajada", { attackChoices: { disparo: { advantage: 0, spec: null } } });
  assert.equal(burst.results.length, 3, "3 tiros por ação"); assert.equal(pool(gun, "disparo"), 6); assert.equal(a.system.actions.action, 0, "uma ação para a rajada");
  await gun.update({ "system.activities.disparo.consumable.value": 0 });
  await a.update({ "system.actions.action": 1, "system.actions.bonus": 1 });
  log.warn.length = 0; assert.equal(await a.useActivity(gun, "disparo"), false); assert.match(log.warn.at(-1), /Sem carga/, "sem munição no pente não atira");
  const loose = await a.useActivity(gun, "recarregar-3"); assert.equal(loose.amount, 3); assert.equal(pool(gun, "disparo"), 3); assert.equal(pool(ammo, "usar"), 27, "recarregar gasta a munição do inventário"); assert.equal(a.system.actions.action, 0, "3 balas: uma ação");
  const one = await a.useActivity(gun, "recarregar-1"); assert.equal(one.amount, 1); assert.equal(a.system.actions.bonus, 0, "1 bala: ação rápida");
  await a.update({ "system.actions.action": 1 });
  const clip = await a.useActivity(gun, "recarregar-pente"); assert.equal(clip.amount, 6, "pente todo (faltavam 6)"); assert.equal(pool(gun, "disparo"), 10); assert.equal(pool(ammo, "usar"), 20);
  // a munição acaba: some do inventário; peso proporcional antes disso
  refresh(a); assert.equal(itemWeight(ammo.system), Math.round(0.5 * 20 / 30 * 1000) / 1000, "o peso da caixa cai com o uso");
  assert.ok(a.items.get(ammo.id));
  await ammo.update({ "system.activities.usar.consumable.value": 2 });
  await gun.update({ "system.activities.disparo.consumable.value": 0 }); await a.update({ "system.actions.action": 1 });
  const rest = await a.useActivity(gun, "recarregar-pente"); assert.equal(rest.amount, 2, "recarrega só o que há"); assert.equal(a.items.get(ammo.id), undefined, "munição zerada: o item some");
  // as outras pré-definições
  const second = await give(a, "Arma de Fogo Curta (pré-definição 2)"), third = await give(a, "Arma de Fogo Curta (pré-definição 3)");
  assert.deepEqual([pool(second, "disparo"), second._source.system.activities.rajada.multi.firstCount, second._source.system.activities.disparo.damage.parts.p0.formula], [6, 2, "1d8"]);
  assert.deepEqual([pool(third, "disparo"), third._source.system.activities.rajada, third._source.system.ammo, third._source.system.activities.disparo.damage.parts.p0.formula], [4, undefined, ".50", "1d12"]);
  const media = await give(a, "Arma De Fogo Média"), precisao = await give(a, "Arma De Fogo De Precisão");
  assert.deepEqual([pool(media, "disparo"), media._source.system.activities.rajada.multi.firstCount, pool(precisao, "disparo"), precisao._source.system.activities.disparo.damage.parts.p0.formula], [30, 6, 20, "2d8"]);
}

/* ---------- integridade de todos os itens gerados ---------- */
{
  const slugify = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const stockKeys = new Set(plan.creates.filter(item => item.system.weightActivity).flatMap(item => [item.name, ...(item.system.tags ?? [])].map(slugify)));
  const problems = [];
  for (const item of plan.creates) {
    const system = item.system, activities = system.activities ?? {}, ids = Object.keys(activities);
    for (const [id, activity] of Object.entries(activities)) {
      if (activity.id !== id) problems.push(`${item.name}: id da atividade ${id} ≠ ${activity.id}`);
      for (const called of Object.keys(activity.calls ?? {})) if (!activities[called]) problems.push(`${item.name}/${id}: chama "${called}" que não existe`);
      if (activity.type === "multiattack") for (const key of [activity.multi.first, activity.multi.second].filter(Boolean)) if (activities[key]?.type !== "attack") problems.push(`${item.name}/${id}: multi-ataque aponta "${key}"`);
      if (activity.type === "reload") {
        const targetItem = activity.reload.itemId ? null : item;
        if (targetItem && !activities[activity.reload.activityId]?.consumable?.enabled) problems.push(`${item.name}/${id}: recarga sem atividade consumível "${activity.reload.activityId}"`);
        const source = activity.reload.sourceItem;
        if (source && !stockKeys.has(slugify(source))) problems.push(`${item.name}/${id}: não existe item de estoque "${source}"`);
      }
      if (activity.cost?.resource === "item" && !stockKeys.has(slugify(activity.cost.item))) problems.push(`${item.name}/${id}: custo em item inexistente "${activity.cost.item}"`);
      if (activity.consumable?.enabled && !(activity.consumable.max > 0 && activity.consumable.value <= activity.consumable.max)) problems.push(`${item.name}/${id}: consumível inválido`);
      if (activity.type === "attack" && activity.attack.skill === "acerto_armado" && activity.attack.spec && !["Arma Curta", "Arma Média", "Arma Grande", "Arma de Arremesso", "Disparo Manual", "Disparo Mecânico", "Arma de Fogo Curta", "Arma de Fogo Média", "Arma de Fogo de Precisão", "Catalizador"].includes(activity.attack.spec)) problems.push(`${item.name}/${id}: especialização inexistente "${activity.attack.spec}"`);
      for (const effect of Object.values(activity.effects ?? {})) if (effect.kind === "mark" && !effect.markName) problems.push(`${item.name}/${id}: marca sem nome`);
    }
    if (system.weightActivity && !activities[system.weightActivity]?.consumable?.enabled) problems.push(`${item.name}: peso ligado a uma atividade que não é consumível`);
    if (system.linkedDura && !TREE_INDEX.duras[system.linkedDura]) problems.push(`${item.name}: perícia ligada inexistente "${system.linkedDura}"`);
    if (item.type === "spell") {
      const level = system.level;
      if (!(level >= 0 && level <= 9)) problems.push(`${item.name}: nível ${level}`);
      if (system.overload !== (level >= 1 ? SPELL_COSTS[level].overload : 0)) problems.push(`${item.name}: sobrecarga ${system.overload} não bate com o nível ${level}`);
    }
    if (["weapon", "equipment"].includes(item.type)) {
      if (!(system.weight >= 0)) problems.push(`${item.name}: peso inválido`);
      if (!system.container?.enabled && !system.sizeCode) problems.push(`${item.name}: sem tamanho`);
      if (system.container?.enabled && !(system.container.capacityKg > 0 && system.container.slots > 0)) problems.push(`${item.name}: contêiner sem capacidade`);
    }
    if (item.type === "talent" || item.type === "spell") for (const upgrade of system.upgrades ?? []) if (!(upgrade.cost >= 0) || !upgrade.name) problems.push(`${item.name}: melhoria inválida`);
  }
  assert.deepEqual(problems, [], `problemas de integridade:\n${problems.join("\n")}`);
  // cada tipo de atividade usado existe no sistema
  const types = new Set(plan.creates.flatMap(item => Object.values(item.system.activities ?? {}).map(activity => activity.type)));
  for (const type of types) assert.ok(["attack", "damage", "save", "heal", "effect", "utility", "multiattack", "reload"].includes(type), `tipo ${type}`);
}

/* ---------- pentes ---------- */
{
  let a = await newActor();
  const answer = key => { foundry.applications.api.DialogV2.wait = async () => key ? { key, data: null } : null; };
  const setup = async ({ magazine, loaded = 0, weaponMagazine = true }) => {
    a = await newActor(); // ator novo a cada cenário (outros pentes no inventário mudariam qual é puxado)
    const gun = await give(a, "Arma De Fogo Curta", { magazine: weaponMagazine });
    await gun.update({ "system.activities.disparo.consumable.value": loaded });
    const mag = await give(a, "Munição .45", { magazine: true });
    await mag.update({ "system.activities.usar.consumable.value": magazine });
    await a.update({ "system.actions.action": 1, "system.actions.bonus": 1 });
    return { gun, mag };
  };
  assert.equal(byName("Arma De Fogo Curta").system.magazine, true, "as armas de fogo oficiais aceitam pente");
  let t = await setup({ magazine: 10 });
  foundry.applications.api.DialogV2.wait = async () => { throw new Error("não deveria perguntar quando o pente tem o valor da arma"); };
  let done = await a.useActivity(t.gun, "recarregar-pente");
  assert.equal(pool(t.gun, "disparo"), 10, "pente de 10 em arma de 10"); assert.equal(a.items.get(t.mag.id), undefined, "o pente foi todo usado e o item some");
  // "puxar 1" também puxa o pente inteiro
  t = await setup({ magazine: 10 });
  done = await a.useActivity(t.gun, "recarregar-1");
  assert.equal(pool(t.gun, "disparo"), 10, "mesmo uma recarga de 1 puxa todas as 10 munições do pente"); assert.equal(done.magazine, true);
  // pente maior que a arma: pergunta, carrega o que cabe e o resto fica solto (sem a função pente)
  t = await setup({ magazine: 15 }); answer("yes");
  done = await a.useActivity(t.gun, "recarregar-pente");
  assert.equal(pool(t.gun, "disparo"), 10); assert.equal(pool(t.mag, "usar"), 5, "sobram 5"); assert.equal(t.mag._source.system.magazine, false, "o resto deixa de ser pente"); assert.ok(a.items.get(t.mag.id));
  // cancelar a pergunta não muda nada nem gasta a ação
  t = await setup({ magazine: 15 }); answer(null);
  assert.equal(await a.useActivity(t.gun, "recarregar-pente"), null); assert.deepEqual([pool(t.gun, "disparo"), pool(t.mag, "usar"), a.system.actions.action], [0, 15, 1]);
  // pente menor: pergunta e carrega só o que ele tem
  t = await setup({ magazine: 6 }); answer("yes");
  await a.useActivity(t.gun, "recarregar-pente"); assert.equal(pool(t.gun, "disparo"), 6, "pente menor: a arma fica com 6");
  // arma com munição: as que estavam nela voltam para um pente da mesma munição
  t = await setup({ magazine: 10, loaded: 4 }); const before = a.items.contents.length; answer("yes");
  await a.useActivity(t.gun, "recarregar-pente");
  assert.equal(pool(t.gun, "disparo"), 10);
  const returned = a.items.contents.find(item => item.name === "Munição .45" && item.id !== t.mag.id && item._source.system.magazine && pool(item, "usar") === 4);
  assert.ok(returned, "as 4 munições que estavam na arma voltaram para um pente novo de .45"); assert.equal(a.items.get(t.mag.id), undefined);
  // arma sem pente: a munição do estoque é usada solta (só o que a recarga pede)
  t = await setup({ magazine: 10, weaponMagazine: false });
  await a.useActivity(t.gun, "recarregar-1"); assert.equal(pool(t.gun, "disparo"), 1, "arma que não aceita pente recarrega 1 bala"); assert.equal(pool(t.mag, "usar"), 9);
  // arma cheia
  t = await setup({ magazine: 5, loaded: 10 }); log.warn.length = 0;
  assert.equal(await a.useActivity(t.gun, "recarregar-pente"), false); assert.match(log.warn.at(-1), /já está cheio/);
  foundry.applications.api.DialogV2.wait = async () => null;
}

/* ---------- kits ligados a perícias e marcas com instrumento ---------- */
{
  const a = await newActor();
  const kit = await give(a, "Kit De Carpintaria");
  assert.deepEqual([kit._source.system.linkedDura, kit._source.system.activities.usar.consumable?.enabled ?? false], ["carpintaria", false], "o kit é ligado à perícia e é reutilizável");
  assert.equal(byName("Kit Cirúrgico").system.linkedDura, "cirurgia");
  await a.update({ "system.skillTree.duras.carpintaria.level": 1, "system.skillTree.duras.carpintaria.successPoints": 0 });
  const tests = []; const realRoll = a.rollDura.bind(a); a.rollDura = async (id, options) => { tests.push(id); return realRoll(id, options); };
  const ask = handler => { foundry.applications.api.DialogV2.wait = async options => handler(options.content, options); };
  // usar o kit pergunta se faz o teste da perícia
  ask(content => content.includes("Fazer também um teste de <b>Carpintaria</b>") ? { key: "yes", data: null } : null);
  rollQueue.length = 0; await a.useActivity(kit, "usar"); assert.deepEqual(tests, ["carpintaria"], "sim: faz o teste da perícia ligada");
  tests.length = 0; ask(() => ({ key: "no", data: null })); await a.useActivity(kit, "usar"); assert.deepEqual(tests, [], "não: só usa o item");
  // fazer o teste da perícia pergunta se usa o kit (e o kit não pergunta de novo)
  const sheet = new (await import("../scripts/sheets/actor-sheet.mjs")).ZeroActorSheet({ document: a });
  const prompts = [];
  ask(content => { prompts.push(content); if (content.includes("Vantagens")) return { key: "roll", data: { get: key => ({ adv: "0", dis: "0" })[key] ?? null } }; if (content.includes("Usar <b>Kit De Carpintaria</b>")) return { key: "yes", data: null }; return null; });
  tests.length = 0; rollQueue.length = 0; await sheet.op_rollDura({ dataset: { id: "carpintaria" } });
  assert.ok(prompts.some(content => content.includes("Usar <b>Kit De Carpintaria</b>")), "o teste pergunta se usa o kit ligado");
  assert.ok(!prompts.some(content => content.includes("Fazer também um teste")), "…e o kit usado pelo teste não pergunta o teste de novo");
  assert.deepEqual(tests, ["carpintaria"], "e o teste acontece");
  prompts.length = 0; tests.length = 0;
  ask(content => { prompts.push(content); return content.includes("Vantagens") ? { key: "roll", data: { get: key => ({ adv: "0", dis: "0" })[key] ?? null } } : { key: "no", data: null }; });
  await sheet.op_rollDura({ dataset: { id: "carpintaria" } }); assert.deepEqual(tests, ["carpintaria"], "recusar o kit não impede o teste");
  // marcas: perguntam se usa o instrumento (sim por padrão); recusar não gasta
  const marker = await give(a, "Instrumento De Marcação"), spell = await give(a, "Anjo Da Guarda", { learned: true, cost: 0 });
  assert.equal(spell._source.system.activities.marcar.cost.ask, true, "as marcas perguntam pelo instrumento");
  let defaultYes = null; ask((content, options) => { defaultYes = options.buttons?.find(button => button.default)?.action; return { key: "no", data: null }; });
  await a.useActivity(spell, "marcar"); assert.equal(pool(marker, "usar"), 10, "não usar: o instrumento não gasta"); assert.equal(defaultYes, "yes", "a opção de usar vem ativa por padrão");
  ask(() => ({ key: "yes", data: null })); await a.useActivity(spell, "marcar"); assert.equal(pool(marker, "usar"), 9, "usar: gasta 1");
  await marker.update({ "system.activities.usar.consumable.value": 0 }); marker.delete && await marker.delete();
  ask(() => ({ key: "no", data: null })); assert.ok(await a.useActivity(spell, "marcar"), "sem o instrumento ainda dá para marcar se disser que não vai usá-lo");
  foundry.applications.api.DialogV2.wait = async () => null; a.rollDura = realRoll;
}

/* ---------- arremesso, arco e kits ---------- */
{
  const a = await newActor();
  const darts = await give(a, "Arma De Arremesso");
  assert.equal(pool(darts, "arremessar"), 15);
  for (let i = 0; i < 3; i++) await a.useActivity(darts, "arremessar");
  assert.equal(pool(darts, "arremessar"), 12); refresh(a); assert.equal(itemWeight(darts.system), 1.5 * 12 / 15, "1,5 kg × 12/15");
  await darts.update({ "system.activities.arremessar.consumable.value": 1 });
  await a.useActivity(darts, "arremessar"); assert.equal(a.items.get(darts.id), undefined, "o último arremesso: o item some");
  const boxedDarts = await give(a, "Arma De Arremesso", { boxed: true });
  await boxedDarts.update({ "system.activities.arremessar.consumable.value": 1 }); await a.useActivity(boxedDarts, "arremessar");
  assert.ok(a.items.get(boxedDarts.id), "em caixa: fica com peso 0"); assert.equal(itemWeight(boxedDarts.system), 0);

  const bow = await give(a, "Disparo Manual"), arrows = await give(a, "Flechas/Virotes");
  assert.equal(pool(bow, "disparo"), 1, "o arco vem armado");
  await a.useActivity(bow, "disparo"); assert.equal(pool(bow, "disparo"), 0);
  await a.update({ "system.actions.bonus": 1 }); await a.useActivity(bow, "recarregar");
  assert.deepEqual([pool(bow, "disparo"), pool(arrows, "usar"), a.system.actions.bonus], [1, 14, 0], "recarregar gasta uma flecha e uma ação rápida");
  const bandages = await give(a, "Bandagens"); await a.useActivity(bandages, "usar"); assert.equal(pool(bandages, "usar"), 9);
}

/* ---------- armadura e escudo ---------- */
{
  const a = await newActor();
  await a.update({ "system.attributes.destreza.value": 20 });
  const base = a.system.defense.armorClass;
  const medium = await give(a, "Armadura Média", { equipped: true });
  assert.deepEqual([medium._source.system.armorBase, medium._source.system.armorDexMax, medium._source.system.damageReduction, medium._source.system.durabilityMax], [14, 3, 2, 30]);
  assert.equal(a.system.defense.armorClass, 14 + 3, "14+Des com teto de +3 (Des 20 daria +5)");
  assert.equal(a.system.defense.flatReduction, 2, "reduz o dano recebido em 2");
  const shield = await give(a, "Escudo Médio", { equipped: true });
  assert.equal(shield._source.system.activities.aparar.activation, "reaction");
  // dano físico: a armadura e a guarda reduzem (comparado com quem não veste nada)
  const attacker = await newActor(), bare = await newActor();
  await bare.update({ "system.attributes.destreza.value": 20 });
  const sword = await give(attacker, "Arma Média"); rollQueue.length = 0;
  const hit = await attacker.useActivity(sword, "ataque");
  const pending = { ...hit.pending, damage: { applies: "both", parts: [{ formula: "10", total: 10, type: "cortante", note: "" }] }, attack: { ...hit.pending.attack, total: 99, critical: false } };
  const lost = async target => {
    await target.update({ "system.resources.life.value": target.system.resources.life.max, "system.resources.stamina.value": target.system.resources.stamina.max });
    const before = target.system.resources.life.value;
    await performApplication({ attacker, pending: { ...pending }, target, decision: { attackTotal: 99 } });
    return before - target.system.resources.life.value; // dano na Vida (o acerto pleno atinge Stamina e Vida)
  };
  const withoutArmor = await lost(bare), withArmor = await lost(a);
  assert.ok(withoutArmor > 0); assert.equal(withoutArmor - withArmor, 2, "a Armadura Média reduz o dano recebido em 2");
  // guarda do escudo: o efeito "guarda" é aplicado por uma atividade e vale para o próximo dano
  rollQueue.length = 0; rollQueue.push(2); // o stub devolve 5 para fórmulas sem dados; aqui a guarda sai 2 (Escudo Médio)
  const used = await a.useActivity(shield, "aparar");
  assert.equal(used.pending.effects[0].formula, "2", "a atividade guarda exatamente 2 (o valor do Escudo Médio)");
  await performApplication({ attacker: a, pending: used.pending, target: a, decision: {} });
  assert.equal(a._source.system.guard, 2, "Escudo Médio: a reação guarda 2");
  assert.equal(withoutArmor - await lost(a), 4, "armadura (2) + guarda (2)");
  assert.equal(a._source.system.guard, 0, "a guarda vale para um dano só");
  assert.equal(withoutArmor - await lost(a), 2, "depois, só a armadura");
}

/* ---------- marcas ---------- */
{
  const a = await newActor(), target = await newActor();
  foundry.applications.api.DialogV2.wait = async () => ({ key: "yes", data: null }); // usar o instrumento (padrão)
  const marker = await give(a, "Instrumento De Marcação"), spell = await give(a, "Anjo Da Guarda", { learned: true, cost: 0 });
  const mark = spell._source.system.activities.marcar;
  assert.deepEqual([mark.effects.e0.kind, mark.effects.e0.markName, mark.effects.e0.uses, mark.cost.resource, mark.cost.item], ["mark", "Anjo Da Guarda", 3, "item", "Instrumento De Marcação"], "a magia desenha uma marca de 3 usos e gasta o instrumento");
  rollQueue.length = 0;
  const used = await a.useActivity(spell, "marcar");
  assert.equal(pool(marker, "usar"), 9, "gasta 1 uso do Instrumento de Marcação");
  await performApplication({ attacker: a, pending: used.pending, target, decision: {} });
  assert.equal(target._source.system.marks.length, 1); assert.deepEqual([target._source.system.marks[0].name, target._source.system.marks[0].uses, target._source.system.marks[0].maxUses], ["Anjo Da Guarda", 3, 3]);
  assert.equal(await target.useMark(target._source.system.marks[0].id), 2, "usar a marca gasta um uso");
  await target.useMark(target._source.system.marks[0].id); await target.useMark(target._source.system.marks[0].id);
  assert.equal(target._source.system.marks.length, 0, "marca esgotada sai do corpo");
  // sem o instrumento não desenha
  await a.deleteEmbeddedDocuments?.("Item", [marker.id]); await marker.delete();
  log.warn.length = 0; assert.equal(await a.useActivity(spell, "marcar"), false); assert.match(log.warn.at(-1), /Sem Instrumento De Marcação/);
  foundry.applications.api.DialogV2.wait = async () => null;
}

/* ---------- magias com efeito ---------- */
{
  const a = await newActor();
  const orb = await give(a, "Orbe de Fogo", { learned: true, cost: 0 });
  assert.deepEqual([orb._source.system.activities.orbe.type, orb._source.system.activities.orbe.activation, orb._source.system.activities.orbe.save.onSuccess, orb._source.system.activities.orbe.calls.quentura], ["save", "bonus", "half", true], "Orbe: ação rápida, salvaguarda, metade no sucesso, chama Quentura +1");
  const effect = orb._source.system.activities.quentura.effects.e0;
  assert.deepEqual([effect.kind, effect.aspect, effect.mode], ["aspect", "quentura", "increase"]);
  const impact = await give(a, "Impacto", { learned: true, cost: 0 });
  assert.equal(impact._source.system.activities.cair.effects.e0.condition, "caido", "Impacto: se falhar, cai");
  assert.equal(byName("Controle De Maldição").system.level, 0, "magia Especial: nível 0");
  assert.equal(plan.warnings.filter(text => /não reconhecido/.test(text)).length, 0, "sem avisos de nível");
}

/* ---------- contêineres com itens oficiais ---------- */
{
  const a = await newActor();
  const belt = await give(a, "Bolsa de Cinto"), mag = await give(a, "Munição 9mm"), kit = await give(a, "Kit De Costura"), sword = await give(a, "Arma Média");
  assert.equal(await a.storeItem(mag.id, belt.id), true); assert.equal(await a.storeItem(kit.id, belt.id), true, "2 slots de 3");
  const extra = await give(a, "Bandagens");
  assert.equal(await a.storeItem(extra.id, belt.id), true, "3º slot");
  const fourth = await give(a, "Carvão");
  log.warn.length = 0; assert.equal(await a.storeItem(fourth.id, belt.id), false); assert.match(log.warn.at(-1), /faltam slots/, "a bolsa de cinto só tem 3 slots");
  assert.equal(await a.storeItem(sword.id, belt.id), false, "arma média (G = 3 slots) não cabe");
  const pack = await give(a, "Mochila Média");
  assert.equal(await a.storeItem(sword.id, pack.id), true); assert.equal(await a.storeItem(belt.id, pack.id), true, "bolsa dentro da mochila ocupa o tamanho dela (1 slot)");
  refresh(a);
  const summary = containerSummaries(a.items).find(entry => entry.id === pack.id);
  assert.deepEqual([summary.slotsUsed, summary.slotsMax, summary.kgMax], [3 + 1, 12, 25]);
  assert.equal(a.system.carry.over, false);
}

/* ---------- contêiner estilo D&D / maleta do RE4 ---------- */
{
  const fs = await import("node:fs");
  const { renderTemplate } = await import("./hbs-lite.mjs");
  const { ZeroItemSheet } = await import("../scripts/sheets/item-sheet.mjs");
  const { ZeroActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
  const { containerLayout, canStore } = await import("../scripts/rules/carry.mjs");
  const a = await newActor();
  globalThis.fromUuid = async uuid => [...a.items].find(item => item.uuid === uuid) ?? null;
  const maleta = await give(a, "Maleta De Ferramentas"), aljava = await give(a, "Aljava"), flechas = await give(a, "Flechas/Virotes"), kit = await give(a, "Kit De Costura"), sword = await give(a, "Arma Média"), disguise = await give(a, "Kit De Disfarce");
  assert.equal(maleta._source.system.container.slots, 6); assert.equal(aljava._source.system.container.accepts, "Flechas/Virotes", "a aljava só guarda flechas");
  assert.equal(canStore(a.items, kit.id, aljava.id).ok, false); assert.match(canStore(a.items, kit.id, aljava.id).reason, /só guarda/);
  assert.equal(canStore(a.items, flechas.id, aljava.id).ok, true, "flechas cabem (2 slots de 4)");
  assert.equal(byName("Bandoleira De Munição").system.container.accepts, ".45, 9mm, .50, .308", "a bandoleira só guarda munição de arma de fogo");
  assert.equal(byName("Bolsa De Cinto").system.container.retrieval, "free", "a bolsa de cinto: sacar como ação livre");
  assert.equal(await a.storeItem(kit.id, maleta.id), true); assert.equal(await a.storeItem(flechas.id, maleta.id), true);
  refresh(a);
  const layout = containerLayout(a.items, maleta);
  assert.deepEqual([layout.slotsUsed, layout.slotsMax, layout.cells.length, layout.cells.filter(cell => cell.filled).length], [3, 6, 6, 3], "grade de 6 slots, 3 ocupados (costura 1 + flechas 2)");
  assert.deepEqual(layout.cells.filter(cell => cell.first).map(cell => cell.name).sort(), ["Flechas/Virotes", "Kit De Costura"], "cada item é um bloco com o nome no primeiro slot");
  assert.equal(layout.entries.length, 2);
  const render = async item => renderTemplate(fs.readFileSync(new URL("../templates/item/sheet.hbs", import.meta.url), "utf8"), await new ZeroItemSheet({ document: item })._prepareContext({})).html;
  const html = await render(maleta);
  assert.ok(html.includes("zero-slot-grid") && (html.match(/class="slot/g) ?? []).length === 6 && (html.match(/class="slot filled/g) ?? []).length === 3, "a grade mostra os 6 slots (3 ocupados)");
  assert.ok(html.includes("Kit De Costura") && html.includes('data-action="removeFromContainer"') && html.includes("data-zero-container-drop") && html.includes("Arraste itens"), "lista, botão de tirar e área de soltar");
  assert.ok(!(await render(sword)).includes("zero-slot-grid"), "item comum não tem grade");
  assert.ok((await render(byName("Bolsa De Cinto") && await give(a, "Bolsa De Cinto"))).includes("Sacar: ação livre"), "tempo de saque do contêiner");
  // arrastar e soltar pela ficha do contêiner e pela do personagem
  const sheet = new ZeroItemSheet({ document: maleta });
  assert.equal(await sheet.storeDropped({ type: "Item", uuid: sword.uuid }), true, "a espada (3 slots) ainda cabe nos 3 livres"); refresh(a);
  log.warn.length = 0;
  assert.equal(await sheet.storeDropped({ type: "Item", uuid: disguise.uuid }), false); assert.match(log.warn.at(-1), /faltam slots/, "cheia: recusa");
  assert.equal(await sheet.storeDropped({ type: "Actor", uuid: "x" }), false, "só itens");
  await ZeroItemSheet.removeFromContainer.call(sheet, { preventDefault() {} }, { dataset: { itemId: sword.id } }); assert.equal(sword._source.system.containerId, "", "botão tirar do contêiner");
  const actorSheet = new ZeroActorSheet({ document: a });
  assert.equal(await actorSheet.storeDropped(maleta.id, { type: "Item", uuid: sword.uuid }), true); assert.equal(sword._source.system.containerId, maleta.id, "soltar no contêiner do inventário guarda");
  const other = await newActor(); const stranger = await give(other, "Carvão");
  globalThis.fromUuid = async uuid => [...a.items, ...other.items].find(item => item.uuid === uuid) ?? null;
  assert.equal(await actorSheet.storeDropped(maleta.id, { type: "Item", uuid: stranger.uuid }), false, "item de outro personagem não entra");
  // ficha do personagem: o contêiner abre pelo nome e é zona de soltar
  refresh(a); const actorHtml = renderTemplate(fs.readFileSync(new URL("../templates/actor/sheet.hbs", import.meta.url), "utf8"), await actorSheet._prepareContext({})).html;
  assert.ok(actorHtml.includes('data-container-id="' + maleta.id + '"') && actorHtml.includes('data-op="openContainer"'), "contêiner: abrir e soltar itens");
}

/* ---------- ficha: marcas ativas e campos de armadura ---------- */
{
  const fs = await import("node:fs");
  const { renderTemplate } = await import("./hbs-lite.mjs");
  const { ZeroActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
  const { ZeroItemSheet } = await import("../scripts/sheets/item-sheet.mjs");
  const a = await newActor();
  await a.addMark({ name: "Fortificação", uses: 3, duration: "3 usos", note: "alvo: aliado", source: "Tester: Fortificação" });
  await a.addMark({ name: "Cura Hipotética", uses: 0, duration: "Até sair de combate" });
  const sheet = new ZeroActorSheet({ document: a });
  const html = renderTemplate(fs.readFileSync(new URL("../templates/actor/sheet.hbs", import.meta.url), "utf8"), await sheet._prepareContext({})).html;
  assert.ok(html.includes("Marcas no corpo") && html.includes("Fortificação") && html.includes("Cura Hipotética"), "o painel lista as marcas ativas");
  assert.ok(/mark-uses[^>]*>3 \/ 3</.test(html) && html.includes("Até sair de combate") && html.includes("alvo: aliado"), "usos, duração e campos de cada marca");
  assert.equal((html.match(/data-op="useMark"/g) ?? []).length, 1, "só marca contada tem o botão de usar"); assert.equal((html.match(/data-op="removeMark"/g) ?? []).length, 2);
  const id = a._source.system.marks[0].id;
  await sheet.op_useMark({ dataset: { markId: id } }); assert.equal(a._source.system.marks[0].uses, 2);
  foundry.applications.api.DialogV2.wait = async () => ({ key: "ok", data: { get: key => ({ uses: "5", duration: "5 usos", note: "novo" })[key] } });
  await sheet.op_editMark({ dataset: { markId: id } }); assert.deepEqual([a._source.system.marks[0].uses, a._source.system.marks[0].note], [5, "novo"], "editar usos, duração e observação");
  foundry.applications.api.DialogV2.wait = async () => null;
  await a.addMark({ name: "Fortificação", uses: 3 }); assert.equal(a._source.system.marks.filter(mark => mark.name === "Fortificação").length, 1, "marcar de novo renova (não acumula)");
  await sheet.op_removeMark({ dataset: { markId: a._source.system.marks.at(-1).id } }); assert.equal(a._source.system.marks.length, 1);
  assert.equal(await a.addMark({ name: "  " }), false);
  // armadura na ficha do item
  const item = clone(byName("Armadura Média")); const doc = { id: "x", name: item.name, type: item.type, system: { ...defaultsFromSchema(CONFIG.Item.dataModels.equipment.defineSchema()), ...item.system }, parent: null, isOwner: true, uuid: "Item.x", update: async () => {}, img: "" };
  const itemHtml = renderTemplate(fs.readFileSync(new URL("../templates/item/sheet.hbs", import.meta.url), "utf8"), await new ZeroItemSheet({ document: doc })._prepareContext({})).html;
  for (const field of ["armorDexMax", "damageReduction", "durability", "durabilityMax", "sizeCode", "weight"]) assert.ok(itemHtml.includes(`name="system.${field}"`), `campo ${field}`);
  assert.ok(itemHtml.includes('name="system.damageReduction" value="2"') && itemHtml.includes('name="system.armorDexMax" value="3"'));
}

/* ---------- semeadura dos compêndios ---------- */
{
  const { seedOfficialCompendia } = await import("../scripts/import/official-seed.mjs");
  assert.ok(OFFICIAL_SEED_VERSION);
  const store = new Map([["officialSeed", ""]]);
  game.settings.get = (scope, key) => store.get(key); game.settings.set = async (scope, key, value) => { store.set(key, value); };
  const calls = [];
  const importer = async (payload, options) => { calls.push([Object.keys(payload), options]); return { creates: [] }; };
  await seedOfficialCompendia({ importer }); assert.equal(calls.length, 1, "primeira vez: sincroniza"); assert.equal(calls[0][1].destination, "compendium");
  assert.deepEqual(calls[0][0], ["talentos", "magias", "equipamentos"]);
  assert.equal(store.get("officialSeed"), OFFICIAL_SEED_VERSION, "guarda a versão sincronizada");
  assert.equal(await seedOfficialCompendia({ importer }), null); assert.equal(calls.length, 1, "mesma versão: não repete");
  await seedOfficialCompendia({ importer, force: true }); assert.equal(calls.length, 2, "force sincroniza de novo");
  game.user.isGM = false; assert.equal(await seedOfficialCompendia({ importer, force: true }), null); assert.equal(calls.length, 2, "só o mestre"); game.user.isGM = true;
}

console.log("official: tudo ok");
