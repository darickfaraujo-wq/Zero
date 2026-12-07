/** Monta um personagem de exemplo (com o grimório real importado) no mini-Foundry. */
import fs from "node:fs";
import { installFoundry, rollQueue, defaultsFromSchema } from "./foundry-stub.mjs";
import { mergeDefaults } from "../scripts/util.mjs";

export async function buildSample() {
  installFoundry();
  await import("../scripts/zero.mjs");
  for (const fn of (await import("./foundry-stub.mjs")).log.hooks.init) fn();
  const { ZeroActor } = await import("../scripts/documents/actor.mjs");
  const { planItemImport } = await import("../scripts/import/zero-import.mjs");
  const grimorio = JSON.parse(fs.readFileSync(new URL("./fixtures/grimorio.json", import.meta.url), "utf8"));
  const plan = planItemImport(grimorio, []);
  const ActorModel = CONFIG.Actor.dataModels.character;
  const system = defaultsFromSchema(ActorModel.defineSchema());
  const actor = new ZeroActor({ name: "Kael Dravenor", type: "character", system });
  actor.prepareDerivedData();
  rollQueue.push(...[3, 4, 4, 2, 3, 4, 4, 4, 3, 1, 2, 3, 3, 3, 4, 2, 2, 3, 4, 3, 2]);
  await actor.rollInitialAttributes();
  for (const [i, key] of ["forca", "destreza", "constituicao", "vontade", "inteligencia", "sabedoria", "carisma"].entries()) await actor.assignInitialAttribute(key, i);
  await actor.update({ "system.details.race": "arctive", "system.details.class": "mistico", "system.details.subclass": "merki", "system.details.deity": "eirlys", "system.details.player": "Daric", "system.details.castingAttribute": "inteligencia" });
  await actor.finishCharacterCreation();
  // algum progresso
  await actor.updateTree(tree => {
    tree.duras.percepcao.specs.Visual = 2; tree.duras.leitura.specs.Antecipação = 1; tree.duras.atletismo.level = 2; tree.duras.atletismo.successPoints = 3;
    tree.duras.concentracao_magica.level = 2; tree.duras.essencia.level = 1; tree.duras.eficiencia_magica.level = 1; tree.duras.iniciativa.level = 1;
    tree.aracnoids.perceptivo.level = 1; tree.aracnoids.perceptivo.successPoints = 2; tree.aracnoids.perceptivo.webUses = 1; tree.aracnoids.perceptivo.attempts = 2; tree.duras.investigacao.successPoints = 2; tree.duras.percepcao.successPoints = 2;
    tree.greatSuccesses = ["atletismo"];
  });
  await actor.update({ "system.points.total": 120, "system.points.spent": 38 });
  const pick = (type, names) => names.map(name => plan.creates.find(item => item.type === type && item.name === name)).filter(Boolean);
  const take = async (type, names, patch = () => ({})) => {
    const list = pick(type, names);
    return actor.createEmbeddedDocuments("Item", list.map(item => {
      const schema = defaultsFromSchema(CONFIG.Item.dataModels[type].defineSchema());
      return { name: item.name, type, img: item.img, system: mergeDefaults(schema, { ...item.system, ...patch(item) }) };
    }));
  };
  const talents = plan.creates.filter(i => i.type === "talent").slice(0, 7).map(i => i.name);
  await take("talent", talents.slice(0, 3), () => ({ learned: true }));
  await take("talent", talents.slice(3));
  const spells = plan.creates.filter(i => i.type === "spell");
  await take("spell", [...spells.filter(i => i.system.level === 0).slice(0, 2), ...spells.filter(i => i.system.level === 1).slice(0, 3), ...spells.filter(i => i.system.level === 2).slice(0, 2)].map(i => i.name), () => ({ learned: true }));
  const weapons = plan.creates.filter(i => i.type === "weapon").slice(0, 3);
  await take("weapon", weapons.map(i => i.name), () => ({ equipped: true }));
  await take("equipment", ["Armadura Leve", "Escudo Médio"], () => ({ equipped: true }));
  for (const id of ["percepcao", "atletismo", "iniciativa", "concentracao_magica"]) await actor.toggleFavorite(id);
  await actor.update({ "system.resources.life.value": 21, "system.resources.stamina.value": 40 });
  await actor.adjustCounter("veneno", 45); await actor.adjustCounter("quentura", 20); await actor.adjustCounter("sangue", -25);
  await actor.update({ "system.damageLog": [{ time: 0, amount: 9, remaining: 9, source: "Lobo", reason: "mordida", treated: false, treatmentLevel: 0 }, { time: 0, amount: 4, remaining: 0, source: "Queda", reason: "", treated: true, treatmentLevel: 1 }] });
  return { actor, plan };
}
