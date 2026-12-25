/**
 * O Tamanho da ficha (Miúdo, Pequeno, Médio, Grande, Enorme, Descomunal, como no D&D) define quantas casas o token ocupa:
 * ao colocar a ficha no mapa (arrastando, invocando ou por macro) o token já nasce do tamanho certo, e mudar o tamanho na ficha
 * atualiza o token protótipo e os tokens vinculados.
 */
import { sizeSquares } from "../rules/size.mjs";

const isZeroActor = actor => Boolean(actor?.system?.skillTree && actor?.system?.counters);

export function registerTokenSizeHooks() {
  Hooks.on("preCreateToken", (tokenDoc, data) => {
    const actor = tokenDoc.actor;
    if (!isZeroActor(actor) || !actor.system.size) return;
    const squares = sizeSquares(actor.system.size);
    tokenDoc.updateSource({ width: squares, height: squares });
  });

  Hooks.on("updateActor", async (actor, changes, options, userId) => {
    if (userId !== game.user.id || !isZeroActor(actor) || !changes.system || !("size" in changes.system)) return;
    const squares = sizeSquares(actor.system.size);
    try {
      await actor.update({ "prototypeToken.width": squares, "prototypeToken.height": squares });
      for (const scene of game.scenes) {
        const linked = scene.tokens.filter(token => token.actorId === actor.id && token.actorLink);
        if (linked.length) await scene.updateEmbeddedDocuments("Token", linked.map(token => ({ _id: token.id, width: squares, height: squares })));
      }
    } catch (error) { console.warn("Zero | Não foi possível ajustar o tamanho dos tokens.", error); }
  });
}
