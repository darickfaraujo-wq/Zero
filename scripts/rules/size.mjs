/** Tamanho da criatura (como no D&D): define quantas casas o token ocupa. O padrão é Médio. */
export const DEFAULT_SIZE = "medium";
/** [id, nome, casas que o token ocupa] */
export const ACTOR_SIZES = [
  ["tiny", "Miúdo (Tiny)", 0.5], ["small", "Pequeno (Small)", 1], ["medium", "Médio (Medium)", 1],
  ["large", "Grande (Large)", 2], ["huge", "Enorme (Huge)", 3], ["gargantuan", "Descomunal (Gargantuan)", 4]
];
export const sizeSquares = id => (ACTOR_SIZES.find(([key]) => key === id) ?? ACTOR_SIZES[2])[2];
export const sizeLabel = id => (ACTOR_SIZES.find(([key]) => key === id) ?? ACTOR_SIZES[2])[1];
