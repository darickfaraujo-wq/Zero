/** Regras puras das invocações: estilos (animação, som e efeito no chão), posições dos invocados e caminho da imagem do efeito. */

/** [id, nome, cor (hex), som padrão] */
export const SUMMON_STYLES = [
  ["circle", "Portal arcano", "#b88cff", "portal"], ["earth", "Terra se abrindo", "#a98866", "earth"], ["fire", "Chamas", "#ff7a1a", "fire"],
  ["shadow", "Sombras", "#7a4ab0", "shadow"], ["holy", "Luz sagrada", "#ffe066", "holy"], ["ice", "Gelo", "#7fd4ff", "ice"]
];
export const SUMMON_DISPOSITIONS = [["", "A da criatura"], ["1", "Amigável"], ["0", "Neutra"], ["-1", "Hostil"]];

export const summonStyle = id => SUMMON_STYLES.find(([key]) => key === id) ?? SUMMON_STYLES[0];
export const summonColor = id => parseInt(summonStyle(id)[2].slice(1), 16);
export const summonSound = id => summonStyle(id)[3];

/** Deslocamentos (em casas) para espalhar `count` invocados ao redor do ponto escolhido. */
const RING = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 1], [-2, -1], [1, 2], [-1, -2]];
export const summonOffsets = count => RING.slice(0, Math.max(1, Math.min(RING.length, Math.floor(Number(count) || 1))));

/** Imagem do efeito deixado no chão: a própria (caminho) ou o decalque do estilo. */
export function decalSource(summon, systemId = "zero") {
  const own = String(summon?.decalImage ?? "").trim();
  if (own) return own;
  const style = summon?.decal || summon?.style || "circle";
  return `systems/${systemId}/assets/vfx/decal-${style}.svg`;
}
