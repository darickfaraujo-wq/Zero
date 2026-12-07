/**
 * Regras de efeito das feridas (só o mestre). Nenhuma regra vem pré-definida: o mestre cria as que quiser,
 * por exemplo "toda ferida reduz 1% do Sangue por rodada".
 */
import { ZERO_ID, COUNTER_DEFINITIONS } from "../data/zero-data.mjs";
import { esc, n } from "../util.mjs";
import { newWoundRule, WOUND_INTERVAL_LABELS, WOUND_TARGETS } from "../rules/wounds.mjs";
import { selectDialog } from "./dialogs.mjs";

const SEVERITIES = [["", "Qualquer"], ["wound", "Ferida ou pior"], ["light-scar", "Cicatriz leve ou pior"], ["deep-scar", "Somente cicatriz profunda"]];
const options = (list, selected) => list.map(([id, label]) => `<option value="${esc(id)}" ${id === selected ? "selected" : ""}>${esc(label)}</option>`).join("");

function row(rule, index) {
  const aspects = Object.entries(COUNTER_DEFINITIONS).map(([key, def]) => [key, def.label]);
  return `<fieldset class="zero-rule" data-row="${index}">
    <legend><label class="check"><input type="checkbox" name="r${index}_enabled" ${rule.enabled !== false ? "checked" : ""}> Ativa</label> <button type="button" class="mini" data-del-rule="${index}" title="Remover regra"><i class="fa-solid fa-trash"></i></button></legend>
    <input type="hidden" name="r${index}_id" value="${esc(rule.id)}">
    <label>Nome <input type="text" name="r${index}_label" value="${esc(rule.label)}"></label>
    <label>Quando <select name="r${index}_interval">${options(Object.entries(WOUND_INTERVAL_LABELS), rule.interval)}</select></label>
    <label>Efeito em <select name="r${index}_target">${options(Object.entries(WOUND_TARGETS), rule.target)}</select></label>
    <label>Aspecto <select name="r${index}_aspect">${options(aspects, rule.aspect)}</select></label>
    <label>Quantidade <input type="number" step="any" min="0" name="r${index}_amount" value="${n(rule.amount)}"></label>
    <label>Unidade <select name="r${index}_unit">${options([["percent", "% do máximo"], ["value", "pontos"]], rule.unit)}</select></label>
    <label>Sentido <select name="r${index}_direction">${options([["decrease", "Diminui"], ["increase", "Aumenta"]], rule.direction)}</select></label>
    <label>Gravidade mínima <select name="r${index}_minSeverity">${options(SEVERITIES, rule.minSeverity ?? "")}</select></label>
    <label class="check"><input type="checkbox" name="r${index}_perWound" ${rule.perWound !== false ? "checked" : ""}> Multiplica por ferida</label>
    <label class="check"><input type="checkbox" name="r${index}_onlyUntreated" ${rule.onlyUntreated ? "checked" : ""}> Só feridas não tratadas</label>
  </fieldset>`;
}

export async function openWoundEffectsDialog() {
  if (!game.user.isGM) return ui.notifications.warn("Somente o mestre define os efeitos das feridas.");
  const rules = (game.settings.get(ZERO_ID, "woundEffects") ?? []).map(rule => ({ ...rule }));
  let counter = rules.length;
  const result = await selectDialog({
    title: "Efeitos das feridas", defaultButton: "save",
    content: `<div class="zero-dialog zero-rules-dialog"><p class="zero-muted">Cada regra vale para as feridas que ainda não terminaram de curar. Sem regras, as feridas não afetam a Vida nem os aspectos.</p><div class="zero-rule-list">${rules.map(row).join("")}</div><button type="button" class="mini primary" data-add-rule><i class="fa-solid fa-plus"></i> Adicionar regra</button></div>`,
    buttons: { save: { label: "Salvar" }, cancel: { label: "Cancelar" } },
    onRender: element => {
      const list = element.querySelector(".zero-rule-list");
      element.addEventListener("click", event => {
        const del = event.target.closest("[data-del-rule]");
        if (del) { event.preventDefault(); del.closest(".zero-rule")?.remove(); }
        if (event.target.closest("[data-add-rule]")) { event.preventDefault(); list.insertAdjacentHTML("beforeend", row(newWoundRule(), counter++)); }
      });
    }
  });
  if (result?.key !== "save") return null;
  const form = result.data, indexes = new Set();
  for (const key of form.keys()) { const match = key.match(/^r(\d+)_id$/); if (match) indexes.add(Number(match[1])); }
  const saved = [...indexes].sort((a, b) => a - b).map(index => ({
    id: String(form.get(`r${index}_id`)), label: String(form.get(`r${index}_label`) ?? "Regra").trim() || "Regra", enabled: form.get(`r${index}_enabled`) === "on",
    interval: String(form.get(`r${index}_interval`)), target: String(form.get(`r${index}_target`)), aspect: String(form.get(`r${index}_aspect`)),
    amount: Math.max(0, n(form.get(`r${index}_amount`))), unit: String(form.get(`r${index}_unit`)), direction: String(form.get(`r${index}_direction`)),
    minSeverity: String(form.get(`r${index}_minSeverity`) ?? ""), perWound: form.get(`r${index}_perWound`) === "on", onlyUntreated: form.get(`r${index}_onlyUntreated`) === "on"
  }));
  await game.settings.set(ZERO_ID, "woundEffects", saved);
  ui.notifications.info(`${saved.length} regra(s) de efeito das feridas salvas.`);
  return saved;
}
