/**
 * Ficha de criatura: enxuta. Sem criação, pontos, raça/classe, talentos nem registro de ferimentos.
 * Vida, stamina, CA, evasão e deslocamento são informados direto; perícias têm só o nível (sem evolução).
 */
import { ZERO_ID, SKILL_TREE, TREE_INDEX, ATTRIBUTE_ABBR } from "../data/zero-data.mjs";
import { ZeroActorSheet } from "./actor-sheet.mjs";
import { getTree, duraLevel, stressFor } from "../rules/tree.mjs";
import { integer } from "../util.mjs";
import { removeKey } from "../compat.mjs";
import { isMapItemToken, ensureMapItem } from "../documents/light.mjs";

export const CREATURE_TABS = [
  { id: "ficha", label: "Ficha", icon: "fa-user" },
  { id: "combate", label: "Combate", icon: "fa-shield-halved" },
  { id: "magias", label: "Magias", icon: "fa-wand-sparkles" },
  { id: "aspectos", label: "Aspectos", icon: "fa-droplet" },
  { id: "biografia", label: "Notas", icon: "fa-book-open" }
];

export class ZeroCreatureSheet extends ZeroActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["zero", "sheet", "actor-sheet", "creature-sheet"],
    position: { width: 820, height: 760 }
  };

  static PARTS = { sheet: { template: `systems/${ZERO_ID}/templates/actor/creature.hbs`, scrollable: [".zero-tab-panel"] } };

  get tabList() { return CREATURE_TABS; }

  /** Token de um item largado no mapa: em vez da ficha de criatura, abre a ficha do equipamento (com as atividades). */
  async render(options, ...rest) {
    const token = this.document?.token;
    if (token && isMapItemToken(token)) {
      const item = await ensureMapItem(token);
      if (item) { await item.sheet.render(true); return this; }
    }
    return super.render(options, ...rest);
  }

  async _extraContext(context) {
    const actor = this.actor, tree = getTree(actor.system.skillTree);
    const rows = [];
    for (const pia of SKILL_TREE) for (const ara of pia.aracnoids) for (const def of ara.duras) {
      const entry = tree.duras[def.id], level = duraLevel(entry);
      rows.push({ id: def.id, name: def.name, abbr: def.attribute ? ATTRIBUTE_ABBR[def.attribute] : "—", pia: pia.name, level, baseLevel: integer(entry.level), stress: stressFor(entry), passive: def.passive, canRoll: Boolean(def.attribute) && !def.passive });
    }
    context.creatureSkills = rows.filter(row => row.level > 0 || row.baseLevel > 0);
    context.addableSkills = rows.filter(row => row.level <= 0).map(row => ({ id: row.id, label: `${row.name} (${row.pia})` }));
    context.piaLevels = SKILL_TREE.map(pia => ({ id: pia.id, name: pia.name.replace(/^Caminho (do|da) /, ""), level: integer(tree.pias[pia.id].level) }));
    context.spellsFlat = context.spellGroups.flatMap(group => group.spells);
    context.creature = actor.system.details;
    context.manual = actor.system.manual;
    context.hasSpells = context.spellsFlat.length > 0;
    return context;
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const select = this.element.querySelector("[data-zero-add-skill]");
    select?.addEventListener("change", async event => {
      const id = event.currentTarget.value;
      if (id && TREE_INDEX.duras[id]) await this.actor.update({ [`system.skillTree.duras.${id}.level`]: 1 });
    });
  }

  async op_removeSkill(target) {
    const id = target.dataset.id, specs = this.actor._source.system.skillTree?.duras?.[id]?.specs ?? {};
    const update = { [`system.skillTree.duras.${id}.level`]: 0 };
    for (const key of Object.keys(specs)) removeKey(update, `system.skillTree.duras.${id}.specs`, key);
    await this.actor.update(update);
  }
}
