/**
 * Escolha de um ponto no mapa: um círculo acompanha o mouse (encaixado na grade); clique escolhe, botão direito ou Esc cancela.
 */
import { ADD_BLEND } from "./placement-helpers.mjs";
import { zoneGeometry, shapePath } from "../rules/shapes.mjs";

/** Retorna { x, y } (centro, em pixels da cena) ou null se cancelado. `size` em casas da grade (diâmetro do círculo). */
export function pickLocation({ size = 1, shape = "circle", width = 0, height = 0, color = 0xc9a0ff, message = "Clique no mapa para escolher o local (botão direito ou Esc cancela)." } = {}) {
  return new Promise(resolve => {
    if (!canvas?.ready || !canvas.scene) { ui.notifications.warn("Abra uma cena para escolher o local."); resolve(null); return; }
    const grid = canvas.grid?.size ?? 100, radius = (shape === "circle" && width ? width : Math.max(0.5, size)) * grid / 2;
    const layer = new PIXI.Container(); layer.eventMode = "none";
    const ghost = new PIXI.Graphics(); layer.addChild(ghost); canvas.interface.addChild(layer);
    const view = canvas.app.view;
    let point = null;
    // áreas de tamanho par ficam centradas nos cantos da grade; de tamanho ímpar, no centro das casas
    const evenW = Math.round(width || size) % 2 === 0, evenH = Math.round((shape === "rect" ? height || width : width || size)) % 2 === 0;
    const toScene = event => {
      const raw = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
      try {
        const center = canvas.grid.getSnappedPoint(raw, { mode: CONST.GRID_SNAPPING_MODES.CENTER }), corner = canvas.grid.getSnappedPoint(raw, { mode: CONST.GRID_SNAPPING_MODES.VERTEX });
        return { x: evenW ? corner.x : center.x, y: evenH ? corner.y : center.y };
      } catch { return raw; }
    };
    const draw = at => {
      ghost.clear();
      if (shape === "rect") { const w = width * grid, h = (height || width) * grid; ghost.lineStyle(3, color, 0.95).beginFill(color, 0.14).drawRect(at.x - w / 2, at.y - h / 2, w, h).endFill(); ghost.lineStyle(1.5, 0xffffff, 0.5).drawRect(at.x - w / 2 + 4, at.y - h / 2 + 4, w - 8, h - 8); return; }
      ghost.lineStyle(3, color, 0.95).beginFill(color, 0.14).drawCircle(at.x, at.y, radius).endFill();
      ghost.lineStyle(1.5, 0xffffff, 0.6).drawCircle(at.x, at.y, radius * 0.55);
      ghost.blendMode = ADD_BLEND();
    };
    const finish = value => {
      view.removeEventListener("pointermove", onMove, true); view.removeEventListener("pointerdown", onDown, true); view.removeEventListener("contextmenu", onContext, true);
      window.removeEventListener("keydown", onKey, true);
      layer.destroy({ children: true });
      resolve(value);
    };
    const onMove = event => { point = toScene(event); draw(point); };
    const onDown = event => {
      if (event.button !== 0) return;
      event.preventDefault(); event.stopImmediatePropagation();
      finish(point ?? toScene(event));
    };
    const onContext = event => { event.preventDefault(); event.stopImmediatePropagation(); finish(null); };
    const onKey = event => { if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); finish(null); } };
    view.addEventListener("pointermove", onMove, true); view.addEventListener("pointerdown", onDown, true); view.addEventListener("contextmenu", onContext, true);
    window.addEventListener("keydown", onKey, true);
    ui.notifications.info(message);
  });
}

/** Escolhe onde a área fica (ponto) ou para onde ela aponta (a partir de quem usa): { x, y, angle } ou null. */
export function pickArea(zone, { origin = null, tokenRadius = 0, color = 0xffd27a, message = "" } = {}) {
  return new Promise(resolve => {
    if (!canvas?.ready || !canvas.scene) { ui.notifications.warn("Abra uma cena para escolher o local."); resolve(null); return; }
    const grid = canvas.grid?.size ?? 100, ghost = new PIXI.Graphics(), view = canvas.app.view;
    ghost.eventMode = "none"; canvas.interface.addChild(ghost);
    const even = value => Math.round(value) % 2 === 0;
    const toChoice = event => {
      const raw = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
      if (origin) { const step = Math.PI / 24; return { x: origin.x, y: origin.y, angle: Math.round(Math.atan2(raw.y - origin.y, raw.x - origin.x) / step) * step }; }
      try {
        const mode = CONST.GRID_SNAPPING_MODES;
        const center = canvas.grid.getSnappedPoint(raw, { mode: mode.CENTER }), corner = canvas.grid.getSnappedPoint(raw, { mode: mode.VERTEX });
        const across = zone.shape === "rect" || zone.shape === "circle";
        const w = Number(zone.width) || 1, h = zone.shape === "rect" ? Number(zone.height) || w : w;
        return { x: across && even(w) ? corner.x : center.x, y: across && even(h) ? corner.y : center.y, angle: 0 };
      } catch { return { ...raw, angle: 0 }; }
    };
    let choice = null;
    const draw = () => {
      const geom = zoneGeometry(zone, choice, grid, { angle: choice.angle, tokenRadius });
      ghost.clear(); ghost.lineStyle(3, color, 0.95).beginFill(color, 0.16); shapePath(ghost, geom); ghost.endFill();
    };
    const finish = value => {
      view.removeEventListener("pointermove", onMove, true); view.removeEventListener("pointerdown", onDown, true); view.removeEventListener("contextmenu", onContext, true);
      window.removeEventListener("keydown", onKey, true);
      ghost.destroy(); resolve(value);
    };
    const onMove = event => { choice = toChoice(event); draw(); };
    const onDown = event => { if (event.button !== 0) return; event.preventDefault(); event.stopImmediatePropagation(); finish(toChoice(event)); };
    const onContext = event => { event.preventDefault(); event.stopImmediatePropagation(); finish(null); };
    const onKey = event => { if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); finish(null); } };
    view.addEventListener("pointermove", onMove, true); view.addEventListener("pointerdown", onDown, true); view.addEventListener("contextmenu", onContext, true);
    window.addEventListener("keydown", onKey, true);
    ui.notifications.info(message);
  });
}

/** Minimiza a ficha aberta do personagem enquanto se escolhe o local no mapa e a reabre onde estava. */
export async function withSheetMinimized(actor, task) {
  const sheet = actor?.sheet, wasOpen = Boolean(sheet?.rendered) && !sheet.minimized;
  if (wasOpen) { try { await sheet.minimize?.(); } catch (error) { console.warn("Zero | Não foi possível minimizar a ficha.", error); } }
  try { return await task(); }
  finally { if (wasOpen) { try { await sheet.maximize?.(); } catch (error) { console.warn("Zero | Não foi possível reabrir a ficha.", error); } } }
}
