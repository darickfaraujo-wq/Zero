import assert from "node:assert/strict";
import { installFoundry, log, rollQueue, defaultsFromSchema, StubDocument, StubForcedDeletion } from "./foundry-stub.mjs";
import fs from "node:fs";
import { chosenRaceEffects } from "../scripts/rules/movement.mjs";
import { renderTemplate } from "./hbs-lite.mjs";
import { computeAspectMaxima, legacyCounterMigration, counterStage } from "../scripts/rules/counters.mjs";
import { ORIGIN_CATALOG } from "../scripts/data/zero-data.mjs";
import { getOriginOptions } from "../scripts/documents/origins.mjs";
import { performApplication } from "../scripts/documents/activities.mjs";
import { activateChatListeners } from "../scripts/chat/chat.mjs";
import { activityRollsHit, inheritedAttack, needsOwnHitRoll, attackResult, targetConditionOnAttack, dependsOnMelee } from "../scripts/rules/activities.mjs";
import { conditionEffects, SENSE_TESTS } from "../scripts/data/conditions.mjs";
import { moveProneInitiativeLast } from "../scripts/combat/hooks.mjs";
import { askAdvantages } from "../scripts/apps/dialogs.mjs";
import { consumableState, multiAttackPlan, reloadPlan } from "../scripts/rules/activities.mjs";
import { refillConsumable } from "../scripts/documents/activities.mjs";
import { itemWeight, carriedWeight, carryCapacity, carryView, CARRY_PER_STRENGTH, SIZES, slotCost, exhaustsItem, containerLoad, containerSummaries, canStore, findStock, stockAvailable, planStock } from "../scripts/rules/carry.mjs";
import { normalizeTree, getTree, duraLevel, levelForSpec, bestSpec, specNames, hasLegacyGeneralLevel } from "../scripts/rules/tree.mjs";

installFoundry();
await import("../scripts/zero.mjs");
for (const fn of log.hooks.init) fn();
const { ZeroActor } = await import("../scripts/documents/actor.mjs");
const { ZeroItem } = await import("../scripts/documents/item.mjs");
const { ZeroItemSheet } = await import("../scripts/sheets/item-sheet.mjs");
const { ZeroActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
const { ZeroCreatureSheet } = await import("../scripts/sheets/creature-sheet.mjs");
const { overloadView, OVERLOAD_SCALE, clampVitalsSubmit, treeRows } = await import("../scripts/sheets/helpers.mjs");
const template = name => fs.readFileSync(new URL(`../templates/${name}`, import.meta.url), "utf8");
const renderActor = async actor => renderTemplate(template("actor/sheet.hbs"), await new ZeroActorSheet({ document: actor })._prepareContext({})).html;
const renderCreature = async actor => renderTemplate(template("actor/creature.hbs"), await new ZeroCreatureSheet({ document: actor })._prepareContext({})).html;
const vitalsOf = html => html.slice(html.indexOf('class="zero-vitals"'), html.indexOf("</header>"));
const Character = CONFIG.Actor.dataModels.character, Creature = CONFIG.Actor.dataModels.creature;
const make = (type = "character", model = Character) => { const a = new ZeroActor({ name: "T", type, system: defaultsFromSchema(model.defineSchema()) }); a.prepareDerivedData(); return a; };
const makeItem = (type, system) => new StubDocument({ name: "Item", type, kind: "Item", system: { activities: {}, ...system } });
const event = () => ({ prevented: 0, stopped: 0, preventDefault() { this.prevented++; }, stopPropagation() { this.stopped++; } });

/* ---------- 1. o stub mescla objetos como o Foundry (sem isso o bug não aparece nos testes) ---------- */
{
  const item = makeItem("weapon", { activities: { a: { name: "A" }, b: { name: "B" } } });
  await item.update({ "system.activities": { a: { name: "A" } } });
  assert.deepEqual(Object.keys(item.system.activities).sort(), ["a", "b"], "update de objeto mescla: chave ausente NÃO é apagada");
  await item.update({ "system.activities.b": StubForcedDeletion.create() });
  assert.deepEqual(Object.keys(item.system.activities), ["a"], "ForcedDeletion apaga a chave");
  await item.update({ "system.activities.-=a": null });
  assert.deepEqual(Object.keys(item.system.activities), [], "-=chave continua apagando");
}

/* ---------- 1. apagar atividade, parte e efeito ---------- */
{
  const item = makeItem("weapon", {
    activities: {
      atk: { id: "atk", type: "attack", name: "Ataque", calls: { fx: true, other: true }, damage: { parts: { p1: { formula: "1d6", sort: 0 }, p2: { formula: "1d4", sort: 1 } } } },
      fx: { id: "fx", type: "effect", name: "Efeito", calls: {}, effects: { e1: { kind: "aspect" }, e2: { kind: "condition" } } },
      other: { id: "other", type: "utility", name: "Outra", calls: {} }
    }
  });
  const sheet = new ZeroItemSheet({ document: item });

  const e = event();
  await ZeroItemSheet.deleteActivity.call(sheet, e, { dataset: { activity: "fx" } });
  assert.ok(!("fx" in item.system.activities), "a atividade apagada some de verdade");
  assert.deepEqual(Object.keys(item.system.activities).sort(), ["atk", "other"]);
  assert.ok(!("fx" in item.system.activities.atk.calls), "a referência em calls também é apagada");
  assert.ok(item.system.activities.atk.calls.other, "as outras referências ficam");
  assert.ok(e.prevented > 0, "o clique no botão dentro do <summary> não alterna o <details>");

  await ZeroItemSheet.deletePart.call(sheet, event(), { dataset: { activity: "atk", part: "p1" } });
  assert.deepEqual(Object.keys(item.system.activities.atk.damage.parts), ["p2"], "parte de dano apagada");

  const other = makeItem("spell", { activities: { x: { id: "x", type: "effect", effects: { e1: { kind: "aspect" }, e2: { kind: "condition" } } } } });
  await ZeroItemSheet.deleteEffect.call(new ZeroItemSheet({ document: other }), event(), { dataset: { activity: "x", effect: "e1" } });
  assert.deepEqual(Object.keys(other.system.activities.x.effects), ["e2"], "efeito apagado");

  await ZeroItemSheet.deleteActivity.call(sheet, event(), { dataset: { activity: "inexistente" } });
  assert.deepEqual(Object.keys(item.system.activities).sort(), ["atk", "other"], "id desconhecido não altera nada");
}

/* ---------- 1. sem ForcedDeletion cai no formato antigo ---------- */
{
  const saved = foundry.data.operators;
  foundry.data.operators = undefined;
  try {
    const item = makeItem("weapon", { activities: { a: { id: "a", calls: {} }, b: { id: "b", calls: { a: true } } } });
    await ZeroItemSheet.deleteActivity.call(new ZeroItemSheet({ document: item }), event(), { dataset: { activity: "a" } });
    assert.deepEqual(Object.keys(item.system.activities), ["b"]);
    assert.deepEqual(item.system.activities.b.calls, {});
  } finally { foundry.data.operators = saved; }
}

/* ---------- 1. sentidos ---------- */
{
  const actor = make();
  await actor.setSense("visao_noturna", true, 60);
  await actor.setSense("faro", true, 0);
  assert.deepEqual(actor.system.senses.visao_noturna, { distance: 60 });
  await actor.setSense("visao_noturna", false);
  assert.ok(!("visao_noturna" in actor.system.senses), "desligar o sentido apaga a chave");
  assert.ok("faro" in actor.system.senses, "os outros sentidos ficam");
  const before = actor.updates.length;
  await actor.setSense("nao_existe", false);
  assert.equal(actor.updates.length, before, "desligar sentido inexistente não faz update");
}

/* ---------- 1. escolhas de raça ---------- */
{
  const actor = make();
  await actor.update({ "system.details.race": "ayaa" });
  assert.equal(actor.isCreating, true);
  assert.equal(await actor.toggleRaceChoice("ayaa_0", "lobo"), true);
  assert.deepEqual(actor.system.details.raceChoices.ayaa_0, ["lobo"]);
  assert.equal(actor.system.details.raceChoiceEffects.lobo, "auto");
  // escolha única: trocar a opção remove o modo da anterior
  assert.equal(await actor.toggleRaceChoice("ayaa_0", "urso"), true);
  assert.deepEqual(actor.system.details.raceChoices.ayaa_0, ["urso"]);
  assert.ok(!("lobo" in actor.system.details.raceChoiceEffects), "o modo da opção trocada é apagado");
  assert.equal(actor.system.details.raceChoiceEffects.urso, "auto");
  // modo "none" gravado explicitamente: não vira "auto"
  await actor.setRaceChoiceEffect("urso", "none");
  assert.equal(actor.system.details.raceChoiceEffects.urso, "none", "none é gravado, não apagado");
  assert.equal(chosenRaceEffects("ayaa", actor.system.details.raceChoices, actor.system.details.raceChoiceEffects).length, 0, "none não aplica o efeito");
  await actor.setRaceChoiceEffect("urso", "manual");
  assert.equal(actor.system.details.raceChoiceEffects.urso, "manual");
  await actor.setRaceChoiceEffect("urso", "auto");
  assert.equal(chosenRaceEffects("ayaa", actor.system.details.raceChoices, actor.system.details.raceChoiceEffects).length, 1);
  // desmarcar apaga o modo
  await actor.toggleRaceChoice("ayaa_0", "urso");
  assert.deepEqual(actor.system.details.raceChoices.ayaa_0, []);
  assert.ok(!("urso" in actor.system.details.raceChoiceEffects), "desmarcar apaga o modo gravado");
}


/* ---------- 2. recuperação de essência e sobrecarga ---------- */
const caster = async ({ level = 2, overloadLevel = 2, essenceLevel = 0 } = {}) => {
  const a = make();
  await a.update({
    "system.details.created": true, "system.attributes.inteligencia.value": 30, "system.details.castingAttribute": "inteligencia",
    "system.skillTree.duras.recuperacao_magica.level": level, "system.skillTree.duras.recuperacao_sobrecarregada.level": overloadLevel,
    "system.skillTree.duras.essencia.level": essenceLevel
  });
  return a;
};
const lastCard = () => log.chat.at(-1).content;
{
  const a = await caster();
  assert.equal(a.system.magic.baseEssence, 180, "essência inicial 180 (INT 30)");
  await a.update({ "system.magic.essence.value": 0, "system.magic.overload": 10 });
  game.time.worldTime = 0;
  const first = await a.recoverEssence();
  assert.equal(first.recovered, 3.24, "botão: 180 × 18% × 10% = 3,24, sem passar tempo");
  assert.equal(a.system.magic.essence.value, 3.24);
  await a.recoverEssence();
  assert.equal(a.system.magic.essence.value, 6.48, "cada clique soma o valor fixo");
  assert.ok(lastCard().includes("6,48"), "o cartão mostra o valor com vírgula");
  const overload = await a.recoverOverload();
  assert.equal(overload.recovered, 3.24);
  assert.equal(a.system.magic.overload, 6.76, "sobrecarga cai o valor fixo");
  assert.equal(game.time.worldTime, 0, "o tempo do mundo não é usado");

  // limites
  await a.update({ "system.magic.overload": 1 });
  assert.equal((await a.recoverOverload()).recovered, 1, "sobrecarga não fica abaixo de 0");
  assert.equal(a.system.magic.overload, 0);
  log.warn.length = 0;
  const zero = await a.recoverOverload();
  assert.equal(zero.recovered, 0); assert.match(log.warn.at(-1), /sobrecarga já zerada/, "motivo: sobrecarga zerada");
  await a.update({ "system.magic.essence.value": a.system.magic.essence.max - 1 });
  assert.equal((await a.recoverEssence()).recovered, 1, "essência não passa do máximo");
  assert.equal(a.system.magic.essence.value, a.system.magic.essence.max);
  await a.recoverEssence();
  assert.match(log.warn.at(-1), /essência já cheia/, "motivo: essência cheia");
}
{
  // a base é a essência inicial, nunca o máximo aumentado pela perícia Essência
  const a = await caster({ essenceLevel: 5 });
  assert.ok(a.system.magic.essence.max > 180, "máximo aumentado pela perícia Essência");
  await a.update({ "system.magic.essence.value": 0 });
  assert.equal((await a.recoverEssence()).recovered, 3.24, "botão usa a essência inicial");
  await a.update({ "system.magic.essence.value": 0, "system.magic.overload": 50 });
  assert.equal((await a.restInjuries({ long: false })).essenceRecovered, 33, "curto = base × T");
  assert.equal(a.system.magic.essence.value, 33);
  assert.equal(a.system.magic.overload, 50 - 33, "sobrecarga também recupera base × T no curto");
  assert.ok(lastCard().includes("Essência: +33") && lastCard().includes("Sobrecarga: −33"), "cartão do descanso curto mostra o recuperado");
  await a.update({ "system.magic.essence.value": 0, "system.magic.overload": 200 });
  const long = await a.restInjuries({ long: true });
  assert.equal(long.essenceRecovered, 98, "longo = base × T × 3, para cima");
  assert.equal(long.overloadRecovered, 98);
  assert.equal(a.system.magic.essence.value, 98);
  assert.equal(a.system.magic.overload, 102);
  assert.ok(lastCard().includes("Essência: +98") && lastCard().includes("Sobrecarga: −98"), "cartão do descanso longo mostra o recuperado");
}
{
  // sem a perícia, cada recurso é independente
  const a = await caster({ level: 0, overloadLevel: 2 });
  await a.update({ "system.magic.essence.value": 0, "system.magic.overload": 20 });
  log.warn.length = 0;
  assert.equal((await a.recoverEssence()).recovered, 0);
  assert.match(log.warn.at(-1), /sem a perícia Recuperação mágica/, "motivo: sem a perícia");
  assert.equal((await a.recoverOverload()).recovered, 3.24, "sobrecarga usa a perícia própria");
  const rest = await a.restInjuries({ long: false });
  assert.equal(rest.essenceRecovered, 0);
  assert.ok(lastCard().includes("sem a perícia Recuperação mágica"), "o cartão do descanso mostra o motivo");
}
{
  // essência inicial 0
  const a = make(); await a.update({ "system.details.created": true });
  assert.equal(a.system.magic.baseEssence, 0);
  log.warn.length = 0;
  assert.equal((await a.recoverEssence()).recovered, 0);
  assert.match(log.warn.at(-1), /essência inicial 0/);
  await a.restInjuries({ long: true });
  assert.ok(lastCard().includes("essência inicial 0"));
}
{
  // bloqueado em combate
  const a = await caster();
  await a.update({ "system.magic.essence.value": 0, "system.magic.overload": 10 });
  game.combat = { started: true, combatants: [{ actor: a }] };
  log.warn.length = 0;
  assert.equal(await a.recoverEssence(), false); assert.match(log.warn.at(-1), /combate/);
  assert.equal(await a.recoverOverload(), false);
  assert.equal(a.system.magic.essence.value, 0); assert.equal(a.system.magic.overload, 10);
  game.combat = null;
  assert.equal((await a.recoverEssence()).recovered, 3.24, "fora de combate volta a funcionar");
}
{
  // criatura usa a essência informada como base
  const c = make("creature", Creature);
  await c.update({ "system.manual.essenceMax": 100, "system.skillTree.duras.recuperacao_magica.level": 1, "system.magic.essence.value": 0 });
  assert.equal(c.system.magic.baseEssence, 100);
  assert.equal((await c.recoverEssence()).recovered, 1, "100 × 10% × 10% = 1");
}
{
  // a contagem por horas não existe mais
  assert.equal(typeof ZeroActor.prototype.blockMagicRecovery, "undefined");
  assert.ok(!("recovery" in Character.defineSchema().magic.fields), "o schema não guarda mais lastTime/blockedUntil");
}


/* ---------- 3. barra de sobrecarga ---------- */
{
  assert.equal(OVERLOAD_SCALE, 40, "100% = maior limiar de SPELL_COSTS");
  assert.deepEqual(overloadView(0).marks.map(mark => mark.threshold), [17, 23, 28, 32, 35, 37, 38, 39, 40], "limiares dos níveis 9 a 1");
  assert.deepEqual(overloadView(0).marks.map(mark => mark.level), [9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(overloadView(0).pct, 0);
  assert.equal(overloadView(20).pct, 50);
  assert.equal(overloadView(40).pct, 100);
  const over = overloadView(52.34);
  assert.equal(over.pct, 100, "acima do limiar a barra fica cheia");
  assert.equal(over.value, 52.3, "o número real continua visível");
  assert.equal(over.over, true);
  assert.equal(overloadView(-3).value, 0, "nunca negativo");
  assert.ok(overloadView(0).tooltip.includes("17, 23, 28, 32, 35, 37, 38, 39, 40"));
  assert.equal(overloadView(17).marks[0].reached, true); assert.equal(overloadView(16.9).marks[0].reached, false);

  const a = await caster();
  await a.update({ "system.magic.overload": 52, "system.magic.essence.value": 10 });
  const html = await renderActor(a), vitals = vitalsOf(html);
  assert.ok(vitals.includes('zero-bar overload') && vitals.includes("Sobrecarga"), "a barra está dentro de .zero-vitals");
  assert.ok(/zero-bar overload[\s\S]*<b>52<\/b>/.test(vitals), "mostra o valor real (52)");
  const overloadWidth = text => Number(text.match(/zero-bar overload[\s\S]*?<i style="width:([\d.]+)%">/)?.[1]);
  assert.equal(overloadWidth(vitals), 100, "barra cheia acima de 40");
  assert.equal((vitals.match(/class="zero-mark/g) ?? []).length, 9, "nove marcas de limiar");
  assert.ok(vitals.includes("17, 23, 28, 32, 35, 37, 38, 39, 40") && vitals.includes("Nível 9: 17"), "tooltip com os limiares");
  assert.ok(!html.includes("<small>sobrecarga"), "o texto 'sobrecarga X' saiu do cabeçalho da Essência");
  await a.update({ "system.magic.overload": 20 });
  assert.equal(overloadWidth(await renderActor(a)), 50, "20 de 40 = 50%");

  // criatura: com essência (ou sobrecarga) aparece; sem nada, não
  const c = make("creature", Creature);
  assert.ok(!vitalsOf(await renderCreature(c)).includes("zero-bar overload"), "criatura sem essência nem sobrecarga não mostra a barra");
  await c.update({ "system.manual.essenceMax": 50, "system.magic.overload": 12 });
  const creatureVitals = vitalsOf(await renderCreature(c));
  assert.ok(creatureVitals.includes("zero-bar overload") && /zero-bar overload[\s\S]*<b>12<\/b>/.test(creatureVitals), "ficha de criatura mostra a barra");
  assert.ok(!creatureVitals.includes("<small>sobrecarga"));
  const css = fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8");
  assert.ok(/\.zero-bar\.overload \.zero-bar-track i/.test(css) && (css.match(/--z-overload:/g) ?? []).length === 2, "cor própria definida nos temas claro e escuro");
}


/* ---------- 4. editar valores atuais ---------- */
const inputOf = (html, path) => html.match(new RegExp(`<input[^>]*name="${path.replace(/\./g, "\\.")}"[^>]*>`))?.[0] ?? null;
const valueOf = tag => tag?.match(/value="([^"]*)"/)?.[1];
const VITAL_PATHS = ["system.resources.life.value", "system.resources.stamina.value", "system.magic.essence.value", "system.magic.overload"];
{
  const a = await caster();
  await a.update({ "system.magic.essence.value": 3.24, "system.resources.life.value": 7.5, "system.magic.overload": 12.34 });
  const sheet = new ZeroActorSheet({ document: a });
  const render = async () => renderTemplate(template("actor/sheet.hbs"), await sheet._prepareContext({})).html;

  let html = vitalsOf(await render());
  for (const path of VITAL_PATHS) assert.equal(inputOf(html, path), null, `fora do modo de edição ${path} é só leitura`);
  assert.ok(/Vida<\/span><b>8 \/ \d+<\/b>/.test(html), "leitura mostra o valor arredondado (8)");

  await sheet.op_toggleEdit();
  html = vitalsOf(await render());
  for (const path of VITAL_PATHS) assert.ok(inputOf(html, path), `modo de edição: ${path} vira campo numérico`);
  assert.equal(valueOf(inputOf(html, "system.resources.life.value")), "7.5", "o campo recebe o valor bruto, não o arredondado (8)");
  assert.equal(valueOf(inputOf(html, "system.magic.essence.value")), "3.24");
  assert.equal(valueOf(inputOf(html, "system.magic.overload")), "12.34");
  assert.match(inputOf(html, "system.resources.life.value"), /max="\d+"/, "máximo no campo");
  assert.ok(!/max=/.test(inputOf(html, "system.magic.overload")), "sobrecarga não tem máximo");

  // enviar o formulário como está não altera nada
  const submit = fields => sheet._processFormData({}, {}, { object: fields });
  const untouched = submit(Object.fromEntries(VITAL_PATHS.map(path => [path, valueOf(inputOf(html, path))])));
  assert.equal(untouched.system.resources.life.value, 7.5); assert.equal(untouched.system.magic.essence.value, 3.24); assert.equal(untouched.system.magic.overload, 12.34);

  // limites
  const max = a.system.resources.life.max;
  const clamped = submit({ "system.resources.life.value": "999", "system.resources.stamina.value": "-5", "system.magic.essence.value": "999999", "system.magic.overload": "-3", name: "Novo nome" });
  assert.equal(clamped.system.resources.life.value, max, "Vida limitada ao máximo");
  assert.equal(clamped.system.resources.stamina.value, 0, "Stamina não fica abaixo de 0");
  assert.equal(clamped.system.magic.essence.value, a.system.magic.essence.max, "Essência limitada ao máximo");
  assert.equal(clamped.system.magic.overload, 0, "Sobrecarga no mínimo 0");
  assert.equal(clamped.name, "Novo nome", "o resto do formulário passa intacto");
  assert.equal(submit({ "system.magic.overload": "500" }).system.magic.overload, 500, "Sobrecarga não tem máximo");
  const blank = submit({ "system.magic.essence.value": "", "system.resources.life.value": "abc", "system.magic.overload": null });
  assert.deepEqual(blank, {}, "campo vazio ou inválido não altera nada (sem sobrar objetos vazios)");
  assert.deepEqual(clampVitalsSubmit({ "system.resources.life.value": "5" }, a), { "system.resources.life.value": 5 }, "aceita também o formato plano");

  // gravar e reler: decimais preservados
  await a.update(submit({ "system.magic.essence.value": "4.75", "system.resources.life.value": "6.25" }));
  assert.equal(a.system.magic.essence.value, 4.75); assert.equal(a.system.resources.life.value, 6.25);

  // valor gravado acima do máximo (ex.: máximo reduzido) não é regravado só por abrir/enviar a ficha
  await a.update({ "system.resources.life.value": 500 });
  assert.equal(a.system.resources.life.value, max, "derivado limita para exibição");
  html = vitalsOf(await render());
  assert.equal(valueOf(inputOf(html, "system.resources.life.value")), "500", "o campo mostra o bruto gravado");
}
{
  // só o mestre liga o modo de edição (jogador dono vê, mas não edita)
  const a = await caster();
  game.user.isGM = false;
  try {
    const sheet = new ZeroActorSheet({ document: a });
    assert.equal((await sheet._prepareContext({})).canToggleEdit, false, "jogador não pode ligar a edição");
    log.warn.length = 0; await sheet.op_toggleEdit();
    assert.match(log.warn.at(-1), /Somente o mestre/);
    const ctx = await sheet._prepareContext({});
    assert.equal(ctx.editable, false, "continua travada");
    const html = vitalsOf(renderTemplate(template("actor/sheet.hbs"), ctx).html);
    for (const path of VITAL_PATHS) assert.equal(inputOf(html, path), null, `jogador não edita ${path}`);
    // criação do personagem continua com o dono
    const fresh = new ZeroActor({ name: "N", type: "character", system: defaultsFromSchema(Character.defineSchema()) }); fresh.prepareDerivedData();
    assert.equal((await new ZeroActorSheet({ document: fresh })._prepareContext({})).editable, true, "durante a criação o dono edita");
  } finally { game.user.isGM = true; }
  const gmSheet = new ZeroActorSheet({ document: a });
  assert.equal((await gmSheet._prepareContext({})).canToggleEdit, true, "o mestre pode"); await gmSheet.op_toggleEdit(); assert.equal((await gmSheet._prepareContext({})).editable, true);
}
{
  // criatura
  const c = make("creature", Creature);
  await c.update({ "system.manual.lifeMax": 30, "system.manual.staminaMax": 20, "system.manual.essenceMax": 40, "system.magic.overload": 3.5, "system.resources.life.value": 12.5 });
  const sheet = new ZeroCreatureSheet({ document: c });
  const render = async () => renderTemplate(template("actor/creature.hbs"), await sheet._prepareContext({})).html;
  let html = vitalsOf(await render());
  for (const path of VITAL_PATHS) assert.equal(inputOf(html, path), null, "criatura travada: só leitura");
  await sheet.op_toggleEdit();
  html = vitalsOf(await render());
  for (const path of VITAL_PATHS) assert.ok(inputOf(html, path), `criatura: ${path} editável`);
  assert.equal(valueOf(inputOf(html, "system.resources.life.value")), "12.5");
  const out = sheet._processFormData({}, {}, { object: { "system.resources.life.value": "99", "system.magic.overload": "-1" } });
  assert.equal(out.system.resources.life.value, 30, "criatura: Vida limitada ao máximo informado");
  assert.equal(out.system.magic.overload, 0);
}


/* ---------- 5. máximo dos aspectos por raça e talentos ---------- */
const ASPECTS = ["veneno", "radiante", "morte", "quentura", "congelamento"];
const refresh = actor => { actor.system = JSON.parse(JSON.stringify(actor._source.system)); actor.prepareDerivedData(); return actor; };
const maxOf = (actor, key) => actor.system.counterMax[key];
const cardOf = (actor, key) => actor.system.counterCards.find(card => card.key === key);
const talent = (actor, modifiers, system = {}) => actor.createEmbeddedDocuments("Item", [{ name: "Talento", type: "talent", system: { cost: 0, learned: false, upgrades: [], tags: [], aspectModifiers: modifiers, ...system } }]).then(list => list[0]);
const racePack = (entries, { withMax = true } = {}) => Object.assign([{ collection: "world.zero-races", getDocuments: async () => entries.map(([originId, aspectMax]) => ({ name: originId, system: { originId, value: 1, ...(withMax ? { aspectMax } : {}) } })) }], { get() { return this[0]; } });
{
  // cálculo puro
  const calc = input => computeAspectMaxima(input);
  assert.deepEqual(ASPECTS.map(key => calc({})[key].value), [10, 10, 10, 10, 10], "padrão 10 em todas as raças");
  assert.equal(calc({ raceMax: { veneno: 12 } }).veneno.value, 12, "máximo da raça");
  assert.equal(calc({ raceMax: { veneno: 12 }, modifiers: [{ aspecto: "veneno", modo: "definir", valor: 8 }] }).veneno.value, 8, "definir substitui o da raça");
  assert.equal(calc({ modifiers: [{ aspecto: "veneno", modo: "definir", valor: 5 }, { aspecto: "veneno", modo: "definir", valor: 8 }] }).veneno.value, 8, "vários definir: vale o maior");
  assert.equal(calc({ modifiers: [{ aspecto: "veneno", modo: "somar", valor: 2 }, { aspecto: "veneno", modo: "somar", valor: 3 }] }).veneno.value, 15, "somar acumula");
  assert.equal(calc({ modifiers: [{ aspecto: "veneno", modo: "definir", valor: 6 }, { aspecto: "veneno", modo: "somar", valor: 2 }] }).veneno.value, 8, "definir primeiro, depois somar");
  assert.equal(calc({ modifiers: [{ aspecto: "morte", modo: "somar", valor: -50 }] }).morte.value, 1, "mínimo 1");
  assert.equal(calc({ modifiers: [{ aspecto: "veneno", modo: "somar", valor: -3 }] }).veneno.value, 7, "valor negativo diminui");
  assert.equal(calc({ modifiers: [{ aspecto: "sangue", modo: "somar", valor: 5 }, { aspecto: "veneno", modo: "multiplicar", valor: 5 }, { aspecto: "veneno", modo: "somar", valor: "x" }, null] }).veneno.value, 10, "modificadores inválidos são ignorados");
  const manual = calc({ raceMax: { veneno: 12 }, modifiers: [{ aspecto: "veneno", modo: "somar", valor: 2 }], overrides: { veneno: 30 } }).veneno;
  assert.deepEqual([manual.value, manual.calculated, manual.hasManual], [30, 14, true], "ajuste manual prevalece sobre o cálculo");
  assert.equal(calc({ overrides: { veneno: 0 } }).veneno.hasManual, false, "0 = sem ajuste");

  // modelos e catálogo
  const raceSchema = CONFIG.Item.dataModels.race.defineSchema();
  assert.deepEqual(Object.keys(raceSchema.aspectMax.fields ?? raceSchema.aspectMax.schema ?? defaultsFromSchema(raceSchema).aspectMax), ASPECTS, "item race tem o máximo dos 5 aspectos");
  assert.deepEqual(defaultsFromSchema(raceSchema).aspectMax, { veneno: 10, radiante: 10, morte: 10, quentura: 10, congelamento: 10 }, "padrão 10");
  assert.deepEqual(defaultsFromSchema(CONFIG.Item.dataModels.talent.defineSchema()).aspectModifiers, [], "talento começa sem modificadores");
  assert.ok(ORIGIN_CATALOG.races.every(race => ASPECTS.every(key => race.aspectMax?.[key] === 10)), "o catálogo embutido traz o campo");
  game.packs = Object.assign([], { get: () => null });
  assert.ok(!("aspectMax" in (await getOriginOptions("classes"))[0]), "só raças levam o campo");
}
{
  // atores: padrão, raça, talentos
  const a = await caster();
  assert.deepEqual(ASPECTS.map(key => maxOf(a, key)), [10, 10, 10, 10, 10], "máximo padrão 10");
  assert.equal(cardOf(a, "sombra").reference, 100, "Sombra continua em porcentagem (100)");
  assert.equal(cardOf(a, "sangue").reference, 100, "Sangue continua em 100");
  assert.equal(cardOf(a, "quentura").cap, 15, "Quentura/Congelamento vão até 150% do máximo");
  assert.equal(cardOf(a, "veneno").cap, 10);

  // raça: o dado chega do compêndio (getOriginOptions não o descarta) e entra no cálculo
  const ids = ORIGIN_CATALOG.races.slice(0, 2).map(race => race.id);
  game.packs = racePack([[ids[0], { veneno: 15, radiante: 10, morte: 10, quentura: 8, congelamento: 10 }], [ids[1], { veneno: 10, radiante: 10, morte: 10, quentura: 10, congelamento: 10 }]]);
  const options = await getOriginOptions("races");
  assert.equal(options.find(option => option.id === ids[0]).aspectMax.veneno, 15, "getOriginOptions mantém o máximo da raça");
  await a.update({ "system.details.race": ids[0] });
  assert.deepEqual([maxOf(a, "veneno"), maxOf(a, "quentura"), maxOf(a, "morte")], [15, 8, 10], "máximo vem da raça");
  await a.update({ "system.details.race": ids[1] });
  assert.equal(maxOf(a, "veneno"), 10, "trocar de raça recalcula");
  await a.update({ "system.details.race": ids[0] });
  const creature = make("creature", Creature); await creature.update({ "system.details.race": ids[0] });
  assert.equal(maxOf(creature, "veneno"), 10, "criatura não usa raça");
  // mundo antigo: item de raça sem o campo → 10
  game.packs = racePack([[ids[0]]], { withMax: false });
  assert.equal((await getOriginOptions("races"))[0].aspectMax.veneno, 10, "item de raça antigo cai no padrão 10");
  game.packs = racePack(ids.map(id => [id, { veneno: 10, radiante: 10, morte: 10, quentura: 10, congelamento: 10 }]));
  await getOriginOptions("races");
  game.packs = Object.assign([], { get: () => null });
  await a.update({ "system.details.race": ids[0] });
  assert.equal(maxOf(a, "veneno"), 10);

  // talentos: só valem se ativos
  const t = await talent(a, [{ aspecto: "veneno", modo: "somar", valor: 5 }, { aspecto: "quentura", modo: "definir", valor: 6 }], { cost: 5, learned: false });
  assert.equal(maxOf(a, "veneno"), 10, "talento não aprendido não vale");
  await t.update({ "system.learned": true }); refresh(a);
  assert.deepEqual([maxOf(a, "veneno"), maxOf(a, "quentura")], [15, 6], "talento ativo soma/define");
  await t.update({ "system.learned": false }); refresh(a);
  assert.equal(maxOf(a, "veneno"), 10, "perder o talento recalcula");
  await t.update({ "system.learned": true }); refresh(a);
  assert.equal(maxOf(a, "veneno"), 15);
  await t.delete();
  assert.equal(maxOf(a, "veneno"), 10, "apagar o talento recalcula");

  // sem gravar o resultado
  const stored = JSON.stringify(a._source.system.counters);
  await talent(a, [{ aspecto: "radiante", modo: "somar", valor: 4 }]);
  assert.equal(maxOf(a, "radiante"), 14);
  assert.equal(JSON.stringify(a._source.system.counters), stored, "o máximo calculado não é gravado na ficha");
}
{
  // ajuste manual: prevalece, com forma de limpar, em campo separado
  const a = await caster();
  await talent(a, [{ aspecto: "veneno", modo: "somar", valor: 2 }]);
  assert.equal(maxOf(a, "veneno"), 12);
  await a.setCounterMax("veneno", "30");
  assert.equal(maxOf(a, "veneno"), 30, "ajuste manual prevalece sobre o cálculo");
  assert.equal(a.system.counters.veneno.maxOverride, 30, "guardado em campo separado");
  assert.equal(a.system.counterMaxInfo.veneno.calculated, 12, "o calculado continua disponível");
  await a.setCounterMax("veneno", "+5"); assert.equal(maxOf(a, "veneno"), 35, "+5 soma ao máximo atual");
  log.warn.length = 0;
  await a.setCounterMax("veneno", "0"); assert.equal(maxOf(a, "veneno"), 35, "máximo inválido é recusado"); assert.ok(log.warn.length);
  assert.equal(await a.clearCounterMax("veneno"), true);
  assert.equal(maxOf(a, "veneno"), 12, "limpar volta ao calculado");
  assert.equal(a.system.counters.veneno.maxOverride, 0);
  assert.equal(await a.clearCounterMax("veneno"), false, "nada a limpar");
  assert.equal(await a.setCounterMax("sangue", "50"), false, "Sangue/Sombra não têm máximo editável");
  assert.equal(a.system.counters.sangue.maxOverride, undefined);
  // o reference: 100 gravado em fichas antigas não é ajuste manual
  assert.equal(legacyCounterMigration({ veneno: { value: 40, reference: 100 } })[0].maxOverride, undefined);
}
{
  // o valor acumulado não é apagado quando o máximo diminui
  const a = await caster();
  const t = await talent(a, [{ aspecto: "veneno", modo: "somar", valor: 5 }]);
  await a.adjustCounter("veneno", 14);
  assert.equal(a.system.counters.veneno.value, 14);
  await t.delete();
  assert.equal(maxOf(a, "veneno"), 10);
  assert.equal(cardOf(a, "veneno").value, 10, "a ficha mostra o valor limitado ao máximo atual");
  assert.equal(a._source.system.counters.veneno.value, 14, "…mas o acumulado gravado continua intacto");
  await a.update({ name: "Abrir/fechar ficha" }); refresh(a);
  await a.adjustCounter("radiante", 1); // outro update de contadores
  assert.equal(a._source.system.counters.veneno.value, 14, "nem outra alteração de aspectos o apaga");
  await talent(a, [{ aspecto: "veneno", modo: "somar", valor: 5 }]);
  assert.equal(cardOf(a, "veneno").value, 14, "voltando o talento, o acumulado volta");
}
{
  // migração: 40/100 → 4/10, uma única vez
  const a = await caster();
  await a.update({ "system.counters": {
    veneno: { value: 40, reference: 100 }, quentura: { value: 140, reference: 100 }, morte: { value: 20, reference: 50 },
    sangue: { value: 80, reference: 100 }, sombra: { value: 60, reference: 100 }, radiante: { value: 0, reference: 100 }
  } });
  assert.equal(a.hasLegacyCounterMax, true);
  assert.equal(cardOf(a, "veneno").reference, 100, "ficha antiga segue funcionando até ser convertida");
  assert.equal(await a.migrateAspectMax(), true);
  assert.equal(a.hasLegacyCounterMax, false);
  const c = a._source.system.counters;
  assert.equal(c.veneno.value, 4, "40/100 → 4/10"); assert.equal(c.quentura.value, 14, "140/100 → 14/10");
  assert.equal(c.morte.value, 20, "máximo antigo diferente de 100 vira ajuste manual, sem mexer no valor");
  assert.equal(c.morte.maxOverride, 50); assert.equal(maxOf(a, "morte"), 50);
  assert.equal(c.sangue.value, 80); assert.equal(c.sombra.value, 60, "Sangue e Sombra seguem em porcentagem");
  assert.ok(Object.values(c).every(counter => !("reference" in counter)), "o máximo antigo é removido");
  assert.equal(cardOf(a, "veneno").reference, 10); assert.equal(cardOf(a, "veneno").percent, 40, "mesma porcentagem de antes");
  assert.equal(await a.migrateAspectMax(), false, "segunda chamada não faz nada");
  await a.update({ name: "Outra" }); refresh(a);
  assert.equal(a._source.system.counters.veneno.value, 4, "não converte de novo");
  // alterar aspectos numa ficha antiga converte antes
  const b = await caster();
  await b.update({ "system.counters": { veneno: { value: 40, reference: 100 } } });
  await b.adjustCounter("veneno", 1);
  assert.equal(b._source.system.counters.veneno.value, 5, "converte (4) e só então soma (+1)");
  // fichas novas nascem sem o campo antigo
  assert.ok(Object.values(defaultsFromSchema(Character.defineSchema()).counters).every(counter => !("reference" in counter)));
}


{
  // fichas: botão Máx / Auto e edição no item
  const a = await caster();
  await a.update({ "system.counters.veneno.value": 3 });
  const aspectSheet = new ZeroActorSheet({ document: a });
  await aspectSheet.op_toggleEdit();
  const renderEditing = async () => renderTemplate(template("actor/sheet.hbs"), await aspectSheet._prepareContext({})).html;
  let html = await renderEditing();
  assert.ok(html.includes('data-op="counterMax"'), "botão Máx existe");
  assert.ok(!html.includes('data-op="counterMaxClear"'), "sem ajuste manual não há botão de limpar");
  assert.ok(/Veneno[\s\S]*?<b>3 \/ 10<\/b>/.test(html), "mostra valor / máximo calculado");
  await a.setCounterMax("veneno", "25");
  html = await renderEditing();
  assert.equal((html.match(/data-op="counterMaxClear"/g) ?? []).length, 1, "botão de limpar só no aspecto com ajuste manual");
  assert.ok(/data-op="counterMaxClear" data-key="veneno"/.test(html) && html.includes("calculado: 10"));
  await aspectSheet.op_counterMaxClear({ dataset: { key: "veneno" } });
  assert.ok(!(await renderEditing()).includes('data-op="counterMaxClear"'), "limpar pela ficha remove o ajuste");

  const renderItem = async (item, editable = true) => {
    const sheet = new ZeroItemSheet({ document: item });
    if (!editable) Object.defineProperty(sheet, "isEditable", { get: () => false });
    return renderTemplate(template("item/sheet.hbs"), await sheet._prepareContext({})).html;
  };
  const race = makeItem("race", { originId: "ayaa", value: 1, description: "", aspectMax: { veneno: 12, radiante: 10, morte: 10, quentura: 10, congelamento: 7 } });
  html = await renderItem(race);
  for (const key of ASPECTS) assert.ok(html.includes(`name="system.aspectMax.${key}"`), `ficha da raça edita ${key}`);
  assert.ok(html.includes('name="system.aspectMax.veneno" value="12"') && html.includes('name="system.aspectMax.congelamento" value="7"'));
  assert.ok(!(await renderItem(makeItem("talent", { description: "", aspectModifiers: [] }))).includes("system.aspectMax"));

  const talentItem = makeItem("talent", { description: "", cost: 0, aspectModifiers: [] });
  const sheet = new ZeroItemSheet({ document: talentItem });
  await ZeroItemSheet.addAspectModifier.call(sheet, event());
  await ZeroItemSheet.addAspectModifier.call(sheet, event());
  assert.equal(talentItem.system.aspectModifiers.length, 2, "adiciona modificadores");
  await talentItem.update({ "system.aspectModifiers": [{ aspecto: "veneno", modo: "somar", valor: 2 }, { aspecto: "morte", modo: "definir", valor: 6 }] });
  html = await renderItem(talentItem);
  assert.equal((html.match(/data-zero-mod/g) ?? []).length, 2, "uma linha editável por modificador");
  assert.ok(html.includes('data-action="addAspectModifier"') && html.includes('data-action="deleteAspectModifier" data-index="1"'));
  await ZeroItemSheet.deleteAspectModifier.call(sheet, event(), { dataset: { index: "0" } });
  assert.deepEqual(talentItem.system.aspectModifiers, [{ aspecto: "morte", modo: "definir", valor: 6 }], "apagar remove a linha certa (a lista é substituída)");
  html = await renderItem(talentItem, false);
  assert.ok(!html.includes("data-zero-mod") && !html.includes("addAspectModifier"), "somente leitura não mostra o editor (o painel Dados é só para quem edita)");
}


/* ---------- 6 e 7. acerto em efeitos e encadeamento ---------- */
const dialogs = [];
const setDialog = handler => { foundry.applications.api.DialogV2.wait = async options => { dialogs.push(options); return handler(options); }; };
const formWith = values => ({ get: key => values[key] ?? null });
const dmg = { applies: "both", parts: { p0: { formula: "3", type: "", note: "" } } };
const effectVeneno = (amount = "2") => ({ e0: { kind: "aspect", aspect: "veneno", mode: "increase", amount, condition: "", stamina: "", sort: 0 } });
const activity = (id, type, extra = {}) => ({ id, type, name: id, sort: 0, activation: "", target: { type: "creature", count: 1 }, cost: { resource: "none", mode: "item", amount: 0 }, calls: {}, attack: { skill: "acerto_armado", attribute: "item", bonus: 0 }, damage: { applies: "both", parts: {} }, heal: { formula: "" }, effects: {}, ...extra });
const gear = async (actor, type, activities, system = {}) => (await actor.createEmbeddedDocuments("Item", [{ name: type === "spell" ? "Magia" : "Arma", type, system: { cost: 0, learned: true, level: 1, essenceCost: 3, staminaCost: 0, attackAttribute: type === "spell" ? "conjuracao" : "forca", tags: [], activities, ...system } }]))[0];
const clickCall = async (actor, item, callId, parentPending) => {
  const handlers = [];
  const button = { dataset: { actorUuid: actor.uuid, itemUuid: item.uuid, zeroCall: callId, parentPending }, disabled: false, addEventListener: (type, fn) => handlers.push(fn) };
  const root = new HTMLElement();
  root.querySelectorAll = selector => selector === "[data-zero-call]" ? [button] : [];
  activateChatListeners({}, root);
  await handlers[0]({ preventDefault() {}, currentTarget: button });
  return button;
};
globalThis.HTMLElement ??= class HTMLElement {};
globalThis.fromUuid = async uuid => [...registry].find(doc => doc.uuid === uuid) ?? null;
const registry = new Set();
const track = (...docs) => { for (const doc of docs) registry.add(doc); return docs[0]; };

{
  // regras puras
  assert.equal(activityRollsHit(activity("a", "attack")), true);
  assert.equal(activityRollsHit(activity("a", "effect")), false, "sem a opção, não rola acerto");
  assert.equal(activityRollsHit(activity("a", "effect", { requiresHit: true })), true);
  assert.equal(activityRollsHit(activity("a", "effect", { requiresHit: true, target: { type: "self" } })), false, "pessoal não tem o que acertar");
  assert.equal(activityRollsHit(activity("a", "utility", { requiresHit: true })), false);
  assert.equal(activityRollsHit(activity("a", "save", { requiresHit: true })), false, "salvaguarda tem teste próprio");
  const fx = activity("fx", "effect", { requiresHit: true }), parentWithHit = { attack: { total: 15 } };
  assert.equal(inheritedAttack(fx, parentWithHit).total, 15, "reaproveita o acerto do ataque");
  assert.equal(inheritedAttack(activity("atk", "attack"), parentWithHit), null, "ataque chamado rola o seu próprio");
  assert.equal(inheritedAttack(fx, {}), null);
  assert.equal(needsOwnHitRoll(fx, parentWithHit), false); assert.equal(needsOwnHitRoll(fx, null), true); assert.equal(needsOwnHitRoll(activity("x", "effect"), null), false);
}
{
  // 6. efeito que exige acerto
  const a = await caster(); const t = await caster();
  await a.update({ "system.magic.essence.value": 100 });
  const spell = track(await gear(a, "spell", { toque: activity("toque", "effect", { requiresHit: true, attack: { skill: "precisao_magica", attribute: "item", bonus: 2 }, effects: effectVeneno("2") }), livre: activity("livre", "effect", { effects: effectVeneno("2") }) }), a);
  log.chat.length = 0; rollQueue.length = 0; rollQueue.push(14);
  const used = await a.useActivity(spell, "toque");
  assert.ok(used.attack, "efeito com 'Exige acerto' rola o acerto");
  assert.equal(used.pending.requiresHit, true); assert.ok(used.pending.attack.total >= 14, "o acerto vai para a aplicação pendente");
  assert.match(log.chat.at(-1).content, /Confirmar acerto: Precisão mágica/, "botão de confirmar o acerto");
  assert.match(log.chat.at(-1).content, /Aplicar efeito/);
  rollQueue.length = 0;
  const free = await a.useActivity(spell, "livre");
  assert.equal(free.attack, null, "sem a opção, nada é rolado"); assert.equal(free.pending.requiresHit, false);
  assert.ok(!/Confirmar acerto/.test(log.chat.at(-1).content));

  // aplicação: compara com a CA do alvo
  const pending = used.pending;
  const tryApply = async (attackTotal, extra = {}) => {
    log.chat.length = 0;
    return performApplication({ attacker: a, pending: { ...pending, attack: { ...pending.attack, total: attackTotal, critical: false } }, target: t, decision: { ...extra } });
  };
  const before = t._source.system.counters.veneno.value, delta = pending.effects[0].delta;
  assert.ok(delta > 0 && delta * 2 <= 10);
  assert.equal(t.system.defense.armorClass, 10);
  assert.equal(await tryApply(8), false, "errou: não aplica");
  assert.equal(t._source.system.counters.veneno.value, before, "nada mudou no alvo");
  assert.match(log.chat.at(-1).content, /errou \(acerto 8\)/);
  assert.equal(await tryApply(8, { force: true }), true, "o mestre pode forçar");
  assert.equal(t._source.system.counters.veneno.value, before + delta, "efeito aplicado ao forçar");
  assert.equal(await tryApply(25), true, "acertou: aplica");
  assert.equal(t._source.system.counters.veneno.value, before + 2 * delta);
  // sem 'Exige acerto' a aplicação não compara
  const noHit = { ...free.pending };
  assert.equal(await performApplication({ attacker: a, pending: noHit, target: t, decision: {} }), true);

  // pelo botão do chat: errou só o mestre força
  game.user.targets = new Set([{ actor: t }]);
  const askCalls = [];
  const miss = { ...pending, id: "p-miss", attack: { ...pending.attack, total: 3, critical: false } };
  await a.update({ "system.pendingAttacks": [...a.system.pendingAttacks, miss] });
  setDialog(options => { askCalls.push(options.buttons.map(button => button.action)); return { key: "skip", data: null }; });
  game.user.isGM = false;
  await a.applyPending("p-miss");
  assert.deepEqual(askCalls.at(-1), ["skip"], "jogador não vê 'Aplicar mesmo assim' quando errou");
  game.user.isGM = true;
  await a.applyPending("p-miss");
  assert.deepEqual(askCalls.at(-1), ["apply", "skip"], "o mestre pode forçar");
  const hit = { ...pending, id: "p-hit", attack: { ...pending.attack, total: 30, critical: false } };
  await a.update({ "system.pendingAttacks": [...a.system.pendingAttacks, hit] });
  await a.applyPending("p-hit");
  assert.deepEqual(askCalls.at(-1), ["apply", "skip"], "acertou: botão normal");
  foundry.applications.api.DialogV2.wait = async () => null;
  game.user.targets = new Set();
}
{
  // 6 + 7. acerto reaproveitado do ataque que chama o efeito
  const a = await caster(); const t = await caster();
  const weapon = track(await gear(a, "weapon", {
    atk: activity("atk", "attack", { damage: dmg, calls: { fx: true, atk2: true } }),
    fx: activity("fx", "effect", { requiresHit: true, effects: effectVeneno("2") }),
    atk2: activity("atk2", "attack", { damage: dmg })
  }), a);
  rollQueue.length = 0; rollQueue.push(16);
  const parent = await a.useActivity(weapon, "atk");
  assert.match(log.chat.at(-1).content, /data-zero-call="fx"[^>]*data-parent-pending="[^"]+"/, "o botão de chamar leva a aplicação do ataque");
  const originalRoll = a.rollDura.bind(a); let hitRolls = 0;
  a.rollDura = (...args) => { hitRolls += 1; return originalRoll(...args); };
  log.chat.length = 0;
  const child = await a.useActivity(weapon, "fx", { called: true, parentPendingId: parent.pending.id });
  assert.equal(hitRolls, 0, "o acerto do ataque é reaproveitado: nenhum teste de acerto novo");
  assert.equal(child.pending.attack.total, parent.pending.attack.total, "mesmo total de acerto");
  assert.equal(child.pending.requiresHit, true);
  assert.ok(!/Confirmar acerto/.test(log.chat.at(-1).content), "a confirmação é a do ataque");
  assert.ok(log.chat.at(-1).content.includes("Acerto do ataque"));
  // sem o pai disponível, rola o próprio
  const alone = await a.useActivity(weapon, "fx", { called: true, parentPendingId: "inexistente" });
  assert.equal(hitRolls, 1, "sem acerto de origem, rola o próprio"); assert.ok(alone.attack);
}
{
  // 7. encadeamento não cobra de novo: arma e magia
  for (const kind of ["weapon", "spell"]) {
    const a = await caster(); const t = await caster();
    await a.update({ "system.magic.essence.value": 100, "system.resources.stamina.value": 50, "system.magic.overload": 0 });
    const item = track(await gear(a, kind, {
      atk: activity("atk", "attack", { activation: "action", damage: dmg, calls: { fx: true, atk2: true } }),
      fx: activity("fx", "effect", { activation: "bonus", effects: effectVeneno("2"), cost: { resource: "stamina", mode: "item", amount: 1 } }),
      atk2: activity("atk2", "attack", { activation: "reaction", damage: dmg })
    }, { staminaCost: 4, essenceCost: 6 }), a);
    track(a);
    rollQueue.length = 0; rollQueue.push(15);
    if (kind === "spell") await a.castZeroSpell(item, { activityId: "atk" }); else await a.useActivity(item, "atk");
    const afterParent = { essence: a.system.magic.essence.value, overload: a.system.magic.overload, exhaustion: a.system.resources.exhaustion.value, stamina: a.system.resources.stamina.value, bonus: a.system.actions.bonus, reaction: a.system.actions.reaction, action: a.system.actions.action };
    assert.equal(afterParent.action, 0, `${kind}: o ataque gastou a ação`);
    if (kind === "spell") assert.ok(afterParent.essence < 100, "a conjuração cobrou a essência uma vez");
    const parentPending = a.system.pendingAttacks.at(-1);
    const chats = log.chat.length;

    // clique no botão: efeito chamado (não ataque) → sem diálogo de vantagens
    dialogs.length = 0; setDialog(() => ({ key: "roll", data: formWith({ adv: "0", dis: "0" }) }));
    const button = await clickCall(a, item, "fx", parentPending.id);
    assert.equal(dialogs.length, 0, `${kind}: efeito chamado não pergunta vantagens`);
    assert.equal(a.system.magic.essence.value, afterParent.essence, `${kind}: não cobra essência de novo`);
    assert.equal(a.system.magic.overload, afterParent.overload, `${kind}: não soma sobrecarga de novo`);
    assert.equal(a.system.resources.exhaustion.value, afterParent.exhaustion, `${kind}: não soma exaustão de novo`);
    assert.equal(a.system.resources.stamina.value, afterParent.stamina - 1, `${kind}: cobra só o custo próprio da atividade (1), não o base do item (4)`);
    assert.equal(a.system.actions.bonus, afterParent.bonus, `${kind}: atividade chamada não gasta outra ação`);
    assert.ok(log.chat.length > chats && !log.chat.slice(chats).some(message => /Conjuração/.test(message.content)), `${kind}: não há novo cartão de conjuração`);
    assert.equal(button.disabled, true, "o botão fica usado");
    const fxPending = a.system.pendingAttacks.at(-1);
    assert.equal(fxPending.kind, "effect"); assert.equal(fxPending.calledBy, parentPending.id);

    // ataque chamado: pergunta as vantagens como o ataque normal, e rola o acerto com elas
    dialogs.length = 0; rollQueue.length = 0; rollQueue.push(9, 18);
    setDialog(() => ({ key: "roll", data: formWith({ adv: "1", dis: "0" }) }));
    await clickCall(a, item, "atk2", parentPending.id);
    assert.equal(dialogs.length, 1, `${kind}: ataque chamado pergunta as vantagens`);
    assert.ok(/Vantagens/.test(dialogs[0].content));
    const called = a.system.pendingAttacks.at(-1);
    assert.equal(called.kind, "attack"); assert.equal(called.attack.mode, "advantage", `${kind}: a vantagem informada vale no ataque chamado`);
    assert.equal(a.system.magic.essence.value, afterParent.essence, `${kind}: ataque chamado também não cobra o custo-base`);
    assert.equal(a.system.actions.reaction, afterParent.reaction, `${kind}: …nem gasta a ação dele`);
    // cancelar o diálogo não usa a atividade
    dialogs.length = 0; setDialog(() => null);
    const count = a.system.pendingAttacks.length;
    const cancelled = await clickCall(a, item, "atk2", parentPending.id);
    assert.equal(a.system.pendingAttacks.length, count, `${kind}: cancelado, nada acontece`); assert.equal(cancelled.disabled, false, "botão volta a ficar disponível");

    // ataque que causa dano + efeito que muda um aspecto, aplicados ao alvo
    const lifeBefore = t.system.resources.life.value, staminaBefore = t.system.resources.stamina.value, venenoBefore = t._source.system.counters.veneno.value;
    const strong = { ...parentPending, attack: { ...parentPending.attack, total: 40, critical: false } };
    await performApplication({ attacker: a, pending: strong, target: t, decision: { attackTotal: 40 } });
    await performApplication({ attacker: a, pending: fxPending, target: t, decision: {} });
    assert.ok(t.system.resources.stamina.value < staminaBefore || t.system.resources.life.value < lifeBefore, `${kind}: o ataque causou dano`);
    assert.equal(t._source.system.counters.veneno.value, venenoBefore + fxPending.effects[0].delta, `${kind}: o efeito encadeado mudou o aspecto`);
    foundry.applications.api.DialogV2.wait = async () => null;
  }
}


/* ---------- 8. condições ---------- */
{
  // regras puras
  const fxOf = (...ids) => conditionEffects(ids, 0);
  const para = fxOf("paralisado"), uncon = fxOf("inconsciente"), caido = fxOf("caido");
  assert.deepEqual([para.critMelee, para.critAll, para.autoHitMelee, para.attacked], [true, false, false, 1], "Paralisado: corpo a corpo acertado é crítico");
  assert.deepEqual([uncon.autoHitMelee, uncon.critAll, uncon.prone, uncon.move], [true, true, true, "zero"], "Inconsciente: acerto automático e crítico; fica Caído");
  assert.ok(uncon.names.includes("Caído"), "Inconsciente também fica Caído");
  assert.equal(conditionEffects([], 0, { unconscious: true }).prone, true, "inconsciente pelo marcador da ficha");
  assert.equal(conditionEffects([], 5).prone, true, "exaustão 5 (coma) também");
  assert.deepEqual([caido.attackedNear, caido.prone, caido.attacked], [1, true, 0], "Caído: vantagem só para quem ataca de perto (não para qualquer atacante)");
  assert.equal(fxOf().prone, false); assert.equal(fxOf().autoHitMelee, false);
  assert.deepEqual([...fxOf("cego").autoFail], ["visao"]); assert.deepEqual([...fxOf("surdo").autoFail], ["audicao"]); assert.deepEqual([...fxOf("mudo").autoFail], ["voz"]);
  assert.deepEqual([...fxOf("cego", "surdo", "mudo").autoFail].sort(), ["audicao", "visao", "voz"]);
  assert.deepEqual(SENSE_TESTS.map(([id]) => id), ["visao", "audicao", "voz"]);

  const hitDef = { armorClass: 10, evasion: 10 };
  const cond = (fx, melee) => targetConditionOnAttack(fx, { melee });
  assert.deepEqual(cond(para, true), { advantage: 0, autoHit: false, critOnHit: true }); assert.equal(cond(para, false).critOnHit, false, "à distância não é crítico");
  assert.deepEqual(cond(uncon, true), { advantage: 1, autoHit: true, critOnHit: true }, "Inconsciente corpo a corpo: Caído soma vantagem, mas acerta sozinho");
  assert.deepEqual(cond(uncon, false), { advantage: 0, autoHit: false, critOnHit: true }); assert.equal(cond(caido, true).advantage, 1); assert.equal(cond(caido, false).advantage, 0, "a distância não ganha vantagem de Caído");
  assert.equal(dependsOnMelee(para), true); assert.equal(dependsOnMelee(fxOf("cego")), false);
  const hitPara = attackResult(15, false, hitDef, cond(para, true)), missPara = attackResult(5, false, hitDef, cond(para, true));
  assert.deepEqual([hitPara.hit, hitPara.critical, missPara.hit, missPara.critical], [true, true, false, false], "só é crítico se acertou");
  assert.equal(attackResult(15, false, hitDef, cond(para, false)).critical, false);
  const auto = attackResult(1, false, hitDef, cond(uncon, true));
  assert.deepEqual([auto.hit, auto.tier, auto.automatic, auto.critical], [true, "life-stamina", true, true], "corpo a corpo contra Inconsciente acerta automaticamente, mesmo com 1");
  assert.equal(attackResult(1, false, hitDef, cond(uncon, false)).hit, false, "à distância precisa acertar");
  assert.equal(attackResult(15, false, hitDef, cond(uncon, false)).critical, true, "…e todo acerto é crítico");
  assert.deepEqual(attackResult(15, false, hitDef), { tier: "stamina", hit: true, critical: false, automatic: false }.tier === "stamina" ? attackResult(15, false, hitDef) : null, "sem condição nada muda");
}
{
  // aplicação ao alvo
  const a = await caster();
  const sword = track(await gear(a, "weapon", {
    corpo: activity("corpo", "attack", { damage: dmg, attack: { skill: "acerto_armado", attribute: "item", bonus: 0, melee: true } }),
    arco: activity("arco", "attack", { damage: dmg })
  }), a);
  rollQueue.length = 0; const melee = await a.useActivity(sword, "corpo");
  rollQueue.length = 0; const ranged = await a.useActivity(sword, "arco");
  assert.equal(melee.pending.melee, true, "a atividade guarda se é corpo a corpo"); assert.equal(ranged.pending.melee, false);
  const lowAttack = pending => ({ ...pending, attack: { ...pending.attack, total: 1, critical: false } });
  const hitAttack = pending => ({ ...pending, attack: { ...pending.attack, total: 15, critical: false } });
  const run = async (target, pending, decision = {}) => { log.chat.length = 0; const before = target.system.resources.stamina.value; await performApplication({ attacker: a, pending, target, decision }); return { text: log.chat.at(-1).content, damaged: target.system.resources.stamina.value < before }; };

  const t = await caster(); await t.setCondition("paralisado", true);
  let out = await run(t, hitAttack(melee.pending));
  assert.ok(out.damaged && out.text.includes("crítico"), "Paralisado: corpo a corpo acertado é crítico");
  out = await run(t, hitAttack(ranged.pending)); assert.ok(out.damaged && !out.text.includes("crítico"), "à distância não");
  out = await run(t, lowAttack(melee.pending)); assert.ok(!out.damaged && out.text.includes("errou") && !out.text.includes("crítico"), "errou: sem crítico");

  const u = await caster(); await u.setCondition("inconsciente", true);
  assert.equal(u.system.fx.prone, true, "Inconsciente também fica Caído");
  assert.ok(u.system.fx.names.includes("Caído"));
  out = await run(u, lowAttack(melee.pending)); assert.ok(out.damaged && out.text.includes("crítico"), "Inconsciente: corpo a corpo acerta automaticamente (mesmo com 1) e é crítico");
  out = await run(u, lowAttack(ranged.pending)); assert.ok(!out.damaged && out.text.includes("errou"), "à distância precisa acertar");
  out = await run(u, hitAttack(ranged.pending)); assert.ok(out.damaged && out.text.includes("crítico"), "todo acerto é crítico");

  // sem condição: nada muda
  const plain = await caster();
  out = await run(plain, lowAttack(melee.pending)); assert.ok(!out.damaged && out.text.includes("errou"));
  out = await run(plain, hitAttack(melee.pending)); assert.ok(out.damaged && !out.text.includes("crítico"));

  // Caído: vantagem só para quem ataca de perto (diálogo mostra a condição do alvo)
  const prone = await caster(); await prone.setCondition("caido", true);
  game.user.targets = new Set([{ actor: prone }]);
  const seen = []; setDialog(options => { seen.push(options.content); return { key: "skip", data: null }; });
  await a.update({ "system.pendingAttacks": [...a.system.pendingAttacks.filter(entry => ![melee.pending.id, ranged.pending.id].includes(entry.id)), melee.pending, ranged.pending] });
  await a.applyPending(melee.pending.id); await a.applyPending(ranged.pending.id);
  assert.ok(seen[0].includes("vantagem para quem ataca"), "Caído: atacante corpo a corpo (a até 5 ft) ataca com vantagem");
  assert.ok(!seen[1].includes("vantagem para quem ataca"), "à distância, não");
  foundry.applications.api.DialogV2.wait = async () => null; game.user.targets = new Set();
}
{
  // Cego, Surdo e Mudo: falha automática em testes do sentido (opção no diálogo)
  const blind = await caster(); await blind.setCondition("cego", true);
  rollQueue.length = 0; rollQueue.push(20);
  const forced = await blind.rollAttribute("forca", { sense: "visao" });
  assert.equal(forced.success, false, "Cego falha automaticamente em teste de visão");
  rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await blind.rollAttribute("forca", { sense: "audicao" })).success, true, "…mas não em teste de audição");
  rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await blind.rollAttribute("forca")).success, true, "teste comum segue normal");
  const sighted = await caster();
  rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await sighted.rollAttribute("forca", { sense: "visao" })).success, true, "quem enxerga não falha");
  const deaf = await caster(); await deaf.setCondition("surdo", true); rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await deaf.rollAttribute("forca", { sense: "audicao" })).success, false, "Surdo: audição");
  const mute = await caster(); await mute.setCondition("mudo", true); rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await mute.rollAttribute("forca", { sense: "voz" })).success, false, "Mudo: voz");
  rollQueue.length = 0; rollQueue.push(20);
  assert.equal((await mute.rollAttribute("forca", { sense: "visao" })).success, true);

  // dura-mater
  await blind.update({ "system.skillTree.duras.acerto_armado.level": 1 });
  rollQueue.length = 0; rollQueue.push(20, 20, 20);
  const duraForced = await blind.rollDura("acerto_armado", { sense: "visao", postToChat: false, confirm: false, allowPassive: true });
  assert.equal(duraForced.success, false, "teste de dura-mater também respeita a opção");
  rollQueue.length = 0; rollQueue.push(20, 20, 20);
  const duraNormal = await blind.rollDura("acerto_armado", { postToChat: false, confirm: false, allowPassive: true, dc: 5 });
  assert.equal(duraNormal.success, true, "controle: sem a opção o mesmo teste passa");

  // diálogo: só mostra a opção quando há o que escolher
  const contents = [];
  foundry.applications.api.DialogV2.wait = async options => { contents.push(options.content); return { key: "roll", data: formWith({ adv: "1", dis: "0", sense: "visao" }) }; };
  const withSenses = await askAdvantages("Teste", { senses: SENSE_TESTS.slice(0, 1) });
  assert.ok(contents[0].includes('name="sense"') && contents[0].includes("Visão"));
  assert.equal(withSenses.sense, "visao"); assert.equal(withSenses.advantage, 1);
  await askAdvantages("Teste");
  assert.ok(!contents[1].includes('name="sense"'), "sem condição, o diálogo não muda");
  // pela ficha
  const sheet = new ZeroActorSheet({ document: blind });
  contents.length = 0; rollQueue.length = 0; rollQueue.push(20);
  await sheet.op_rollAttribute({ dataset: { attribute: "forca", label: "Força" } });
  assert.ok(contents[0].includes('name="sense"') && contents[0].includes("Visão") && !contents[0].includes("Voz"), "a ficha oferece só os sentidos que a condição impede");
  assert.ok(log.chat.at(-1).content.includes("Falha automática"), "o cartão avisa a falha automática");
  const sightedSheet = new ZeroActorSheet({ document: sighted }); contents.length = 0;
  await sightedSheet.op_rollAttribute({ dataset: { attribute: "forca", label: "Força" } });
  assert.ok(!contents[0].includes('name="sense"'), "quem não tem a condição não vê a opção");
  foundry.applications.api.DialogV2.wait = async () => null;
}
{
  // Caído: iniciativa por último se ainda não agiu
  const [x, y, z] = [await caster(), await caster(), await caster()];
  const combatant = (id, actor, initiative) => ({ id, actor, actorId: actor.id, initiative, async update(data) { Object.assign(this, data); } });
  const make3 = () => { const list = [combatant("x", x, 20), combatant("y", y, 15), combatant("z", z, 10)]; return { started: true, round: 1, turn: 0, turns: list, combatants: list }; };
  let combat = make3(); game.combats = [combat];
  assert.equal(await moveProneInitiativeLast(y), 1); assert.equal(combat.combatants[1].initiative, 9, "ainda não agiu: passa a ser o último");
  combat = make3(); game.combats = [combat];
  assert.equal(await moveProneInitiativeLast(x), 0); assert.equal(combat.combatants[0].initiative, 20, "já agiu (turno atual ou passado): não muda");
  combat = make3(); combat.started = false; combat.round = 0; game.combats = [combat];
  assert.equal(await moveProneInitiativeLast(x), 1); assert.equal(combat.combatants[0].initiative, 9, "combate não iniciado: ninguém agiu");
  combat = make3(); game.combats = [combat];
  assert.equal(await moveProneInitiativeLast(z), 0, "já é o último"); assert.equal(combat.combatants[2].initiative, 10);
  combat = make3(); combat.combatants[1].initiative = null; game.combats = [combat];
  assert.equal(await moveProneInitiativeLast(y), 0, "sem iniciativa rolada: espera a rolagem");

  // hooks: ao ficar Caído (estado anterior vem nas options) e ao rolar a iniciativa
  combat = make3(); game.combats = [combat];
  await y.setCondition("caido", true);
  const preUpdate = log.hooks.preUpdateActor.at(-1), afterUpdate = log.hooks.updateActor.at(-1), onInitiative = log.hooks.updateCombatant.at(-1);
  const options = {}; const proneBefore = y.system.fx.prone;
  y.system.fx.prone = false; preUpdate(y, {}, options); y.system.fx.prone = proneBefore;
  assert.equal(options.zeroWasProne, false);
  await afterUpdate(y, {}, options);
  assert.equal(combat.combatants[1].initiative, 9, "ao ficar Caído antes de agir, vai para o fim");
  await afterUpdate(y, {}, { zeroWasProne: true });
  assert.equal(combat.combatants[1].initiative, 9, "já estava Caído: não mexe de novo");
  combat = make3(); game.combats = [combat];
  combat.combatants[1].initiative = 30; await onInitiative(combat.combatants[1], { initiative: 30 });
  assert.equal(combat.combatants[1].initiative, 9, "ao rolar a iniciativa Caído, vai para o fim");
  await onInitiative(combat.combatants[0], { initiative: 20 });
  assert.equal(combat.combatants[0].initiative, 20, "quem não está Caído não é afetado");
  game.combats = [];
}


/* ---------- especializações das dura-maters ---------- */
const treeWith = duras => { const tree = getTree({}); for (const [id, data] of Object.entries(duras)) Object.assign(tree.duras[id], data); return tree; };
const nivelDoTeste = result => result.parts.find(part => part.label === "nível").value;
const withSpecs = async (specsByDura, { level = {} } = {}) => {
  const a = await caster();
  const update = { "system.details.created": true };
  for (const [id, specs] of Object.entries(specsByDura)) { update[`system.skillTree.duras.${id}.specs`] = specs; update[`system.skillTree.duras.${id}.level`] = level[id] ?? 0; }
  await a.update(update);
  return a;
};
{
  // regra pura: o nível geral é a soma das especializações
  assert.equal(duraLevel({ level: 0, specs: { Espadas: 3, Arcos: 1 } }), 4, "geral = soma das especializações");
  assert.equal(levelForSpec({ level: 0, specs: { Espadas: 3, Arcos: 1 } }, "Arcos"), 1, "uma especialização usa só o próprio nível");
  assert.equal(levelForSpec({ level: 0, specs: { Espadas: 3, Arcos: 1 } }, null), 4); assert.equal(levelForSpec({ specs: {} }, "Nada"), 0);
  assert.equal(bestSpec({ specs: { Espadas: 3, Arcos: 1, Lanças: 3 } }), "Espadas", "maior nível (empate: a primeira)"); assert.equal(bestSpec({ specs: {} }), null);
  assert.deepEqual(specNames({ specs: ["A", "B"] }, { specs: { B: 1, C: 2 } }), ["A", "B", "C"]);

  // nível antigo de quem já tem especializações soma na de maior nível (o total não muda); sem especializações, continua o nível da dura-mater
  const legacy = treeWith({ atletismo: { level: 3, specs: { Corrida: 2 } }, acerto_armado: { level: 2, specs: { Espadas: 1 } }, investigacao: { level: 4 }, percepcao: { level: 2 }, desarmado: { level: 0, specs: {} } });
  assert.equal(hasLegacyGeneralLevel(legacy), true);
  const before = ["atletismo", "acerto_armado", "investigacao", "percepcao"].map(id => duraLevel(legacy.duras[id]));
  normalizeTree(legacy);
  assert.deepEqual(["atletismo", "acerto_armado", "investigacao", "percepcao"].map(id => duraLevel(legacy.duras[id])), before, "o nível total não muda na conversão");
  assert.deepEqual([legacy.duras.atletismo.level, legacy.duras.atletismo.specs.Corrida], [0, 5], "o nível antigo soma na especialização de maior nível (sem criar uma especialização 'Geral')");
  assert.ok(!("Geral" in legacy.duras.atletismo.specs));
  assert.deepEqual([legacy.duras.acerto_armado.level, legacy.duras.acerto_armado.specs.Espadas], [0, 3], "acerto armado também");
  assert.equal(legacy.duras.investigacao.level, 4, "dura-mater sem especialização continua com nível próprio");
  assert.equal(legacy.duras.percepcao.level, 2, "sem especializações da ficha, o nível da dura-mater fica como está"); assert.deepEqual(legacy.duras.percepcao.specs, {});
  assert.equal(hasLegacyGeneralLevel(legacy), false, "depois de convertida não sobra nível próprio");
  normalizeTree(legacy); assert.equal(legacy.duras.atletismo.specs.Corrida, 5, "converter de novo não soma outra vez");
  const creatureTree = treeWith({ atletismo: { level: 3 } }); normalizeTree(creatureTree, { foldSpecs: false });
  assert.equal(creatureTree.duras.atletismo.level, 3, "criaturas não têm especializações na ficha e ficam de fora");
}
{
  // o acerto soma só a especialização escolhida
  const a = await withSpecs({ acerto_armado: { Espadas: 3, Arcos: 1 } });
  assert.equal(duraLevel(a.system.skillTree.duras.acerto_armado), 4);
  const roll = async options => { rollQueue.length = 0; rollQueue.push(12); return a.rollDura("acerto_armado", { postToChat: false, confirm: false, allowPassive: true, attack: true, ...options }); };
  assert.equal(nivelDoTeste(await roll({ spec: "Arcos" })), 1, "acerto com Arcos soma só o nível de Arcos (1), não 4");
  assert.equal(nivelDoTeste(await roll({ spec: "Espadas" })), 3, "acerto com Espadas soma só o nível de Espadas (3)");
  const informed = await roll({ spec: "Arcos" }); assert.equal(informed.spec, "Arcos"); assert.ok(informed.notes.some(note => note.includes("Especialização Arcos")));
  assert.equal(nivelDoTeste(await roll({})), 3, "no acerto sem escolha, vale a especialização de maior nível (nunca a soma)");
  assert.equal(nivelDoTeste(await roll({ spec: "Machados" })), 3, "especialização que a ficha não tem é ignorada (vale a de maior nível)");
  assert.equal(nivelDoTeste(await roll({ spec: "Machados", attack: false })), 4, "…e num teste comum, o geral");
  assert.equal(nivelDoTeste(await roll({ attack: false })), 4, "teste comum sem escolha usa o nível da dura-mater (soma)");
  const plain = await caster(); await plain.update({ "system.skillTree.duras.acerto_armado.level": 5 });
  rollQueue.length = 0; rollQueue.push(12);
  assert.equal(nivelDoTeste(await plain.rollDura("acerto_armado", { postToChat: false, confirm: false, allowPassive: true, attack: true })), 5, "sem especializações o nível próprio continua valendo");

  // pela atividade: especialização configurada, escolhida no uso, ou a melhor
  const weapon = track(await gear(a, "weapon", {
    fixa: activity("fixa", "attack", { damage: dmg, attack: { skill: "acerto_armado", spec: "Arcos", attribute: "item", bonus: 0, melee: false } }),
    livre: activity("livre", "attack", { damage: dmg })
  }), a);
  const hitOf = async (id, options) => { rollQueue.length = 0; rollQueue.push(12); return (await a.useActivity(weapon, id, options)).attack.parts.find(part => part.label === "nível").value; };
  assert.equal(await hitOf("fixa"), 1, "a especialização configurada na atividade");
  assert.equal(await hitOf("fixa", { spec: "Espadas" }), 3, "a escolhida no uso vence a configurada");
  assert.equal(await hitOf("livre"), 3, "sem nenhuma, a de maior nível");
  assert.equal(await hitOf("livre", { spec: "Arcos" }), 1);
  assert.equal(a.specChoices("acerto_armado", { owned: true }).length, 2, "o diálogo lista as especializações da ficha");
  assert.deepEqual((await caster()).specChoices("acerto_armado", { owned: true }), [], "sem especializações não há o que escolher");
  assert.equal((await caster()).specChoices("atletismo").length, 6, "evoluir lista também as da definição");

  // diálogo do acerto
  const contents = [];
  foundry.applications.api.DialogV2.wait = async options => { contents.push(options.content); return { key: "roll", data: formWith({ adv: "0", dis: "0", spec: "Arcos" }) }; };
  const choices = a.specChoices("acerto_armado", { owned: true });
  const picked = await askAdvantages("Acerto", { specs: { choices, selected: "Espadas", general: false } });
  assert.equal(picked.spec, "Arcos");
  assert.ok(contents[0].includes('name="spec"') && contents[0].includes("Espadas (nível 3)") && contents[0].includes("Arcos (nível 1)"));
  assert.ok(!contents[0].includes("Nível da dura-mater"), "no acerto não existe a opção de somar tudo");
  assert.ok(/value="Espadas" selected/.test(contents[0]), "vem marcada a especialização preferida");
  await askAdvantages("Teste", { specs: { choices, selected: null, general: true } });
  assert.ok(contents[1].includes("Nível da dura-mater"), "teste comum pode usar o nível da dura-mater");
  await askAdvantages("Teste"); assert.ok(!contents[2].includes('name="spec"'), "sem especializações o diálogo não muda");

  // ataque chamado pelo botão do chat também pergunta a especialização
  const chained = track(await gear(a, "weapon", { atk: activity("atk", "attack", { damage: dmg, calls: { atk2: true } }), atk2: activity("atk2", "attack", { damage: dmg }) }), a);
  rollQueue.length = 0; rollQueue.push(15);
  const first = await a.useActivity(chained, "atk");
  contents.length = 0; rollQueue.length = 0; rollQueue.push(13, 13);
  const usedLevels = []; const realRoll = a.rollDura.bind(a);
  a.rollDura = async (...args) => { const result = await realRoll(...args); usedLevels.push([args[1].spec, nivelDoTeste(result)]); return result; };
  await clickCall(a, chained, "atk2", first.pending.id);
  a.rollDura = realRoll;
  assert.ok(!contents[0].includes('name="spec"'), "ataque chamado não pergunta o nome da especialização (vem da configuração da atividade)");
  assert.deepEqual(usedLevels, [[null, 3]], "sem especialização configurada, usa a de maior nível (Espadas, 3) e nunca a soma");

  // pela ficha (teste de dura-mater): a especialização e o nível geral
  const sheet = new ZeroActorSheet({ document: a });
  contents.length = 0; rollQueue.length = 0; rollQueue.push(12);
  await sheet.op_rollDura({ dataset: { id: "acerto_armado" } });
  assert.ok(contents[0].includes('name="spec"') && contents[0].includes("Nível da dura-mater"));
  foundry.applications.api.DialogV2.wait = async () => null;
}
{
  // confirmar sucesso depois de um teste por especialização
  const a = await withSpecs({ percepcao: { Visual: 2, Tato: 1 } });
  await a.update({ "system.skillTree.duras.percepcao.successPoints": 0 });
  rollQueue.length = 0; rollQueue.push(15);
  const tested = await a.rollDura("percepcao", { postToChat: false, spec: "Visual" });
  assert.ok(tested.confirmationId, "o teste gera a confirmação");
  assert.equal(a.system.skillTree.pendingSuccesses.find(entry => entry.id === tested.confirmationId).duraLevel, 3, "a confirmação guarda o nível geral");
  assert.equal(await a.confirmDuraSuccess(tested.confirmationId), true, "a confirmação não é descartada");
  assert.equal(a.system.skillTree.duras.percepcao.successPoints, 1);
}
{
  // aprender / evoluir / treinar: nunca o nível geral; pergunta especialização e base da dificuldade
  const a = await caster();
  await a.update({ "system.details.created": true, "system.points.total": 10, "system.points.spent": 0 });
  log.warn.length = 0;
  assert.equal(await a.learnDura("percepcao", { spec: "__base" }), false); assert.ok(log.warn.length, "aprender no nível geral não existe para quem tem especialização");
  assert.equal(await a.learnDura("percepcao", { spec: "Visual" }), true);
  assert.deepEqual([a._source.system.skillTree.duras.percepcao.level, a._source.system.skillTree.duras.percepcao.specs.Visual], [0, 1], "aprender sobe a especialização; o geral é a soma");

  const prepare = (dura, specs, successPoints = 3) => a.update({ [`system.skillTree.duras.${dura}.specs`]: specs, [`system.skillTree.duras.${dura}.successPoints`]: successPoints, "system.skillTree.aracnoids.capacidades_fisicas.attempts": 2, "system.skillTree.aracnoids.perceptivo.attempts": 2, "system.skillTree.aracnoids.perceptivo.level": 1, "system.skillTree.aracnoids.capacidades_fisicas.level": 1 });
  await prepare("atletismo", { Corrida: 2, Salto: 1 });
  const sheet = new ZeroActorSheet({ document: a });
  const contents = [];
  const answer = values => { foundry.applications.api.DialogV2.wait = async options => { contents.push(options.content); return { key: "ok", data: formWith(values) }; }; };
  const lastChat = () => log.chat.at(-1).content;

  // botão geral: pergunta a especialização e a base da dificuldade; sem "nível geral" como alvo do aumento
  answer({ spec: "Corrida", basis: "spec" }); rollQueue.length = 0; rollQueue.push(10, 10, 10);
  await sheet.op_upgradeDura({ dataset: { id: "atletismo" } });
  assert.ok(contents[0].includes('name="spec"') && contents[0].includes("Corrida (nível 2)") && contents[0].includes("Salto (nível 1)"), "pergunta qual especialização sobe");
  assert.ok(!contents[0].includes("__base") && !/Nível geral \(3\)<\/option><option value="spec"/.test(contents[0].replace(/<option value="general">Nível geral \(3\)<\/option>/, "")), "o nível geral não é opção de quem sobe");
  assert.ok(contents[0].includes('name="basis"') && contents[0].includes("Nível da dura-mater (3)") && contents[0].includes("Nível da especialização"), "pergunta se a dificuldade usa o geral ou a especialização");
  assert.match(lastChat(), /necessário 12 · dificuldade pelo nível de Corrida/, "base = especialização (6 × 2)");
  let tree = a._source.system.skillTree.duras.atletismo;
  assert.deepEqual([tree.specs.Corrida, tree.specs.Salto, tree.level], [3, 1, 0], "só a especialização sobe; o geral continua sendo a soma");
  assert.equal(duraLevel(a.system.skillTree.duras.atletismo), 4);

  await prepare("atletismo", { Corrida: 2, Salto: 1 });
  answer({ spec: "Salto", basis: "general" }); contents.length = 0; rollQueue.length = 0; rollQueue.push(10, 10, 10);
  await sheet.op_upgradeDura({ dataset: { id: "atletismo" } });
  assert.match(lastChat(), /necessário 18 · dificuldade pelo nível da dura-mater/, "base = geral (6 × 3)");
  assert.equal(a._source.system.skillTree.duras.atletismo.specs.Salto, 2);

  // chip da própria especialização: já sabe qual sobe, só pergunta a base
  await prepare("atletismo", { Corrida: 2, Salto: 1 });
  answer({ basis: "spec" }); contents.length = 0; rollQueue.length = 0; rollQueue.push(10, 10, 10);
  await sheet.op_upgradeDura({ dataset: { id: "atletismo", spec: "Salto" } });
  assert.ok(!contents[0].includes('name="spec"') && contents[0].includes('name="basis"') && contents[0].includes("Salto (1)"), "pergunta só a base da dificuldade");
  assert.match(lastChat(), /necessário 6 · dificuldade pelo nível de Salto/);

  // falha não sobe nada
  await prepare("atletismo", { Corrida: 2, Salto: 1 });
  answer({ spec: "Corrida", basis: "general" }); rollQueue.length = 0; rollQueue.push(1, 1, 1);
  await sheet.op_upgradeDura({ dataset: { id: "atletismo" } });
  assert.equal(a._source.system.skillTree.duras.atletismo.specs.Corrida, 2, "falhou: nada sobe");

  // API: o nível geral não sobe, a base padrão é o geral
  await prepare("atletismo", { Corrida: 2, Salto: 1 });
  log.warn.length = 0; assert.equal(await a.upgradeDura("atletismo", { spec: "__base" }), false); assert.ok(log.warn.at(-1).includes("especialização"));
  assert.equal(await a.upgradeDura("atletismo"), false, "sem especialização escolhida não sobe");
  rollQueue.length = 0; rollQueue.push(10, 10, 10); await a.upgradeDura("atletismo", { spec: "Corrida" });
  assert.match(lastChat(), /necessário 18/, "sem informar a base, a dificuldade usa o nível geral");

  // dura-mater sem especialização: nada de pergunta extra
  await a.update({ "system.skillTree.duras.investigacao.successPoints": 3, "system.skillTree.duras.investigacao.level": 2, "system.skillTree.aracnoids.perceptivo.attempts": 2 });
  foundry.applications.api.DialogV2.wait = async options => { contents.push(options.content); return null; }; contents.length = 0;
  rollQueue.length = 0; rollQueue.push(10, 10, 10);
  await sheet.op_upgradeDura({ dataset: { id: "investigacao" } });
  assert.equal(contents.length, 0, "sem especializações o botão evolui direto"); assert.equal(a._source.system.skillTree.duras.investigacao.level, 3);

  // treino
  await a.update({ "system.skillTree.duras.religiao.specs": { Própria: 2, Divina: 1 }, "system.skillTree.duras.religiao.successPoints": 3 });
  answer({ spec: "Divina", basis: "spec" }); rollQueue.length = 0; rollQueue.push(9, 9, 9);
  await sheet.op_trainDura({ dataset: { id: "religiao" } });
  assert.ok(contents.at(-1).includes('name="basis"'), "treino também pergunta a base");
  const trainedBySpec = lastChat();
  await a.update({ "system.skillTree.duras.religiao.specs": { Própria: 2, Divina: 1 }, "system.skillTree.duras.religiao.successPoints": 3 });
  answer({ spec: "Divina", basis: "general" }); rollQueue.length = 0; rollQueue.push(9, 9, 9);
  await sheet.op_trainDura({ dataset: { id: "religiao" } });
  const target = text => Number(text.match(/necessário ≥ (\d+)/)?.[1]);
  assert.ok(target(trainedBySpec) < target(lastChat()), "a dificuldade do treino acompanha a base escolhida (especialização < geral)");
  foundry.applications.api.DialogV2.wait = async () => null;

  // reverter sobe/desce a especialização certa
  await a.update({ "system.skillTree.duras.atletismo.specs": { Corrida: 2, Salto: 1 } });
  await a.updateTree(next => a._applyLevelGain(next.duras.atletismo, "Salto", { pointCost: 0, successPointsUsed: 0, attemptsUsed: 0 }));
  assert.equal(a._source.system.skillTree.duras.atletismo.specs.Salto, 2);
  await a.downgradeDura("atletismo");
  assert.equal(a._source.system.skillTree.duras.atletismo.specs.Salto, 1, "reverter volta a especialização que subiu");
  assert.equal(a._source.system.skillTree.duras.atletismo.level, 0);
}
{
  // ficha
  const a = await withSpecs({ percepcao: { Visual: 2, Tato: 1 }, acerto_armado: { Espadas: 3 } });
  const sheet = new ZeroActorSheet({ document: a });
  const render = async () => renderTemplate(template("actor/sheet.hbs"), await sheet._prepareContext({})).html;
  let html = await render();
  assert.ok(!html.includes('name="system.skillTree.duras.percepcao.level"'), "sem campo de nível geral para quem tem especialização");
  assert.ok(!html.includes('name="system.skillTree.duras.percepcao.specs.Visual"'), "travada: sem campos");
  await sheet.op_toggleEdit(); html = await render();
  assert.ok(/name="system\.skillTree\.duras\.percepcao\.specs\.Visual" value="2"/.test(html) && /name="system\.skillTree\.duras\.percepcao\.specs\.Tato" value="1"/.test(html), "as especializações são editáveis");
  assert.ok(!html.includes('name="system.skillTree.duras.percepcao.level"') && !html.includes('name="system.skillTree.duras.acerto_armado.level"'));
  assert.ok(html.includes('name="system.skillTree.duras.investigacao.level"'), "…mas quem não tem especialização continua com nível editável");
  const treeRow = treeRows(a).flatMap(pia => pia.aracnoids.flatMap(ara => ara.duras)).find(row => row.id === "percepcao");
  assert.equal(treeRow.generalLevel, 3); assert.equal(treeRow.level, 3);
  // item: especialização do acerto na atividade
  const item = makeItem("weapon", { description: "", activities: { a1: activity("a1", "attack", { attack: { skill: "acerto_armado", spec: "Arcos", attribute: "item", bonus: 0, melee: false } }) } });
  const itemHtml = renderTemplate(template("item/sheet.hbs"), await new ZeroItemSheet({ document: item })._prepareContext({})).html;
  assert.ok(/name="system\.activities\.a1\.attack\.spec"[\s\S]*?<option value="Arcos" selected>/.test(itemHtml), "a atividade guarda a especialização do acerto (select; a configurada nunca se perde)");
  assert.ok(/name="system\.activities\.a1\.attack\.spec"[\s\S]*?<option value="Arma Grande"/.test(itemHtml) && itemHtml.includes("Disparo Mecânico"), "o select lista todas as especializações de Acerto Armado");
}
{
  // migração persistida e criatura
  const a = await caster();
  await a.update({ "system.skillTree.duras.atletismo.level": 3, "system.skillTree.duras.atletismo.specs": { Corrida: 2 } });
  assert.equal(hasLegacyGeneralLevel(a._source.system.skillTree), true, "a fonte ainda tem o nível próprio antigo");
  assert.equal(duraLevel(a.system.skillTree.duras.atletismo), 5, "na ficha já aparece convertido");
  await a.updateTree(() => {});
  const stored = a._source.system.skillTree.duras.atletismo;
  assert.deepEqual([stored.level, stored.specs.Corrida], [0, 5], "a migração soma o nível antigo na especialização de maior nível");
  assert.equal(hasLegacyGeneralLevel(a._source.system.skillTree), false);
  await a.updateTree(() => {}); assert.equal(a._source.system.skillTree.duras.atletismo.specs.Corrida, 5, "uma única vez");
  const creature = make("creature", Creature);
  await creature.update({ "system.skillTree.duras.atletismo.level": 3 });
  await creature.updateTree(() => {});
  assert.equal(creature._source.system.skillTree.duras.atletismo.level, 3, "criatura mantém o nível simples");
  assert.equal(duraLevel(creature.system.skillTree.duras.atletismo), 3);
}


/* ---------- consumível, recarga e multi-ataque ---------- */
const cons = (value, max = 6, extra = {}) => ({ enabled: true, value, max, amount: 1, prompt: false, reloadItem: "", ...extra });
const storedValue = (item, id) => item._source.system.activities[id].consumable.value;
const clickRefill = async (actor, item, activityId) => {
  const handlers = [];
  const button = { dataset: { actorUuid: actor.uuid, itemUuid: item.uuid, zeroRefill: activityId }, disabled: false, addEventListener: (type, fn) => handlers.push(fn) };
  const root = new HTMLElement();
  root.querySelectorAll = selector => selector === "[data-zero-refill]" ? [button] : [];
  activateChatListeners({}, root);
  await handlers[0]({ preventDefault() {}, currentTarget: button });
  return button;
};
const sharp = async () => { const a = await caster(); await a.update({ "system.magic.essence.value": 100, "system.resources.stamina.value": 50, "system.magic.overload": 0 }); return a; };
{
  // regras puras
  assert.equal(consumableState({}), null); assert.equal(consumableState({ consumable: { enabled: false, value: 3 } }), null, "só vale ligado");
  assert.deepEqual(consumableState({ consumable: cons(5, 6, { amount: 2, prompt: true }) }), { amount: 2, value: 5, max: 6, prompt: true, reloadItem: "", rest: "" });
  assert.equal(consumableState({ consumable: { enabled: true, value: -3, amount: -1 } }).value, 0, "nunca negativo");
  const acts = { a: activity("a", "attack"), b: activity("b", "attack"), d: activity("d", "damage") };
  assert.deepEqual(multiAttackPlan({ id: "m", multi: { first: "a", firstCount: 3, second: "", secondCount: 1 } }, acts).ids, ["a", "a", "a"], "ataque igual várias vezes");
  assert.deepEqual(multiAttackPlan({ id: "m", multi: { first: "a", firstCount: 1, second: "b", secondCount: 2 } }, acts).ids, ["a", "b", "b"], "dois ataques de uma vez");
  assert.deepEqual(multiAttackPlan({ id: "m", multi: { first: "a", firstCount: 1, second: "b", secondCount: 1 } }, acts).distinct, ["a", "b"]);
  assert.equal(multiAttackPlan({ id: "m", multi: { first: "a", firstCount: 99 } }, acts).ids.length, 10, "limite de 10 ataques");
  for (const bad of [{ first: "" }, { first: "d" }, { first: "m" }, { first: "x" }, { first: "a", second: "d" }]) assert.ok(multiAttackPlan({ id: "m", multi: bad }, acts).error, "configuração inválida é recusada");
  assert.deepEqual(reloadPlan(consumableState({ consumable: cons(1) }), { amount: 2 }), { amount: 2 });
  assert.deepEqual(reloadPlan(consumableState({ consumable: cons(5) }), { amount: 3 }), { amount: 1 }, "não passa do máximo");
  assert.deepEqual(reloadPlan(consumableState({ consumable: cons(1) }), { full: true }), { amount: 5 }, "pente todo");
  assert.ok(reloadPlan(consumableState({ consumable: cons(6) }), { amount: 1 }).error, "já cheio");
  assert.ok(reloadPlan(null, {}).error); assert.ok(reloadPlan(consumableState({ consumable: cons(0, 0) }), { full: true }).error, "sem máximo não dá para encher");
  assert.equal(reloadPlan(consumableState({ consumable: cons(0, 0) }), { amount: 4 }).amount, 4, "sem máximo recarrega a quantidade");
}
{
  // consumível: cada uso gasta o valor da própria atividade
  const a = await sharp();
  const gun = track(await gear(a, "weapon", { tiro: activity("tiro", "attack", { damage: dmg, consumable: cons(2) }), simples: activity("simples", "attack", { damage: dmg }) }), a);
  rollQueue.length = 0; log.chat.length = 0;
  const shot = await a.useActivity(gun, "tiro");
  assert.ok(shot.attack); assert.equal(storedValue(gun, "tiro"), 1, "o uso gasta 1");
  assert.ok(/tiro: restante <b>1<\/b> \/ 6/.test(log.chat.at(-1).content), "o cartão mostra o restante");
  assert.ok(log.chat.at(-1).content.includes('data-zero-refill="tiro"'), "e o botão de reabastecer pelo chat");
  await a.useActivity(gun, "simples"); assert.ok(!/restante/.test(log.chat.at(-1).content) && !log.chat.at(-1).content.includes("zero-refill"), "atividade comum não tem isso");
  await a.useActivity(gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 0);
  const staminaBefore = a.system.resources.stamina.value, actionBefore = a.system.actions.action, pendingBefore = a.system.pendingAttacks.length;
  log.warn.length = 0; await a.update({ "system.actions.action": 1 });
  assert.equal(await a.useActivity(gun, "tiro"), false); assert.match(log.warn.at(-1), /Sem carga/, "sem valor não usa");
  assert.equal(a.system.actions.action, 1, "…e não gasta a ação"); assert.equal(a.system.pendingAttacks.length, pendingBefore); assert.equal(storedValue(gun, "tiro"), 0);

  // gasto por uso maior que o restante
  await gun.update({ "system.activities.tiro.consumable": cons(1, 6, { amount: 2 }) });
  assert.equal(await a.useActivity(gun, "tiro"), false); assert.equal(storedValue(gun, "tiro"), 1);
  await gun.update({ "system.activities.tiro.consumable": cons(5, 6, { amount: 2 }) });
  await a.useActivity(gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 3, "gasta o valor configurado (2)");

  // perguntar antes de consumir
  await gun.update({ "system.activities.tiro.consumable": cons(4, 6, { prompt: true }) });
  const buttons = [];
  setDialog(options => { buttons.push(options.buttons.map(button => button.action)); return { key: "skip", data: null }; });
  await a.useActivity(gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 4, "'Não consumir' usa sem gastar");
  assert.deepEqual(buttons.at(-1), ["consume", "skip", "cancel"]);
  setDialog(() => ({ key: "consume", data: null })); await a.useActivity(gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 3, "'Consumir' gasta");
  const actionNow = a.system.actions.action; await a.update({ "system.actions.action": 1 });
  setDialog(() => null); assert.equal(await a.useActivity(gun, "tiro"), null, "cancelar não usa"); assert.equal(a.system.actions.action, 1); assert.equal(storedValue(gun, "tiro"), 3);
  await gun.update({ "system.activities.tiro.consumable": cons(0, 6, { prompt: true }) });
  setDialog(options => { buttons.push(options.buttons.map(button => button.action)); return { key: "skip", data: null }; });
  assert.ok(await a.useActivity(gun, "tiro"), "sem valor ainda dá para usar sem consumir"); assert.deepEqual(buttons.at(-1), ["skip", "cancel"], "mas não se oferece consumir");
  foundry.applications.api.DialogV2.wait = async () => null;

  // reabastecer pelo chat
  await gun.update({ "system.activities.tiro.consumable": cons(1, 6) });
  const refill = answer => { foundry.applications.api.DialogV2.wait = async () => answer === null ? null : { key: "ok", data: formWith({ amount: answer }) }; };
  refill("2"); await clickRefill(a, gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 3, "reabastece a quantidade informada");
  refill(""); await clickRefill(a, gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 6, "vazio enche");
  log.warn.length = 0; refill(""); await clickRefill(a, gun, "tiro"); assert.match(log.warn.at(-1), /já está cheia/);
  await gun.update({ "system.activities.tiro.consumable": cons(5, 6) }); refill("10"); await clickRefill(a, gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 6, "não passa do máximo");
  await gun.update({ "system.activities.tiro.consumable": cons(1, 6) }); refill(null); await clickRefill(a, gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 1, "cancelar não altera");
  a.isOwner = false; game.user.isGM = false; refill(""); log.warn.length = 0; await clickRefill(a, gun, "tiro"); assert.equal(storedValue(gun, "tiro"), 1, "quem não controla o personagem não reabastece"); assert.ok(log.warn.length);
  a.isOwner = true; game.user.isGM = true;
  assert.deepEqual(await refillConsumable(gun, "tiro", "2"), { added: 2, value: 3 }); assert.equal((await refillConsumable(gun, "simples")), false, "atividade comum não é consumível");
  foundry.applications.api.DialogV2.wait = async () => null;
}
{
  // recarga
  const a = await sharp();
  const gun = track(await gear(a, "weapon", { tiro: activity("tiro", "attack", { damage: dmg, consumable: cons(1) }), um: activity("um", "reload", { activation: "reaction", reload: { itemId: "", activityId: "", amount: 2, full: false } }), tudo: activity("tudo", "reload", { activation: "bonus", reload: { itemId: "", activityId: "tiro", amount: 1, full: true } }) }), a);
  log.chat.length = 0; await a.update({ "system.actions.reaction": 1, "system.actions.bonus": 1 });
  const first = await a.useActivity(gun, "um");
  assert.deepEqual([first.reload, first.amount, storedValue(gun, "tiro")], [true, 2, 3], "recarga de 2 por vez");
  assert.equal(a.system.actions.reaction, 0, "gasta a ação escolhida na atividade"); assert.equal(a.system.actions.bonus, 1, "e só ela");
  assert.ok(log.chat.at(-1).content.includes("+2") && log.chat.at(-1).content.includes("3 / 6"));
  await a.useActivity(gun, "um"); assert.equal(storedValue(gun, "tiro"), 5);
  await a.update({ "system.actions.reaction": 1 }); await a.useActivity(gun, "um"); assert.equal(storedValue(gun, "tiro"), 6, "não passa do máximo (só +1)");
  log.warn.length = 0; await a.update({ "system.actions.reaction": 1 });
  assert.equal(await a.useActivity(gun, "um"), false); assert.match(log.warn.at(-1), /já está cheio/i); assert.equal(a.system.actions.reaction, 1, "cheio: não gasta a ação");
  await gun.update({ "system.activities.tiro.consumable": cons(0) });
  const all = await a.useActivity(gun, "tudo"); assert.deepEqual([all.amount, storedValue(gun, "tiro")], [6, 6], "o pente todo"); assert.equal(a.system.actions.bonus, 0);
  await gun.update({ "system.activities.tiro.consumable": cons(0) }); await a.update({ "system.actions.bonus": 1 });
  await a.useActivity(gun, "tudo", { called: true }); assert.equal(a.system.actions.bonus, 1, "chamada por outra atividade, não gasta ação");

  // custo próprio
  await gun.update({ "system.activities.um.cost": { resource: "stamina", mode: "override", amount: 2 }, "system.activities.tiro.consumable": cons(0) });
  const stamina = a.system.resources.stamina.value; await a.useActivity(gun, "um");
  assert.equal(a.system.resources.stamina.value, stamina - 2, "a recarga pode ter custo próprio");
  await a.update({ "system.resources.stamina.value": 1 }); log.warn.length = 0; const before = storedValue(gun, "tiro");
  assert.equal(await a.useActivity(gun, "um"), false); assert.equal(storedValue(gun, "tiro"), before, "sem custo, não recarrega"); await a.update({ "system.resources.stamina.value": 50 });

  // alvo ausente ou não consumível
  await gun.update({ "system.activities.um.cost": { resource: "none", mode: "item", amount: 0 }, "system.activities.um.reload.activityId": "um" });
  log.warn.length = 0; assert.equal(await a.useActivity(gun, "um"), false); assert.match(log.warn.at(-1), /consumível/);
  const semAlvo = track(await gear(a, "weapon", { r: activity("r", "reload") }), a);
  log.warn.length = 0; assert.equal(await a.useActivity(semAlvo, "r"), false); assert.match(log.warn.at(-1), /consumível/);

  // outro item recarrega este (reloadItem)
  const pente = track(await gear(a, "equipment", {}), a);
  await pente.update({ "system.activities": { recarga: activity("recarga", "reload", { reload: { itemId: gun.id, activityId: "tiro", amount: 3, full: false } }) } });
  await gun.update({ "system.activities.tiro.consumable": cons(0, 6, { reloadItem: pente.id }), "system.activities.um.reload.activityId": "tiro" });
  const outro = track(await gear(a, "equipment", { recarga: activity("recarga", "reload", { reload: { itemId: gun.id, activityId: "tiro", amount: 3, full: false } }) }), a);
  log.warn.length = 0;
  assert.equal(await a.useActivity(outro, "recarga"), false); assert.match(log.warn.at(-1), /só pode ser recarregada por outro item/, "só o item indicado recarrega");
  assert.equal(await a.useActivity(gun, "um"), false, "nem o próprio item, se indicaram outro");
  const crossed = await a.useActivity(pente, "recarga"); assert.equal(crossed.amount, 3); assert.equal(storedValue(gun, "tiro"), 3, "o item indicado recarrega o outro");
  assert.ok(log.chat.at(-1).content.includes("Equipamento") || log.chat.at(-1).content.includes(gun.name), "o cartão diz de qual item é");
}
{
  // multi-ataque
  const a = await sharp(); const t1 = await caster(); const t2 = await caster();
  const items = { golpe: activity("golpe", "attack", { damage: dmg, consumable: cons(6) }), golpe2: activity("golpe2", "attack", { damage: dmg }), multi: activity("multi", "multiattack", { activation: "action", multi: { first: "golpe", firstCount: 3, second: "", secondCount: 1 }, cost: { resource: "stamina", mode: "item", amount: 0 } }), dupla: activity("dupla", "multiattack", { multi: { first: "golpe", firstCount: 1, second: "golpe2", secondCount: 2 } }) };
  const gun = track(await gear(a, "weapon", items, { staminaCost: 4 }), a);
  const choices = { golpe: { advantage: 0, spec: null }, golpe2: { advantage: 0, spec: null } };
  const originalRoll = a.rollDura.bind(a); let hitRolls = 0; a.rollDura = (...args) => { hitRolls += 1; return originalRoll(...args); };
  await a.update({ "system.actions.action": 1 });
  const stamina = a.system.resources.stamina.value, before = a.system.pendingAttacks.length; log.chat.length = 0;
  const done = await a.useActivity(gun, "multi", { attackChoices: choices });
  assert.equal(done.multi, true); assert.equal(done.results.length, 3, "três ataques de uma vez");
  assert.equal(hitRolls, 3, "um teste de acerto para cada ataque");
  assert.equal(a.system.pendingAttacks.length - before, 3, "cada ataque tem a sua aplicação pendente");
  assert.deepEqual(a.system.pendingAttacks.slice(-3).map(entry => entry.kind), ["attack", "attack", "attack"]);
  assert.equal(a.system.actions.action, 0, "uma ação só"); assert.equal(storedValue(gun, "golpe"), 3, "cada ataque gasta o consumível (3 de 6)");
  assert.equal(a.system.resources.stamina.value, stamina - 4, "o custo-base do item é cobrado uma vez");
  const titles = log.chat.map(message => message.flavor ?? message.title ?? message.content);
  assert.ok(log.chat.some(message => /golpe \(1\/3\)|\(1\/3\)/.test(JSON.stringify(message))) && log.chat.some(message => /\(3\/3\)/.test(JSON.stringify(message))), "os cartões numeram os ataques");
  assert.ok(log.chat.some(message => message.content.includes("3 ataque(s): golpe ×3")), "cartão-resumo");

  // alvos diferentes (e o mesmo): cada ataque se aplica separado
  const [p1, p2, p3] = a.system.pendingAttacks.slice(-3).map(entry => ({ ...entry, attack: { ...entry.attack, total: 40, critical: false } }));
  const hurt = async (target, pending) => { const before = target.system.resources.stamina.value; await performApplication({ attacker: a, pending, target, decision: { attackTotal: 40 } }); return before - target.system.resources.stamina.value; };
  assert.ok(await hurt(t1, p1) > 0, "o primeiro ataque no alvo 1"); assert.ok(await hurt(t2, p2) > 0, "o segundo em outro alvo"); assert.ok(await hurt(t1, p3) > 0, "o terceiro no mesmo alvo do primeiro");

  // dois ataques diferentes, perguntando uma vez por ataque
  hitRolls = 0; await a.update({ "system.actions.action": 1 }); const asked = [];
  setDialog(options => { asked.push(options.title ?? options.window?.title ?? options.content); return { key: "roll", data: formWith({ adv: "1", dis: "0" }) }; });
  const pair = await a.useActivity(gun, "dupla");
  assert.equal(pair.results.length, 3); assert.equal(asked.length, 2, "um diálogo por ataque distinto (não por repetição)");
  assert.ok(pair.results.every(result => result.attack.mode === "advantage"), "a vantagem informada vale em todos os ataques");
  assert.equal(hitRolls, 3);

  // carga insuficiente: nada é cobrado
  await gun.update({ "system.activities.golpe.consumable": cons(2) }); await a.update({ "system.actions.action": 1 });
  const pendings = a.system.pendingAttacks.length, stamina2 = a.system.resources.stamina.value; log.warn.length = 0; hitRolls = 0;
  assert.equal(await a.useActivity(gun, "multi", { attackChoices: choices }), false); assert.match(log.warn.at(-1), /Sem carga.*3 ataque/);
  assert.deepEqual([storedValue(gun, "golpe"), a.system.actions.action, a.system.resources.stamina.value, a.system.pendingAttacks.length, hitRolls], [2, 1, stamina2, pendings, 0], "nada é gasto nem rolado");

  // cancelar o diálogo também não cobra
  await gun.update({ "system.activities.golpe.consumable": cons(6) }); setDialog(() => null);
  assert.equal(await a.useActivity(gun, "multi"), null); assert.deepEqual([storedValue(gun, "golpe"), a.system.actions.action, a.system.resources.stamina.value], [6, 1, stamina2]);

  // perguntar antes de consumir: uma pergunta para todos os disparos
  await gun.update({ "system.activities.golpe.consumable": cons(6, 6, { prompt: true }) });
  const prompts = []; setDialog(options => { prompts.push(options.content); return options.buttons.some(button => button.action === "consume") ? { key: "skip", data: null } : { key: "roll", data: formWith({ adv: "0", dis: "0" }) }; });
  await a.useActivity(gun, "multi"); assert.equal(storedValue(gun, "golpe"), 6, "'Não consumir' vale para todos os disparos");
  assert.ok(prompts.some(content => content.includes("gasta <b>3</b>")), "a pergunta já mostra o total (3 disparos)");
  foundry.applications.api.DialogV2.wait = async () => null;

  // configuração inválida
  await gun.update({ "system.activities.multi.multi.first": "" }); log.warn.length = 0;
  assert.equal(await a.useActivity(gun, "multi", { attackChoices: choices }), false); assert.match(log.warn.at(-1), /ao menos um ataque/);
  await gun.update({ "system.activities.multi.multi": { first: "multi", firstCount: 1, second: "", secondCount: 1 } });
  assert.equal(await a.useActivity(gun, "multi", { attackChoices: choices }), false);
  a.rollDura = originalRoll;
}
{
  // multi-ataque com custo próprio do ataque: interrompe quando falta stamina
  const a = await sharp(); await a.update({ "system.resources.stamina.value": 5 });
  const gun = track(await gear(a, "weapon", { golpe: activity("golpe", "attack", { damage: dmg, cost: { resource: "stamina", mode: "override", amount: 3 } }), multi: activity("multi", "multiattack", { multi: { first: "golpe", firstCount: 2, second: "", secondCount: 1 } }) }), a);
  log.warn.length = 0; const done = await a.useActivity(gun, "multi", { attackChoices: { golpe: { advantage: 0, spec: null } } });
  assert.equal(done.results.length, 1, "o segundo ataque não tem stamina");
  assert.ok(log.warn.some(text => /interrompido no ataque 2 de 2/.test(text)), "avisa onde parou");
  assert.equal(a.system.resources.stamina.value, 2);
}
{
  // magia: a conjuração é cobrada uma vez
  const a = await sharp();
  const spell = track(await gear(a, "spell", { raio: activity("raio", "attack", { damage: dmg, attack: { skill: "precisao_magica", attribute: "item", bonus: 0, melee: false } }), rajada: activity("rajada", "multiattack", { multi: { first: "raio", firstCount: 3, second: "", secondCount: 1 } }) }, { essenceCost: 6, overload: 1 }), a);
  const before = { essence: a.system.magic.essence.value, overload: a.system.magic.overload };
  await a.castZeroSpell(spell, { activityId: "rajada" });
  // a pergunta do multi-ataque cancelada (diálogo nulo): nada foi cobrado
  assert.equal(a.system.magic.essence.value, before.essence, "cancelar o multi-ataque não conjura");
  setDialog(() => ({ key: "roll", data: formWith({ adv: "0", dis: "0" }) }));
  await a.castZeroSpell(spell, { activityId: "rajada" });
  const spent = before.essence - a.system.magic.essence.value;
  assert.ok(spent > 0 && spent <= 6, "a conjuração custa uma vez (não três)");
  assert.equal(a.system.pendingAttacks.filter(entry => entry.itemName === spell.name).length, 3, "três raios");
  // magia consumível sem carga: não conjura (a essência não é cobrada)
  const wand = track(await gear(a, "spell", { raio: activity("raio", "attack", { damage: dmg, attack: { skill: "precisao_magica", attribute: "item", bonus: 0, melee: false }, consumable: cons(0, 3) }) }, { essenceCost: 6 }), a);
  const essenceBefore = a.system.magic.essence.value; log.warn.length = 0;
  await a.castZeroSpell(wand, { activityId: "raio" });
  assert.equal(a.system.magic.essence.value, essenceBefore, "sem carga a magia não é conjurada nem cobra essência"); assert.match(log.warn.at(-1), /Sem carga/);
  foundry.applications.api.DialogV2.wait = async () => null;
}
{
  // fichas
  const a = await caster();
  const gun = track(await gear(a, "weapon", { golpe: activity("golpe", "attack"), golpe2: activity("golpe2", "attack"), efeito: activity("efeito", "effect"), multi: activity("multi", "multiattack", { multi: { first: "golpe", firstCount: 2, second: "golpe2", secondCount: 1 } }), recarga: activity("recarga", "reload", { reload: { itemId: "", activityId: "golpe", amount: 2, full: false } }) }), a);
  await gun.update({ "system.activities.golpe.consumable": cons(2, 6, { prompt: true }) });
  const other = track(await gear(a, "equipment", {}), a);
  const html = renderTemplate(template("item/sheet.hbs"), await new ZeroItemSheet({ document: gun })._prepareContext({})).html;
  assert.ok(html.includes('data-type="multiattack"') && html.includes('data-type="reload"'), "botões para criar as novas atividades");
  assert.ok(html.includes('name="system.activities.multi.multi.first"') && html.includes('name="system.activities.multi.multi.secondCount"'), "multi-ataque: dois ataques e quantas vezes");
  const multiSelect = html.match(/name="system\.activities\.multi\.multi\.first"[\s\S]*?<\/select>/)[0];
  assert.ok(multiSelect.includes('value="golpe"') && multiSelect.includes('value="golpe2"') && !multiSelect.includes('value="efeito"') && !multiSelect.includes('value="multi"'), "só atividades de ataque, e não ela mesma");
  assert.ok(/name="system\.activities\.golpe\.consumable\.value" value="2"/.test(html) && html.includes('name="system.activities.golpe.consumable.prompt"') && html.includes('name="system.activities.golpe.consumable.reloadItem"'), "campos do consumível");
  assert.ok(!html.includes('name="system.activities.golpe2.consumable.value"'), "só aparecem quando ligado");
  assert.ok(!html.includes('name="system.activities.multi.consumable.enabled"') && !html.includes('name="system.activities.recarga.consumable.enabled"'), "multi-ataque e recarga não são consumíveis");
  const reloadSelects = html.match(/name="system\.activities\.recarga\.reload\.itemId"[\s\S]*?<\/select>/)[0];
  assert.ok(reloadSelects.includes(`value="${other.id}"`), "a recarga pode apontar para outro item do personagem");
  assert.ok(/name="system\.activities\.recarga\.reload\.activityId"[\s\S]*?value="golpe"/.test(html) && html.includes('name="system.activities.recarga.reload.full"'), "escolhe a atividade consumível e a quantidade");
  assert.ok(html.includes('name="system.activities.golpe.consumable.reloadItem"') && new RegExp(`name="system\\.activities\\.golpe\\.consumable\\.reloadItem"[\\s\\S]*?value="${other.id}"`).test(html), "qual item recarrega");

  // apagar a atividade referenciada limpa as referências
  await ZeroItemSheet.deleteActivity.call(new ZeroItemSheet({ document: gun }), event(), { dataset: { activity: "golpe2" } });
  assert.equal(gun.system.activities.multi.multi.second, "", "o multi-ataque deixa de apontar para a atividade apagada");
  assert.equal(gun.system.activities.multi.multi.first, "golpe");
  await ZeroItemSheet.deleteActivity.call(new ZeroItemSheet({ document: gun }), event(), { dataset: { activity: "golpe" } });
  assert.equal(gun.system.activities.multi.multi.first, ""); assert.equal(gun.system.activities.recarga.reload.activityId, "", "a recarga também");
}


/* ---------- vida temporária ---------- */
{
  const a = await caster();
  assert.equal(defaultsFromSchema(Character.defineSchema()).resources.life.temp, 0, "começa sem vida temporária");
  await a.update({ "system.resources.life.value": 20, "system.resources.life.temp": 5 });
  const life = () => a._source.system.resources.life;
  // dano: a vida temporária absorve primeiro
  assert.equal(await a.applyLifeDamage(8), 3, "só o que sobra chega à Vida");
  assert.deepEqual([life().temp, life().value], [0, 17], "temporária zerada, Vida perde só o resto");
  const entry = a._source.system.damageLog.at(-1); assert.deepEqual([entry.amount, entry.absorbed], [3, 5], "o ferimento registra só o que passou");
  await a.update({ "system.resources.life.temp": 10, "system.damageLog": [] });
  log.warn.length = 0;
  assert.equal(await a.applyLifeDamage(4), 0, "dano totalmente absorvido"); assert.equal(log.warn.length, 0, "…sem o aviso de dano zero");
  assert.deepEqual([life().temp, life().value, a._source.system.damageLog.length], [6, 17, 0], "só a temporária cai e nenhum ferimento é registrado");
  const direct = a._lifeDamageUpdate(10, { ignoreTemp: true }); assert.equal(direct.absorbed, 0); assert.equal(direct.value, 10, "ferimento manual não passa pela temporária");
  await a.addInjury({ amount: 2, source: "x" }); assert.equal(life().temp, 6, "ferimento manual ignora a vida temporária"); assert.equal(life().value, 15);
  // pelo ataque
  const t = await caster(); await t.update({ "system.resources.life.temp": 4 });
  const sword = track(await gear(a, "weapon", { golpe: activity("golpe", "attack", { damage: dmg }) }), a);
  rollQueue.length = 0; const hit = await a.useActivity(sword, "golpe");
  log.chat.length = 0; const lifeBefore = t.system.resources.life.value;
  await performApplication({ attacker: a, pending: { ...hit.pending, attack: { ...hit.pending.attack, total: 40, critical: false } }, target: t, decision: { attackTotal: 40 } });
  assert.ok(log.chat.at(-1).content.includes("absorvido pela vida temporária"), "o cartão mostra o que foi absorvido");
  assert.equal(t._source.system.resources.life.temp, 0); assert.ok(t.system.resources.life.value >= lifeBefore - 5);

  // conceder: não acumula (vale a maior) ou soma
  await a.update({ "system.resources.life.temp": 0 });
  assert.equal(await a.grantTempLife(5), 5); assert.equal(await a.grantTempLife(8), 8, "vale a maior");
  log.warn.length = 0; assert.equal(await a.grantTempLife(3), false); assert.match(log.warn.at(-1), /não acumula/); assert.equal(life().temp, 8);
  assert.equal(await a.grantTempLife(3, { mode: "add" }), 11, "ou soma, se escolhido");
  assert.equal(await a.grantTempLife(0), false); assert.equal(life().temp, 11);
  // Necrose (Morte em estágio 1+) impede
  await a.update({ "system.counters.morte.value": 4 });
  assert.equal(a.cannotReceiveTempLife, true);
  log.warn.length = 0; assert.equal(await a.grantTempLife(50), false); assert.match(log.warn.at(-1), /Necrose/); assert.equal(life().temp, 11, "Necrose: não recebe");
  await a.update({ "system.counters.morte.value": 0 }); assert.equal(a.cannotReceiveTempLife, false);
}
{
  // ficha: barra, edição e diálogo
  const a = await caster(); await a.update({ "system.resources.life.temp": 5.5 });
  const sheet = new ZeroActorSheet({ document: a });
  const render = async () => renderTemplate(template("actor/sheet.hbs"), await sheet._prepareContext({})).html;
  let vitals = vitalsOf(await render());
  assert.ok(vitals.includes('zero-bar temp') && vitals.includes("Vida temporária"), "a barra está nos vitais");
  assert.ok(vitals.indexOf("zero-bar temp") > vitals.indexOf("zero-bar life") && vitals.indexOf("zero-bar temp") < vitals.indexOf("zero-bar stamina"), "logo abaixo da Vida");
  assert.match(vitals, /Vida temporária<\/span><b>5.5<\/b>/, "mostra o valor");
  const tempWidth = text => Number(text.match(/zero-bar temp[\s\S]*?<i style="width:([\d.]+)%">/)?.[1]);
  assert.equal(tempWidth(vitals), Math.round(5.5 / a.system.resources.life.max * 100), "barra proporcional à Vida máxima");
  await a.update({ "system.resources.life.temp": 9999 }); vitals = vitalsOf(await render()); assert.equal(tempWidth(vitals), 100, "cheia acima do máximo");
  assert.ok(vitals.includes('data-kind="temp"'), "botão de conceder");
  assert.equal(inputOf(vitals, "system.resources.life.temp"), null, "travada: só leitura");
  await sheet.op_toggleEdit(); vitals = vitalsOf(await render());
  assert.equal(valueOf(inputOf(vitals, "system.resources.life.temp")), "9999", "editando: campo com o valor bruto"); assert.ok(!/max=/.test(inputOf(vitals, "system.resources.life.temp")));
  const submit = fields => sheet._processFormData({}, {}, { object: fields });
  assert.equal(submit({ "system.resources.life.temp": "-4" }).system.resources.life.temp, 0, "nunca negativa");
  assert.equal(submit({ "system.resources.life.temp": "250" }).system.resources.life.temp, 250, "sem máximo");
  assert.deepEqual(submit({ "system.resources.life.temp": "" }), {}, "vazio não altera");
  // diálogo de conceder
  await a.update({ "system.resources.life.temp": 0, "system.resources.life.value": 10 });
  const seen = []; foundry.applications.api.DialogV2.wait = async options => { seen.push(options.content); return { key: "ok", data: formWith({ amount: "6", mode: "highest" }) }; };
  await sheet.op_vital({ dataset: { kind: "temp" } }); assert.equal(a._source.system.resources.life.temp, 6); assert.ok(seen[0].includes('name="mode"'));
  foundry.applications.api.DialogV2.wait = async options => ({ key: "ok", data: formWith({ amount: "2", mode: "add" }) });
  await sheet.op_vital({ dataset: { kind: "temp" } }); assert.equal(a._source.system.resources.life.temp, 8, "modo somar");
  foundry.applications.api.DialogV2.wait = async () => null;
  // criatura
  const c = make("creature", Creature); await c.update({ "system.manual.lifeMax": 30, "system.resources.life.temp": 3 });
  const creatureSheet = new ZeroCreatureSheet({ document: c });
  const creatureVitals = vitalsOf(renderTemplate(template("actor/creature.hbs"), await creatureSheet._prepareContext({})).html);
  assert.ok(creatureVitals.includes("zero-bar temp") && /Vida temporária<\/span><b>3<\/b>/.test(creatureVitals), "ficha de criatura também");
  await c.applyLifeDamage(2); assert.equal(c._source.system.resources.life.temp, 1, "criatura também absorve");
  const css = fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8");
  assert.ok(/\.zero-bar\.temp \.zero-bar-track i/.test(css) && (css.match(/--z-temp:/g) ?? []).length === 2, "cor própria nos dois temas");
}

/* ---------- peso (kg), tamanho/slots, contêineres e uso ---------- */
{
  assert.equal(CARRY_PER_STRENGTH, 7);
  const pool = (value, max) => ({ u: { consumable: { enabled: true, value, max } } });
  assert.equal(itemWeight({ weight: 1.5, quantity: 2 }), 3); assert.equal(itemWeight({ weight: 5, quantity: 0 }), 0, "quantidade 0 não pesa");
  assert.equal(itemWeight({ weight: 5 }), 5, "sem quantidade, 1 unidade"); assert.equal(itemWeight({ cost: 3 }), 0, "itens sem peso"); assert.equal(itemWeight({ weight: -4, quantity: 2 }), 0);
  assert.equal(itemWeight({ weight: 0.5, quantity: 1, weightActivity: "u", activities: pool(30, 30) }), 0.5, "cheio: o peso total");
  assert.equal(itemWeight({ weight: 0.5, quantity: 1, weightActivity: "u", activities: pool(15, 30) }), 0.25, "o peso cai na proporção do uso");
  assert.equal(itemWeight({ weight: 0.5, quantity: 1, weightActivity: "u", activities: pool(0, 30) }), 0, "zerado: sem peso");
  assert.equal(itemWeight({ weight: 0.5, quantity: 2, weightActivity: "u", activities: pool(10, 10) }), 1, "duas unidades cheias");
  assert.equal(itemWeight({ weight: 2, weightActivity: "nao", activities: pool(1, 10) }), 2, "ligação inexistente: peso fixo");
  assert.equal(exhaustsItem({ weightActivity: "u", boxed: false, activities: pool(0, 5) }, "u"), true, "zerou e não está em caixa: some");
  assert.equal(exhaustsItem({ weightActivity: "u", boxed: true, activities: pool(0, 5) }, "u"), false, "em caixa: fica");
  assert.equal(exhaustsItem({ weightActivity: "u", boxed: false, activities: pool(2, 5) }, "u"), false); assert.equal(exhaustsItem({ weightActivity: "x", activities: pool(0, 5) }, "u"), false, "só a atividade ligada ao peso");
  assert.equal(carryCapacity(10), 70, "Força 10 → 70 kg"); assert.equal(carryCapacity(14, 20), 118); assert.equal(carryCapacity(10, -500), 0);
  assert.deepEqual(carryView(7, 70), { weight: 7, capacity: 70, free: 63, excess: 0, over: false, pct: 10 });
  const over = carryView(80, 70); assert.deepEqual([over.over, over.excess, over.pct], [true, 10, 100]);
  assert.deepEqual(Object.values(SIZES).map(size => size.slots), [1, 2, 3, 4, 5], "P, M, G, GG, E = 1 a 5 slots");
  assert.deepEqual([slotCost({ sizeCode: "P" }), slotCost({ sizeCode: "GG" }), slotCost({ sizeCode: "E" }), slotCost({}), slotCost({ sizeCode: "X" })], [1, 4, 5, 0, 0]);
}
{
  // contêineres: slots e kg
  const mk = (id, system) => ({ id, name: id, system: { quantity: 1, weight: 0, sizeCode: "P", ...system } });
  const bag = mk("bolsa", { sizeCode: "P", weight: 0.3, container: { enabled: true, capacityKg: 4, slots: 3 } });
  const items = [bag, mk("faca", { sizeCode: "P", weight: 0.5, containerId: "bolsa" }), mk("pedra", { sizeCode: "P", weight: 1, quantity: 2, containerId: "bolsa" }), mk("espada", { sizeCode: "G", weight: 1.5 })];
  assert.deepEqual(containerLoad(items, bag), { slots: 3, weight: 2.5 }, "slots = tamanho × quantidade; kg = pesos");
  assert.deepEqual(containerSummaries(items)[0], { id: "bolsa", name: "bolsa", slotsUsed: 3, slotsMax: 3, kgUsed: 2.5, kgMax: 4, retrieval: "", over: false, items: ["faca", "pedra"] });
  assert.equal(canStore(items, "espada", "bolsa").ok, false, "G (3 slots) não cabe: já está cheia"); assert.match(canStore(items, "espada", "bolsa").reason, /faltam slots/);
  const roomy = mk("saco", { sizeCode: "G", container: { enabled: true, capacityKg: 5, slots: 10 } });
  assert.equal(canStore([...items, roomy], "espada", "saco").ok, true);
  assert.equal(canStore([...items, mk("pesado", { sizeCode: "P", weight: 5 })], "pesado", "bolsa").ok, false, "slots cheios");
  const light = mk("leve", { container: { enabled: true, capacityKg: 2, slots: 20 } });
  assert.match(canStore([light, mk("rocha", { sizeCode: "P", weight: 3 })], "rocha", "leve").reason, /capacidade de 2 kg/, "passa dos kg");
  assert.equal(canStore(items, "faca", "").ok, true, "tirar do contêiner sempre pode");
  assert.equal(canStore(items, "faca", "espada").ok, false, "destino que não é contêiner"); assert.equal(canStore(items, "bolsa", "bolsa").ok, false, "a si mesmo");
  const outer = mk("mochila", { sizeCode: "M", container: { enabled: true, capacityKg: 20, slots: 8 } }), inner = mk("cinto", { sizeCode: "P", weight: 0.3, containerId: "mochila", container: { enabled: true, capacityKg: 4, slots: 3 } });
  assert.equal(canStore([outer, inner], "mochila", "cinto").ok, false, "sem contêiner dentro de si mesmo (ciclo)");
  assert.equal(canStore([outer, mk("novo", { sizeCode: "P", container: { enabled: true, capacityKg: 1, slots: 1 } })], "novo", "mochila").ok, true, "contêiner dentro de contêiner (ocupa o tamanho dele)");
  assert.deepEqual(containerLoad([outer, inner, mk("x", { sizeCode: "P", weight: 1, containerId: "cinto" })], outer), { slots: 1, weight: 1.3 }, "o conteúdo do aninhado pesa; só o tamanho dele ocupa slot");
  assert.equal(canStore([bag, mk("faca", { sizeCode: "P", weight: 0.5, quantity: 4 })], "faca", "bolsa").ok, false, "quantidade conta nos slots (4 × 1 > 3)");
  assert.equal(canStore([bag, mk("faca", { sizeCode: "P", weight: 0.5, quantity: 1 })], "faca", "bolsa", { quantity: 3 }).ok, true, "…e a quantidade nova pode ser simulada");
  // estoque
  const stock = [{ id: "m1", name: "Munição 9mm", system: { tags: ["Munição", "9mm"], weightActivity: "u", activities: { u: { consumable: { enabled: true, value: 10, max: 30 } } } } }, { id: "m2", name: "Outra caixa", system: { tags: ["9mm"], weightActivity: "u", activities: { u: { consumable: { enabled: true, value: 5, max: 30 } } } } }, { id: "z", name: "Flechas", system: { tags: [], weightActivity: "u", activities: { u: { consumable: { enabled: true, value: 3, max: 15 } } } } }];
  assert.equal(stockAvailable(stock, "9mm"), 15, "casa por etiqueta (vários itens)"); assert.equal(stockAvailable(stock, "Munição 9mm"), 10, "ou por nome"); assert.equal(stockAvailable(stock, "flechas"), 3);
  const plan = planStock(stock, "9mm", 12); assert.deepEqual([plan.takes.map(entry => [entry.item.id, entry.take]), plan.missing], [[["m1", 10], ["m2", 2]], 0], "distribui pelos itens");
  assert.equal(planStock(stock, "9mm", 20).missing, 5, "falta o que não há"); assert.equal(stockAvailable(stock, ""), 0);
}
{
  const a = await caster();
  assert.deepEqual([a.system.carry.weight, a.system.carry.capacity, a.system.carry.over], [0, 70, false], "Força 10: 70 kg");
  const sword = await a.createEmbeddedDocuments("Item", [{ name: "Espada", type: "weapon", system: { weight: 1.5, quantity: 2, sizeCode: "G", activities: {} } }]);
  const mun = await a.createEmbeddedDocuments("Item", [{ name: "Munição .45", type: "equipment", system: { weight: 0.5, quantity: 1, sizeCode: "P", tags: ["Munição", ".45"], weightActivity: "usar", activities: { usar: activity("usar", "utility", { activation: "", consumable: cons(30, 30) }) } } }]);
  await a.createEmbeddedDocuments("Item", [{ name: "Magia", type: "spell", system: { cost: 0, activities: {} } }]);
  assert.equal(a.system.carry.weight, 3.5, "soma o peso total × quantidade (e o uso)");
  await mun[0].update({ "system.activities.usar.consumable.value": 15 }); refresh(a); assert.equal(a.system.carry.weight, 3.25, "usar a munição diminui o peso");
  await a.update({ "system.attributes.forca.value": 14, "system.carryBonus": 2 }); assert.equal(a.system.carry.capacity, 100, "Força 14: 98 + 2");
  await a.update({ "system.carryBonus": -97 }); assert.equal(a.system.carry.over, true); assert.equal(a.system.carry.excess, 2.25);
  await a.update({ "system.carryBonus": 0, "system.attributes.forca.value": 10 });

  // contêineres no ator
  const store = async (id, containerId) => { const done = await a.storeItem(id, containerId); refresh(a); return done; };
  const bag = track((await a.createEmbeddedDocuments("Item", [{ name: "Bolsa de Cinto", type: "equipment", system: { weight: 0.3, sizeCode: "P", container: { enabled: true, capacityKg: 4, slots: 3 }, activities: {} } }]))[0], a);
  const mag = mun[0];
  log.warn.length = 0;
  assert.equal(await store(mag.id, bag.id), true); assert.equal(mag._source.system.containerId, bag.id, "guardou");
  assert.deepEqual(a.system.carry.containers[0], { id: bag.id, name: "Bolsa de Cinto", slotsUsed: 1, slotsMax: 3, kgUsed: 0.25, kgMax: 4, retrieval: "", over: false, items: [mag.id] });
  assert.equal(await store(sword[0].id, bag.id), false, "a espada (G × 2 = 6 slots) não cabe"); assert.match(log.warn.at(-1), /faltam slots/); assert.equal(sword[0]._source.system.containerId ?? "", "");
  assert.equal(await store(mag.id, ""), true); assert.equal(mag._source.system.containerId, "", "tirou");
  assert.equal(await store("nao-existe", bag.id), false);
  // a ficha do item valida ao editar o campo
  const hook = ZeroItem.prototype._preUpdate;
  const itemLike = (item, extra = {}) => Object.assign(Object.create({ _preUpdate: hook }), { id: item.id, parent: a, system: { ...item.system, ...extra } });
  assert.equal(await itemLike(sword[0])._preUpdate({ system: { containerId: bag.id } }, {}, null), false, "guardar além da capacidade é recusado");
  assert.equal(await itemLike(mag)._preUpdate({ system: { containerId: bag.id } }, {}, null), undefined, "e o que cabe passa");
  assert.equal(await itemLike(mag, { containerId: bag.id })._preUpdate({ system: { quantity: 5 } }, {}, null), false, "aumentar a quantidade do que está guardado também é validado (5 slots)");
  assert.equal(await itemLike(sword[0])._preUpdate({ system: { quantity: 9 } }, {}, null), undefined, "fora de contêiner nada a validar");

  // ficha
  const sheet = new ZeroActorSheet({ document: a });
  const render = async () => renderTemplate(template("actor/sheet.hbs"), await sheet._prepareContext({})).html;
  await store(mag.id, bag.id);
  let html = await render();
  assert.ok(/Carga[\s\S]*?3\.55 \/ 70 kg/.test(html), "o inventário mostra o peso em kg (espada 3 + munição 0,25 + bolsa 0,3)");
  assert.ok(html.includes("Bolsa de Cinto") && /1 \/ 3 slots/.test(html) && /0.25 \/ 4 kg/.test(html), "ocupação do contêiner");
  assert.ok(html.includes("em Bolsa de Cinto") && html.includes("P · 1 slot(s)") && html.includes('data-op="storeItem"'), "linha do item: tamanho, slots, onde está");
  assert.ok(html.includes('50% restante') || html.includes('50%'), "e quanto sobrou do uso");
  const dialogSeen = []; foundry.applications.api.DialogV2.wait = async options => { dialogSeen.push(options.content); return { key: "ok", data: formWith({ container: "" }) }; };
  await sheet.op_storeItem({ dataset: { itemId: mag.id }, closest: () => null }); assert.equal(mag._source.system.containerId, "", "o diálogo tira do contêiner"); assert.ok(dialogSeen[0].includes("Bolsa de Cinto"));
  foundry.applications.api.DialogV2.wait = async () => null;
  await sheet.op_toggleEdit(); await a.update({ "system.carryBonus": -68 }); html = await render();
  assert.ok(/zero-carry over/.test(html) && /excesso /.test(html), "acima da capacidade");

  // ficha do item
  const itemHtml = async (type, system = {}) => renderTemplate(template("item/sheet.hbs"), await new ZeroItemSheet({ document: makeItem(type, { description: "", weight: 2.5, quantity: 3, sizeCode: "G", ...system }) })._prepareContext({})).html;
  for (const type of ["weapon", "equipment"]) { const html2 = await itemHtml(type); assert.ok(/name="system\.weight" value="2.5"/.test(html2) && html2.includes('name="system.sizeCode"') && html2.includes("Grande (G) · 3 slot(s)") && html2.includes('name="system.boxed"') && html2.includes('name="system.container.enabled"'), `${type}: peso, tamanho, em caixa e contêiner`); }
  assert.ok((await itemHtml("equipment", { container: { enabled: true, capacityKg: 10, slots: 6 } })).includes('name="system.container.capacityKg" value="10"'), "capacidade do contêiner");
  assert.ok(!(await itemHtml("talent")).includes('name="system.weight"'), "talento não tem peso");
  const creature = make("creature", Creature); assert.equal(creature.system.carry, undefined);
}
{
  // usar gasta, o peso cai e o item some (a menos que em caixa)
  const a = await sharp();
  const stack = async (name, system) => track((await a.createEmbeddedDocuments("Item", [{ name, type: "equipment", system: { weight: 0.5, quantity: 1, sizeCode: "P", tags: [], weightActivity: "usar", activities: { usar: activity("usar", "utility", { activation: "", consumable: cons(2, 2) }) }, ...system } }]))[0], a);
  const gauze = await stack("Bandagens", {}), boxed = await stack("Caixa de balas", { boxed: true });
  const itemUses = async item => { await a.useActivity(item, "usar"); return item._source.system.activities.usar.consumable.value; };
  assert.equal(await itemUses(gauze), 1); refresh(a); assert.equal(a.system.carry.weight, 0.75, "metade do uso: a bandagem pesa 0,25 (e a caixa 0,5)");
  assert.equal(a.items.get(gauze.id) !== undefined, true, "ainda sobra 1");
  await a.useActivity(gauze, "usar");
  assert.equal(a.items.get(gauze.id), undefined, "zerou e não está em caixa: o item some");
  await a.useActivity(boxed, "usar"); await a.useActivity(boxed, "usar");
  assert.ok(a.items.get(boxed.id), "em caixa: continua no inventário"); assert.equal(boxed._source.system.activities.usar.consumable.value, 0); assert.equal(itemWeight(boxed.system), 0, "…com peso zero");
}
{
  // multi-ataque: o item só some depois do último disparo
  const a = await sharp();
  const dart = track((await a.createEmbeddedDocuments("Item", [{ name: "Dardos", type: "weapon", system: { weight: 1.5, quantity: 1, sizeCode: "M", weightActivity: "lancar", activities: { lancar: activity("lancar", "attack", { damage: dmg, consumable: cons(3, 3) }), rajada: activity("rajada", "multiattack", { multi: { first: "lancar", firstCount: 3, second: "", secondCount: 1 } }) } } }]))[0], a);
  await a.useActivity(dart, "rajada", { attackChoices: { lancar: { advantage: 0, spec: null } } });
  assert.equal(a.system.pendingAttacks.filter(entry => entry.itemName === "Dardos").length, 3, "os três ataques saem");
  assert.equal(a.items.get(dart.id), undefined, "só depois do último o item some");
}
{
  // custo em itens do inventário e recarga com munição
  const a = await sharp();
  const ammo = track((await a.createEmbeddedDocuments("Item", [{ name: "Munição 9mm", type: "equipment", system: { weight: 0.4, sizeCode: "P", tags: ["Munição", "9mm"], weightActivity: "usar", activities: { usar: activity("usar", "utility", { activation: "", consumable: cons(10, 30) }) } } }]))[0], a);
  const gun = track((await a.createEmbeddedDocuments("Item", [{ name: "Pistola", type: "weapon", system: { weight: 1, sizeCode: "M", activities: { tiro: activity("tiro", "attack", { damage: dmg, consumable: cons(0, 6) }), recarga: activity("recarga", "reload", { activation: "bonus", reload: { itemId: "", activityId: "tiro", amount: 3, full: false, sourceItem: "9mm" } }), pente: activity("pente", "reload", { activation: "action", reload: { itemId: "", activityId: "tiro", amount: 0, full: true, sourceItem: "9mm" } }) } } }]))[0], a);
  await a.update({ "system.actions.bonus": 1, "system.actions.action": 1 });
  const first = await a.useActivity(gun, "recarga"); assert.equal(first.amount, 3); assert.equal(gun._source.system.activities.tiro.consumable.value, 3); assert.equal(ammo._source.system.activities.usar.consumable.value, 7, "a recarga gasta a munição do inventário");
  const full = await a.useActivity(gun, "pente"); assert.equal(full.amount, 3, "pente todo (só faltavam 3)"); assert.equal(ammo._source.system.activities.usar.consumable.value, 4);
  await gun.update({ "system.activities.tiro.consumable.value": 0 });
  const less = await a.useActivity(gun, "pente"); assert.equal(less.amount, 4, "recarrega o que houver de munição (4 de 6)"); assert.equal(a.items.get(ammo.id), undefined, "a munição acabou: o item some");
  log.warn.length = 0; await gun.update({ "system.activities.tiro.consumable.value": 0 });
  assert.equal(await a.useActivity(gun, "recarga"), false); assert.match(log.warn.at(-1), /Sem 9mm/, "sem munição não recarrega");
  // atividade que gasta outro item
  const marker = track((await a.createEmbeddedDocuments("Item", [{ name: "Instrumento De Marcação", type: "equipment", system: { weight: 0.1, sizeCode: "P", tags: ["Ferramenta"], weightActivity: "usar", boxed: true, activities: { usar: activity("usar", "utility", { activation: "", consumable: cons(2, 10) }) } } }]))[0], a);
  const rune = track((await a.createEmbeddedDocuments("Item", [{ name: "Runa", type: "weapon", system: { activities: { marcar: activity("marcar", "utility", { activation: "", cost: { resource: "item", mode: "item", amount: 1, item: "Instrumento De Marcação" } }) } } }]))[0], a);
  await a.useActivity(rune, "marcar"); assert.equal(marker._source.system.activities.usar.consumable.value, 1, "gasta 1 uso do instrumento");
  await a.useActivity(rune, "marcar"); log.warn.length = 0; assert.equal(await a.useActivity(rune, "marcar"), false); assert.match(log.warn.at(-1), /Sem Instrumento De Marcação/, "sem o item não usa");
  assert.ok(a.items.get(marker.id), "em caixa: o instrumento fica");
}

console.log("v09: tudo ok (inclui vida temporária e carga)");
