/**
 * Ficha do personagem (ApplicationV2). Toda interação usa data-action="op" + data-op="nome".
 *  - "criação": o personagem ainda está sendo montado (pontos, atributos por rolagem; sem usar dura-maters).
 *  - "modo de edição": trava/destrava as alterações estruturais da ficha pronta (interruptor no cabeçalho).
 */
import { ZERO_ID, TREE_INDEX } from "../data/zero-data.mjs";
import { n, integer, esc, slug } from "../util.mjs";
import { HandlebarsMixin, ActorSheetV2, enrichHTML } from "../compat.mjs";
import { originList } from "../documents/origins.mjs";
import { selectDialog, confirmDialog, promptText, askAdvantages } from "../apps/dialogs.mjs";
import { openGrantPointsDialog } from "../apps/grant-points.mjs";
import { openWoundEffectsDialog } from "../apps/wound-effects.mjs";
import { RACE_DETAILS } from "../data/races.mjs";
import { INTERACTION_INFO } from "../data/aspects.mjs";
import { CONDITIONS, SENSES, EXHAUSTION_LINES, SENSE_TESTS } from "../data/conditions.mjs";
import { unitLabel } from "../rules/duration.mjs";
import { ACTIVITY_ICONS, ACTIVITY_TYPES, ACTIVATIONS } from "../data/activities.mjs";
const ACTIVATION_LABELS = Object.fromEntries(ACTIVATIONS);
import { getTree, duraLevel } from "../rules/tree.mjs";
import { WEIGHT_UNIT, CARRY_PER_STRENGTH, canStore } from "../rules/carry.mjs";
import { woundOptions, activityRollsHit, consumableState } from "../rules/activities.mjs";
import { activitiesOf } from "../documents/activities.mjs";
import { chooseActivity, runItemActivity } from "../apps/activity-picker.mjs";
import { dropItemOnMap } from "../documents/light.mjs";
import { ACTOR_SIZES, sizeLabel } from "../rules/size.mjs";
import { TABS, attributeRows, treeRows, counterRows, injuryRows, deityInfo, deityOptions, itemRows, spellGroups, pct, overloadView, clampVitalsSubmit, pointsSubmit } from "./helpers.mjs";

const ACTION_LABELS = { action: "Ação", bonus: "Rápida", movement: "Movimento", reaction: "Reação" };
const pointsAvailable = system => Math.max(0, n(system.points.total) - n(system.points.spent));

/** «2 rodadas» que ainda restam à condição ou marca (vazio se não tem contagem). */
const timeLeft = (actor, kind, key) => {
  const timer = (actor.effectTimers ?? []).find(entry => entry.kind === kind && entry.key === key);
  return timer ? `${timer.remaining} ${unitLabel(timer.unit, timer.remaining)}` : "";
};

export class ZeroActorSheet extends HandlebarsMixin()(ActorSheetV2()) {
  static DEFAULT_OPTIONS = {
    classes: ["zero", "sheet", "actor-sheet"],
    position: { width: 960, height: 820 },
    window: { resizable: true, icon: "fa-solid fa-paw" },
    form: { submitOnChange: true, closeOnSubmit: false },
    actions: { op: ZeroActorSheet.onOp, editImage: ZeroActorSheet.onEditImage }
  };

  static PARTS = { sheet: { template: `systems/${ZERO_ID}/templates/actor/sheet.hbs`, scrollable: [".zero-tab-panel"] } };

  /** Abas da ficha (a ficha de criatura usa um conjunto menor). */
  get tabList() { return TABS; }

  #tab = "ficha";
  #dropBound = false;
  #editMode = false; // modo de edição: vive só nesta janela (cliente do mestre); nada é gravado nem enviado a outros jogadores
  #filters = { talents: "", spells: "", skills: "" };
  #folds = new Map();
  #scroll = {};

  /* ---------------------------------------------------------------- */
  /* Contexto                                                          */
  /* ---------------------------------------------------------------- */

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor, system = actor.system, isGM = game.user.isGM;
    const creating = actor.isCreating, created = !creating;
    const permission = this.isEditable;
    const items = actor.items.contents;
    const byType = type => items.filter(item => item.type === type).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    const life = system.resources.life, stamina = system.resources.stamina, essence = system.magic.essence;
    const source = actor._source?.system ?? {};

    const creature = actor.isCreature;
    const races = creature ? [] : originList("races"), classes = creature ? [] : originList("classes"), subclasses = creature ? [] : originList("subclasses");
    const currentClass = system.details.class;
    const race = races.find(entry => entry.id === system.details.race);
    const deity = deityInfo(system.details.deity);

    const talents = itemRows(byType("talent"), actor, { learnable: true });
    const spells = itemRows(byType("spell"), actor, { learnable: true });
    const weapons = itemRows(byType("weapon"), actor);
    const equipment = itemRows(byType("equipment"), actor);
    const features = itemRows(byType("feature"), actor);
    for (const row of [...weapons, ...equipment]) row.equipped = Boolean(actor.items.get(row.id).system.equipped);

    const editMode = creating || this.#gmEditing; // só o mestre liga a edição (a criação do personagem continua com o dono)
    Object.assign(context, {
      actor, system, isGM, created, creating, permission, editMode, canToggleEdit: isGM && created,
      editable: permission && editMode,           // alterações estruturais da ficha
      playable: permission && created,            // jogar: testes, ataques, magias, descansos
      tabs: this.tabList.map(tab => ({ ...tab, active: tab.id === this.#tab })), activeTab: this.#tab,
      points: { total: n(system.points.total), spent: n(system.points.spent), available: n(system.points.available), over: n(system.points.spent) > n(system.points.total) },
      marks: (system.marks ?? []).map(mark => ({ ...mark, left: timeLeft(actor, "mark", mark.name), counted: n(mark.uses) > 0, pct: n(mark.maxUses) > 0 ? Math.round(n(mark.uses) / n(mark.maxUses) * 100) : 0 })),
      carry: system.carry ? { ...system.carry, unit: WEIGHT_UNIT, perStrength: CARRY_PER_STRENGTH } : null,
      vitals: {
        life: { value: Math.round(n(life.value)), max: Math.round(n(life.max)), pct: pct(life.value, life.max), maxLoss: n(life.maxLoss) },
        // Vida temporária: sem máximo; a barra usa a Vida máxima como 100% (cheia acima disso) e o valor real continua visível.
        temp: { value: Math.round(n(life.temp) * 10) / 10, pct: pct(life.temp, life.max) },
        stamina: { value: Math.round(n(stamina.value)), max: Math.round(n(stamina.max)), pct: pct(stamina.value, stamina.max) },
        essence: { value: Math.round(n(essence.value) * 10) / 10, max: Math.round(n(essence.max)), pct: pct(essence.value, essence.max) },
        overload: overloadView(system.magic.overload, { showWhenZero: !creature || n(essence.max) > 0 }),
        exhaustion: integer(system.resources.exhaustion.value), will: integer(system.resources.will.value)
      },
      // Valores BRUTOS gravados (sem arredondar nem limitar ao máximo), para os campos de edição não alterarem nada ao enviar o formulário.
      vitalsRaw: {
        life: n(source.resources?.life?.value, n(life.value)), temp: n(source.resources?.life?.temp, n(life.temp)), stamina: n(source.resources?.stamina?.value, n(stamina.value)),
        essence: n(source.magic?.essence?.value, n(essence.value)), overload: n(source.magic?.overload, n(system.magic.overload))
      },
      defense: { ...system.defense, hasArmor: Boolean(system.defense.armorName) },
      movement: { ...system.movement, tooltip: system.movement.mods.map(mod => `${mod.label}: ${mod.text}`).join("\n") },
      magic: { overload: Math.round(n(system.magic.overload) * 10) / 10, hasChannelizer: system.magic.hasChannelizer, baseEssence: n(system.magic.baseEssence) },
      attributes: attributeRows(actor),
      creation: { rolled: (system.creation.attributeRolls ?? []).length === 7, rolls: system.creation.attributeRolls ?? [] },
      races: races.map(entry => ({ ...entry, selected: entry.id === system.details.race })),
      classes: classes.map(entry => ({ ...entry, selected: entry.id === currentClass })),
      subclasses: subclasses.filter(entry => entry.classId === currentClass).map(entry => ({ ...entry, selected: entry.id === system.details.subclass })),
      raceHtml: creature ? "" : await enrichHTML(RACE_DETAILS[system.details.race]?.html ?? `<p>${esc(race?.description ?? "")}</p>`),
      raceName: race?.name ?? "", className: classes.find(entry => entry.id === currentClass)?.name ?? "",
      subclassName: subclasses.find(entry => entry.id === system.details.subclass)?.name ?? "",
      deities: deityOptions(system.details.deity), deity,
      sizeOptions: ACTOR_SIZES.map(([id, name, squares]) => ({ id, name: `${name} · ${squares} ${squares === 1 ? "casa" : "casas"}`, selected: id === (system.size || "medium") })), sizeName: sizeLabel(system.size),
      attributesOptions: [["forca", "Força"], ["destreza", "Destreza"], ["constituicao", "Constituição"], ["vontade", "Vontade"], ["inteligencia", "Inteligência"], ["sabedoria", "Sabedoria"], ["carisma", "Carisma"]].map(([id, name]) => ({ id, name, selected: id === system.details.castingAttribute })),
      actions: Object.entries(ACTION_LABELS).map(([key, label]) => ({ key, label, available: n(system.actions[key]) >= 1 })),
      pias: treeRows(actor), greatSuccesses: system.skillTree.greatSuccesses,
      talents, talentCount: talents.length, features,
      spellGroups: spellGroups(spells), spellCount: spells.length,
      weapons, equipment,
      counters: counterRows(actor), interactions: (system.interactions ?? []).filter(item => item.enabled).map(item => ({ ...item, info: INTERACTION_INFO.find(entry => slug(entry.name) === slug(item.name)) })),
      injuries: injuryRows(actor),
      notes: await enrichHTML(system.details.notes, { secrets: actor.isOwner, relativeTo: actor }),
      filters: this.#filters,
      conditions: this.#conditionRows(actor), senses: this.#senseRows(actor), fxNames: system.fx.names,
      exhaustionLines: EXHAUSTION_LINES.map((line, index) => ({ level: index + 1, line, active: integer(system.resources.exhaustion.value) >= index + 1 }))
    });

    const allDuras = context.pias.flatMap(pia => pia.aracnoids.flatMap(ara => ara.duras));
    context.favorites = (system.favorites ?? []).map(id => allDuras.find(row => row.id === id)).filter(Boolean);
    context.canWaive = actor.canWaiveCost();
    context.steps = [
      { n: 1, label: "Conceito", hint: "Raça, classe, subclasse e divindade", done: Boolean(system.details.race && system.details.class), tab: "ficha" },
      { n: 2, label: "Atributos", hint: "Role 21d4; atribuir os resultados é opcional", done: (system.creation.attributeRolls ?? []).length === 7, tab: "ficha" },
      { n: 3, label: "Perícias", hint: "Gaste pontos em sucessos, tentativas e aprendizado", done: n(system.points.spent) > 0, tab: "pericias" },
      { n: 4, label: "Talentos e magias", hint: "Aprenda com os pontos restantes", done: [...talents, ...spells].some(row => row.learned && row.cost > 0), tab: "talentos" },
      { n: 5, label: "Equipamento", hint: "Armas, armaduras e itens", done: weapons.length + equipment.length > 0, tab: "combate" }
    ];
    context.raceChoices = actor.raceChoiceStatus().map(rule => ({
      ...rule, countText: `${rule.selected.length} de ${rule.min === rule.max ? rule.min : `${rule.min} a ${rule.max}`}`,
      options: rule.options.map(option => ({ ...option, selected: rule.selected.includes(option.id), radio: rule.max === 1 }))
    }));
    context.raceChoicesLocked = !creating;
    const chosenNames = context.raceChoices.flatMap(rule => rule.options.filter(option => option.selected).map(option => option.title));
    context.raceSummary = chosenNames.length ? `${context.raceName} (${chosenNames.join(", ")})` : context.raceName;
    const info = actor.combatInfo();
    context.combat = info && { ...info, roundText: `Rodada ${info.round || "—"}`, status: !info.inCombat ? "Fora do combate" : !info.started ? "Combate ainda não começou" : info.isMyTurn ? "É o seu turno" : `Turno de ${info.currentName}` };
    await this._extraContext(context);
    return context;
  }

  /** Modo de edição ligado: só vale no cliente de um mestre; para jogadores é sempre falso, mesmo que a janela guarde o estado. */
  get #gmEditing() { return game.user.isGM && this.#editMode; }

  /** Gancho para fichas derivadas (criatura) acrescentarem dados ao contexto. */
  async _extraContext(context) { return context; }

  #conditionRows(actor) {
    const active = new Set(actor.system.conditions.active ?? []);
    return CONDITIONS.map(condition => ({ id: condition.id, name: condition.name, icon: condition.icon, active: active.has(condition.id), left: active.has(condition.id) ? timeLeft(actor, "condition", condition.id) : "", tooltip: condition.lines.join("\n") }));
  }

  #senseRows(actor) {
    const senses = actor.system.senses ?? {};
    return SENSES.map(sense => ({ id: sense.id, name: sense.name, hint: sense.hint, active: Boolean(senses[sense.id]), distance: n(senses[sense.id]?.distance) }));
  }

  /* ---------------------------------------------------------------- */
  /* Renderização                                                      */
  /* ---------------------------------------------------------------- */

  /** Valores atuais de Vida, Stamina, Essência e Sobrecarga: limitados ao intervalo válido antes de gravar. */
  _processFormData(event, form, formData) {
    return pointsSubmit(clampVitalsSubmit(super._processFormData(event, form, formData), this.actor), this.actor);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this.element.querySelectorAll?.(".zero-card[data-item-id] header > img, .zero-card.spell[data-item-id] header .title").forEach(element => {
      if (element.querySelector("button") || !this.actor.isOwner) return;
      element.classList.add("zero-open-item"); element.title = "Ver atividades";
      element.addEventListener("click", event => { event.preventDefault(); this.op_openItem(element); });
    });
    this.element.querySelectorAll?.(".zero-card[data-item-id]").forEach(card => { card.draggable = true; card.addEventListener("dragstart", event => {
      const item = this.actor.items.get(card.dataset.itemId);
      if (item) event.dataTransfer.setData("text/plain", JSON.stringify({ type: "Item", uuid: item.uuid }));
    }); });
    this.element.querySelectorAll?.("[data-container-id]").forEach(zone => {
      zone.addEventListener("dragover", event => { event.preventDefault(); zone.classList.add("drag-over"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
      zone.addEventListener("drop", async event => {
        event.preventDefault(); zone.classList.remove("drag-over");
        let data = null;
        try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { /* não é um item */ }
        await this.storeDropped(zone.dataset.containerId, data);
      });
    });
    const root = this.element;
    this.#applyTab();
    root.querySelectorAll("[data-zero-tab]").forEach(button => button.addEventListener("click", event => {
      event.preventDefault();
      this.#tab = event.currentTarget.dataset.zeroTab;
      this.#applyTab();
    }));
    root.querySelectorAll('[data-action="op"]').forEach(button => button.addEventListener("click", event => ZeroActorSheet.onOp.call(this, event, event.currentTarget)));
    root.querySelectorAll("[data-zero-origin]").forEach(select => select.addEventListener("change", async event => {
      await this.actor.setOrigin(event.currentTarget.dataset.zeroOrigin, event.currentTarget.value);
    }));
    root.querySelectorAll("[data-zero-assign]").forEach(select => select.addEventListener("change", async event => {
      const ok = await this.actor.assignInitialAttribute(event.currentTarget.dataset.zeroAssign, event.currentTarget.value);
      if (!ok) this.render();
    }));
    root.querySelectorAll("[data-zero-filter]").forEach(input => {
      input.addEventListener("input", event => {
        const group = event.currentTarget.dataset.zeroFilter;
        this.#filters[group] = event.currentTarget.value;
        this.#applyFilter(group);
      });
      this.#applyFilter(input.dataset.zeroFilter);
    });
    // Pastas (pia-maters, descrições): o estado aberto/fechado sobrevive às atualizações da ficha.
    root.querySelectorAll("details[data-zero-open]").forEach(details => {
      const key = details.dataset.zeroOpen;
      if (this.#folds.has(key)) details.open = this.#folds.get(key); // senão vale o padrão do template (pias abertas, descrições fechadas)
      details.addEventListener("toggle", event => this.#folds.set(key, event.currentTarget.open));
    });
    // Rolagem de cada aba também sobrevive.
    root.querySelectorAll(".zero-tab-panel").forEach(panel => {
      panel.addEventListener("scroll", () => { this.#scroll[panel.dataset.tab] = panel.scrollTop; }, { passive: true });
      if (panel.dataset.tab === this.#tab) panel.scrollTop = this.#scroll[this.#tab] ?? 0;
    });
    if (!this.#dropBound) {
      this.#dropBound = true;
      root.addEventListener("dragover", event => { if (event.dataTransfer?.types?.includes("text/plain")) event.preventDefault(); }, true);
      root.addEventListener("drop", event => this.#onDrop(event), true);
    }
  }

  #applyTab() {
    const root = this.element;
    root.querySelectorAll("[data-zero-tab].zero-tab-button").forEach(button => button.classList.toggle("active", button.dataset.zeroTab === this.#tab));
    root.querySelectorAll(".zero-tab-panel").forEach(panel => {
      const active = panel.dataset.tab === this.#tab;
      panel.classList.toggle("active", active);
      if (active) panel.scrollTop = this.#scroll[this.#tab] ?? panel.scrollTop;
    });
  }

  #applyFilter(group) {
    const query = slug(this.#filters[group] ?? "");
    this.element.querySelectorAll(`[data-zero-searchable="${group}"]`).forEach(element => {
      element.hidden = Boolean(query) && !slug(element.dataset.search ?? "").includes(query);
    });
    if (group !== "skills") return;
    // Perícias: aracnoides e pia-maters sem nenhuma dura-mater encontrada somem, e as que têm resultado abrem sozinhas.
    this.element.querySelectorAll(".zero-ara").forEach(ara => { ara.hidden = Boolean(query) && !ara.querySelector('[data-zero-searchable="skills"]:not([hidden])'); });
    this.element.querySelectorAll("details.zero-pia").forEach(pia => {
      const hit = Boolean(pia.querySelector('[data-zero-searchable="skills"]:not([hidden])'));
      pia.hidden = Boolean(query) && !hit;
      if (query && hit) pia.open = true;
    });
  }

  static async onEditImage() {
    const picker = new foundry.applications.apps.FilePicker.implementation({ type: "image", current: this.actor.img, callback: path => this.actor.update({ img: path }) });
    return picker.browse();
  }

  static async onOp(event, target) {
    event.preventDefault();
    if (event._zeroOpHandled) return;
    event._zeroOpHandled = true;
    const op = target.dataset.op;
    const handler = this[`op_${op}`];
    if (!handler) return console.warn(`Zero | Operação desconhecida: ${op}`);
    try { await handler.call(this, target, event); }
    catch (error) { console.error(`Zero | Falha na operação ${op}.`, error); ui.notifications.error(error.message); }
  }

  /* ---------------------------------------------------------------- */
  /* Arrastar e soltar                                                 */
  /* ---------------------------------------------------------------- */

  async #onDrop(event) {
    let data;
    try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch { return; }
    if (data?.type !== "Item" || !data.uuid) return;
    event.preventDefault();
    event.stopPropagation();
    if (!this.actor.isOwner) return ui.notifications.warn("Você não tem permissão para alterar esta ficha.");
    const item = await fromUuid(data.uuid);
    if (!item || item.parent === this.actor) return;
    await this.addItems([item]);
  }

  /** Mostra o custo e insere os itens (talentos/magias sempre custam; armas/equipamentos só na criação). */
  async addItems(items) {
    const actor = this.actor;
    const rows = items.filter(item => !["race", "class", "subclass", "damagetype"].includes(item.type));
    const origins = items.filter(item => ["race", "class", "subclass"].includes(item.type));
    for (const item of origins) await actor.acquireItems([item]);
    if (!rows.length) return origins.length;
    const lines = rows.map(item => `<li><b>${esc(item.name)}</b> <small>${esc(item.type)}</small> — ${actor.acquisitionCost(item) ? `${actor.acquisitionCost(item)} ponto(s)` : "sem custo"}</li>`).join("");
    const total = rows.reduce((sum, item) => sum + actor.acquisitionCost(item), 0);
    const available = n(actor.system.points.available);
    const waivable = actor.canWaiveCost();
    const result = await selectDialog({
      title: "Inserir na ficha", defaultButton: "pay",
      content: `<div class="zero-dialog"><ul>${lines}</ul><p>Custo total: <b>${total}</b> · disponíveis: <b>${available}</b>${total > available ? ' <span style="color:#b5253c">(insuficiente)</span>' : ""}</p>${waivable ? '<label class="check"><input type="checkbox" name="free"> Inserir sem custo de pontos</label>' : ""}</div>`,
      buttons: { pay: { label: total ? "Inserir e pagar" : "Inserir" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "pay") return 0;
    const created = await actor.acquireItems(rows, { free: result.data.get("free") === "on" });
    return created.length + origins.length;
  }

  /* ---------------------------------------------------------------- */
  /* Diálogos reutilizáveis                                            */
  /* ---------------------------------------------------------------- */

  /** Pergunta só as vantagens e desvantagens (acumuláveis; uma vantagem anula uma desvantagem). */
  askAdvantages(title, options) { return askAdvantages(title, options); }

  /** Escolhe a atividade de um item (direto quando há só uma). */
  async #chooseActivity(item, options = {}) { return chooseActivity(item, options); }

  async #useActivity(item, activity, options = {}) { return runItemActivity(this.actor, item, activity, options); }

  /**
   * Pergunta qual especialização sobe (o nível geral é a soma das especializações e não sobe sozinho) e, ao evoluir ou treinar,
   * se a dificuldade usa o nível geral ou o da especialização. `spec` já escolhida (botão da própria especialização) só pergunta a base.
   */
  async #askSpec(id, title, { difficulty = false, spec = null } = {}) {
    const definition = TREE_INDEX.duras[id], entry = getTree(this.actor.system.skillTree).duras[id];
    const names = [...new Set([...definition.specs, ...Object.keys(entry.specs)])];
    if (!names.length) return { spec: null, basis: "general" };
    const levelOfSpec = name => integer(entry.specs[name]);
    const chooser = spec ? "" : `<label>Especialização que sobe <select name="spec">${names.map(name => `<option value="${esc(name)}">${esc(name)} (nível ${levelOfSpec(name)})</option>`).join("")}</select></label>`;
    const basisBlock = difficulty ? `<label>Dificuldade calculada com <select name="basis"><option value="general">Nível da dura-mater (${duraLevel(entry)})</option><option value="spec">Nível da especialização${spec ? ` ${esc(spec)} (${levelOfSpec(spec)})` : " escolhida"}</option></select></label>` : "";
    const result = await selectDialog({
      title, defaultButton: "ok",
      content: `<div class="zero-dialog">${chooser}${basisBlock}</div>`,
      buttons: { ok: { label: "Confirmar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return null;
    return { spec: spec ?? result.data.get("spec"), basis: difficulty ? result.data.get("basis") : "general" };
  }

  /* ---------------------------------------------------------------- */
  /* Operações (data-op)                                               */
  /* ---------------------------------------------------------------- */

  _item(target) { return this.actor.items.get(target.closest("[data-item-id]")?.dataset.itemId ?? target.dataset.itemId); }

  async op_useMark(target) { await this.actor.useMark(target.dataset.markId); }
  async op_removeMark(target) { await this.actor.removeMark(target.dataset.markId); }
  async op_editMark(target) {
    const mark = (this.actor.system.marks ?? []).find(entry => entry.id === target.dataset.markId);
    if (!mark) return;
    const result = await selectDialog({
      title: `Marca: ${mark.name}`, defaultButton: "ok",
      content: `<div class="zero-dialog"><label>Usos restantes <input type="number" name="uses" min="0" value="${esc(mark.uses)}"></label><label>Duração <input type="text" name="duration" value="${esc(mark.duration)}"></label><label>Observação <input type="text" name="note" value="${esc(mark.note)}"></label></div>`,
      buttons: { ok: { label: "Salvar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    await this.actor.editMark(mark.id, { uses: result.data.get("uses"), duration: result.data.get("duration"), note: result.data.get("note") });
  }

  /** Guardar o item em um contêiner (ou tirar): só os que ainda comportam o item aparecem. */
  async op_storeItem(target) {
    const item = this._item(target);
    if (!item) return;
    const containers = this.actor.system.carry?.containers ?? [];
    const options = containers.filter(container => container.id !== item.id && canStore(this.actor.items, item.id, container.id).ok);
    const result = await selectDialog({
      title: `Guardar ${item.name}`, defaultButton: "ok",
      content: `<div class="zero-dialog"><label>Contêiner <select name="container"><option value="">Fora de contêiner</option>${options.map(container => `<option value="${esc(container.id)}" ${container.id === item.system.containerId ? "selected" : ""}>${esc(container.name)} (${container.slotsUsed}/${container.slotsMax || "∞"} slots · ${container.kgUsed}/${container.kgMax || "∞"} kg)</option>`).join("")}</select></label></div>`,
      buttons: { ok: { label: "Guardar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    await this.actor.storeItem(item.id, String(result.data.get("container") ?? ""));
  }

  /** Abre a ficha do contêiner (grade de slots e conteúdo). */
  async op_openContainer(target) { this._item(target)?.sheet.render(true); }

  /** Guarda no contêiner um item arrastado do inventário. */
  async storeDropped(containerId, data) {
    if (data?.type !== "Item") return false;
    const dropped = await fromUuid(data.uuid);
    if (!dropped || dropped.parent !== this.actor) return false;
    return this.actor.storeItem(dropped.id, containerId);
  }

  async op_toggleEdit() {
    if (!game.user.isGM) { ui.notifications.warn("Somente o mestre pode ligar o modo de edição."); return; }
    this.#editMode = !this.#editMode; await this.render(); // só esta janela: as fichas abertas por jogadores não mudam
  }

  async op_editItem(target) { this._item(target)?.sheet.render(true); }
  async op_deleteItem(target) {
    const item = this._item(target);
    if (!item) return;
    if (await confirmDialog({ title: "Remover item", content: `<p>Remover <b>${esc(item.name)}</b> da ficha?${item.system.learned || (item.system.paid > 0 && this.actor.isCreating) ? " Os pontos pagos serão devolvidos." : ""}</p>`, yes: "Remover" })) await this.actor.removeItem(item);
  }
  /** Larga o item no mapa, ao lado do token do personagem. */
  async op_dropOnMap(target) { const item = this._item(target); if (item) await dropItemOnMap(item); }
  async op_toggleEquipped(target) { const item = this._item(target); if (item) await item.update({ "system.equipped": !item.system.equipped }); }
  async op_createItem(target) { await this.actor.createQuickItem(target.dataset.type); }

  async op_openCatalog(target) {
    const types = (target.dataset.types ?? "talent").split(",");
    const entries = [];
    for (const item of game.items) if (types.includes(item.type)) entries.push({ item, source: "Mundo" });
    for (const pack of game.packs) {
      if (pack.documentName !== "Item" || !/^world\.zero-/.test(pack.collection) || /zero-(races|classes|subclasses|damage-types)$/.test(pack.collection)) continue;
      const index = await pack.getIndex({ fields: ["system.level", "system.cost", "system.tags"] });
      for (const entry of index) if (types.includes(entry.type)) entries.push({ entry, pack, source: pack.metadata.label });
    }
    if (!entries.length) return ui.notifications.info("Não há itens disponíveis. Importe o grimório ou crie itens no diretório de itens.");
    const rows = entries.map((row, i) => {
      const name = row.item?.name ?? row.entry.name, type = row.item?.type ?? row.entry.type;
      const cost = n(row.item?.system.cost ?? row.entry.system?.cost);
      const tags = (row.item?.system.tags ?? row.entry.system?.tags ?? []).join(" ");
      return `<label class="zero-catalog-row" data-search="${esc(slug(`${name} ${tags}`))}"><input type="checkbox" name="pick" value="${i}"> <b>${esc(name)}</b> <small>${esc(type)}${cost ? ` · ${cost} pt` : ""}${tags ? ` · ${esc(tags)}` : ""}</small></label>`;
    }).join("");
    const result = await selectDialog({
      title: "Adicionar da biblioteca",
      content: `<div class="zero-dialog"><input type="search" name="q" placeholder="Filtrar por nome ou tag…" data-zero-catalog-filter><div class="zero-catalog-list">${rows}</div></div>`,
      buttons: { add: { label: "Adicionar à ficha" }, cancel: { label: "Cancelar" } }, defaultButton: "add",
      onRender: element => element?.querySelector?.("[data-zero-catalog-filter]")?.addEventListener("input", event => {
        const query = slug(event.currentTarget.value);
        element.querySelectorAll(".zero-catalog-row").forEach(row => { row.hidden = Boolean(query) && !row.dataset.search.includes(query); });
      })
    });
    if (result?.key !== "add") return;
    const documents = [];
    for (const index of result.data.getAll("pick").map(Number)) {
      const row = entries[index];
      documents.push(row.item ?? await row.pack.getDocument(row.entry._id));
    }
    const count = await this.addItems(documents.filter(Boolean));
    if (count) ui.notifications.info(`${count} item(ns) adicionados à ficha.`);
  }

  async op_learnItem(target) { await this.actor.learnItem(this._item(target)); }
  async op_forgetItem(target) { await this.actor.forgetItem(this._item(target)); }
  async op_grantItem(target) { await this.actor.learnItem(this._item(target), { force: true }); }
  async op_buyUpgrade(target) { await this.actor.buyUpgrade(this._item(target), integer(target.dataset.index)); }

  /** Clicar no nome do item: mostra TODAS as atividades dele (ataque, recarga, uso…) para escolher. */
  async op_useItem(target) {
    const item = this._item(target);
    if (!item) return;
    const activity = await this.#chooseActivity(item, { title: item.name });
    if (activity) await this.#useActivity(item, activity);
  }

  /** Ataque de arma/equipamento: usa a atividade de ataque (ou pergunta qual, se houver mais de uma). */
  async op_attack(target) {
    const item = this._item(target);
    const activity = await this.#chooseActivity(item, { types: ["attack", "damage", "save"], title: "Atacar" });
    if (activity) await this.#useActivity(item, activity);
  }
  async op_useActivity(target) {
    const item = this._item(target);
    const activity = activitiesOf(item).find(entry => entry.id === target.dataset.activity);
    if (activity) await this.#useActivity(item, activity);
  }
  async op_castSpell(target) {
    const item = this._item(target);
    const activities = activitiesOf(item);
    let activity = null;
    if (activities.length > 1) { activity = await this.#chooseActivity(item, { title: `Conjurar ${item.name}` }); if (!activity) return; }
    else activity = activities[0] ?? null;
    if (activity) await this.#useActivity(item, activity, { cast: true });
    else await this.actor.castZeroSpell(item);
  }

  /** Clique no nome ou na imagem: abre as atividades (magias conjuram, gastando essência); sem atividades, abre o item. */
  async op_openItem(target) {
    const item = this._item(target);
    if (!item) return;
    if (!activitiesOf(item).length) return item.sheet.render(true);
    if (item.type === "spell") return this.op_castSpell(target);
    return this.op_useItem(target);
  }

  /** Conjura sem gastar essência (a pessoa escolhe esta opção de propósito); pergunta se também ignora a sobrecarga. */
  async op_castSpellFree(target) {
    const item = this._item(target);
    if (!item) return;
    const asked = await selectDialog({
      title: `Conjurar ${item.name} sem essência`, defaultButton: "ok",
      content: `<div class="zero-dialog"><p>A magia será conjurada <b>sem gastar essência</b>.</p><label class="check"><input type="checkbox" name="noOverload"> Também não gerar sobrecarga</label></div>`,
      buttons: { ok: { label: "Conjurar" }, cancel: { label: "Cancelar" } }
    });
    if (asked?.key !== "ok") return;
    const options = { cast: true, freeEssence: true, noOverload: asked.data.get("noOverload") === "on" };
    const activities = activitiesOf(item);
    let activity = activities.length > 1 ? await this.#chooseActivity(item, { title: `Conjurar ${item.name}` }) : (activities[0] ?? null);
    if (activities.length > 1 && !activity) return;
    if (activity) await this.#useActivity(item, activity, options);
    else await this.actor.castZeroSpell(item, { freeEssence: true, noOverload: options.noOverload });
  }

  /** Sentidos que Cego, Surdo e Mudo impedem (opção do diálogo de teste). */
  #impairedSenses() { return SENSE_TESTS.filter(([id]) => this.actor.system.fx?.autoFail?.has(id)); }

  async op_rollAttribute(target) {
    const asked = await this.askAdvantages(`Teste de ${target.dataset.label ?? "atributo"}`, { senses: this.#impairedSenses() });
    if (asked) await this.actor.rollAttribute(target.dataset.attribute, { advantage: asked.advantage, sense: asked.sense, rollMode: asked.rollMode });
  }

  async op_rollDura(target) {
    const id = target.dataset.id, definition = TREE_INDEX.duras[id];
    const ara = getTree(this.actor.system.skillTree).aracnoids[definition.araId];
    const asked = await this.askAdvantages(`Teste: ${definition.name}`, { web: { uses: integer(ara.webUses), name: TREE_INDEX.aracnoids[definition.araId].name }, senses: this.#impairedSenses(), specs: { choices: this.actor.specChoices(id, { owned: true }), selected: null, general: true } });
    if (!asked) return;
    // Itens ligados a esta dura-mater (kits): pergunta se vai usá-los junto com o teste
    for (const kit of [...this.actor.items].filter(entry => entry.system?.linkedDura === id && Object.keys(entry.system.activities ?? {}).length)) {
      const use = await confirmDialog({ title: `Teste: ${definition.name}`, yes: "Usar o item", no: "Sem o item", defaultYes: true, content: `<div class="zero-dialog"><p>Usar <b>${esc(kit.name)}</b> neste teste?</p></div>` });
      if (!use) continue;
      const activity = await this.#chooseActivity(kit, { title: kit.name });
      if (activity === null || activity === undefined) return;
      const used = await this.actor.useActivity(kit, activity.id ?? activity, { skipLink: true });
      if (!used) return; // o item não pôde ser usado (sem usos…): nada é rolado
    }
    await this.actor.rollDura(id, { advantage: asked.advantage, web: asked.web, sense: asked.sense, spec: asked.spec, rollMode: asked.rollMode });
  }

  /** Clicar no nome da dura-mater: menu com o que dá para fazer agora. */
  async op_duraMenu(target) {
    const row = treeRows(this.actor).flatMap(pia => pia.aracnoids.flatMap(ara => ara.duras)).find(entry => entry.id === target.dataset.id);
    if (!row) return;
    const buttons = {};
    if (row.canRoll) buttons.roll = { label: "Fazer teste" };
    else if (this.actor.isCreating) buttons.none = { label: "Em criação: sem testes" };
    else if (row.passive) buttons.none = { label: "Passiva: sem teste próprio" };
    if (this.actor.isCreating === false && row.needsLearn) buttons.learn = { label: "Aprender (nível 1)" };
    if (row.canUpgrade) buttons.upgrade = { label: "Evoluir" };
    if (row.canTrain) buttons.train = { label: "Treinar" };
    buttons.favorite = { label: row.favorite ? "Remover dos favoritos" : "Favoritar" };
    buttons.cancel = { label: "Fechar" };
    const result = await selectDialog({ title: row.name, defaultButton: row.canRoll ? "roll" : "favorite", content: `<div class="zero-dialog"><p><b>${esc(row.name)}</b> · nível ${row.level}${row.stress ? ` · estresse ${row.stress}` : ""}</p>${row.description ? `<p>${esc(row.description)}</p>` : ""}</div>`, buttons });
    const key = result?.key;
    if (key === "roll") return this.op_rollDura(target);
    if (key === "learn") return this.op_learnDura(target);
    if (key === "upgrade") return this.op_upgradeDura(target);
    if (key === "train") return this.op_trainDura(target);
    if (key === "favorite") return this.actor.toggleFavorite(row.id);
  }

  async op_learnDura(target) {
    const id = target.dataset.id, pick = await this.#askSpec(id, "Aprender perícia");
    if (!pick) return;
    let free = false;
    if (game.user.isGM) free = await confirmDialog({ title: "Aprender perícia", content: "<p>Aprendida na história (sem custo de ponto)?</p>", yes: "Sem custo", no: "Gastar 1 ponto" });
    await this.actor.learnDura(id, { spec: pick.spec, free });
  }
  async op_upgradeDura(target) {
    const id = target.dataset.id;
    const pick = await this.#askSpec(id, "Evoluir perícia", { difficulty: true, spec: target.dataset.spec || null });
    if (!pick) return;
    const tree = getTree(this.actor.system.skillTree);
    const useGreat = tree.greatSuccesses.includes(id) ? await confirmDialog({ title: "Grande sucesso", content: "<p>Usar o grande sucesso desta dura-mater (dobra os dados)?</p>", yes: "Usar", no: "Não usar" }) : false;
    await this.actor.upgradeDura(id, { spec: pick.spec, basis: pick.basis, useGreatSuccess: useGreat });
  }
  async op_trainDura(target) {
    const pick = await this.#askSpec(target.dataset.id, "Treinar perícia", { difficulty: true, spec: target.dataset.spec || null });
    if (pick) await this.actor.trainDura(target.dataset.id, { spec: pick.spec, basis: pick.basis });
  }
  async op_buyDura(target) { await this.actor.buyDuraSuccess(target.dataset.id); }
  async op_downgradeDura(target) { if (await confirmDialog({ title: "Reverter nível", content: "<p>Reverter o último nível desta dura-mater?</p>", yes: "Reverter" })) await this.actor.downgradeDura(target.dataset.id); }
  async op_restoreDura(target) { await this.actor.restoreDuraLevel(target.dataset.id); }
  async op_addSpec(target) {
    const name = await promptText({ title: "Nova especialização", label: "Nome da especialização" });
    if (name) await this.actor.addCustomSpec(target.dataset.id, name);
  }

  async op_buyAttempt(target) { await this.actor.buyAttempt(target.dataset.id); }
  async op_generateAttempts(target) {
    const ara = getTree(this.actor.system.skillTree).aracnoids[target.dataset.id];
    const replace = integer(ara.attempts) > 0;
    if (replace && !await confirmDialog({ title: "Gerar tentativas", content: `<p>Esta aracnoide já tem <b>${integer(ara.attempts)}</b> tentativa(s). Gerar de novo <b>perde as tentativas atuais</b> e usa os pontos de sucesso da aracnoide. Continuar?</p>`, yes: "Gerar e substituir" })) return;
    await this.actor.generateAttempts(target.dataset.id, { replace });
  }
  async op_upgradeAra(target) { await this.actor.upgradeAra(target.dataset.id); }
  async op_upgradePia(target) {
    if (await confirmDialog({ title: "Subir pia-mater", content: "<p>Subir a pia-mater <b>zera os pontos de sucesso</b> de todas as dura-maters das suas aracnoides e os pontos das próprias aracnoides. Continuar?</p>", yes: "Subir pia-mater" })) await this.actor.upgradePia(target.dataset.id);
  }
  async op_toggleGreat(target) {
    const id = target.dataset.id, tree = getTree(this.actor.system.skillTree);
    if (!game.user.isGM) return ui.notifications.warn("Somente o mestre concede grandes sucessos.");
    if (tree.greatSuccesses.includes(id)) await this.actor.updateTree(next => { next.greatSuccesses = next.greatSuccesses.filter(key => key !== id); });
    else await this.actor.grantGreatSuccess(id, tree.greatSuccesses[0]);
  }

  async op_toggleFavorite(target) { await this.actor.toggleFavorite(target.dataset.id); }
  async op_toggleRaceChoice(target) { await this.actor.toggleRaceChoice(target.dataset.key, target.dataset.id); }
  async op_setRaceChoiceEffect(target) { await this.actor.setRaceChoiceEffect(target.dataset.id, target.dataset.mode); }
  /** Recursos (Vida, Stamina, pontos…) só mudam pela ficha com o modo de edição ligado. */
  #canEditResources() {
    const ok = this.isEditable && (this.actor.isCreating || this.#gmEditing);
    if (!ok) ui.notifications.warn("Ligue o modo de edição para alterar os recursos.");
    return ok;
  }

  async op_grantPoints() { if (!this.#canEditResources()) return; await openGrantPointsDialog([this.actor]); }
  async op_rollAttributes() { await this.actor.rollInitialAttributes(); }
  async op_finishCreation() { await this.actor.finishCharacterCreation(); }
  async op_reopenCreation() { await this.actor.reopenCharacterCreation(); }

  async op_toggleAction(target) { await this.actor.toggleAction(target.dataset.key); }
  async op_resetActions() { await this.actor.resetActions(); }
  async op_toggleDefending() { await this.actor.update({ "system.defense.defending": !this.actor.system.defense.defending }); }
  async op_rest(target) { await this.actor.restInjuries({ long: target.dataset.long === "true" }); }
  async op_recoverEssence() { await this.actor.recoverEssence(); }
  async op_recoverOverload() { await this.actor.recoverOverload(); }
  async op_rollInitiative() { await this.actor.rollCombatInitiative(); }
  async op_endTurn() { await this.actor.endCombatTurn(); }

  async op_vital(target) {
    if (!this.#canEditResources()) return;
    const kind = target.dataset.kind;
    const labels = { damage: "Dano à Vida", heal: "Cura de Vida", temp: "Vida temporária", stamina: "Alterar Stamina (use negativo para dano)" };
    const result = await selectDialog({
      title: labels[kind], defaultButton: "ok",
      content: `<div class="zero-dialog"><label>${kind === "damage" ? "Quantidade de dano" : kind === "heal" ? "Quantidade curada" : kind === "temp" ? "Vida temporária" : "Variação"} <input type="number" name="amount" value="${kind === "stamina" ? -1 : 1}" autofocus></label>${kind === "damage" ? `<label>Origem <input type="text" name="source" placeholder="opcional"></label>` : ""}${kind === "temp" ? `<label>Ao já ter vida temporária <select name="mode"><option value="highest">Vale a maior (não acumula)</option><option value="add">Somar à atual</option></select></label>` : ""}</div>`,
      buttons: { ok: { label: "Aplicar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    const amount = n(result.data.get("amount"));
    if (kind === "damage") await this.actor.applyLifeDamage(amount, { source: result.data.get("source") || "Manual" });
    else if (kind === "heal") await this.actor.applyHealing(amount);
    else if (kind === "temp") await this.actor.grantTempLife(amount, { mode: result.data.get("mode") === "add" ? "add" : "highest" });
    else await this.actor._applyStaminaDelta(amount);
  }

  async op_counter(target) { await this.actor.adjustCounter(target.dataset.key, n(target.dataset.amount)); }
  /** Valor digitado: "+10" soma ao atual, "-5" subtrai, "30" define. */
  async op_counterSet(target) {
    const key = target.dataset.key, current = this.actor.system.counters[key].value;
    const text = await promptText({ title: "Alterar valor", label: `Use +10 ou -5 para somar ao valor atual (${Math.round(current * 10) / 10}); sem sinal, define o valor.`, value: "" });
    if (text !== null) await this.actor.setCounterFromText(key, text);
  }
  async op_counterMax(target) {
    const card = this.actor.system.counterCards.find(entry => entry.key === target.dataset.key);
    const text = await promptText({ title: `Máximo de ${card.aspectName}`, label: "Ajuste manual do máximo (valor equivalente a 100%). Aceita +/− para somar ao atual.", value: String(Math.round(card.reference * 100) / 100) });
    if (text !== null) await this.actor.setCounterMax(target.dataset.key, text);
  }
  async op_counterMaxClear(target) { await this.actor.clearCounterMax(target.dataset.key); }
  async op_aspectDc(target) {
    const result = await promptText({ title: "CD do teste", label: "Nova CD (0 = automática)", value: String(target.dataset.dc ?? 0) });
    if (result !== null) await this.actor.setAspectTestDc(target.dataset.key, n(result));
  }
  async op_bloodTest() { await this.actor.resolveBloodTest(); }
  async op_restCounters() { await this.actor.restCounters(); }
  async op_morteTreated(target) { await this.actor.setMorteTreated(target.dataset.treated !== "true"); }
  async op_shadowHeld() { await this.actor.update({ "system.counters.sombra.held": !this.actor.system.counters.sombra.held }); }
  async op_wakeUp() { await this.actor.clearUnconscious(); }
  async op_advanceRounds() {
    const value = await promptText({ title: "Avançar rodadas", label: "Quantas rodadas?", value: "1" });
    if (value !== null) await this.actor.advanceCounterRounds(integer(value, 1));
  }
  async op_interaction(target) { await this.actor.resolveInteraction(target.dataset.id); }

  async op_toggleCondition(target) { await this.actor.toggleCondition(target.dataset.id); }
  async op_toggleSense(target) {
    const id = target.dataset.id, active = Boolean(this.actor.system.senses?.[id]);
    if (active) return this.actor.setSense(id, false);
    const text = await promptText({ title: "Sentido", label: "Alcance em pés (0 = sem limite informado)", value: "0" });
    if (text !== null) await this.actor.setSense(id, true, integer(text));
  }
  async op_movementBonus() {
    const text = await promptText({ title: "Bônus de deslocamento", label: "Bônus manual em pés (negativo reduz)", value: String(integer(this.actor.system.movementBonus)) });
    if (text !== null) await this.actor.update({ "system.movementBonus": integer(text) });
  }

  /* ---- ferimentos ---- */
  async op_addInjury() {
    const result = await selectDialog({
      title: "Registrar ferimento", defaultButton: "ok",
      content: `<div class="zero-dialog">
        <label>Dano <input type="number" name="amount" min="1" value="1" autofocus></label>
        <label>Origem <input type="text" name="source" placeholder="Lobo, queda, armadilha…"></label>
        <label>Motivo / descrição <input type="text" name="reason"></label>
        <label>Local do corpo <input type="text" name="location" placeholder="opcional"></label>
        <label class="check"><input type="checkbox" name="reduceLife" checked> Também reduzir a Vida atual</label>
        <label class="check"><input type="checkbox" name="treated"> Já tratado</label></div>`,
      buttons: { ok: { label: "Registrar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    const form = result.data;
    await this.actor.addInjury({ amount: n(form.get("amount")), source: String(form.get("source") ?? ""), reason: String(form.get("reason") ?? ""), location: String(form.get("location") ?? ""), reduceLife: form.get("reduceLife") === "on", treated: form.get("treated") === "on" });
  }
  async op_removeInjury(target) {
    if (await confirmDialog({ title: "Remover ferimento", content: "<p>Remover este ferimento do registro? A Vida não é alterada.</p>", yes: "Remover" })) await this.actor.removeInjury(target.dataset.index);
  }
  /** Tratar uma ferida: pergunta a cura aplicada e em quais descansos vale o bônus. */
  async op_treatInjury(target) {
    const entry = this.actor.system.damageLog?.[integer(target.dataset.index)];
    if (!entry) return;
    const result = await selectDialog({
      title: "Tratar ferida", defaultButton: "ok",
      content: `<div class="zero-dialog"><p>${esc(entry.source || "Ferida")}${entry.reason ? ` — ${esc(entry.reason)}` : ""} · faltam curar <b>${Math.round(n(entry.remaining) * 10) / 10}</b></p>
        <label>O tratamento curou a ferida em quanto? (0 = não curou) <input type="number" name="heal" min="0" value="0" autofocus></label>
        <label class="check"><input type="checkbox" name="short"> Aplica bônus de cura de descanso curto</label>
        <label class="check"><input type="checkbox" name="long"> Aplica bônus de cura de descanso longo</label>
        <label>Nível do bônus de cura <input type="number" name="level" min="1" value="${Math.max(1, integer(entry.treatmentLevel, 1))}"></label></div>`,
      buttons: { ok: { label: "Tratar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    const form = result.data;
    await this.actor.treatInjury(target.dataset.index, { heal: n(form.get("heal")), short: form.get("short") === "on", long: form.get("long") === "on", level: integer(form.get("level"), 1) });
  }
  /** Curar uma ferida específica, sem necessariamente registrá-la como tratamento. */
  async op_healInjury(target) {
    const entry = this.actor.system.damageLog?.[integer(target.dataset.index)];
    if (!entry) return;
    const result = await selectDialog({
      title: "Curar ferida", defaultButton: "ok",
      content: `<div class="zero-dialog"><p>${esc(entry.source || "Ferida")} · faltam curar <b>${Math.round(n(entry.remaining) * 10) / 10}</b></p>
        <label>Quanto curou? <input type="number" name="amount" min="1" value="1" autofocus></label>
        <label class="check"><input type="checkbox" name="treat"> Registrar como tratamento</label></div>`,
      buttons: { ok: { label: "Curar" }, cancel: { label: "Cancelar" } }
    });
    if (result?.key !== "ok") return;
    await this.actor.healInjury(target.dataset.index, n(result.data.get("amount")), { treat: result.data.get("treat") === "on" });
  }
  async op_woundEffects() { await openWoundEffectsDialog(); }
}
