/** Sobrecarga, especializações, melhorias, descrições, talentos, mensagens só para mestre, modos de rolagem e confirmação de acerto. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { installFoundry, log, rollQueue, defaultsFromSchema, StubDocument } from "./foundry-stub.mjs";
import { renderTemplate } from "./hbs-lite.mjs";
import { planItemImport } from "../scripts/import/zero-import.mjs";
import { GRIMORIO_SEED } from "../scripts/data/grimorio-seed.mjs";
import { officialPayload } from "../scripts/import/official-items.mjs";
import { plainToHtml, stripUpgradeText } from "../scripts/import/grimorio.mjs";
import { overloadView } from "../scripts/sheets/helpers.mjs";
import { SPELL_COSTS } from "../scripts/data/zero-data.mjs";
import { overloadExhaustion } from "../scripts/rules/zero-rules.mjs";
import { activityLocked } from "../scripts/rules/activities.mjs";

installFoundry();
await import("../scripts/zero.mjs");
for (const fn of log.hooks.init) fn();
const { ZeroActor } = await import("../scripts/documents/actor.mjs");
const { ZeroActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
const { ZeroItemSheet } = await import("../scripts/sheets/item-sheet.mjs");
const { activitiesOf } = await import("../scripts/documents/activities.mjs");
const { GM_ONLY_TITLES, chat, applyRollMode, activateChatListeners } = await import("../scripts/chat/chat.mjs");
const { askAdvantages } = await import("../scripts/apps/dialogs.mjs");
const Character = CONFIG.Actor.dataModels.character;
const clone = value => JSON.parse(JSON.stringify(value));
const template = name => fs.readFileSync(new URL(`../templates/${name}`, import.meta.url), "utf8");
const plan = planItemImport(officialPayload(GRIMORIO_SEED), []);
const byName = name => plan.creates.find(item => item.name === name);
const newActor = async () => {
  const actor = new ZeroActor({ name: "T", type: "character", system: defaultsFromSchema(Character.defineSchema()) });
  actor.prepareDerivedData();
  await actor.update({ "system.details.created": true, "system.attributes.inteligencia.value": 30, "system.details.castingAttribute": "inteligencia", "system.magic.essence.value": 150, "system.resources.stamina.value": 50 });
  return actor;
};
const give = async (actor, data) => (await actor.createEmbeddedDocuments("Item", [clone(data)]))[0];
const refresh = actor => { actor.system = clone(actor._source.system); actor.prepareDerivedData(); return actor; };
const spell = (level, extra = {}) => ({ name: `Magia ${level}`, type: "spell", system: { level, cost: 0, learned: true, essenceCost: 1, activities: {}, ...extra } });

/* ---------- sobrecarga ---------- */
{
  const gain = [0, 1, 2, 3, 4, 6, 9, 13, 18, 24];
  assert.deepEqual(Object.keys(SPELL_COSTS).map(level => SPELL_COSTS[level].overload), gain.slice(1), "sobrecarga por nível 1–9: 1, 2, 3, 4, 6, 9, 13, 18, 24");
  assert.deepEqual(Object.keys(SPELL_COSTS).map(level => SPELL_COSTS[level].threshold).reverse(), [17, 23, 28, 32, 35, 37, 38, 39, 40], "limiares dos níveis 9 a 1");
  for (let level = 1; level <= 9; level++) {
    const a = await newActor();
    await a.update({ "system.magic.overload": 0 });
    const item = await give(a, spell(level));
    await a.castZeroSpell(item); assert.equal(a._source.system.magic.overload, gain[level], `nível ${level} gera ${gain[level]}`);
  }
  const a = await newActor();
  await a.update({ "system.magic.overload": 50, "system.resources.exhaustion.value": 0 });
  await a.castZeroSpell(await give(a, spell(0, { essenceCost: 0 })));
  assert.equal(a._source.system.magic.overload, 50, "magia fundamental (nível 0) não gera sobrecarga"); assert.equal(a._source.system.resources.exhaustion.value, 0, "…nem exaustão");
  // exaustão: usa a sobrecarga total já com a da própria magia
  assert.equal(overloadExhaustion(34, 9, SPELL_COSTS), 4, "34 alcança 17, 23, 28 e 32 (níveis 9, 8, 7 e 6)");
  const b = await newActor(); await b.update({ "system.magic.overload": 10, "system.resources.exhaustion.value": 0 });
  await b.castZeroSpell(await give(b, spell(9)));
  assert.equal(b._source.system.magic.overload, 34); assert.equal(b._source.system.resources.exhaustion.value, 4, "10 + 24 = 34 pontos: +4 de exaustão");
  const c = await newActor(); await c.update({ "system.magic.overload": 10, "system.resources.exhaustion.value": 0 });
  await c.castZeroSpell(await give(c, spell(1))); assert.equal(c._source.system.resources.exhaustion.value, 0, "nível 1 só exaure em 40");
  // barra invertida: sem máximo, cheia em 40+, marcas contadas da direita
  assert.equal(overloadView(55).pct, 100); assert.equal(overloadView(55).value, 55, "o valor real passa de 40");
  assert.deepEqual(overloadView(0).marks.map(mark => mark.left), [57.5, 42.5, 30, 20, 12.5, 7.5, 5, 2.5, 0], "marcas medidas da direita (barra invertida)");
  const css = fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8");
  assert.ok(/zero-bar\.overload \.zero-bar-track \{ display: flex; justify-content: flex-end/.test(css), "a barra de sobrecarga enche da direita para a esquerda");
}

/* ---------- dura-mater: nível único e especializações ---------- */
{
  const a = await newActor();
  const sword = await give(a, byName("Arma Grande"));
  assert.equal(sword._source.system.activities.ataque.attack.spec, "Arma Grande", "a arma usa a própria especialização de Acerto Armado");
  assert.equal(byName("Arma De Fogo Média").system.activities.disparo.attack.spec, "Arma de Fogo Média");
  assert.equal(byName("Disparo Mecânico").system.activities.disparo.attack.spec, "Disparo Mecânico");
  await a.update({ "system.skillTree.duras.acerto_armado.specs": { "Arma Grande": 3, "Arma Curta": 1 }, "system.skillTree.duras.acerto_armado.level": 0 });
  const sheet = new ZeroActorSheet({ document: a });
  const render = async () => renderTemplate(template("actor/sheet.hbs"), await sheet._prepareContext({})).html;
  let html = await render();
  assert.ok(html.includes("Arma Grande") && !html.includes("Arma de Arremesso") && !html.includes("Disparo Mecânico"), "a ficha lista só as especializações que o personagem tem");
  assert.ok(!/Nível geral|>Total </.test(html), "não existe 'nível geral' separado do nível da dura-mater");
  await sheet.op_toggleEdit(); html = await render();
  assert.ok(html.includes('specs.Arma de Arremesso') || html.includes("Arma de Arremesso"), "no modo de edição aparecem todas (para ajustar)");
  // usar a arma: nenhuma pergunta de especialização; soma só a dela (3), não a soma (4)
  const dialogs = []; foundry.applications.api.DialogV2.wait = async options => { dialogs.push(options.content); return { key: "roll", data: { get: key => ({ adv: "0", dis: "0" })[key] ?? null } }; };
  const levels = []; const real = a.rollDura.bind(a); a.rollDura = async (id, options) => { const result = await real(id, options); levels.push(result.parts.find(part => part.label === "nível").value); return result; };
  rollQueue.length = 0; await a.useActivity(sword, "ataque");
  assert.deepEqual(levels, [3], "Arma Grande soma só o nível de Arma Grande (3)");
  const talk = []; foundry.applications.api.DialogV2.wait = async options => { talk.push(options.content); return { key: "roll", data: { get: key => ({ adv: "0", dis: "0" })[key] ?? null } }; };
  await sheet.op_useItem({ dataset: { itemId: sword.id }, closest: () => null });
  assert.ok(talk.every(content => !content.includes('name="spec"')), "o uso não pergunta o nome da especialização");
  // ao evoluir aparecem todas as especializações existentes
  const seen = []; foundry.applications.api.DialogV2.wait = async options => { seen.push(options.content); return null; };
  await sheet.op_upgradeDura({ dataset: { id: "acerto_armado" } });
  assert.ok(["Arma Curta", "Arma Média", "Arma Grande", "Arma de Arremesso", "Disparo Manual", "Disparo Mecânico", "Arma de Fogo Curta", "Arma de Fogo Média", "Arma de Fogo de Precisão", "Catalizador"].every(name => seen[0].includes(name)), "ao evoluir, todas as especializações do Acerto Armado");
  foundry.applications.api.DialogV2.wait = async () => null; a.rollDura = real;
  // na configuração da arma, a especialização é um select com todas
  const itemHtml = renderTemplate(template("item/sheet.hbs"), await new ZeroItemSheet({ document: sword })._prepareContext({})).html;
  assert.ok(/attack\.spec"[\s\S]*?<option value="Arma Grande" selected>/.test(itemHtml) && itemHtml.includes('value="Disparo Manual"'), "select de especialização nas configurações da atividade");
}

/* ---------- melhorias liberam atividades ---------- */
{
  const a = await newActor();
  const activity = (id, extra = {}) => ({ id, type: "utility", name: id, sort: 0, activation: "", target: { type: "self", count: 1 }, cost: { resource: "none", mode: "item", amount: 0 }, ...extra });
  const talent = await give(a, { name: "Talento", type: "talent", system: { cost: 0, learned: true, upgrades: [{ name: "Up1", description: "", cost: 2, requirements: "" }, { name: "Up2", description: "", cost: 3, requirements: "" }], upgradesBought: [], activities: { base: activity("base"), extra: activity("extra", { upgrade: "0" }), outra: activity("outra", { upgrade: 1 }) } } });
  assert.equal(activityLocked(talent.system, talent.system.activities.extra), true); assert.equal(activityLocked(talent.system, talent.system.activities.base), false);
  assert.deepEqual(activitiesOf(talent).map(entry => entry.id), ["base"], "sem comprar a melhoria, só a atividade base");
  log.warn.length = 0; assert.equal(await a.useActivity(talent, "extra"), false); assert.match(log.warn.at(-1), /libere antes a melhoria/);
  await talent.update({ "system.upgradesBought": [0] });
  assert.deepEqual(activitiesOf(talent).map(entry => entry.id), ["base", "extra"], "comprada a melhoria 1, a atividade dela aparece");
  assert.ok(await a.useActivity(talent, "extra")); assert.equal(await a.useActivity(talent, "outra"), false);
  assert.equal(activitiesOf(talent, { all: true }).length, 3);
  const sheet = new ZeroActorSheet({ document: a }); refresh(a);
  const ctx = await sheet._prepareContext({}); const row = ctx.talents?.find?.(entry => entry.id === talent.id) ?? Object.values(ctx).flat?.().find?.(entry => entry?.id === talent.id);
  assert.deepEqual(row?.upgrades?.map(upgrade => upgrade.unlocks), [["extra"], ["outra"]], "cada melhoria mostra o que libera");
  const itemHtml = renderTemplate(template("item/sheet.hbs"), await new ZeroItemSheet({ document: talent })._prepareContext({})).html;
  assert.ok(/activities\.extra\.upgrade"[\s\S]*?<option value="0" selected>Melhoria: Up1/.test(itemHtml), "a atividade escolhe a melhoria que a libera");
}

/* ---------- descrições: nada de Markdown, melhorias fora do texto ---------- */
{
  assert.equal(plainToHtml("Um **forte** e *leve*.\nOutra."), "<p>Um <strong>forte</strong> e <em>leve</em>.<br>Outra.</p>");
  assert.equal(plainToHtml("| A | B |\n|---|---|\n| 1 | **2** |"), '<table class="zero-table"><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><strong>2</strong></td></tr></tbody></table>');
  assert.equal(plainToHtml("- a\n- b"), "<ul><li>a</li><li>b</li></ul>"); assert.equal(plainToHtml("1. a\n2. b"), "<ol><li>a</li><li>b</li></ol>"); assert.equal(plainToHtml("## Título"), "<h4>Título</h4>");
  assert.equal(plainToHtml("<p>x</p>"), "<p>x</p>", "HTML já pronto passa como está"); assert.ok(plainToHtml("<script>x</script>").includes("&lt;script&gt;"), "tags desconhecidas são escapadas");
  assert.ok(plainToHtml("a < b & c").includes("a &lt; b &amp; c"), "texto é escapado");
  assert.equal(stripUpgradeText("Intro.\n\nAinda Mais: Pode aplicar +2 marcas em si mesmo.\n\nFim.", [{ nome: "Ainda Mais", descricao: "Pode aplicar +2 marcas em si mesmo." }]), "Intro.\n\nFim.", "a melhoria repetida sai da descrição");
  assert.equal(stripUpgradeText("Texto livre.", [{ nome: "X", descricao: "curto" }]), "Texto livre.", "descrições curtas não são mexidas");
  const talvez = byName("Talvez Assim");
  assert.ok(!talvez.system.description.includes("Pode aplicar +2 marcas em si mesmo"), "Talvez Assim: a melhoria não está mais na descrição");
  assert.ok(talvez.system.upgrades.some(upgrade => upgrade.name === "Ainda Mais"), "…e continua na lista de melhorias");
  const gun = byName("Arma De Fogo Curta");
  assert.ok(gun.system.description.includes("<table"), "as tabelas das armas de fogo viraram tabelas HTML");
  for (const item of plan.creates) {
    const text = [item.system.description, ...(item.system.upgrades ?? []).map(upgrade => upgrade.description)].join(" ");
    assert.ok(!/\*\*|^\s*#{1,6}\s|\|\s*-{3}/m.test(text.replace(/<[^>]+>/g, "\n")), `${item.name}: sobrou Markdown`);
  }
}

/* ---------- talentos com atividades e reabastecimento no descanso ---------- */
{
  const withActivity = plan.creates.filter(item => item.type === "talent" && Object.keys(item.system.activities ?? {}).length);
  assert.ok(withActivity.length >= 20, `talentos com atividade: ${withActivity.length}`);
  const resting = withActivity.find(item => item.system.activities.usar.consumable?.rest === "long");
  const shortRest = withActivity.find(item => item.system.activities.usar.consumable?.rest === "short");
  assert.ok(resting && shortRest, "há talentos de descanso longo e curto");
  assert.deepEqual([resting.system.activities.usar.consumable.value, resting.system.activities.usar.consumable.max], [1, 1]);
  const a = await newActor();
  const longTalent = await give(a, { ...resting, system: { ...resting.system, learned: true, cost: 0 } }), shortTalent = await give(a, { ...shortRest, system: { ...shortRest.system, learned: true, cost: 0 } });
  await a.useActivity(longTalent, "usar"); await a.useActivity(shortTalent, "usar");
  assert.equal(longTalent._source.system.activities.usar.consumable.value, 0, "uso gasta a carga");
  log.warn.length = 0; assert.equal(await a.useActivity(longTalent, "usar"), false); assert.match(log.warn.at(-1), /Sem carga/, "uma vez por descanso");
  await a.restInjuries({ long: false });
  assert.deepEqual([longTalent._source.system.activities.usar.consumable.value, shortTalent._source.system.activities.usar.consumable.value], [0, 1], "descanso curto reabastece só os de descanso curto");
  await a.restInjuries({ long: true });
  assert.equal(longTalent._source.system.activities.usar.consumable.value, 1, "descanso longo reabastece o resto");
  assert.ok(log.chat.at(-1).content.includes("Reabastecido"), "o cartão do descanso lista o que voltou");
}

/* ---------- mensagens só para mestres ---------- */
{
  for (const title of ["Criação concluída", "Sucesso confirmado", "Marca renovada", "Condição aplicada", "Recuperação de essência", "Item: evolução", "Item: aprendida", "Item: treino"]) assert.ok(GM_ONLY_TITLES.test(title), `${title}: só mestre`);
  for (const title of ["Teste de Força", "Orbe de Fogo", "Descanso longo", "Arma: Ataque", "Morte"]) assert.ok(!GM_ONLY_TITLES.test(title), `${title}: público`);
  const a = await newActor();
  log.chat.length = 0;
  await a.addMark({ name: "Marca X", uses: 2 });
  assert.deepEqual(log.chat.at(-1).whisper, ["gm"], "mudança de status/marcas: só o mestre vê");
  await a.setCondition("cego", true); assert.deepEqual(log.chat.at(-1).whisper, ["gm"], "condições também");
  rollQueue.length = 0; await a.rollAttribute("forca"); assert.equal(log.chat.at(-1).whisper, undefined, "a rolagem em si é pública");
  await a.update({ "system.skillTree.duras.atletismo.level": 1, "system.skillTree.duras.atletismo.successPoints": 1, "system.skillTree.aracnoids.capacidades_fisicas.attempts": 1 });
  rollQueue.length = 0; rollQueue.push(10, 10); await a.upgradeDura("atletismo", { spec: "Corrida" });
  assert.ok(log.chat.some(message => message.whisper?.includes("gm") && /evolução/i.test(message.content)), "evolução de perícia: só mestre");
  chat(a, "Qualquer", "<p>x</p>", { gmOnly: true }); assert.deepEqual(log.chat.at(-1).whisper, ["gm"]);
}

/* ---------- rolagens privadas e cegas ---------- */
{
  const a = await newActor();
  const modeOf = async mode => { log.chat.length = 0; rollQueue.length = 0; await a.rollAttribute("forca", { rollMode: mode }); return log.chat.at(-1); };
  assert.equal((await modeOf("publicroll")).whisper, undefined); 
  const priv = await modeOf("gmroll"); assert.ok(priv.whisper.includes("gm") && !priv.blind, "privada: o mestre vê");
  const blind = await modeOf("blindroll"); assert.deepEqual(blind.whisper, ["gm"]); assert.equal(blind.blind, true, "cega: só o mestre, e o jogador não vê o resultado");
  const self = await modeOf("selfroll"); assert.deepEqual(self.whisper, ["gm"], "só para mim");
  assert.deepEqual(applyRollMode({}, "publicroll"), {});
  // o diálogo oferece o modo e devolve a escolha (padrão: o do chat do Foundry)
  const contents = []; foundry.applications.api.DialogV2.wait = async options => { contents.push(options.content); return { key: "roll", data: { get: key => ({ adv: "0", dis: "0", rollMode: "blindroll" })[key] ?? null } }; };
  const asked = await askAdvantages("Teste");
  assert.ok(contents[0].includes('name="rollMode"') && contents[0].includes("Cega") && contents[0].includes("Privada"), "diálogo com modo da rolagem");
  assert.equal(asked.rollMode, "blindroll");
  const sheet = new ZeroActorSheet({ document: a });
  log.chat.length = 0; rollQueue.length = 0; await sheet.op_rollAttribute({ dataset: { attribute: "forca", label: "Força" } });
  assert.equal(log.chat.at(-1).blind, true, "a ficha repassa o modo escolhido");
  // ataques e magias seguem o modo
  const sword = await give(a, byName("Arma Curta")); rollQueue.length = 0; log.chat.length = 0;
  await a.useActivity(sword, "ataque", { rollMode: "gmroll" }); assert.ok(log.chat.at(-1).whisper.includes("gm"), "ataque privado");
  foundry.applications.api.DialogV2.wait = async () => null;
}

/* ---------- confirmar acerto/sucesso: só mestre ---------- */
{
  const a = await newActor();
  await a.update({ "system.skillTree.duras.atletismo.level": 1 });
  rollQueue.length = 0; log.chat.length = 0; rollQueue.push(15);
  const tested = await a.rollDura("atletismo", { postToChat: true });
  const card = log.chat.at(-1).content;
  assert.ok(card.includes('data-gm-only="true"') && card.includes("Confirmar sucesso"), "o botão de confirmar vem marcado como de mestre");
  assert.ok(/zero-test|<b>\d+<\/b>|total/i.test(card), "o valor continua no cartão");
  // jogador: o botão some; o handler recusa; o método recusa
  const removed = [];
  const root = Object.assign(new (globalThis.HTMLElement ??= class HTMLElement {})(), { querySelectorAll: selector => selector === "[data-gm-only]" ? [{ remove: () => removed.push(1) }] : [] });
  game.user.isGM = false;
  activateChatListeners({}, root); assert.equal(removed.length, 1, "para jogadores o botão é removido");
  log.warn.length = 0; assert.equal(await a.confirmDuraSuccess(tested.confirmationId), false); assert.match(log.warn.at(-1), /Somente o mestre/, "e o jogador não consegue confirmar");
  game.user.isGM = true; removed.length = 0; activateChatListeners({}, root); assert.equal(removed.length, 0, "mestre mantém o botão");
  assert.equal(await a.confirmDuraSuccess(tested.confirmationId), true, "o mestre confirma");
  assert.ok(log.chat.at(-1).whisper.includes("gm"), "a notificação da confirmação é só para mestres");
  assert.equal(await a.confirmDuraSuccess(tested.confirmationId), false, "e só uma vez");
  // ataque: valor e dano continuam para o jogador
  const sword = await give(a, byName("Arma Curta")); rollQueue.length = 0; log.chat.length = 0;
  await a.useActivity(sword, "ataque");
  const attackCard = log.chat.at(-1).content;
  assert.ok(attackCard.includes('data-gm-only="true"') && attackCard.includes("data-zero-apply") && /Dano|dano/.test(attackCard), "ataque: confirmar é do mestre; aplicar dano e o valor ficam para todos");
}

/* ---------- interface responsiva ---------- */
{
  const css = fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8");
  for (const query of ["(min-width: 1100px)", "(max-width: 760px)", "(max-width: 480px)", "(pointer: coarse)"]) assert.ok(css.includes(`@media ${query}`), `regras para ${query}`);
  assert.ok(/zero-tabs \{ position: sticky/.test(css), "abas fixas ao rolar");
  // chaves balanceadas: o CSS não tem bloco aberto
  assert.equal((css.match(/\{/g) ?? []).length, (css.match(/\}/g) ?? []).length, "CSS com chaves balanceadas");
}

console.log("ux: tudo ok");
