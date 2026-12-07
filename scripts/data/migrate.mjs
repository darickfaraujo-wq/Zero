/** Migração (pura) de itens antigos para o modelo de atividades. */
import { legacyActivities } from "./activities.mjs";
import { damageTypeId } from "./damage-types.mjs";

/**
 * Converte campos soltos (dano, tipo de dano, perícia de acerto, JSON de atividades) em `activities`.
 * Só age se o item ainda não tem atividades. Modifica e devolve `source`.
 */
export function migrateItemSource(type, source) {
  if (!source || typeof source !== "object") return source;
  const hasActivities = source.activities && Object.keys(source.activities).length > 0;
  const legacy = source.damage !== undefined || source.attackSkill !== undefined || source.activitiesText !== undefined;
  if (!hasActivities && legacy && ["weapon", "spell", "equipment"].includes(type)) {
    const converted = legacyActivities(type, source, damageTypeId);
    if (Object.keys(converted).length) source.activities = converted;
  }
  return source;
}
