/**
 * Combate, tempo do mundo e movimento: hooks que alteram estado rodam só no GM ativo.
 */
import { integer } from "../util.mjs";
import { isActiveGM } from "../compat.mjs";
import { registerDurationHooks } from "./durations.mjs";

const combatRounds = new Map();

/** Atualiza as fichas Zero abertas (todos os clientes) quando o combate muda, para mostrar rodada e turno atuais. */
export function refreshOpenSheets() {
  const windows = foundry.applications?.instances?.values?.() ?? Object.values(ui.windows ?? {});
  for (const app of windows) {
    if (app?.rendered && app.document?.system?.skillTree && typeof app.render === "function") app.render();
  }
}
const isZero = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);

/** Já agiu nesta rodada? (o combate começou e o turno dele já passou ou é o atual) */
function hasActed(combat, combatant) {
  if (!combat.started || integer(combat.round) < 1) return false;
  const index = (combat.turns ?? []).findIndex(entry => entry.id === combatant.id);
  return index !== -1 && index <= integer(combat.turn);
}

/**
 * Caído: se o personagem ainda não agiu, a iniciativa dele passa a ser a última do combate.
 * Retorna quantos combatentes foram movidos.
 */
export async function moveProneInitiativeLast(actor) {
  let moved = 0;
  for (const combat of game.combats ?? []) {
    for (const combatant of combat.combatants.filter(entry => entry.actor === actor || (entry.actorId && entry.actorId === actor.id))) {
      if (hasActed(combat, combatant)) continue;
      const own = Number(combatant.initiative);
      if (combatant.initiative === null || combatant.initiative === undefined || !Number.isFinite(own)) continue; // ainda sem iniciativa: ajusta quando rolar
      const others = combat.combatants.filter(entry => entry.id !== combatant.id).map(entry => Number(entry.initiative)).filter(Number.isFinite);
      if (!others.length || own < Math.min(...others)) continue;
      await combatant.update({ initiative: Math.min(...others) - 1 });
      moved += 1;
    }
  }
  return moved;
}

export function registerCombatHooks() {
  registerDurationHooks();
  for (const name of ["updateCombat", "deleteCombat", "createCombat", "createCombatant", "updateCombatant", "deleteCombatant"]) {
    Hooks.on(name, () => refreshOpenSheets());
  }

  Hooks.on("updateCombat", async (combat, changed) => {
    if (!isActiveGM()) return;
    if (changed.round !== undefined) {
      const current = Math.max(0, integer(combat.round));
      const previous = combatRounds.get(combat.id) ?? Math.max(0, current - 1);
      const delta = Math.max(0, current - previous);
      combatRounds.set(combat.id, current);
      for (const combatant of combat.combatants) if (isZero(combatant.actor)) {
        if (delta) await combatant.actor.advanceCounterRounds(delta, { timers: false });
      }
    }
    if (combat.started && (changed.turn !== undefined || changed.round !== undefined)) {
      const actor = combat.combatant?.actor;
      if (isZero(actor)) await actor.resetActions();
    }
  });

  Hooks.on("deleteCombat", combat => combatRounds.delete(combat.id));

  // Caído (ou Inconsciente, que também fica Caído): a iniciativa vai para o fim se ainda não agiu.
  // O estado anterior viaja nas `options` da atualização para chegar ao mestre ativo, que pode não ser quem alterou.
  Hooks.on("preUpdateActor", (actor, changes, options) => { if (isZero(actor)) options.zeroWasProne = Boolean(actor.system.fx?.prone); });
  Hooks.on("updateActor", async (actor, changes, options) => {
    if (!isActiveGM() || !isZero(actor) || !actor.system.fx?.prone || options?.zeroWasProne !== false) return;
    await moveProneInitiativeLast(actor);
  });
  Hooks.on("updateCombatant", async (combatant, changes) => {
    if (!isActiveGM() || changes.initiative === undefined || !isZero(combatant.actor) || !combatant.actor.system.fx?.prone) return;
    await moveProneInitiativeLast(combatant.actor);
  });

  Hooks.on("updateWorldTime", async time => {
    if (!isActiveGM()) return;
    for (const actor of game.actors) {
      if (!isZero(actor) || !actor.needsWorldTimeUpdate()) continue;
      try { await actor.advanceWorldTime(time); }
      catch (error) { console.error(`Zero | Falha ao avançar o tempo de ${actor.name}.`, error); }
    }
  });

  Hooks.on("preUpdateToken", (token, changes) => {
    if (game.user.isGM || (changes.x === undefined && changes.y === undefined)) return;
    const actor = token.actor;
    if (!isZero(actor)) return;
    const freezing = actor.system.counterCards?.find(card => card.key === "congelamento");
    if (actor.system.conditions?.unconscious || actor.system.counters?.congelamento?.actionBlocked || freezing?.immobilized) {
      ui.notifications.warn("O personagem está inconsciente ou impedido de se mover por Congelamento.");
      return false;
    }
  });
}
