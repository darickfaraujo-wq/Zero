/**
 * Durações de condições e marcas acompanhando o combate (roda só no mestre ativo).
 * Vale para quem está no combate e para qualquer ficha ou token com contagem, mesmo fora do rastreador.
 */
import { combatState } from "../rules/duration.mjs";
import { isActiveGM } from "../compat.mjs";

const isZero = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);

/** Combate iniciado em que o personagem está; sem isso, o combate ativo em andamento. */
export function combatOf(actor) {
  const combats = [...(game.combats ?? [])].filter(combat => combat.started);
  const mine = combats.filter(combat => [...combat.combatants].some(entry => entry.actor === actor || entry.actor?.uuid === actor?.uuid));
  return mine.find(combat => combat.active) ?? mine[0] ?? combats.find(combat => combat.active) ?? null;
}

/** Todos os personagens que podem ter contagem: combatentes, fichas do mundo e tokens não vinculados das cenas. */
function trackedActors(combat) {
  const found = new Map();
  const add = actor => { if (isZero(actor) && actor.effectTimers?.length) found.set(actor.uuid, actor); };
  for (const combatant of combat?.combatants ?? []) add(combatant.actor);
  for (const actor of game.actors) add(actor);
  for (const scene of game.scenes) for (const token of scene.tokens) if (!token.actorLink) add(token.actor);
  return [...found.values()];
}

let queue = Promise.resolve(); // mudanças de turno em sequência são processadas uma de cada vez
const enqueue = task => { queue = queue.then(task).catch(error => console.error("Zero | Falha ao contar as durações.", error)); return queue; };

export function registerDurationHooks() {
  Hooks.on("updateCombat", (combat, changed) => {
    if (!isActiveGM() || !combat.started || (changed.round === undefined && changed.turn === undefined)) return;
    const state = combatState(combat);
    enqueue(async () => { for (const actor of trackedActors(combat)) await actor.syncEffectTimers(state); });
  });
  Hooks.on("deleteCombat", combat => {
    if (!isActiveGM()) return;
    enqueue(async () => { for (const actor of trackedActors(combat)) await actor.endEffectTimers(combat.id); });
  });
}
