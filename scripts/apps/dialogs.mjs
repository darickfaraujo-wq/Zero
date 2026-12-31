/**
 * Diálogos baseados em DialogV2 (substitui o Dialog legado).
 * O conteúdo NÃO deve conter <form>: o DialogV2 já envolve o conteúdo em um formulário.
 */
import { DialogV2 } from "../compat.mjs";
import { esc, integer } from "../util.mjs";
import { ROLL_MODES } from "../chat/chat.mjs";

/**
 * @param buttons { chave: { label } }
 * @returns {{key: string, data: FormData|null} | null}  null quando a janela for fechada
 */
export async function selectDialog({ title, content, buttons, defaultButton = null, onRender = null, classes = null, width = null }) {
  // Botões com `html`: o rótulo textual (`label`) é o plano B e o HTML entra depois de renderizar,
  // porque o DialogV2 pode exibir a marcação como texto (aparecia o código em vez do nome).
  const htmlButtons = Object.entries(buttons).filter(([, button]) => button.html);
  const fillHtml = root => {
    for (const [action, button] of htmlButtons) {
      const element = root?.querySelector?.(`[data-action="${action}"]`);
      if (element) element.innerHTML = `${button.img ? `<img class="act-img" src="${esc(button.img)}" alt="">` : button.icon ? `<i class="${button.icon}"></i>` : ""}${button.html}`;
    }
  };
  const list = Object.entries(buttons).map(([action, button]) => ({
    action, label: button.label, default: action === defaultButton, ...(button.icon ? { icon: button.icon } : {}), ...(button.class ? { class: button.class } : {}),
    callback: (event, element) => ({ key: action, data: element?.form ? new FormData(element.form) : null })
  }));
  try {
    const result = await DialogV2().wait({ window: { title }, content, buttons: list, rejectClose: false, modal: false, ...(classes ? { classes } : {}), ...(width ? { position: { width } } : {}), ...((onRender || htmlButtons.length) ? { render: (event, dialog) => { const root = dialog.element ?? event.target; fillHtml(root); onRender?.(root); } } : {}) });
    return result && typeof result === "object" ? result : null;
  } catch (error) {
    console.error("Zero | Falha ao abrir o diálogo.", error);
    return null;
  }
}

export async function confirmDialog({ title, content, yes = "Confirmar", no = "Cancelar", defaultYes = false }) {
  const result = await selectDialog({ title, content, buttons: { yes: { label: yes }, no: { label: no } }, defaultButton: defaultYes ? "yes" : "no" });
  return result?.key === "yes";
}

export async function promptText({ title, label, value = "", ok = "Confirmar" }) {
  const result = await selectDialog({
    title, content: `<div class="zero-dialog"><label>${label}<input type="text" name="value" value="${String(value).replace(/"/g, "&quot;")}" autofocus></label></div>`,
    buttons: { ok: { label: ok }, cancel: { label: "Cancelar" } }, defaultButton: "ok"
  });
  if (result?.key !== "ok") return null;
  return String(result.data?.get("value") ?? "").trim() || null;
}

/** Pergunta só as vantagens e desvantagens (acumuláveis; uma vantagem anula uma desvantagem). */
/**
 * `specs`: { choices: [{ name, level }], selected, general } — escolhe a especialização cujo nível entra no teste
 * (`general: true` acrescenta a opção "Nível da dura-mater" (a soma), usada só em testes comuns; o acerto usa a especialização configurada).
 */
export async function askAdvantages(title, { web = null, senses = [], specs = null } = {}) {
  const webBlock = web ? `<details class="zero-fold"><summary>Teia (${web.uses} uso(s) em ${esc(web.name)})</summary><label>Efeito <select name="web"><option value="none">Não usar</option><option value="success">Reduzir a CD em 1 por uso</option><option value="critical">Crítico a partir de 19/18…</option><option value="dice">Exigir 1 dado a menos para o crítico</option></select></label><label>Usos <input type="number" name="webAmount" value="1" min="1" max="${Math.max(1, web.uses)}"></label></details>` : "";
  // Só aparece quando o personagem tem Cego, Surdo ou Mudo: o teste que exige o sentido falha automaticamente.
  const senseBlock = senses.length ? `<label>Teste que exige <select name="sense"><option value="">Nenhum sentido</option>${senses.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join("")}</select></label>` : "";
  const currentMode = game.settings?.get?.("core", "rollMode") || "publicroll";
  const modeBlock = `<label>Modo da rolagem <select name="rollMode">${ROLL_MODES.map(([id, label]) => `<option value="${id}" ${id === currentMode ? "selected" : ""}>${label}</option>`).join("")}</select></label>`;
  const specBlock = specs?.choices?.length
    ? `<label>Especialização <select name="spec">${specs.general ? `<option value="">Nível da dura-mater</option>` : ""}${specs.choices.map(choice => `<option value="${esc(choice.name)}" ${choice.name === specs.selected ? "selected" : ""}>${esc(choice.name)} (nível ${integer(choice.level)})</option>`).join("")}</select></label>` : "";
  const result = await selectDialog({
    title, defaultButton: "roll",
    content: `<div class="zero-dialog">${specBlock}${modeBlock}<label>Vantagens <input type="number" name="adv" value="0" min="0" max="9" autofocus></label><label>Desvantagens <input type="number" name="dis" value="0" min="0" max="9"></label>${senseBlock}${webBlock}</div>`,
    buttons: { roll: { label: "Rolar" }, cancel: { label: "Cancelar" } }
  });
  if (result?.key !== "roll") return null;
  const form = result.data;
  return { advantage: integer(form.get("adv")) - integer(form.get("dis")), sense: form.get("sense") || null, spec: form.get("spec") || null, rollMode: form.get("rollMode") || null, web: { type: form.get("web") ?? "none", amount: integer(form.get("webAmount"), 1) } };
}

/**
 * Pergunta se esta atividade consumível gasta o valor dela agora e quanto. Retorna { key: "consume" | "skip", amount } ou null
 * (cancelado). A quantidade começa no gasto por uso e pode ser ajustada (útil para dinheiro, balas etc.).
 */
export async function askConsume({ title, amount, value, max }) {
  const enough = value >= amount;
  const fmt = number => String(Math.round(number * 100) / 100).replace(".", ",");
  const result = await selectDialog({
    title, defaultButton: enough ? "consume" : "skip",
    content: `<div class="zero-dialog"><p>Restante: <b>${fmt(value)}</b>${max > 0 ? ` / ${fmt(max)}` : ""} · este uso gasta <b>${fmt(amount)}</b></p><label>Quantidade a gastar <input type="number" name="amount" min="0" max="${value}" step="any" value="${amount}"></label></div>`,
    buttons: { ...(enough ? { consume: { label: "Consumir" } } : {}), skip: { label: "Não consumir" }, cancel: { label: "Cancelar" } }
  });
  if (result?.key !== "consume" && result?.key !== "skip") return null;
  const typed = Number(result.data?.get?.("amount"));
  return { key: result.key, amount: Number.isFinite(typed) && typed >= 0 ? typed : amount };
}

/** Pergunta quanto reabastecer (vazio = até o máximo). Retorna o texto digitado ("" = encher) ou null (cancelado). */
export async function askRefill({ title, value, max }) {
  const fmt = number => String(Math.round(number * 100) / 100).replace(".", ",");
  const result = await selectDialog({
    title, defaultButton: "ok",
    content: `<div class="zero-dialog"><p>Restante: <b>${fmt(value)}</b>${max > 0 ? ` / ${fmt(max)}` : ""}</p><label>Quanto reabastecer? (vazio = encher)<input type="number" name="amount" min="0" step="any" autofocus></label></div>`,
    buttons: { ok: { label: "Reabastecer" }, cancel: { label: "Cancelar" } }
  });
  return result?.key === "ok" ? String(result.data?.get("amount") ?? "").trim() : null;
}
