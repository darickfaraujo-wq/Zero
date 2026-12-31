/**
 * Regras puras de duração em rodadas e turnos.
 *
 * Uma duração de N rodadas começa no turno em que foi aplicada e acaba quando ESSE MESMO turno volta N rodadas depois
 * (e não na virada da rodada, que encurtava o efeito). Turnos contam cada vez que o combate passa a vez.
 * `combat` = { id, round, turn, turnIds }.
 */
const num = value => Number(value) || 0;

export const DURATION_UNITS = [["rounds", "Rodadas"], ["turns", "Turnos"]];

export const unitLabel = (unit, count) => unit === "turns" ? (count === 1 ? "turno" : "turnos") : (count === 1 ? "rodada" : "rodadas");

/** «4 Rodadas», «dura 1 turno» → { value, unit }; sem número de rodadas/turnos → null. */
export function parseDuration(text) {
  const match = /(\d+)\s*(rodada|turno)s?\b/i.exec(String(text ?? ""));
  return match && num(match[1]) > 0 ? { value: num(match[1]), unit: match[2].toLowerCase() === "turno" ? "turns" : "rounds" } : null;
}

const own = (value, unit) => num(value) > 0 ? { value: num(value), unit: unit || "rounds" } : null;
const NONE = { value: 0, unit: "rounds" };

/** Duração da atividade: a da área (quando há área), a própria da atividade ou a escrita no item. */
export function activityDuration(system, activity) {
  const zone = activity?.zone ?? {};
  return (zone.shape ? own(zone.duration, zone.unit) : null) ?? own(activity?.duration?.value, activity?.duration?.unit) ?? parseDuration(system?.duration) ?? NONE;
}

/** Duração de uma condição ou marca: a do próprio efeito, o texto da marca ou a da atividade. Remoções não têm duração. */
export function effectDuration(system, activity, effect) {
  if (!["condition", "mark"].includes(effect?.kind) || (effect.kind === "condition" && effect.mode === "remove")) return NONE;
  const written = effect.kind === "mark" ? String(effect.duration ?? "").trim() : "";
  // marca com duração escrita que não é em rodadas/turnos (ex.: «3 usos», «1 hora») não herda contagem nenhuma
  return own(effect.rounds, effect.unit) ?? (written ? parseDuration(written) ?? NONE : activityDuration(system, activity));
}

export const combatState = combat => combat ? { id: combat.id, round: num(combat.round), turn: num(combat.turn), turnIds: (combat.turns ?? []).map(entry => entry.id) } : null;

/** Ponto de partida da contagem (null quando não há combate iniciado: a contagem começa quando ele começar). */
export function anchorFor(state) {
  if (!state || state.round < 1) return null;
  return { combatId: state.id, startRound: state.round, startTurn: state.turn, combatantId: state.turnIds?.[state.turn] ?? null };
}

/** Quanto falta (0 = acabou); null se a entrada não está contando neste combate. */
export function durationLeft(entry, state) {
  const total = num(entry?.duration);
  if (!state || !entry?.combatId || entry.combatId !== state.id || total <= 0 || state.round < 1) return null;
  const count = Math.max(1, state.turnIds?.length ?? num(state.turnCount) ?? 1);
  const found = state.turnIds?.indexOf(entry.combatantId) ?? -1;
  const startTurn = found >= 0 ? found : Math.min(num(entry.startTurn), count - 1);
  const left = entry.unit === "turns"
    ? total - (((state.round - 1) * count + state.turn) - ((num(entry.startRound) - 1) * count + startTurn))
    : num(entry.startRound) + total - state.round + (state.turn < startTurn ? 1 : 0);
  return Math.max(0, Math.min(total, left));
}
