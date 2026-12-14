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

/** Modos de rolagem: o primeiro é o público; os outros seguem os do Foundry (privada para o mestre, cega, só para mim). */
export const ROLL_MODES = [["publicroll", "Pública"], ["gmroll", "Privada (só o mestre vê)"], ["blindroll", "Cega (nem você vê)"], ["selfroll", "Só para mim"]];

const gmIds = () => [...(game.users?.filter?.(user => user.isGM) ?? [])].map(user => user.id);

/** Aplica o modo de rolagem à mensagem (usa o do Foundry quando existe; senão, o equivalente). */
export function applyRollMode(data, mode) {
  const rollMode = mode || game.settings?.get?.("core", "rollMode") || "publicroll";
  const Chat = ChatMessageClass();
  if (typeof Chat.applyRollMode === "function") { Chat.applyRollMode(data, rollMode); return data; }
  const self = game.user?.id;
  if (rollMode === "gmroll") data.whisper = [...new Set([...gmIds(), self].filter(Boolean))];
  else if (rollMode === "blindroll") { data.whisper = gmIds(); data.blind = true; }
  else if (rollMode === "selfroll") data.whisper = [self].filter(Boolean);
  return data;
}

/** Avisos de mudança de ficha (evolução, status, marcas, pontos…) só aparecem para mestres. */
export const GM_ONLY_TITLES = /^(Criação concluída|Sucesso confirmado|Recuperação de (essência|sobrecarga)|Condição (aplicada|removida)|Marca (renovada|no corpo|usada|esgotada)|Itens inseridos|Pontos (concedidos|retirados)|Interação (ativada|desativada)|Ferida tratada)\b|: (tentativa comprada|tentativas|sucesso comprado|aprendida|aprendido|esquecido|evolução|treino|nível .*)$/;

/**
 * Publica um cartão. `body` já deve estar escapado (use os builders de cards.mjs).
 * `gmOnly` (ou um título de mudança de ficha) manda só para os mestres; `rollMode` aplica rolagem privada/cega/só para mim.
 */
export function chat(actor, title, body, { rolls = [], kind = "", subtitle = "", whisper = null, gmOnly = null, rollMode = null } = {}) {
  const data = {
    speaker: ChatMessageClass().getSpeaker({ actor }),
    content: cardShell(title, body, { kind, subtitle })
  };
  if (rolls.length) { data.rolls = rolls; data.sound = CONFIG.sounds?.dice; }
  if (whisper) data.whisper = whisper;
  else if (gmOnly ?? GM_ONLY_TITLES.test(String(title))) data.whisper = gmIds();
  else if (rolls.length || rollMode) applyRollMode(data, rollMode);
  return ChatMessageClass().create(data);
}

async function actorFrom(button) {
  const actor = await fromUuid(button.dataset.actorUuid);
  return actor?.system?.skillTree ? actor : null;
}

/** Liga os botões dos cartões (hook renderChatMessageHTML — `html` é um HTMLElement). */
export function activateChatListeners(message, html) {
  // confirmar acerto/sucesso é coisa de mestre: o botão nem aparece para jogadores (o valor e o dano continuam)
  if (!game.user?.isGM) html.querySelectorAll?.("[data-gm-only]").forEach(element => element.remove());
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
    if (!game.user.isGM) { ui.notifications.warn("Somente o mestre pode confirmar acertos e sucessos."); return false; }
    if (!actor) return false;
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
    let advantage = 0, spec = null, rollMode = null;
    if (needsOwnHitRoll(child, parent)) {
      const asked = await askAdvantages(`${item.name}: ${child.name || "Atividade"}`);
      if (!asked) return false;
      advantage = asked.advantage; rollMode = asked.rollMode;
      // a especialização é a configurada na atividade

    }
    const used = await actor.useActivity(item, activityId, { advantage, spec, rollMode, called: true, parentPendingId: parent?.id ?? null });
    if (used === null || used === false) return false;
  });
}
