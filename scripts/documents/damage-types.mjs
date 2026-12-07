/**
 * Tipos de dano: itens do tipo "damagetype" (compêndio "Zero | Tipos de dano" + itens do mundo).
 * Quem cria um item de tipo de dano o vê na caixa de seleção das atividades assim que ele existe.
 */
import { DEFAULT_DAMAGE_TYPES } from "../data/damage-types.mjs";
import { ItemBase } from "../compat.mjs";
import { ensureWorldPack } from "./origins.mjs";
import { slug } from "../util.mjs";

export const DAMAGE_PACK = { name: "zero-damage-types", label: "Zero | Tipos de dano" };
let cache = DEFAULT_DAMAGE_TYPES.map(entry => ({ ...entry }));

const fromItem = item => ({
  id: item.system.identifier || slug(item.name), name: item.name, physical: Boolean(item.system.physical),
  icon: item.img, color: item.system.color
});

/** Lista para as caixas de seleção: padrões + compêndio + itens do mundo (os do mundo/compêndio substituem o padrão de mesmo id). */
export async function refreshDamageTypes() {
  const map = new Map(DEFAULT_DAMAGE_TYPES.map(entry => [entry.id, { ...entry }]));
  const pack = game.packs.get(`world.${DAMAGE_PACK.name}`);
  if (pack) for (const item of await pack.getDocuments()) { const entry = fromItem(item); map.set(entry.id, entry); }
  for (const item of game.items) if (item.type === "damagetype") { const entry = fromItem(item); map.set(entry.id, entry); }
  cache = [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return cache;
}

export const damageTypeOptions = (selected = "") => [{ id: "", name: "Sem tipo", selected: !selected }, ...cache.map(entry => ({ id: entry.id, name: entry.name, selected: entry.id === selected }))];
export const damageTypeName = id => cache.find(entry => entry.id === id)?.name ?? (id || "");

/** Sem tipo conta como físico (sofre a redução de dano físico). */
export function isPhysicalDamage(id) {
  if (!id) return true;
  return Boolean(cache.find(entry => entry.id === id)?.physical);
}

export async function ensureDamageTypePack() {
  if (!game.user?.isGM) return refreshDamageTypes();
  const pack = await ensureWorldPack(DAMAGE_PACK);
  const documents = await pack.getDocuments();
  const present = new Set(documents.map(item => item.system.identifier || slug(item.name)));
  const missing = DEFAULT_DAMAGE_TYPES.filter(entry => !present.has(entry.id)).map(entry => ({
    name: entry.name, type: "damagetype", img: entry.icon, system: { identifier: entry.id, physical: entry.physical, color: "#97172f", description: "" }
  }));
  if (missing.length) await ItemBase().createDocuments(missing, { pack: pack.collection });
  return refreshDamageTypes();
}

/** Atualiza a lista quando alguém cria, altera ou apaga um tipo de dano. */
export function registerDamageTypeHooks() {
  const refresh = item => { if (item?.type === "damagetype") refreshDamageTypes(); };
  for (const name of ["createItem", "updateItem", "deleteItem"]) Hooks.on(name, refresh);
}
