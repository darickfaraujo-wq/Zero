import assert from "node:assert/strict";
import { installFoundry, log, rollQueue, defaultsFromSchema } from "./foundry-stub.mjs";
import { aspectChanges, interactionChanges, counterCards, interactionCards, counterStage } from "../scripts/rules/counters.mjs";
import { defaultCounters } from "../scripts/data/zero-data.mjs";
import { parseAdjust } from "../scripts/util.mjs";
const env = installFoundry();
await import("../scripts/zero.mjs");
for (const fn of log.hooks.init) fn();
const { ZeroActor, registerActorSocketHandlers } = await import("../scripts/documents/actor.mjs");
const { RACE_DETAILS } = await import("../scripts/data/races.mjs");
const Model = CONFIG.Actor.dataModels.character;
const make = () => { const a = new ZeroActor({ name: "T", type: "character", system: defaultsFromSchema(Model.defineSchema()) }); a.prepareDerivedData(); return a; };
const asGM = (on) => { game.user.isGM = on; };
const sys = a => a.system;
const warns = () => log.warn.length;

/* ---------- puro: aspectos numéricos ---------- */
const base = { counters: defaultCounters(), details: { race: "humano", lostLimbs: {} } };
const withValue = (key, value, extra = {}) => { const c = defaultCounters(); c[key].value = value; Object.assign(c[key], extra); return { ...base, counters: c }; };
const card = (system, key) => counterCards(system).find(entry => entry.key === key);
assert.equal(card(withValue("veneno", 40), "veneno").numeric, true); assert.equal(card(base, "sangue").numeric, false); assert.equal(card(base, "sombra").numeric, false);
assert.equal(card(withValue("veneno", 4), "veneno").rank, 1, "4 de 10 (máximo padrão) = 40% → Envenenado");
assert.equal(card({ ...withValue("veneno", 4), counterMax: { veneno: 20 } }, "veneno").rank, 0, "máximo calculado 20: 4 é só 20% → ainda normal");
assert.equal(card(withValue("veneno", 40, { reference: 200 }), "veneno").rank, 0, "ficha antiga, máximo 200: 40 é só 20% → ainda normal");
assert.equal(card(withValue("veneno", 70, { reference: 200 }), "veneno").rank, 1, "ficha antiga: 70/200 = 35%");
assert.equal(card(withValue("veneno", 200, { reference: 200 }), "veneno").rank, 3, "ficha antiga: no máximo editado → estágio final");
assert.equal(card(withValue("veneno", 999, { reference: 50 }), "veneno").value, 50, "ficha antiga: valor limitado ao máximo");
assert.equal(card(withValue("quentura", 140, { reference: 100 }), "quentura").value, 140, "ficha antiga: quentura vai até 150% do máximo");
assert.equal(card(withValue("quentura", 400, { reference: 200 }), "quentura").value, 300, "ficha antiga: o teto acompanha o máximo editado");
const before = counterCards(base), afterOn = counterCards(withValue("veneno", 4));
assert.deepEqual(aspectChanges(before, afterOn).map(c => [c.key, c.kind]), [["veneno", "activated"]]);
assert.deepEqual(aspectChanges(afterOn, before).map(c => [c.key, c.kind]), [["veneno", "deactivated"]]);
assert.equal(aspectChanges(afterOn, counterCards(withValue("veneno", 7))).at(0).kind, "stage");
assert.equal(aspectChanges(afterOn, counterCards(withValue("veneno", 4.5))).length, 0, "sem mudança de estágio, sem aviso");
const interOn = interactionChanges(interactionCards(before), interactionCards(counterCards(withValue("morte", 4))));
assert.ok(interOn.every(i => i.kind === "activated" || i.kind === "deactivated"));
assert.equal(parseAdjust("+10", 30).value, 40); assert.equal(parseAdjust("-5", 30).value, 25); assert.equal(parseAdjust("45", 30).value, 45);

/* ---------- raça: qualidades escolhíveis ---------- */
assert.deepEqual(Object.fromEntries(Object.entries(RACE_DETAILS).filter(([, r]) => r.choices.length).map(([id, r]) => [id, r.choices.map(c => [c.min, c.max, c.options.length])])),
  { amaldicoado: [[2, 9, 9]], ayaa: [[1, 1, 7]], draconato: [[1, 1, 5]] });
{
  const a = make(); asGM(true);
  await a.update({ "system.details.race": "ayaa" });
  assert.equal(await a.toggleRaceChoice("ayaa_0", "lobo"), true);
  assert.equal(await a.toggleRaceChoice("ayaa_0", "urso"), true);
  assert.deepEqual(a.system.details.raceChoices.ayaa_0, ["urso"], "Ayaa: só uma parte animal (escolher outra substitui)");
  await a.update({ "system.details.race": "amaldicoado" });
  assert.equal(a.raceChoiceStatus()[0].ok, false);
  await a.toggleRaceChoice("amaldicoado_0", "acorrentado"); await a.toggleRaceChoice("amaldicoado_0", "pele_escamosa");
  assert.equal(a.raceChoiceStatus()[0].ok, true, "Amaldiçoado: 2 maldições bastam");
  await a.toggleRaceChoice("amaldicoado_0", "acorrentado");
  assert.equal(a.raceChoiceStatus()[0].ok, false, "1 maldição não basta");
  assert.equal(await a.finishCharacterCreation(), false, "criação não termina sem as qualidades de raça");
}

/* ---------- criação × edição ---------- */
const creating = make();
asGM(true);
await creating.update({ "system.points.total": 90 });
assert.equal(creating.system.details.created, false);
// na criação NÃO se usa dura-mater
assert.equal(await creating.rollDura("atletismo"), null, "criação: sem teste de dura-mater");
assert.equal(await creating.rollAttribute("forca"), null, "criação: sem teste de atributo");
assert.ok(creating.playBlockedReason().length > 0);
// sucessos e tentativas (por aracnoide) se compram na criação (Investigação: sem especializações)
assert.equal(await creating.buyDuraSuccess("investigacao"), true); assert.equal(creating.system.points.spent, 1);
assert.equal(await creating.buyAttempt("conhecimento_1"), true); assert.equal(creating.system.points.spent, 2);
assert.equal(creating.system.skillTree.aracnoids.conhecimento_1.attempts, 1, "a tentativa é da aracnoide, não global");
assert.equal(await creating.buyAttempt("deslocamento"), true); assert.equal(creating.system.skillTree.aracnoids.deslocamento.attempts, 1, "cada aracnoide tem as suas");
assert.equal(await creating.learnDura("investigacao"), true);
assert.equal(creating.system.points.spent, 4);
assert.equal(await creating.learnDura("atletismo"), false, "perícia com especializações exige escolher a especialização");
// evoluir na criação usa a tentativa DA ARACNOIDE e NÃO cobra ponto extra; falhar gasta 1; sucesso zera as dela
await creating.updateTree(t => { t.duras.investigacao.successPoints = 1; t.aracnoids.perceptivo.attempts = 3; t.aracnoids.deslocamento.attempts = 2; });
const spent = creating.system.points.spent;
rollQueue.push(1);
assert.equal(await creating.upgradeDura("investigacao"), false, "1 < 6: falha");
assert.equal(creating.system.skillTree.aracnoids.perceptivo.attempts, 2, "falha gasta 1 tentativa da aracnoide");
assert.equal(creating.system.skillTree.aracnoids.deslocamento.attempts, 2, "outras aracnoides não são afetadas");
assert.equal(creating.system.points.spent, spent, "sem custo extra de ponto");
rollQueue.push(9);
assert.equal(await creating.upgradeDura("investigacao"), true);
assert.equal(creating.system.skillTree.aracnoids.perceptivo.attempts, 0, "sucesso zera as tentativas desta aracnoide");
assert.equal(creating.system.skillTree.aracnoids.deslocamento.attempts, 2, "…e só dela");
assert.equal(creating.system.skillTree.duras.investigacao.level, 2);
// nível 0 de perícia sem marca V evolui direto (alvo 0)
await creating.updateTree(t => { t.duras.memoria.successPoints = 1; t.aracnoids.perceptivo.attempts = 1; });
rollQueue.push(1);
assert.equal(await creating.upgradeDura("memoria"), true, "perícia no nível 0 sobe para 1");
// tentativas de aracnoide não valem na criação
assert.equal(await creating.generateAttempts("deslocamento"), false, "na criação não se geram tentativas por dado");

// ---- custo ao inserir itens ----
const talent = { name: "Talento Caro", type: "talent", system: { cost: 20, prerequisites: "", prerequisiteRefs: [], tags: [], upgrades: [], upgradesBought: [], learned: false, paid: 0, extra: {} } };
const weapon = { name: "Espada", type: "weapon", system: { cost: 10, equipped: false, paid: 0, extra: {} } };
const pBefore = creating.system.points.spent;
assert.equal((await creating.acquireItems([talent, weapon])).length, 2);
assert.equal(creating.system.points.spent, pBefore + 30, "criação: talento 20 + arma 10");
const itemsByName = n => creating.items.contents.find(i => i.name === n);
assert.equal(itemsByName("Talento Caro").system.learned, true); assert.equal(itemsByName("Talento Caro").system.paid, 20);
const afterBuy = creating.system.points.spent;
await creating.removeItem(itemsByName("Espada"));
assert.equal(creating.system.points.spent, afterBuy - 10, "remover arma na criação devolve os pontos pagos");
assert.equal(creating.items.contents.some(i => i.name === "Espada"), false, "arma removida");
{
  const poor = make(); await poor.update({ "system.points.total": 5 });
  assert.equal((await poor.acquireItems([talent])).length, 0, "sem pontos suficientes não insere");
  assert.equal((await poor.acquireItems([talent], { free: true })).length, 1, "mestre insere sem custo");
  assert.equal(poor.system.points.spent, 0); assert.equal(poor.items.contents[0].system.paid, 0);
  asGM(false);
  const apprentice = make(); await apprentice.update({ "system.points.total": 5 });
  assert.equal((await apprentice.acquireItems([talent], { free: true })).length, 0, "jogador não insere sem custo (configuração desligada)");
  game.settings.set("zero", "playersFreeInsert", true);
  assert.equal((await apprentice.acquireItems([talent], { free: true })).length, 1, "…a menos que a configuração permita");
  game.settings.set("zero", "playersFreeInsert", false); asGM(true);
}
// depois da criação: arma gratuita, talento continua custando, sucesso não pode ser comprado
{
  const done = make(); await done.update({ "system.details.created": true, "system.points.total": 25 });
  const w = (await done.acquireItems([weapon]))[0]; assert.ok(w); assert.equal(done.system.points.spent, 0, "edição: arma não custa pontos");
  await done.acquireItems([talent]); assert.equal(done.system.points.spent, 20, "edição: talento continua custando");
  assert.equal(await done.buyDuraSuccess("atletismo"), false, "edição: não compra sucesso");
  
  assert.equal(done.system.skillTree.duras.atletismo.successPoints, 0);
  assert.equal(await done.buyAttempt("deslocamento"), false, "edição: não compra tentativa");
  // reabrir criação: só o mestre
  asGM(false); assert.equal(await done.reopenCharacterCreation(), false); assert.equal(done.system.details.created, true, "jogador não reabre");
  const blocked = await done._preUpdate({ system: { details: { created: false } } }, {}, { id: "p", isGM: false });
  assert.equal(blocked, false, "a trava vale também no _preUpdate (servidor de dados), não só no botão");
  assert.notEqual(await done._preUpdate({ system: { details: { created: false } } }, {}, { id: "gm", isGM: true }), false, "mestre pode");
  assert.notEqual(await done._preUpdate({ system: { resources: {} } }, {}, { id: "p", isGM: false }), false, "outras edições não são bloqueadas");
  asGM(true); await done.reopenCharacterCreation(); assert.equal(done.system.details.created, false, "mestre reabre");
}

/* ---------- ataque / atividades ---------- */
{
  const a = make(); await a.update({ "system.details.created": true });
  const sword = (await a.createEmbeddedDocuments("Item", [{ name: "Espada", type: "weapon", system: { attackAttribute: "forca", activities: { ataque: { id: "ataque", type: "attack", name: "Golpe", activation: "action", target: { type: "creature", count: 1 }, attack: { skill: "acerto_armado", attribute: "item", bonus: 0 }, damage: { applies: "both", parts: { p0: { formula: "1d6 + @mod", type: "cortante", note: "", sort: 0 } } } } } } }]))[0];
  log.chat.length = 0; rollQueue.push(12, 4);
  const used = await a.useActivity(sword, "ataque");
  assert.ok(used?.pending?.attack, "ataque sem alvo é rolado (o alvo se escolhe depois)");
  const card = log.chat.at(-1).content;
  assert.ok(!card.includes("vs CD"), "cartão sem 'vs CD'");
  assert.match(card, /Confirmar acerto: Acerto Armado/, "botão para confirmar o acerto armado");
  assert.match(card, /Aplicar dano/, "botão para aplicar ao alvo selecionado");
  assert.ok(!/compare|precisa superar|acima da Evasão/i.test(card), "sem textos explicativos no chat");
  assert.equal(a.system.pendingAttacks.at(-1).kind, "attack");
  assert.equal(a.system.actions.action, 0, "a ativação 'ação' gasta a ação");
}
{
  const a = make(); await a.update({ "system.details.created": true });
  const spell = (await a.createEmbeddedDocuments("Item", [{ name: "Raio", type: "spell", system: { level: 1, essenceCost: 3, cost: 0, activities: { dano: { id: "dano", type: "damage", name: "Dano", target: { type: "creature" }, damage: { applies: "both", parts: { p0: { formula: "2", type: "fogo", note: "" } } } }, salva: { id: "salva", type: "save", name: "Salvaguarda", save: { dura: "forca_magica", dc: "10 + @mag + @conj", onSuccess: "half" }, damage: { applies: "both", parts: { p0: { formula: "8", type: "fogo", note: "" } } } } } } }]))[0];
  log.chat.length = 0;
  await a.useActivity(spell, "salva");
  assert.match(log.chat.at(-1).content, /CD <b>\d+<\/b>/, "salvaguarda mostra a CD");
  assert.match(log.chat.at(-1).content, /Confirmar uso: Força mágica/, "salvaguarda confirma a Força mágica");
  const withHeal = (await a.createEmbeddedDocuments("Item", [{ name: "Cura", type: "spell", system: { level: 1, essenceCost: 1, cost: 0, activities: { cura: { id: "cura", type: "heal", name: "Cura", target: { type: "creature" }, heal: { formula: "5" } } } } }]))[0];
  await a.useActivity(withHeal, "cura");
  assert.equal(a.system.pendingAttacks.at(-1).kind, "heal");
}
{
  // aplicar: ataque que erra, salvaguarda que passa pela metade, cura de ferida, efeito em aspecto
  const { performApplication } = await import("../scripts/documents/activities.mjs");
  const attacker = make(), target = make(); target.uuid = "Actor.t2"; attacker.uuid = "Actor.a2";
  await attacker.update({ "system.details.created": true }); await target.update({ "system.details.created": true, "system.resources.life.value": 30, "system.resources.stamina.value": 30 });
  const ac = target.system.defense.armorClass;
  const atk = (total, critical = false) => ({ id: "x", kind: "attack", itemName: "Arma", activityName: "Golpe", attackerName: "A", applied: [], attack: { total, critical }, damage: { applies: "both", parts: [{ formula: "5", total: 5, type: "cortante" }] } });
  let before = target.system.resources.stamina.value;
  await performApplication({ attacker, pending: atk(ac), target, decision: {} });
  assert.equal(target.system.resources.stamina.value, before, "acerto igual à CA erra");
  await performApplication({ attacker, pending: atk(ac, true), target, decision: {} });
  assert.equal(target.system.resources.stamina.value, before - 5, "crítico nunca erra: atinge ao menos a Stamina");
  const life = target.system.resources.life.value;
  await performApplication({ attacker, pending: atk(ac + 40), target, decision: {} });
  assert.equal(target.system.resources.life.value, life - 5, "acima da Evasão atinge também a Vida");
  const save = { id: "s", kind: "save", itemName: "M", activityName: "S", attackerName: "A", applied: [], save: { dc: 12, onSuccess: "half" }, damage: { applies: "life", parts: [{ formula: "8", total: 8, type: "fogo" }] } };
  const l2 = target.system.resources.life.value;
  await performApplication({ attacker, pending: save, target, decision: { save: "pass" } });
  assert.equal(target.system.resources.life.value, l2 - 4, "passou na salvaguarda: metade do dano");
  await performApplication({ attacker, pending: save, target, decision: { save: "fail" } });
  assert.equal(target.system.resources.life.value, l2 - 12, "falhou: dano inteiro");
  // cura de ferida escolhida + tratamento
  await target.addInjury({ amount: 10, source: "Teste", reduceLife: true });
  const lw = target.system.resources.life.value, wi = target.system.damageLog.length - 1;
  await performApplication({ attacker, pending: { id: "h", kind: "heal", itemName: "C", activityName: "Cura", attackerName: "A", applied: [], heal: { total: 6 } }, target, decision: { woundIndex: wi, treat: true, short: true } });
  assert.equal(target.system.resources.life.value, lw + 6); assert.equal(target.system.damageLog[wi].remaining, 4);
  assert.equal(target.system.damageLog[wi].treated, true); assert.equal(target.system.damageLog[wi].restBonus.short, true); assert.equal(target.system.damageLog[wi].restBonus.long, false);
  // efeito em aspecto
  await performApplication({ attacker, pending: { id: "e", kind: "effect", itemName: "V", activityName: "Veneno", attackerName: "A", applied: [], effects: [{ kind: "aspect", aspect: "veneno", mode: "increase", delta: 6, amount: 6 }] }, target, decision: {} });
  assert.equal(target.system.counters.veneno.value, 6);
}

/* ---------- aspectos: aviso + valor relativo + máximo ---------- */
{
  const a = make(); await a.update({ "system.details.created": true });
  log.chat.length = 0;
  await a.adjustCounter("veneno", 4);
  const msg = log.chat.find(m => /Aspecto ativado: Veneno/.test(m.content));
  assert.ok(msg, "aviso de aspecto ativado"); assert.ok(Array.isArray(msg.whisper) && msg.whisper.length, "sussurrado ao mestre e donos");
  assert.match(msg.content, /4 \/ 10/, "mostra valor numérico / máximo");
  log.chat.length = 0; await a.setCounterFromText("veneno", "+3");
  assert.equal(a.system.counters.veneno.value, 7, "+3 soma ao valor atual");
  await a.setCounterFromText("veneno", "-2"); assert.equal(a.system.counters.veneno.value, 5);
  await a.setCounterFromText("veneno", "7.5"); assert.equal(a.system.counters.veneno.value, 7.5, "sem sinal, define");
  assert.ok(log.chat.some(m => /mudou de estágio|Aspecto/.test(m.content)));
  await a.setCounterMax("veneno", "20");
  assert.equal(a.system.counterCards.find(c => c.key === "veneno").reference, 20);
  assert.equal(a.system.counters.veneno.maxOverride, 20, "o botão Máx grava o ajuste manual em campo separado");
  assert.equal(a.system.counterCards.find(c => c.key === "veneno").rank, 1, "7,5/20 = 37% → estágio 1");
  log.chat.length = 0; await a.setCounterFromText("veneno", "0");
  assert.ok(log.chat.some(m => /Aspecto desativado: Veneno/.test(m.content)), "aviso de aspecto desativado");
  assert.equal(await a.setCounterMax("sangue", "50"), false, "sangue segue em porcentagem");
}

/* ---------- ferimentos, favoritas, pontos ---------- */
{
  const a = make(); await a.update({ "system.details.created": true });
  const life = a.system.resources.life.value;
  await a.addInjury({ amount: 5, source: "Lobo", reason: "mordida", location: "braço" });
  assert.equal(a.system.damageLog.length, 1); assert.equal(a.system.resources.life.value, life - 5);
  await a.addInjury({ amount: 3, reduceLife: false, treated: true });
  assert.equal(a.system.resources.life.value, life - 5, "sem reduzir a vida"); assert.equal(a.system.damageLog.at(-1).treated, true);
  assert.equal(await a.removeInjury(0), true); assert.equal(a.system.damageLog.length, 1);
  assert.equal(await a.toggleFavorite("percepcao"), true); assert.deepEqual(a.system.favorites, ["percepcao"]);
  assert.equal(await a.toggleFavorite("percepcao"), false); assert.deepEqual(a.system.favorites, []);
  asGM(false); assert.equal(await a.grantPoints(10), false, "jogador não concede pontos");
  asGM(true); const total = a.system.points.total; await a.grantPoints(15, "sessão");
  assert.equal(a.system.points.total, total + 15); assert.ok(log.chat.some(m => /Pontos concedidos/.test(m.content) && m.whisper?.length));
  await a.grantPoints(-5); assert.equal(a.system.points.total, total + 10);
}

/* ---------- turno do combate ---------- */
{
  const a = make(); a.id = "A1"; a.uuid = "Actor.A1"; await a.update({ "system.details.created": true });
  assert.equal(a.combatInfo(), null, "sem combate");
  const state = { round: 2, started: true, combatants: [{ id: "c1", actorId: "A1", initiative: 14 }, { id: "c2", actorId: "B", initiative: 9 }] };
  let advanced = 0;
  game.combat = { id: "k", get round() { return state.round; }, started: true, combatants: { find: fn => state.combatants.find(fn) }, get combatant() { return state.current; }, nextTurn: async () => { advanced++; state.current = state.combatants[1]; } };
  state.current = state.combatants[0];
  assert.deepEqual([a.combatInfo().inCombat, a.combatInfo().isMyTurn, a.combatInfo().round, a.combatInfo().initiative], [true, true, 2, 14]);
  assert.equal(await a.endCombatTurn(), true); assert.equal(advanced, 1);
  assert.equal(a.combatInfo().isMyTurn, false); assert.equal(await a.endCombatTurn(), false, "só encerra no próprio turno");
  game.combat = null;
}

console.log("v0.7 ok");
