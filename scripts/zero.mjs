/**
 * Sistema Zero para Foundry VTT v14 — ponto de entrada.
 * Módulos: data/ (catálogos e DataModels), rules/ (regras puras), documents/ (Actor/Item),
 * sheets/ (ApplicationV2), chat/, combat/, socket/, import/.
 */
import "./vfx/signature.mjs";
import { ZERO_ID, SYSTEM_VERSION } from "./data/zero-data.mjs";
import { createActorModel, createCreatureModel, createItemModels } from "./data/models.mjs";
import { ZeroActor, registerActorSocketHandlers } from "./documents/actor.mjs";
import { ZeroItem } from "./documents/item.mjs";
import { ZeroActorSheet } from "./sheets/actor-sheet.mjs";
import { ZeroCreatureSheet } from "./sheets/creature-sheet.mjs";
import { ensureDamageTypePack, registerDamageTypeHooks } from "./documents/damage-types.mjs";
import { ZeroItemSheet } from "./sheets/item-sheet.mjs";
import { activateChatListeners } from "./chat/chat.mjs";
import { registerCombatHooks } from "./combat/hooks.mjs";
import { initSocket } from "./socket/socket.mjs";
import { importItemPayload, openItemImportDialog, openQuickWorldItemDialog } from "./import/import-ui.mjs";
import { ensureOriginCompendia, getOriginOptions } from "./documents/origins.mjs";
import { seedOfficialCompendia } from "./import/official-seed.mjs";
import { openGrantPointsDialog } from "./apps/grant-points.mjs";
import { ActorBase, ItemBase, SheetConfig } from "./compat.mjs";
import { getTree, hasLegacyGeneralLevel } from "./rules/tree.mjs";
import { objectUpdate } from "./util.mjs";
import { registerLightHooks, dropItemOnMap } from "./documents/light.mjs";
import { registerAnimationSocket } from "./vfx/animations.mjs";
import { warmSounds } from "./vfx/sounds.mjs";
import "./vfx/fantasy.mjs"; // animações de fantasia (relâmpago, bola de fogo, cura…)
import { registerZoneHooks, clearZones } from "./vfx/zones.mjs";
import { registerTokenSizeHooks } from "./documents/token-size.mjs";
import "./vfx/summon.mjs";
import { registerGmSummon, openGmSummon, teleportTokens, banishTokens } from "./vfx/gm-summon.mjs"; // registra as animações de invocação e o pedido ao mestre
import { registerItemMacroHook, useItemMacro } from "./apps/activity-picker.mjs";

const TEMPLATES = [`systems/${ZERO_ID}/templates/actor/sheet.hbs`, `systems/${ZERO_ID}/templates/actor/creature.hbs`, `systems/${ZERO_ID}/templates/actor/parts/aspects.hbs`, `systems/${ZERO_ID}/templates/item/sheet.hbs`];

Hooks.once("init", () => {
  CONFIG.Actor.documentClass = ZeroActor;
  CONFIG.Item.documentClass = ZeroItem;
  const ActorModel = createActorModel();
  CONFIG.Actor.dataModels = { character: ActorModel, creature: createCreatureModel(ActorModel) };
  CONFIG.Item.dataModels = createItemModels();
  CONFIG.Combat.initiative = { formula: "1d20 + @initiative", decimals: 2 };

  const sheets = SheetConfig();
  sheets.registerSheet(ActorBase(), ZERO_ID, ZeroActorSheet, { types: ["character"], makeDefault: true, label: "Zero — Personagem" });
  sheets.registerSheet(ActorBase(), ZERO_ID, ZeroCreatureSheet, { types: ["creature"], makeDefault: true, label: "Zero — Criatura" });
  sheets.registerSheet(ItemBase(), ZERO_ID, ZeroItemSheet, { makeDefault: true, label: "Zero" });

  game.settings.register(ZERO_ID, "stackWeb", { name: "ZERO.Settings.StackWeb.Name", hint: "ZERO.Settings.StackWeb.Hint", scope: "world", config: true, type: Boolean, default: false });
  game.settings.register(ZERO_ID, "practiceOnly", { name: "ZERO.Settings.PracticeOnly.Name", hint: "ZERO.Settings.PracticeOnly.Hint", scope: "world", config: true, type: Boolean, default: true });
  game.settings.register(ZERO_ID, "playersFreeInsert", { name: "ZERO.Settings.PlayersFreeInsert.Name", hint: "ZERO.Settings.PlayersFreeInsert.Hint", scope: "world", config: true, type: Boolean, default: false });
  game.settings.register(ZERO_ID, "animations", { name: "ZERO.Settings.Animations.Name", hint: "ZERO.Settings.Animations.Hint", scope: "client", config: true, type: Boolean, default: true });
  game.settings.register(ZERO_ID, "libraryAnimations", { name: "ZERO.Settings.Library.Name", hint: "ZERO.Settings.Library.Hint", scope: "world", config: true, type: Boolean, default: true });
  game.settings.register(ZERO_ID, "animationOpacity", { name: "ZERO.Settings.AnimationOpacity.Name", hint: "ZERO.Settings.AnimationOpacity.Hint", scope: "client", config: true, type: Number, range: { min: 10, max: 100, step: 5 }, default: 100 });
  game.settings.register(ZERO_ID, "animationSounds", { name: "ZERO.Settings.AnimationSounds.Name", hint: "ZERO.Settings.AnimationSounds.Hint", scope: "client", config: true, type: Boolean, default: true });
  game.settings.register(ZERO_ID, "woundEffects", { scope: "world", config: false, type: Array, default: [] });
  game.settings.register(ZERO_ID, "schemaVersion", { scope: "world", config: false, type: String, default: "0.0.0" });
  game.settings.register(ZERO_ID, "officialSeed", { scope: "world", config: false, type: String, default: "" });

  const load = foundry.applications?.handlebars?.loadTemplates
    ?? globalThis.loadTemplates
    ?? foundry.applications?.handlebars?.loadTemplates;
  if (typeof load === "function") {
    Promise.resolve(load(TEMPLATES)).catch(error =>
      console.error("Zero | Falha ao carregar templates da ficha.", error));
  } else {
    console.warn("Zero | A API de carregamento de templates não está disponível; o canvas não depende dela.");
  }
});

Hooks.on("renderChatMessageHTML", activateChatListeners);
registerCombatHooks();
registerActorSocketHandlers();
registerDamageTypeHooks();
registerLightHooks();
registerZoneHooks();
registerTokenSizeHooks();
registerGmSummon();
registerItemMacroHook();

function addDirectoryButton(html, className, icon, label, handler) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const actions = root?.querySelector?.(".directory-header .header-actions, .header-actions");
  if (!actions || actions.querySelector(`.${className}`)) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i> ${label}`;
  button.addEventListener("click", handler);
  actions.append(button);
}

/** Editar o máximo de aspectos de uma raça (item do compêndio) atualiza o catálogo e recalcula as fichas abertas. */
const refreshRaceCatalog = async item => {
  if (item?.type !== "race") return;
  try {
    await getOriginOptions("races");
    for (const actor of game.actors ?? []) { actor.prepareData?.(); if (actor.sheet?.rendered) actor.sheet.render(); }
  } catch (error) { console.warn("Zero | não foi possível atualizar o catálogo de raças", error); }
};
Hooks.on("updateItem", refreshRaceCatalog);
Hooks.on("createItem", refreshRaceCatalog);
Hooks.on("deleteItem", refreshRaceCatalog);

Hooks.on("renderItemDirectory", (app, html) => {
  if (!game.user?.isGM) return;
  addDirectoryButton(html, "zero-import-json", "fa-file-import", "Importar JSON", openItemImportDialog);
  addDirectoryButton(html, "zero-create-item", "fa-plus", "Criar item", openQuickWorldItemDialog);
});

Hooks.on("renderActorDirectory", (app, html) => {
  if (game.user?.isGM) addDirectoryButton(html, "zero-gm-summon", "fa-hat-wizard", "Invocar / teletransportar", openGmSummon);
  if (game.user?.isGM) addDirectoryButton(html, "zero-grant-points", "fa-coins", "Conceder pontos", () => openGrantPointsDialog());
  if (!game.user?.hasPermission?.("ACTOR_CREATE")) return;
  addDirectoryButton(html, "zero-create-character", "fa-user-plus", "Criar personagem", async () => {
    const actor = await ActorBase().create({ name: "Novo personagem", type: "character" });
    actor?.sheet.render(true);
  });
});

/** Persiste migrações de dados antigos (o DataModel já converte em memória ao carregar). */
async function migrateWorld() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const stored = game.settings.get(ZERO_ID, "schemaVersion");
  if (stored === SYSTEM_VERSION) return;
  let count = 0;
  for (const actor of game.actors) {
    const system = actor._source?.system;
    if (!system) continue;
    const tree = system.skillTree;
    const update = tree?.duras ? objectUpdate("system.skillTree", tree, getTree(tree)) : {};
    if (system.details && system.details.raceChoiceEffects === undefined) update["system.details.raceChoiceEffects"] = {};
    let migrated = false;
    if (Object.keys(update).length) { await actor.update(update); migrated = true; }
    if (actor.hasLegacyCounterMax && await actor.migrateAspectMax()) migrated = true; // máximo dos aspectos: escala 100 → 10 (uma única vez por ficha)
    // nível antigo de dura-mater que já tem especializações → soma na especialização de maior nível (o total não muda)
    if (!actor.isCreature && hasLegacyGeneralLevel(actor._source.system.skillTree)) { await actor.updateTree(() => {}); migrated = true; }
    if (migrated) count += 1;
  }
  for (const item of game.items) {
    if (item._source?.system?.staminaCost === undefined) {
      await item.update({ "system.staminaCost": 0 });
      count += 1;
    }
  }
  await game.settings.set(ZERO_ID, "schemaVersion", SYSTEM_VERSION);
  if (count) ui.notifications.info(`Zero ${SYSTEM_VERSION}: ${count} ficha(s) migrada(s).`);
}

Hooks.once("ready", async () => {
  initSocket();
  registerAnimationSocket();
  setTimeout(() => warmSounds(), 3000);
  const call = (method, ...args) => actor => actor?.[method]?.(...args);
  game.zero = { version: SYSTEM_VERSION, api: {
    rollDura: (actor, id, data) => actor?.rollDura?.(id, data), rollAttribute: (actor, key, data) => actor?.rollAttribute?.(key, data),
    confirmDuraSuccess: (actor, id) => actor?.confirmDuraSuccess?.(id), applyLifeDamage: (actor, amount, data) => actor?.applyLifeDamage?.(amount, data),
    applyHealing: (actor, amount) => actor?.applyHealing?.(amount), adjustCounter: (actor, key, amount) => actor?.adjustCounter?.(key, amount),
    castSpell: (actor, item, options) => actor?.castZeroSpell?.(item, options), useActivity: (actor, item, activityId, options) => actor?.useActivity?.(item, activityId, options),
    applyPending: (actor, id) => actor?.applyPending?.(id), treatInjury: (actor, index, data) => actor?.treatInjury?.(index, data), setCondition: (actor, id, on) => actor?.setCondition?.(id, on),
    advanceRounds: (actor, rounds) => actor?.advanceCounterRounds?.(rounds),
    restInjuries: (actor, options) => actor?.restInjuries?.(options), recoverEssence: actor => actor?.recoverEssence?.(), recoverOverload: actor => actor?.recoverOverload?.(), recoverMagic: actor => actor?.recoverMagic?.(), setCounterValue: (actor, key, value) => actor?.setCounterValue?.(key, value),
    setRaceChoiceEffect: (actor, id, mode) => actor?.setRaceChoiceEffect?.(id, mode),
    setMorteTreated: (actor, treated) => actor?.setMorteTreated?.(treated), buyDuraSuccess: (actor, id) => actor?.buyDuraSuccess?.(id),
    learnDura: (actor, id, data) => actor?.learnDura?.(id, data), trainDura: (actor, id, data) => actor?.trainDura?.(id, data),
    downgradeDura: (actor, id) => actor?.downgradeDura?.(id), restoreDuraLevel: (actor, id) => actor?.restoreDuraLevel?.(id),
    learnItem: (actor, item, data) => actor?.learnItem?.(item, data), resetActions: call("resetActions"),
    grantPoints: (actor, amount, reason) => actor?.grantPoints?.(amount, reason), grantPointsDialog: openGrantPointsDialog,
    acquireItems: (actor, items, options) => actor?.acquireItems?.(items, options), toggleFavorite: (actor, id) => actor?.toggleFavorite?.(id),
    buyAttempt: (actor, araId) => actor?.buyAttempt?.(araId), generateAttempts: (actor, araId, options) => actor?.generateAttempts?.(araId, options), addInjury: (actor, data) => actor?.addInjury?.(data),
    gmSummon: openGmSummon, clearZones, teleportTokens, banishTokens, useItemMacro, dropItemOnMap: (item, position) => dropItemOnMap(item, position),
    importItems: (payload, options) => importItemPayload(payload, options),
    syncOfficialCompendia: options => seedOfficialCompendia({ force: true, ...options })
  } };
  try { await ensureDamageTypePack(); } catch (error) { console.error("Zero | Falha ao criar o compêndio de tipos de dano.", error); }
  try { await ensureOriginCompendia(); }
  catch (error) {
    console.error("Zero | Falha ao criar os compêndios de origens (o catálogo embutido continua funcionando).", error);
    ui.notifications.warn(`Zero: não foi possível criar os compêndios de raças/classes (${error.message}). O catálogo embutido será usado.`);
  }
  try { await migrateWorld(); }
  catch (error) {
    console.error("Zero | Falha ao migrar dados.", error);
    ui.notifications.error(`Zero: falha ao migrar as fichas (${error.message}). Veja o console.`);
  }
  await seedOfficialCompendia(); // talentos, magias e equipamentos oficiais nos compêndios (uma vez por versão do conteúdo)
});
