/**
 * Montagem (pura) do HTML dos cartões de chat. Todo texto dinâmico passa por esc().
 */
import { esc, signed } from "../util.mjs";

export const RESULT_LABELS = { critical: "Sucesso crítico", success: "Sucesso", failure: "Falha", fumble: "Erro crítico" };
const MODE_LABELS = { advantage: "Vantagem", disadvantage: "Desvantagem", normal: "" };

export function cardShell(title, body, { kind = "", subtitle = "" } = {}) {
  return `<article class="zero-chat ${esc(kind)}"><header><h3>${esc(title)}</h3>${subtitle ? `<small>${esc(subtitle)}</small>` : ""}</header>${body}</article>`;
}

/** Cartão padrão de um teste d20: dados, modificadores, CD e classificação. */
export function testBodyHtml({ dice, chosen, modifier, total, dc, classification, mode = "normal", parts = [], notes = [], hideDc = false }) {
  const diceHtml = dice.map(value => `<span class="die${value === chosen ? " picked" : ""}">${esc(value)}</span>`).join("");
  const breakdown = [`${chosen}`, ...parts.filter(part => part.value).map(part => `${signed(part.value)} ${part.label}`)];
  const label = RESULT_LABELS[classification] ?? classification;
  return `<div class="zero-roll">
    <div class="zero-roll-dice" title="${esc(MODE_LABELS[mode] || "Normal")}">${diceHtml}${MODE_LABELS[mode] ? `<em>${esc(MODE_LABELS[mode])}</em>` : ""}</div>
    <div class="zero-roll-total"><b>${esc(total)}</b>${hideDc ? "" : `<small>vs CD ${esc(dc)}</small>`}</div>
    <div class="zero-roll-breakdown">${esc(breakdown.join(" "))} = ${esc(total)}</div>
    ${hideDc && !["critical", "fumble"].includes(classification) ? "" : `<div class="zero-roll-result ${esc(classification)}">${esc(label)}</div>`}
    ${notes.length ? `<ul class="zero-roll-notes">${notes.map(note => `<li>${esc(note)}</li>`).join("")}</ul>` : ""}
  </div>`;
}

/** Linha compacta para testes em lote (Constituição periódica etc.). */
export function checkLineHtml({ roll, modifier, total, dc, success }) {
  return `${esc(roll)} ${esc(signed(modifier))} = ${esc(total)}${dc !== undefined ? ` vs CD ${esc(dc)}` : ""} (${success ? "sucesso" : "falha"})`;
}

export function chatButton({ attr, value, actorUuid, itemUuid = "", label, extra = "" }) {
  const item = itemUuid ? ` data-item-uuid="${esc(itemUuid)}"` : "";
  return `<button type="button" class="zero-chat-button" data-${esc(attr)}="${esc(value)}" data-actor-uuid="${esc(actorUuid)}"${item} ${extra}>${esc(label)}</button>`;
}
