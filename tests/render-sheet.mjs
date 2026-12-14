import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { buildSample } from "./sample.mjs";
import { renderTemplate } from "./hbs-lite.mjs";
/** Os previews só vão para `.preview` com `npm run preview` (--preview); nos testes ficam em uma pasta temporária. */
const PREVIEW_DIR = process.argv.includes("--preview") ? fileURLToPath(new URL("../.preview/", import.meta.url)) : path.join(os.tmpdir(), "zero-preview");
const previewFile = name => path.join(PREVIEW_DIR, name);
fs.mkdirSync(PREVIEW_DIR, { recursive: true });
const { actor } = await buildSample();
const { ZeroActorSheet } = await import("../scripts/sheets/actor-sheet.mjs");
const { ZeroItemSheet } = await import("../scripts/sheets/item-sheet.mjs");

const sheet = new ZeroActorSheet({ document: actor });
const context = await sheet._prepareContext({});
const template = fs.readFileSync(new URL("../templates/actor/sheet.hbs", import.meta.url), "utf8");
const { html, undefinedPaths } = renderTemplate(template, context);
console.log("ficha renderizada:", html.length, "bytes");
assert.ok(!html.includes("Ficha criada"), "não mostrar a mensagem de ficha criada");
// edição desligada (padrão da ficha pronta): jogar vale, alterar a estrutura não
const hasOp = (markup, op) => markup.includes(`data-op="${op}"`);
for (const op of ["rollDura", "castSpell", "attack", "rest", "toggleFavorite", "generateAttempts"]) assert.ok(hasOp(html, op), `jogo: falta ${op}`);
for (const op of ["learnDura", "upgradeDura", "deleteItem", "addInjury", "counterSet", "buyAttempt"]) assert.ok(!hasOp(html, op), `edição vazou na ficha travada: ${op}`);
assert.ok(!html.includes('data-op="toggleRaceChoice"'), "qualidades de raça travadas fora da criação");
await sheet.op_toggleEdit();
const unlocked = renderTemplate(template, await sheet._prepareContext({})).html;
for (const op of ["learnDura", "deleteItem", "addInjury", "counterSet"]) assert.ok(hasOp(unlocked, op), `edição ligada: falta ${op}`);
await sheet.op_toggleEdit();
assert.ok(html.includes("zero-edit-toggle") && html.includes("Movimento"), "interruptor de edição e movimento no cabeçalho");
console.log("modo de edição: travada/destravada OK");
const ignorable = new Set(["../editable", "combat.isMyTurn", "movement.note"]);
// edição desligada (padrão da ficha pronta): jogar vale, alterar a estrutura não
const has = (markup, op) => markup.includes(`data-op="${op}"`);
for (const op of ["rollDura", "castSpell", "attack", "rest", "toggleFavorite", "generateAttempts"]) if (!has(html, op)) { console.log("FALTA (jogo):", op); process.exitCode = 1; }
for (const op of ["learnDura", "upgradeDura", "deleteItem", "addInjury", "counterSet", "toggleRaceChoice", "buyAttempt"]) if (has(html, op)) { console.log("VAZOU (edição):", op); process.exitCode = 1; }
await sheet.op_toggleEdit();
const unlockedHtml = renderTemplate(template, await sheet._prepareContext({})).html;
for (const op of ["learnDura", "deleteItem", "addInjury", "counterSet"]) if (!has(unlockedHtml, op)) { console.log("FALTA (edição ligada):", op); process.exitCode = 1; }
await sheet.op_toggleEdit();
console.log("modo de edição:", process.exitCode ? "FALHOU" : "ficha travada/destravada OK");
const real = [...undefinedPaths].filter(([path]) => !ignorable.has(path));
console.log("caminhos indefinidos no template da ficha:", real.length ? real.map(([p, c]) => `${p} (${c}x)`).join(", ") : "nenhum");

// ficha EM CRIAÇÃO (a guiada com os passos só aparece nesse estado)
{
  const fresh = new (actor.constructor)({ name: "Em criação", type: "character", system: JSON.parse(JSON.stringify(actor._source.system)) });
  fresh.prepareDerivedData();
  await fresh.update({ "system.details.created": false, "system.details.race": "ayaa" });
  const freshSheet = new ZeroActorSheet({ document: fresh });
  const freshContext = await freshSheet._prepareContext({});
  const out = renderTemplate(template, freshContext);
  const bad = [...out.undefinedPaths].filter(([path]) => !["../editable", "combat.isMyTurn", "movement.note"].includes(path));
  console.log("ficha em criação:", out.html.includes("zero-steps") ? "passos presentes" : "PASSOS AUSENTES", "| qualidades de raça:", out.html.includes("zero-race-choices") ? "presentes" : "AUSENTES", "| indefinidos:", bad.map(([p]) => p).join(", ") || "nenhum");
  if (!out.html.includes("zero-steps") || !out.html.includes("zero-race-choices") || bad.length) process.exitCode = 1;
  fs.writeFileSync(previewFile("creating.html"), `<!doctype html><meta charset=utf-8><style>${fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8")}body{margin:10px;background:#2b2b2b}.window{width:960px;height:900px;display:flex;flex-direction:column}.window-content{flex:1;min-height:0}</style><div class="window zero sheet actor-sheet"><div class="window-content">${out.html}</div></div>`);
}

// ---- modo de edição: travada esconde alterações estruturais, mas mantém jogar ----
{
  const locked = renderTemplate(template, await sheet._prepareContext({})).html;
  assert.ok(locked.includes('data-op="rollDura"') && locked.includes('data-op="attack"') && locked.includes('data-op="castSpell"'), "travada: dá para jogar (testar, atacar, conjurar)");
  assert.ok(locked.includes('data-op="toggleEdit"'), "há o interruptor do modo de edição");
  for (const op of ["upgradeDura", "deleteItem", "learnItem", "addInjury", "generateAttempts-x", "counterSet", "buyDura"]) assert.ok(!locked.includes(`data-op="${op}"`), `travada: sem ${op}`);
  assert.ok(locked.includes('data-op="generateAttempts"'), "gerar tentativas é jogo (aparece mesmo travada)");
  await sheet.op_toggleEdit();
  const open = renderTemplate(template, await sheet._prepareContext({})).html;
  assert.ok(open.includes('data-op="upgradeDura"') && open.includes('data-op="deleteItem"') && open.includes('data-op="counterSet"'), "edição ligada: alterações liberadas");
  assert.ok(open.includes('data-spec="Visual"'), "especialização com botão próprio de evoluir");
  assert.ok(/name="system\.skillTree\.duras\.percepcao\.specs\.Visual" value="2"/.test(open) && !/Total <b>/.test(open), "especialização editável mostra o nível próprio (sem um 'nível geral' separado)");
  assert.ok(!open.includes('name="system.skillTree.duras.percepcao.level"'), "dura-mater com especialização não tem nível geral editável");
  assert.ok(locked.includes('data-op="duraMenu"'), "o nome da dura-mater abre o menu");
  assert.ok(open.includes("Tentativas 2"), "tentativas aparecem na aracnoide");
  assert.ok(/<details class="zero-pia" open data-zero-open="pia-/.test(open), "pia-maters abrem por padrão e têm chave para guardar o estado");
  assert.ok(!open.includes("Canalizador"), "não há campo Canalizador na ficha");
  await sheet.op_toggleEdit();
}

// ---- criatura ----
{
  const { ZeroCreatureSheet } = await import("../scripts/sheets/creature-sheet.mjs");
  const creature = new (actor.constructor)({ name: "Lobo Cinzento", type: "creature", system: JSON.parse(JSON.stringify((await import("./foundry-stub.mjs")).defaultsFromSchema(CONFIG.Actor.dataModels.creature.defineSchema()))) });
  creature.prepareDerivedData();
  await creature.update({ "system.manual.lifeMax": 32, "system.manual.staminaMax": 20, "system.manual.armorClass": 13, "system.manual.evasion": 15, "system.manual.movement": 40, "system.skillTree.duras.atletismo.level": 2, "system.details.creatureType": "Fera", "system.details.size": "Média" });
  const cs = new ZeroCreatureSheet({ document: creature });
  const cTemplate = fs.readFileSync(new URL("../templates/actor/creature.hbs", import.meta.url), "utf8");
  const out = renderTemplate(cTemplate, await cs._prepareContext({}));
  const bad = [...out.undefinedPaths].filter(([path]) => !["../editable", "combat.isMyTurn", "movement.note"].includes(path));
  console.log("ficha de criatura:", out.html.length, "bytes | indefinidos:", bad.map(([p]) => p).join(", ") || "nenhum");
  assert.equal(bad.length, 0);
  for (const gone of ["zero-steps", "Conceder pontos", "Criação guiada", "Talentos", "Ferimentos", "Divindade", "Subclasse", "data-op=\"grantPoints\"", "Perícias favoritas"]) assert.ok(!out.html.includes(gone), `criatura sem: ${gone}`);
  assert.ok(out.html.includes("Atletismo") && out.html.includes('data-op="rollDura"'), "criatura mostra e rola as perícias que tem");
  assert.ok(/name="system.manual.lifeMax"[^>]*disabled/.test(out.html), "travada: valores desabilitados");
  await cs.op_toggleEdit();
  const editing = renderTemplate(cTemplate, await cs._prepareContext({})).html;
  assert.ok(!/name="system.manual.lifeMax"[^>]*disabled/.test(editing) && editing.includes("data-zero-add-skill"), "edição ligada: valores e perícias editáveis");
  fs.writeFileSync(previewFile("creature.html"), `<!doctype html><meta charset=utf-8><style>${fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8")}body{margin:10px;background:#2b2b2b}.window{width:820px;height:760px;display:flex;flex-direction:column}.window-content{flex:1;min-height:0}</style><div class="window zero sheet actor-sheet creature-sheet"><div class="window-content">${editing}</div></div>`);
}

const item = actor.items.contents.find(i => i.type === "spell");
const itemSheet = new ZeroItemSheet({ document: item });
const itemContext = await itemSheet._prepareContext({});
const itemTemplate = fs.readFileSync(new URL("../templates/item/sheet.hbs", import.meta.url), "utf8");
const itemOut = renderTemplate(itemTemplate, itemContext);
for (const type of ["weapon", "spell", "equipment", "talent"]) {
  const doc = actor.items.contents.find(i => i.type === type && Object.keys(i.system.activities ?? {}).length) ?? actor.items.contents.find(i => i.type === type);
  const view = renderTemplate(itemTemplate, await new ZeroItemSheet({ document: doc })._prepareContext({}));
  // campos "system.*" são opcionais por tipo de item (ex.: arma não tem nível); só nos importam os do contexto das atividades
  const missing = [...view.undefinedPaths.keys()].filter(path => !["description", "attack.bonus"].includes(path) && !path.startsWith("system."));
  assert.equal(missing.length, 0, `item ${type}: caminhos indefinidos ${missing.join(", ")}`);
  if (Object.keys(doc.system.activities ?? {}).length) assert.ok(view.html.includes("system.activities.") && view.html.includes('name="system.activities.'), `item ${type} mostra campos das atividades`);
  if (type === "weapon") assert.ok(view.html.includes(".damage.parts.p0.type") && view.html.includes("Cortante") || view.html.includes("Contundente") || view.html.includes("Sem tipo"), "tipo de dano em caixa de seleção");
  assert.ok(!view.html.includes("JSON") || type === "talent" || type === "spell", "atividades sem JSON");
}
{
  const damageTypeDoc = new (actor.constructor)({ name: "Sônico", type: "damagetype", system: { identifier: "sonico", physical: false, color: "#fff", description: "", tags: [], activities: {} } });
  const out = renderTemplate(itemTemplate, await new ZeroItemSheet({ document: Object.assign(damageTypeDoc, { type: "damagetype" }) })._prepareContext({}));
  assert.ok(out.html.includes("system.identifier") && out.html.includes("Dano físico"), "item Tipo de dano tem identificador e flag físico");
}
console.log("ficha de item renderizada:", itemOut.html.length, "bytes; indefinidos:", [...itemOut.undefinedPaths.keys()].join(", ") || "nenhum");

const css = fs.readFileSync(new URL("../styles/zero.css", import.meta.url), "utf8");
const page = (body, cls, extra = "") => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"><style>
body{margin:0;background:#2b2b2b;font:14px "Segoe UI",system-ui,sans-serif} .window{width:${cls === "item" ? 640 : 960}px;height:${cls === "item" ? 720 : 820}px;margin:10px;border-radius:8px;overflow:hidden;display:flex;flex-direction:column}
.window-content{flex:1;min-height:0} input,select,textarea,button{font:inherit} button{padding:2px 8px} h2,h3{font-family:inherit}
${css}${extra}</style></head><body><div class="window zero sheet ${cls}-sheet"><div class="window-content">${body}</div></div></body></html>`;
fs.writeFileSync(previewFile("actor.html"), page(html, "actor"));
fs.writeFileSync(previewFile("item.html"), page(itemOut.html, "item"));
console.log("preview salvo em", PREVIEW_DIR);
