/**
 * Escolha de um ponto no mapa: um círculo acompanha o mouse (encaixado na grade); clique escolhe, botão direito ou Esc cancela.
 */
import { ADD_BLEND } from "./placement-helpers.mjs";

/** Retorna { x, y } (centro, em pixels da cena) ou null se cancelado. `size` em casas da grade (diâmetro do círculo). */
export function pickLocation({ size = 1, color = 0xc9a0ff, message = "Clique no mapa para escolher o local (botão direito ou Esc cancela)." } = {}) {
  return new Promise(resolve => {
    if (!canvas?.ready || !canvas.scene) { ui.notifications.warn("Abra uma cena para escolher o local."); resolve(null); return; }
    const grid = canvas.grid?.size ?? 100, radius = Math.max(0.5, size) * grid / 2;
    const layer = new PIXI.Container(); layer.eventMode = "none";
    const ghost = new PIXI.Graphics(); layer.addChild(ghost); canvas.interface.addChild(layer);
    const view = canvas.app.view;
    let point = null;
    const toScene = event => {
      const raw = canvas.canvasCoordinatesFromClient({ x: event.clientX, y: event.clientY });
      try { return canvas.grid.getSnappedPoint(raw, { mode: CONST.GRID_SNAPPING_MODES.CENTER }); } catch { return raw; }
    };
    const draw = at => {
      ghost.clear();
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
