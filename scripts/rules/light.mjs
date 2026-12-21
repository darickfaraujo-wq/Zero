/**
 * Regras puras da atividade "Iluminar": o que ela grava no token (luz e visão), a cópia do que o token tinha antes
 * (para devolver ao desligar) e o estado ligado/desligado guardado no item. Sem dependência do Foundry.
 */
import { n } from "../util.mjs";

/** Estado ligado de um item (flag `zero.light` = { on, activityId, backup }). */
export const lightState = item => item?.flags?.zero?.light ?? null;
export const isLit = (item, activityId = null) => { const state = lightState(item); return Boolean(state?.on) && (!activityId || state.activityId === activityId); };

const hexColor = value => /^#[0-9a-f]{6}$/i.test(String(value ?? "")) ? String(value) : null;

/** Dados de luz do token para uma configuração de atividade (`activity.light`). */
export function tokenLightData(config = {}) {
  return {
    dim: Math.max(0, n(config.dim)), bright: Math.max(0, n(config.bright)), angle: Math.min(360, Math.max(0, n(config.angle, 360))),
    color: hexColor(config.color), alpha: Math.min(1, Math.max(0, n(config.alpha, 0.25))), luminosity: Math.min(1, Math.max(-1, n(config.luminosity, 0.5))),
    animation: { type: config.animation ? String(config.animation) : null, speed: Math.min(10, Math.max(0, Math.round(n(config.animationSpeed, 5)))), intensity: Math.min(10, Math.max(0, Math.round(n(config.animationIntensity, 5)))) }
  };
}

/** Visão do token (só quando a atividade altera a visão). */
export function tokenSightData(config = {}) {
  const vision = config.vision ?? {};
  if (!vision.enabled) return null;
  const sight = { enabled: true, range: Math.max(0, n(vision.range)) };
  if (vision.mode) sight.visionMode = String(vision.mode);
  return sight;
}

/** O que gravar no token ao ligar: { light, sight? }. */
export function tokenLightUpdate(config = {}) {
  const update = { light: tokenLightData(config) }, sight = tokenSightData(config);
  if (sight) update.sight = sight;
  return update;
}

/** Cópia (só dos campos que a atividade altera) da luz e da visão de um token ou token protótipo. */
export function snapshotToken(source) {
  const light = source?.light ?? {}, sight = source?.sight ?? {};
  return {
    light: {
      dim: n(light.dim), bright: n(light.bright), angle: n(light.angle, 360), color: light.color ?? null, alpha: n(light.alpha, 0.5), luminosity: n(light.luminosity, 0.5),
      animation: { type: light.animation?.type ?? null, speed: n(light.animation?.speed, 5), intensity: n(light.animation?.intensity, 5) }
    },
    sight: { enabled: Boolean(sight.enabled), range: sight.range === null || sight.range === undefined ? null : n(sight.range), visionMode: sight.visionMode ?? "basic" }
  };
}

/** Luz apagada (token de item que foi desligado). */
export const darkLight = () => ({ dim: 0, bright: 0, animation: { type: null } });
