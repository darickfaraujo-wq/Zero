/**
 * Mensagens de chat do sistema (criação e botões interativos).
 */
import { ChatMessageClass } from "../compat.mjs";
import { cardShell } from "./cards.mjs";
import { askAdvantages } from "../apps/dialogs.mjs";
import { needsOwnHitRoll } from "../rules/activities.mjs";
import { refillConsumable } from "../documents/activities.mjs";
import { askRefill } from "../apps/dialogs.mjs";
import { consumableState } from "../rules/activities.mjs";

/** Publica um cartão. `body` já deve estar escapado (use os builders de cards.mjs). */
export function chat(actor, title, body, { rolls = [], kind = "", subtitle = "", whisper = null } = {}) {
  const data = {
    speaker: ChatMessageClass().getSpeaker({ actor }),
    content: cardShell(title, body, { kind, subtitle })
  };
  if (rolls.length) { data.rolls = rolls; data.sound = CONFIG.sounds?.dice; }
  if (whisper) data.whisper = whisper;
  return ChatMessageClass().create(data);
}

async function actorFrom(button) {
  const actor = await fromUuid(button.dataset.actorUuid);
  return actor?.system?.skillTree ? actor : null;
}

/** Liga os botões dos cartões (hook renderChatMessageHTML — `html` é um HTMLElement). */
export function activateChatListeners(message, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  const bind = (selector, handler) => root.querySelectorAll(selector).forEach(button => {
    button.addEventListener("click", async event => {
      event.preventDefault();
      const target = event.currentTarget;
      if (target.disabled) return;
      target.disabled = true;
      try {
        const done = await handler(target);
        if (done === false) target.disabled = false;
      } catch (error) {
        console.error("Zero | Falha em botão de chat.", error);
        target.disabled = false;
        ui.notifications.error(error.message);
      }
    });
  });

  bind("[data-zero-interaction]", async button => {
    if (!game.user.isGM) { ui.notifications.warn("Somente o mestre confirma consequências de interações."); return false; }
    const actor = await actorFrom(button);
    if (!actor) return false;
    await actor.resolveInteraction(button.dataset.zeroInteraction);
  });
  bind("[data-zero-success]", async button => {
    const actor = await actorFrom(button);
    if (!actor?.isOwner) { ui.notifications.warn("Somente alguém com permissão de edição pode confirmar este sucesso."); return false; }
    await actor.confirmDuraSuccess(button.dataset.zeroSuccess);
  });
  bind("[data-zero-apply]", async button => {
    const actor = await actorFrom(button);
    if (!actor || (!actor.isOwner && !game.user.isGM)) { ui.notifications.warn("Somente quem controla quem usou a atividade pode aplicá-la."); return false; }
    await actor.applyPending(button.dataset.zeroApply);
    return false; // o botão continua disponível: dá para aplicar em outros alvos
  });
  bind("[data-zero-refill]", async button => {
    const actor = await actorFrom(button);
    if (!actor || (!actor.isOwner && !game.user.isGM)) { ui.notifications.warn("Somente quem controla o personagem pode reabastecer."); return false; }
    const item = await fromUuid(button.dataset.itemUuid);
    const activityId = button.dataset.zeroRefill, store = consumableState(item?.system?.activities?.[activityId]);
    if (!item || item.parent?.uuid !== actor.uuid || !store) { ui.notifications.warn("A atividade consumível não existe mais neste item."); return false; }
    const answer = await askRefill({ title: `${item.name}: ${item.system.activities[activityId].name}`, value: store.value, max: store.max });
    if (answer === null) return false;
    await refillConsumable(item, activityId, answer);
    return false; // o botão continua disponível
  });
  bind("[data-zero-call]", async button => {
    const actor = await actorFrom(button);
    if (!actor || (!actor.isOwner && !game.user.isGM)) { ui.notifications.warn("Somente quem controla quem usou a atividade pode continuar esta sequência."); return false; }
    const item = await fromUuid(button.dataset.itemUuid);
    const activityId = button.dataset.zeroCall;
    if (!item || item.parent?.uuid !== actor.uuid || !item.system?.activities?.[activityId]) {
      ui.notifications.warn("A atividade encadeada não existe mais neste item.");
      return false;
    }
    // Atividade chamada: não conjura de novo, não cobra o custo-base do item nem gasta outra ação.
    const child = item.system.activities[activityId];
    const parent = (actor.system.pendingAttacks ?? []).find(entry => entry.id === button.dataset.parentPending) ?? null;
    let advantage = 0, spec = null;
    if (needsOwnHitRoll(child, parent)) {
      const skill = child.attack?.skill || (item.type === "spell" ? "precisao_magica" : "acerto_armado");
      const choices = actor.specChoices(skill, { owned: true });
      const preferred = choices.find(choice => choice.name === child.attack?.spec)?.name ?? [...choices].sort((a, b) => b.level - a.level)[0]?.name;
      const asked = await askAdvantages(`${item.name}: ${child.name || "Atividade"}`, { specs: { choices, selected: preferred, general: false } });
      if (!asked) return false;
      advantage = asked.advantage; spec = asked.spec;
    }
    const used = await actor.useActivity(item, activityId, { advantage, spec, called: true, parentPendingId: parent?.id ?? null });
    if (used === null || used === false) return false;
  });
}
