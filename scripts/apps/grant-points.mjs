/**
 * Mestre concede (ou retira) pontos de um ou mais personagens.
 */
import { esc } from "../util.mjs";
import { selectDialog } from "./dialogs.mjs";

const isZeroActor = actor => Boolean(actor?.system?.skillTree);

export async function openGrantPointsDialog(preselected = []) {
  if (!game.user.isGM) return ui.notifications.warn("Somente o mestre pode conceder pontos.");
  const actors = game.actors.filter(actor => isZeroActor(actor) && actor.type === "character");
  if (!actors.length) return ui.notifications.info("Não há personagens Zero no mundo.");
  const ids = new Set(preselected.map(actor => actor.id));
  const rows = actors.map(actor => {
    const owners = game.users.filter(user => !user.isGM && actor.testUserPermission(user, "OWNER")).map(user => user.name).join(", ");
    return `<label class="zero-catalog-row"><input type="checkbox" name="actor" value="${esc(actor.id)}" ${ids.has(actor.id) ? "checked" : ""}> <b>${esc(actor.name)}</b> <small>${owners ? esc(owners) + " · " : ""}pontos: ${actor.system.points.available} disponíveis de ${actor.system.points.total}</small></label>`;
  }).join("");
  const result = await selectDialog({
    title: "Conceder pontos", defaultButton: "grant",
    content: `<div class="zero-dialog"><label>Pontos (use negativo para retirar) <input type="number" name="amount" value="10" autofocus></label><label>Motivo (opcional) <input type="text" name="reason" placeholder="Sessão concluída, missão…"></label><div class="zero-catalog-list">${rows}</div></div>`,
    buttons: { grant: { label: "Conceder" }, cancel: { label: "Cancelar" } }
  });
  if (result?.key !== "grant") return;
  const amount = Number(result.data.get("amount"));
  const picked = result.data.getAll("actor");
  if (!picked.length) return ui.notifications.warn("Selecione ao menos um personagem.");
  for (const id of picked) await game.actors.get(id)?.grantPoints(amount, String(result.data.get("reason") ?? "").trim());
}
