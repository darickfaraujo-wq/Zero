/**
 * Interface e aplicação da importação do grimório.
 */
import { esc } from "../util.mjs";
import { ItemBase } from "../compat.mjs";
import { planItemImport, buildItemUpdate } from "./zero-import.mjs";
import { selectDialog, confirmDialog } from "../apps/dialogs.mjs";
import { ensureWorldPack } from "../documents/origins.mjs";

export const GRIMORIO_PACKS = {
  talent: { name: "zero-grimorio-talentos", label: "Zero | Grimório — Talentos" },
  spell: { name: "zero-grimorio-magias", label: "Zero | Grimório — Magias" },
  equipment: { name: "zero-grimorio-equipamentos", label: "Zero | Grimório — Equipamentos" },
  weapon: { name: "zero-grimorio-equipamentos", label: "Zero | Grimório — Equipamentos" }
};

async function existingFor(destination) {
  if (destination === "world") return { items: game.items.contents, packs: null };
  const packs = {};
  for (const key of new Set(Object.values(GRIMORIO_PACKS).map(entry => entry.name))) {
    const info = Object.values(GRIMORIO_PACKS).find(entry => entry.name === key);
    packs[key] = await ensureWorldPack({ name: info.name, label: info.label });
  }
  const items = [];
  for (const pack of Object.values(packs)) items.push(...await pack.getDocuments());
  return { items, packs };
}

export function summarizePlan(plan) {
  const list = (title, rows) => rows.length ? `<h4>${esc(title)}</h4><ul>${rows.map(row => `<li>${esc(row)}</li>`).join("")}</ul>` : "";
  return `<div class="zero-import-report"><p><b>${plan.creates.length}</b> a criar · <b>${plan.updates.length}</b> a atualizar · <b>${plan.unchanged.length}</b> sem mudanças · <b>${plan.conflicts.length}</b> conflitos · ${plan.skipped.length} ignorados (de ${plan.total}).</p>`
    + list("Conflitos", plan.conflicts.map(entry => `${entry.name}: ${entry.reason}`))
    + list("Avisos", plan.warnings) + list("Ignorados", plan.skipped) + "</div>";
}

export async function importItemPayload(payload, { destination = "world", confirm = false } = {}) {
  if (!game.user.isGM) throw new Error("Somente o mestre pode importar itens.");
  const { items, packs } = await existingFor(destination);
  const plan = planItemImport(payload, items);
  if (confirm && !await confirmDialog({ title: "Confirmar importação", content: summarizePlan(plan), yes: "Importar", no: "Cancelar" })) return null;
  const Item = ItemBase();
  if (plan.creates.length) {
    if (!packs) await Item.createDocuments(plan.creates);
    else {
      const byPack = new Map();
      for (const data of plan.creates) {
        const packName = GRIMORIO_PACKS[data.type]?.name;
        if (!packName) continue;
        byPack.set(packName, [...(byPack.get(packName) ?? []), data]);
      }
      for (const [packName, list] of byPack) await Item.createDocuments(list, { pack: packs[packName].collection });
    }
  }
  for (const { existing, data } of plan.updates) await existing.update(buildItemUpdate(existing, data));
  ui.notifications.info(`Importação concluída: ${plan.creates.length} criado(s), ${plan.updates.length} atualizado(s).`);
  return plan;
}

export async function openItemImportDialog() {
  const first = await selectDialog({
    title: "Importar itens (JSON do grimório)", defaultButton: "preview",
    content: `<div class="zero-dialog">
      <label>Arquivo JSON <input type="file" name="file" accept=".json,application/json"></label>
      <label>…ou cole o JSON <textarea name="text" rows="6" placeholder='{"talentos": [...], "magias": [...], "equipamentos": [...]}'></textarea></label>
      <label>Destino <select name="destination"><option value="world">Diretório de itens do mundo</option><option value="packs">Compêndios "Zero | Grimório"</option></select></label>
      <p class="zero-muted">Reimportar o mesmo arquivo não duplica nada: itens iguais são ignorados e alterados são atualizados.</p></div>`,
    buttons: { preview: { label: "Pré-visualizar" }, cancel: { label: "Cancelar" } }
  });
  if (first?.key !== "preview") return;
  try {
    const file = first.data.get("file");
    const raw = file?.size ? await file.text() : String(first.data.get("text") ?? "");
    if (!raw.trim()) return ui.notifications.warn("Informe um arquivo ou cole o JSON.");
    await importItemPayload(JSON.parse(raw), { destination: first.data.get("destination"), confirm: true });
  } catch (error) {
    console.error("Zero | Falha na importação.", error);
    ui.notifications.error(`Não foi possível importar: ${error.message}`);
  }
}

export async function openQuickWorldItemDialog() {
  const types = [["talent", "Talento"], ["spell", "Magia"], ["weapon", "Arma"], ["equipment", "Equipamento"], ["feature", "Característica"], ["condition", "Condição"], ["modification", "Modificação"], ["damagetype", "Tipo de dano"]];
  const result = await selectDialog({
    title: "Criar item Zero", defaultButton: "create",
    content: `<div class="zero-dialog"><label>Tipo <select name="type">${types.map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}</select></label><label>Nome <input type="text" name="name" value="Novo item"></label></div>`,
    buttons: { create: { label: "Criar" }, cancel: { label: "Cancelar" } }
  });
  if (result?.key !== "create") return;
  const item = await ItemBase().create({ name: String(result.data.get("name") || "Novo item"), type: result.data.get("type") });
  item?.sheet.render(true);
}

