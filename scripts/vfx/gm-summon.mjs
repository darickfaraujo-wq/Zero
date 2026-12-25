/**
 * Ferramentas do mestre fora das atividades: invocar uma criatura (um NPC que surge), teletransportar tokens ou fazê-los desaparecer, tudo com
 * a animação e o som de um estilo (portal, terra, chamas, sombras, luz ou gelo) e, se quiser, deixando o efeito no chão.
 * Abre por `game.zero.api.gmSummon()` (use numa macro), pelo botão do diretório de Atores ou pelo botão «Teletransportar» do HUD do token.
 */
import { esc, n } from "../util.mjs";
import { selectDialog } from "../apps/dialogs.mjs";
import { pickLocation } from "./placement.mjs";
import { performSummon, creatureSquares } from "./summon.mjs";
import { broadcast } from "./animations.mjs";
import { clearZones } from "./zones.mjs";
import { SOUND_OPTIONS } from "./sounds.mjs";
import { SUMMON_STYLES, SUMMON_DISPOSITIONS, summonColor, summonSound } from "../rules/summon.mjs";

const warn = message => { ui.notifications.warn(message); return null; };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const options = (list, selected = "") => list.map(([id, label]) => `<option value="${esc(id)}" ${String(id) === String(selected) ? "selected" : ""}>${esc(label)}</option>`).join("");
let lastStyle = "circle";

/** Efeito (animação + som) do estilo num ponto. */
const effectAt = (style, point, sound = "") => broadcast({ sceneId: canvas.scene.id, preset: `summon-${style}`, color: summonColor(style), sound: sound || summonSound(style), from: point, to: point, hit: true });
const centerOf = token => ({ x: token.x + (token.width * canvas.grid.size) / 2, y: token.y + (token.height * canvas.grid.size) / 2 });

/** Teletransporta tokens: somem no ponto de origem, reaparecem no destino (mantendo as posições entre eles). */
export async function teleportTokens(tokens, { style = lastStyle, sound = "", destination = null } = {}) {
  if (!tokens.length) return warn("Selecione ao menos um token para teletransportar.");
  const grid = canvas.grid.size, docs = tokens.map(token => token.document ?? token);
  const size = Math.max(2, ...docs.map(doc => Math.max(doc.width, doc.height)));
  const target = destination ?? await pickLocation({ size, color: summonColor(style), message: "Teletransporte: clique no destino (botão direito ou Esc cancela)." });
  if (!target) return null;
  const centers = docs.map(centerOf), group = { x: centers.reduce((sum, c) => sum + c.x, 0) / centers.length, y: centers.reduce((sum, c) => sum + c.y, 0) / centers.length };
  const originals = docs.map(doc => n(doc.alpha, 1));
  centers.forEach(c => effectAt(style, c, sound));
  await wait(450); await Promise.all(docs.map(doc => doc.update({ alpha: 0 })));
  await wait(500);
  await Promise.all(docs.map((doc, i) => doc.update({ x: Math.round(target.x + centers[i].x - group.x - doc.width * grid / 2), y: Math.round(target.y + centers[i].y - group.y - doc.height * grid / 2) }, { animate: false })));
  centers.forEach((c, i) => effectAt(style, { x: target.x + c.x - group.x, y: target.y + c.y - group.y }, sound));
  await wait(750); await Promise.all(docs.map((doc, i) => doc.update({ alpha: originals[i] || 1 })));
  return true;
}

/** Faz os tokens desaparecerem com o efeito (e os remove da cena). */
export async function banishTokens(tokens, { style = lastStyle, sound = "" } = {}) {
  if (!tokens.length) return warn("Selecione ao menos um token.");
  const docs = tokens.map(token => token.document ?? token);
  docs.forEach(doc => effectAt(style, centerOf(doc), sound));
  await wait(450); await Promise.all(docs.map(doc => doc.update({ alpha: 0 })));
  await wait(700); await Promise.all(docs.map(doc => doc.delete()));
  return true;
}

/** Janela do mestre: invocar, teletransportar ou fazer desaparecer. */
export async function openGmSummon({ actorUuid: preset = "" } = {}) {
  if (!game.user.isGM) return warn("Só o mestre pode usar esta ferramenta.");
  if (!canvas?.scene) return warn("Abra uma cena para usar esta ferramenta.");
  const actors = game.actors.filter(actor => !actor.getFlag?.(ZERO_ID_FLAG, "mapItemHolder")).map(actor => [actor.uuid, actor.name]).sort((a, b) => a[1].localeCompare(b[1], "pt"));
  const selected = canvas.tokens.controlled;
  const asked = await selectDialog({
    title: "Invocar / teletransportar (mestre)", defaultButton: "go",
    content: `<div class="zero-dialog zero-gm-summon">
      <label>O que fazer <select name="mode"><option value="summon">Invocar uma criatura</option><option value="teleport" ${selected.length && !preset ? "selected" : ""}>Teletransportar os tokens selecionados (${selected.length})</option><option value="banish">Fazer os tokens selecionados desaparecerem</option><option value="clearzones">Remover as áreas em campo desta cena (magias de área)</option></select></label>
      <label>Criatura (invocar) <select name="actor"><option value="">— ficha do token selecionado —</option>${options(actors, preset)}</select></label>
      <label>Quantidade (invocar) <input type="number" name="count" min="1" max="17" value="1"></label>
      <label>Estilo do efeito <select name="style">${options(SUMMON_STYLES.map(([id, name]) => [id, name]), lastStyle)}</select></label>
      <label>Som <select name="sound">${options(SOUND_OPTIONS)}</select></label>
      <label>Disposição (invocar) <select name="disposition">${options(SUMMON_DISPOSITIONS)}</select></label>
      <label class="check"><input type="checkbox" name="keep"> Manter o efeito no chão (invocar)</label>
      <label>Efeito no chão <select name="decal"><option value="">Do estilo escolhido</option>${options(SUMMON_STYLES.map(([id, name]) => [id, name]))}</select></label>
      <label>Tamanho do efeito no chão (× a criatura) <input type="number" name="scale" min="0.8" max="1.6" step="0.1" value="1.3"></label>
    </div>`,
    buttons: { go: { label: "Continuar" }, cancel: { label: "Cancelar" } }
  });
  if (asked?.key !== "go") return null;
  const form = asked.data, mode = form.get("mode"), style = form.get("style") || "circle", sound = form.get("sound") || "";
  lastStyle = style;
  if (mode === "teleport") return teleportTokens([...canvas.tokens.controlled], { style, sound });
  if (mode === "banish") return banishTokens([...canvas.tokens.controlled], { style, sound });
  if (mode === "clearzones") { const total = await clearZones(); ui.notifications.info(total ? `${total} área(s) removida(s).` : "Não há áreas em campo nesta cena."); return total; }
  const actorUuid = form.get("actor") || canvas.tokens.controlled[0]?.actor?.uuid;
  if (!actorUuid) return warn("Escolha a criatura ou selecione um token cuja ficha será usada.");
  const source = await fromUuid(actorUuid);
  if (!source) return warn("A criatura escolhida não existe mais.");
  const count = Math.max(1, n(form.get("count"), 1)), size = creatureSquares(source);
  const point = await pickLocation({ size: Math.max(1, size) * Math.ceil(Math.sqrt(count)), color: summonColor(style), message: `Invocar ${source.name}: clique no mapa (botão direito ou Esc cancela).` });
  if (!point) return null;
  const result = await performSummon({ actorUuid, sceneId: canvas.scene.id, x: point.x, y: point.y, count, style, disposition: form.get("disposition"), sound, byUuid: null, label: source.name, keep: { enabled: form.get("keep") === "on", decal: form.get("decal") || "", image: "", scale: n(form.get("scale"), 1.3) } });
  ui.notifications.info(`Invocado: ${(result?.names ?? [source.name]).join(", ")}.`);
  return result;
}
const ZERO_ID_FLAG = "zero";

export function registerGmSummon() {
  // Menu de contexto do diretório de Atores: «Invocar no mapa» (mestre)
  const entry = () => ({ name: "Invocar no mapa", icon: '<i class="fa-solid fa-hat-wizard"></i>', condition: () => game.user.isGM, callback: item => { const id = item?.dataset?.entryId ?? item?.data?.("entryId") ?? item?.[0]?.dataset?.entryId, actor = game.actors.get(id); if (actor) openGmSummon({ actorUuid: actor.uuid }); } });
  for (const hook of ["getActorContextOptions", "getActorDirectoryEntryContext"]) Hooks.on(hook, (app, options) => { if (Array.isArray(options)) options.push(entry()); });

  Hooks.on("renderTokenHUD", (hud, html) => {
    if (!game.user.isGM) return;
    const doc = hud.document ?? hud.object?.document;
    if (!doc || doc.flags?.zero?.mapItem) return;
    const root = html instanceof HTMLElement ? html : html?.[0], column = root?.querySelector?.(".col.right") ?? root;
    if (!column || column.querySelector(".zero-teleport")) return;
    const button = document.createElement("button");
    button.type = "button"; button.className = "control-icon zero-teleport"; button.dataset.tooltip = "Teletransportar (mestre)"; button.setAttribute("aria-label", "Teletransportar");
    button.innerHTML = '<i class="fa-solid fa-wand-sparkles"></i>';
    button.addEventListener("click", async event => { event.preventDefault(); event.stopPropagation(); const selected = canvas.tokens.controlled.length ? [...canvas.tokens.controlled] : [hud.object]; hud.close?.(); try { await teleportTokens(selected); } catch (error) { console.error("Zero | Falha ao teletransportar.", error); ui.notifications.error(error.message); } });
    column.append(button);
  });
}
